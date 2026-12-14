import { createAudio } from './audio.js';
import { getPlayer, setPlayer, identityEnabled, registerPlayer, submitResult, retryResults } from './identity.js';
import { teacherView, startTeacher, stopTeacher, teacherInput } from './teacher.js';
import { createImpactEffects } from './impact.js';
import { loadProfile, saveProfile } from './progress.js';
import { Round, MEGA_MASTER, challengeBonus, roundRules } from './round.js';
import { leaderboardEntry, leaderboardSnapshot, scoreCategory, updateBests } from './leaderboard.js';
import { MODES, dialogView, gameView, header, homeView, legalBannerView, modeTitle, number, progressView, renderResult, rowsView, setupView, standingsView, taskView } from './views.js';
import { t, formatBonus, setLanguage, initI18n } from './i18n.js';

const app = document.querySelector('#app');
const effects = document.querySelector('#effects');
const modal = document.createElement('dialog');
modal.className = 'parchment modal';
modal.setAttribute('aria-labelledby', 'modal-title');
document.body.append(modal);
const profile = loadProfile();
const settings = profile.settings;

// Host-Übergabe (Kopfknacker-Glue jungle-rush-host.js): Vor dem Booten kann
// window.jungleSetup = { grade, taskType, rows } gesetzt sein — Schulstufe und
// Schwierigkeit des Kindprofils als Voreinstellung der Runden-Einstellungen
// (leere rows = „Gemischt"). Gilt pro Boot-Vorgang: wird nach dem Laden der
// gespeicherten Einstellungen angewendet, damit das Spiel sich am Kinderprofil
// orientiert; Änderungen innerhalb einer Session bleiben erhalten.
// Validierung wie in loadProfile(): ungültige Werte lassen die gespeicherte
// Einstellung gelten.
function applyHostSetup(target) {
  const handoff = window.jungleSetup;
  if (!handoff || typeof handoff !== 'object') return;
  if ([2, 3, 4].includes(handoff.grade)) target.grade = handoff.grade;
  if (['auto', 'product', 'scale10', 'scale100'].includes(handoff.taskType)) target.taskType = handoff.taskType;
  if (Array.isArray(handoff.rows)) {
    target.rows = [...new Set(handoff.rows.filter(row => Number.isInteger(row) && row >= 1 && row <= 10))];
  }
}
applyHostSetup(settings);

const audio = createAudio(settings);
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
let screen = 'home';
let mode = 'rush';
let round;
let reviewOnly = false;
let parents = false;
let dialog;
let keypad = '';
let advanceTimer;
let clockTimer;
let storageTimer;
let feedbackTimer;
let standingsCategory;
let standingsFamily = false;
let standingsBoard;
let standingsStatus;
let unsubscribe;
let standingsRevision = 0;
const bonusText = formatBonus;

const reducedMotion = () => settings.reducedMotion || systemMotion.matches;
const impact = createImpactEffects(effects, document.querySelector('.scenery'), reducedMotion);
const STREAK_PRAISE = new Map([
  [3, ['feedback.praise3', 'flamme']],
  [5, ['feedback.praise5', 'blitz']],
  [10, ['feedback.praise10', 'stone-gem']],
  [20, ['feedback.praise20', 'drei-sterne']],
]);
const GOOD_ANSWERS = ['feedback.good1', 'feedback.good2', 'feedback.good3', 'feedback.good4'];
document.documentElement.classList.toggle('reduce-motion', settings.reducedMotion);

function flushProfile() {
  clearTimeout(storageTimer);
  saveProfile(profile);
}

function emit(event) {
  profile.events.push(event);
  if (profile.events.length > 400) profile.events.shift();
  clearTimeout(storageTimer);
  storageTimer = setTimeout(flushProfile, 100);
  window.dispatchEvent(new CustomEvent('jungle:learning-event', { detail: event }));
}

function syncAudioScene(restartRound = false) {
  const scene = document.hidden || screen === 'result' ? 'silent' :
    screen === 'game' && round.pausedAt === null ? 'round' : 'menu';
  audio.setScene(scene, restartRound);
}

