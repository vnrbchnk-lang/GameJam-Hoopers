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

async function showRedLight(target, z = 33_200) {
  await target.evaluate((startZ) => {
    const app = window.__OMSK__;
    const s = app.model.state;
    const trafficCar = (id, lane, z) => ({
      id, lane, laneFrom: lane, laneTo: lane, laneT: 1, z, speed: 0,
      kind: 'car', color: 0, len: 190, height: 82, hit: false, blink: 0,
      laneChangeIn: 9, wobble: 0, honkCooldown: 0,
    });
    s.z = startZ;
    s.speed = 0;
    s.phase = 'driving';
    s.boarding = null;
    s.lane = 1;
    s.laneFloat = 1;
    s.laneTarget = 1;
    s.nextStop = 1;
    s.eventPlan = [];
    s.doneEvents = [];
    s.pendingEvent = null;
    s.served = [true, false, false, false, false, false];
    s.missed = [false, false, false, false, false, false];
    s.traffic = [
      trafficCar(9201, 1, startZ + 300),
      trafficCar(9202, 1, startZ + 520),
      trafficCar(9203, 2, startZ + 720),
    ];
    const light = s.trafficLights.find((l) => l.id === 'luby');
    if (light) {
      light.phase = 'red';
      light.left = 4;
    }
    document.getElementById('toasts')?.replaceChildren();
    app.scene.effects.texts.length = 0;
    app.scene.effects.shards.length = 0;
    const loc = document.getElementById('location');
    if (loc) loc.style.opacity = '0';
    document.getElementById('radio')?.classList.remove('is-on');
  }, z);
  await target.waitForTimeout(450);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

await page.goto(`${pathToFileURL(dist).href}?seed=347`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__OMSK_READY__ === true, null, { timeout: 20000 });
await page.waitForTimeout(1800);
// На чистом сейве первый запуск открывает обучение: для кадра меню закрываем.
if (await page.locator('#modal-howto.is-open').count()) {
  await page.click('#modal-howto [data-close="howto"]');
  await page.waitForTimeout(250);
}
await page.screenshot({ path: path.join(out, '01-menu.png') });

// OG-обложка 1200×630 из свежего меню.
const cover = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await cover.goto(pathToFileURL(path.join(out, '01-menu.png')).href, { waitUntil: 'load' });
await cover.evaluate(() => {
  document.body.style.margin = '0';
  document.body.style.overflow = 'hidden';
  document.body.style.background = '#080e16';
  const img = document.querySelector('img');
  if (img) {
    img.style.cssText = 'display:block;width:100vw;height:100vh;object-fit:cover;object-position:50% 50%';
  }
});
await cover.waitForTimeout(200);
await cover.screenshot({ path: path.join(out, 'og-cover.png') });
await cover.close();

await page.click('#btn-start');
await page.waitForTimeout(420);
await page.screenshot({ path: path.join(out, '09-intro.png') });
await page.evaluate(() => window.__OMSK__.skipIntro());
await page.waitForTimeout(700);

// Событие: трамвай на переезде и выбор водителя.
await page.evaluate(() => {
  const app = window.__OMSK__;
  const s = app.model.state;
  s.eventPlan = ['tram'];
  s.z = 24_000;
  s.speed = 50;
  s.phase = 'driving';
  s.boarding = null;
  s.lane = 1;
  s.laneFloat = 1;
  s.laneTarget = 1;
  s.traffic = [];
  s.hazards = [];
  document.getElementById('toasts')?.replaceChildren();
  document.getElementById('radio')?.classList.remove('is-on');
  const loc = document.getElementById('location');
  if (loc) loc.style.opacity = '0';
});
await page.waitForTimeout(450);
await page.screenshot({ path: path.join(out, '07-event.png') });
await page.click('#event-choices [data-choice="0"]');
await page.waitForTimeout(350);

// Центр: маршрутка едет по Любинскому, впереди трафик и огни.
await page.evaluate(() => {
  const app = window.__OMSK__;
  const s = app.model.state;
  const now = performance.now();
  s.z = 30_000;
  s.speed = 62;
  s.phase = 'driving';
  s.boarding = null;
  s.lane = 1;
  s.laneFloat = 1;
  s.laneTarget = 1;
  s.served = [true, false, false, false, false, false];
  s.missed = [false, false, false, false, false, false];
  s.nextStop = 1;
  s.eventPlan = [];
  s.doneEvents = [];
  s.pendingEvent = null;
  s.traffic = [
    {
      id: 9001, lane: 0, laneFrom: 0, laneTo: 0, laneT: 1, z: s.z + 900,
      speed: 48, kind: 'hatch', color: 0, len: 165, height: 76, hit: false,
      blink: 0, laneChangeIn: 9, wobble: 0, honkCooldown: 0,
    },
    {
      id: 9002, lane: 2, laneFrom: 2, laneTo: 2, laneT: 1, z: s.z + 1600,
      speed: 50, kind: 'gazelle', color: 2, len: 250, height: 100, hit: false,
      blink: 0, laneChangeIn: 9, wobble: 2, honkCooldown: 0,
    },
  ];
  document.getElementById('toasts')?.replaceChildren();
  app.scene.effects.texts.length = 0;
  app.scene.effects.shards.length = 0;
  const loc = document.getElementById('location');
  if (loc) loc.style.opacity = '0';
  document.getElementById('radio')?.classList.remove('is-on');
  void now;
});
await page.waitForTimeout(520);
await page.screenshot({ path: path.join(out, '02-lubinsky.png') });

// Светофор: красный, зебра, очередь машин.
await showRedLight(page);
await page.screenshot({ path: path.join(out, '15-light.png') });

// Омские ориентиры: каланча, Любочка, музей и редкий транспорт.
await page.evaluate(() => {
  const app = window.__OMSK__;
  const s = app.model.state;
  s.z = 26_000;
  s.speed = 52;
  s.phase = 'driving';
  s.boarding = null;
  s.lane = 1;
  s.laneFloat = 1;
  s.laneTarget = 1;
  s.served = [true, false, false, false, false, false];
  s.missed = [false, false, false, false, false, false];
  s.nextStop = 1;
  s.eventPlan = [];
  s.doneEvents = [];
  s.pendingEvent = null;
  s.traffic = [
    { id: 9101, lane: 0, laneFrom: 0, laneTo: 0, laneT: 1, z: s.z + 800, speed: 42, kind: 'retro', color: 0, len: 215, height: 78, hit: false, blink: 0, laneChangeIn: 9, wobble: 1, honkCooldown: 0 },
    { id: 9102, lane: 2, laneFrom: 2, laneTo: 2, laneT: 1, z: s.z + 1300, speed: 48, kind: 'taxi', color: 2, len: 190, height: 82, hit: false, blink: 0, laneChangeIn: 9, wobble: 2, honkCooldown: 0 },
  ];
  document.getElementById('toasts')?.replaceChildren();
  app.scene.effects.texts.length = 0;
  app.scene.effects.shards.length = 0;
  const loc = document.getElementById('location');
  if (loc) loc.style.opacity = '0';
  document.getElementById('radio')?.classList.remove('is-on');
});
await page.waitForTimeout(520);
await page.screenshot({ path: path.join(out, '14-omsk.png') });

// Мост: ванты, Иртыш, огни.
await page.evaluate(() => {
  const app = window.__OMSK__;
  const s = app.model.state;
  s.z = 75_500;
  s.speed = 58;
  s.phase = 'driving';
  s.boarding = null;
  s.lane = 1;
  s.laneFloat = 1;
  s.laneTarget = 1;
  s.served = [true, true, true, false, false, false];
  s.missed = [false, false, false, false, false, false];
  s.nextStop = 3;
  s.eventPlan = [];
  s.doneEvents = [];
  s.pendingEvent = null;
  s.traffic = [
    {
      id: 9003, lane: 0, laneFrom: 0, laneTo: 0, laneT: 1, z: s.z + 760,
      speed: 50, kind: 'car', color: 3, len: 190, height: 82, hit: false,
      blink: 0, laneChangeIn: 9, wobble: 0, honkCooldown: 0,
    },
    {
      id: 9004, lane: 2, laneFrom: 2, laneTo: 2, laneT: 1, z: s.z + 1430,
      speed: 44, kind: 'hatch', color: 4, len: 165, height: 76, hit: false,
      blink: 0, laneChangeIn: 9, wobble: 3, honkCooldown: 0,
    },
  ];
  document.getElementById('toasts')?.replaceChildren();
  app.scene.effects.texts.length = 0;
  app.scene.effects.shards.length = 0;
  const loc = document.getElementById('location');
  if (loc) loc.style.opacity = '';
  document.getElementById('radio')?.classList.remove('is-on');
});
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(out, '03-bridge.png') });

