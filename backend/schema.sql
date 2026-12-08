CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS players_name ON players(name);
CREATE TABLE IF NOT EXISTS scores (player_id TEXT NOT NULL, round_id TEXT NOT NULL, category TEXT NOT NULL, points INTEGER NOT NULL, correct INTEGER NOT NULL, fastest INTEGER, created_at INTEGER NOT NULL, evaluated INTEGER, first_correct INTEGER, PRIMARY KEY (player_id, round_id));
CREATE INDEX IF NOT EXISTS scores_category_player ON scores(category, player_id);
CREATE TABLE IF NOT EXISTS admin_attempts (ip_hash TEXT PRIMARY KEY, failures INTEGER NOT NULL, reset_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor TEXT NOT NULL, reason TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS scores_player_category ON scores(player_id, category);
