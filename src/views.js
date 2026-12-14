import { FACTORS, SERIES, TASK_TYPES, explain, factKey, gradeTaskTypes, selectedTaskType } from './math.js';
import { STATUS, mastery } from './progress.js';
import { CHALLENGE_MAX, CHALLENGE_START, MEGA_MASTER } from './round.js';
import { updateBests } from './leaderboard.js';
import { t, formatNumber, formatSeconds, LANGUAGES, currentLang } from './i18n.js';

export const MODES = {
  rush: { icon: 'start', color: 'lime' },
  learn: { icon: 'lernen', color: 'blue' },
  practice: { icon: 'zielscheibe', color: 'berry' },
  master: { icon: 'pokal', color: 'gold' },
};
export const modeTitle = id => t(`modes.${id}.title`);
export const modeDescription = id => t(`modes.${id}.description`);

export const number = formatNumber;
const seconds = formatSeconds;
const metricKeys = { points: 'metrics.points', correct: 'metrics.correct', fastest: 'metrics.fastest' };
const metricIcons = { points: 'pokal', correct: 'zielscheibe', fastest: 'stoppuhr' };
const metricValue = (key, value) => Number.isFinite(value) ? key === 'fastest' ? seconds(value) : number(value) : '–';
const escape = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const img = (name, className = '') => `<img class="${className}" src="assets/${name}.png" alt="" draggable="false">`;
const action = (label, name, { icon, color = 'lime', small = false } = {}) =>
  `<button class="button button-${color}${small ? ' button-small' : ''}" data-action="${name}">${icon ? img(icon) : ''}<span>${escape(label)}</span></button>`;
const iconButton = (name, icon, label) =>
  `<button class="icon-button" data-action="${name}" aria-label="${escape(label)}" title="${escape(label)}">${img(icon)}</button>`;

export function header(profile, screen, mode, round, player) {
  const game = screen === 'game';
  const sound = profile.settings.sound;
  const soundLabel = t(sound ? 'header.soundOff' : 'header.soundOn');
  const langSelect = game ? '' : `<label class="lang-select"><select data-lang-select aria-label="${escape(t('common.language'))}">${LANGUAGES.map(([code, name]) => `<option value="${code}"${code === currentLang() ? ' selected' : ''}>${name}</option>`).join('')}</select></label>`;
  return `<header class="topbar">
    <div class="top-left">
      ${game ? iconButton('pause', 'pause', t('header.pause')) : screen === 'home' ? `<span class="brand-mark">${img('stone-gem')}</span>` : iconButton('home', 'zurueck', t('common.goHome'))}
      ${screen === 'home' ? `<span class="brand">${player ? t('header.hello', { name: escape(player.name) }) : t('app.brand')}</span>` : game ? `<span class="brand stage-name">${modeTitle(mode)}</span>` : ''}
    </div>
    <div class="top-right">
      ${langSelect}
      ${game ? `<span class="hud-pill clock" id="clock">${img(round.duration && round.visibleTimer ? 'stoppuhr' : 'zielflagge')}<strong id="clock-value"></strong><small id="clock-bonus"></small></span>` : ''}
      <span class="hud-pill gem-count" aria-label="${escape(t('header.gemsAria', { count: number(profile.gems) }))}">${img('stone-gem')}<strong id="gem-total">${number(profile.gems)}</strong></span>
      <button class="icon-button speaker-button" data-action="toggle-sound" aria-pressed="${sound}" aria-label="${escape(soundLabel)}" title="${escape(soundLabel)}">${img('sound-icon')}</button>
      ${screen === 'home' ? iconButton('standings', 'pokal', t('header.bestResults')) + iconButton('settings', 'einstellungen', t('header.settings')) : ''}
    </div>
  </header>`;
}