function render(restartRound = false) {
  document.body.dataset.screen = screen;
  document.body.dataset.mode = mode;
  let content = '';
  switch (screen) {
    case 'home': content = homeView(); break;
    case 'setup': content = setupView(mode, settings, reviewOnly); break;
    case 'game': content = gameView(round); break;
    case 'result': content = renderResult(round.summary); break;
    case 'rows': content = rowsView(profile); break;
    case 'progress': content = progressView(profile, parents); break;
    case 'teacher': content = teacherView(); break;
    case 'standings': content = standingsView(boardCategories(), standingsCategory, standingsBoard, standingsFamily, standingsStatus); break;
  }
  app.innerHTML = header(profile, screen, mode, round, getPlayer()) + content;
  if (screen === 'game') {
    renderTask();
    updateHud();
  }
  syncAudioScene(restartRound);
}

function renderTask(newTask = false) {
  const task = document.querySelector('#task');
  task.innerHTML = taskView(round, keypad);
  if (newTask) {
    task.firstElementChild?.classList.add('new-task');
    const activeRound = round;
    const taskId = activeRound.task.id;
    requestAnimationFrame(() => activeRound.markPainted(taskId));
  }
}

function updateHud() {
  if (screen !== 'game') return;
  const { stats } = round;
  document.querySelector('#score').textContent = number(stats.points);
  document.querySelector('#gem-total').textContent = number(profile.gems);
  const track = document.querySelector('.combo-track');
  const pips = stats.combo ? (stats.combo - 1) % 5 + 1 : 0;
  track.setAttribute('aria-valuenow', String(pips));
  Array.from(track.children).forEach((el, index) => el.classList.toggle('lit', index < pips));
  document.querySelector('#combo-label').classList.toggle('combo-charged', stats.combo >= 3);
  document.querySelector('#combo-value').textContent = t('game.combo', { count: stats.combo });
  document.querySelector('#multiplier').textContent = `×${1 + Math.min(3, Math.floor(stats.combo / 5))}`;
  if (round.challenge) {
    const displayed = Math.min(stats.correct, MEGA_MASTER);
    document.querySelector('#challenge-count').textContent = `${displayed} / ${MEGA_MASTER}`;
    document.querySelector('#challenge-next').textContent = displayed === MEGA_MASTER ? '✓' : bonusText(challengeBonus(displayed + 1));
    document.querySelector('.challenge-meter').classList.toggle('unlocked', displayed === MEGA_MASTER);
  }
  updateClock();
}

function updateClock() {
  const clockValue = document.querySelector('#clock-value');
  const trail = document.querySelector('#round-trail');
  const fill = trail.querySelector('.trail-track > i');
  if (round.duration && round.visibleTimer) {
    const remaining = round.remaining;
    const left = Math.ceil(remaining / 1000);
    const display = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (clockValue.textContent !== display) {
      clockValue.textContent = display;
      document.querySelector('#trail-time').textContent = display;
      trail.dataset.urgency = left <= 5 ? 'critical' : left <= 10 || remaining / round.timeBudget <= .25 ? 'low' : 'normal';
    }
    clockValue.parentElement.classList.toggle('clock-warm', left <= 10);
    fill.style.width = `${100 * remaining / round.timeBudget}%`;
  } else {
    clockValue.textContent = round.duration ? number(round.index) : `${round.index}/${round.limit}`;
    if (!round.duration) fill.style.width = `${100 * round.stats.answered / round.limit}%`;
  }
}

