// Jungle Rush — i18n-Kern.
// Sprachkataloge liegen unter locales/<lang>.json (siehe locales/README.md).
// Detektion: Cookie „jr-lang“ → ?lang= (Test) → navigator.language → 'de'.
// Ein Sprachwechsel setzt das Cookie und lädt die Seite neu, damit eine Runde
// nicht mit gemischten Sprachen läuft (Aufgaben werden bei der Generierung
// einsprachig "eingebrannt"). Laufende Runde geht dabei verloren.
export const SUPPORTED = ['de', 'en', 'es', 'it', 'pl', 'sk', 'cs', 'nl', 'da', 'sv', 'nb', 'pt', 'tr', 'hu', 'ro', 'hr', 'sr', 'sl', 'ar', 'uk', 'ru'];

// RTL-Sprachen: applyLanguage setzt für diese Codes dir="rtl" auf <html>.
// Erster Fall: ar (Arabisch). Zahlen bleiben westlich (Intl.NumberFormat('ar')
// rendert in aktuellem ICU latn — empirisch geprüft, siehe locales/README.md).
const RTL_LANGUAGES = new Set(['ar']);

// Endonyme Namen + Flaggen (Emoji). Auf Windows werden Flaggen als
// Ländercodes gerendert — bewusst akzeptiert (Endonyme brauchen keine Übersetzung).
export const LANGUAGES = [
  ['de', '🇩🇪 Deutsch'],
  ['en', '🇬🇧 English'],
  ['es', '🇪🇸 Español'],
  ['it', '🇮🇹 Italiano'],
  ['pl', '🇵🇱 Polski'],
  ['sk', '🇸🇰 Slovenčina'],
  ['cs', '🇨🇿 Čeština'],
  ['nl', '🇳🇱 Nederlands'],
  ['da', '🇩🇰 Dansk'],
  ['sv', '🇸🇪 Svenska'],
  ['nb', '🇳🇴 Norsk'],
  ['pt', '🇵🇹 Português'],
  ['tr', '🇹🇷 Türkçe'],
  ['hu', '🇭🇺 Magyar'],
  ['ro', '🇷🇴 Română'],
  ['hr', '🇭🇷 Hrvatski'],
  ['sr', '🇷🇸 Srpski'],
  ['sl', '🇸🇮 Slovenščina'],
  ['ar', '🇸🇦 العربية'],
  ['uk', '🇺🇦 Українська'],
  ['ru', '🇷🇺 Русский'],
];

const COOKIE = 'jr-lang';
let catalog = null;
let lang = 'de';
let rules = null;
let numberFormat = null;
let secondsFormat = null;
let bonusFormat = null;

// Node (Unit-Tests) hat kein DOM/fetch: synchron de.json nachladen, damit
// Engine und Tests weiterhin Deutsch sehen. getBuiltinModule: Node ≥ 22.3.
if (typeof process !== 'undefined' && process.versions && process.versions.node) {
  try {
    const fs = process.getBuiltinModule('node:fs');
    catalog = JSON.parse(fs.readFileSync(new URL('../locales/de.json', import.meta.url), 'utf8'));
  } catch { catalog = null; }
  rules = new Intl.PluralRules('de');
  numberFormat = new Intl.NumberFormat('de');
  secondsFormat = new Intl.NumberFormat('de', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  bonusFormat = new Intl.NumberFormat('de', { maximumFractionDigits: 2 });
}

function detect() {
  try {
    const saved = document.cookie.match(/(?:^|;\s*)jr-lang=([\w-]+)/);
    if (saved && SUPPORTED.includes(saved[1])) return saved[1];
  } catch { /* kein DOM */ }
  try {
    const override = new URL(location.href).searchParams.get('lang');
    if (SUPPORTED.includes(override)) return override;
  } catch { /* kein DOM */ }
  try {
    const nav = String(navigator.language || '').toLowerCase();
    if (SUPPORTED.includes(nav)) return nav;
    const base = nav.split('-')[0];
    if (base === 'no' || base === 'nn') return 'nb'; // Norsk-Mapping: navigator 'no' → Bokmål
    if (SUPPORTED.includes(base)) return base;
  } catch { /* kein DOM */ }
  return 'de';
}

export function applyLanguage(code) {
  lang = code;
  rules = new Intl.PluralRules(code);
  numberFormat = new Intl.NumberFormat(code, { useGrouping: 'always' });
  secondsFormat = new Intl.NumberFormat(code, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  bonusFormat = new Intl.NumberFormat(code, { maximumFractionDigits: 2 });
  try {
    document.documentElement.lang = code;
    document.documentElement.dir = RTL_LANGUAGES.has(code) ? 'rtl' : 'ltr';
    document.title = t('app.title');
  } catch { /* kein DOM */ }
}

export async function initI18n() {
  const code = detect();
  applyLanguage(code); // Number-Format + <html lang> sofort gesetzt, auch wenn der Katalog-Fehler schlägt
  try {
    const response = await fetch(`locales/${code}.json`);
    catalog = await response.json();
  } catch { catalog = null; }
  try { document.title = t('app.title'); } catch { /* kein DOM */ }
}

export function currentLang() { return lang; }

export function setLanguage(code) {
  if (!SUPPORTED.includes(code) || code === lang) return false;
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${COOKIE}=${code}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
    location.reload();
    return true;
  } catch { return false; }
}

// t('key', params?, pluralValue?) — Pluralkategorie explizit oder aus params.count.
export function t(key, params, pluralValue) {
  let value = catalog?.[key];
  if (value === undefined) {
    console.warn(`[i18n] Schlüssel fehlt: ${key}`);
    return key;
  }
  if (typeof value === 'object') {
    const count = pluralValue ?? params?.count ?? 0;
    const category = rules ? rules.select(count) : 'other';
    value = value[category] ?? value.other ?? Object.values(value)[0];
  }
  if (params) {
    value = value.replace(/\{(\w+)\}/g, (match, name) => (params[name] !== undefined ? String(params[name]) : match));
  }
  return value;
}

export const formatNumber = value => numberFormat.format(value);
export const formatSeconds = ms => `${secondsFormat.format(ms / 1000)} s`;
export const formatBonus = ms => `+${bonusFormat.format(ms / 1000)} s`;