export function homeView() {
  return `<main class="home">
    <div class="home-hero">
      <div class="logo-board">
        ${img('left-top', 'logo-leaves')}
        <h1><span>Jungle</span> <span>Rush</span></h1>
        <p>${t('app.tagline')}</p>
      </div>
      <figure class="home-mascot">
        ${img('dachs-yay-success', 'hero-dachs')}
        <figcaption>${t('home.ready')}</figcaption>
      </figure>
    </div>
    <div class="mode-deck">
      <div class="mode-list">
        ${Object.entries(MODES).map(([id, meta]) => `<button class="mode-card button-${meta.color}" data-action="setup:${id}">
          <span class="mode-icon">${img(meta.icon)}</span>
          <span class="mode-copy"><strong>${modeTitle(id)}</strong><small>${modeDescription(id)}</small></span><i class="chevron" aria-hidden="true"></i>
        </button>`).join('')}
      </div>
      <nav class="home-links" aria-label="${escape(t('home.yourTable'))}">
        ${action(t('home.treasureMap'), 'progress', { icon: 'schatzkarte', color: 'forest', small: true })}
        ${action(t('home.rows'), 'rows', { icon: 'zielscheibe', color: 'forest', small: true })}
      </nav>
    </div>
  </main>`;
}

function chips(values, active, category, label) {
  return values.map(value => `<button class="chip" data-action="${category}:${value}" aria-pressed="${active(value)}">${label(value)}</button>`).join('');
}

export function setupView(mode, config, reviewOnly) {
  const meta = MODES[mode];
  const challenge = mode === 'rush' ? config.rushChallenge : mode === 'master' && config.masterChallenge;
  const description = reviewOnly ? t('setup.unsafeDescription') : t(`setup.${mode}Description`);
  const gradeHint = t(`setup.grade${config.grade}Hint`, { max: number(config.grade === 3 ? 1000 : 10000) });
  return `<main class="screen-wrap setup-layout">
    <div class="setup-hero">
      <span class="round-icon round-icon-${meta.color}">${img(reviewOnly ? 'schatzkarte' : meta.icon)}</span>
      <h1>${reviewOnly ? t('setup.unsafeTitle') : modeTitle(mode)}</h1>
      <p>${description}</p>
      ${img(mode === 'learn' ? 'dachs-finger-point' : 'dachs-hand-up', 'setup-dachs')}
    </div>
    <section class="parchment setup-card" aria-label="${escape(t('setup.roundSettingsAria'))}">
      <fieldset><legend>${t('setup.grade')}</legend><div class="chips">
        ${chips([2, 3, 4], value => config.grade === value, 'grade', value => t('setup.gradeOption', { grade: value }))}
      </div><small class="selection">${gradeHint} ${mode === 'learn' ? t('setup.learnGradeNote') : ''}</small></fieldset>
      ${mode !== 'learn' && config.grade > 2 ? `<fieldset><legend>${t('setup.whichTasks')}</legend><div class="chips">
        ${chips(gradeTaskTypes(config.grade), value => selectedTaskType(config.grade, config.taskType) === value, 'task-type', value => t(TASK_TYPES[value].labelKey))}
      </div><small class="selection">${t(TASK_TYPES[selectedTaskType(config.grade, config.taskType)].exampleKey)}</small>${selectedTaskType(config.grade, config.taskType) !== 'product' ? `<label class="inline-toggle"><input type="checkbox" data-setting="expert" ${config.expert ? 'checked' : ''}> ${t('setup.expertToggle')}</label>` : ''}</fieldset>` : ''}
      <fieldset><legend>${config.grade > 2 && mode !== 'learn' ? t('setup.whichRowsBasis') : t('setup.whichRows')}</legend><div class="chips row-chips">
        ${chips(FACTORS, value => config.rows.includes(value), 'row', value => value)}
        <button class="chip chip-mixed" data-action="rows-mixed" aria-pressed="${!config.rows.length}">${escape(t('common.mixed'))}</button>
      </div>
      <small class="selection">${config.rows.length ? t('common.rowsSelected', { rows: [...config.rows].sort((a, b) => a - b).join(', ') }) : reviewOnly || mode === 'master' || config.grade > 2 ? t('common.mixedAllRows') : t('common.mixedDefaultRows')}</small></fieldset>
      ${mode === 'rush' ? `<fieldset><legend>${t('setup.roundDuration')}</legend><div class="chips">
        ${chips([30, 60, 90, 0, 'challenge'], value => challenge ? value === 'challenge' : config.seconds === value, 'seconds', value => value === 'challenge' ? t('setup.timeChallenge') : value ? t('common.seconds', { seconds: value }) : t('common.noClock'))}
      </div>${challenge ? challengeNote() : config.seconds ? `<label class="inline-toggle"><input type="checkbox" data-setting="visibleTimer" ${config.visibleTimer ? 'checked' : ''}> ${t('setup.showClock')}</label>` : `<small class="selection">${t('setup.tempoNote')}</small>`}</fieldset>` : ''}
      ${mode === 'master' ? `<fieldset><legend>${t('setup.roundDuration')}</legend><div class="chips">
        ${chips(['standard', 'challenge'], value => challenge === (value === 'challenge'), 'master-pace', value => value === 'challenge' ? t('setup.timeChallenge') : t('common.noClock'))}
      </div>${challenge ? challengeNote() : ''}</fieldset>` : ''}
      ${mode === 'practice' || mode === 'master' ? `<fieldset><legend>${t('setup.answers')}</legend><div class="chips">
        ${chips(['mixed', 'choices', 'keypad'], value => config.input === value, 'input', value => ({ mixed: t('setup.inputMixed'), choices: t('setup.inputChoices'), keypad: t('setup.inputKeypad') })[value])}
      </div></fieldset>` : ''}
      ${action(t('common.start'), 'start', { icon: 'start', color: meta.color })}
    </section>
  </main>`;
}

