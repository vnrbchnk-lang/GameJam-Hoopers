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
    await page.click('#btn-start');
    await page.waitForTimeout(700);
    const started = await page.evaluate(() => {
      const s = window.__OMSK__.model.state;
      const shift = window.__OMSK__.shift;
      return {
        phase: s.phase,
        z: s.z,
        screen: document.getElementById('screen-game').className,
        shiftRun: shift?.run,
      };
    });
    if (started.phase !== 'driving' && started.phase !== 'countdown') throw new Error('игра не стартовала');
    if (started.shiftRun !== 0) throw new Error('мета-смена не создалась');

    await page.evaluate(() => {
      const s = window.__OMSK__.model.state;
      s.z = 17_600;
      s.speed = 10;
      s.lane = 2;
      s.laneFloat = 2;
      s.laneTarget = 2;
      s.tutorialDone = true;
    });
    await page.waitForTimeout(2200);
    const boarded = await page.evaluate(() => {
      const s = window.__OMSK__.model.state;
      return { onboard: s.onboard, served: s.served[0], phase: s.phase };
    });
    if (!boarded.served || boarded.onboard <= 0) throw new Error('посадка не сработала');

    // Событие: подъезжаем к трамваю, карточка должна остановить рейс.
    await page.evaluate(() => {
      const s = window.__OMSK__.model.state;
      s.z = 24_000;
      s.speed = 50;
      s.lane = 1;
      s.laneFloat = 1;
      s.laneTarget = 1;
      s.tutorialDone = true;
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
    await page.click('#event-choices [data-choice="0"]');
    await page.waitForTimeout(250);
    const eventClosed = await page.evaluate(() => ({
      pending: window.__OMSK__.model.state.pendingEvent,
      done: window.__OMSK__.model.state.doneEvents.includes('tram'),
      phase: window.__OMSK__.model.state.phase,
    }));
    if (eventClosed.pending || !eventClosed.done) throw new Error('выбор в событии не применился');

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

    // Рейс 1 → автопарк. Покупаем ремонт и выезжаем во второй рейс.
    await finishRun();
    const garage1 = await page.evaluate(() => ({
      active: document.getElementById('screen-garage').classList.contains('is-active'),
      upgrades: document.querySelectorAll('#garage-upgrades .upgrade').length,
      run: window.__OMSK__.shift?.run,
      money: window.__OMSK__.shift?.money,
    }));
    if (!garage1.active || garage1.upgrades < 4) throw new Error('автопарк не открылся');
    if (garage1.run !== 1) throw new Error('смена не учла первый рейс');
    await page.click('#garage-upgrades .upgrade__buy:not([disabled])');
    await page.waitForTimeout(250);
    const repaired = await page.evaluate(() => window.__OMSK__.shift?.condition);
    if (typeof repaired !== 'number' || repaired < 78) throw new Error('покупка в автопарке не применилась');

    // Перезагрузка: активная смена и покупка должны пережить reload.
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__OMSK_READY__ === true, null, { timeout: 20000 });
    const resume = await page.evaluate(() => ({
      label: document.querySelector('#btn-start span')?.textContent,
      run: window.__OMSK__.shift?.run ?? null,
      saved: JSON.parse(localStorage.getItem('omsk347.save.v3') ?? '{}').activeShift?.run ?? null,
    }));
    if (resume.label !== 'Продолжить смену' || resume.saved !== 1) {
      throw new Error('активная смена не восстановилась');
    }
    await page.click('#btn-start');
    await page.waitForTimeout(900);
    const secondRun = await page.evaluate(() => ({
      screen: document.getElementById('screen-game').classList.contains('is-active'),
      run: window.__OMSK__.shift?.run,
      phase: window.__OMSK__.model.state.phase,
      condition: window.__OMSK__.shift?.condition,
    }));
    if (!secondRun.screen || secondRun.run !== 1) throw new Error('второй рейс не стартовал');

    // Рейс 2 → автопарк.
    await finishRun();
    const garage2 = await page.evaluate(() => ({
      active: document.getElementById('screen-garage').classList.contains('is-active'),
      run: window.__OMSK__.shift?.run,
    }));
    if (!garage2.active || garage2.run !== 2) throw new Error('второй рейс не закрылся');
    await page.click('#btn-drive');
    await page.waitForTimeout(800);

    // Рейс 3 → финальная газета и концовка.
    await finishRun();
    const result = await page.evaluate(() => ({
      active: document.getElementById('screen-result').classList.contains('is-active'),
      stars: [...document.querySelectorAll('#result-stars i')].filter((e) => e.classList.contains('is-on')).length,
      people: document.querySelectorAll('#result-people .paper__person').length,
      ended: window.__OMSK__.shift?.ended,
      ending: window.__OMSK__.shift?.ending,
      runs: window.__OMSK__.shift?.run,
    }));
    if (!result.active || result.stars < 1) throw new Error('итоговый экран не открылся');
    if (result.people < 1) throw new Error('истории пассажиров не попали в газету');
    if (!result.ended || result.runs !== 3) throw new Error('смена не завершилась после трёх рейсов');

    // Быстрый рейс: отдельный режим без мета-смены и своя газета.
    await page.click('#btn-result-menu');
    await page.waitForTimeout(250);
    await page.click('#btn-quick');
    await page.waitForTimeout(600);
    const quick = await page.evaluate(() => ({
      game: document.getElementById('screen-game').classList.contains('is-active'),
      shift: window.__OMSK__.shift,
      mode: window.__OMSK__.app.mode,
    }));
    if (!quick.game || quick.shift !== null || quick.mode !== 'quick') {
      throw new Error('быстрый рейс не стартовал отдельно от смены');
    }
    await page.click('#btn-pause');
    await page.waitForTimeout(200);
    await page.click('#btn-quit');
    await page.waitForTimeout(600);
    const quickResult = await page.evaluate(() => ({
      result: document.getElementById('screen-result').classList.contains('is-active'),
      kicker: document.getElementById('result-kicker').textContent,
    }));
    if (!quickResult.result || !quickResult.kicker.includes('РЕЙС')) {
      throw new Error('итоги быстрого рейса не открылись');
    }

    // Сохранение файлом: экспорт и импорт прогресса.
    await page.click('#btn-result-menu');
    await page.waitForTimeout(250);
    await page.click('#btn-settings');
    await page.waitForTimeout(200);
    await page.click('#btn-save-export');
    await page.waitForTimeout(250);
    const exported = await page.evaluate(() => document.getElementById('save-status')?.textContent ?? '');
    if (!exported.includes('скачан')) throw new Error('экспорт сохранения не сработал');

    const imported = {
      version: 3,
      bestScore: 4321,
      bestStars: 2,
      bestDelivered: 10,
      bestMoney: 100,
      runs: 5,
      completed: true,
      installed: false,
      bestShiftScore: 0,
      bestShiftStars: 0,
      shifts: 0,
      endings: ['legend'],
      activeShift: null,
      settings: { music: true, sfx: true, calm: false },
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
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('omsk347.save.v3') ?? '{}'));
    if (stored.bestScore !== 4321 || stored.endings?.[0] !== 'legend') {
      throw new Error('импорт сохранения не записал прогресс');
    }
    await page.click('#modal-settings [data-close="settings"]');
    await page.waitForTimeout(200);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__OMSK_READY__ === true, null, { timeout: 20000 });
    const importedUi = await page.evaluate(() => document.getElementById('menu-best')?.textContent ?? '');
    if (!/4\s321/.test(importedUi)) throw new Error('импортированный прогресс не пережил reload');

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
    console.log(`✅ ${name}: старт, посадка, пауза, итоги, ${fps} FPS, ошибок нет`);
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
