package main

import (
	"context"
	crand "crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math/rand/v2"
	"os"
	"sort"
	"strings"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

var (
	db        *pgxpool.Pool
	countries map[string]CountryRef
)

type CountryRef struct {
	Code      string  `json:"code"`
	Name      string  `json:"name"`
	Region    string  `json:"region"`
	Continent string  `json:"continent"`
	Lat       float64 `json:"lat,omitempty"`
	Lng       float64 `json:"lng,omitempty"`
}
type Challenge struct {
	ID        string          `json:"id"`
	GameID    string          `json:"game"`
	Status    string          `json:"status,omitempty"`
	Payload   json.RawMessage `json:"payload"`
	AnswerKey json.RawMessage `json:"answer_key,omitempty"`
}

func hashToken(t string) string { h := sha256.Sum256([]byte(t)); return hex.EncodeToString(h[:]) }
func randToken() string         { b := make([]byte, 24); crand.Read(b); return hex.EncodeToString(b) }

func main() {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "postgres://meridian:meridian@localhost:5434/meridian?sslmode=disable"
	}
	var err error
	db, err = pgxpool.New(context.Background(), dsn)
	if err != nil {
		log.Fatal(err)
	}
	if err := runMigrations(context.Background()); err != nil {
		log.Fatal("migrate: ", err)
	}
	if err := seed(context.Background()); err != nil {
		log.Fatal("seed: ", err)
	}
	autoPublish()

	r := gin.Default()
	// Reflect any origin + credentials: "*" is rejected by browsers for credentialed requests (cookie auth).
	r.Use(cors.New(cors.Config{AllowOriginFunc: func(string) bool { return true }, AllowCredentials: true, AllowMethods: []string{"GET", "POST", "PATCH", "OPTIONS"}, AllowHeaders: []string{"Origin", "Content-Type", "X-Guest-Token", "X-Admin-Token"}, ExposeHeaders: []string{"X-Guest-Token"}}))
	r.Use(rateLimit(300, 60))
	r.GET("/api/health", func(c *gin.Context) { c.JSON(200, gin.H{"ok": true, "scoring_version": "v1"}) })
	r.GET("/api/countries", func(c *gin.Context) {
		out := []CountryRef{}
		for _, v := range countries {
			out = append(out, v)
		}
		sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
		c.JSON(200, out)
	})
	r.POST("/api/auth/register", register)
	r.POST("/api/auth/login", login)
	r.POST("/api/auth/logout", logout)
	r.POST("/api/auth/merge", mergeGuest)
	r.GET("/api/daily", dailyHandler)
	r.GET("/api/profile", authRequired, profileHandler)
	r.GET("/api/leaderboard", leaderboardHandler)
	r.GET("/api/challenges/:id/distribution", distributionHandler)
	r.POST("/api/sessions", authOptional, createSession)
	r.POST("/api/sessions/:id/answers", authOptional, submitAnswer)
	r.POST("/api/sessions/:id/finish", authOptional, finishSession)
	r.POST("/api/rooms", authOptional, createRoom)
	r.POST("/api/rooms/:code/join", authOptional, joinRoom)
	r.GET("/ws/rooms/:code", wsRoom)
	admin := r.Group("/api/admin", adminAuth())
	admin.GET("/challenges", listChallenges)
	admin.POST("/challenges", createChallenge)
	admin.PATCH("/challenges/:id", patchChallenge)
	admin.POST("/daily/publish", publishDaily)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Println("meridian api on :" + port)
	log.Fatal(r.Run(":" + port))
}

// identity: cookie session (accounts) wins, else X-Guest-Token find-or-create.
type identity struct {
	UserID string
	Guest  bool
}

