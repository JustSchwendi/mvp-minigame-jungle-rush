import { FACTORS, TASK_TYPES, gradeTaskTypes, selectedTaskType } from './math.js';
import { roundRules } from './round.js';
import { scoreCategory } from './leaderboard.js';
import { fetchPlayers, fetchScores, moderatePlayer, verifyAdmin, downloadAudit } from './identity.js';
import { t, formatSeconds, currentLang } from './i18n.js';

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
  return `<main class="screen-wrap collection-screen teacher-screen"><div class="section-title"><h1>${t('teacher.title')}</h1></div>
  <section class="parchment teacher-card"><p>${t('teacher.intro')}</p>
  <div class="teacher-filters">
    <label>${t('teacher.filterMode')}<select data-teacher-filter="mode">${[['rush', t('modes.rush.title')], ['practice', t('modes.practice.title')], ['master', t('modes.master.title')]].map(([v, l]) => option(v, l, filter.mode)).join('')}</select></label>
    <label>${t('teacher.filterGrade')}<select data-teacher-filter="grade">${[2, 3, 4].map(v => option(v, t('setup.gradeOption', { grade: v }), filter.grade)).join('')}</select></label>
    <label>${t('teacher.filterTasks')}<select data-teacher-filter="taskType">${types.map(v => option(v, t(TASK_TYPES[v].labelKey), filter.taskType)).join('')}</select></label>
    ${filter.taskType !== 'product' ? `<label class="inline-toggle"><input type="checkbox" data-teacher-filter="expert" ${filter.expert ? 'checked' : ''}> ${t('teacher.filterExpert')}</label>` : ''}
    ${filter.mode !== 'practice' ? `<label>${t('teacher.filterDuration')}<select data-teacher-filter="pace">${(filter.mode === 'master' ? [['0', t('common.noClock')], ['challenge', t('common.timeChallenge')]] : [['30', t('teacher.paceSeconds', { seconds: 30 })], ['60', t('teacher.paceSeconds', { seconds: 60 })], ['90', t('teacher.paceSeconds', { seconds: 90 })], ['0', t('common.noClock')], ['challenge', t('common.timeChallenge')]]).map(([v, l]) => option(v, l, filter.pace)).join('')}</select></label>` : ''}
    ${filter.mode !== 'rush' ? `<label>${t('teacher.filterAnswers')}<select data-teacher-filter="input">${[['mixed', t('setup.inputMixed')], ['choices', t('setup.inputChoices')], ['keypad', t('setup.inputKeypad')]].map(([v, l]) => option(v, l, filter.input)).join('')}</select></label>` : ''}
  </div>
  <fieldset class="teacher-rows"><legend>${t('teacher.whichRows')}</legend><div class="chips row-chips">
    ${FACTORS.map(value => `<button type="button" class="chip" data-teacher-row="${value}" aria-pressed="${filter.rows.includes(value)}">${value}</button>`).join('')}
    <button type="button" class="button button-paper button-small" data-teacher-row="mixed" aria-pressed="${filter.rows.length === 0}"><span>${t('common.mixed')}</span></button>
  </div><small class="selection">${filter.rows.length ? t('common.rowsSelected', { rows: [...filter.rows].sort((a, b) => a - b).join(', ') }) : filter.grade === 2 && filter.mode !== 'master' ? t('common.mixedDefaultRows') : t('common.mixedAllRows')}</small></fieldset>
  <label class="teacher-search">${t('teacher.searchChildren')}<input type="search" data-teacher-search maxlength="30" placeholder="${escape(t('teacher.searchPlaceholder'))}" value="${escape(query)}" autocomplete="off"></label>
  <div class="teacher-players" data-teacher-players></div><div class="teacher-selection" data-teacher-selection></div>
  <label class="inline-toggle"><input type="checkbox" data-teacher-recent ${recentOnly ? 'checked' : ''}> ${t('teacher.recentOnly')}</label>
  <p class="board-status" data-teacher-status role="status">${escape(error || t('teacher.refreshing'))}</p>
  <div data-teacher-results></div></section></main>`;
}
function updatePlayers() {
  const list = document.querySelector('[data-teacher-players]');
  const chosen = document.querySelector('[data-teacher-selection]');
  if (!list || !chosen) return;
  // Ohne Suchtext wird bewusst keine Liste geladen (Roster-Dump-Schutz): dann Hinweis statt „keine Namen".
  list.innerHTML = players.length ? players.map(p => `<label><input type="checkbox" data-teacher-player="${escape(p.id)}" ${selected.has(p.id) ? 'checked' : ''}> ${escape(p.name)}</label>`).join('') : `<p>${query.trim() ? t('teacher.noNames') : t('teacher.searchChildren')}</p>`;
  chosen.textContent = t('teacher.childSelected', { count: selected.size }, selected.size);
}
// Labels sind Schlüssel und werden erst in updateResults() über t() aufgelöst
// (Modul-Ladezeit liegt vor initI18n).
const columns = [
  ['name', 'teacher.colChild'], ['evaluated', 'teacher.colTasks'], ['correct', 'teacher.colCorrect'], ['accuracy', 'teacher.colAccuracy'],
  ['firstAccuracy', 'teacher.colFirstAccuracy'], ['fastest', 'teacher.colFastest'], ['points', 'teacher.colPoints'],
];
const percent = (n, total) => Number.isInteger(n) && Number.isInteger(total) && total > 0 ? 100 * n / total : null;
function updateResults() {
  const target = document.querySelector('[data-teacher-results]');
  if (!target) return;
  const byId = new Map(scores.map(score => [score.id, score]));
  const entries = [...selected.values()].filter(player => !recentOnly || byId.has(player.id)).map(player => {
    const score = byId.get(player.id);
    return { ...player, ...score, accuracy: percent(score?.correct, score?.evaluated), firstAccuracy: percent(score?.first_correct, score?.evaluated) };
  }).sort((a, b) => {
    const left = a[sortBy], right = b[sortBy];
    if (left == null || right == null) return left == null && right == null ? a.name.localeCompare(b.name, currentLang()) : left == null ? 1 : -1;
    const comparison = sortBy === 'name' ? left.localeCompare(right, currentLang()) : left - right;
    return (sortDirection === 'asc' ? comparison : -comparison) || a.name.localeCompare(b.name, currentLang());
  });
  const display = (entry, key) => {
    const value = entry[key];
    if (value == null) return '–';
    if (key === 'name') return escape(value);
    if (key === 'fastest') return formatSeconds(value);
    if (key === 'accuracy' || key === 'firstAccuracy') return `${value.toLocaleString(currentLang(), { maximumFractionDigits: 1 })} %`;
    return Number(value).toLocaleString(currentLang());
  };
  target.innerHTML = entries.length ? `<p>${t('teacher.explanation')}</p><table class="standings-table teacher-table"><thead><tr>${columns.map(([key, label]) => `<th scope="col"${sortBy === key ? ` aria-sort="${sortDirection === 'asc' ? 'ascending' : 'descending'}"` : ''}><button type="button" class="teacher-sort" data-teacher-sort="${key}">${t(label)}${sortBy === key ? sortDirection === 'asc' ? ' ▲' : ' ▼' : ''}</button></th>`).join('')}<th scope="col">${t('teacher.colManage')}</th></tr></thead><tbody>${entries.map(entry => `<tr>${columns.map(([key]) => key === 'name' ? `<th scope="row">${display(entry, key)}</th>` : `<td>${display(entry, key)}</td>`).join('')}<td class="teacher-manage"><button type="button" class="teacher-gear" data-teacher-manage="open" data-player-id="${escape(entry.id)}" aria-label="${escape(t('teacher.manageAria', { name: entry.name }))}" title="${escape(t('teacher.colManage'))}">⚙</button></td></tr>`).join('')}</tbody></table><small>${t('teacher.oldRoundsNote')}</small>` : recentOnly && selected.size ? `<p>${t('teacher.noRecentScores')}</p>` : `<p>${t('teacher.selectChildren')}</p>`;
}
function managePlayer(id) {
  const player = selected.get(id);
  if (!player) return;
  const modal = document.createElement('dialog');
  modal.className = 'parchment modal';
  let password = '';
  function close() { modal.close(); }
  function showPassword(error = '') {
    modal.innerHTML = `<form class="player-form"><h2>${t('teacher.manageTitle')}</h2><p>${t('teacher.passwordPrompt', { name: escape(player.name) })}</p><label>${t('teacher.passwordLabel')}<input name="password" type="password" autocomplete="current-password" required></label><p class="player-error" role="alert">${escape(error)}</p><button class="button button-lime" type="submit"><span>${t('teacher.unlock')}</span></button><button class="button button-paper" type="button" data-cancel><span>${t('common.cancel')}</span></button></form>`;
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
    modal.innerHTML = `<form class="player-form"><h2>${t('teacher.manageTitle')}</h2><label>${t('teacher.nameLabel')}<input name="name" maxlength="30" required value="${escape(selected.get(id)?.name ?? player.name)}"></label><p class="player-error" role="alert"></p><button class="button button-lime" type="submit"><span>${t('teacher.saveName')}</span></button><button class="button button-paper" type="button" data-delete><span>${t('teacher.deleteChild')}</span></button><button class="button button-paper" type="button" data-audit><span>${t('teacher.downloadAudit')}</span></button><button class="button button-paper" type="button" data-cancel><span>${t('common.close')}</span></button></form>`;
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
    modal.innerHTML = `<div class="player-form"><h2>${t('teacher.deleteQuestion')}</h2><p>${t('teacher.deleteWarning', { name: escape(selected.get(id)?.name ?? player.name) })}</p><p class="player-error" role="alert"></p><button class="button button-paper" type="button" data-confirm><span>${t('teacher.deleteConfirm')}</span></button><button class="button button-paper" type="button" data-back><span>${t('common.back')}</span></button></div>`;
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
    // Leere Suchanfrage wird nicht mehr gesendet: der Server lehnt q='' ab (Roster-Dump-Schutz),
    // also ohne Suchtext bewusst keine Liste laden.
    const [nextPlayers, nextScores] = await Promise.all([query.trim() ? fetchPlayers(query) : Promise.resolve([]), fetchScores(category(), [...selected.keys()], recentOnly)]);
    if (current !== revision) return;
    players = nextPlayers; scores = nextScores; error = '';
    for (const player of players) if (selected.has(player.id)) selected.set(player.id, player);
  } catch { if (current !== revision) return; error = t('teacher.error'); }
  const status = document.querySelector('[data-teacher-status]');
  if (status) status.textContent = error || t('teacher.refreshing');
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