function boardCategories() {
  const keys = new Set([...Object.keys(profile.records), ...Object.keys(profile.bests)]);
  if (round?.summary?.completed && round.mode !== 'learn') keys.add(round.category);
  for (const [mode, overrides] of [
    ['rush', { rushChallenge: false }], ['rush', { rushChallenge: true }], ['practice', {}],
    ['master', { masterChallenge: false }], ['master', { masterChallenge: true }],
  ]) {
    keys.add(scoreCategory(roundRules(mode, { ...settings, ...overrides })));
  }
  return [...keys].flatMap(key => {
    const [mode, grade, rows, pace, input, review, scope] = key.split(':');
    if (!MODES[mode] || !['2', '3', '4'].includes(grade) || !/^\d{1,2}(?:,\d{1,2})*$/.test(rows ?? '')) return [];
    const timeLabel = pace === 'challenge-v1' ? t('common.timeChallenge') : Number(pace) ? t('common.seconds', { seconds: Number(pace) / 1000 }) : t('common.noClock');
    const inputLabel = ({ keypad: 'category.inputKeypad', choices: 'category.inputChoices', mixed: 'category.inputBoth' })[input];
    const scopeLabels = { 'type-product': 'category.typeProduct', 'type-scale10': 'category.typeScale10', 'type-scale100': 'category.typeScale100SoFar', 'type-product-varied': 'category.typeProduct', 'type-scale10-varied': 'category.typeScale10', 'type-scale100-varied': 'category.typeScale100', 'type-scale10-expert': 'category.typeScale10Expert', 'type-scale100-expert': 'category.typeScale100Expert', scope2: 'category.transferSoFar' };
    const label = `${modeTitle(mode)} · ${t('setup.gradeOption', { grade })} · ${timeLabel} · ${rows.replaceAll(',', ', ')}${inputLabel ? ` · ${t(inputLabel)}` : ''}${review === 'true' ? ` · ${t('category.review')}` : ''}${Number(grade) >= 3 ? ` · ${t(scopeLabels[scope] ?? 'category.olderState')}` : ''}`;
    return [{ key, label, best: profile.bests[key] ?? updateBests({}, profile.records[key] ?? {}).best }];
  });
}

function stopStandings() {
  standingsRevision++;
  try { unsubscribe?.(); } catch { /* The host may already have disconnected. */ }
  unsubscribe = undefined;
}

function watchStandings() {
  stopStandings();
  standingsBoard = undefined;
  const revision = standingsRevision;
  const adapter = window.jungleLeaderboard;
  standingsStatus = adapter?.subscribe ? t('standings.waiting') : t('standings.localGame');
  render();
  if (!adapter?.subscribe || !standingsCategory) return;
  const update = (snapshot, status) => {
    if (screen !== 'standings' || revision !== standingsRevision) return;
    standingsBoard = snapshot;
    standingsStatus = status;
    render();
  };
  const disconnected = () => update(undefined, t('standings.unreachable'));
  try {
    unsubscribe = adapter.subscribe({ category: standingsCategory, view: standingsFamily ? 'family' : 'player' },
      value => update(leaderboardSnapshot(value, standingsFamily), t('standings.connected')), disconnected);
  } catch { disconnected(); }
}

function publishResult(summary) {
  if (!summary?.completed || summary.mode === 'learn' || !summary.correct) return;
  const entry = leaderboardEntry(summary);
  window.dispatchEvent(new CustomEvent('jungle:leaderboard-result', { detail: entry }));
  if (identityEnabled() && !window.jungleLeaderboard) void submitResult(entry).catch(() => {});
  try {
    Promise.resolve(window.jungleLeaderboard?.submit?.(leaderboardEntry(summary))).catch(() => {});
  } catch { /* The local record is already saved. */ }
}

function feedback(message, tone, keep = false, marquee = false) {
  clearTimeout(feedbackTimer);
  const line = document.querySelector('#feedback');
  if (!line) return;
  line.textContent = message;
  line.dataset.tone = tone;
  line.classList.toggle('marquee-feedback', marquee);
  line.getAnimations().forEach(animation => animation.cancel());
  if (tone === 'good' && !reducedMotion() && !marquee) {
    line.animate([
      { transform: 'translateY(3px) scale(.93)', opacity: .73 },
      { transform: 'translateY(0) scale(1.09)', opacity: 1, offset: .36 },
      { transform: 'translateY(0) scale(1)', opacity: 1 },
    ], { duration: 350, easing: 'ease-out' });
  }
  if (!keep) feedbackTimer = setTimeout(() => { line.textContent = ''; }, 1300);
}