func resolveUser(c *gin.Context) (identity, error) {
	if tok, err := c.Cookie("session"); err == nil && tok != "" {
		var uid string
		err := db.QueryRow(c, `select user_id from sessions_auth where token_hash=$1 and expires_at>now()`, hashToken(tok)).Scan(&uid)
		if err == nil {
			return identity{UserID: uid}, nil
		}
	}
	tok := c.GetHeader("X-Guest-Token")
	if tok == "" {
		return identity{}, errors.New("missing identity")
	}
	var uid string
	err := db.QueryRow(c, `select id from users where email=$1`, "guest:"+hashToken(tok)).Scan(&uid)
	if err == pgx.ErrNoRows {
		// A new player's first requests arrive together; both must resolve to the same guest, not race to a unique violation.
		email := "guest:" + hashToken(tok)
		_, err = db.Exec(c, `insert into users(email,display_name,kind) values($1,$2,'guest') on conflict (email) do nothing`, email, "Guest-"+hashToken(tok)[:6])
		if err == nil {
			err = db.QueryRow(c, `select id from users where email=$1`, email).Scan(&uid)
		}
		if err == nil {
			_, err = db.Exec(c, `insert into user_profiles(user_id) values($1) on conflict (user_id) do nothing`, uid)
		}
	}
	return identity{UserID: uid, Guest: true}, err
}
func authRequired(c *gin.Context) {
	id, err := resolveUser(c)
	if err != nil {
		c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})
		return
	}
	c.Set("uid", id.UserID)
}
func authOptional(c *gin.Context) {
	// Guests without a token get an ephemeral one so sessions still work in dev tools.
	if c.GetHeader("X-Guest-Token") == "" {
		if _, err := c.Cookie("session"); err != nil {
			c.Set("uid", "")
			c.Next()
			return
		}
	}
	id, err := resolveUser(c)
	if err != nil {
		c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})
		return
	}
	c.Set("uid", id.UserID)
}
func uid(c *gin.Context) string { v, _ := c.Get("uid"); s, _ := v.(string); return s }

func register(c *gin.Context) {
	var in struct {
		Email, Password, Name string
	}
	if c.BindJSON(&in) != nil || !strings.Contains(in.Email, "@") || len(in.Password) < 8 {
		c.JSON(400, gin.H{"error": "email and 8+ char password required"})
		return
	}
	h, _ := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	var id string
	err := db.QueryRow(c, `insert into users(email,password_hash,display_name) values($1,$2,$3) returning id`, strings.ToLower(in.Email), string(h), in.Name).Scan(&id)
	if err != nil {
		c.JSON(409, gin.H{"error": "email taken"})
		return
	}
	db.Exec(c, `insert into user_profiles(user_id) values($1)`, id)
	issueSession(c, id)
	c.JSON(201, gin.H{"user_id": id})
}
func login(c *gin.Context) {
	var in struct{ Email, Password string }
	if c.BindJSON(&in) != nil {
		c.JSON(400, gin.H{"error": "bad request"})
		return
	}
	var id, hash string
	err := db.QueryRow(c, `select id,password_hash from users where email=$1 and password_hash is not null`, strings.ToLower(in.Email)).Scan(&id, &hash)
	if err != nil || bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.Password)) != nil {
		c.JSON(401, gin.H{"error": "invalid credentials"})
		return
	}
	issueSession(c, id)
	c.JSON(200, gin.H{"user_id": id})
}
func issueSession(c *gin.Context, userID string) {
	tok := randToken()
	db.Exec(c, `insert into sessions_auth(token_hash,user_id,expires_at) values($1,$2,now()+interval '30 days')`, hashToken(tok), userID)
	c.SetCookie("session", tok, 30*24*3600, "/", "", false, true)
}

func profileHandler(c *gin.Context) {
	var xp int64
	var streak, longest int
	var last *time.Time
	best := map[string]int{}
	db.QueryRow(c, `select xp,streak_days,longest_streak,last_daily_date,best from user_profiles where user_id=$1`, uid(c)).Scan(&xp, &streak, &longest, &last, &best)
	var email, name string
	db.QueryRow(c, `select coalesce(email,''),coalesce(display_name,'') from users where id=$1`, uid(c)).Scan(&email, &name)
	c.JSON(200, gin.H{"xp": xp, "streak": streak, "longest_streak": longest, "last_daily_date": last, "best": best, "email": email, "name": name})
}

