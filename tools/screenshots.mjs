#!/usr/bin/env node
/**
 * Детерминированные скриншоты для README и защиты.
 * Перед запуском: npm run build
 * Запуск: node tools/screenshots.mjs
 */
import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist', 'index.html');
const out = path.join(root, 'screenshots');
fs.mkdirSync(out, { recursive: true });
if (!fs.existsSync(dist)) {
  console.error('Сначала собери игру: npm run build');
  process.exit(1);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

await page.goto(pathToFileURL(dist).href, { waitUntil: 'load' });
await page.waitForFunction(() => window.__OMSK_READY__ === true, null, { timeout: 20000 });
await page.waitForTimeout(1800);
await page.screenshot({ path: path.join(out, '01-menu.png') });

await page.click('#btn-start');
await page.waitForTimeout(900);

// Центр: маршрутка у «Драмтеатра», пассажиры и трафик.
await page.evaluate(() => {
  const app = window.__OMSK__;
  const s = app.model.state;
  const now = performance.now();
  s.z = 17_650;
  s.speed = 10;
  s.lane = 2;
  s.laneFloat = 2;
  s.laneTarget = 2;
  s.tutorialDone = true;
  s.tutorial = 3;
  s.served = [false, false, false, false, false, false];
  s.missed = [false, false, false, false, false, false];
  s.nextStop = 0;
  s.traffic = [
    {
      id: 9001, lane: 0, laneFrom: 0, laneTo: 0, laneT: 1, z: s.z + 720,
      speed: 48, kind: 'hatch', color: 0, len: 165, height: 76, hit: false,
      blink: 0, laneChangeIn: 9, wobble: 0,
    },
    {
      id: 9002, lane: 1, laneFrom: 1, laneTo: 1, laneT: 1, z: s.z + 980,
      speed: 52, kind: 'car', color: 1, len: 190, height: 82, hit: false,
      blink: 0, laneChangeIn: 9, wobble: 2,
    },
  ];
  document.getElementById('toasts')?.replaceChildren();
  const loc = document.getElementById('location');
  if (loc) loc.style.opacity = '0';
  const hint = document.getElementById('hint');
  if (hint) hint.style.display = 'none';
  document.getElementById('radio')?.classList.remove('is-on');
  void now;
});
await page.waitForTimeout(520);
await page.screenshot({ path: path.join(out, '02-lubinsky.png') });

// Мост: ванты, Иртыш, огни.
await page.evaluate(() => {
  const app = window.__OMSK__;
  const s = app.model.state;
  s.z = 73_000;
  s.speed = 58;
  s.phase = 'driving';
  s.boarding = null;
  s.lane = 1;
  s.laneFloat = 1;
  s.laneTarget = 1;
  s.tutorialDone = true;
  s.served = [true, true, true, false, false, false];
  s.missed = [false, false, false, false, false, false];
  s.nextStop = 3;
  s.traffic = [
    {
      id: 9003, lane: 0, laneFrom: 0, laneTo: 0, laneT: 1, z: s.z + 760,
      speed: 50, kind: 'car', color: 3, len: 190, height: 82, hit: false,
      blink: 0, laneChangeIn: 9, wobble: 0,
    },
    {
      id: 9004, lane: 2, laneFrom: 2, laneTo: 2, laneT: 1, z: s.z + 1430,
      speed: 44, kind: 'hatch', color: 4, len: 165, height: 76, hit: false,
      blink: 0, laneChangeIn: 9, wobble: 3,
    },
  ];
  document.getElementById('toasts')?.replaceChildren();
  const loc = document.getElementById('location');
  if (loc) loc.style.opacity = '';
  const hint = document.getElementById('hint');
  if (hint) hint.style.display = 'none';
  document.getElementById('radio')?.classList.remove('is-on');
});
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(out, '03-bridge.png') });

// Финал: газета.
await page.evaluate(() => {
  const app = window.__OMSK__;
  const s = app.model.state;
  s.phase = 'arrived';
  s.delivered = 22;
  s.totalWaiting = 24;
  s.money = 2140;
  s.condition = 78;
  s.timeLeft = 72;
  s.runTime = 252;
  s.stopsServed = 6;
  s.perfectStops = 4;
  s.stopsMissed = 0;
  app.result();
});
await page.waitForTimeout(850);
await page.screenshot({ path: path.join(out, '04-result.png') });

await browser.close();
if (errors.length) {
  console.error('Ошибки в консоли:', errors);
  process.exitCode = 1;
} else {
  console.log('Готово:', fs.readdirSync(out).join(', '));
}
