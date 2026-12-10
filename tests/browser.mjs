import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const paths = process.env.JUNGLE_PLAYWRIGHT_ROOT ? [resolve(process.env.JUNGLE_PLAYWRIGHT_ROOT)] : undefined;
let browserPackage;
for (const name of ['playwright', '@playwright/test']) {
  try { browserPackage = require(require.resolve(name, { paths })); break; } catch { /* Optional dependency for browser QA. */ }
}
if (!browserPackage) throw new Error('Playwright installieren oder JUNGLE_PLAYWRIGHT_ROOT auf einen bestehenden Playwright-Workspace setzen.');
const { chromium, webkit } = browserPackage;
const shots = process.env.JUNGLE_SHOTS;
if (shots) await mkdir(shots, { recursive: true });

const server = spawn(process.execPath, ['serve.mjs'], { env: { ...process.env, JUNGLE_HOST: '127.0.0.1', JUNGLE_PORT: '0' } });
const url = await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.once('exit', code => reject(new Error(`Development server exited with code ${code}`)));
  server.stdout.once('data', data => resolve(data.toString().match(/http:\/\/\S+/)[0]));
});

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });

function choose(page, control) {
  return page.evaluate(() => navigator.maxTouchPoints > 0).then(touch => touch ? control.tap() : control.click());
}

async function openMode(page, pattern, configure = async () => {}) {
  await choose(page, button(page, pattern));
  await configure();
  await choose(page, button(page, 'Los geht’s!'));
  await page.locator('#question').waitFor();
}

async function screenshot(page, name) {
  if (!shots) return;
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.allSettled(document.getAnimations()
    .filter(animation => animation.effect.getTiming().iterations !== Infinity).map(animation => animation.finished)));
  await page.screenshot({ path: join(shots, name + '.png') });
}

async function assertFits(page, screen) {
  const { outside, viewport, documentWidth, documentHeight, scrolling } = await page.evaluate(() => {
    const visible = [...document.querySelectorAll('button:not(:disabled)')].filter(el => el.getClientRects().length);
    const viewport = { width: innerWidth, height: innerHeight };
    const outside = visible.map(el => ({ rect: el.getBoundingClientRect(), name: el.textContent.trim() }))
      .filter(({ rect }) => rect.left < -1 || rect.right > innerWidth + 1 || rect.top < -1 || rect.bottom > innerHeight + 1)
      .map(({ name }) => name);
    return { outside, viewport, documentWidth: document.documentElement.scrollWidth, documentHeight: document.documentElement.scrollHeight, scrolling: scrollY };
  });
  assert.ok(documentWidth <= viewport.width + 1, `horizontal overflow in ${screen}`);
  assert.deepEqual(outside, [], `controls outside viewport in ${screen}`);
  if (screen.includes('game')) {
    assert.ok(documentHeight <= viewport.height + 1, `vertical overflow in ${screen} (${documentHeight} / ${viewport.height})`);
    assert.equal(scrolling, 0);
  }
}

function solve(expression) {
  const nums = expression.match(/\d+/g).map(Number);
  if (expression.includes(':')) return nums[0] / nums[1];
  if (expression.includes('× ?')) return nums[1] / nums[0];
  if (expression.includes('−')) return nums[0] * nums[1] - nums[2];
  if (expression.includes('+')) return nums[0] * nums[1] + nums[2];
  return nums[0] * nums[1];
}

async function answerCurrent(page) {
  const question = await page.locator('#question').textContent();
  let answer = solve(question);
  const position = await page.locator('.game-board').getAttribute('data-task');
  if (await page.locator('.keypad').count()) {
    for (const digit of String(answer)) await choose(page, page.locator(`[data-action="key:${position}:${digit}"]`));
    await choose(page, button(page, 'Antwort bestätigen'));
    return;
  }
  if (await button(page, 'Ja').count()) answer = answer === Number(question.split(' = ').at(-1)) ? 'Ja' : 'Nein';
  else if (question.startsWith('Ergebnis')) {
    const target = Number(question.split(' ').at(-1));
    answer = (await page.locator('.answer').allTextContents()).find(pair => pair.trim().split(' und ').every(expression => solve(expression) === target)).trim();
  } else if (!question.includes('=')) answer = question.split(' × ').reverse().join(' × ');
  await choose(page, button(page, String(answer)));
}

