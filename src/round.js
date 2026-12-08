import { FACTORS, PROFILES, SERIES, VERSION, factKey, makeTask, seededRandom, selectedTaskType } from './math.js';
import { mastery, recordAnswer, recordHint } from './progress.js';
import { scoreCategory, updateBests } from './leaderboard.js';

export const MILESTONES = [3, 5, 10, 20];
export const MEGA_MASTER = 60;
export const CHALLENGE_START = 30_000;
export const CHALLENGE_MAX = 60_000;
const taskStatsKey = (a, b, kind, expert) => `${factKey(a, b)}${kind === 'product' ? '' : `:${kind}${expert && kind.startsWith('scale') ? ':expert' : ''}`}`;
const REVIEW_WEIGHT = { NOT_STARTED: 1, LEARNING: 3, PRACTICING: 4, FLUENT: 1.8, MASTERED: 0.7, REVIEW_NEEDED: 7 };

export function challengeBonus(correct) {
  return Math.min(1000, Math.max(0, Math.round(1000 * (MEGA_MASTER - correct) / (MEGA_MASTER - 1))));
}

export function scoreAnswer({ mode, first, aided, combo, ms, confident }) {
  const multiplier = 1 + Math.min(3, Math.floor(combo / 5));
  if (mode === 'learn') return { points: 100, multiplier: 1, speed: 0 };
  if (!first || aided) return { points: 35, multiplier: 1, speed: 0 };
  const speed = mode === 'rush' && combo >= 3 && confident && ms >= 280 && ms < 3200 ? Math.round((3200 - ms) / 160) : 0;
  return { points: 100 * multiplier + speed, multiplier, speed };
}

export function roundRules(mode, config, reviewOnly = false) {
  const challenge = Boolean(mode === 'rush' && config.rushChallenge || mode === 'master' && config.masterChallenge);
  const rows = config.rows.length ? config.rows : mode === 'master' || reviewOnly ? FACTORS : PROFILES[config.grade].rows;
  return {
    mode, grade: config.grade, rows: [...rows], seconds: challenge ? CHALLENGE_START / 1000 : mode === 'rush' ? config.seconds : 0,
    taskType: mode === 'learn' ? 'product' : selectedTaskType(config.grade, config.taskType),
    expert: mode !== 'learn' && selectedTaskType(config.grade, config.taskType) !== 'product' && Boolean(config.expert),
    challenge, input: ['practice', 'master'].includes(mode) ? config.input : '-', reviewOnly,
  };
}

export class Round {
  constructor({ mode, config, profile, seed, clock, wallClock, emit = () => {}, reviewOnly = false }) {
    Object.assign(this, { mode, config, profile, seed, clock, wallClock, emit, reviewOnly });
    this.random = seededRandom(seed);
    this.school = PROFILES[config.grade];
    this.rules = roundRules(mode, config, reviewOnly);
    this.rows = this.rules.rows;
    this.challenge = this.rules.challenge;
    this.visibleTimer = this.challenge || config.visibleTimer;
    this.duration = this.rules.seconds * 1000;
    this.bonusTime = 0;
    this.category = scoreCategory(this.rules);
    this.limit = this.duration ? Infinity : mode === 'learn' ? 10 : mode === 'master' ? this.school.masteryTasks : 12;
    this.id = `${wallClock().toString(36)}-${seed.toString(36)}`;
    this.started = clock();
    this.pausedAt = null;
    this.pausedFor = 0;
    this.phase = 'ready';
    this.index = 0;
    this.recentKeys = [];
    this.due = new Map();
    this.seenNew = new Set();
    this.stats = { points: 0, correct: 0, firstCorrect: 0, skipped: 0, answered: 0, attempts: 0, incorrect: 0, corrections: 0, combo: 0, bestCombo: 0, fastest: null, gems: 0 };
    const unique = new Map();
    this.rows.forEach(b => FACTORS.forEach(a => unique.set(factKey(a, b), [a, b])));
    if (mode === 'practice' || mode === 'master') {
      this.rows.forEach(a => FACTORS.forEach(b => unique.set(factKey(a, b), [a, b])));
    }
    this.pool = [...unique.values()];
    this.event('session_started', { grade: config.grade, rows: this.rows, taskType: this.rules.taskType, expert: this.rules.expert, duration: this.duration, seed, reviewOnly, challenge: this.challenge, category: this.category });
  }

