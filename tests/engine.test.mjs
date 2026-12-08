import assert from 'node:assert/strict';
import test from 'node:test';
import { FACTORS, SERIES, explain, factKey, makeTask, seededRandom } from '../src/math.js';
import { loadProfile, mastery, newProfile, saveProfile } from '../src/progress.js';
import { Round, challengeBonus, scoreAnswer } from '../src/round.js';
import { leaderboardEntry, leaderboardSnapshot, updateBests } from '../src/leaderboard.js';

function fixture(mode = 'practice', options = {}) {
  let time = 0;
  const profile = newProfile();
  const events = [];
  const round = new Round({
    mode, profile, config: { ...profile.settings, ...options }, seed: 4319,
    clock: () => time, wallClock: () => 1_798_000_000_000 + time, emit: event => events.push(event),
  });
  return { round, profile, events, pass: ms => time += ms };
}

test('all small multiplication expressions and transfer variants have one valid answer', () => {
  const random = seededRandom(57);
  const operands = value => value.split(' × ').map(Number);
  const calculate = value => operands(value).reduce((a, b) => a * b);
  for (const a of FACTORS) for (const b of FACTORS) {
    for (const kind of ['product', 'divide', 'factor', 'judge', 'swap', 'match', 'chain']) {
      for (let sample = 0; sample < 16; sample++) {
        const task = makeTask({ a, b, kind }, random);
        assert.equal(new Set(task.options).size, task.options.length);
        assert.ok(task.options.includes(task.answer));
        if (typeof task.answer === 'number') {
          assert.equal(task.options.length, 4);
          assert.ok(task.options.every(n => Number.isInteger(n) && n >= 1 && n <= (kind === 'factor' || kind === 'divide' ? 10 : 100)));
        }
        switch (task.kind) {
          case 'product': assert.equal(task.answer, a * b); break;
          case 'factor': assert.equal(a * task.answer, a * b); break;
          case 'divide': assert.equal(a * b / a, task.answer); break;
          case 'judge':
            assert.equal(task.answer, Number(task.question.split(' = ').at(-1)) === a * b ? 'Ja' : 'Nein');
            break;
          case 'swap':
            assert.deepEqual(operands(task.answer), operands(task.question).reverse());
            break;
          case 'match':
            assert.deepEqual(task.options.filter(pair => pair.split(' und ').every(expression => calculate(expression) === a * b)), [task.answer]);
            break;
          case 'chain': assert.equal(task.answer, a * b + task.delta); break;
        }
      }
    }
  }
});

test('seed reproducibility and positions are independent of the correct value', () => {
  function draw(seed) {
    const random = seededRandom(seed);
    return Array.from({ length: 64 }, () => makeTask({ a: 7, b: 8, errors: { 48: 4 } }, random));
  }
  assert.deepEqual(draw(4), draw(4));
  assert.notDeepEqual(draw(5), draw(4));
  assert.equal(new Set(draw(4).map(task => task.options.indexOf(task.answer))).size, 4);
  assert.ok(draw(4).every(task => task.options.includes(48)));
  assert.match(explain(makeTask({ a: 9, b: 6 }, seededRandom(1)), 2), /60 − 6/);
});

test('Learn covers the full selected row through groups and ignores speed', () => {
  const { round, pass } = fixture('learn', { rows: [6] });
  const factors = [];
  while (round.advance()) {
    const { task } = round;
    factors.push(task.a);
    assert.equal(task.b, 6);
    assert.equal(task.guided, true);
    pass(7000);
    assert.equal(round.submit(task.id, task.answer).points, 100);
  }
  assert.deepEqual(factors, SERIES);
  assert.equal(round.summary.fastest, null);
});

test('practice spaces errors, adapts to a first attempt, and distinguishes correction', () => {
  const { round, profile, pass, events } = fixture('practice', { rows: [4], input: 'choices' });
  round.advance();
  const first = round.task;
  const wrong = first.options.find(option => option !== first.answer);
  pass(400);
  assert.equal(round.submit(first.id, wrong).correct, false);
  assert.equal(round.submit(first.id, wrong), null);
  assert.equal(round.submit(first.id, first.answer), null);
  assert.equal(round.hint(), true);
  pass(180);
  assert.equal(round.submit(first.id, first.answer).first, false);
  assert.equal(round.submit(first.id, first.answer), null);
  const fact = profile.facts[first.key];
  assert.equal(fact.firstTries, 1);
  assert.equal(fact.firstCorrect, 0);
  assert.equal(fact.corrections, 1);
  assert.equal(fact.incorrect, 1);
  assert.equal(fact.errors[wrong], 1);
  assert.ok(events.some(event => event.type === 'answer_corrected'));
  for (let index = 0; index < 3; index++) {
    round.advance();
    assert.equal(round.submit(first.id, first.answer), null);
    if (index < 2) assert.notEqual(round.task.key, first.key);
    else {
      assert.equal(round.task.key, first.key);
      assert.equal(round.task.review, true);
    }
    pass(800);
    round.submit(round.task.id, round.task.answer);
  }
});

