import { classify } from './math.js';
import { updateBests } from './leaderboard.js';

export const STORAGE_KEY = 'jungle-multiplication-rush.v1';
export const DEFAULT_SETTINGS = {
  grade: 2, taskType: 'auto', expert: false, rows: [], seconds: 60, rushChallenge: false, masterChallenge: false, visibleTimer: true, input: 'mixed',
  sound: true, volume: 0.65, music: true, musicVolume: 0.30, haptics: false, reducedMotion: false,
};
export const STATUS = {
  NOT_STARTED: { labelKey: 'status.notStarted', mark: '·', css: 'open' },
  LEARNING: { labelKey: 'status.learning', mark: '○', css: 'learning' },
  PRACTICING: { labelKey: 'status.practicing', mark: '◐', css: 'practice' },
  FLUENT: { labelKey: 'status.fluent', mark: '✓', css: 'fluent' },
  MASTERED: { labelKey: 'status.mastered', mark: '★', css: 'mastered' },
  REVIEW_NEEDED: { labelKey: 'status.review', mark: '↻', css: 'review' },
};

const blankFact = () => ({
  attempts: 0, correct: 0, incorrect: 0, firstTries: 0, firstCorrect: 0,
  hints: 0, aidedCorrect: 0, corrections: 0, latest: 0,
  errors: {}, patterns: {}, recent: [], unaidedTimes: [],
});

export function mastery(fact) {
  if (!fact?.attempts) return 'NOT_STARTED';
  const { recent } = fact;
  const success = item => item.correct && !item.aided;
  const lastThree = recent.slice(-3);
  const previous = recent.slice(0, -2);
  if (previous.filter(success).length >= 3 && recent.slice(-2).every(item => !success(item))) return 'REVIEW_NEEDED';
  if (recent.length >= 5 && recent.slice(-5).every(success)) {
    const times = recent.slice(-5).map(item => item.ms).sort((a, b) => a - b);
    if (times[2] <= 4000) return 'MASTERED';
  }
  if (lastThree.length === 3 && lastThree.every(success)) return 'FLUENT';
  if (recent.filter(success).length >= 2) return 'PRACTICING';
  return 'LEARNING';
}

export function recordHint(profile, task) {
  const fact = profile.facts[task.statsKey] ??= blankFact();
  fact.hints++;
}

export function recordAnswer(profile, task, value, { correct, first, aided, ms, at }) {
  const fact = profile.facts[task.statsKey] ??= blankFact();
  const before = mastery(fact);
  fact.attempts++;
  fact.latest = at;
  if (correct) fact.correct++;
  else fact.incorrect++;
  if (first) {
    fact.firstTries++;
    if (correct) fact.firstCorrect++;
    fact.recent.push({ correct, aided, ms });
    if (fact.recent.length > 10) fact.recent.shift();
    if (correct && !aided) {
      fact.unaidedTimes.push(ms);
      if (fact.unaidedTimes.length > 12) fact.unaidedTimes.shift();
    }
  } else if (correct) {
    fact.corrections++;
  }
  if (correct && aided) fact.aidedCorrect++;
  if (!correct) {
    const error = String(value);
    const pattern = classify(task, value);
    fact.errors[error] = (fact.errors[error] ?? 0) + 1;
    fact.patterns[pattern] = (fact.patterns[pattern] ?? 0) + 1;
  }
  const after = mastery(fact);
  return { before, after };
}

export function newProfile() {
  return { version: 1, settings: { ...DEFAULT_SETTINGS, rows: [] }, gems: 0, facts: {}, records: {}, bests: {}, history: [], events: [] };
}

export function loadProfile(storage) {
  try {
    const saved = JSON.parse((storage ?? globalThis.localStorage).getItem(STORAGE_KEY));
    if (saved?.version !== 1) return newProfile();
    const profile = newProfile();
    const settings = { ...profile.settings, ...saved.settings };
    if (![2, 3, 4].includes(settings.grade)) settings.grade = 2;
    if (!['auto', 'product', 'scale10', 'scale100'].includes(settings.taskType)) settings.taskType = 'auto';
    settings.rows = Array.isArray(settings.rows) ? [...new Set(settings.rows.filter(row => Number.isInteger(row) && row >= 1 && row <= 10))] : [];
    if (![0, 30, 60, 90].includes(settings.seconds)) settings.seconds = 60;
    if (!['mixed', 'choices', 'keypad'].includes(settings.input)) settings.input = 'mixed';
    for (const key of ['volume', 'musicVolume']) {
      if (!Number.isFinite(settings[key]) || settings[key] < 0 || settings[key] > 1) settings[key] = DEFAULT_SETTINGS[key];
    }
    for (const key of ['rushChallenge', 'masterChallenge', 'expert', 'visibleTimer', 'sound', 'music', 'haptics', 'reducedMotion']) {
      if (typeof settings[key] !== 'boolean') settings[key] = DEFAULT_SETTINGS[key];
    }
    profile.settings = settings;
    if (Number.isSafeInteger(saved.gems) && saved.gems >= 0) profile.gems = saved.gems;
    profile.history = Array.isArray(saved.history) ? saved.history.filter(item => item && Number.isFinite(item.points)).slice(-40) : [];
    profile.events = Array.isArray(saved.events) ? saved.events.filter(item => typeof item?.type === 'string').slice(-400) : [];
    for (const [key, fact] of Object.entries(saved.facts ?? {})) {
      if (/^(10|[1-9])×(10|[1-9])(?::(?:factor|divide|judge|swap|match|chain|scale10|scale100)(?::expert)?)?$/.test(key) && fact &&
          Number.isFinite(fact.attempts) && Array.isArray(fact.recent) && Array.isArray(fact.unaidedTimes) && fact.errors && fact.patterns) {
        profile.facts[key] = { ...blankFact(), ...fact };
      }
    }
    for (const [key, record] of Object.entries(saved.records ?? {})) {
      if (key !== '__proto__' && record && Number.isFinite(record.points)) profile.records[key] = record;
    }
    for (const [key, best] of Object.entries(saved.bests ?? {})) {
      if (key !== '__proto__' && best) profile.bests[key] = updateBests({}, best).best;
    }
    return profile;
  } catch {
    return newProfile();
  }
}

export function saveProfile(profile, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}