  event(type, detail = {}) {
    this.emit({ type, version: VERSION, sessionId: this.id, mode: this.mode, at: this.wallClock(), ...detail });
  }

  get elapsed() {
    return (this.pausedAt ?? this.clock()) - this.started - this.pausedFor;
  }

  get remaining() {
    return this.duration ? Math.max(0, this.timeBudget - this.elapsed) : null;
  }

  get timeBudget() {
    return this.challenge ? Math.min(CHALLENGE_MAX, this.duration + this.bonusTime) : this.duration;
  }

  checkTime(elapsed = this.elapsed) {
    if (this.phase !== 'finished' && this.duration && elapsed >= this.timeBudget) this.finish('timer');
    return this.phase === 'finished';
  }

  pause() {
    if (this.pausedAt !== null || this.checkTime()) return false;
    this.pausedAt = this.clock();
    return true;
  }

  resume() {
    if (this.pausedAt === null) return false;
    this.pausedFor += this.clock() - this.pausedAt;
    this.pausedAt = null;
    return true;
  }

  chooseFact(kind) {
    if (this.mode === 'learn') {
      const b = this.rows[(this.index - 1) % this.rows.length];
      return [SERIES[(this.index - 1) % SERIES.length], b];
    }
    const eligible = this.pool.filter(([a, b]) => !this.recentKeys.includes(factKey(a, b)));
    if (this.challenge) {
      const candidates = ['swap', 'match'].includes(kind) ? eligible.filter(([a, b]) => a !== b) : eligible;
      return candidates[Math.floor(this.random() * candidates.length)];
    }
    const ready = eligible.find(([a, b]) => (this.due.get(factKey(a, b))?.at ?? Infinity) <= this.index);
    if (ready) return ready;
    const candidates = eligible.filter(([a, b]) => !this.due.has(factKey(a, b)) && (a !== b || !['swap', 'match'].includes(kind)));
    const weighted = (candidates.length ? candidates : eligible).map(pair => {
      const key = factKey(...pair);
      const fact = this.profile.facts[taskStatsKey(...pair, kind, this.rules.expert)];
      const status = mastery(fact);
      const inverse = mastery(this.profile.facts[taskStatsKey(pair[1], pair[0], kind, this.rules.expert)]);
      let weight = REVIEW_WEIGHT[status];
      if (['FLUENT', 'MASTERED'].includes(status) && this.wallClock() - fact.latest > 7 * 24 * 60 * 60 * 1000) weight *= 1.65;
      if (status === 'NOT_STARTED' && this.seenNew.size >= 3 && this.index % 3 !== 0) weight *= 0.15;
      if (status === 'NOT_STARTED' && ['FLUENT', 'MASTERED'].includes(inverse)) weight *= 1.5;
      if (this.reviewOnly && status === 'NOT_STARTED') weight *= 0.1;
      if (this.reviewOnly && ['REVIEW_NEEDED', 'LEARNING', 'PRACTICING'].includes(status)) weight *= 3;
      if (this.config.rows.includes(pair[1])) weight *= 2.5;
      return { pair, weight };
    });
    let target = this.random() * weighted.reduce((sum, item) => sum + item.weight, 0);
    for (const { pair, weight } of weighted) {
      target -= weight;
      if (target < 0) return pair;
    }
    return weighted[0].pair;
  }

