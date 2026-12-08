const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const idPattern = /^[a-f0-9]{32}$/;
const categoryPattern = /^[a-z0-9,:-]{1,250}$/;
const bounded = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
function validScoreCategory(category) {
  if (!categoryPattern.test(category ?? '')) return false;
  const [mode, grade, rows, pace, input, review, scope, ...rest] = category.split(':');
  const nums = rows?.split(',').map(Number) ?? [];
  if (rest.length || !['2', '3', '4'].includes(grade) || !nums.length || nums.some((n, i) => !bounded(n, 1, 10) || String(n) !== rows.split(',')[i] || (i > 0 && n <= nums[i - 1])) || !['true', 'false'].includes(review)) return false;
  const paceOK = mode === 'rush' ? ['0', '30000', '60000', '90000', 'challenge-v1'].includes(pace) : mode === 'practice' ? pace === '0' : mode === 'master' && ['0', 'challenge-v1'].includes(pace);
  if (!paceOK || (mode === 'rush' ? input !== '-' : !['mixed', 'choices', 'keypad'].includes(input))) return false;
  if (grade === '2') return scope === undefined;
  const scopes = ['type-product-varied', 'type-scale10-varied', 'type-scale10-expert'];
  if (grade === '4') scopes.push('type-scale100-varied', 'type-scale100-expert');
  return scopes.includes(scope);
}

const validName = name => typeof name === 'string' && name.trim().replace(/\s+/gu, ' ').length >= 1 && name.trim().replace(/\s+/gu, ' ').length <= 30 && !/[\p{Cc}<>]/u.test(name);
async function matchesPassword(candidate, secret) {
  const encoder = new TextEncoder();
  const options = { name: 'HMAC', hash: 'SHA-256' };
  const candidateKey = await crypto.subtle.importKey('raw', encoder.encode(candidate), options, false, ['sign']);
  const secretKey = await crypto.subtle.importKey('raw', encoder.encode(secret), options, false, ['verify']);
  const message = encoder.encode('jungle-admin-check-v1');
  const signature = await crypto.subtle.sign('HMAC', candidateKey, message);
  return crypto.subtle.verify('HMAC', secretKey, signature, message);
}
async function auditFailure(db, actorId, reason, auditLog) {
  const actor = idPattern.test(actorId ?? '') ? await db.prepare('SELECT name FROM players WHERE id = ? AND deleted = 0').bind(actorId).first() : null;
  const entry = { at: Date.now(), actor: actor?.name ?? 'Unbekannt', reason };
  await db.prepare('INSERT INTO admin_audit (at, actor, reason) VALUES (?, ?, ?)').bind(entry.at, entry.actor, entry.reason).run();
  await db.prepare('DELETE FROM admin_audit WHERE id NOT IN (SELECT id FROM admin_audit ORDER BY id DESC LIMIT 10000)').bind().run();
  if (auditLog) await auditLog(entry);
}
async function authorize(request, db, secret, candidate, actorId, auditLog) {
  if (typeof secret !== 'string' || secret.length < 12) return json({ error: 'Das Masterkennwort ist auf dem Server noch nicht eingerichtet.' }, 503);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip)));
  const ipHash = Array.from(digest, value => value.toString(16).padStart(2, '0')).join('');
  const now = Date.now();
  const attempt = await db.prepare('SELECT failures, reset_at FROM admin_attempts WHERE ip_hash = ?').bind(ipHash).first();
  if (attempt && attempt.reset_at > now && attempt.failures >= 5) {
    await auditFailure(db, actorId, 'gesperrt', auditLog);
    return json({ error: 'Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.' }, 429);
  }
  if (typeof candidate !== 'string' || candidate.length > 256 || !candidate || !await matchesPassword(candidate, secret)) {
    await db.prepare('INSERT INTO admin_attempts (ip_hash, failures, reset_at) VALUES (?, 1, ?) ON CONFLICT(ip_hash) DO UPDATE SET failures = CASE WHEN reset_at <= ? THEN 1 ELSE failures + 1 END, reset_at = CASE WHEN reset_at <= ? THEN excluded.reset_at ELSE reset_at END').bind(ipHash, now + 900000, now, now).run();
    await auditFailure(db, actorId, 'falsches Kennwort', auditLog);
    return json({ error: 'Masterkennwort nicht richtig.' }, 401);
  }
  await db.prepare('DELETE FROM admin_attempts WHERE ip_hash = ?').bind(ipHash).run();
  return null;
}