function challengeNote() {
  return `<small class="selection challenge-note">${t('setup.challengeNote', { start: CHALLENGE_START / 1000, max: CHALLENGE_MAX / 1000, count: MEGA_MASTER })}</small>`;
}

function flowers(task) {
  const { a, b } = task;
  const columns = a === 1 ? 1 : a <= 4 ? 2 : a <= 6 ? 3 : 5;
  return `<div class="flower-grid groups-${columns}" style="--groups:${columns}" role="img" aria-label="${escape(t('task.flowerGroups', { a, b }, a))}">
    ${Array.from({ length: a }, (_, index) => `<div class="flower-group" style="--enter:${index * 27}ms;--flowers:${b <= 5 ? b : Math.ceil(b / 2)}">${img('blume').repeat(b)}</div>`).join('')}
  </div>`;
}

export function taskView(round, keypad) {
  const { task } = round;
  if (!task) return '';
  const learn = round.mode === 'learn';
  const resolved = round.phase === 'resolved' && round.last?.correct;
  const showGroups = task.guided || (round.hintStage >= 1 && task.kind === 'product');
  const help = round.hintStage ? explain(task, round.hintStage) : null;
  const groupLine = t('task.flowerGroups', { a: task.a, b: task.b }, task.a);
  const expression = resolved && task.kind === 'product' ? task.solution : task.question;
  // Judge-Optionen sind in den Tasks kanonisch 'Ja'/'Nein'; übersetzt wird nur die Anzeige.
  const optionLabel = option => task.kind === 'judge' ? t(option === 'Ja' ? 'judge.yes' : 'judge.no') : option;
  return `<section class="game-board${showGroups ? ' game-board-guided' : ''}${task.options ? '' : ' game-board-keypad'}" aria-label="${escape(t('task.mathAria'))}" data-task="${task.id}">
    <div class="equation-panel">
      <p class="prompt">${task.review ? t('task.retryPrompt') : task.instruction}</p>
      <h1 id="question" class="${task.kind === 'chain' || task.kind === 'factor' ? 'equation-long' : ''}">${expression}</h1>
    </div>
    ${showGroups ? `<div class="visual-example"><div class="group-coach">${img('dachs-finger-point')}<p>${groupLine}</p></div>${flowers(task)}</div>` : ''}
    ${help && !resolved ? `<p class="hint-banner" id="hint-text">${help}</p>` : ''}
    ${resolved && learn ? `<div class="learn-solved">
      <p>${Array(task.a).fill(task.b).join(' + ')} = ${task.total}</p>
      ${action(round.index === round.limit ? t('task.toEvaluation') : t('task.next'), 'advance', { icon: 'start' })}
    </div>` : task.options ? `<div class="answer-grid ${task.kind === 'match' ? 'answer-pairs' : ''}">
      ${task.options.map((option, index) => `<button class="answer${round.tries.has(option) ? option === task.answer ? ' is-correct' : ' is-wrong' : ''}" data-action="answer:${task.id}:${index}" ${round.tries.has(option) || resolved ? 'disabled' : ''}>${optionLabel(option)}${round.tries.has(option) ? ` <span aria-label="${t(option === task.answer ? 'task.correctMark' : 'task.againMark')}">${option === task.answer ? '✓' : '×'}</span>` : ''}</button>`).join('')}
    </div>` : `<div class="keypad">
      <output id="typed-answer" aria-label="${escape(t('task.yourNumber'))}">${keypad || '–'}</output>
      <div class="key-grid">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'clear', 0, 'enter'].map(key =>
        `<button class="answer ${key === 'enter' ? `key-enter ${resolved ? 'is-correct' : ''}` : ''}" data-action="key:${task.id}:${key}" ${key === 'clear' ? `aria-label="${escape(t('task.clearDigit'))}"` : key === 'enter' ? `aria-label="${escape(t('task.confirmAnswer'))}"` : ''} ${resolved ? 'disabled' : ''}>${key === 'clear' ? '⌫' : key === 'enter' ? '✓' : key}</button>`).join('')}</div>
    </div>`}
    <div class="task-tools">
      ${!resolved ? `<button class="text-button" data-action="hint" ${round.hintStage >= 3 ? 'disabled' : ''}>${img('idee')} ${round.hintStage ? t('task.hintMore') : t('task.hint')}</button>` : ''}
      ${(round.mode === 'rush' || round.challenge) && round.tries.size && !resolved ? `<button class="text-button" data-action="skip">${t('task.skip')} <i class="chevron"></i></button>` : ''}
    </div>
  </section>`;
}

