import { FACTORS, SERIES, TASK_TYPES, explain, factKey, gradeTaskTypes, selectedTaskType } from './math.js';
import { STATUS, mastery } from './progress.js';
import { CHALLENGE_MAX, MEGA_MASTER } from './round.js';
import { updateBests } from './leaderboard.js';

export const MODES = {
  rush: { title: 'Jungle Rush', description: 'Sammle Combo-Punkte!', icon: 'start', color: 'lime' },
  learn: { title: 'Entdecken', description: 'Einmaleins Schritt für Schritt', icon: 'lernen', color: 'blue' },
  practice: { title: 'Training', description: 'Üben und sicher werden', icon: 'zielscheibe', color: 'berry' },
  master: { title: 'Meister-Challenge', description: 'Knacke knifflige Aufgaben', icon: 'pokal', color: 'gold' },
};

const formatNumber = new Intl.NumberFormat('de-AT', { useGrouping: 'always' });
export const number = value => formatNumber.format(value);
const seconds = value => `${(value / 1000).toFixed(2).replace('.', ',')} s`;
export const metricLabels = { points: 'Punkte', correct: 'Richtig', fastest: 'Schnellste Antwort' };
const metricIcons = { points: 'pokal', correct: 'zielscheibe', fastest: 'stoppuhr' };
const metricValue = (key, value) => Number.isFinite(value) ? key === 'fastest' ? seconds(value) : number(value) : '–';
const escape = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const img = (name, className = '') => `<img class="${className}" src="assets/${name}.png" alt="" draggable="false">`;
const action = (label, name, { icon, color = 'lime', small = false } = {}) =>
  `<button class="button button-${color}${small ? ' button-small' : ''}" data-action="${name}">${icon ? img(icon) : ''}<span>${label}</span></button>`;
const iconButton = (name, icon, label) =>
  `<button class="icon-button" data-action="${name}" aria-label="${label}" title="${label}">${img(icon)}</button>`;

export function header(profile, screen, mode, round, player) {
  const game = screen === 'game';
  const sound = profile.settings.sound;
  const soundLabel = sound ? 'Ton ausschalten' : 'Ton einschalten';
  return `<header class="topbar">
    <div class="top-left">
      ${game ? iconButton('pause', 'pause', 'Pause') : screen === 'home' ? `<span class="brand-mark">${img('stone-gem')}</span>` : iconButton('home', 'zurueck', 'Zum Start')}
      ${screen === 'home' ? `<span class="brand">${player ? `Hallo, ${escape(player.name)}!` : 'Kopfknacker'}</span>` : game ? `<span class="brand stage-name">${MODES[mode].title}</span>` : ''}
    </div>
    <div class="top-right">
      ${game ? `<span class="hud-pill clock" id="clock">${img(round.duration && round.visibleTimer ? 'stoppuhr' : 'zielflagge')}<strong id="clock-value"></strong><small id="clock-bonus"></small></span>` : ''}
      <span class="hud-pill gem-count" aria-label="${profile.gems} Edelsteine">${img('stone-gem')}<strong id="gem-total">${number(profile.gems)}</strong></span>
      <button class="icon-button speaker-button" data-action="toggle-sound" aria-pressed="${sound}" aria-label="${soundLabel}" title="${soundLabel}">${img('sound-icon')}</button>
      ${screen === 'home' ? iconButton('standings', 'pokal', 'Bestleistungen') + iconButton('settings', 'einstellungen', 'Einstellungen') : ''}
    </div>
  </header>`;
}

