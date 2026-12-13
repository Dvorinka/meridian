package main

import (
	"context"
	crand "crypto/rand"
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
	"github.com/gin-gonic/gin"
)

// In-memory room hub. ponytail: single-instance rooms in memory, persisted rows for create/join; upgrade to Dragonfly pub/sub when multi-instance relay is needed.

type Room struct {
	Code      string
	Game      string
	Host      string
	Players   map[string]string // userID -> display name
	IDs       []string
	Round     int
	Submitted map[string]Answer
	Scores    map[string]int
	mu        sync.Mutex
	conns     map[string]*websocket.Conn // userID -> conn
}

var (
	roomsMu sync.Mutex
	rooms   = map[string]*Room{}
)

func roomCode() string {
	const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
	b := make([]byte, 6)
	crand.Read(b)
	for i, x := range b {
		b[i] = letters[int(x)%len(letters)]
	}
	return string(b)
}

func createRoom(c *gin.Context) {
	var in struct {
		Game   string `json:"game"`
		Rounds int    `json:"rounds"`
	}
	if c.BindJSON(&in) != nil || dailyRounds[in.Game] == 0 {
		c.JSON(400, gin.H{"error": "game required"})
		return
	}
	if in.Rounds <= 0 || in.Rounds > 10 {
		in.Rounds = dailyRounds[in.Game]
	}
	code := roomCode()
	ids := pickRoomIDs(c, in.Game, in.Rounds)
	r := &Room{Code: code, Game: in.Game, Host: uid(c), Players: map[string]string{}, IDs: ids, Round: 0, Submitted: map[string]Answer{}, Scores: map[string]int{}, conns: map[string]*websocket.Conn{}}
	if uid(c) != "" {
		r.Players[uid(c)] = displayName(c, uid(c))
		db.Exec(c, `insert into rooms(code,host_user,game_id,settings) values($1,nullif($2,'')::uuid,$3,$4) on conflict(code) do nothing`, code, uid(c), in.Game, fmt.Sprintf(`{"rounds":%d}`, in.Rounds))
		db.Exec(c, `insert into room_players(room_code,user_id) values($1,$2) on conflict do nothing`, code, uid(c))
	}
	roomsMu.Lock()
	rooms[code] = r
	roomsMu.Unlock()
	c.JSON(201, gin.H{"code": code, "game": in.Game})
}

func pickRoomIDs(c *gin.Context, game string, n int) []string {
	rows, _ := db.Query(c, `select id from challenges where game_id=$1 and status='published'`, game)
	all := []string{}
	for rows.Next() {
		var id string
		rows.Scan(&id)
		all = append(all, id)
	}
	rows.Close()
	rand.Shuffle(len(all), func(i, j int) { all[i], all[j] = all[j], all[i] })
	if n > len(all) {
		n = len(all)
	}
	return all[:n]
}

func joinRoom(c *gin.Context) {
	roomsMu.Lock()
	r, ok := rooms[c.Param("code")]
	roomsMu.Unlock()
	if !ok || uid(c) == "" {
		c.JSON(404, gin.H{"error": "room not found"})
		return
	}
	r.mu.Lock()
	if len(r.Players) >= 8 {
		r.mu.Unlock()
		c.JSON(409, gin.H{"error": "room full"})
		return
	}
	r.Players[uid(c)] = displayName(c, uid(c))
	r.mu.Unlock()
	db.Exec(c, `insert into room_players(room_code,user_id) values($1,$2) on conflict do nothing`, r.Code, uid(c))
	c.JSON(200, gin.H{"code": r.Code, "players": len(r.Players)})
}

func displayName(c *gin.Context, id string) string {
	var n string
	db.QueryRow(c, `select display_name from users where id=$1`, id).Scan(&n)
	if n == "" {
		return "Guest"
	}
	return n
}

func (r *Room) broadcast(v any) {
	b, _ := json.Marshal(v)
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, conn := range r.conns {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		conn.Write(ctx, websocket.MessageText, b)
		cancel()
	}
}