test('mastery transitions and opposite directions are recorded independently', () => {
  const { round, profile, pass } = fixture('rush', { seconds: 0, rows: [5] });
  round.chooseFact = () => [4, 5];
  for (let index = 0; index < 5; index++) {
    round.advance();
    pass(3300);
    round.submit(round.task.id, 20);
    assert.equal(mastery(profile.facts[factKey(4, 5)]), ['LEARNING', 'PRACTICING', 'FLUENT', 'FLUENT', 'MASTERED'][index]);
  }
  assert.equal(mastery(profile.facts[factKey(5, 4)]), 'NOT_STARTED');
  for (let index = 0; index < 2; index++) {
    round.advance();
    const incorrect = round.task.options.find(option => option !== 20);
    pass(3300);
    round.submit(round.task.id, incorrect);
    round.skip();
  }
  assert.equal(mastery(profile.facts[factKey(4, 5)]), 'REVIEW_NEEDED');
});

test('scoring prioritizes unaided accuracy and only adds speed for confident Rush facts', () => {
  const score = data => scoreAnswer({ mode: 'rush', first: true, aided: false, combo: 5, ms: 1000, confident: true, ...data });
  assert.equal(score({}).multiplier, 2);
  assert.ok(score({}).speed > 0);
  assert.equal(score({ confident: false }).speed, 0);
  assert.equal(score({ ms: 120 }).speed, 0);
  assert.equal(score({ mode: 'practice' }).speed, 0);
  assert.equal(score({ first: false }).points, 35);
  assert.equal(score({ aided: true }).points, 35);
  assert.equal(score({ mode: 'learn', ms: 330_000 }).points, 100);
});

test('timer freezes on pause and excludes both pause and paint time from answer latency', () => {
  const { round, pass, events } = fixture('rush', { seconds: 30 });
  round.advance();
  pass(90);
  round.markPainted(round.task.id);
  pass(850);
  round.pause();
  pass(55_000);
  assert.equal(round.remaining, 29_060);
  assert.equal(round.submit(round.task.id, round.task.answer), null);
  round.resume();
  pass(350);
  assert.equal(round.submit(round.task.id, round.task.answer).ms, 1200);
  round.advance();
  pass(29_000);
  assert.equal(round.submit(round.task.id, round.task.answer), null);
  assert.equal(round.summary.reason, 'timer');
  assert.equal(round.checkTime(), true);
  assert.equal(events.filter(event => event.type === 'session_completed').length, 1);
  assert.equal(events.filter(event => event.type === 'personal_best').length, 1);
});

test('a time-out leaves an open task out of the round score, even during a correction', () => {
  const { round, pass, profile } = fixture('rush', { seconds: 30 });
  round.advance();
  pass(400);
  round.submit(round.task.id, round.task.options.find(option => option !== round.task.answer));
  pass(30_000);
  round.checkTime();
  assert.equal(round.summary.evaluated, 0);
  assert.equal(round.summary.correct, 0);
  assert.equal(round.summary.incorrect, 1);
  assert.equal(round.summary.personalBest, false);
  const untimed = fixture('practice');
  untimed.round.advance();
  untimed.round.finish('exit');
  assert.equal(untimed.profile.history.length, 0);
  assert.equal(profile.history.length, 1);
});

test('sixteen first tries and one correction finish at seventeen out of seventeen', () => {
  const { round, pass } = fixture('rush', { seconds: 30 });
  for (let index = 0; index < 17; index++) {
    round.advance();
    pass(700);
    if (index === 16) {
      round.submit(round.task.id, round.task.options.find(option => option !== round.task.answer));
      pass(300);
    }
    round.submit(round.task.id, round.task.answer);
  }
  round.advance();
  pass(round.remaining);
  assert.equal(round.submit(round.task.id, round.task.answer), null);
  assert.equal(round.summary.evaluated, 17);
  assert.equal(round.summary.correct, 17);
  assert.equal(round.summary.firstCorrect, 16);
  assert.equal(round.summary.corrections, 1);
});