export function homeView() {
  return `<main class="home">
    <div class="home-hero">
      <div class="logo-board">
        ${img('left-top', 'logo-leaves')}
        <h1><span>Jungle</span> <span>Rush</span></h1>
        <p>Das Einmaleins-Abenteuer</p>
      </div>
      <figure class="home-mascot">
        ${img('dachs-yay-success', 'hero-dachs')}
        <figcaption>Bereit fürs<br>Abenteuer?</figcaption>
      </figure>
    </div>
    <div class="mode-deck">
      <div class="mode-list">
        ${Object.entries(MODES).map(([id, mode]) => `<button class="mode-card button-${mode.color}" data-action="setup:${id}">
          <span class="mode-icon">${img(mode.icon)}</span>
          <span class="mode-copy"><strong>${mode.title}</strong><small>${mode.description}</small></span><i class="chevron" aria-hidden="true"></i>
        </button>`).join('')}
      </div>
      <nav class="home-links" aria-label="Dein Einmaleins">
        ${action('Schatzkarte', 'progress', { icon: 'schatzkarte', color: 'forest', small: true })}
        ${action('Reihen', 'rows', { icon: 'zielscheibe', color: 'forest', small: true })}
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
  const description = reviewOnly ? 'Deine wackeligen Aufgaben kommen öfter dran.' :
    ({ rush: 'Rechne, sammle Edelsteine und knack deinen Rekord.', learn: 'Lege mit Professor Dachs Gruppen aus Blüten.', practice: 'Übe deine Reihen in deinem Tempo.', master: 'Entdecke Tauschaufgaben, fehlende Zahlen und mehr.' })[mode];
  return `<main class="screen-wrap setup-layout">
    <div class="setup-hero">
      <span class="round-icon round-icon-${meta.color}">${img(reviewOnly ? 'schatzkarte' : meta.icon)}</span>
      <h1>${reviewOnly ? 'Unsichere Aufgaben' : meta.title}</h1>
      <p>${description}</p>
      ${img(mode === 'learn' ? 'dachs-finger-point' : 'dachs-hand-up', 'setup-dachs')}
    </div>
    <section class="parchment setup-card" aria-label="Runde einstellen">
      <fieldset><legend>Schulstufe</legend><div class="chips">
        ${chips([2, 3, 4], value => config.grade === value, 'grade', value => `${value}. Klasse`)}
      </div><small class="selection">${({ 2: 'Kleines Einmaleins entdecken und üben.', 3: 'Einmaleins und Zehneraufgaben bis 1.000.', 4: 'Einmaleins sowie Zehner- und Hunderteraufgaben bis 10.000.' })[config.grade]} ${mode === 'learn' ? 'Beim Entdecken übst du die Grundlagen mit Blüten.' : ''}</small></fieldset>
      ${mode !== 'learn' && config.grade > 2 ? `<fieldset><legend>Welche Aufgaben?</legend><div class="chips">
        ${chips(gradeTaskTypes(config.grade), value => selectedTaskType(config.grade, config.taskType) === value, 'task-type', value => TASK_TYPES[value].label)}
      </div><small class="selection">${TASK_TYPES[selectedTaskType(config.grade, config.taskType)].example}</small>${selectedTaskType(config.grade, config.taskType) !== 'product' ? `<label class="inline-toggle"><input type="checkbox" data-setting="expert" ${config.expert ? 'checked' : ''}> Experte · z. B. 20 × 35</label>` : ''}</fieldset>` : ''}
      <fieldset><legend>Welche ${config.grade > 2 && mode !== 'learn' ? 'Einmaleins-Reihen als Grundlage' : 'Reihen'}?</legend><div class="chips row-chips">
        ${chips(FACTORS, value => config.rows.includes(value), 'row', value => value)}
        ${action('Gemischt', 'rows-mixed', { color: 'paper', small: true })}
      </div>
      <small class="selection">${config.rows.length ? `${[...config.rows].sort((a, b) => a - b).join(', ')} ausgewählt` : reviewOnly || mode === 'master' || config.grade > 2 ? 'Gemischt · alle Reihen' : 'Gemischt · 1er, 2er, 5er und 10er'}</small></fieldset>
      ${mode === 'rush' ? `<fieldset><legend>Rundendauer</legend><div class="chips">
        ${chips([30, 60, 90, 0, 'challenge'], value => challenge ? value === 'challenge' : config.seconds === value, 'seconds', value => value === 'challenge' ? '⚡ Zeit-Challenge' : value ? `${value} s` : 'Ohne Uhr')}
      </div>${challenge ? challengeNote() : config.seconds ? `<label class="inline-toggle"><input type="checkbox" data-setting="visibleTimer" ${config.visibleTimer ? 'checked' : ''}> Uhr anzeigen</label>` : '<small class="selection">12 Aufgaben in deinem Tempo</small>'}</fieldset>` : ''}
      ${mode === 'master' ? `<fieldset><legend>Rundendauer</legend><div class="chips">
        ${chips(['standard', 'challenge'], value => challenge === (value === 'challenge'), 'master-pace', value => value === 'challenge' ? '⚡ Zeit-Challenge' : 'Ohne Uhr')}
      </div>${challenge ? challengeNote() : ''}</fieldset>` : ''}
      ${mode === 'practice' || mode === 'master' ? `<fieldset><legend>Antworten</legend><div class="chips">
        ${chips(['mixed', 'choices', 'keypad'], value => config.input === value, 'input', value => ({ mixed: 'Gemischt', choices: 'Auswahl', keypad: 'Zahlenfeld' })[value])}
      </div></fieldset>` : ''}
      ${action('Los geht’s!', 'start', { icon: 'start', color: meta.color })}
    </section>
  </main>`;
}

function challengeNote() {
  return `<small class="selection challenge-note">Start mit 30 s. Richtige Antworten schenken dir Zeit bis zu insgesamt ${CHALLENGE_MAX / 1000} s. Nach ${MEGA_MASTER} Lösungen bist du MEGA MASTER!</small>`;
}

function flowers(task) {
  const { a, b } = task;
  const columns = a === 1 ? 1 : a <= 4 ? 2 : a <= 6 ? 3 : 5;
  return `<div class="flower-grid groups-${columns}" style="--groups:${columns}" role="img" aria-label="${a === 1 ? 'Eine Gruppe mit' : a + ' Gruppen mit je'} ${b} Blüten">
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
  const groupLine = task.a === 1 ? `1 Gruppe mit ${task.b} Blüten` : `${task.a} Gruppen mit je ${task.b} Blüten`;
  const expression = resolved && task.kind === 'product' ? task.solution : task.question;
  return `<section class="game-board${showGroups ? ' game-board-guided' : ''}${task.options ? '' : ' game-board-keypad'}" aria-label="Rechenaufgabe" data-task="${task.id}">
    <div class="equation-panel">
      <p class="prompt">${task.review ? 'Noch einmal probieren' : task.instruction}</p>
      <h1 id="question" class="${task.kind === 'chain' || task.kind === 'factor' ? 'equation-long' : ''}">${expression}</h1>
    </div>
    ${showGroups ? `<div class="visual-example"><div class="group-coach">${img('dachs-finger-point')}<p>${groupLine}</p></div>${flowers(task)}</div>` : ''}
    ${help && !resolved ? `<p class="hint-banner" id="hint-text">${help}</p>` : ''}
    ${resolved && learn ? `<div class="learn-solved">
      <p>${Array(task.a).fill(task.b).join(' + ')} = ${task.total}</p>
      ${action(round.index === round.limit ? 'Zur Auswertung' : 'Nächste Aufgabe', 'advance', { icon: 'start' })}
    </div>` : task.options ? `<div class="answer-grid ${task.kind === 'match' ? 'answer-pairs' : ''}">
      ${task.options.map((option, index) => `<button class="answer${round.tries.has(option) ? option === task.answer ? ' is-correct' : ' is-wrong' : ''}" data-action="answer:${task.id}:${index}" ${round.tries.has(option) || resolved ? 'disabled' : ''}>${option}${round.tries.has(option) ? ` <span aria-label="${option === task.answer ? 'richtig' : 'noch einmal'}">${option === task.answer ? '✓' : '×'}</span>` : ''}</button>`).join('')}
    </div>` : `<div class="keypad">
      <output id="typed-answer" aria-label="Deine Zahl">${keypad || '–'}</output>
      <div class="key-grid">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'clear', 0, 'enter'].map(key =>
        `<button class="answer ${key === 'enter' ? `key-enter ${resolved ? 'is-correct' : ''}` : ''}" data-action="key:${task.id}:${key}" ${key === 'clear' ? 'aria-label="Ziffer löschen"' : key === 'enter' ? 'aria-label="Antwort bestätigen"' : ''} ${resolved ? 'disabled' : ''}>${key === 'clear' ? '⌫' : key === 'enter' ? '✓' : key}</button>`).join('')}</div>
    </div>`}
    <div class="task-tools">
      ${!resolved ? `<button class="text-button" data-action="hint" ${round.hintStage >= 3 ? 'disabled' : ''}>${img('idee')} ${round.hintStage ? 'Noch ein Tipp' : 'Tipp'}</button>` : ''}
      ${(round.mode === 'rush' || round.challenge) && round.tries.size && !resolved ? `<button class="text-button" data-action="skip">Weiter <i class="chevron"></i></button>` : ''}
    </div>
  </section>`;
}

