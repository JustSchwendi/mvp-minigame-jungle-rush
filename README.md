# Jungle Rush

[▶ Deutsche Version](#deutsche-version)

**The multiplication adventure** is a browser minigame for grades 2 to 4 of the Austrian primary school. Children discover the multiplication table with Professor Badger, practise individual number rows and collect points, combos and gems. The game is optimised for touch and can also be played with a mouse.

Jungle Rush is a pre-released minigame from a larger open-source project for maths exercises. The release of the full project follows.

![Jungle Rush start screen with Professor Badger and the four game modes](docs/jungle-rush-home.webp)

## Quick start

You need [Node.js](https://nodejs.org/) version 22.5 or later. The game does not require any npm packages at runtime.

```sh
git clone https://github.com/JustSchwendi/mvp-minigame-jungle-rush.git
cd mvp-minigame-jungle-rush
npm start
```

Then open [http://127.0.0.1:4177](http://127.0.0.1:4177/).

### Playing on iPad or iPhone

Connect the PC and the mobile device to the same local network. Start the server with the PC's private IP address as `JUNGLE_HOST`. In PowerShell this works, for example, like this.

```powershell
$env:JUNGLE_HOST = '<LAN IP of the PC>'
npm start
```

On the mobile device, open `http://<LAN IP of the PC>:4177/`. The port can be changed with `JUNGLE_PORT`.

## School grades

In the round settings you choose the school grade. Grade 2 practises the multiplication table up to 10×10; in grade 3 you can choose tens problems up to 1,000, and in grade 4 additionally hundreds problems up to 10,000. The chosen task type applies from the very first task; the basic multiplication table remains selectable as well. The tens and hundreds problems vary the order of the factors and include tens times tens. The optional expert mode adds tasks like 20 × 35. The rows refer to the underlying multiplication facts. Discover mode shows the basics with flower groups for all school grades. The treasure map still shows the 100 basic facts; transfer tasks are stored separately.

## Game modes

| Mode | Content |
| --- | --- |
| **Jungle Rush** | Calculate against the clock or solve twelve tasks at your own pace. Correct answers in a row form combos. |
| **Discover** | Understand multiplication facts with flower groups and repeated addition. Professor Badger gives step-by-step hints. |
| **Training** | Practise number rows selectively. Uncertain tasks appear more often. Depending on the setting, you choose answers or use the number keypad. |
| **Master Challenge** | Commutative tasks, missing factors, division and calculation chains. You can play with or without the time challenge. |

The **time challenge** starts at 30 seconds. Correct answers add progressively less bonus time. A round lasts at most 60 seconds of active play. After 60 solutions, **MEGA MASTER** appears.

The **treasure map** shows the progress for all 100 tasks of the multiplication table. **Best scores** record points, correctly solved tasks and the fastest correct first solution. Progress is stored locally in the respective browser profile.

## Player name and teacher view

On the first visit, a player name is requested and stored in a cookie for one year together with a random device identifier. The name is entered into the shared name list as soon as a connection is available; the same name can occur more than once. For later embedding, the host can set `window.jungleIdentity = { enabled: false }` before `src/app.js` loads and provide its own `window.jungleLeaderboard` adapter.

On first start, a short notice appears at the bottom of the screen explaining what is stored in the browser. The details are on the [legal page](rechtliches.html) (test operation, open source, privacy), which can also be opened from Settings.

Under **Best scores → For parents & teachers → Open teacher view**, children can also be searched and selected even without any previous results. The teacher chooses the same round settings that the children select on their devices. The leaderboard shows, per child, the highest-scoring completed round with exactly these settings and refreshes every ten seconds. The time of the record is stored internally. With „Only high scores from the last hour”, only records set within this hour appear. A worse or equally good round does not change the record or its timestamp. Tasks, solved tasks, the success rate, the rate of correct first solutions, the fastest answer and points can be sorted by clicking the column header. For older rounds, metrics that were not stored are marked with „–”. Local records continue to be stored in the browser. If the connection is temporarily missing, new results are queued locally and re-sent at the next online event or page view.

The MVP teacher view and the name search itself have no sign-in or access restriction: anyone who knows the address can search names and call the public APIs. That is why fantasy names should be used for public tests. The gear icon opens the management area after the master password has been entered; there you can rename a child and delete a child, as well as download the audit log. Failed attempts are logged with the name entered on the device at the time of the attempt; without a sign-in, this name cannot be verified. Locally, the log is stored under `.data/admin_audit.log`; on Cloudflare it lives in D1 and can be downloaded from the management dialog as `admin_audit.log` (the last 10,000 entries). Passwords are never logged. Deleting a child removes the child's stored rounds. The local learning profile on the device remains. Scores submitted by the browser are only lightly plausibility-checked and not tamper-proof: speed is deliberately not policed strictly (2×1 is a calculation that can legitimately be solved in 200 ms), and cheating is allowed — the leaderboard is meant as playful motivation, not a verified ranking.

### Cloudflare Pages and D1

1. Create a D1 database in the Cloudflare dashboard and run the contents of `backend/schema.sql` in its SQL console.
2. In the Pages project, connect the database as a D1 binding named `DB` under **Settings → Bindings**, then redeploy. For previews, use a separate binding and a separate database if needed.
3. Have the repository built via Git integration: build command `npm run build`, output directory `dist`. Pages detects the function under `functions/api/[[path]].js` in the project directory. The build copies only the public files; in particular, the local database is not published. A pure dashboard direct upload does not support Pages Functions.

For a newly created database, `backend/schema.sql` is sufficient. For an existing database from the first version, run `backend/migrate-002.sql` once first and then `backend/migrate-003.sql`; a database that has already been updated to version 002 only needs migration 003. Create a backup before migration 003: it removes lower rounds and keeps only the highest-scoring entry per child and round type. The local server automatically creates a SQLite backup in `.data/` before the cleanup if needed. New rounds are only stored if they exceed the previous point record.

For moderation on Cloudflare, set a secret `ADMIN_PASSWORD` with at least 12 characters under **Settings → Variables and Secrets** and redeploy. Without this secret, renaming and deleting are disabled. For the local Node server, a random master password is generated in `.data/admin-password.txt` on first start. The file is not part of the build. Alternatively, `JUNGLE_ADMIN_PASSWORD` can be set to at least 12 characters at startup. Do not share the password; anyone who knows it can change or delete all names and results. Over unencrypted HTTP on the local network, the password can be read by others; use HTTPS for public use.

Without a connected D1 database, the game remains usable locally; shared names and high scores are then not reachable. For the local Node server, names and results are stored in `.data/leaderboard.sqlite` on the server computer; a restart of the server is required after backend changes. The local database is not automatically transferred to D1.

## Languages

On startup, the game detects the browser's language setting and shows the interface in that language. The language selection in the header lets you switch between 18 languages — German, English, Spanish, Italian, Polish, Slovak, Czech, Dutch, Danish, Swedish, Norwegian, Portuguese, Turkish, Hungarian, Romanian, Croatian, Serbian and Slovenian. The choice is stored in the `jr-lang` cookie for one year. Switching the language reloads the page; a round that is currently running is lost.

The translations live as JSON files under [`locales/`](locales/) — 288 keys each with an identical structure in all files, `de.json` is the source. Contributor guidelines, format rules and notes on plural forms are in [locales/README.md](locales/README.md).

## Technology

Jungle Rush runs as a standalone MVP with HTML, CSS, JavaScript and a small Node.js server. `src/math.js` generates the tasks, `src/round.js` manages time and scoring, and `src/progress.js` stores the learning progress.

For a later Kopfknacker integration, the game provides an optional adapter via `window.jungleLeaderboard` and the `jungle:leaderboard-result` event. The [leaderboard code](src/leaderboard.js) defines the data formats. Comparing results with other players and the view for parents and teachers receive their data through this adapter.

## Graphics and sound credits

The game graphics and some of the sound files were created with a paid ChatGPT account. Additional sound effects come from the free sound downloads of ElevenLabs. Locally generated music and effects are also included.

The license of the included Fredoka font is in [fonts/Fredoka-OFL.txt](fonts/Fredoka-OFL.txt).

## Tests

The unit tests run with Node.js.

```sh
npm test
```

For browser runs, install Playwright with Chromium and WebKit.

```sh
npm install --no-save playwright
npx playwright install chromium webkit
npm run test:browser
```

The browser suite checks, among other things, touch input, timers and elapsed time, combo effects, audio and local records on desktop and emulated mobile devices.

---

## Deutsche Version

**Das Einmaleins-Abenteuer** ist ein Browser-Minispiel für die 2. bis 4. Schulstufe der österreichischen Volksschule. Kinder entdecken das kleine Einmaleins mit Professor Dachs, üben einzelne Reihen und sammeln Punkte, Combos und Edelsteine. Das Spiel ist für Touch optimiert und lässt sich auch mit der Maus bedienen.

Jungle Rush ist ein vorab veröffentlichtes Minispiel aus einem größeren Open-Source-Projekt für Mathematikübungen. Die Veröffentlichung des Gesamtprojekts folgt.

![Startbildschirm von Jungle Rush mit Professor Dachs und den vier Spielmodi](docs/jungle-rush-home.webp)

### Schnellstart

Du brauchst [Node.js](https://nodejs.org/) ab Version 22.5. Das Spiel benötigt zur Laufzeit keine npm-Pakete.

```sh
git clone https://github.com/JustSchwendi/mvp-minigame-jungle-rush.git
cd mvp-minigame-jungle-rush
npm start
```

Öffne anschließend [http://127.0.0.1:4177](http://127.0.0.1:4177/).

#### Auf dem iPad oder iPhone spielen

Verbinde den PC und das Mobilgerät mit demselben lokalen Netzwerk. Starte den Server mit der privaten IP-Adresse des PCs als `JUNGLE_HOST`. Das geht in PowerShell beispielsweise so.

```powershell
$env:JUNGLE_HOST = '<LAN-IP des PCs>'
npm start
```

Öffne auf dem Mobilgerät `http://<LAN-IP des PCs>:4177/`. Der Port lässt sich mit `JUNGLE_PORT` ändern.

### Schulstufen

In der Rundeneinstellung wählst du die Schulstufe. Klasse 2 übt das kleine Einmaleins; In Klasse 3 kannst du Zehneraufgaben bis 1.000 auswählen, in Klasse 4 zusätzlich Hunderteraufgaben bis 10.000. Die gewählte Aufgabenart gilt ab der ersten Aufgabe; das kleine Einmaleins bleibt ebenfalls auswählbar. Die Zehner- und Hunderteraufgaben variieren die Reihenfolge der Faktoren und enthalten auch Zehner mal Zehner. Der optionale Expertenmodus ergänzt Aufgaben wie 20 × 35. Die Reihen beziehen sich auf die zugrunde liegenden Einmaleinsaufgaben. Entdecken zeigt für alle Schulstufen die Grundlagen mit Blütengruppen. Die Schatzkarte zeigt weiterhin die 100 Grundaufgaben; Transferaufgaben werden gesondert gespeichert.

### Spielmodi

| Modus | Inhalt |
| --- | --- |
| **Jungle Rush** | Gegen die Uhr rechnen oder zwölf Aufgaben im eigenen Tempo lösen. Richtige Antworten in Folge bilden Combos. |
| **Entdecken** | Malaufgaben mit Blütengruppen und wiederholter Addition verstehen. Professor Dachs gibt schrittweise Tipps. |
| **Training** | Reihen gezielt üben. Unsichere Aufgaben tauchen häufiger auf. Je nach Einstellung wählst du Antworten aus oder nutzt das Zahlentastenfeld. |
| **Meister-Challenge** | Tauschaufgaben, fehlende Faktoren, Division und Rechenketten. Du kannst mit oder ohne Zeit-Challenge spielen. |

Die **Zeit-Challenge** startet bei 30 Sekunden. Richtige Antworten bringen schrittweise weniger Bonuszeit. Die Runde dauert höchstens 60 Sekunden aktive Spielzeit. Nach 60 Lösungen erscheint **MEGA MASTER**.

Die **Schatzkarte** zeigt den Fortschritt für alle 100 Aufgaben des kleinen Einmaleins. Die **Bestleistungen** erfassen Punkte, richtig gelöste Aufgaben und die schnellste richtige Erstlösung. Der Fortschritt wird lokal im jeweiligen Browserprofil gespeichert.

### Spielname und Lehreransicht

Beim ersten Besuch wird ein Spielname abgefragt und zusammen mit einer zufälligen Gerätekennung für ein Jahr in einem Cookie gespeichert. Der Name wird in die gemeinsame Namensliste eingetragen, sobald die Verbindung besteht; gleiche Namen können mehrfach vorkommen. Für die spätere Einbettung kann der Host vor dem Laden von `src/app.js` `window.jungleIdentity = { enabled: false }` setzen und seinen eigenen `window.jungleLeaderboard`-Adapter bereitstellen.

Beim ersten Start erscheint unten ein kurzer Hinweis, was im Browser gespeichert wird. Die Details stehen auf der [Rechtliches-Seite](rechtliches.html) (Testbetrieb, Open Source, Datenschutz), die auch über die Einstellungen erreichbar ist.

Unter **Bestleistungen → Für Eltern & Lehrkräfte → Lehreransicht öffnen** lassen sich Kinder auch ohne bisherige Ergebnisse suchen und auswählen. Die Lehrkraft wählt die gleichen Rundeneinstellungen, welche die Kinder auf ihren Geräten selbst wählen. Die Rangliste zeigt pro Kind die punktbeste abgeschlossene Runde mit genau diesen Einstellungen und aktualisiert sich alle zehn Sekunden. Der Zeitpunkt des Rekords wird intern gespeichert. Mit „Nur Highscores der letzten Stunde“ erscheinen nur Rekorde, die in dieser Stunde aufgestellt wurden. Eine schlechtere oder gleich gute Runde verändert den Rekord und seinen Zeitstempel nicht. Aufgaben, gelöste Aufgaben, die Lösungsquote, die Quote der richtigen Erstlösungen, schnellste Antwort und Punkte lassen sich durch Anklicken der Spaltenüberschrift sortieren. Bei alten Runden sind nicht gespeicherte Kennzahlen als „–“ gekennzeichnet. Lokale Rekorde werden weiterhin im Browser gespeichert. Bei vorübergehend fehlender Verbindung werden neue Ergebnisse lokal vorgemerkt und beim nächsten Online-Ereignis oder Seitenaufruf erneut übertragen.

Die MVP-Lehreransicht und Namenssuche selbst haben keine Anmeldung oder Zugriffsbeschränkung: Wer die Adresse kennt, kann Namen suchen und die öffentlichen APIs aufrufen. Deshalb für öffentliche Tests Fantasienamen verwenden. Das Zahnrad öffnet nach Eingabe des Masterkennworts die Verwaltung; dort lassen sich Name ändern und Kind löschen sowie das Audit-Protokoll herunterladen. Fehlversuche werden mit dem zum Zeitpunkt des Versuchs am Gerät eingetragenen Namen protokolliert; dieser Name ist mangels Anmeldung nicht überprüft. Lokal liegt das Protokoll unter `.data/admin_audit.log`; auf Cloudflare liegt es in D1 und kann aus dem Verwaltungsdialog als `admin_audit.log` heruntergeladen werden (die letzten 10.000 Einträge). Kennwörter werden nicht protokolliert. Beim Löschen werden die gespeicherten Runden des Kindes entfernt. Das lokale Lernprofil auf dem Gerät bleibt bestehen. Die vom Browser übermittelten Punkte sind nur begrenzt plausibel geprüft und nicht manipulationssicher: Schnelligkeit wird bewusst nicht strenge begrenzt (2×1 ist eine Rechnung, die man in 200 ms legitim lösen kann), Cheaten wird zugelassen — die Bestenliste ist spielerischer Ansporn und keine verifizierte Wertung.

#### Cloudflare Pages und D1

1. Im Cloudflare-Dashboard eine D1-Datenbank erstellen und den Inhalt von `backend/schema.sql` in deren SQL-Konsole ausführen.
2. Im Pages-Projekt unter **Settings → Bindings** die Datenbank als D1-Binding mit dem Namen `DB` verbinden und anschließend neu deployen. Für Preview bei Bedarf ein eigenes Binding und eine eigene Datenbank verwenden.
3. Das Repository per Git-Integration bauen lassen: Build-Befehl `npm run build`, Ausgabeordner `dist`. Pages erkennt die Function unter `functions/api/[[path]].js` im Projektverzeichnis. Der Build kopiert nur die öffentlichen Dateien; insbesondere wird die lokale Datenbank nicht veröffentlicht. Ein reiner Dashboard-Direct-Upload unterstützt keine Pages Functions.

Für eine neu angelegte Datenbank reicht `backend/schema.sql`. Für eine vorhandene Datenbank aus der ersten Version zuerst einmalig `backend/migrate-002.sql` und anschließend `backend/migrate-003.sql` ausführen; eine bereits auf Version 002 aktualisierte Datenbank benötigt nur Migration 003. Vor Migration 003 ein Backup anlegen: Sie entfernt niedrigere Runden und behält nur den punktbesten Eintrag je Kind und Rundenart. Der lokale Server legt bei Bedarf automatisch eine SQLite-Sicherung vor der Bereinigung in `.data/` an. Neue Runden werden nur gespeichert, wenn sie den bisherigen Punktrekord übertreffen.

Für die Moderation auf Cloudflare unter **Settings → Variables and Secrets** ein Secret `ADMIN_PASSWORD` mit mindestens 12 Zeichen setzen und neu deployen. Ohne dieses Secret sind Umbenennen und Löschen deaktiviert. Für den lokalen Node-Server wird beim ersten Start ein zufälliges Masterkennwort in `.data/admin-password.txt` erzeugt. Die Datei ist nicht Teil des Builds. Alternativ kann beim Start `JUNGLE_ADMIN_PASSWORD` mit mindestens 12 Zeichen gesetzt werden. Das Kennwort nicht weitergeben; wer es kennt, kann alle Namen und Ergebnisse ändern oder löschen. Über unverschlüsseltes HTTP im lokalen Netzwerk kann das Kennwort mitgelesen werden; für öffentliche Nutzung HTTPS verwenden.

Ohne angeschlossene D1-Datenbank bleibt das Spiel lokal nutzbar, gemeinsame Namen und Highscores sind dann nicht erreichbar. Für den lokalen Node-Server werden Namen und Ergebnisse in `.data/leaderboard.sqlite` auf dem Servercomputer gespeichert; ein Neustart des Servers ist nach Backend-Änderungen nötig. Die lokale Datenbank wird nicht automatisch nach D1 übertragen.

### Sprachen

Beim Start erkennt das Spiel die Spracheinstellung des Browsers und zeigt die Oberfläche in dieser Sprache. Über die Sprachauswahl in der Kopfzeile lassen sich 18 Sprachen umstellen — Deutsch, Englisch, Spanisch, Italienisch, Polnisch, Slowakisch, Tschechisch, Niederländisch, Dänisch, Schwedisch, Norwegisch, Portugiesisch, Türkisch, Ungarisch, Rumänisch, Kroatisch, Serbisch und Slowenisch. Die Wahl wird ein Jahr lang im Cookie `jr-lang` gespeichert. Der Sprachwechsel lädt die Seite neu; eine gerade laufende Runde geht dabei verloren.

Die Übersetzungen liegen als JSON-Dateien unter [`locales/`](locales/) — je 288 Keys mit identischer Struktur in allen Dateien, `de.json` ist die Quelle. Contributor-Anleitung, Formatregeln und Hinweise zu Pluralformen stehen in [locales/README.md](locales/README.md).

### Technik

Jungle Rush läuft als eigenständiges MVP mit HTML, CSS, JavaScript und einem kleinen Node.js-Server. `src/math.js` generiert die Aufgaben, `src/round.js` verwaltet Zeit und Wertung und `src/progress.js` speichert den Lernfortschritt.

Für eine spätere Kopfknacker-Integration stellt das Spiel einen optionalen Adapter über `window.jungleLeaderboard` und das Ereignis `jungle:leaderboard-result` bereit. Der [Leaderboard-Code](src/leaderboard.js) definiert die Datenformate. Der Vergleich mit anderen Spielenden und die Ansicht für Eltern und Lehrkräfte erhalten ihre Daten über diesen Adapter.

### Herkunft der Grafiken und Sounds

Die Spielgrafiken und ein Teil der Sounddateien wurden mit einem kostenpflichtigen ChatGPT-Account erstellt. Weitere Soundeffekte stammen aus den kostenlosen Sound-Downloads von ElevenLabs. Dazu kommen lokal erzeugte Musik und Effekte.

Die Lizenz der mitgelieferten Schrift Fredoka liegt in [fonts/Fredoka-OFL.txt](fonts/Fredoka-OFL.txt).

### Tests

Die Fachtests laufen mit Node.js.

```sh
npm test
```

Für Browserläufe installiere Playwright mit Chromium und WebKit.

```sh
npm install --no-save playwright
npx playwright install chromium webkit
npm run test:browser
```

Die Browser-Suite prüft unter anderem Touch-Eingaben, Timer und Zeitablauf, Combo-Effekte, Audio und lokale Rekorde auf Desktop und emulierten Mobilgeräten.