// Итоговая газета одного рейса.
// Итоговая газета одного рейса.
await page.evaluate(() => {
  const app = window.__OMSK__;
  const s = app.model.state;
  s.phase = 'arrived';
  s.delivered = 23;
  s.totalWaiting = 24;
  s.money = 2310;
  s.condition = 84;
  s.reputation = 82;
  s.timeLeft = 90;
  s.runTime = 247;
  s.stopsServed = 6;
  s.perfectStops = 5;
  s.stopsMissed = 0;
  s.complaintList = [];
  s.leftBehind = 0;
  s.onboard = 0;
  s.onboardList = [];
  s.deliveredList = s.queues.flat().filter((p) => p.named).slice(0, 3);
  app.result();
});
await page.waitForTimeout(850);
await page.screenshot({ path: path.join(out, '04-result.png') });

// Архив лучших рейсов: тот же рейс уже лёг в пятёрку.
await page.click('#btn-result-menu');
await page.waitForTimeout(350);
await page.click('#btn-records');
await page.waitForTimeout(450);
await page.screenshot({ path: path.join(out, '08-records.png') });
await page.click('#modal-records [data-close="records"]');
await page.waitForTimeout(200);

// Ночной маршрут: Амур, мост 60-летия, Чкаловск.
await page.click('.route-chip[data-route="night-amur"]');
await page.waitForTimeout(250);
await page.click('#btn-start');
await page.evaluate(() => window.__OMSK__.skipIntro());
await page.waitForTimeout(500);
await page.evaluate(() => {
  const app = window.__OMSK__;
  const s = app.model.state;
  s.z = 66_000;
  s.speed = 55;
  s.phase = 'driving';
  s.boarding = null;
  s.lane = 1;
  s.laneFloat = 1;
  s.laneTarget = 1;
  s.served = [true, true, false, false, false, false];
  s.nextStop = 2;
  s.eventPlan = [];
  s.doneEvents = [];
  s.pendingEvent = null;
  s.onboardList = s.queues.flat().filter((p) => p.from <= 1).slice(0, 5);
  s.onboard = s.onboardList.length;
  document.getElementById('toasts')?.replaceChildren();
  const loc = document.getElementById('location');
  if (loc) loc.style.opacity = '0';
  document.getElementById('radio')?.classList.remove('is-on');
});
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(out, '10-night.png') });