export function gameView(round) {
  const timed = round.duration > 0 && round.visibleTimer;
  return `<main class="game">
    <div class="round-hud">
      <div class="score-pill">${img('stern')}<span><small>${t('game.points')}</small><strong id="score">0</strong></span></div>
      <div class="combo"><div class="combo-label" id="combo-label">${img('flamme')} <strong id="combo-value">${t('game.combo', { count: 0 })}</strong></div>
        <div class="combo-track" role="progressbar" aria-label="${escape(t('game.comboAria'))}" aria-valuemin="0" aria-valuemax="5" aria-valuenow="0">
          ${Array.from({ length: 5 }, () => '<i></i>').join('')}
        </div>
      </div>
      <div class="score-pill multiplier-pill">${img('blitz')}<span><small>${t('game.bonus')}</small><strong id="multiplier">×1</strong></span></div>
    </div>
    <div id="task"></div>
    <p id="feedback" class="feedback" role="status" aria-live="polite"></p>
    ${round.challenge ? `<div class="challenge-meter"><span id="challenge-count">0 / ${MEGA_MASTER}</span><strong>${t('game.megaMaster')}</strong><span id="challenge-next"></span></div>` : ''}
    <div id="round-trail" class="round-trail${timed ? ' round-trail-clock' : ''}" ${round.duration && !timed ? 'hidden' : ''}>
      <div class="trail-track" aria-hidden="true"><i></i></div>
      ${timed ? `<div class="trail-caption" role="timer">${img('stoppuhr')}<span>${t('game.timeLeft')}</span><strong id="trail-time"></strong></div>` : ''}
    </div>
    <div id="mega-celebration" class="mega-celebration" hidden><div class="mega-sign">${img('drei-sterne')}<p>${t('result.megaHeading')}</p><small>${t('game.megaNote', { count: MEGA_MASTER })}</small></div></div>
  </main>`;
}

