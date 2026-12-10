# Jungle Rush — Übersetzungsdateien

Jede Sprache liegt als eigene JSON-Datei vor: `de.json` (Quelltext/Wahrheitsquelle),
`en.json`, `es.json`, `it.json`, `pl.json`, `sk.json`, `cs.json`, `nl.json`, `da.json`,
`sv.json`, `nb.json`, `pt.json`, `tr.json`, `hu.json`, `ro.json`, `hr.json`, `sr.json`,
`sl.json` — insgesamt 18 Dateien, alle mit identischer Key-Struktur (285 Keys).

> **Englisch:** Every language lives in its own JSON file. `de.json` is the source of
> truth. See below for the format rules — contributions of new languages and fixes are
> very welcome.

## Format

- **Flache Keys mit Punkt-Schreibweise** (`setup.gradeOption`, `feedback.good1`),
  geordnet nach Namespace. **Keys und Reihenfolge niemals ändern** — der Code und
  andere Übersetzer orientieren sich an `de.json`.
- **Platzhalter** in geschweiften Klammern: `{name}`, `{count}`, `{rows}`.
  Platzhalter nie löschen, umbenennen oder um den Platzhalter-Text herum die
  Grammatik brechen — nur die Wortstellung darf sich pro Sprache anpassen.
- **Plurale** sind Objekte mit CLDR-Kategorien. Fehlt eine Kategorie, fällt der
  Code auf `other` zurück:

  | Sprache | Kategorien |
  |---|---|
  | de, en, es, it, nl, da, sv, nb, pt, tr, hu | `one`, `other` |
  | pl | `one`, `few`, `many`, `other` |
  | sk, cs, ro, hr, sr | `one`, `few`, `other` |
  | sl | `one`, `two`, `few`, `other` (Dual!) |

  Die Kategorien wurden empirisch mit `Intl.PluralRules` verifiziert (nicht aus der
  CLDR-Doku abgeschrieben) — hr und sr haben z. B. **kein** `many`, sl hat einen
  Dual (`two`). Beim Hinzufügen einer Sprache die Kategorien immer erst mit
  `node -e "console.log(new Intl.PluralRules('<lang>').resolvedOptions())"` prüfen.

  Beispiel (`de.json`):
  ```json
  "feedback.gemsGained": {
    "one": "+{gems} Edelstein",
    "other": "+{gems} Edelsteine"
  }
  ```

- **Markennamen bleiben unverändert:** Jungle Rush, MEGA MASTER, Kopfknacker,
  Professor Dachs.
- `judge.yes` / `judge.no` sind nur **Anzeigetexte**. Die kanonischen Antwortwerte
  (`Ja`/`Nein`) werden von der Spiellogik intern verglichen und nie übersetzt.
  `match.pairJoin` (Pair-Separator in Zahlen-Paaren) ist ebenfalls Anzeigetext
  und wird pro Sprache übersetzt — eingegebene Pair-Strings wandern höchstens
  in die Statistik, werden aber nie numerisch gedeutet.
- Zahlen und Datumsangaben werden im Code mit `Intl.NumberFormat` /
  `Intl.DateTimeFormat` und der aktiven Locale formatiert — in den Dateien nur
  Textbausteine pflegen, keine formatierten Zahlen einbetten.
- Satzzeichen/Sprachraum beachten: `…` (Auslassung), `·` (Trennpunkt in
  Katalog-Labels), `★` (Rekord-Stern), `×` (Mal-Zeichen) bleiben wie in `de.json`.

## Neue Sprache hinzufügen

1. `de.json` als `<lang>.json` kopieren.
2. Alle Werte übersetzen — Keys, Reihenfolge und Platzhalter unverändert lassen.
3. JSON validieren, z. B.: `node -e "JSON.parse(require('fs').readFileSync('locales/<lang>.json','utf8'))"`
4. Pluralkategorien der Zielsprache ergänzen (Tabelle oben).
5. Pull Request mit kurzem Hinweis, ob die Übersetzung muttersprachlich geprüft
  wurde — Review durch Native Speaker ist ausdrücklich erwünscht.

## Hinweis Schriftart (implementiert)

Die gebündelte Schrift `fonts/fredoka-latin.woff2` ist ein **Latin-Subset**.
**Latin-ext** wird benötigt von **pl, sk, cs, tr, hu, ro, hr, sr, sl** (Zeichen wie
`ł ą ę ě ř š ž đ ć ğ İ ı ş ő ű ă â î ș ț`). Dafür liegt zusätzlich
`fonts/fredoka-latin-ext.woff2` (~4,5 KB) bei: `style.css` bindet beide Dateien per
`@font-face` mit passender `unicode-range` ein, `index.html` preloadet die
latin-ext-Variante — der Browser wählt die Subset-Datei automatisch pro Zeichen.

Für Kyrillisch (ru, uk, **bg**) und CJK (zh, ja, ko) gilt: zuerst
Zeichenabdeckung/Font-Entscheidung klären, bevor die Datei angelegt wird.
CJK niemals einbinden (megabyte-schwer), sondern auf System-Fonts setzen.

## Hinweis Layout-Länge

**tr** und **hu** sind im Vergleich zum Deutschen deutlich länger
(agglutinierende Sprachen). Bei Layout-Tests (Buttons, Tabellen, Highscore-Zeilen)
sollten diese Locale zuerst geprüft werden — sie sind der Worst Case für
Text-Überlauf.