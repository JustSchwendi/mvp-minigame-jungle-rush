// A Kopfknacker host can set window.jungleIdentity = { enabled: false } before app.js loads,
// or provide { enabled: false, name, id } and its own window.jungleLeaderboard adapter.
const config = window.jungleIdentity ?? {};
const cookieName = 'jungle_player';
const normalize = value => String(value ?? '').trim().replace(/\s+/gu, ' ').slice(0, 30);
function readCookie() {
  try { return JSON.parse(decodeURIComponent(document.cookie.split('; ').find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1) ?? '')); }
  catch { return null; }
}
function valid(player) { return /^[a-f0-9]{32}$/.test(player?.id ?? '') && normalize(player?.name); }
export function identityEnabled() { return config.enabled !== false; }
export function getPlayer() {
  if (!identityEnabled()) return valid(config) ? { id: config.id, name: normalize(config.name) } : null;
  const player = readCookie();
  return valid(player) ? { id: player.id, name: normalize(player.name) } : null;
}
export function setPlayer(name) {
  name = normalize(name);
  if (!name || /[\p{Cc}<>]/u.test(name)) return null;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = getPlayer()?.id ?? Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  const player = { id, name };
  document.cookie = `${cookieName}=${encodeURIComponent(JSON.stringify(player))}; Max-Age=31536000; Path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
  return player;
}
export async function registerPlayer(player = getPlayer()) {
  if (!player) return false;
  const response = await fetch('/api/players', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(player) });
  if (response.status === 410) {
    document.cookie = `${cookieName}=; Max-Age=0; Path=/; SameSite=Lax`;
    savePending(pending().filter(item => item.playerId !== player.id));
    window.dispatchEvent(new CustomEvent('jungle:player-deleted'));
    return false;
  }
  if (!response.ok) return false;
  const result = await response.json();
  if (result.name && result.name !== player.name && identityEnabled()) {
    setPlayer(result.name);
    window.dispatchEvent(new CustomEvent('jungle:player-renamed'));
  }
  return true;
}
const pendingKey = 'jungle-pending-scores.v1';
let flushing;
function pending() {
  try { const items = JSON.parse(localStorage.getItem(pendingKey) || '[]'); return Array.isArray(items) ? items : []; }
  catch { return []; }
}
function savePending(items) { try { localStorage.setItem(pendingKey, JSON.stringify(items)); } catch { /* Local play remains available. */ } }
export function retryResults() {
  if (!identityEnabled()) return Promise.resolve();
  if (flushing) return flushing;
  flushing = (async () => {
    const player = getPlayer();
    if (!player) return;
    if (!await registerPlayer(player)) throw new Error('Spielname konnte nicht registriert werden.');
    for (const item of pending()) {
      if (item.playerId !== player.id) continue;
      const response = await fetch('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item) });
      if (!response.ok) throw new Error('Das Ergebnis konnte nicht gespeichert werden.');
      savePending(pending().filter(entry => entry.playerId !== item.playerId || entry.round.roundId !== item.round.roundId));
    }
  })().finally(() => { flushing = undefined; });
  return flushing;
}
export async function submitResult(round) {
  const player = getPlayer();
  if (!player) return;
  savePending([...pending(), { playerId: player.id, round }].slice(-100));
  await retryResults();
}
export async function fetchPlayers(query = '') {
  const response = await fetch(`/api/players?q=${encodeURIComponent(query)}`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Namenssuche nicht erreichbar.');
  return (await response.json()).players;
}
export async function fetchScores(category, ids, recentOnly = false) {
  const response = await fetch(`/api/scores?category=${encodeURIComponent(category)}&players=${encodeURIComponent(ids.join(','))}&recent=${recentOnly ? '1' : '0'}`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Highscores nicht erreichbar.');
  return (await response.json()).scores;
}

export async function moderatePlayer(action, playerId, password, name) {
  const response = await fetch('/api/moderate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, playerId, password, name, actorId: getPlayer()?.id }) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Änderung fehlgeschlagen.');
}

export async function verifyAdmin(password) {
  const response = await fetch('/api/admin-verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, actorId: getPlayer()?.id }) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Kennwortprüfung fehlgeschlagen.');
}
export async function downloadAudit(password) {
  const response = await fetch('/api/admin-audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, actorId: getPlayer()?.id }) });
  if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'Protokoll nicht verfügbar.'); }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = 'admin_audit.log'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
