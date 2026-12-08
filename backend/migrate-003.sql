-- Preserve only the best score per player and category. Back up the database before applying.
DELETE FROM scores WHERE rowid IN (
  SELECT rowid FROM (SELECT rowid, ROW_NUMBER() OVER (PARTITION BY player_id, category ORDER BY points DESC, created_at DESC, round_id DESC) AS position FROM scores) WHERE position > 1
);
CREATE UNIQUE INDEX IF NOT EXISTS scores_player_category ON scores(player_id, category);
CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor TEXT NOT NULL, reason TEXT NOT NULL);