func logout(c *gin.Context) {
	if tok, err := c.Cookie("session"); err == nil && tok != "" {
		db.Exec(c, `delete from sessions_auth where token_hash=$1`, hashToken(tok))
	}
	c.SetCookie("session", "", -1, "/", "", false, true)
	c.JSON(200, gin.H{"ok": true})
}

func userByCookie(c *gin.Context) (string, error) {
	tok, err := c.Cookie("session")
	if err != nil || tok == "" {
		return "", errors.New("no cookie session")
	}
	var uid string
	err = db.QueryRow(c, `select user_id from sessions_auth where token_hash=$1 and expires_at>now()`, hashToken(tok)).Scan(&uid)
	return uid, err
}
func userByGuestHeader(c *gin.Context) (string, error) {
	tok := c.GetHeader("X-Guest-Token")
	if tok == "" {
		return "", errors.New("no guest token")
	}
	var uid string
	err := db.QueryRow(c, `select id from users where email=$1`, "guest:"+hashToken(tok)).Scan(&uid)
	return uid, err
}

// mergeGuest moves the guest-token user's history into the cookie account, then deletes the guest.
// Daily attempts both played: keep the higher total (unique index guard), delete the loser.
func mergeGuest(c *gin.Context) {
	acct, err1 := userByCookie(c)
	guest, err2 := userByGuestHeader(c)
	if err1 != nil || err2 != nil || acct == guest {
		c.JSON(200, gin.H{"ok": true, "merged": false})
		return
	}
	// conflicting dailies: delete lower-scored of guest/account pair
	rows, _ := db.Query(c, `select g.id, coalesce(g.total_score,0), coalesce(a.total_score,0), a.id
		from game_sessions g join game_sessions a on a.user_id=$1 and a.game_id=g.game_id and a.daily_date=g.daily_date and a.mode='daily'
		where g.user_id=$2 and g.mode='daily'`, acct, guest)
	type pair struct {
		gid string
		gs  int
		as  int
		aid string
	}
	pairs := []pair{}
	for rows.Next() {
		var p pair
		rows.Scan(&p.gid, &p.gs, &p.as, &p.aid)
		pairs = append(pairs, p)
	}
	rows.Close()
	for _, p := range pairs {
		if p.gs > p.as {
			db.Exec(c, `delete from game_sessions where id=$1`, p.aid)
		} else {
			db.Exec(c, `delete from game_sessions where id=$1`, p.gid)
		}
	}
	db.Exec(c, `update game_sessions set user_id=$1 where user_id=$2`, acct, guest)
	db.Exec(c, `update rooms set host_user=null where host_user=$1`, guest)
	// profile merge: xp sums, best is per-game max, streaks take the max, latest last_daily wins
	var gxp, axp int64
	var gstreak, astreak, glong, along int
	var glast, alast *time.Time
	var gbestB, abestB []byte
	db.QueryRow(c, `select xp,streak_days,longest_streak,last_daily_date,best from user_profiles where user_id=$1`, guest).Scan(&gxp, &gstreak, &glong, &glast, &gbestB)
	db.QueryRow(c, `select xp,streak_days,longest_streak,last_daily_date,best from user_profiles where user_id=$1`, acct).Scan(&axp, &astreak, &along, &alast, &abestB)
	gbest, abest := map[string]int{}, map[string]int{}
	json.Unmarshal(gbestB, &gbest)
	json.Unmarshal(abestB, &abest)
	for k, v := range gbest {
		if v > abest[k] {
			abest[k] = v
		}
	}
	last := alast
	if glast != nil && (last == nil || glast.After(*last)) {
		last = glast
	}
	bb, _ := json.Marshal(abest)
	streak, longest := astreak, along
	if gstreak > streak {
		streak = gstreak
	}
	if glong > longest {
		longest = glong
	}
	db.Exec(c, `update user_profiles set xp=$2, streak_days=$3, longest_streak=$4, last_daily_date=$5, best=$6, updated_at=now() where user_id=$1`, acct, axp+gxp, streak, longest, last, bb)
	db.Exec(c, `delete from users where id=$1`, guest)
	c.JSON(200, gin.H{"ok": true, "merged": true})
}

