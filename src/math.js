export const VERSION = '1.0.0';
export const SERIES = [1, 2, 5, 10, 3, 4, 6, 7, 8, 9];
export const FACTORS = Array.from({ length: 10 }, (_, index) => index + 1);
export const PROFILES = {
  2: { rows: SERIES.slice(0, 4), guided: 3, masteryTasks: 10 },
  3: { rows: FACTORS, guided: 1, masteryTasks: 10 },
  4: { rows: FACTORS, guided: 0, masteryTasks: 12 },
};

export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const factKey = (a, b) => `${a}×${b}`;
const product = (a, b) => `${a} × ${b}`;
const pick = (list, random) => list[Math.floor(random() * list.length)];

function shuffle(items, random) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

function numbers(a, b, answer, kind, delta, errors, random) {
  const neighbor = [a - 1, a + 1].filter(x => FACTORS.includes(x)).map(x => x * b);
  neighbor.push(...[b - 1, b + 1].filter(x => FACTORS.includes(x)).map(x => a * x));
  const inverse = kind === 'factor' || kind === 'divide';
  const max = inverse ? 10 : 100;
  const explainable = inverse
    ? [answer - 1, answer + 1, a === b ? answer + 2 : a, answer - 2, answer + 2]
    : [...shuffle(neighbor, random).slice(0, 2).map(x => x + delta), a + b + delta, Number(String(answer).split('').reverse().join('')), answer - 2, answer + 2];
  const recentErrors = Object.entries(errors).sort((first, second) => second[1] - first[1]).map(([value]) => Number(value));
  const ordered = [...recentErrors.slice(0, 1), ...explainable, answer - 1, answer + 1, ...FACTORS];
  const distractors = [...new Set(ordered)].filter(x => Number.isInteger(x) && x >= 1 && x <= max && x !== answer).slice(0, 3);
  return shuffle([answer, ...distractors], random);
}

export function makeTask({ a, b, kind = 'product', format = 'choices', errors = {} }, random) {
  const total = a * b;
  let question = `${product(a, b)} = ?`;
  let answer = total;
  let instruction = 'Wie viel ist das?';
  let solution = `${product(a, b)} = ${total}`;
  let options;
  let delta = 0;
  if ((kind === 'swap' || kind === 'match') && a === b) kind = 'product';
  switch (kind) {
    case 'factor':
      question = `${a} × ? = ${total}`;
      instruction = 'Welche Zahl fehlt?';
      answer = b;
      break;
    case 'divide':
      question = `${total} : ${a} = ?`;
      instruction = 'Wie viel bekommt jede Gruppe?';
      answer = b;
      solution = `${total} : ${a} = ${b}`;
      break;
    case 'judge': {
      const correct = random() >= 0.5;
      const shown = correct ? total : numbers(a, b, total, 'product', 0, {}, random).find(x => x !== total);
      question = `${product(a, b)} = ${shown}`;
      instruction = 'Stimmt diese Rechnung?';
      answer = correct ? 'Ja' : 'Nein';
      options = ['Ja', 'Nein'];
      break;
    }
    case 'swap':
      question = product(b, a);
      instruction = 'Welche Rechnung ist die Tauschaufgabe?';
      answer = product(a, b);
      options = shuffle([answer, product(b, a), product(a, a), product(b, b)], random);
      solution = `${product(b, a)} = ${answer}`;
      break;
    case 'match': {
      question = `Ergebnis ${total}`;
      instruction = 'Welches Paar ergibt zweimal diese Zahl?';
      const pair = (first, second, third, fourth) => `${product(first, second)} und ${product(third, fourth)}`;
      const other = (a % 10) + 1;
      const next = (b % 10) + 1;
      answer = pair(a, b, b, a);
      options = shuffle([answer, pair(a, b, other, b), pair(a, next, b, a), pair(other, b, a, next)], random);
      solution = `${product(a, b)} und ${product(b, a)} ergeben ${total}.`;
      break;
    }
    case 'chain':
      delta = total === 100 ? -pick([1, 2, 3], random) : pick([1, 2, 3], random);
      answer = total + delta;
      question = `${product(a, b)} ${delta < 0 ? '−' : '+'} ${Math.abs(delta)} = ?`;
      instruction = 'Rechne zuerst mal.';
      solution = `${total} ${delta < 0 ? '−' : '+'} ${Math.abs(delta)} = ${answer}`;
      break;
  }
  const key = factKey(a, b);
  const presented = kind === 'swap' ? [b, a] : [a, b];
  return {
    a, b, kind, total, delta, answer, question, instruction, solution,
    key, presented, skill: 'einmaleins', goal: kind, version: VERSION,
    statsKey: kind === 'product' ? key : `${key}:${kind}`,
    options: options ?? (format === 'keypad' ? null : numbers(a, b, answer, kind, delta, errors, random)),
  };
}

export function explain(task, stage) {
  const { a, b, total, kind, delta, solution } = task;
  const groups = a === 1 ? `1 Gruppe mit ${b}` : `${a} Gruppen mit je ${b}`;
  const add = Array(a).fill(b).join(' + ');
  if (kind === 'chain') {
    return stage === 1 ? `Rechne zuerst ${product(a, b)}. Dann ${delta < 0 ? 'zieh' : 'zähl'} ${Math.abs(delta)} ${delta < 0 ? 'ab' : 'dazu'}.` : solution;
  }
  if (kind === 'divide' || kind === 'factor') {
    return stage === 1 ? `Verteile ${total} gleichmäßig auf ${a} Gruppen. Wie viele sind in jeder Gruppe?` : `${product(a, b)} = ${total}. In jeder Gruppe sind ${b}.`;
  }
  if (kind === 'swap' || kind === 'match') {
    return stage === 1 ? 'Vertausche die beiden Zahlen. Das Ergebnis bleibt gleich.' : solution;
  }
  if (stage === 1) return `${groups}. ${a > 1 ? add : 'Zähl die Blüten.'}`;
  if (stage === 2 && ![1, 2, 5, 10].includes(a)) {
    const anchor = a <= 4 ? 2 : a === 9 ? 10 : 5;
    const difference = Math.abs(a - anchor);
    const offset = difference * b;
    const operation = a < anchor ? '−' : '+';
    const steps = difference === 1 ? `${b}` : product(difference, b);
    return `Starte mit ${product(anchor, b)} = ${anchor * b}. Rechne ${anchor * b} ${operation} ${steps}${difference > 1 ? ` (also ${offset})` : ''}.`;
  }
  return `${add} = ${total}. ${solution}.`;
}

export function classify(task, answer) {
  if (task.kind !== 'product') return task.kind === 'judge' ? 'statement' : 'transfer';
  const { a, b, total } = task;
  if (a + b === answer) return 'addition';
  if ([total - a, total + a, total - b, total + b].includes(answer)) return 'neighbor';
  if (Number(String(total).split('').reverse().join('')) === answer) return 'reversedDigits';
  return 'other';
}