export async function handleApi(request, db, adminPassword, auditLog) {
  const url = new URL(request.url);
  if (!db) return json({ error: 'Datenbank nicht verbunden.' }, 503);
  try {
    if (request.method === 'POST') {
      if (Number(request.headers.get('content-length') ?? 0) > 4096) return json({ error: 'Anfrage zu groß.' }, 413);
      const reader = request.body?.getReader();
      const decoder = new TextDecoder();
      let text = '', size = 0;
      if (reader) {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 4096) { await reader.cancel(); return json({ error: 'Anfrage zu groß.' }, 413); }
          text += decoder.decode(value, { stream: true });
        }
        text += decoder.decode();
      }
      let body;
      try { body = JSON.parse(text); } catch { return json({ error: 'Ungültige Anfrage.' }, 400); }
      if (url.pathname === '/api/players') {
        const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/gu, ' ') : '';
        if (!idPattern.test(body.id ?? '') || !validName(name)) return json({ error: 'Bitte gib einen Namen mit höchstens 30 Zeichen ein.' }, 400);
        await db.prepare('INSERT OR IGNORE INTO players (id, name, created_at) VALUES (?, ?, ?)').bind(body.id, name, Date.now()).run();
        const player = await db.prepare('SELECT name, deleted FROM players WHERE id = ?').bind(body.id).first();
        if (player.deleted) return json({ error: 'Spielerprofil wurde gelöscht.' }, 410);
        return json({ ok: true, name: player.name });
      }
      if (url.pathname === '/api/admin-verify' || url.pathname === '/api/admin-audit') {
        const denied = await authorize(request, db, adminPassword, body.password, body.actorId, auditLog);
        if (denied) return denied;
        if (url.pathname === '/api/admin-verify') return json({ ok: true });
        const records = await db.prepare('SELECT at, actor, reason FROM admin_audit ORDER BY id DESC LIMIT 10000').bind().all();
        return new Response(records.results.map(entry => JSON.stringify(entry)).join('\n') + (records.results.length ? '\n' : ''), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'attachment; filename=admin_audit.log', 'Cache-Control': 'no-store' } });
      }
      if (url.pathname === '/api/moderate') {
        if (!idPattern.test(body.playerId ?? '') || !['rename', 'delete'].includes(body.action) || (body.action === 'rename' && !validName(body.name))) return json({ error: 'Ungültige Eingabe.' }, 400);
        const denied = await authorize(request, db, adminPassword, body.password, body.actorId, auditLog);
        if (denied) return denied;
        const player = await db.prepare('SELECT id FROM players WHERE id = ? AND deleted = 0').bind(body.playerId).first();
        if (!player) return json({ error: 'Kind nicht gefunden.' }, 404);
        if (body.action === 'rename') {
          await db.prepare('UPDATE players SET name = ? WHERE id = ? AND deleted = 0').bind(body.name.trim().replace(/\s+/gu, ' '), body.playerId).run();
        } else {
          await db.batch([
            db.prepare('UPDATE players SET deleted = 1, name = ? WHERE id = ?').bind('', body.playerId),
            db.prepare('DELETE FROM scores WHERE player_id = ?').bind(body.playerId),
          ]);
        }
        return json({ ok: true });
      }
      if (url.pathname === '/api/scores') {
        const { playerId, round } = body;
        const stats = round?.stats;
        if (!idPattern.test(playerId ?? '') || !/^[a-z0-9-]{1,64}$/.test(round?.roundId ?? '') || !validScoreCategory(round?.category) ||
            !bounded(stats?.points, 1, 1000000) || !bounded(stats?.correct, 1, 10000) || !bounded(stats?.evaluated, stats.correct, 10000) ||
            !(stats.firstCorrect == null || bounded(stats.firstCorrect, 0, stats.correct)) ||
            !(stats.fastest === null || bounded(stats.fastest, 280, 3600000))) return json({ error: 'Ungültiges Ergebnis.' }, 400);
        const player = await db.prepare('SELECT id FROM players WHERE id = ? AND deleted = 0').bind(playerId).first();
        if (!player) return json({ error: 'Spielname noch nicht registriert.' }, 404);
        await db.prepare('INSERT INTO scores (player_id, round_id, category, points, correct, fastest, created_at, evaluated, first_correct) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(player_id, category) DO UPDATE SET round_id = excluded.round_id, points = excluded.points, correct = excluded.correct, fastest = excluded.fastest, created_at = excluded.created_at, evaluated = excluded.evaluated, first_correct = excluded.first_correct WHERE excluded.points > scores.points').bind(playerId, round.roundId, round.category, stats.points, stats.correct, stats.fastest, Date.now(), stats.evaluated, stats.firstCorrect ?? null).run();
        return json({ ok: true });
      }
    }
    if (request.method === 'GET' && url.pathname === '/api/players') {
      const query = (url.searchParams.get('q') ?? '').trim().slice(0, 30).toLocaleLowerCase('de-AT');
      const result = await db.prepare("SELECT id, name FROM players WHERE deleted = 0 AND (instr(lower(replace(replace(replace(name, 'Ä', 'ä'), 'Ö', 'ö'), 'Ü', 'ü')), ?) > 0 OR ? = ?) ORDER BY name COLLATE NOCASE LIMIT 100").bind(query, query, '').all();
      return json({ players: result.results });
    }
    if (request.method === 'GET' && url.pathname === '/api/scores') {
      const category = url.searchParams.get('category') ?? '';
      if (!categoryPattern.test(category)) return json({ error: 'Ungültige Rundenart.' }, 400);
      const ids = (url.searchParams.get('players') ?? '').split(',').filter(Boolean);
      if (ids.length > 200 || ids.some(id => !idPattern.test(id))) return json({ error: 'Ungültige Spielerauswahl.' }, 400);
      const result = await db.prepare('SELECT player_id AS id, points, correct, fastest, evaluated, first_correct, created_at AS last_update FROM scores WHERE category = ? AND player_id IN (SELECT value FROM json_each(?)) AND created_at IS NOT NULL AND created_at > 0 AND (? = 0 OR created_at >= ?)').bind(category, JSON.stringify(ids), url.searchParams.get('recent') === '1' ? 1 : 0, Date.now() - 3600000).all();
      return json({ scores: result.results });
    }
    return json({ error: 'Nicht gefunden.' }, 404);
  } catch (error) {
    console.error('Leaderboard API error', error);
    return json({ error: 'Highscores sind gerade nicht erreichbar.' }, 503);
  }
}