// Дневник и старый выпуск газеты.
await page.evaluate(() => {
  const app = window.__OMSK__;
  const s = app.model.state;
  s.phase = 'arrived';
  s.delivered = 19;
  s.totalWaiting = 24;
  s.money = 2050;
  s.condition = 76;
  s.reputation = 68;
  s.timeLeft = 58;
  s.runTime = 248;
  s.stopsServed = 6;
  s.perfectStops = 3;
  s.stopsMissed = 0;
  s.complaintList = [];
  s.leftBehind = 0;
  s.onboard = 0;
  s.onboardList = [];
  s.deliveredList = s.queues.flat().filter((p) => p.named).slice(0, 3);
  app.result();
});
await page.waitForTimeout(650);
await page.click('#btn-result-menu');
await page.waitForTimeout(250);
await page.click('#btn-diary');
await page.waitForTimeout(350);
await page.screenshot({ path: path.join(out, '11-diary.png') });
await page.click('#modal-diary [data-close="diary"]');
await page.waitForTimeout(150);
await page.click('#btn-records');
await page.waitForTimeout(250);
await page.click('#records-list .record');
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, '12-issue.png') });
await page.click('#modal-issue [data-close="issue"]');
await page.waitForTimeout(150);
await page.click('#modal-records [data-close="records"]');
await page.waitForTimeout(200);
await page.click('.route-chip[data-route="night-amur"]');
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, '13-menu-night.png') });

// Телефон: portrait 390×844 — основной мобильный режим.
const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
});
await mobile.addInitScript(() => {
  try {
    HTMLElement.prototype.requestFullscreen = undefined;
  } catch {
    /* ignore */
  }
});
const mp = await mobile.newPage();
mp.on('pageerror', (e) => errors.push(e.message));
mp.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
await mp.goto(`${pathToFileURL(dist).href}?seed=347`, { waitUntil: 'load' });
await mp.waitForFunction(() => window.__OMSK_READY__ === true, null, { timeout: 20000 });
await mp.waitForTimeout(900);
if (await mp.locator('#modal-howto.is-open').count()) {
  await mp.click('#modal-howto [data-close="howto"]');
}
await mp.click('#btn-start');
await mp.evaluate(() => window.__OMSK__.skipIntro());
await mp.waitForTimeout(500);
await mp.evaluate(() => {
  const s = window.__OMSK__.model.state;
  s.z = 30_000;
  s.speed = 55;
  s.phase = 'driving';
  s.boarding = null;
  s.lane = 1;
  s.laneFloat = 1;
  s.laneTarget = 1;
  s.served = [true, false, false, false, false, false];
  s.nextStop = 1;
  s.eventPlan = [];
  s.doneEvents = [];
  s.pendingEvent = null;
  s.onboardList = s.queues.flat().filter((p) => p.from === 0).slice(0, 4);
  s.onboard = s.onboardList.length;
  s.traffic = [
    {
      id: 9005, lane: 0, laneFrom: 0, laneTo: 0, laneT: 1, z: s.z + 1100,
      speed: 46, kind: 'car', color: 1, len: 190, height: 82, hit: false,
      blink: 0, laneChangeIn: 9, wobble: 0, honkCooldown: 0,
    },
  ];
  document.getElementById('toasts')?.replaceChildren();
  const loc = document.getElementById('location');
  if (loc) loc.style.opacity = '0';
  document.getElementById('radio')?.classList.remove('is-on');
});
await mp.waitForTimeout(450);
await mp.screenshot({ path: path.join(out, '05-mobile.png') });

await showRedLight(mp, 33_400);
await mp.screenshot({ path: path.join(out, '16-light-mobile.png') });

await mp.click('#btn-salon');
await mp.waitForTimeout(450);
await mp.screenshot({ path: path.join(out, '06-salon.png') });
await mobile.close();

await browser.close();
if (errors.length) {
  console.error('Ошибки в консоли:', errors);
  process.exitCode = 1;
} else {
  console.log('Готово:', fs.readdirSync(out).join(', '));
}