func wsRoom(c *gin.Context) {
	code := strings.ToUpper(c.Param("code"))
	roomsMu.Lock()
	r, ok := rooms[code]
	roomsMu.Unlock()
	if !ok {
		c.JSON(404, gin.H{"error": "room not found"})
		return
	}
	tok := c.Query("token")
	if tok == "" {
		c.JSON(401, gin.H{"error": "token required (guest token)"})
		return
	}
	// Resolve guest token to user without gin identity middleware (WS upgrade).
	c.Request.Header.Set("X-Guest-Token", tok)
	ident, err := resolveUser(c)
	if err != nil {
		c.JSON(401, gin.H{"error": "unauthorized"})
		return
	}
	conn, err := websocket.Accept(c.Writer, c.Request, &websocket.AcceptOptions{OriginPatterns: []string{"*"}})
	if err != nil {
		return
	}
	defer conn.CloseNow()
	r.mu.Lock()
	r.conns[ident.UserID] = conn
	r.Players[ident.UserID] = displayName(c, ident.UserID)
	r.mu.Unlock()
	defer func() { r.mu.Lock(); delete(r.conns, ident.UserID); r.mu.Unlock() }()
	conn.Write(context.Background(), websocket.MessageText, mustJSON(map[string]any{"type": "welcome", "user_id": ident.UserID, "name": r.Players[ident.UserID], "is_host": ident.UserID == r.Host}))
	r.broadcast(map[string]any{"type": "lobby", "players": playerList(r), "game": r.Game, "rounds": len(r.IDs)})
	ctx := context.Background()
	for {
		_, data, err := conn.Read(ctx)
		if err != nil {
			return
		}
		var msg struct {
			Type   string `json:"type"`
			Answer Answer `json:"answer"`
		}
		if json.Unmarshal(data, &msg) != nil {
			continue
		}
		switch msg.Type {
		case "start":
			if ident.UserID != r.Host {
				continue
			}
			r.mu.Lock()
			r.Round = 0
			r.Submitted = map[string]Answer{}
			r.mu.Unlock()
			ch := r.publicRound(0)
			r.broadcast(map[string]any{"type": "round", "round": 1, "challenge": ch})
		case "submit":
			r.mu.Lock()
			if r.Round >= len(r.IDs) {
				r.mu.Unlock()
				continue
			}
			r.Submitted[ident.UserID] = msg.Answer
			allIn := len(r.Submitted) >= len(r.Players) && len(r.Players) > 0
			r.mu.Unlock()
			r.broadcast(map[string]any{"type": "waiting", "submitted": submissionCount(r), "players": len(r.Players)})
			if allIn {
				r.reveal(c)
			}
		case "reveal":
			if ident.UserID == r.Host {
				r.reveal(c)
			}
		case "next":
			if ident.UserID != r.Host {
				continue
			}
			r.mu.Lock()
			r.Round++
			r.Submitted = map[string]Answer{}
			rnd := r.Round
			r.mu.Unlock()
			if rnd >= len(r.IDs) {
				r.broadcast(map[string]any{"type": "final", "scores": r.SnapshotScores()})
			} else {
				r.broadcast(map[string]any{"type": "round", "round": rnd + 1, "challenge": r.publicRound(rnd)})
			}
		}
	}
}

func playerList(r *Room) []struct {
	ID   string `json:"id"`
	Name string `json:"name"`
} {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := []struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}{}
	for id, n := range r.Players {
		out = append(out, struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		}{id, n})
	}
	return out
}
func submissionCount(r *Room) int { r.mu.Lock(); defer r.mu.Unlock(); return len(r.Submitted) }
func (r *Room) SnapshotScores() map[string]int {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := map[string]int{}
	for k, v := range r.Scores {
		out[k] = v
	}
	return out
}
func (r *Room) publicRound(i int) json.RawMessage {
	if i >= len(r.IDs) {
		return nil
	}
	var ch Challenge
	db.QueryRow(context.Background(), `select id,game_id,payload,answer_key from challenges where id=$1`, r.IDs[i]).Scan(&ch.ID, &ch.GameID, &ch.Payload, &ch.AnswerKey)
	return publicChallenge(ch).Payload
}
func (r *Room) reveal(c *gin.Context) {
	r.mu.Lock()
	subs := map[string]Answer{}
	for k, v := range r.Submitted {
		subs[k] = v
	}
	idx := r.Round
	r.mu.Unlock()
	if idx >= len(r.IDs) {
		return
	}
	var ch Challenge
	db.QueryRow(c, `select id,game_id,payload,answer_key from challenges where id=$1`, r.IDs[idx]).Scan(&ch.ID, &ch.GameID, &ch.Payload, &ch.AnswerKey)
	results := []map[string]any{}
	r.mu.Lock()
	for uid_, ans := range subs {
		s, rev := scoreAnswer(ch, ans)
		r.Scores[uid_] += s
		results = append(results, map[string]any{"user": r.Players[uid_], "user_id": uid_, "score": s, "reveal": rev})
	}
	r.mu.Unlock()
	r.broadcast(map[string]any{"type": "reveal", "round": idx + 1, "results": results, "standings": r.SnapshotScores()})
}

var _ = http.MethodGet