test('high combos award milestones, reliable records and local persistence', () => {
  const { round, pass, profile, events } = fixture('rush', { seconds: 90 });
  for (let solved = 0; solved < 20; solved++) {
    round.advance();
    pass(650);
    round.submit(round.task.id, round.task.answer);
  }
  assert.deepEqual(events.filter(event => event.type === 'combo_milestone').map(event => event.combo), [3, 5, 10, 20]);
  assert.equal(round.finish('timer').bestCombo, 20);
  assert.equal(profile.gems, 28);
  let saved;
  const storage = { getItem: () => saved, setItem: (key, json) => { saved = json; } };
  assert.equal(saveProfile(profile, storage), true);
  assert.deepEqual(loadProfile(storage), profile);
  assert.equal(loadProfile({ getItem: () => '[' }).gems, 0);
  assert.equal(saveProfile(profile, { setItem() { throw new Error('full'); } }), false);
});

test('both time challenges start at 30 seconds; bonuses decrease and stop at 60', () => {
  for (const mode of ['rush', 'master']) {
    const { round, events, pass } = fixture(mode, { [`${mode}Challenge`]: true, visibleTimer: false });
    assert.equal(round.remaining, 30_000);
    assert.equal(round.visibleTimer, true);
    assert.equal(round.limit, Infinity);
    assert.equal(challengeBonus(1), 1000);
    assert.equal(challengeBonus(60), 0);
    for (let index = 1; index <= 61; index++) {
      assert.equal(round.advance(), true);
      pass(400);
      const before = round.remaining;
      const result = round.submit(round.task.id, round.task.answer);
      assert.equal(round.remaining, before + challengeBonus(index));
      assert.ok(challengeBonus(index) <= challengeBonus(index - 1));
      assert.equal(round.submit(round.task.id, round.task.answer), null);
      assert.equal(Boolean(result.megaMaster), index === 60);
    }
    assert.equal(events.filter(event => event.type === 'mega_master').length, 1);
    assert.equal(events.filter(event => event.type === 'time_bonus').length, 59);
    assert.equal(round.timeBudget, 60_000);
    round.pause();
    const before = round.remaining;
    pass(31_000);
    assert.equal(round.remaining, before);
    round.resume();
    pass(before);
    assert.equal(round.checkTime(), true);
    assert.equal(round.summary.megaMaster, true);
    assert.equal(round.summary.correct, 61);
    assert.equal(round.advance(), false);
    assert.equal(events.find(event => event.type === 'session_completed').activeMs, 60_000);
    assert.match(round.summary.category, /challenge-v1/);
  }
});

test('a time bonus applies to the correct solution after a mistake and never to the wrong tap', () => {
  const { round, pass } = fixture('master', { masterChallenge: true });
  round.advance();
  pass(280);
  const wrong = round.task.options.find(option => option !== round.task.answer);
  assert.equal(round.submit(round.task.id, wrong).correct, false);
  assert.equal(round.bonusTime, 0);
  pass(200);
  const correction = round.submit(round.task.id, round.task.answer);
  assert.equal(correction.timeBonus, 1000);
  assert.equal(round.stats.fastest, null);
});

test('leaderboard categories and independent records keep award payloads profile-free', () => {
  const { round, profile, pass } = fixture('rush', { rushChallenge: true });
  round.advance();
  pass(521);
  round.submit(round.task.id, round.task.answer);
  const summary = round.finish('timer');
  const entry = leaderboardEntry(summary);
  assert.deepEqual(Object.keys(entry), ['version', 'roundId', 'category', 'rules', 'stats']);
  assert.deepEqual(entry.stats, { points: 100, correct: 1, firstCorrect: 1, fastest: 521, bestCombo: 1, evaluated: 1, megaMaster: false });
  assert.deepEqual(profile.bests[summary.category], { points: 100, correct: 1, fastest: 521 });
  assert.deepEqual(updateBests({ points: 200, correct: 2, fastest: 800 }, entry.stats), {
    best: { points: 200, correct: 2, fastest: 521 }, improved: ['fastest'],
  });
  const snapshot = { best: { points: 900 }, entries: [{ alias: '<Fuchs>', points: 900, privateId: '1' }] };
  assert.deepEqual(leaderboardSnapshot(snapshot, false).entries, []);
  assert.deepEqual(leaderboardSnapshot(snapshot, true).entries, [{ alias: '<Fuchs>', points: 900 }]);
});