async function nextTask(page, index) {
  await page.locator(`[data-task="${index + 1}"]`).waitFor();
  // The round starts its input guard on the painted frame, after the DOM update.
  await wait(190);
}

async function options(page) {
  await choose(page, button(page, 'Einstellungen'));
  assert.equal(await page.getByRole('dialog').count(), 1);
}

const MENU_THEME = 'JUNGLE_RUSH_start_screen_theme.mp3';
const HIT_SOUND = 'ElevenLabs_button_success_Flashing_light.mp3';
const MISS_SOUND = 'button-fail.mp3';
const RETRO = 'ElevenLabs_Retro_8-bit_game_start_jingle,_upbeat_and_nostalgic.mp3';
const FANFARE = 'ElevenLabs_Arcade_victory_fanfare.mp3';
const WOW_SOUND = 'mission_success.mp3';

const audioEvents = page => page.evaluate(() => window.testAudio);
const audioCount = async (page, name, event = 'start') =>
  (await audioEvents(page)).filter(item => item.name === name && item.event === event).length;

async function pcFlow(page) {
  await options(page);
  await page.waitForFunction(name => window.testAudio.some(item => item.name === name && item.event === 'start'), MENU_THEME);
  await choose(page, button(page, 'Fertig'));
  await choose(page, button(page, 'Ton ausschalten'));
  assert.equal(await button(page, 'Ton einschalten').getAttribute('aria-pressed'), 'false');
  assert.equal(await audioCount(page, MENU_THEME, 'stop'), 1);
  await choose(page, button(page, 'Ton einschalten'));
  assert.equal(await button(page, 'Ton ausschalten').getAttribute('aria-pressed'), 'true');
  assert.equal(await audioCount(page, MENU_THEME), 2);
  await openMode(page, /Jungle Rush/, () => choose(page, button(page, '90 s')));
  await page.waitForFunction(() => window.testAudio.some(item => item.name === 'round' && item.event === 'start'));
  assert.equal(await audioCount(page, MENU_THEME), 2);
  assert.equal(await audioCount(page, MENU_THEME, 'stop'), 2);
  await screenshot(page, 'pc-rush');
  await assertFits(page, 'pc game');
  const timer = await page.locator('#round-trail').boundingBox();
  const board = await page.locator('.game-board').boundingBox();
  assert.ok(timer.width >= board.width * .98 && timer.height >= 30);
  assert.equal(await page.locator('#trail-time').textContent(), await page.locator('#clock-value').textContent());
  await wait(160);
  const answer = solve(await page.locator('#question').textContent());
  const target = button(page, String(answer));
  const box = await target.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.evaluate(() => {
    window.addEventListener('click', () => {
      const solved = document.querySelector('.is-correct');
      window.firstHitGlow = solved ? getComputedStyle(solved, '::before').backgroundImage : '';
    }, { once: true });
  });
  await page.mouse.click(x, y, { clickCount: 2 });
  assert.match(await page.evaluate(() => window.firstHitGlow), /green-glow-panel/);
  await page.waitForFunction(({ x, y }) => {
    const canvas = document.querySelector('.impact-canvas');
    const ratio = canvas.width / canvas.clientWidth;
    if (canvas.width < canvas.clientWidth || !ratio) return false;
    const sampling = canvas.getContext('2d').getImageData(
      Math.max(0, Math.round((x - 130) * ratio)), Math.max(0, Math.round((y - 100) * ratio)),
      Math.round(260 * ratio), Math.round(200 * ratio),
    );
    return new Uint32Array(sampling.data.buffer).some(pixel => pixel !== 0);
  }, { x, y });
  assert.equal(await audioCount(page, HIT_SOUND), 1);
  assert.equal(await audioCount(page, RETRO), 0);
  await nextTask(page, 1);
  assert.equal(await page.locator('#score').textContent(), '100');
  await choose(page, button(page, 'Pause'));
  assert.equal(await audioCount(page, 'round', 'stop'), 1);
  await choose(page, button(page, 'Ton & Bewegung'));
  await choose(page, page.getByLabel('Hintergrundmusik', { exact: true }));
  await choose(page, button(page, 'Fertig'));
  const pausedTime = await page.locator('#clock-value').textContent();
  await wait(1150);
  assert.equal(await page.locator('#clock-value').textContent(), pausedTime);
  await choose(page, button(page, 'Weiterspielen'));
  assert.equal(await audioCount(page, 'round'), 1);
  for (let index = 2; index <= 20; index++) {
    await answerCurrent(page);
    if (index === 5) {
      await page.locator('.impact-praise').getByText('Dschungel-Power!').waitFor();
      assert.equal(await audioCount(page, HIT_SOUND), 5);
      assert.equal(await audioCount(page, RETRO), 2);
      if (shots) {
        await wait(106);
        await page.screenshot({ path: join(shots, 'pc-arcade-burst.png') });
        await wait(340);
        await page.screenshot({ path: join(shots, 'pc-arcade-landing.png') });
      }
    }
    await nextTask(page, index);
    if (index === 5 || index === 10 || index === 20) assert.equal(await page.locator('#combo-value').textContent(), `Combo ×${index}`);
  }
  assert.equal(await audioCount(page, RETRO), 4);
  await choose(page, button(page, 'Pause'));
  await choose(page, button(page, 'Ton & Bewegung'));
  await choose(page, page.getByLabel('Hintergrundmusik', { exact: true }));
  await choose(page, button(page, 'Fertig'));
  await choose(page, button(page, 'Weiterspielen'));
  assert.equal(await audioCount(page, 'round'), 2);
  await screenshot(page, 'pc-combo');
  await page.waitForFunction(() => window.testVoices > 0 && window.audioRunning === true);
  await page.clock.install();
  const beforeFinish = (await audioEvents(page)).length;
  await page.clock.fastForward(91_000);
  await page.getByRole('heading', { name: 'Neuer Rekord!' }).waitFor();
  const finishCues = (await audioEvents(page)).slice(beforeFinish).filter(item => item.event === 'start');
  assert.deepEqual(finishCues.map(cue => cue.name), [RETRO, FANFARE, WOW_SOUND]);
  assert.equal(finishCues[0].at, finishCues[1].at);
  assert.ok(finishCues[0].gain < finishCues[1].gain * .35);
  assert.ok(Math.abs(finishCues[2].at - finishCues[1].at - 1.27) < .001);
  const solved = page.getByText('Richtige Antworten', { exact: true }).locator('xpath=following-sibling::dd');
  assert.match(await solved.textContent(), /20 \/ 20$/);
  assert.equal(await audioCount(page, 'round', 'stop'), 2);
  await screenshot(page, 'pc-result');
  await choose(page, button(page, 'Zum Start').last());
  await choose(page, button(page, 'Schatzkarte'));
  assert.equal(await page.locator('.matrix td').count(), 100);
  await choose(page, button(page, 'Für Eltern'));
  await page.locator('.parent-summary dt').filter({ hasText: 'Bestleistungen' }).waitFor();
  await screenshot(page, 'pc-progress');
  await page.reload();
  assert.ok(Number(await page.locator('#gem-total').textContent()) >= 28);
  await challengeFlow(page);
  await openMode(page, /Jungle Rush/, () => choose(page, button(page, '30 s')));
  const beforeStandard = (await audioEvents(page)).length;
  await page.clock.fastForward(21_000);
  assert.equal(await page.locator('#round-trail').getAttribute('data-urgency'), 'low');
  await page.clock.fastForward(5000);
  assert.equal(await page.locator('#round-trail').getAttribute('data-urgency'), 'critical');
  await screenshot(page, 'pc-restzeit-kritisch');
  await page.clock.fastForward(5000);
  await page.getByRole('heading', { name: 'Runde geschafft!' }).waitFor();
  await page.clock.fastForward(4000);
  const standardCues = (await audioEvents(page)).slice(beforeStandard).filter(item => item.event === 'start');
  assert.deepEqual(standardCues.map(cue => cue.name), [RETRO]);
}

