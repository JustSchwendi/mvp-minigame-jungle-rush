export const LEADERBOARD_VERSION = 1;
export const METRICS = ['points', 'correct', 'fastest'];
const better = (metric, value, previous) => metric === 'fastest' ? value < previous : value > previous;

export function scoreCategory({ mode, grade, rows, seconds, challenge, input, reviewOnly, taskType, expert }) {
  const pace = challenge ? 'challenge-v1' : String(seconds * 1000);
  return `${mode}:${grade}:${[...rows].sort((a, b) => a - b).join(',')}:${pace}:${input}:${reviewOnly}${grade >= 3 ? `:type-${taskType ?? 'product'}${expert ? '-expert' : '-varied'}` : ''}`;
}

export function updateBests(previous = {}, summary) {
  const best = { ...previous };
  const improved = [];
  for (const metric of METRICS) {
    const value = metric === 'fastest' ? Math.round(summary.fastest) : summary[metric];
    if (!Number.isSafeInteger(value) || value <= 0) continue;
    if (!Number.isSafeInteger(best[metric]) || better(metric, value, best[metric])) {
      best[metric] = value;
      improved.push(metric);
    }
  }
  return { best, improved };
}

export function leaderboardEntry(summary) {
  return {
    version: LEADERBOARD_VERSION,
    roundId: summary.roundId,
    category: summary.category,
    rules: { ...summary.rules, rows: [...summary.rules.rows] },
    stats: {
      points: summary.points, correct: summary.correct, firstCorrect: summary.firstCorrect,
      fastest: summary.fastest === null ? null : Math.round(summary.fastest),
      bestCombo: summary.bestCombo, evaluated: summary.evaluated, megaMaster: summary.megaMaster,
    },
  };
}

function metrics(values) {
  return Object.fromEntries(METRICS.filter(key => Number.isSafeInteger(values?.[key]) && values[key] > 0).map(key => [key, values[key]]));
}

export function leaderboardSnapshot(value, family) {
  return {
    best: metrics(value?.best),
    personal: metrics(value?.personal),
    entries: family && Array.isArray(value?.entries) ? value.entries
      .filter(entry => typeof entry?.alias === 'string').map(entry => ({
        alias: entry.alias.slice(0, 60), ...metrics(entry),
      }))
      .sort((a, b) => (b.points ?? 0) - (a.points ?? 0) ||
        (b.correct ?? 0) - (a.correct ?? 0) ||
        (a.fastest ?? Infinity) - (b.fastest ?? Infinity) || a.alias.localeCompare(b.alias, 'de-AT'))
      .slice(0, 100) : [],
  };
}
