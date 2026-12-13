-- +goose Up
alter table game_sessions add column if not exists settings jsonb not null default '{}';
-- +goose Down
alter table game_sessions drop column if exists settings;
