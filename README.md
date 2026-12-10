# Jungle Rush

**Das Einmaleins-Abenteuer** ist ein Browser-Minispiel für die 2. bis 4. Schulstufe der österreichischen Volksschule. Kinder entdecken das kleine Einmaleins mit Professor Dachs, üben einzelne Reihen und sammeln Punkte, Combos und Edelsteine. Das Spiel ist für Touch optimiert und lässt sich auch mit der Maus bedienen.

Jungle Rush ist ein vorab veröffentlichtes Minispiel aus einem größeren Open-Source-Projekt für Mathematikübungen. Die Veröffentlichung des Gesamtprojekts folgt.

![Startbildschirm von Jungle Rush mit Professor Dachs und den vier Spielmodi](docs/jungle-rush-home.webp)

## Schnellstart

Du brauchst [Node.js](https://nodejs.org/) ab Version 22.5. Das Spiel benötigt zur Laufzeit keine npm-Pakete.

```sh
git clone https://github.com/JustSchwendi/mvp-minigame-jungle-rush.git
cd mvp-minigame-jungle-rush
npm start
```

Öffne anschließend [http://127.0.0.1:4177](http://127.0.0.1:4177/).

### Auf dem iPad oder iPhone spielen

Verbinde den PC und das Mobilgerät mit demselben lokalen Netzwerk. Starte den Server mit der privaten IP-Adresse des PCs als `JUNGLE_HOST`. Das geht in PowerShell beispielsweise so.

```powershell
$env:JUNGLE_HOST = '<LAN-IP des PCs>'
npm start
```

Öffne auf dem Mobilgerät `http://<LAN-IP des PCs>:4177/`. Der Port lässt sich mit `JUNGLE_PORT` ändern.

## Schulstufen

In der Rundeneinstellung wählst du die Schulstufe. Klasse 2 übt das kleine Einmaleins; In Klasse 3 kannst du Zehneraufgaben bis 1.000 auswählen, in Klasse 4 zusätzlich Hunderteraufgaben bis 10.000. Die gewählte Aufgabenart gilt ab der ersten Aufgabe; das kleine Einmaleins bleibt ebenfalls auswählbar. Die Zehner- und Hunderteraufgaben variieren die Reihenfolge der Faktoren und enthalten auch Zehner mal Zehner. Der optionale Expertenmodus ergänzt Aufgaben wie 20 × 35. Die Reihen beziehen sich auf die zugrunde liegenden Einmaleinsaufgaben. Entdecken zeigt für alle Schulstufen die Grundlagen mit Blütengruppen. Die Schatzkarte zeigt weiterhin die 100 Grundaufgaben; Transferaufgaben werden gesondert gespeichert.

## Spielmodi

| Modus | Inhalt |
| --- | --- |
| **Jungle Rush** | Gegen die Uhr rechnen oder zwölf Aufgaben im eigenen Tempo lösen. Richtige Antworten in Folge bilden Combos. |
| **Entdecken** | Malaufgaben mit Blütengruppen und wiederholter Addition verstehen. Professor Dachs gibt schrittweise Tipps. |
| **Training** | Reihen gezielt üben. Unsichere Aufgaben tauchen häufiger auf. Je nach Einstellung wählst du Antworten aus oder nutzt das Zahlentastenfeld. |
| **Meister-Challenge** | Tauschaufgaben, fehlende Faktoren, Division und Rechenketten. Du kannst mit oder ohne Zeit-Challenge spielen. |

Die **Zeit-Challenge** startet bei 30 Sekunden. Richtige Antworten bringen schrittweise weniger Bonuszeit. Die Runde dauert höchstens 60 Sekunden aktive Spielzeit. Nach 60 Lösungen erscheint **MEGA MASTER**.

Die **Schatzkarte** zeigt den Fortschritt für alle 100 Aufgaben des kleinen Einmaleins. Die **Bestleistungen** erfassen Punkte, richtig gelöste Aufgaben und die schnellste richtige Erstlösung. Der Fortschritt wird lokal im jeweiligen Browserprofil gespeichert.

## Spielname und Lehreransicht

Beim ersten Besuch wird ein Spielname abgefragt und zusammen mit einer zufälligen Gerätekennung für ein Jahr in einem Cookie gespeichert. Der Name wird in die gemeinsame Namensliste eingetragen, sobald die Verbindung besteht; gleiche Namen können mehrfach vorkommen. Für die spätere Einbettung kann der Host vor dem Laden von `src/app.js` `window.jungleIdentity = { enabled: false }` setzen und seinen eigenen `window.jungleLeaderboard`-Adapter bereitstellen.

Unter **Bestleistungen → Für Eltern & Lehrkräfte → Lehreransicht öffnen** lassen sich Kinder auch ohne bisherige Ergebnisse suchen und auswählen. Die Lehrkraft wählt die gleichen Rundeneinstellungen, welche die Kinder auf ihren Geräten selbst wählen. Die Rangliste zeigt pro Kind die punktbeste abgeschlossene Runde mit genau diesen Einstellungen und aktualisiert sich alle zehn Sekunden. Der Zeitpunkt des Rekords wird intern gespeichert. Mit „Nur Highscores der letzten Stunde“ erscheinen nur Rekorde, die in dieser Stunde aufgestellt wurden. Eine schlechtere oder gleich gute Runde verändert den Rekord und seinen Zeitstempel nicht. Aufgaben, gelöste Aufgaben, die Lösungsquote, die Quote der richtigen Erstlösungen, schnellste Antwort und Punkte lassen sich durch Anklicken der Spaltenüberschrift sortieren. Bei alten Runden sind nicht gespeicherte Kennzahlen als „–“ gekennzeichnet. Lokale Rekorde werden weiterhin im Browser gespeichert. Bei vorübergehend fehlender Verbindung werden neue Ergebnisse lokal vorgemerkt und beim nächsten Online-Ereignis oder Seitenaufruf erneut übertragen.

Die MVP-Lehreransicht und Namenssuche selbst haben keine Anmeldung oder Zugriffsbeschränkung: Wer die Adresse kennt, kann Namen suchen und die öffentlichen APIs aufrufen. Deshalb für öffentliche Tests Fantasienamen verwenden. Das Zahnrad öffnet nach Eingabe des Masterkennworts die Verwaltung; dort lassen sich Name ändern und Kind löschen sowie das Audit-Protokoll herunterladen. Fehlversuche werden mit dem zum Zeitpunkt des Versuchs am Gerät eingetragenen Namen protokolliert; dieser Name ist mangels Anmeldung nicht überprüft. Lokal liegt das Protokoll unter `.data/admin_audit.log`; auf Cloudflare liegt es in D1 und kann aus dem Verwaltungsdialog als `admin_audit.log` heruntergeladen werden (die letzten 10.000 Einträge). Kennwörter werden nicht protokolliert. Beim Löschen werden die gespeicherten Runden des Kindes entfernt. Das lokale Lernprofil auf dem Gerät bleibt bestehen. Die vom Browser übermittelten Punkte sind nur auf Plausibilität geprüft und nicht manipulationssicher.

### Cloudflare Pages und D1

1. Im Cloudflare-Dashboard eine D1-Datenbank erstellen und den Inhalt von `backend/schema.sql` in deren SQL-Konsole ausführen.
2. Im Pages-Projekt unter **Settings → Bindings** die Datenbank als D1-Binding mit dem Namen `DB` verbinden und anschließend neu deployen. Für Preview bei Bedarf ein eigenes Binding und eine eigene Datenbank verwenden.
3. Das Repository per Git-Integration bauen lassen: Build-Befehl `npm run build`, Ausgabeordner `dist`. Pages erkennt die Function unter `functions/api/[[path]].js` im Projektverzeichnis. Der Build kopiert nur die öffentlichen Dateien; insbesondere wird die lokale Datenbank nicht veröffentlicht. Ein reiner Dashboard-Direct-Upload unterstützt keine Pages Functions.

Für eine neu angelegte Datenbank reicht `backend/schema.sql`. Für eine vorhandene Datenbank aus der ersten Version zuerst einmalig `backend/migrate-002.sql` und anschließend `backend/migrate-003.sql` ausführen; eine bereits auf Version 002 aktualisierte Datenbank benötigt nur Migration 003. Vor Migration 003 ein Backup anlegen: Sie entfernt niedrigere Runden und behält nur den punktbesten Eintrag je Kind und Rundenart. Der lokale Server legt bei Bedarf automatisch eine SQLite-Sicherung vor der Bereinigung in `.data/` an. Neue Runden werden nur gespeichert, wenn sie den bisherigen Punktrekord übertreffen.

Für die Moderation auf Cloudflare unter **Settings → Variables and Secrets** ein Secret `ADMIN_PASSWORD` mit mindestens 12 Zeichen setzen und neu deployen. Ohne dieses Secret sind Umbenennen und Löschen deaktiviert. Für den lokalen Node-Server wird beim ersten Start ein zufälliges Masterkennwort in `.data/admin-password.txt` erzeugt. Die Datei ist nicht Teil des Builds. Alternativ kann beim Start `JUNGLE_ADMIN_PASSWORD` mit mindestens 12 Zeichen gesetzt werden. Das Kennwort nicht weitergeben; wer es kennt, kann alle Namen und Ergebnisse ändern oder löschen. Über unverschlüsseltes HTTP im lokalen Netzwerk kann das Kennwort mitgelesen werden; für öffentliche Nutzung HTTPS verwenden.

Ohne angeschlossene D1-Datenbank bleibt das Spiel lokal nutzbar, gemeinsame Namen und Highscores sind dann nicht erreichbar. Für den lokalen Node-Server werden Namen und Ergebnisse in `.data/leaderboard.sqlite` auf dem Servercomputer gespeichert; ein Neustart des Servers ist nach Backend-Änderungen nötig. Die lokale Datenbank wird nicht automatisch nach D1 übertragen.

## Sprachen

Beim Start erkennt das Spiel die Spracheinstellung des Browsers und zeigt die Oberfläche in dieser Sprache. Über die Sprachauswahl in der Kopfzeile lassen sich 18 Sprachen umstellen — Deutsch, Englisch, Spanisch, Italienisch, Polnisch, Slowakisch, Tschechisch, Niederländisch, Dänisch, Schwedisch, Norwegisch, Portugiesisch, Türkisch, Ungarisch, Rumänisch, Kroatisch, Serbisch und Slowenisch. Die Wahl wird ein Jahr lang im Cookie `jr-lang` gespeichert. Der Sprachwechsel lädt die Seite neu; eine gerade laufende Runde geht dabei verloren.

Die Übersetzungen liegen als JSON-Dateien unter [`locales/`](locales/) — je 285 Keys mit identischer Struktur in allen Dateien, `de.json` ist die Quelle. Contributor-Anleitung, Formatregeln und Hinweise zu Pluralformen stehen in [locales/README.md](locales/README.md).

## Technik

Jungle Rush läuft als eigenständiges MVP mit HTML, CSS, JavaScript und einem kleinen Node.js-Server. `src/math.js` generiert die Aufgaben, `src/round.js` verwaltet Zeit und Wertung und `src/progress.js` speichert den Lernfortschritt.

Für eine spätere Kopfknacker-Integration stellt das Spiel einen optionalen Adapter über `window.jungleLeaderboard` und das Ereignis `jungle:leaderboard-result` bereit. Der [Leaderboard-Code](src/leaderboard.js) definiert die Datenformate. Der Vergleich mit anderen Spielenden und die Ansicht für Eltern und Lehrkräfte erhalten ihre Daten über diesen Adapter.

## Herkunft der Grafiken und Sounds

Die Spielgrafiken und ein Teil der Sounddateien wurden mit einem kostenpflichtigen ChatGPT-Account erstellt. Weitere Soundeffekte stammen aus den kostenlosen Sound-Downloads von ElevenLabs. Dazu kommen lokal erzeugte Musik und Effekte.

Die Lizenz der mitgelieferten Schrift Fredoka liegt in [fonts/Fredoka-OFL.txt](fonts/Fredoka-OFL.txt).

## Tests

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
