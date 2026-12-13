-- Meridian schema draft (PostgreSQL). Apply via goose migrations in Phase 1; this file is the design artefact.
-- Shared session lifecycle, game-specific payloads in JSONB validated by scoring module.

create table users (
  id uuid primary key default gen_random_uuid(),
  email text unique, display_name text not null,
  created_at timestamptz not null default now()
);
create table user_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  guest_token text unique,            -- guest sessions before registration
  xp bigint not null default 0, level int not null default 1,
  streak_days int not null default 0, longest_streak int not null default 0,
  last_daily_date date, updated_at timestamptz not null default now()
);

create table games (id text primary key, category text not null, title text not null);
create table challenges (
  id uuid primary key default gen_random_uuid(),
  game_id text not null references games(id),
  kind text not null,                  -- orbit.giza / scale.population / ...
  difficulty smallint not null default 2 check (difficulty between 1 and 3),
  status text not null default 'draft' check (status in ('draft','validated','published','archived')),
  payload jsonb not null,              -- display fields only; secrets (truth coords/answers) in answer_key
  answer_key jsonb not null,           -- server-only: coords, accepted origins, numeric truth, majority set
  source text, source_year int, scoring_version text not null default 'v1',
  created_by uuid references users(id), created_at timestamptz not null default now()
);
create table daily_challenges (
  id uuid primary key default gen_random_uuid(),
  game_id text not null references games(id),
  date_utc date not null, challenge_ids uuid[] not null,
  scoring_version text not null default 'v1', status text not null default 'draft',
  unique (game_id, date_utc)
);

create table game_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id), guest_token text,
  game_id text not null, mode text not null check (mode in ('daily','practice','multiplayer','async')),
  daily_date date, scoring_version text not null default 'v1',
  status text not null default 'in_progress' check (status in ('in_progress','finished')),
  total_score int, started_at timestamptz not null default now(), finished_at timestamptz
);
create unique index one_ranked_daily_attempt on game_sessions (user_id, game_id, daily_date) where mode = 'daily' and user_id is not null;
create table game_rounds (
  session_id uuid not null references game_sessions(id) on delete cascade,
  round_no int not null, challenge_id uuid not null references challenges(id),
  answer jsonb not null, score int not null, detail jsonb, submitted_at timestamptz not null default now(),
  primary key (session_id, round_no)
);

create table multiplayer_rooms (
  code text primary key, host_user uuid references users(id), game_id text not null,
  state text not null default 'lobby', settings jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table multiplayer_room_players (
  room_code text not null references multiplayer_rooms(code) on delete cascade,
  user_id uuid references users(id), guest_token text, joined_at timestamptz not null default now(),
  primary key (room_code, coalesce(user_id::text, guest_token))
);
create table answer_aliases (
  challenge_id uuid not null references challenges(id) on delete cascade,
  alias_normalized text not null, canonical text not null, primary key (challenge_id, alias_normalized)
);
create table answer_distributions (
  challenge_id uuid not null references challenges(id) on delete cascade,
  canonical text not null, respondent_count bigint not null, updated_at timestamptz not null default now(),
  primary key (challenge_id, canonical)
);
create table achievements (id text primary key, title text not null, rule jsonb not null);
create table user_achievements (
  user_id uuid not null references users(id) on delete cascade, achievement_id text not null references achievements(id),
  earned_at timestamptz not null default now(), primary key (user_id, achievement_id)
);
create table leaderboards (
  scope text not null, game_id text, period_start date not null,
  user_id uuid not null references users(id), score int not null,
  primary key (scope, game_id, period_start, user_id)
);
