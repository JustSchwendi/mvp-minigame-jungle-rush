# Jungle Rush — Übersetzungsdateien

Jede Sprache liegt als eigene JSON-Datei vor: `de.json` (Quelltext/Wahrheitsquelle),
`en.json`, `es.json`, `it.json`, `pl.json`, `sk.json`, `cs.json`, `nl.json`, `da.json`,
`sv.json`, `nb.json`, `pt.json`, `tr.json`, `hu.json`, `ro.json`, `hr.json`, `sr.json`,
`sl.json`, `ar.json`, `uk.json`, `ru.json` — insgesamt 21 Dateien, alle mit identischer Key-Struktur (288 Keys).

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
  | ar | `zero`, `one`, `two`, `few`, `many`, `other` |
  | uk | `one`, `few`, `many`, `other` |
  | ru | `one`, `few`, `many`, `other` |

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

**Arabisch (ar)** nutzt vorerst denselben Fallback-Weg: Fredoka ist Latin-only,
arabische Zeichen fallen über das `unicode-range`-Fallback des Browsers
automatisch auf System-Fonts zurück. Eine gebündelte arabische Subset-Schrift
(z. B. Noto Sans Arabic / Cairo) ist ein offener Folgeschritt — Entscheidung
zusammen mit der RTL-Layout-QA. Zahlen: `Intl.NumberFormat('ar')` rendert im
geprüften ICU mit westlichen Ziffern (latn) — Math-Aufgaben bleiben daher
im 1er/2er/…-Format. Ein `numberingSystem`-Override ist aktuell nicht nötig.

**Ukrainisch (uk) und Russisch (ru, beide angelegt 2026-12-16)** nutzen vorerst
denselben Fallback-Weg: kyrillische Zeichen fallen automatisch auf System-Fonts
zurück. Eine gebündelte kyrillische Subset-Schrift (gemeinsam für uk, ru, bg)
ist ein offener Folgeschritt. Zahlen: `Intl.NumberFormat` für uk/ru gruppiert
mit Leerzeichen (`1 234 567`) — korrekte Konvention, keine Override nötig.

## Hinweis Layout-Länge

**tr** und **hu** sind im Vergleich zum Deutschen deutlich länger
(agglutinierende Sprachen). Bei Layout-Tests (Buttons, Tabellen, Highscore-Zeilen)
sollten diese Locale zuerst geprüft werden — sie sind der Worst Case für
Text-Überlauf.

## Hinweis RTL (ar)

**ar** ist die erste RTL-Sprache: `applyLanguage` (src/i18n.js) setzt
`dir="rtl"` auf `<html>`, damit Text, Flex- und Grid-Layout sich spiegeln.
Offen vor produktivem Einsatz von ar:

- Layout-QA der absolut positionierten Elemente (`left:`/`right:`-Deklarationen
  in `style.css` spiegeln nicht automatisch)
- Entscheidung, welche Icons/Glyphen gespiegelt werden (Pfeile, Bewegung)
- muttersprachliche Prüfung der Übersetzung (siehe Schritt 5 oben) — ar war
  beim Anlegen (2026-12-16) **nicht** muttersprachlich geprüft