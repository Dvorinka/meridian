-- +goose Up
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique, password_hash text, display_name text not null default '',
  kind text not null default 'account' check (kind in ('account','guest')),
  created_at timestamptz not null default now()
);
create table if not exists sessions_auth (
  token_hash text primary key, user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists user_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  xp bigint not null default 0, streak_days int not null default 0, longest_streak int not null default 0,
  last_daily_date date, best jsonb not null default '{}', updated_at timestamptz not null default now()
);
create table if not exists challenges (
  id text primary key, game_id text not null, difficulty smallint not null default 2,
  status text not null default 'published' check (status in ('draft','validated','published','archived')),
  payload jsonb not null, answer_key jsonb not null,
  source text, source_year int, scoring_version text not null default 'v1',
  created_at timestamptz not null default now()
);
create table if not exists daily_challenges (
  game_id text not null, date_utc date not null, challenge_ids text[] not null,
  scoring_version text not null default 'v1', status text not null default 'published',
  primary key (game_id, date_utc)
);
create table if not exists game_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id), game_id text not null,
  mode text not null check (mode in ('daily','practice')),
  daily_date date, scoring_version text not null default 'v1',
  status text not null default 'in_progress' check (status in ('in_progress','finished')),
  total_score int, started_at timestamptz not null default now(), finished_at timestamptz
);
create unique index if not exists one_ranked_daily_attempt on game_sessions (user_id, game_id, daily_date)
  where mode = 'daily' and user_id is not null;
create table if not exists game_rounds (
  session_id uuid not null references game_sessions(id) on delete cascade,
  round_no int not null, challenge_id text not null references challenges(id),
  answer jsonb not null, score int not null, submitted_at timestamptz not null default now(),
  primary key (session_id, round_no)
);
create table if not exists rooms (
  code text primary key, host_user uuid references users(id), game_id text not null,
  state text not null default 'lobby', settings jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists room_players (
  room_code text not null references rooms(code) on delete cascade,
  user_id uuid not null references users(id), joined_at timestamptz not null default now(),
  primary key (room_code, user_id)
);
create table if not exists answer_distributions (
  challenge_id text not null references challenges(id) on delete cascade,
  canonical text not null, respondent_count bigint not null default 0,
  updated_at timestamptz not null default now(), primary key (challenge_id, canonical)
);
-- +goose Down
drop table if exists answer_distributions, room_players, rooms, game_rounds, game_sessions, daily_challenges, challenges, user_profiles, sessions_auth, users;