export function gameView(round) {
  const timed = round.duration > 0 && round.visibleTimer;
  return `<main class="game">
    <div class="round-hud">
      <div class="score-pill">${img('stern')}<span><small>Punkte</small><strong id="score">0</strong></span></div>
      <div class="combo"><div class="combo-label" id="combo-label">${img('flamme')} <strong id="combo-value">Combo ×0</strong></div>
        <div class="combo-track" role="progressbar" aria-label="Combo bis zum nächsten Bonus" aria-valuemin="0" aria-valuemax="5" aria-valuenow="0">
          ${Array.from({ length: 5 }, () => '<i></i>').join('')}
        </div>
      </div>
      <div class="score-pill multiplier-pill">${img('blitz')}<span><small>Bonus</small><strong id="multiplier">×1</strong></span></div>
    </div>
    <div id="task"></div>
    <p id="feedback" class="feedback" role="status" aria-live="polite"></p>
    ${round.challenge ? `<div class="challenge-meter"><span id="challenge-count">0 / ${MEGA_MASTER}</span><strong>MEGA MASTER</strong><span id="challenge-next"></span></div>` : ''}
    <div id="round-trail" class="round-trail${timed ? ' round-trail-clock' : ''}" ${round.duration && !timed ? 'hidden' : ''}>
      <div class="trail-track" aria-hidden="true"><i></i></div>
      ${timed ? `<div class="trail-caption" role="timer">${img('stoppuhr')}<span>Restzeit</span><strong id="trail-time"></strong></div>` : ''}
    </div>
    <div id="mega-celebration" class="mega-celebration" hidden><div class="mega-sign">${img('drei-sterne')}<p>MEGA MASTER!</p><small>60 richtig · Jetzt läuft die Restzeit!</small></div></div>
  </main>`;
}