func leaderboardHandler(c *gin.Context) {
	mode := c.Query("mode")
	scope := c.Query("scope")
	if scope == "" {
		scope = "daily"
	}
	q := `select coalesce(u.display_name,'') , coalesce(sum(s.total_score),0) as total
		from game_sessions s join users u on u.id=s.user_id
		where s.status='finished' and s.mode='daily'`
	args := []any{}
	if scope == "daily" {
		q += ` and s.daily_date = (now() at time zone 'utc')::date`
	}
	if mode != "" {
		args = append(args, mode)
		q += fmt.Sprintf(` and s.game_id=$%d`, len(args))
	}
	q += ` group by s.user_id,u.display_name order by total desc limit 50`
	rows, err := db.Query(c, q, args...)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()
	out := []gin.H{}
	i := 1
	for rows.Next() {
		var name string
		var total int
		rows.Scan(&name, &total)
		out = append(out, gin.H{"rank": i, "name": name, "score": total})
		i++
	}
	c.JSON(200, out)
}

func loadChallenge(ctx context.Context, id string) (Challenge, error) {
	var ch Challenge
	err := db.QueryRow(ctx, `select id,game_id,payload,answer_key from challenges where id=$1 and status='published'`, id).Scan(&ch.ID, &ch.GameID, &ch.Payload, &ch.AnswerKey)
	return ch, err
}

func dailyHandler(c *gin.Context) {
	game := c.Query("mode")
	date := c.DefaultQuery("date", time.Now().UTC().Format("2006-01-02"))
	if game == "" {
		c.JSON(400, gin.H{"error": "mode required"})
		return
	}
	ids := dailySet(c.Request.Context(), game, date)
	if ids == nil {
		c.JSON(404, gin.H{"error": "no published daily set"})
		return
	}
	out := []Challenge{}
	for _, id := range ids {
		if ch, err := loadChallenge(c.Request.Context(), id); err == nil {
			out = append(out, publicChallenge(ch))
		}
	}
	c.JSON(200, gin.H{"game": game, "date": date, "challenges": out})
}
func publicChallenge(ch Challenge) Challenge {
	// Orbit needs a clue-map centre to render imagery; coords are that centre.
	// ponytail: exact coords in payload (readable by cheaters), upgrade to server-rendered clue images.
	if ch.GameID == "orbit" {
		var key struct {
			Coords LatLng `json:"coords"`
		}
		if json.Unmarshal(ch.AnswerKey, &key) == nil {
			var pay map[string]any
			if json.Unmarshal(ch.Payload, &pay) == nil {
				pay["coords"] = key.Coords
				if b, err := json.Marshal(pay); err == nil {
					return Challenge{ID: ch.ID, GameID: ch.GameID, Payload: b}
				}
			}
		}
	}
	return Challenge{ID: ch.ID, GameID: ch.GameID, Payload: ch.Payload}
}

func dailySet(ctx context.Context, game, date string) []string {
	var ids []string
	err := db.QueryRow(ctx, `select challenge_ids from daily_challenges where game_id=$1 and date_utc=$2 and status='published'`, game, date).Scan(&ids)
	if err == nil {
		return ids
	}
	// Auto-publish from the deterministic picker so a fresh deploy works before an admin schedules sets.
	publishOne(ctx, game, date)
	err = db.QueryRow(ctx, `select challenge_ids from daily_challenges where game_id=$1 and date_utc=$2`, game, date).Scan(&ids)
	if err != nil {
		return nil
	}
	return ids
}

var dailyRounds = map[string]int{"orbit": 5, "origin": 5, "scale": 5, "majority": 7}

