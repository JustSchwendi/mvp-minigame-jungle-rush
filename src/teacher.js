import { FACTORS, TASK_TYPES, gradeTaskTypes, selectedTaskType } from './math.js';
import { roundRules } from './round.js';
import { scoreCategory } from './leaderboard.js';
import { fetchPlayers, fetchScores, moderatePlayer, verifyAdmin, downloadAudit } from './identity.js';

const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const selected = new Map();
let timer, revision = 0;
let filter = { mode: 'rush', grade: 4, rows: [10], taskType: 'product', expert: false, pace: '60', input: 'mixed' };
let players = [];
let scores = [];
let query = '';
let error = '';
let recentOnly = false;
let sortBy = 'points', sortDirection = 'desc';
const option = (value, label, active) => `<option value="${escape(value)}" ${String(value) === String(active) ? 'selected' : ''}>${escape(label)}</option>`;
function category() {
  const config = { grade: filter.grade, rows: [...filter.rows], taskType: filter.taskType, expert: filter.expert,
    seconds: filter.pace === 'challenge' ? 60 : Number(filter.pace), rushChallenge: filter.pace === 'challenge', masterChallenge: filter.pace === 'challenge', input: filter.input };
  return scoreCategory(roundRules(filter.mode, config));
}
export function teacherView() {
  const types = gradeTaskTypes(filter.grade);
  filter.taskType = selectedTaskType(filter.grade, filter.taskType);
  return `<main class="screen-wrap collection-screen teacher-screen"><div class="section-title"><h1>Live-Highscores · Lehrkräfte</h1></div>
  <section class="parchment teacher-card"><p>Wähle die Aufgabe und die Kinder. Die Kinder stellen die gleiche Runde auf ihren Geräten ein.</p>
  <div class="teacher-filters">
    <label>Spielmodus<select data-teacher-filter="mode">${[['rush','Jungle Rush'],['practice','Training'],['master','Meister-Challenge']].map(([v,l]) => option(v,l,filter.mode)).join('')}</select></label>
    <label>Schulstufe<select data-teacher-filter="grade">${[2,3,4].map(v => option(v, `${v}. Klasse`, filter.grade)).join('')}</select></label>
    <label>Aufgaben<select data-teacher-filter="taskType">${types.map(v => option(v,TASK_TYPES[v].label,filter.taskType)).join('')}</select></label>
    ${filter.taskType !== 'product' ? `<label class="inline-toggle"><input type="checkbox" data-teacher-filter="expert" ${filter.expert ? 'checked' : ''}> Experte</label>` : ''}
    ${filter.mode !== 'practice' ? `<label>Rundendauer<select data-teacher-filter="pace">${(filter.mode === 'master' ? [['0','Ohne Uhr'],['challenge','Zeit-Challenge']] : [['30','30 Sekunden'],['60','60 Sekunden'],['90','90 Sekunden'],['0','Ohne Uhr'],['challenge','Zeit-Challenge']]).map(([v,l]) => option(v,l,filter.pace)).join('')}</select></label>` : ''}
    ${filter.mode !== 'rush' ? `<label>Antworten<select data-teacher-filter="input">${[['mixed','Gemischt'],['choices','Auswahl'],['keypad','Zahlenfeld']].map(([v,l]) => option(v,l,filter.input)).join('')}</select></label>` : ''}
  </div>
  <fieldset class="teacher-rows"><legend>Welche Reihen?</legend><div class="chips row-chips">
    ${FACTORS.map(value => `<button type="button" class="chip" data-teacher-row="${value}" aria-pressed="${filter.rows.includes(value)}">${value}</button>`).join('')}
    <button type="button" class="button button-paper button-small" data-teacher-row="mixed" aria-pressed="${filter.rows.length === 0}"><span>Gemischt</span></button>
  </div><small class="selection">${filter.rows.length ? `${[...filter.rows].sort((a,b) => a-b).join(', ')} ausgewählt` : filter.grade === 2 && filter.mode !== 'master' ? 'Gemischt · 1er, 2er, 5er und 10er' : 'Gemischt · alle Reihen'}</small></fieldset>
  <label class="teacher-search">Kinder suchen<input type="search" data-teacher-search maxlength="30" placeholder="Name eingeben" value="${escape(query)}" autocomplete="off"></label>
  <div class="teacher-players" data-teacher-players></div><div class="teacher-selection" data-teacher-selection></div>
  <label class="inline-toggle"><input type="checkbox" data-teacher-recent ${recentOnly ? 'checked' : ''}> Nur Highscores der letzten Stunde</label>
  <p class="board-status" data-teacher-status role="status">${escape(error || 'Aktualisiert sich alle 10 Sekunden.')}</p>
  <div data-teacher-results></div></section></main>`;
}
function updatePlayers() {
  const list = document.querySelector('[data-teacher-players]');
  const chosen = document.querySelector('[data-teacher-selection]');
  if (!list || !chosen) return;
  list.innerHTML = players.length ? players.map(p => `<label><input type="checkbox" data-teacher-player="${escape(p.id)}" ${selected.has(p.id) ? 'checked' : ''}> ${escape(p.name)}</label>`).join('') : '<p>Keine Namen gefunden.</p>';
  chosen.textContent = `${selected.size} ${selected.size === 1 ? 'Kind ausgewählt' : 'Kinder ausgewählt'}`;
}
const columns = [
  ['name', 'Kind'], ['evaluated', 'Aufgaben'], ['correct', 'Richtig'], ['accuracy', 'Richtig %'],
  ['firstAccuracy', 'Gleich richtig %'], ['fastest', 'Schnellste Antwort'], ['points', 'Punkte'], ['last_update', 'Last Update (Epoch ms)'],
];
const percent = (n, total) => Number.isInteger(n) && Number.isInteger(total) && total > 0 ? 100 * n / total : null;
function updateResults() {
  const target = document.querySelector('[data-teacher-results]');
  if (!target) return;
  const byId = new Map(scores.map(score => [score.id, score]));
  const entries = [...selected.values()].filter(player => !recentOnly || byId.has(player.id)).map(player => {
    const score = byId.get(player.id);
    return { ...player, ...score, accuracy: percent(score?.correct, score?.evaluated), firstAccuracy: percent(score?.first_correct, score?.evaluated) };
  }).sort((a,b) => {
    const left = a[sortBy], right = b[sortBy];
    if (left == null || right == null) return left == null && right == null ? a.name.localeCompare(b.name, 'de-AT') : left == null ? 1 : -1;
    const comparison = sortBy === 'name' ? left.localeCompare(right, 'de-AT') : left - right;
    return (sortDirection === 'asc' ? comparison : -comparison) || a.name.localeCompare(b.name, 'de-AT');
  });
  const display = (entry, key) => {
    const value = entry[key];
    if (value == null) return '–';
    if (key === 'name') return escape(value);
    if (key === 'last_update') return String(value);
    if (key === 'fastest') return `${(value / 1000).toFixed(2).replace('.', ',')} s`;
    if (key === 'accuracy' || key === 'firstAccuracy') return `${value.toLocaleString('de-AT', { maximumFractionDigits: 1 })} %`;
    return Number(value).toLocaleString('de-AT');
  };
  target.innerHTML = entries.length ? `<p>Jeweils die punktbeste passende Runde. „Aufgaben“ zählt abgeschlossene und übersprungene Aufgaben; „richtig“ umfasst auch Verbesserungen. „Gleich richtig“ zählt Erstlösungen; die schnellste Antwort zählt nur ohne Hilfe.</p><table class="standings-table teacher-table"><thead><tr>${columns.map(([key, label]) => `<th scope="col"${sortBy === key ? ` aria-sort="${sortDirection === 'asc' ? 'ascending' : 'descending'}"` : ''}><button type="button" class="teacher-sort" data-teacher-sort="${key}">${label}${sortBy === key ? sortDirection === 'asc' ? ' ▲' : ' ▼' : ''}</button></th>`).join('')}<th scope="col">Verwalten</th></tr></thead><tbody>${entries.map(entry => `<tr>${columns.map(([key]) => key === 'name' ? `<th scope="row">${display(entry, key)}</th>` : `<td>${display(entry, key)}</td>`).join('')}<td class="teacher-manage"><button type="button" class="teacher-gear" data-teacher-manage="open" data-player-id="${escape(entry.id)}" aria-label="${escape(entry.name)} verwalten" title="Verwalten">⚙</button></td></tr>`).join('')}</tbody></table><small>Bei älteren Runden fehlen teilweise Aufgabenanzahl und Erstlösungen; diese Werte erscheinen als „–“.</small>` : recentOnly && selected.size ? '<p>Keine Highscores der ausgewählten Kinder aus der letzten Stunde.</p>' : '<p>Wähle Kinder aus, um ihre Ergebnisse zu sehen.</p>';
}
function managePlayer(id) {
  const player = selected.get(id);
  if (!player) return;
  const modal = document.createElement('dialog');
  modal.className = 'parchment modal';
  let password = '';
  function close() { modal.close(); }
  function showPassword(error = '') {
    modal.innerHTML = `<form class="player-form"><h2>Kind verwalten</h2><p>Masterkennwort für „${escape(player.name)}“ eingeben.</p><label>Masterkennwort<input name="password" type="password" autocomplete="current-password" required></label><p class="player-error" role="alert">${escape(error)}</p><button class="button button-lime" type="submit"><span>Entsperren</span></button><button class="button button-paper" type="button" data-cancel><span>Abbrechen</span></button></form>`;
    modal.querySelector('[data-cancel]').addEventListener('click', close);
    modal.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault();
      const button = event.currentTarget.querySelector('[type=submit]');
      const candidate = new FormData(event.currentTarget).get('password');
      button.disabled = true;
      try { await verifyAdmin(candidate); password = candidate; showActions(); }
      catch (failure) { modal.querySelector('.player-error').textContent = failure.message; button.disabled = false; }
    });
  }
  function showActions() {
    modal.innerHTML = `<form class="player-form"><h2>Kind verwalten</h2><label>Name<input name="name" maxlength="30" required value="${escape(selected.get(id)?.name ?? player.name)}"></label><p class="player-error" role="alert"></p><button class="button button-lime" type="submit"><span>Name speichern</span></button><button class="button button-paper" type="button" data-delete><span>Kind endgültig löschen</span></button><button class="button button-paper" type="button" data-audit><span>Audit-Protokoll herunterladen</span></button><button class="button button-paper" type="button" data-cancel><span>Schließen</span></button></form>`;
    modal.querySelector('[data-cancel]').addEventListener('click', close);
    modal.querySelector('[data-delete]').addEventListener('click', showDelete);
    modal.querySelector('[data-audit]').addEventListener('click', async () => {
      try { await downloadAudit(password); } catch (failure) { modal.querySelector('.player-error').textContent = failure.message; }
    });
    modal.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault();
      const button = event.currentTarget.querySelector('[type=submit]');
      const name = new FormData(event.currentTarget).get('name');
      button.disabled = true;
      try {
        await moderatePlayer('rename', id, password, name);
        selected.set(id, { ...player, name: String(name).trim().replace(/\s+/gu, ' ') });
        revision++; close(); refresh();
      } catch (failure) { modal.querySelector('.player-error').textContent = failure.message; button.disabled = false; }
    });
  }
  function showDelete() {
    modal.innerHTML = `<div class="player-form"><h2>Kind löschen?</h2><p>„${escape(selected.get(id)?.name ?? player.name)}“ und alle zugehörigen Highscores werden endgültig gelöscht.</p><p class="player-error" role="alert"></p><button class="button button-paper" type="button" data-confirm><span>Endgültig löschen</span></button><button class="button button-paper" type="button" data-back><span>Zurück</span></button></div>`;
    modal.querySelector('[data-back]').addEventListener('click', showActions);
    modal.querySelector('[data-confirm]').addEventListener('click', async event => {
      event.currentTarget.disabled = true;
      try { await moderatePlayer('delete', id, password); selected.delete(id); revision++; close(); refresh(); }
      catch (failure) { modal.querySelector('.player-error').textContent = failure.message; event.currentTarget.disabled = false; }
    });
  }
  document.body.append(modal);
  modal.addEventListener('close', () => { password = ''; modal.remove(); }, { once: true });
  showPassword();
  modal.showModal();
}
async function refresh() {
  const current = revision;
  try {
    const [nextPlayers, nextScores] = await Promise.all([fetchPlayers(query), fetchScores(category(), [...selected.keys()], recentOnly)]);
    if (current !== revision) return;
    players = nextPlayers; scores = nextScores; error = '';
    for (const player of players) if (selected.has(player.id)) selected.set(player.id, player);
  } catch { if (current !== revision) return; error = 'Highscores sind gerade nicht erreichbar. Bitte Verbindung prüfen.'; }
  const status = document.querySelector('[data-teacher-status]');
  if (status) status.textContent = error || 'Aktualisiert sich alle 10 Sekunden.';
  updatePlayers(); updateResults();
}
export function startTeacher() { stopTeacher(); refresh(); timer = setInterval(refresh, 10000); }
export function stopTeacher() { revision++; clearInterval(timer); }
export function teacherInput(target, rerender) {
  if (target.matches('[data-teacher-recent]')) { recentOnly = target.checked; revision++; scores = []; updateResults(); refresh(); return true; }
  if (target.matches('[data-teacher-sort]')) {
    const key = target.dataset.teacherSort;
    sortDirection = sortBy === key ? (sortDirection === 'asc' ? 'desc' : 'asc') : key === 'name' || key === 'fastest' ? 'asc' : 'desc';
    sortBy = key; updateResults(); document.querySelector(`[data-teacher-sort="${key}"]`)?.focus(); return true;
  }
  if (target.matches('[data-teacher-manage]')) { managePlayer(target.dataset.playerId); return true; }
  if (target.matches('[data-teacher-row]')) {
    const value = target.dataset.teacherRow;
    const row = Number(value);
    filter.rows = value === 'mixed' ? [] : filter.rows.includes(row) ? filter.rows.filter(item => item !== row) : [...filter.rows, row];
    revision++; scores = []; rerender();
    document.querySelector(`[data-teacher-row="${value}"]`)?.focus();
    refresh(); return true;
  }
  if (target.matches('[data-teacher-search]')) { query = target.value; revision++; refresh(); return true; }
  if (target.matches('[data-teacher-player]')) {
    const player = players.find(p => p.id === target.dataset.teacherPlayer);
    if (player) target.checked ? selected.set(player.id, player) : selected.delete(player.id);
    updatePlayers(); updateResults(); revision++; refresh(); return true;
  }
  if (target.matches('[data-teacher-filter]')) {
    const key = target.dataset.teacherFilter;
    filter[key] = target.type === 'checkbox' ? target.checked : key === 'grade' ? Number(target.value) : target.value;
    if (key === 'mode') filter.pace = filter.mode === 'master' ? '0' : '60';
    if (key === 'grade') filter.taskType = selectedTaskType(filter.grade, filter.taskType);
    revision++; scores = []; rerender(); refresh(); return true;
  }
  return false;
}