export function renderResult(summary) {
  let title = t('result.goodPractice');
  if (summary.personalBest) title = t('result.newRecord');
  else if (summary.firstCorrect >= 5) title = t('result.superRound');
  else if (summary.correct === 0) title = t('result.roundDone');
  const solved = summary.evaluated ? `${number(summary.correct)} / ${number(summary.evaluated)}` : number(summary.correct);
  const stats = [
    ['zielscheibe', t('result.correctAnswers'), solved, 'correct'],
    ['richtig', t('result.firstCorrectRight'), number(summary.firstCorrect)],
    ...(summary.corrections ? [['richtig', t('result.selfImproved'), number(summary.corrections)]] : []),
    ...(summary.skipped ? [['zielflagge', t('result.skipped'), number(summary.skipped)]] : []),
    ...(summary.mode !== 'learn' ? [['blitz', t('result.longestCombo'), `×${summary.bestCombo}`]] : []),
    ...(summary.fastest !== null ? [['stoppuhr', t('result.fastestAnswer'), seconds(summary.fastest), 'fastest']] : []),
    ['pokal', t('result.points'), number(summary.points), 'points'],
    ['stone-gem', t('result.gems'), `+${number(summary.gems)}`],
  ];
  return `<main class="screen-wrap result-layout">
    <div class="result-heading">
      <div class="result-stars">${(summary.correct ? [0, 1, 2] : [0]).map(() => img('stern')).join('')}</div>
      <h1>${summary.megaMaster ? t('result.megaHeading') : title}</h1>
    </div>
    <figure class="result-hero">${img('dachs-hand-up', 'result-dachs')}<figcaption>${summary.correct ? t('result.fantasticCalc') : t('result.readyNewRound')}</figcaption></figure>
    <div class="parchment result-card"><h2>${modeTitle(summary.mode)}${summary.challenge ? ` · ${t('common.timeChallenge')}` : ''}</h2>
      <dl>${stats.map(([icon, label, value, metric]) => `<div${metric === 'points' ? ' class="result-points"' : ''}>${img(icon)}<dt>${label}</dt><dd>${metric && summary.improved.includes(metric) ? `<span class="new-best" title="${escape(t('result.personalBestTitle'))}">★</span> ` : ''}${value}</dd></div>`).join('')}</dl>
      ${summary.improved.length ? `<p class="record-line">${t('result.recordLine', { metrics: summary.improved.map(key => t(metricKeys[key])).join(' · ') })}</p>` : ''}
    </div>
    <div class="result-reward" aria-hidden="true">${img('stone-gem')}${img('stone-gem')}</div>
    <div class="result-actions">
      ${action(t('result.playAgain'), 'again', { icon: 'start' })}
      ${action(t('common.goHome'), 'home', { icon: 'home-icon', color: 'forest' })}
      ${summary.mode !== 'learn' ? action(t('header.bestResults'), 'standings', { icon: 'pokal', color: 'forest' }) : ''}
    </div>
  </main>`;
}