async function checkIncorrectSound(page) {
  await openMode(page, /Jungle Rush/, () => choose(page, button(page, 'Ohne Uhr')));
  const incorrect = async () => {
    const answer = solve(await page.locator('#question').textContent());
    const choice = page.locator('.answer:not(:disabled)').filter({ hasNotText: new RegExp(`^${answer}$`) }).first();
    await choose(page, choice);
  };
  await wait(195);
  const before = (await audioEvents(page)).length;
  await incorrect();
  await page.locator('.is-wrong').waitFor();
  const started = (await audioEvents(page)).slice(before).filter(item => item.event === 'start');
  assert.deepEqual(started.map(cue => cue.name), [MISS_SOUND]);
  assert.ok(started[0].duration >= .3 && started[0].duration <= .5);
  await wait(155);
  await answerCurrent(page);
  await nextTask(page, 1);
  await choose(page, button(page, 'Ton ausschalten'));
  await incorrect();
  await page.locator('.is-wrong').waitFor();
  assert.equal(await audioCount(page, MISS_SOUND), 1);
}

async function challengeFlow(page) {
  await page.evaluate(() => {
    window.testEntries = [];
    window.testQueries = [];
    window.testUnsubscribed = 0;
    window.jungleLeaderboard = {
      submit(entry) { window.testEntries.push(entry); },
      subscribe(query, next) {
        window.testQueries.push(query);
        window.testNextScores = next;
        next({ best: { points: 9999, correct: 75, fastest: 320 }, entries: [{ alias: '<Fuchs>', points: 9999 }] });
        return () => { window.testUnsubscribed++; };
      },
    };
  });
  await openMode(page, /Jungle Rush/, () => choose(page, button(page, '⚡ Zeit-Challenge')));
  assert.equal(await page.locator('#clock-value').textContent(), '0:30');
  await assertFits(page, 'challenge game pc');
  await wait(195);
  for (let index = 1; index <= 60; index++) {
    await answerCurrent(page);
    if (index === 1) assert.equal(await page.locator('#clock-bonus').textContent(), '+1 s');
    if (index === 60) {
      await page.locator('#mega-celebration').waitFor();
      if (shots) await page.screenshot({ path: join(shots, 'pc-mega.png') });
    }
    await nextTask(page, index);
  }
  assert.equal(await page.locator('#challenge-count').textContent(), '60 / 60');
  await answerCurrent(page);
  await nextTask(page, 61);
  const readFill = () => page.locator('#round-trail .trail-track i').evaluate(el => Number.parseFloat(el.style.width));
  const previousFill = await readFill();
  await page.clock.fastForward(2000);
  assert.ok(await readFill() < previousFill, 'time bar must keep draining after MEGA MASTER');
  await page.clock.fastForward(58_000);
  await page.getByRole('heading', { name: 'MEGA MASTER!' }).waitFor();
  assert.equal(await page.evaluate(() => window.testEntries.length), 1);
  const submitted = await page.evaluate(() => window.testEntries[0]);
  assert.equal(submitted.stats.correct, 61);
  assert.equal(submitted.stats.evaluated, 61);
  assert.equal(submitted.stats.megaMaster, true);
  await choose(page, button(page, 'Bestleistungen'));
  await page.getByText('Mit Kopfknacker verbunden.').waitFor();
  assert.equal(await page.getByText('<Fuchs>', { exact: true }).count(), 0);
  await choose(page, button(page, 'Für Eltern & Lehrkräfte'));
  await page.getByText('<Fuchs>', { exact: true }).waitFor();
  await page.evaluate(() => window.testNextScores({ best: { points: 11000 }, entries: [{ alias: 'Puma', points: 11000 }] }));
  await page.getByText('Puma', { exact: true }).waitFor();
  await screenshot(page, 'pc-live-highscores');
  await choose(page, button(page, 'Zum Start'));
  assert.equal(await page.evaluate(() => window.testUnsubscribed), 2);
}

