# Jungle Rush

**Das Einmaleins-Abenteuer** ist ein Browser-Minispiel für die 2. bis 4. Schulstufe der österreichischen Volksschule. Kinder entdecken das kleine Einmaleins mit Professor Dachs, üben einzelne Reihen und sammeln Punkte, Combos und Edelsteine. Das Spiel ist für Touch optimiert und lässt sich auch mit der Maus bedienen.

Jungle Rush ist ein vorab veröffentlichtes Minispiel aus einem größeren Open-Source-Projekt für Mathematikübungen. Die Veröffentlichung des Gesamtprojekts folgt.

![Startbildschirm von Jungle Rush mit Professor Dachs und den vier Spielmodi](docs/jungle-rush-home.webp)

## Schnellstart

Du brauchst [Node.js](https://nodejs.org/) ab Version 22. Das Spiel benötigt zur Laufzeit keine npm-Pakete.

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

## Spielmodi

| Modus | Inhalt |
| --- | --- |
| **Jungle Rush** | Gegen die Uhr rechnen oder zwölf Aufgaben im eigenen Tempo lösen. Richtige Antworten in Folge bilden Combos. |
| **Entdecken** | Malaufgaben mit Blütengruppen und wiederholter Addition verstehen. Professor Dachs gibt schrittweise Tipps. |
| **Training** | Reihen gezielt üben. Unsichere Aufgaben tauchen häufiger auf. Je nach Einstellung wählst du Antworten aus oder nutzt das Zahlentastenfeld. |
| **Meister-Challenge** | Tauschaufgaben, fehlende Faktoren, Division und Rechenketten. Du kannst mit oder ohne Zeit-Challenge spielen. |

Die **Zeit-Challenge** startet bei 30 Sekunden. Richtige Antworten bringen schrittweise weniger Bonuszeit. Die Runde dauert höchstens 60 Sekunden aktive Spielzeit. Nach 60 Lösungen erscheint **MEGA MASTER**.

Die **Schatzkarte** zeigt den Fortschritt für alle 100 Aufgaben des kleinen Einmaleins. Die **Bestleistungen** erfassen Punkte, richtig gelöste Aufgaben und die schnellste richtige Erstlösung. Der Fortschritt wird lokal im jeweiligen Browserprofil gespeichert.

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