export function standingsView(categories, selected, board, family, source) {
  const row = categories.find(item => item.key === selected);
  const personal = updateBests(row?.best, board?.personal ?? {}).best;
  const metrics = Object.keys(metricKeys);
  return `<main class="screen-wrap collection-screen standings-screen">
    <div class="section-title">${img('pokal')}<h1>${t('standings.title')}</h1></div>
    <section class="parchment standings-card">
      ${categories.length ? `<label class="standings-filter">${t('standings.roundType')} <select data-standings-category>
        ${categories.map(item => `<option value="${escape(item.key)}" ${item.key === selected ? 'selected' : ''}>${escape(item.label)}</option>`).join('')}
      </select></label>` : `<p>${t('standings.playFirst')}</p>`}
      ${row ? `<table class="standings-table">
        <thead><tr><th scope="col">${t('standings.recordColumn')}</th><th scope="col">${t('standings.yourBestColumn')}</th><th scope="col">${t('standings.allPlayersColumn')}</th></tr></thead>
        <tbody>${metrics.map(key => `<tr><th scope="row">${img(metricIcons[key])}<span>${t(metricKeys[key])}</span></th><td>${metricValue(key, personal[key])}</td><td>${metricValue(key, board?.best[key])}</td></tr>`).join('')}</tbody>
      </table>` : ''}
      <p class="board-status" role="status">${source}</p>
      <button class="button button-paper" data-action="standings-family" aria-expanded="${family}">${escape(t('standings.forParentsTeachers'))}</button>
      ${family ? `<section class="live-standings"><h2>${t('standings.liveHighscores')}</h2>${action(t('standings.openTeacher'), 'teacher', { color: 'forest' })}
        ${board?.entries.length ? `<table class="standings-table"><thead><tr><th scope="col">${t('standings.nameColumn')}</th><th scope="col">${t('standings.pointsColumn')}</th><th scope="col">${t('standings.correctColumn')}</th><th scope="col">${t('standings.bestTimeColumn')}</th></tr></thead>
          <tbody>${board.entries.map(entry => `<tr><th scope="row">${escape(entry.alias)}</th>${metrics.map(key => `<td>${metricValue(key, entry[key])}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<p>${source === t('standings.connected') ? t('standings.noResults') : t('standings.kopfknackerNote')}</p>`}
      </section>` : ''}
    </section>
  </main>`;
}

function matrixStatus(profile, a, b) {
  return STATUS[mastery(profile.facts[factKey(a, b)])];
}

export function rowsView(profile) {
  const values = SERIES.map(b => {
    const secure = FACTORS.filter(a => ['FLUENT', 'MASTERED'].includes(mastery(profile.facts[factKey(a, b)]))).length;
    return `<li><button class="row-entry" data-action="train-row:${b}">
      <span class="row-medal">${b}</span><strong>${t('rows.rowName', { row: b })}</strong>
      <span class="row-bar" aria-hidden="true"><i style="width:${secure * 10}%"></i></span>
      <small>${t('rows.secureCount', { secure })}</small><i class="chevron" aria-hidden="true"></i></button></li>`;
  });
  return `<main class="screen-wrap collection-screen">
    <div class="section-title">${img('zielscheibe')}<h1>${t('rows.title')}</h1></div>
    <ul class="row-list">${values.join('')}</ul>
    <div class="collection-actions">${action(t('rows.practiceMixed'), 'train-row:0', { icon: 'lernen' })}</div>
  </main>`;
}

export function progressView(profile, parents) {
  const all = FACTORS.flatMap(b => FACTORS.map(a => ({ a, b, fact: profile.facts[factKey(a, b)] })));
  const counts = Object.fromEntries(Object.keys(STATUS).map(key => [key, all.filter(item => mastery(item.fact) === key).length]));
  const secure = counts.FLUENT + counts.MASTERED;
  const weakest = all.filter(item => ['LEARNING', 'PRACTICING', 'REVIEW_NEEDED'].includes(mastery(item.fact))).sort((a, b) =>
    +(mastery(b.fact) === 'REVIEW_NEEDED') - +(mastery(a.fact) === 'REVIEW_NEEDED') ||
    a.fact.firstCorrect / a.fact.firstTries - b.fact.firstCorrect / b.fact.firstTries).slice(0, 5);
  const secureRows = FACTORS.filter(b => FACTORS.every(a => ['FLUENT', 'MASTERED'].includes(mastery(profile.facts[factKey(a, b)]))));
  const timeChange = all.filter(item => item.fact?.unaidedTimes.length >= 4).map(({ a, b, fact }) => {
    const times = fact.unaidedTimes;
    return { a, b, previous: (times[0] + times[1]) / 2, recent: (times.at(-1) + times.at(-2)) / 2 };
  }).filter(item => item.previous - item.recent >= 250).sort((a, b) => (b.previous - b.recent) - (a.previous - a.recent)).slice(0, 3);
  const records = Object.values(profile.records).sort((a, b) => b.at - a.at).slice(0, 4);
  return `<main class="screen-wrap collection-screen progress-screen">
    <div class="section-title">${img('schatzkarte')}<h1>${t('progress.title')}</h1></div>
    <section class="progress-layout">
      <div class="matrix-panel">
        <table class="matrix" aria-label="${escape(t('progress.aria'))}">
          <thead><tr><th scope="col">×</th>${FACTORS.map(a => `<th scope="col">${a}</th>`).join('')}</tr></thead>
          <tbody>${FACTORS.map(b => `<tr><th scope="row">${b}</th>${FACTORS.map(a => {
            const status = matrixStatus(profile, a, b);
            const label = t(status.labelKey);
            return `<td class="${status.css}" aria-label="${escape(t('progress.cellAria', { a, b, product: a * b, status: label }))}" title="${escape(t('progress.cellTitle', { a, b, product: a * b, status: label }))}"><span>${a * b}</span><i aria-hidden="true">${status.mark}</i></td>`;
          }).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
      <aside class="parchment progress-summary">
        <h2>${t('progress.yourProgress')}</h2>
        <div class="progress-ring" style="--secure:${secure}%"><strong>${secure}%</strong></div>
        <p>${t('progress.secureOf100', { secure }, secure)}</p>
        <ul class="status-legend">${Object.entries(STATUS).reverse().map(([key, status]) => `<li><i class="${status.css}">${status.mark}</i> ${t(status.labelKey)} <b>${counts[key]}</b></li>`).join('')}</ul>
      </aside>
    </section>
    <div class="collection-actions">
      ${action(t('progress.practiceUnsafe'), 'review', { icon: 'start' })}
      ${action(t('progress.rows'), 'rows', { color: 'forest', icon: 'zielscheibe' })}
      ${action(t('progress.bestResults'), 'standings', { color: 'forest', icon: 'pokal' })}
      <button class="button button-forest" data-action="parents" aria-expanded="${parents}">${t('progress.forParents')}</button>
    </div>
    ${parents ? `<section class="parchment parent-summary">
      <h2>${t('parents.level')}</h2>
      <dl>
        <div><dt>${t('parents.secureRows')}</dt><dd>${secureRows.length ? secureRows.map(b => t('rows.rowName', { row: b })).join(', ') : t('parents.noneYet')}</dd></div>
        <div><dt>${t('parents.practiceNext')}</dt><dd>${weakest.length ? weakest.map(({ a, b, fact }) => t('parents.item', { a, b, firstCorrect: fact.firstCorrect, firstTries: fact.firstTries })).join(' · ') : t('parents.startWithRow')}</dd></div>
        <div><dt>${t('parents.gotFaster')}</dt><dd>${timeChange.length ? timeChange.map(({ a, b, previous, recent }) => t('parents.timeItem', { a, b, before: seconds(previous), after: seconds(recent) })).join(' · ') : t('parents.fasterHint')}</dd></div>
        <div><dt>${t('parents.lastRounds')}</dt><dd>${profile.history.length ? profile.history.slice(-4).reverse().map(item => t('parents.roundItem', { mode: MODES[item.mode] ? modeTitle(item.mode) : item.mode, correct: number(item.correct) })).join(' / ') : t('parents.noRounds')}</dd></div>
        <div><dt>${t('parents.bestResults')}</dt><dd>${records.length ? records.map(item => t('parents.recordItem', { mode: MODES[item.mode] ? modeTitle(item.mode) : item.mode, grade: number(item.grade), points: number(item.points) })).join(' / ') : t('parents.noRecord')}</dd></div>
      </dl>
    </section>` : ''}
  </main>`;
}

export function dialogView(type, config) {
  if (type === 'name') return `<h2 id="modal-title">${t('dialog.nameTitle')}</h2><form data-player-form class="player-form"><p>${t('dialog.nameHint')}</p><label for="player-name">${t('dialog.nameLabel')}</label><input id="player-name" name="name" maxlength="30" required autocomplete="off"><p class="player-error" role="alert"></p><button class="button button-lime" type="submit"><span>${t('common.start')}</span></button></form>`;
  if (type === 'paused') return `<h2 id="modal-title">${t('dialog.pausedTitle')}</h2><div class="dialog-actions">
    ${action(t('dialog.resume'), 'resume', { icon: 'start' })}
    ${action(t('dialog.restart'), 'restart', { color: 'paper' })}
    ${action(t('dialog.soundAndMotion'), 'settings-paused', { color: 'paper', icon: 'einstellungen' })}
    ${action(t('dialog.endRound'), 'exit', { color: 'paper' })}
  </div>`;
  return `<h2 id="modal-title">${t('dialog.settingsTitle')}</h2>
    <div class="settings-list">
      ${[['sound', t('dialog.sound')], ['music', t('dialog.music')], ['haptics', t('dialog.haptics')], ['reducedMotion', t('dialog.reducedMotion')]].map(([key, label]) =>
        `<label><span>${label}</span><input type="checkbox" data-setting="${key}" ${config[key] ? 'checked' : ''}></label>`).join('')}
      <label><span>${t('dialog.masterVolume')}</span><input type="range" min="0" max="1" step="0.05" value="${config.volume}" data-setting="volume"></label>
      <label><span>${t('dialog.musicVolume')}</span><input type="range" min="0" max="1" step="0.05" value="${config.musicVolume}" data-setting="musicVolume"></label>
    </div>
    <div class="dialog-actions">
      ${action(t('common.done'), 'close-settings', { icon: 'richtig' })}
      <a class="button button-paper" href="rechtliches.html" target="_blank" rel="noopener">${escape(t('legal.link'))}</a>
    </div>`;
}

// Hinweisleiste beim ersten Start: Transparenz über den lokalen Speicherausbau,
// nicht blockierend; „Verstanden" legt das Bestätigungs-Lokal-Storage-Flag.
export function legalBannerView() {
  return `<p>${escape(t('legal.banner'))} <a href="rechtliches.html" target="_blank" rel="noopener">${escape(t('legal.link'))}</a></p>
    <button class="button button-lime button-small" type="button" data-legal-dismiss><span>${escape(t('legal.dismiss'))}</span></button>`;
}
