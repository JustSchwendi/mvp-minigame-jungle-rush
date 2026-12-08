import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function localDatabase(directory) {
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, 'leaderboard.sqlite'));
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8').replace('CREATE UNIQUE INDEX IF NOT EXISTS scores_player_category ON scores(player_id, category);', ''));
  for (const [table, column, definition] of [['players', 'deleted', 'INTEGER NOT NULL DEFAULT 0'], ['scores', 'evaluated', 'INTEGER'], ['scores', 'first_correct', 'INTEGER']]) {
    if (!db.prepare(`PRAGMA table_info(${table})`).all().some(item => item.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
  if (!db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'scores_player_category'").get()) {
    const duplicates = db.prepare('SELECT 1 FROM scores GROUP BY player_id, category HAVING COUNT(*) > 1 LIMIT 1').get();
    if (duplicates) db.prepare('VACUUM INTO ?').run(join(directory, `leaderboard-before-best-only-${Date.now()}.sqlite`));
    db.exec(readFileSync(new URL('./migrate-003.sql', import.meta.url), 'utf8'));
  }
  return {
    close() { db.close(); },
    async batch(statements) {
      db.exec('BEGIN');
      try { for (const statement of statements) await statement.run(); db.exec('COMMIT'); }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    },
    prepare(sql) {
      const stmt = db.prepare(sql);
      return { bind(...values) { return {
        async run() { return stmt.run(...values); },
        async first() { return stmt.get(...values) ?? null; },
        async all() { return { results: stmt.all(...values) }; },
      }; } };
    },
  };
}