func publishOne(ctx context.Context, game, date string) error {
	rows, err := db.Query(ctx, `select id from challenges where game_id=$1 and status='published' order by seed_order, id`, game)
	if err != nil {
		return err
	}
	defer rows.Close()
	ids := []string{}
	for rows.Next() {
		var id string
		rows.Scan(&id)
		ids = append(ids, id)
	}
	want, ok := dailyRounds[game]
	if !ok || len(ids) < want {
		return fmt.Errorf("not enough published challenges for %s", game)
	}
	picked := pickDailyIds(ids, date, game, want)
	_, err = db.Exec(ctx, `insert into daily_challenges(game_id,date_utc,challenge_ids) values($1,$2,$3)
		on conflict (game_id,date_utc) do update set challenge_ids=excluded.challenge_ids,status='published'`, game, date, picked)
	return err
}
func autoPublish() {
	ctx := context.Background()
	for _, off := range []int{0, 1} {
		date := time.Now().UTC().AddDate(0, 0, off).Format("2006-01-02")
		for g := range dailyRounds {
			publishOne(ctx, g, date)
		}
	}
}

type Answer struct {
	Kind  string   `json:"kind"`
	At    *LatLng  `json:"at"`
	Lat   *float64 `json:"lat"`
	Lng   *float64 `json:"lng"`
	Code  string   `json:"code"`
	Value *float64 `json:"value"`
	Text  string   `json:"text"`
	Hint  bool     `json:"hint"`
}

func createSession(c *gin.Context) {
	var in struct {
		Game string `json:"game"`
		Mode string `json:"mode"` // daily | practice
		Date string `json:"date"`
	}
	if c.BindJSON(&in) != nil || dailyRounds[in.Game] == 0 {
		c.JSON(400, gin.H{"error": "game required"})
		return
	}
	if in.Mode == "" {
		in.Mode = "daily"
	}
	date := in.Date
	if date == "" {
		date = time.Now().UTC().Format("2006-01-02")
	}
	var ids []string
	if in.Mode == "daily" {
		ids = dailySet(c, in.Game, date)
		if ids == nil {
			c.JSON(404, gin.H{"error": "no daily set"})
			return
		}
		if uid(c) != "" {
			var existing string
			err := db.QueryRow(c, `select id from game_sessions where user_id=$1 and game_id=$2 and daily_date=$3 and mode='daily'`, uid(c), in.Game, date).Scan(&existing)
			if err == nil {
				c.JSON(409, gin.H{"error": "daily attempt already exists", "session_id": existing})
				return
			}
		}
	} else {
		rows, _ := db.Query(c, `select id from challenges where game_id=$1 and status='published'`, in.Game)
		all := []string{}
		for rows.Next() {
			var id string
			rows.Scan(&id)
			all = append(all, id)
		}
		rows.Close()
		rand.Shuffle(len(all), func(i, j int) { all[i], all[j] = all[j], all[i] })
		n := dailyRounds[in.Game]
		if n > len(all) {
			n = len(all)
		}
		ids = all[:n]
	}
	var sid string
	settings, _ := json.Marshal(map[string]any{"ids": strings.Join(ids, ",")})
	err := db.QueryRow(c, `insert into game_sessions(user_id,game_id,mode,daily_date,settings) values(nullif($1,'')::uuid,$2,$3,nullif($4,'')::date,$5) returning id`, uid(c), in.Game, in.Mode, date, settings).Scan(&sid)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	out := []Challenge{}
	for _, id := range ids {
		if ch, err := loadChallenge(c.Request.Context(), id); err == nil {
			out = append(out, publicChallenge(ch))
		}
	}
	c.JSON(201, gin.H{"session_id": sid, "game": in.Game, "mode": in.Mode, "date": date, "challenges": out})
}