export function renderResult(summary) {
  let title = 'Gut geübt!';
  if (summary.personalBest) title = 'Neuer Rekord!';
  else if (summary.firstCorrect >= 5) title = 'Super Runde!';
  else if (summary.correct === 0) title = 'Runde geschafft!';
  const solved = summary.evaluated ? `${number(summary.correct)} / ${number(summary.evaluated)}` : number(summary.correct);
  const stats = [
    ['zielscheibe', 'Richtige Antworten', solved, 'correct'],
    ['richtig', 'Davon gleich richtig', number(summary.firstCorrect)],
    ...(summary.corrections ? [['richtig', 'Selbst verbessert', number(summary.corrections)]] : []),
    ...(summary.skipped ? [['zielflagge', 'Übersprungen', number(summary.skipped)]] : []),
    ...(summary.mode !== 'learn' ? [['blitz', 'Längste Combo', `×${summary.bestCombo}`]] : []),
    ...(summary.fastest !== null ? [['stoppuhr', 'Schnellste Antwort', seconds(summary.fastest), 'fastest']] : []),
    ['pokal', 'Punkte', number(summary.points), 'points'],
    ['stone-gem', 'Edelsteine', `+${summary.gems}`],
  ];
  return `<main class="screen-wrap result-layout">
    <div class="result-heading">
      <div class="result-stars">${(summary.correct ? [0, 1, 2] : [0]).map(() => img('stern')).join('')}</div>
      <h1>${summary.megaMaster ? 'MEGA MASTER!' : title}</h1>
    </div>
    <figure class="result-hero">${img('dachs-hand-up', 'result-dachs')}<figcaption>${summary.correct ? 'Fantastisch gerechnet!' : 'Bereit für eine neue Runde?'}</figcaption></figure>
    <div class="parchment result-card"><h2>${MODES[summary.mode].title}${summary.challenge ? ' · Zeit-Challenge' : ''}</h2>
      <dl>${stats.map(([icon, label, value, metric]) => `<div${metric === 'points' ? ' class="result-points"' : ''}>${img(icon)}<dt>${label}</dt><dd>${metric && summary.improved.includes(metric) ? '<span class="new-best" title="Persönlicher Rekord">★</span> ' : ''}${value}</dd></div>`).join('')}</dl>
      ${summary.improved.length ? `<p class="record-line">★ Persönlicher Rekord · ${summary.improved.map(key => metricLabels[key]).join(' · ')}</p>` : ''}
    </div>
    <div class="result-reward" aria-hidden="true">${img('stone-gem')}${img('stone-gem')}</div>
    <div class="result-actions">
      ${action('Noch eine Runde', 'again', { icon: 'start' })}
      ${action('Zum Start', 'home', { icon: 'home-icon', color: 'forest' })}
      ${summary.mode !== 'learn' ? action('Bestleistungen', 'standings', { icon: 'pokal', color: 'forest' }) : ''}
    </div>
  </main>`;
}

