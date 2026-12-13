-- +goose Up
alter table challenges add column if not exists seed_order int not null default 1000000;
-- +goose Down
alter table challenges drop column if exists seed_order;