async function ipadFlow(page) {
  await openMode(page, /Entdecken/, () => choose(page, button(page, '6')));
  await assertFits(page, 'ipad learn game');
  await screenshot(page, 'ipad-learn');
  const answer = solve(await page.locator('#question').textContent());
  const wrong = page.locator('.answer').filter({ hasNotText: new RegExp(`^${answer}$`) }).first();
  await wait(140);
  await choose(page, wrong);
  assert.equal(await page.locator('.is-wrong').count(), 1);
  await page.locator('#hint-text').waitFor();
  await wait(150);
  await choose(page, button(page, String(answer)));
  await page.getByText('Gut verbessert!', { exact: true }).waitFor();
  await choose(page, button(page, 'Nächste Aufgabe'));
  await nextTask(page, 1);
  assert.equal(await page.locator('.flower-group').count(), 2);
  await choose(page, button(page, 'Pause'));
  await choose(page, button(page, 'Runde beenden'));
  await openMode(page, /Jungle Rush/);
  await assertFits(page, 'ipad rush game');
  await screenshot(page, 'ipad-rush');
}

async function phoneFlow(page) {
  await openMode(page, /Jungle Rush/);
  await assertFits(page, 'iphone rush game');
  await screenshot(page, 'iphone-rush');
  await choose(page, button(page, 'Pause'));
  await choose(page, button(page, 'Runde beenden'));
  await openMode(page, /Meister-Challenge/, async () => {
    await choose(page, button(page, '4. Klasse'));
    await choose(page, button(page, 'Zahlenfeld'));
  });
  for (let index = 1; index <= 7; index++) {
    await assertFits(page, `iphone master game ${index}`);
    if (index === 3) await screenshot(page, 'iphone-keypad');
    await wait(135);
    await answerCurrent(page);
    await nextTask(page, index);
  }
  await choose(page, button(page, 'Pause'));
  await choose(page, button(page, 'Runde beenden'));
  await choose(page, button(page, 'Reihen'));
  assert.equal(await page.locator('.row-entry').count(), 10);
  await screenshot(page, 'iphone-rows');
  await choose(page, button(page, 'Zum Start'));
  await openMode(page, /Meister-Challenge/, () => choose(page, button(page, '⚡ Zeit-Challenge')));
  assert.equal(await page.locator('#clock-value').textContent(), '0:30');
  await assertFits(page, 'iphone master challenge game');
  await wait(150);
  await answerCurrent(page);
  await nextTask(page, 1);
  assert.equal(await page.locator('#challenge-count').textContent(), '1 / 60');
  await screenshot(page, 'iphone-master-challenge');
}