function celebrationBurst(source) {
  if (reducedMotion()) return;
  const bounds = source.getBoundingClientRect();
  const burstEl = document.createElement('div');
  burstEl.className = 'burst';
  burstEl.style.left = `${bounds.left + bounds.width / 2}px`;
  burstEl.style.top = `${bounds.top + bounds.height / 2}px`;
  const count = 36;
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * Math.PI * 2 + Math.random() * 0.3;
    const distance = 122 + Math.random() * 162;
    const particle = document.createElement('i');
    particle.className = index % 4 === 0 ? 'burst-gem' : 'burst-spark';
    particle.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    particle.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
    particle.style.setProperty('--spin', `${Math.round(angle * 175)}deg`);
    particle.style.setProperty('--color', ['#ffe24d', '#a8ff63', '#fff9d6', '#ffa1fa'][index % 4]);
    burstEl.append(particle);
  }
  effects.append(burstEl);
  setTimeout(() => burstEl.remove(), 860);
}

function clearEffects() {
  impact.clear();
  audio.stopEffects();
  effects.querySelectorAll('.burst').forEach(burst => burst.remove());
}

function timeReward(result) {
  if (result.timeBonus) {
    const label = document.createElement('b');
    label.textContent = bonusText(result.timeBonus);
    document.querySelector('#clock-bonus').replaceChildren(label);
    setTimeout(() => label.remove(), 800);
  }
  if (!result.megaMaster) return;
  document.querySelector('#clock-bonus').replaceChildren();
  const celebration = document.querySelector('#mega-celebration');
  celebration.hidden = false;
  celebrationBurst(celebration.firstElementChild);
  setTimeout(() => { celebration.hidden = true; }, reducedMotion() ? 850 : 2350);
}