  advance() {
    if (this.pausedAt !== null || this.checkTime() || !['ready', 'resolved'].includes(this.phase)) return false;
    if (this.index >= this.limit) {
      this.finish('complete');
      return false;
    }
    this.index++;
    let kind = 'product';
    if (this.mode === 'master') {
      const kinds = this.config.grade === 4
        ? ['product', 'factor', 'divide', 'swap', 'judge', 'match', 'chain']
        : ['product', 'factor', 'divide', 'swap', 'judge', 'match'];
      kind = kinds[(this.index - 1) % kinds.length];
    }
    if (this.rules.taskType !== 'product') kind = this.rules.taskType;
    const [a, b] = this.chooseFact(kind);
    const key = factKey(a, b);
    const due = this.due.get(key);
    this.due.delete(key);
    kind = due?.kind ?? kind;
    const statsKey = taskStatsKey(a, b, kind, this.rules.expert);
    const known = mastery(this.profile.facts[statsKey]);
    if (known === 'NOT_STARTED') this.seenNew.add(key);
    this.recentKeys = [...this.recentKeys.slice(-1), key];
    const format = (this.mode === 'practice' || this.mode === 'master') &&
      (this.config.input === 'keypad' || (this.config.input === 'mixed' && this.index % 3 === 0)) ? 'keypad' : 'choices';
    const task = makeTask({ a, b, kind, format, grade: this.rules.grade, expert: this.rules.expert, operands: due?.operands, errors: this.challenge ? {} : this.profile.facts[statsKey]?.errors }, this.random);
    const guided = this.mode === 'learn' ||
      (kind === 'product' && this.mode === 'practice' && this.index <= this.school.guided && ['NOT_STARTED', 'LEARNING', 'REVIEW_NEEDED'].includes(known));
    this.task = { ...task, id: this.index, review: Boolean(due), guided };
    this.hintStage = 0;
    this.tries = new Set();
    this.lastSubmit = -Infinity;
    this.last = null;
    this.presentedAt = this.elapsed;
    this.phase = 'answering';
    this.event('task_presented', this.taskDetails());
    return true;
  }

  markPainted(id) {
    if (this.phase === 'answering' && this.task.id === id && !this.tries.size) this.presentedAt = this.elapsed;
  }

  taskDetails() {
    return { taskId: this.task.id, fact: this.task.key, kind: this.task.kind, skill: this.task.skill, goal: this.task.goal, guided: this.task.guided };
  }

  hint({ automatic = false } = {}) {
    if (this.pausedAt !== null || this.checkTime() || this.phase !== 'answering' || this.hintStage >= 3) return false;
    this.hintStage++;
    recordHint(this.profile, this.task);
    this.event('hint_requested', { ...this.taskDetails(), stage: this.hintStage, automatic });
    return true;
  }