async function compactFlow(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await choose(page, button(page, 'Ton ausschalten'));
  await page.reload();
  assert.equal(await button(page, 'Ton einschalten').getAttribute('aria-pressed'), 'false');
  await choose(page, button(page, 'Bestleistungen'));
  await page.getByText('Lokales Spiel · Der Vergleich wird in Kopfknacker verfügbar.').waitFor();
  await assertFits(page, 'compact standings');
  await choose(page, button(page, 'Zum Start'));
  await openMode(page, /Training/, () => choose(page, button(page, 'Zahlenfeld')));
  await assertFits(page, 'compact practice game');
  await wait(135);
  await answerCurrent(page);
  await nextTask(page, 1);
  assert.equal(await page.locator('.burst, .hit-score, .impact-praise').count(), 0);
  assert.equal(await page.evaluate(() => window.testVoices), 0);
  assert.deepEqual(await audioEvents(page), []);
  assert.equal(await page.evaluate(() => document.activeElement.tagName !== 'INPUT'), true);
  await choose(page, button(page, 'Pause'));
  await choose(page, button(page, 'Runde beenden'));
  await openMode(page, /Jungle Rush/, async () => {
    await choose(page, button(page, '30 s'));
    await choose(page, page.getByLabel('Uhr anzeigen', { exact: true }));
  });
  assert.equal(await page.locator('#clock-value').textContent(), '1');
  assert.equal(await page.locator('#round-trail').isVisible(), false);
  await page.clock.install();
  await page.clock.fastForward(31_000);
  await page.getByRole('heading', { name: 'Runde geschafft!' }).waitFor();
}

