import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localDatabase } from '../backend/local.js';
import { handleApi } from '../backend/api.js';

test('teacher search includes players without scores and score categories stay separate', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'jungle-api-'));
  const db = localDatabase(directory);
  const secret = 'test-secret-12345';
  try {
    const call = (path, body) => handleApi(new Request(`http://localhost${path}`, body ? { method: 'POST', body: JSON.stringify(body), headers: { 'X-Jungle-Request': '1' } } : {}), db, secret);
    const playerId = 'a'.repeat(32), secondId = 'b'.repeat(32);
    assert.equal((await call('/api/players', { id: playerId, name: 'Änne' })).status, 200);
    assert.equal((await call('/api/players', { id: secondId, name: 'Ben' })).status, 200);
    assert.deepEqual((await (await call('/api/players?q=%C3%A4nne')).json()).players.map(p => p.name), ['Änne']);
    assert.equal((await (await call('/api/players?q=Ben')).json()).players.length, 1);
    const category = 'rush:4:10:0:-:false:type-product-varied';
    const round = { roundId: 'abc-123', category, stats: { points: 400, correct: 3, evaluated: 4, firstCorrect: 2, fastest: 600 } };
    assert.equal((await call('/api/scores', { playerId, round })).status, 200);
    assert.equal((await call('/api/scores', { playerId, round })).status, 200);
    assert.equal((await call('/api/scores', { playerId, round: { ...round, category: 'unbounded-category' } })).status, 400);
    const result = await (await call(`/api/scores?category=${encodeURIComponent(category)}&players=${playerId}`)).json();
    assert.equal(result.scores.length, 1);
    assert.equal(result.scores[0].points, 400);
    assert.equal(result.scores[0].evaluated, 4);
    assert.equal(result.scores[0].first_correct, 2);
    const oldTime = Date.now() - 7200000;
    await db.prepare('UPDATE scores SET created_at = ? WHERE player_id = ? AND category = ?').bind(oldTime, playerId, category).run();
    const lower = { ...round, roundId: 'abc-124', stats: { points: 300, correct: 5, evaluated: 6, firstCorrect: 5, fastest: 300 } };
    await call('/api/scores', { playerId, round: lower });
    const tied = { ...round, roundId: 'abc-126' };
    await call('/api/scores', { playerId, round: tied });
    const best = (await (await call(`/api/scores?category=${encodeURIComponent(category)}&players=${playerId}`)).json()).scores[0];
    assert.equal(best.points, 400);
    assert.equal(best.last_update, oldTime);
    assert.equal((await (await call(`/api/scores?category=${encodeURIComponent(category)}&players=${playerId}&recent=1`)).json()).scores.length, 0);
    const higher = { ...round, roundId: 'abc-125', stats: { ...round.stats, points: 600 } };
    await call('/api/scores', { playerId, round: higher });
    const recent = (await (await call(`/api/scores?category=${encodeURIComponent(category)}&players=${playerId}&recent=1`)).json()).scores;
    assert.equal(recent.length, 1);
    assert.equal(recent[0].points, 600);
    assert.ok(recent[0].last_update > oldTime);
    await db.prepare('UPDATE scores SET created_at = 0 WHERE player_id = ? AND category = ?').bind(playerId, category).run();
    assert.equal((await (await call(`/api/scores?category=${encodeURIComponent(category)}&players=${playerId}`)).json()).scores.length, 0);
    assert.equal((await db.prepare('SELECT COUNT(*) AS count FROM scores WHERE player_id = ?').bind(playerId).first()).count, 1);
    assert.equal(best.fastest, 600);
    assert.equal(best.correct, 3);
    assert.equal((await call('/api/moderate', { action: 'rename', playerId, name: 'Neue Änne', password: 'wrong-password', actorId: secondId })).status, 401);
    const auditResponse = await call('/api/admin-audit', { password: secret, actorId: secondId });
    const audit = await auditResponse.text();
    assert.match(audit, /Ben/);
    assert.doesNotMatch(audit, /wrong-password|test-secret/);
    assert.equal((await call('/api/moderate', { action: 'rename', playerId, name: 'Neue Änne', password: secret })).status, 200);
    assert.equal((await (await call('/api/players', { id: playerId, name: 'Änne' })).json()).name, 'Neue Änne');
    assert.equal((await call('/api/moderate', { action: 'delete', playerId, password: secret })).status, 200);
    assert.equal((await call('/api/players', { id: playerId, name: 'Änne' })).status, 410);
    assert.equal((await (await call(`/api/scores?category=${encodeURIComponent(category)}&players=${playerId}`)).json()).scores.length, 0);
    assert.equal((await (await call(`/api/scores?category=rush%3A4%3A9%3A0&players=${playerId}`)).json()).scores.length, 0);
    assert.equal((await call('/api/scores', { playerId, round: { ...round, stats: { ...round.stats, correct: 5 } } })).status, 400);
  } finally { db.close(); unlinkSync(join(directory, 'leaderboard.sqlite')); rmdirSync(directory); }
});
import { DatabaseSync } from 'node:sqlite';