export function standingsView(categories, selected, board, family, source) {
  const row = categories.find(item => item.key === selected);
  const personal = updateBests(row?.best, board?.personal ?? {}).best;
  const metrics = Object.keys(metricLabels);
  return `<main class="screen-wrap collection-screen standings-screen">
    <div class="section-title">${img('pokal')}<h1>Bestleistungen</h1></div>
    <section class="parchment standings-card">
      ${categories.length ? `<label class="standings-filter">Rundenart <select data-standings-category>
        ${categories.map(item => `<option value="${escape(item.key)}" ${item.key === selected ? 'selected' : ''}>${escape(item.label)}</option>`).join('')}
      </select></label>` : '<p>Spiel eine Runde, um deine ersten Rekorde zu sammeln.</p>'}
      ${row ? `<table class="standings-table">
        <thead><tr><th scope="col">Rekord</th><th scope="col">Deine Bestleistung</th><th scope="col">Alle Spielenden</th></tr></thead>
        <tbody>${metrics.map(key => `<tr><th scope="row">${img(metricIcons[key])}<span>${metricLabels[key]}</span></th><td>${metricValue(key, personal[key])}</td><td>${metricValue(key, board?.best[key])}</td></tr>`).join('')}</tbody>
      </table>` : ''}
      <p class="board-status" role="status">${source}</p>
      <button class="button button-paper" data-action="standings-family" aria-expanded="${family}">Für Eltern &amp; Lehrkräfte</button>
      ${family ? `<section class="live-standings"><h2>Live-Highscores</h2>${action('Lehreransicht öffnen', 'teacher', { color: 'forest' })}
        ${board?.entries.length ? `<table class="standings-table"><thead><tr><th scope="col">Name im Spiel</th><th scope="col">Punkte</th><th scope="col">Richtig</th><th scope="col">Beste Zeit</th></tr></thead>
          <tbody>${board.entries.map(entry => `<tr><th scope="row">${escape(entry.alias)}</th>${metrics.map(key => `<td>${metricValue(key, entry[key])}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<p>${source === 'Mit Kopfknacker verbunden.' ? 'Für diese Rundenart sind noch keine Ergebnisse sichtbar.' : 'Hier erscheinen die freigegebenen Ergebnisse aus Kopfknacker.'}</p>`}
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
      <span class="row-medal">${b}</span><strong>${b}er-Reihe</strong>
      <span class="row-bar" aria-hidden="true"><i style="width:${secure * 10}%"></i></span>
      <small>${secure}/10 sicher</small><i class="chevron" aria-hidden="true"></i></button></li>`;
  });
  return `<main class="screen-wrap collection-screen">
    <div class="section-title">${img('zielscheibe')}<h1>Einmaleins-Reihen</h1></div>
    <ul class="row-list">${values.join('')}</ul>
    <div class="collection-actions">${action('Gemischt üben', 'train-row:0', { icon: 'lernen' })}</div>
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
    const t = fact.unaidedTimes;
    return { a, b, previous: (t[0] + t[1]) / 2, recent: (t.at(-1) + t.at(-2)) / 2 };
  }).filter(item => item.previous - item.recent >= 250).sort((a, b) => (b.previous - b.recent) - (a.previous - a.recent)).slice(0, 3);
  const records = Object.values(profile.records).sort((a, b) => b.at - a.at).slice(0, 4);
  return `<main class="screen-wrap collection-screen progress-screen">
    <div class="section-title">${img('schatzkarte')}<h1>Meine Schatzkarte</h1></div>
    <section class="progress-layout">
      <div class="matrix-panel">
        <table class="matrix" aria-label="Einmaleins-Fortschritt">
          <thead><tr><th scope="col">×</th>${FACTORS.map(a => `<th scope="col">${a}</th>`).join('')}</tr></thead>
          <tbody>${FACTORS.map(b => `<tr><th scope="row">${b}</th>${FACTORS.map(a => {
            const status = matrixStatus(profile, a, b);
            return `<td class="${status.css}" aria-label="${a} mal ${b} gleich ${a * b}, ${status.label}" title="${a} × ${b} = ${a * b} · ${status.label}"><span>${a * b}</span><i aria-hidden="true">${status.mark}</i></td>`;
          }).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
      <aside class="parchment progress-summary">
        <h2>Dein Fortschritt</h2>
        <div class="progress-ring" style="--secure:${secure}%"><strong>${secure}%</strong></div>
        <p>${secure} von 100 Aufgaben sicher</p>
        <ul class="status-legend">${Object.entries(STATUS).reverse().map(([key, status]) => `<li><i class="${status.css}">${status.mark}</i> ${status.label} <b>${counts[key]}</b></li>`).join('')}</ul>
      </aside>
    </section>
    <div class="collection-actions">
      ${action('Unsichere üben', 'review', { icon: 'start' })}
      ${action('Reihen', 'rows', { color: 'forest', icon: 'zielscheibe' })}
      ${action('Bestleistungen', 'standings', { color: 'forest', icon: 'pokal' })}
      <button class="button button-forest" data-action="parents" aria-expanded="${parents}">Für Eltern</button>
    </div>
    ${parents ? `<section class="parchment parent-summary">
      <h2>Lernstand</h2>
      <dl>
        <div><dt>Vollständig sichere Reihen</dt><dd>${secureRows.length ? secureRows.map(b => `${b}er`).join(', ') : 'Noch keine'}</dd></div>
        <div><dt>Als Nächstes üben</dt><dd>${weakest.length ? weakest.map(({ a, b, fact }) => `${a} × ${b} (${fact.firstCorrect}/${fact.firstTries} gleich richtig)`).join(' · ') : 'Starte mit einer frei gewählten Reihe.'}</dd></div>
        <div><dt>Schneller geworden</dt><dd>${timeChange.length ? timeChange.map(({ a, b, previous, recent }) => `${a} × ${b} (${seconds(previous)} → ${seconds(recent)})`).join(' · ') : 'Nach mehreren richtigen Antworten ohne Hilfe sichtbar.'}</dd></div>
        <div><dt>Letzte Runden</dt><dd>${profile.history.length ? profile.history.slice(-4).reverse().map(item => `${MODES[item.mode]?.title ?? 'Runde'} · ${number(item.correct)} richtig`).join(' / ') : 'Noch keine abgeschlossene Runde'}</dd></div>
        <div><dt>Bestleistungen</dt><dd>${records.length ? records.map(item => `${MODES[item.mode]?.title ?? 'Runde'} · ${number(item.grade)}. Klasse · ${number(item.points)} Punkte`).join(' / ') : 'Noch kein Rekord'}</dd></div>
      </dl>
    </section>` : ''}
  </main>`;
}

export function dialogView(type, config) {
  if (type === 'name') return `<h2 id="modal-title">Wie heißt du?</h2><form data-player-form class="player-form"><p>Dein Spielname erscheint in den Live-Highscores. Du kannst auch einen Fantasienamen wählen.</p><label for="player-name">Dein Name</label><input id="player-name" name="name" maxlength="30" required autocomplete="off"><p class="player-error" role="alert"></p><button class="button button-lime" type="submit"><span>Los geht’s!</span></button></form>`;
  if (type === 'paused') return `<h2 id="modal-title">Kurze Pause</h2><div class="dialog-actions">
    ${action('Weiterspielen', 'resume', { icon: 'start' })}
    ${action('Neu starten', 'restart', { color: 'paper' })}
    ${action('Ton & Bewegung', 'settings-paused', { color: 'paper', icon: 'einstellungen' })}
    ${action('Runde beenden', 'exit', { color: 'paper' })}
  </div>`;
  return `<h2 id="modal-title">Einstellungen</h2>
    <div class="settings-list">
      ${[[ 'sound', 'Ton' ], [ 'music', 'Hintergrundmusik' ], [ 'haptics', 'Vibration' ], [ 'reducedMotion', 'Weniger Bewegung' ]].map(([key, label]) =>
        `<label><span>${label}</span><input type="checkbox" data-setting="${key}" ${config[key] ? 'checked' : ''}></label>`).join('')}
      <label><span>Gesamtlautstärke</span><input type="range" min="0" max="1" step="0.05" value="${config.volume}" data-setting="volume"></label>
      <label><span>Musiklautstärke</span><input type="range" min="0" max="1" step="0.05" value="${config.musicVolume}" data-setting="musicVolume"></label>
    </div>
    ${action('Fertig', 'close-settings', { icon: 'richtig' })}`;
}