test('school grades introduce place-value transfer and retain independent progress', () => {
  for (const grade of [2, 3, 4]) {
    const { round, profile, pass } = fixture('practice', { grade, rows: [7], input: 'keypad' });
    const kinds = new Set();
    while (round.advance()) {
      const task = round.task;
      kinds.add(task.kind);
      if (task.kind.startsWith('scale')) {
        assert.equal(task.answer, task.presented[0] * task.presented[1]);
        assert.ok(task.answer <= (grade === 3 ? 1000 : 10000));
        assert.match(explain(task, 1), /Rechne zuerst/);
        assert.equal(task.options, null);
      }
      pass(500);
      assert.equal(round.submit(task.id, task.answer).correct, true);
    }
    assert.deepEqual([...kinds], [grade === 2 ? 'product' : grade === 3 ? 'scale10' : 'scale100']);
    const storage = { value: '', setItem(key, value) { this.value = value; }, getItem() { return this.value; } };
    saveProfile(profile, storage);
    assert.deepEqual(Object.keys(loadProfile(storage).facts).sort(), Object.keys(profile.facts).sort());
  }
  for (const kind of ['scale10', 'scale100']) for (const a of FACTORS) for (const b of FACTORS) {
    const task = makeTask({ a, b, kind, grade: kind === 'scale10' ? 3 : 4 }, seededRandom(a * 100 + b));
    assert.equal(task.options.length, 4);
    assert.equal(new Set(task.options).size, 4);
    assert.ok(task.options.every(value => value > 0 && value <= (kind === 'scale10' ? 1000 : 10000)));
    assert.equal(task.options.filter(value => value === task.answer).length, 1);
  }
});


test('selected task type applies immediately and stays separate in records', () => {
  for (const [grade, taskType] of [[3, 'product'], [3, 'scale10'], [4, 'product'], [4, 'scale10'], [4, 'scale100']]) {
    const { round, pass } = fixture('practice', { grade, taskType, input: 'choices' });
    round.advance();
    assert.equal(round.task.kind, taskType);
    assert.equal(round.rules.taskType, taskType);
    assert.match(round.category, new RegExp(`type-${taskType}-varied$`));
    pass(500);
    assert.equal(round.submit(round.task.id, round.task.answer).correct, true);
  }
  const invalid = fixture('rush', { grade: 3, taskType: 'scale100' }).round;
  invalid.advance();
  assert.equal(invalid.task.kind, 'scale10');
});


test('scaled and expert tasks vary operands, stay in range and explain the actual calculation', () => {
  for (const [grade, kind, expert] of [[3, 'scale10', false], [4, 'scale10', false], [4, 'scale100', false], [3, 'scale10', true], [4, 'scale100', true]]) {
    const forms = new Set();
    const random = seededRandom(12);
    for (const a of FACTORS) for (const b of FACTORS) for (let i = 0; i < 8; i++) {
      const task = makeTask({ a, b, kind, grade, expert }, random);
      const [x, y] = task.presented;
      assert.equal(task.answer, x * y);
      assert.ok(task.answer <= (grade === 3 ? 1000 : 10000));
      assert.equal(new Set(task.options).size, 4);
      assert.ok(task.options.every(value => value > 0 && value <= (grade === 3 ? 1000 : 10000)));
      assert.ok(task.solution.includes(String(task.answer)));
      assert.ok(task.transferHint);
      if (expert) assert.ok(x % 10 || y % 10);
      forms.add(x >= 10 && y >= 10 ? 'both' : x >= 10 ? 'left' : 'right');
    }
    assert.ok(forms.has('both'));
    if (!(expert && kind === 'scale100')) {
      assert.ok(forms.has('left'));
      assert.ok(forms.has('right'));
    }
  }
});

test('expert progress survives reload and uses a separate leaderboard category', () => {
  const { round, profile, pass } = fixture('practice', { grade: 3, taskType: 'scale10', expert: true });
  round.advance();
  assert.match(round.category, /type-scale10-expert$/);
  assert.match(round.task.statsKey, /:expert$/);
  pass(500);
  round.submit(round.task.id, round.task.answer);
  const storage = { value: '', setItem(key, value) { this.value = value; }, getItem() { return this.value; } };
  saveProfile(profile, storage);
  assert.ok(loadProfile(storage).facts[round.task.statsKey]);
});
