-- Run once on databases created before teacher statistics and moderation were added.
ALTER TABLE players ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE scores ADD COLUMN evaluated INTEGER;
ALTER TABLE scores ADD COLUMN first_correct INTEGER;
CREATE TABLE IF NOT EXISTS admin_attempts (ip_hash TEXT PRIMARY KEY, failures INTEGER NOT NULL, reset_at INTEGER NOT NULL);