func submitAnswer(c *gin.Context) {
	var ans Answer
	if c.BindJSON(&ans) != nil {
		c.JSON(400, gin.H{"error": "bad answer"})
		return
	}
	var sid = c.Param("id")
	var game, status string
	var dailyDate *time.Time
	err := db.QueryRow(c, `select game_id,status,daily_date from game_sessions where id=$1`, sid).Scan(&game, &status, &dailyDate)
	if err != nil {
		c.JSON(404, gin.H{"error": "session not found"})
		return
	}
	if status != "in_progress" {
		c.JSON(409, gin.H{"error": "session finished"})
		return
	}
	var roundNo int
	err = db.QueryRow(c, `select coalesce(max(round_no),0)+1 from game_rounds where session_id=$1`, sid).Scan(&roundNo)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	ids := sessionChallengeIDs(c.Request.Context(), sid, game, dailyDate)
	if roundNo > len(ids) {
		c.JSON(409, gin.H{"error": "all rounds answered"})
		return
	}
	ch, err := loadChallenge(c, ids[roundNo-1])
	if err != nil {
		c.JSON(500, gin.H{"error": "challenge missing"})
		return
	}
	score, reveal := scoreAnswer(ch, ans)
	if ch.GameID == "majority" {
		var rev struct {
			Canonical string `json:"canonical"`
		}
		if json.Unmarshal(reveal, &rev) == nil && rev.Canonical != "" {
			db.Exec(c, `insert into answer_distributions(challenge_id,canonical,respondent_count) values($1,$2,1)
				on conflict (challenge_id,canonical) do update set respondent_count=answer_distributions.respondent_count+1, updated_at=now()`, ch.ID, rev.Canonical)
		}
	}
	ansJSON, _ := json.Marshal(ans)
	_, err = db.Exec(c, `insert into game_rounds(session_id,round_no,challenge_id,answer,score) values($1,$2,$3,$4,$5)`, sid, roundNo, ch.ID, ansJSON, score)
	if err != nil {
		c.JSON(409, gin.H{"error": "duplicate submission"})
		return
	}
	c.JSON(200, gin.H{"round": roundNo, "score": score, "reveal": reveal})
}

func sessionChallengeIDs(ctx context.Context, sid, game string, dailyDate *time.Time) []string {
	var raw string
	err := db.QueryRow(ctx, `select coalesce(settings->>'ids','') from game_sessions where id=$1`, sid).Scan(&raw)
	if err == nil && raw != "" {
		return strings.Split(raw, ",")
	}
	if dailyDate != nil {
		return dailySet(ctx, game, dailyDate.Format("2006-01-02"))
	}
	return dailySet(ctx, game, time.Now().UTC().Format("2006-01-02"))
}

func finishSession(c *gin.Context) {
	sid := c.Param("id")
	var total int
	var game string
	var mode string
	var dailyDate *time.Time
	var userID *string
	err := db.QueryRow(c, `select coalesce(sum(score),0) from game_rounds where session_id=$1`, sid).Scan(&total)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	db.QueryRow(c, `select game_id,mode,daily_date,user_id from game_sessions where id=$1`, sid).Scan(&game, &mode, &dailyDate, &userID)
	db.Exec(c, `update game_sessions set status='finished',total_score=$2,finished_at=now() where id=$1 and status='in_progress'`, sid, total)
	if userID != nil && mode == "daily" && dailyDate != nil {
		updProfile(c, *userID, game, total, dailyDate.Format("2006-01-02"))
	}
	c.JSON(200, gin.H{"total": total, "game": game, "mode": mode})
}

func updProfile(c *gin.Context, userID, game string, total int, today string) {
	var streak, longest int
	var last *time.Time
	var bestJSON []byte
	db.QueryRow(c, `select streak_days,longest_streak,last_daily_date,best from user_profiles where user_id=$1`, userID).Scan(&streak, &longest, &last, &bestJSON)
	best := map[string]int{}
	json.Unmarshal(bestJSON, &best)
	if total > best[game] {
		best[game] = total
	}
	newStreak := streak
	if last == nil || last.Format("2006-01-02") != today {
		yesterday := time.Now().UTC().AddDate(0, 0, -1).Format("2006-01-02")
		if last != nil && last.Format("2006-01-02") == yesterday {
			newStreak = streak + 1
		} else {
			newStreak = 1
		}
	}
	if newStreak > longest {
		longest = newStreak
	}
	bestJSON, _ = json.Marshal(best)
	db.Exec(c, `update user_profiles set xp=xp+$2, streak_days=$3, longest_streak=$4, last_daily_date=$5, best=$6, updated_at=now() where user_id=$1`,
		userID, total/10, newStreak, longest, today, bestJSON)
}

func adminAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		want := os.Getenv("ADMIN_TOKEN")
		if want == "" {
			c.AbortWithStatusJSON(503, gin.H{"error": "admin disabled (ADMIN_TOKEN unset)"})
			return
		}
		if c.GetHeader("X-Admin-Token") != want {
			c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})
			return
		}
		c.Next()
	}
}
func listChallenges(c *gin.Context) {
	rows, _ := db.Query(c, `select id,game_id,status,payload,answer_key from challenges order by game_id,id`)
	defer rows.Close()
	out := []Challenge{}
	for rows.Next() {
		var ch Challenge
		rows.Scan(&ch.ID, &ch.GameID, &ch.Status, &ch.Payload, &ch.AnswerKey)
		out = append(out, ch)
	}
	c.JSON(200, out)
}
func createChallenge(c *gin.Context) {
	var ch Challenge
	var diff int
	if c.BindJSON(&ch) != nil || ch.ID == "" {
		c.JSON(400, gin.H{"error": "id and game required"})
		return
	}
	diff = 2
	_, err := db.Exec(c, `insert into challenges(id,game_id,difficulty,payload,answer_key) values($1,$2,$3,$4,$5)
		on conflict (id) do update set game_id=excluded.game_id,payload=excluded.payload,answer_key=excluded.answer_key`,
		ch.ID, ch.GameID, diff, ch.Payload, ch.AnswerKey)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(201, ch)
}
func patchChallenge(c *gin.Context) {
	var in struct {
		Status    string          `json:"status"`
		Payload   json.RawMessage `json:"payload"`
		AnswerKey json.RawMessage `json:"answer_key"`
	}
	c.BindJSON(&in)
	q := `update challenges set `
	args := []any{}
	n := 1
	if in.Status != "" {
		q += fmt.Sprintf(`status=$%d,`, n)
		args = append(args, in.Status)
		n++
	}
	if len(in.Payload) > 0 {
		q += fmt.Sprintf(`payload=$%d,`, n)
		args = append(args, in.Payload)
		n++
	}
	if len(in.AnswerKey) > 0 {
		q += fmt.Sprintf(`answer_key=$%d,`, n)
		args = append(args, in.AnswerKey)
		n++
	}
	q = strings.TrimSuffix(q, ",") + fmt.Sprintf(` where id=$%d`, n)
	args = append(args, c.Param("id"))
	db.Exec(c, q, args...)
	c.JSON(200, gin.H{"ok": true})
}
func publishDaily(c *gin.Context) {
	var in struct {
		Date string `json:"date"`
	}
	c.BindJSON(&in)
	if in.Date == "" {
		in.Date = time.Now().UTC().Format("2006-01-02")
	}
	for g := range dailyRounds {
		if err := publishOne(c, g, in.Date); err != nil {
			c.JSON(422, gin.H{"error": err.Error()})
			return
		}
	}
	c.JSON(200, gin.H{"date": in.Date, "published": true})
}

// distributionHandler returns accumulated real-play counts for a Majority challenge (seeded shares remain the scoring baseline).
func distributionHandler(c *gin.Context) {
	rows, err := db.Query(c, `select canonical, respondent_count from answer_distributions where challenge_id=$1 order by respondent_count desc`, c.Param("id"))
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var name string
		var n int64
		rows.Scan(&name, &n)
		out = append(out, gin.H{"canonical": name, "count": n})
	}
	c.JSON(200, out)
}