test('existing records migrate without inventing statistics; moderation requires a secret and blocks guessing', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'jungle-migrate-'));
  const path = join(directory, 'leaderboard.sqlite');
  const old = new DatabaseSync(path);
  old.exec(`CREATE TABLE players (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE scores (player_id TEXT NOT NULL, round_id TEXT NOT NULL, category TEXT NOT NULL, points INTEGER NOT NULL, correct INTEGER NOT NULL, fastest INTEGER, created_at INTEGER NOT NULL, PRIMARY KEY (player_id, round_id));
    INSERT INTO players VALUES ('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'Alt', 1);
    INSERT INTO scores VALUES ('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'old-1', 'rush:2:1:0:-:false', 500, 7, 400, 1);`);
  old.close();
  const db = localDatabase(directory);
  try {
    const request = (path, body) => new Request(`http://localhost${path}`, body ? { method: 'POST', body: JSON.stringify(body), headers: { 'X-Jungle-Request': '1' } } : {});
    const scores = await (await handleApi(request('/api/scores?category=rush%3A2%3A1%3A0%3A-%3Afalse&players=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), db)).json();
    assert.equal(scores.scores[0].points, 500);
    assert.equal(scores.scores[0].evaluated, null);
    assert.equal(scores.scores[0].first_correct, null);
    const body = { action: 'delete', playerId: 'a'.repeat(32), password: 'nope' };
    assert.equal((await handleApi(request('/api/moderate', body), db)).status, 503);
    for (let i = 0; i < 5; i++) assert.equal((await handleApi(request('/api/moderate', body), db, 'test-secret-12345')).status, 401);
    assert.equal((await handleApi(request('/api/moderate', body), db, 'test-secret-12345')).status, 429);
  } finally { db.close(); unlinkSync(path); rmdirSync(directory); }
});
import { readdirSync } from 'node:fs';

test('best-only migration backs up and retains the highest previous score', () => {
  const directory = mkdtempSync(join(tmpdir(), 'jungle-compact-'));
  const path = join(directory, 'leaderboard.sqlite');
  const old = new DatabaseSync(path);
  old.exec(`CREATE TABLE players (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE scores (player_id TEXT NOT NULL, round_id TEXT NOT NULL, category TEXT NOT NULL, points INTEGER NOT NULL, correct INTEGER NOT NULL, fastest INTEGER, created_at INTEGER NOT NULL, evaluated INTEGER, first_correct INTEGER, PRIMARY KEY(player_id, round_id));
    INSERT INTO scores VALUES ('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','one','rush:2:1:0:-:false',100,1,400,1,1,1);
    INSERT INTO scores VALUES ('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','two','rush:2:1:0:-:false',200,2,500,2,2,2);`);
  old.close();
  const db = localDatabase(directory);
  try {
    const backupName = readdirSync(directory).find(name => name.startsWith('leaderboard-before-best-only-'));
    assert.ok(backupName);
    const backup = new DatabaseSync(join(directory, backupName));
    assert.equal(backup.prepare('SELECT COUNT(*) AS n FROM scores').get().n, 2);
    backup.close();
    const current = new DatabaseSync(path);
    assert.equal(current.prepare('SELECT COUNT(*) AS n FROM scores').get().n, 1);
    assert.equal(current.prepare('SELECT points FROM scores').get().points, 200);
    current.close();
  } finally { db.close(); for (const name of readdirSync(directory)) unlinkSync(join(directory, name)); rmdirSync(directory); }
});

test('security regressions: request header, empty search, control characters in name, fast rounds, lockout release', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'jungle-security-'));
  const db = localDatabase(directory);
  const secret = 'test-secret-12345';
  try {
    const call = (path, init) => handleApi(new Request(`http://localhost${path}`, init), db, secret);
    const post = body => ({ method: 'POST', body: JSON.stringify(body), headers: { 'X-Jungle-Request': '1' } });
    const playerId = 'c'.repeat(32);
    // Simple-Request-CSRF: POST ohne Custom-Header wird abgelehnt.
    assert.equal((await call('/api/players', { method: 'POST', body: JSON.stringify({ id: playerId, name: 'OhneHeader' }) })).status, 400);
    // Steuer-/Formatzeichen im Roh-Namen werden abgelehnt (Bidi-Override, Zero-Width, NUL).
    assert.equal((await call('/api/players', post({ id: playerId, name: 'A‮B' }))).status, 400);
    assert.equal((await call('/api/players', post({ id: playerId, name: 'A​B' }))).status, 400);
    assert.equal((await call('/api/players', post({ id: playerId, name: 'A\u0000B' }))).status, 400);
    assert.equal((await call('/api/players', post({ id: playerId, name: 'Anna' }))).status, 200);
    // Leere Suchanfrage liefert nicht mehr die gesamte Namensliste.
    assert.equal((await call('/api/players?q=')).status, 400);
    assert.equal((await (await call('/api/players?q=Anna')).json()).players.length, 1);
    // fastest=200 ms wird akzeptiert (legitime schnelle Lösung); nur unter Engine-Minimum abgelehnt.
    const category = 'rush:4:10:0:-:false:type-product-varied';
    const round = { roundId: 'sec-1', category, stats: { points: 100, correct: 2, evaluated: 2, firstCorrect: 2, fastest: 200 } };
    assert.equal((await call('/api/scores', post({ playerId, round }))).status, 200);
    assert.equal((await call('/api/scores', post({ playerId, round: { ...round, roundId: 'sec-2', stats: { ...round.stats, fastest: 109 } } }))).status, 400);
    // Falsche Kennwörter sperren die IP; korrektes Kennwort hebt den Lockout wieder auf.
    for (let i = 0; i < 5; i++) assert.equal((await call('/api/admin-verify', post({ password: 'falsch', actorId: playerId }))).status, 401);
    assert.equal((await call('/api/admin-verify', post({ password: 'falsch', actorId: playerId }))).status, 429);
    assert.equal((await call('/api/admin-verify', post({ password: secret, actorId: playerId }))).status, 200);
    assert.equal((await call('/api/admin-verify', post({ password: 'falsch', actorId: playerId }))).status, 401);
  } finally { db.close(); unlinkSync(join(directory, 'leaderboard.sqlite')); rmdirSync(directory); }
});