  submit(id, value) {
    const elapsed = this.elapsed;
    if (this.pausedAt !== null || this.checkTime(elapsed) || this.phase !== 'answering' || this.task.id !== id ||
        this.tries.has(value) || elapsed - this.lastSubmit < 135 || elapsed - this.presentedAt < 110) return null;
    const { task } = this;
    if (task.options ? !task.options.includes(value) : !Number.isInteger(value) || value < 0 || value > 10000) return null;
    const first = this.tries.size === 0;
    const aided = task.guided || this.hintStage > 0;
    const ms = Math.max(0, elapsed - this.presentedAt);
    const correct = value === task.answer;
    const details = { ...this.taskDetails(), value, first, aided, ms: Math.round(ms) };
    this.lastSubmit = elapsed;
    this.tries.add(value);
    this.stats.attempts++;
    this.event('answer_submitted', details);
    const { before, after } = recordAnswer(this.profile, task, value, { correct, first, aided, ms, at: this.wallClock() });
    this.event(correct ? 'answer_correct' : 'answer_incorrect', details);
    if (after !== before) this.event('mastery_changed', { ...this.taskDetails(), before, after });
    const result = { correct, value, ms, first, aided, before, after, gained: 0, milestone: false };
    this.last = result;
    if (!correct) {
      this.stats.incorrect++;
      this.stats.combo = 0;
      if (!this.challenge) this.due.set(task.key, { at: this.index + 3, kind: task.kind, operands: task.presented });
      return result;
    }
    this.phase = 'resolved';
    this.stats.correct++;
    this.stats.answered++;
    if (this.challenge && this.stats.correct <= MEGA_MASTER) {
      result.timeBonus = challengeBonus(this.stats.correct);
      this.bonusTime += result.timeBonus;
      result.megaMaster = this.stats.correct === MEGA_MASTER;
      if (result.timeBonus) this.event('time_bonus', { correct: this.stats.correct, bonusMs: result.timeBonus });
      if (result.megaMaster) this.event('mega_master', { correct: this.stats.correct });
    }
    if (first) {
      this.stats.firstCorrect++;
      if (!aided && this.mode !== 'learn' && ms >= 280) this.stats.fastest = Math.min(this.stats.fastest ?? Infinity, ms);
    } else {
      this.stats.corrections++;
      this.event('answer_corrected', details);
    }
    if (first && !aided && this.mode !== 'learn') this.stats.combo++;
    else this.stats.combo = 0;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.stats.combo);
    result.milestone = MILESTONES.includes(this.stats.combo);
    Object.assign(result, scoreAnswer({ mode: this.mode, first, aided, combo: this.stats.combo, ms, confident: !this.challenge && ['FLUENT', 'MASTERED'].includes(before) }));
    this.stats.points += result.points;
    result.gained = 1 + (result.milestone ? 2 : 0) + (before !== after && after === 'MASTERED' ? 2 : 0);
    this.stats.gems += result.gained;
    this.profile.gems += result.gained;
    if (result.milestone) this.event('combo_milestone', { combo: this.stats.combo });
    return result;
  }

  skip() {
    if (this.pausedAt !== null || this.checkTime() || (!this.challenge && this.mode !== 'rush') || this.phase !== 'answering' || !this.tries.size) return false;
    this.phase = 'resolved';
    this.stats.answered++;
    this.stats.skipped++;
    return true;
  }

  finish(reason) {
    if (this.phase === 'finished') return this.summary;
    // The timer can interrupt a task, even after a first mistake while the player is correcting it.
    const evaluated = this.stats.answered;
    this.phase = 'finished';
    const completed = reason !== 'exit';
    const recordKey = this.category;
    const previous = this.profile.records[recordKey];
    const eligible = completed && this.mode !== 'learn' && this.stats.correct > 0;
    this.summary = {
      ...this.stats, evaluated, mode: this.mode, completed, reason, grade: this.config.grade, seconds: this.rules.seconds,
      at: this.wallClock(), roundId: this.id, category: recordKey, rules: this.rules, challenge: this.challenge,
      megaMaster: this.challenge && this.stats.correct >= MEGA_MASTER,
    };
    const baseline = this.profile.bests[recordKey] ?? (previous ? updateBests({}, previous).best : {});
    const comparison = eligible ? updateBests(baseline, this.summary) : { best: baseline, improved: [] };
    if (eligible) this.profile.bests[recordKey] = comparison.best;
    const personalBest = comparison.improved.includes('points');
    Object.assign(this.summary, { personalBest, bests: comparison.best, previousBests: baseline, improved: comparison.improved });
    if (personalBest) {
      this.profile.records[recordKey] = this.summary;
      this.event('personal_best', { points: this.stats.points, recordKey });
    }
    if (completed) {
      this.profile.history.push(this.summary);
      if (this.profile.history.length > 40) this.profile.history.shift();
    }
    const activeMs = reason === 'timer' ? this.timeBudget : Math.round(this.elapsed);
    this.event('session_completed', { reason, activeMs, category: this.category, megaMaster: this.summary.megaMaster, ...this.stats });
    return this.summary;
  }
}
