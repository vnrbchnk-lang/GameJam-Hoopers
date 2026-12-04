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
      return { phase: s.phase, z: s.z, screen: document.getElementById('screen-game').className };
    });
    if (started.phase !== 'driving' && started.phase !== 'countdown') throw new Error('игра не стартовала');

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

    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    const paused = await page.evaluate(() => document.getElementById('pause').classList.contains('is-open'));
    if (!paused) throw new Error('пауза не открылась');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);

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
    await page.waitForTimeout(600);
    const result = await page.evaluate(() => ({
      active: document.getElementById('screen-result').classList.contains('is-active'),
      stars: [...document.querySelectorAll('#result-stars i')].filter((e) => e.classList.contains('is-on')).length,
    }));
    if (!result.active || result.stars < 1) throw new Error('итоговый экран не открылся');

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
try {
  await run('WebKit desktop 1440×810', webkit, { width: 1440, height: 810 });
} catch (e) {
  console.warn('WebKit пропущен:', e instanceof Error ? e.message : e);
}

if (failed) process.exitCode = 1;