function feedbackCorrect(result, source) {
  const { combo: streak } = round.stats;
  const rect = source.getBoundingClientRect();
  const mastered = result.before !== result.after && result.after === 'MASTERED';
  const theme = result.milestone ? (STREAK_PRAISE.get(streak) ?? ['feedback.praiseFallback', 'flamme']) : mastered ? ['feedback.mastered', 'stern'] :
    !result.first ? ['feedback.keptGoing', 'dachs-yay-success'] : null;
  const message = result.milestone ? `${t(theme[0])} ${t('feedback.milestoneCount', { count: streak }, streak)}!` :
    !result.first ? t('feedback.correctedGood') : mastered ? t('feedback.mastered') :
    result.speed ? t('feedback.blitz') : round.hintStage > 0 ? t('feedback.withHint') :
      t(GOOD_ANSWERS[(round.stats.correct - 1) % GOOD_ANSWERS.length]);
  audio.correct(result.milestone, result.megaMaster);
  if (settings.haptics) navigator.vibrate?.(result.milestone ? [24, 32, 24] : 13);
  let marquee = false;
  if (!reducedMotion()) {
    const score = document.querySelector('#score');
    const combo = document.querySelector('#combo-label');
    const hud = document.querySelector('.round-hud');
    const top = document.querySelector('.topbar').getBoundingClientRect().bottom + 7;
    const major = result.milestone || mastered || result.megaMaster;
    const strength = result.megaMaster ? 2 : major ? 1.72 : !result.first || streak >= 3 ? 1.25 : round.mode === 'learn' ? .8 : 1.10;
    marquee = impact.hit({
      rect,
      score: score.getBoundingClientRect(),
      combo: streak >= 3 ? combo.getBoundingClientRect() : null,
      gems: result.gained > 1 ? document.querySelector('#gem-total').getBoundingClientRect() : null,
      pointsLabel: `+${number(result.points)}`,
      strength,
      major,
      praise: theme && !result.megaMaster && {
        label: t(theme[0]),
        icon: theme[1],
        detail: result.milestone ? `${t('feedback.milestoneCount', { count: streak }, streak)} · ${t('feedback.gemsGained', { gems: result.gained }, result.gained)}` :
          mastered ? t('feedback.masteredDetail') : t('feedback.correctedDetail'),
        top,
        clearance: hud.getBoundingClientRect().top - top - 7,
      },
    });
    document.querySelector('#task').animate([
      { transform: 'translateY(0) scale(1)' },
      { transform: `translateY(${major ? -4 : -2}px) scale(${major ? 1.008 : 1.004})`, offset: .32 },
      { transform: 'translateY(0) scale(1)' },
    ], { duration: 178, easing: 'ease-out' });
    score.animate([
      { transform: 'scale(1)' },
      { transform: `scale(${result.milestone ? 1.29 : 1.17})`, color: '#fff2a1', textShadow: '0 0 17px #ffc645', offset: .24 },
      { transform: 'scale(1)' },
    ], { duration: 490, easing: 'ease-out' });
    if (result.milestone) {
      combo.animate([
        { transform: 'scale(1)', filter: 'brightness(1)' },
        { transform: 'scale(1.18)', filter: 'brightness(1.7) drop-shadow(0 0 13px #fa5cdb)', offset: .22 },
        { transform: 'scale(1)', filter: 'brightness(1)' },
      ], { duration: 540, easing: 'ease-out' });
      document.querySelector('.combo-track').animate([
        { boxShadow: '0 0 5px #ffae42' },
        { boxShadow: '0 0 22px 4px #ffb13a', offset: .25 },
        { boxShadow: '0 0 4px #ffb13a55' },
      ], 550);
    }
    if (result.milestone && round.stats.combo >= 10) document.querySelector('.round-hud').animate([
      { transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' },
    ], 220);
  }
  feedback(message, 'good', false, marquee);
  if (round.challenge) timeReward(result);
}

function showResult() {
  if (screen !== 'game') return;
  clearInterval(clockTimer);
  clearTimeout(advanceTimer);
  clearTimeout(feedbackTimer);
  clearEffects();
  closeDialog();
  flushProfile();
  publishResult(round.summary);
  screen = 'result';
  render();
  audio.finish(round.summary.improved.length > 0);
  if (round.summary.correct > 0) {
    celebrationBurst(document.querySelector('.result-stars'));
  }
}

function tick() {
  if (screen !== 'game') return;
  if (round.checkTime()) showResult();
  else updateClock();
}

function start() {
  flushProfile();
  clearEffects();
  audio.unlock();
  audio.tap();
  closeDialog();
  screen = 'game';
  keypad = '';
  clearInterval(clockTimer);
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  round = new Round({
    mode, config: { ...settings, rows: [...settings.rows] }, profile, seed, reviewOnly,
    clock: () => performance.now(), wallClock: Date.now, emit,
  });
  round.advance();
  render(true);
  const started = round;
  requestAnimationFrame(() => started.markPainted(1));
  if (round.duration) clockTimer = setInterval(tick, 95);
}

function advance() {
  keypad = '';
  if (round.advance()) {
    renderTask(true);
    updateHud();
  } else if (round.phase === 'finished') {
    showResult();
  }
}

function submit(id, value, source) {
  const result = round.submit(id, value);
  if (!result) {
    tick();
    return;
  }
  updateHud();
  if (result.correct) {
    feedbackCorrect(result, source);
    if (round.mode !== 'learn') {
      advanceTimer = setTimeout(advance, reducedMotion() ? 95 : 215);
    }
  } else {
    keypad = '';
    impact.clearPraise();
    audio.stopEffects();
    audio.wrong();
    if (round.mode !== 'rush' && round.hintStage === 0) round.hint({ automatic: true });
    feedback(round.mode === 'rush' ? t('feedback.retry') : t('feedback.retryWithHint'), 'retry', true);
  }
  renderTask();
}

function openDialog(kind) {
  dialog = kind;
  modal.innerHTML = dialogView(['paused', 'name'].includes(kind) ? kind : 'settings', settings);
  if (!modal.open) modal.showModal();
}

function closeDialog() {
  if (modal.open) modal.close();
  dialog = undefined;
}

function pause() {
  if (screen !== 'game' || !round.pause()) return;
  clearTimeout(advanceTimer);
  clearEffects();
  syncAudioScene();
  updateClock();
  flushProfile();
  openDialog('paused');
}

function resume() {
  closeDialog();
  audio.unlock();
  round.resume();
  syncAudioScene();
  if (round.phase === 'resolved' && round.mode !== 'learn') advance();
  tick();
}

function navigate(next) {
  if (screen === 'standings') stopStandings();
  if (screen === 'teacher') stopTeacher();
  clearEffects();
  audio.tap();
  screen = next;
  render();
}

function updateAudioSettings() {
  const speaker = document.querySelector('.speaker-button');
  if (speaker) {
    const label = t(settings.sound ? 'header.soundOff' : 'header.soundOn');
    speaker.setAttribute('aria-pressed', String(settings.sound));
    speaker.setAttribute('aria-label', label);
    speaker.title = label;
  }
  audio.unlock();
  audio.sync();
  flushProfile();
}

function activate(button) {
  const [action, value, index] = button.dataset.action.split(':');
  switch (action) {
    case 'home': navigate('home'); break;
    case 'toggle-sound':
      settings.sound = !settings.sound;
      updateAudioSettings();
      break;
    case 'setup':
      mode = value;
      reviewOnly = false;
      navigate('setup');
      break;
    case 'grade': settings.grade = Number(value); settings.taskType = 'auto'; render(); flushProfile(); break;
    case 'task-type': settings.taskType = value; render(); flushProfile(); break;
    case 'row': {
      const selected = Number(value);
      settings.rows = settings.rows.includes(selected) ? settings.rows.filter(row => row !== selected) : [...settings.rows, selected];
      render();
      flushProfile();
      break;
    }
    case 'rows-mixed': settings.rows = []; render(); flushProfile(); break;
    case 'seconds':
      settings.rushChallenge = value === 'challenge';
      if (!settings.rushChallenge) settings.seconds = Number(value);
      render();
      flushProfile();
      break;
    case 'master-pace':
      settings.masterChallenge = value === 'challenge';
      render();
      flushProfile();
      break;
    case 'input': settings.input = value; render(); flushProfile(); break;
    case 'start':
    case 'again': start(); break;
    case 'pause': pause(); break;
    case 'resume': resume(); break;
    case 'restart':
      round.finish('exit');
      clearTimeout(advanceTimer);
      clearTimeout(feedbackTimer);
      start();
      break;
    case 'exit':
      round.finish('exit');
      clearInterval(clockTimer);
      clearTimeout(advanceTimer);
      flushProfile();
      closeDialog();
      navigate('home');
      break;
    case 'settings': openDialog('settings'); break;
    case 'settings-paused': openDialog('settings-paused'); break;
    case 'close-settings': dialog === 'settings-paused' ? openDialog('paused') : closeDialog(); break;
    case 'progress': parents = false; navigate('progress'); break;
    case 'parents': parents = !parents; render(); break;
    case 'standings':
      standingsFamily = false;
      standingsCategory = screen === 'result' ? round.category :
        profile.history.findLast(item => item.mode !== 'learn' && item.category)?.category ??
          scoreCategory(roundRules('rush', settings));
      screen = 'standings';
      watchStandings();
      break;
    case 'standings-family':
      standingsFamily = !standingsFamily;
      watchStandings();
      break;
    case 'teacher': navigate('teacher'); startTeacher(); break;
    case 'rows': navigate('rows'); break;
    case 'review':
    case 'train-row':
      mode = 'practice';
      reviewOnly = action === 'review';
      settings.rows = Number(value) ? [Number(value)] : [];
      navigate('setup');
      break;
    case 'hint':
      if (round.hint()) {
        audio.tap();
        renderTask();
      }
      break;
    case 'skip': {
      const solution = round.task.solution;
      if (round.skip()) {
        advance();
        feedback(solution, 'retry');
      }
      break;
    }
    case 'advance':
      audio.tap();
      advance();
      break;
    case 'answer': {
      if (round.task.id !== Number(value)) break;
      submit(Number(value), round.task.options[Number(index)], button);
      break;
    }
    case 'key': {
      if (round.task.id !== Number(value)) break;
      if (index === 'enter') {
        if (keypad) {
          if (round.tries.has(Number(keypad))) {
            feedback(t('feedback.alreadyTried'), 'retry');
            keypad = '';
            document.querySelector('#typed-answer').textContent = '–';
          } else submit(Number(value), Number(keypad), button);
        }
      } else {
        keypad = index === 'clear' ? keypad.slice(0, -1) : keypad.length < 5 ? keypad + index : keypad;
        const output = document.querySelector('#typed-answer');
        if (output) output.textContent = keypad || '–';
      }
      break;
    }
  }
}

document.addEventListener('pointerdown', audio.unlock, { capture: true, passive: true });
document.addEventListener('click', event => {
  const teacherRow = event.target.closest('button[data-teacher-row], button[data-teacher-sort], button[data-teacher-manage]');
  if (screen === 'teacher' && teacherRow && teacherInput(teacherRow, render)) return;
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  audio.unlock();
  activate(button);
});
document.addEventListener('input', ({ target }) => {
  if (screen === 'teacher' && target.matches('[data-teacher-search]') && teacherInput(target, render)) return;
  if (!target.matches('input[data-setting]')) return;
  const key = target.dataset.setting;
  settings[key] = target.type === 'checkbox' ? target.checked : Number(target.value);
  document.documentElement.classList.toggle('reduce-motion', settings.reducedMotion);
  updateAudioSettings();
  flushProfile();
});
document.addEventListener('change', ({ target }) => {
  if (screen === 'teacher' && teacherInput(target, render)) return;
  if (target.matches('[data-lang-select]')) { setLanguage(target.value); return; }
  if (!target.matches('[data-standings-category]')) return;
  standingsCategory = target.value;
  watchStandings();
});
modal.addEventListener('cancel', event => {
  event.preventDefault();
  if (dialog === 'name') return;
  if (dialog === 'paused') resume();
  else if (dialog === 'settings-paused') openDialog('paused');
  else closeDialog();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
    audio.stopEffects();
    flushProfile();
  }
  syncAudioScene();
});
window.addEventListener('pagehide', () => {
  audio.setScene('silent');
  audio.stopEffects();
  stopStandings();
  flushProfile();
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  if (screen === 'standings') watchStandings();
  else syncAudioScene();
});
await initI18n();
render();

