#!/usr/bin/env node
/**
 * Smoke-проверка собранной игры в реальных браузерных движках.
 * Перед запуском: npm run build && npx playwright install chromium webkit
 * Запуск: node tools/qa.mjs
 */
import { chromium, webkit } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist', 'index.html');
if (!fs.existsSync(dist)) {
  console.error('Нет dist/index.html. Сначала: npm run build');
  process.exit(1);
}
const manifestPath = path.join(root, 'dist', 'manifest.webmanifest');
if (!fs.existsSync(manifestPath)) {
  console.error('Нет dist/manifest.webmanifest. Сначала: npm run build');
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (manifest.orientation !== 'any' || !Array.isArray(manifest.icons) || manifest.icons.length < 2) {
  console.error('Манифест PWA неполный');
  process.exit(1);
}
for (const icon of manifest.icons) {
  const iconPath = path.join(root, 'dist', icon.src.replace(/^\.\//, ''));
  if (!fs.existsSync(iconPath)) {
    console.error(`Нет иконки ${icon.src}`);
    process.exit(1);
  }
}
for (const shot of manifest.screenshots ?? []) {
  const shotPath = path.join(root, 'dist', shot.src.replace(/^\.\//, ''));
  if (!fs.existsSync(shotPath)) {
    console.error(`Нет скриншота PWA ${shot.src}`);
    process.exit(1);
  }
}
for (const shortcut of manifest.shortcuts ?? []) {
  for (const icon of shortcut.icons ?? []) {
    const iconPath = path.join(root, 'dist', icon.src.replace(/^\.\//, ''));
    if (!fs.existsSync(iconPath)) {
      console.error(`Нет иконки ярлыка ${icon.src}`);
      process.exit(1);
    }
  }
}
const url = pathToFileURL(dist).href;
let failed = 0;

async function run(name, browserType, viewport, options = {}) {
  const browser = await browserType.launch();
  const context = await browser.newContext({ viewport, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__OMSK_READY__ === true, null, { timeout: 20000 });
    // Первый запуск сам открывает обучение — закрываем его перед стартом.
    await page.waitForTimeout(750);
    if (await page.locator('#modal-howto.is-open').count()) {
      await page.click('#modal-howto [data-close="howto"]');
    }
    await page.click('#btn-start');
    await page.evaluate(() => window.__OMSK__.skipIntro());
    await page.waitForTimeout(500);
    const started = await page.evaluate(() => {
      const s = window.__OMSK__.model.state;
      return {
        phase: s.phase,
        z: s.z,
        screen: document.getElementById('screen-game').className,
        plan: s.eventPlan,
        lights: s.trafficLights.length,
        lightMarks: document.querySelectorAll('.hud__light').length,
      };
    });
    if (started.phase !== 'driving' && started.phase !== 'countdown') throw new Error('игра не стартовала');
    if (!Array.isArray(started.plan) || started.plan.length !== 5) throw new Error('план событий не собрался');
    if (started.lights !== 3 || started.lightMarks !== 3) throw new Error('светофоры не поднялись');

    await page.evaluate(() => {
      const s = window.__OMSK__.model.state;
      s.z = 17_600;
      s.speed = 10;
      s.lane = 2;
      s.laneFloat = 2;
      s.laneTarget = 2;
    });
    await page.waitForTimeout(2200);
    const boarded = await page.evaluate(() => {
      const s = window.__OMSK__.model.state;
      return { onboard: s.onboard, served: s.served[0], phase: s.phase };
    });
    if (!boarded.served || boarded.onboard <= 0) throw new Error('посадка не сработала');

    // Событие: фиксируем план на трамвае и подъезжаем.
    await page.evaluate(() => {
      const s = window.__OMSK__.model.state;
      s.eventPlan = ['tram'];
      s.doneEvents = [];
      s.z = 24_000;
      s.speed = 50;
      s.lane = 1;
      s.laneFloat = 1;
      s.laneTarget = 1;
      s.traffic = [];
      s.hazards = [];
    });
    await page.waitForTimeout(220);
    const eventOpen = await page.evaluate(() => ({
      open: document.getElementById('event').classList.contains('is-on'),
      id: window.__OMSK__.model.state.pendingEvent?.defId,
      phase: window.__OMSK__.model.state.phase,
      choices: document.querySelectorAll('#event-choices .event__choice').length,
    }));
    if (!eventOpen.open || eventOpen.id !== 'tram' || eventOpen.choices !== 2) {
      throw new Error('дорожное событие не открылось');
    }
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(250);
    const eventClosed = await page.evaluate(() => ({
      pending: window.__OMSK__.model.state.pendingEvent,
      done: window.__OMSK__.model.state.doneEvents.includes('tram'),
      phase: window.__OMSK__.model.state.phase,
      choice: window.__OMSK__.model.state.eventLog.at(-1)?.choiceId,
    }));
    if (eventClosed.pending || !eventClosed.done) throw new Error('выбор стрелкой не применился');
    if (eventClosed.choice !== 'dash') throw new Error('правая стрелка выбрала не правый вариант');

    await page.click('#btn-salon');
    await page.waitForTimeout(250);
    const salon = await page.evaluate(() => ({
      open: document.getElementById('modal-salon').classList.contains('is-open'),
      rows: document.querySelectorAll('#salon-list .salon-person').length,
    }));
    if (!salon.open || salon.rows <= 0) throw new Error('салон не открылся');
    await page.click('#btn-salon-close');
    await page.waitForTimeout(200);

    await page.evaluate(() => {
      const s = window.__OMSK__.model.state;
      s.served = [true, true, true, false, false, false];
      s.nextStop = 3;
      s.sideRequest = {
        id: 'kiosk',
        passengerId: 'nina',
        passengerName: 'Нина Петровна',
        z: 63_000,
        status: 'announced',
      };
      s.z = 63_000;
      s.speed = 10;
      s.lane = 2;
      s.laneFloat = 2;
      s.laneTarget = 2;
      s.traffic = [];
      s.hazards = [];
    });
    await page.waitForTimeout(350);
    const kiosk = await page.evaluate(() => ({
      status: window.__OMSK__.model.state.sideRequest?.status,
      served: window.__OMSK__.model.state.requestsServed,
    }));
    if (kiosk.status !== 'done' || kiosk.served !== 1) throw new Error('просьба у ларька не сработала');

    await page.click('#btn-pause');
    await page.waitForTimeout(250);
    const paused = await page.evaluate(() => document.getElementById('pause').classList.contains('is-open'));
    if (!paused) throw new Error('пауза не открылась');
    await page.click('#btn-resume');
    await page.waitForTimeout(250);

    const finishRun = async () => {
      await page.evaluate(() => {
        const app = window.__OMSK__;
        const s = app.model.state;
        s.phase = 'arrived';
        s.delivered = 22;
        s.totalWaiting = 24;
        s.money = 2140;
        s.condition = 78;
        s.reputation = 70;
        s.timeLeft = 72;
        s.runTime = 252;
        s.stopsServed = 6;
        s.perfectStops = 4;
        s.stopsMissed = 0;
        s.complaintList = [];
        s.leftBehind = 0;
        s.onboard = 0;
        s.onboardList = [];
        s.deliveredList = s.queues.flat().filter((p) => p.named).slice(0, 3);
        app.result();
      });
      await page.waitForTimeout(650);
    };

    await finishRun();
    const result = await page.evaluate(() => ({
      active: document.getElementById('screen-result').classList.contains('is-active'),
      kicker: document.getElementById('result-kicker').textContent,
      stars: [...document.querySelectorAll('#result-stars i')].filter((e) => e.classList.contains('is-on')).length,
      people: document.querySelectorAll('#result-people .paper__person').length,
      best: JSON.parse(localStorage.getItem('omsk347.save.v6') ?? '{}').bestScore,
      recent: JSON.parse(localStorage.getItem('omsk347.save.v6') ?? '{}').recentEvents ?? [],
      records: JSON.parse(localStorage.getItem('omsk347.save.v6') ?? '{}').records ?? [],
    }));
    if (!result.active || result.stars < 1) throw new Error('итоговый экран не открылся');
    if (result.people < 1) throw new Error('истории пассажиров не попали в газету');
    if (!result.kicker.includes('РЕЙС')) throw new Error('газета не в формате одного рейса');
    if (typeof result.best !== 'number' || result.best <= 0) throw new Error('рекорд не сохранился');
    if (!Array.isArray(result.recent) || result.recent.length === 0) throw new Error('память событий не записалась');
    if (!Array.isArray(result.records) || result.records.length === 0) throw new Error('архив рейсов не записался');

    // Архив лучших рейсов открывается из меню.
    await page.click('#btn-result-menu');
    await page.waitForTimeout(250);
    await page.click('#btn-records');
    await page.waitForTimeout(200);
    const archive = await page.evaluate(() => ({
      open: document.getElementById('modal-records').classList.contains('is-open'),
      rows: document.querySelectorAll('#records-list .record').length,
    }));
    if (!archive.open || archive.rows < 1) throw new Error('архив рейсов не открылся');
    await page.click('#modal-records [data-close="records"]');
    await page.waitForTimeout(150);

    // Новый рейс не должен повторять только что увиденные события.
    await page.click('#btn-start');
    await page.evaluate(() => window.__OMSK__.skipIntro());
    await page.waitForTimeout(400);
    const nextPlan = await page.evaluate(() => window.__OMSK__.model.state.eventPlan);
    const repeated = nextPlan.filter((id) => result.recent.includes(id));
    if (repeated.length > 1) throw new Error('новый рейс повторяет прошлые события');

    // Сохранение файлом: экспорт и импорт прогресса.
    await page.click('#btn-pause');
    await page.waitForTimeout(200);
    await page.click('#btn-quit');
    await page.waitForTimeout(500);
    await page.click('#btn-result-menu');
    await page.waitForTimeout(250);
    await page.click('#btn-settings');
    await page.waitForTimeout(200);
    await page.click('#btn-save-export');
    await page.waitForTimeout(250);
    const exported = await page.evaluate(() => document.getElementById('save-status')?.textContent ?? '');
    if (!exported.includes('скачан')) throw new Error('экспорт сохранения не сработал');

    const imported = {
      version: 4,
      bestScore: 4321,
      bestStars: 2,
      bestDelivered: 10,
      bestMoney: 100,
      runs: 5,
      wins: 4,
      installed: false,
      recentEvents: ['taxi'],
      settings: { music: true, sfx: true, calm: false, eventTimer: true },
    };
    page.once('dialog', (dialog) => void dialog.accept());
    await page.setInputFiles('#save-import', {
      name: 'omsk-save.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ app: 'omsk347', kind: 'save', save: imported })),
    });
    await page.waitForFunction(
      () => document.getElementById('save-status')?.textContent === 'Прогресс загружен.',
      null,
      { timeout: 4000 },
    );
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('omsk347.save.v6') ?? '{}'));
    if (stored.bestScore !== 4321 || stored.recentEvents?.[0] !== 'taxi') {
      throw new Error('импорт сохранения не записал прогресс');
    }
    await page.click('#modal-settings [data-close="settings"]');
    await page.waitForTimeout(200);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__OMSK_READY__ === true, null, { timeout: 20000 });
    const importedUi = await page.evaluate(() => document.getElementById('menu-best')?.textContent ?? '');
    if (!/4\s321/.test(importedUi)) throw new Error('импортированный прогресс не пережил reload');

    // Второй вечер: выбор маршрута, билет, модель и события.
    await page.click('.route-chip[data-route="night-amur"]');
    await page.waitForTimeout(200);
    const nightTicket = await page.evaluate(() => ({
      rows: document.querySelectorAll('#ticket-stops li').length,
      first: document.querySelector('#ticket-stops li span')?.textContent,
      chip: document.querySelector('[data-route="night-amur"]')?.classList.contains('is-on'),
    }));
    if (nightTicket.rows !== 6 || nightTicket.first !== 'Амур' || !nightTicket.chip) {
      throw new Error('билет ночного маршрута не перестроился');
    }
    await page.click('#btn-start');
    await page.evaluate(() => window.__OMSK__.skipIntro());
    await page.waitForTimeout(500);
    const night = await page.evaluate(() => {
      const state = window.__OMSK__.model.state;
      return {
        route: window.__OMSK__.model.route.id,
        stops: window.__OMSK__.model.route.stops.length,
        weather: state.weather,
        plan: state.eventPlan,
        dots: document.querySelectorAll('.hud__stop').length,
      };
    });
    if (night.route !== 'night-amur' || night.stops !== 6 || night.dots !== 6) {
      throw new Error('ночной маршрут не запустился');
    }
    if (!night.plan.every((id) => !['gates', 'tire'].includes(id))) {
      throw new Error('на ночном маршруте остались чужие события');
    }
    await page.evaluate(() => {
      const app = window.__OMSK__;
      const s = app.model.state;
      s.phase = 'arrived';
      s.delivered = 18;
      s.totalWaiting = 24;
      s.money = 1980;
      s.condition = 74;
      s.reputation = 66;
      s.timeLeft = 55;
      s.runTime = 245;
      s.stopsServed = 6;
      s.perfectStops = 2;
      s.stopsMissed = 0;
      s.complaintList = [];
      s.leftBehind = 0;
      s.onboard = 0;
      s.onboardList = [];
      s.deliveredList = s.queues.flat().filter((p) => p.named).slice(0, 2);
      app.result();
    });
    await page.waitForTimeout(650);
    const seedBefore = await page.evaluate(() => window.__OMSK__.app.runSeed);
    await page.click('#btn-retry');
    await page.evaluate(() => window.__OMSK__.skipIntro());
    await page.waitForTimeout(400);
    const retry = await page.evaluate(() => ({
      seed: window.__OMSK__.model.state.seed,
      route: window.__OMSK__.model.route.id,
      before: window.__OMSK__.app.runSeed,
    }));
    if (retry.seed !== seedBefore || retry.route !== 'night-amur' || retry.before !== seedBefore) {
      throw new Error('повтор вечера не сохранил seed');
    }
    await page.click('#btn-pause');
    await page.waitForTimeout(200);
    await page.click('#btn-quit');
    await page.waitForTimeout(500);
    await page.click('#btn-result-menu');
    await page.waitForTimeout(250);
    await page.click('#btn-diary');
    await page.waitForTimeout(250);
    const diary = await page.evaluate(() => ({
      open: document.getElementById('modal-diary').classList.contains('is-open'),
      rows: document.querySelectorAll('#diary-list .diary__card').length,
      fine: document.getElementById('diary-fine')?.textContent ?? '',
    }));
    if (!diary.open || diary.rows < 8 || !diary.fine.includes('из 10')) {
      throw new Error('дневник пассажиров не открылся');
    }
    await page.click('#modal-diary [data-close="diary"]');
    await page.waitForTimeout(150);
    await page.click('#btn-records');
    await page.waitForTimeout(250);
    await page.click('#records-list .record');
    await page.waitForTimeout(250);
    const issue = await page.evaluate(() => ({
      open: document.getElementById('modal-issue').classList.contains('is-open'),
      title: document.getElementById('issue-title')?.textContent ?? '',
      stats: document.querySelectorAll('#issue-stats div').length,
    }));
    if (!issue.open || issue.title.length < 3 || issue.stats !== 4) {
      throw new Error('выпуск из подшивки не открылся');
    }
    await page.click('#modal-issue [data-close="issue"]');
    await page.waitForTimeout(150);

    const fps = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let n = 0;
          const t0 = performance.now();
          function frame(t) {
            n += 1;
            if (t - t0 < 2000) requestAnimationFrame(frame);
            else resolve(Math.round((n / (t - t0)) * 1000));
          }
          requestAnimationFrame(frame);
        }),
    );

    if (errors.length) throw new Error(`консоль: ${errors.join(' | ')}`);
    if (fps < 30) throw new Error(`низкий FPS: ${fps}`);
    console.log(`✅ ${name}: старт, посадка, событие, салон, итоги, новый план, сейв, ${fps} FPS, ошибок нет`);
  } catch (e) {
    failed += 1;
    console.error(`❌ ${name}: ${e instanceof Error ? e.message : e}`);
  } finally {
    await context.close();
    await browser.close();
  }
}

await run('Chromium desktop 1600×900', chromium, { width: 1600, height: 900 });
await run('Chromium mobile landscape 844×390', chromium, { width: 844, height: 390 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await run('Chromium mobile portrait 390×844', chromium, { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
try {
  await run('WebKit desktop 1440×810', webkit, { width: 1440, height: 810 });
} catch (e) {
  console.warn('WebKit пропущен:', e instanceof Error ? e.message : e);
}

if (failed) process.exitCode = 1;