const cases = [
  ['pc', chromium, 1920, 1080, false, pcFlow],
  ['ipad', webkit, 820, 1180, true, ipadFlow],
  ['iphone', webkit, 390, 844, true, phoneFlow],
  ['iphone-se', webkit, 375, 667, true, compactFlow],
  ['android', chromium, 360, 800, true, compactFlow],
  ['fehlerton', chromium, 390, 844, true, checkIncorrectSound],
];
let failures = 0;
const selectedCases = process.env.JUNGLE_BROWSER_CASES?.split(',');
try {
  for (const [name, engine, width, height, touch, flow] of cases) {
    if (selectedCases && !selectedCases.includes(name)) continue;
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, locale: 'de-AT' });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
      await page.addInitScript(() => {
        window.jungleIdentity = { enabled: false };
        const getRandomValues = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = (buffer) => {
          if (buffer instanceof Uint32Array && buffer.length === 1) {
            buffer[0] = 4319;
            return buffer;
          }
          return getRandomValues(buffer);
        };
        window.testVoices = 0;
        window.testAudio = [];
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        const fromFile = new WeakMap();
        const decoded = new WeakMap();
        const browserFetch = window.fetch;
        window.fetch = async function (...args) {
          const response = await browserFetch.apply(this, args);
          const pathname = new URL(response.url).pathname;
          if (pathname.startsWith('/sounds/')) {
            const arrayBuffer = response.arrayBuffer.bind(response);
            response.arrayBuffer = async function () {
              const data = await arrayBuffer();
              fromFile.set(data, decodeURIComponent(pathname.split('/').at(-1)));
              return data;
            };
          }
          return response;
        };
        const decode = Audio.prototype.decodeAudioData;
        Audio.prototype.decodeAudioData = async function (raw) {
          const name = fromFile.get(raw);
          const buffer = await decode.call(this, raw);
          decoded.set(buffer, name);
          return buffer;
        };
        if (window.AudioBufferSourceNode) {
          const { connect, start, stop } = AudioBufferSourceNode.prototype;
          const volumes = new WeakMap();
          AudioBufferSourceNode.prototype.connect = function (...args) {
            volumes.set(this, args[0].gain);
            return connect.apply(this, args);
          };
          const name = source => decoded.get(source.buffer) ?? (source.loop ? 'round' : 'unknown');
          AudioBufferSourceNode.prototype.start = function (...args) {
            const result = start.apply(this, args);
            window.testAudio.push({ event: 'start', name: name(this), loop: this.loop, at: args[0], gain: volumes.get(this)?.value, duration: this.buffer?.duration });
            return result;
          };
          AudioBufferSourceNode.prototype.stop = function (...args) {
            const result = stop.apply(this, args);
            window.testAudio.push({ event: 'stop', name: name(this), loop: this.loop, at: args[0] });
            return result;
          };
        }
        const oscillator = Audio.prototype.createOscillator;
        Audio.prototype.createOscillator = function () {
          window.testVoices++;
          if (this.state === 'running') window.audioRunning = true;
          return oscillator.call(this);
        };
        const resume = Audio.prototype.resume;
        Audio.prototype.resume = function () {
          return resume.call(this).then(() => { window.audioRunning = this.state === 'running'; });
        };
      });
      await page.goto(url);
      await page.getByRole('heading', { level: 1 }).waitFor();
      await assertFits(page, `${name} home`);
      await screenshot(page, `${name}-home`);
      await flow(page);
      assert.deepEqual(errors, []);
      console.log(`PASS ${name} ${width}×${height}`);
    } catch (error) {
      failures++;
      console.error(`FAIL ${name}`, error);
    } finally { await browser.close(); }
  }
} finally { server.kill(); }
if (failures) process.exitCode = 1;