const LEGAL_NOTICE_KEY = 'jungle-legal-notice.v1';
function initLegalNotice() {
  let seen = false;
  try { seen = localStorage.getItem(LEGAL_NOTICE_KEY) === '1'; } catch { return; }
  if (seen) return;
  const bar = document.createElement('aside');
  bar.className = 'legal-banner';
  bar.setAttribute('aria-label', t('legal.link'));
  bar.innerHTML = legalBannerView();
  document.body.append(bar);
  document.body.classList.add('legal-open');
  const measure = () => document.body.style.setProperty('--legal-banner-h', `${bar.offsetHeight}px`);
  measure();
  new ResizeObserver(measure).observe(bar);
  bar.addEventListener('click', event => {
    if (!event.target.closest('[data-legal-dismiss]')) return;
    try { localStorage.setItem(LEGAL_NOTICE_KEY, '1'); } catch { /* Lokales Spiel bleibt nutzbar. */ }
    bar.remove();
    document.body.classList.remove('legal-open');
  });
}
initLegalNotice();

modal.addEventListener('submit', event => {
  if (!event.target.matches('[data-player-form]')) return;
  event.preventDefault();
  const player = setPlayer(new FormData(event.target).get('name'));
  if (!player) { event.target.querySelector('.player-error').textContent = t('dialog.nameError'); return; }
  closeDialog();
  render();
  void registerPlayer(player).catch(() => {});
});

if (identityEnabled()) {
  if (!getPlayer()) openDialog('name');
  else void retryResults().catch(() => {});
  window.addEventListener('online', () => { void retryResults().catch(() => {}); });
}

window.addEventListener('jungle:player-renamed', () => {
  const brand = document.querySelector('.topbar .brand');
  if (screen === 'home' && brand && getPlayer()) brand.textContent = t('header.hello', { name: getPlayer().name });
});
window.addEventListener('jungle:player-deleted', () => {
  if (identityEnabled() && dialog !== 'name') openDialog('name');
});
