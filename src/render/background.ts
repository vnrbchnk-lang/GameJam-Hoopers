import type { DistrictId } from '../game/types';
import { hash2, makeRng } from '../utils/math';
import { PALETTES, rgba, type Palette } from './theme';
import { drawRoofCat } from './landmarks';

const ROAD_TOP = 548;
const FAR_BASE = 540;

function p(d: DistrictId): Palette {
  return PALETTES[d];
}

export interface WorldView {
  w: number;
  h: number;
  scroll: number;
  district: DistrictId;
  bridgeMix: number;
  time: number;
}

export function drawSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  district: DistrictId,
  bridgeMix: number,
  time: number,
  menu = false,
): void {
  const pal = p(district);
  const g = ctx.createLinearGradient(0, 0, 0, ROAD_TOP + 10);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(0.42, pal.skyMid);
  g.addColorStop(0.73, pal.skyLow);
  g.addColorStop(0.93, pal.horizon);
  g.addColorStop(1, mixHexLocal(pal.horizon, pal.snow, 0.14));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Звёзды на мосту.
  if (bridgeMix > 0.02) {
    const rng = makeRng(4242);
    ctx.save();
    ctx.globalAlpha = bridgeMix * 0.55;
    for (let i = 0; i < 60; i += 1) {
      const x = rng() * w;
      const y = rng() * 260;
      const s = rng() < 0.15 ? 1.6 : 0.9;
      ctx.fillStyle = i % 5 === 0 ? '#cfe7f2' : '#f6efe2';
      ctx.fillRect(x, y, s, s);
    }
    ctx.restore();
  }

  // Луна/солнце.
  const sx = w * (menu ? 0.68 : 0.74);
  const sy = 356;
  const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 190);
  glow.addColorStop(0, rgba(pal.sun, 0.4));
  glow.addColorStop(0.25, rgba(pal.sun, 0.18));
  glow.addColorStop(1, rgba(pal.sun, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 200, sy - 200, 400, 400);
  ctx.beginPath();
  ctx.arc(sx, sy, 42, 0, Math.PI * 2);
  ctx.fillStyle = rgba(pal.sun, 0.72);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx - 12, sy - 8, 42, 0, Math.PI * 2);
  ctx.fillStyle = rgba(pal.skyLow, 0.55);
  ctx.fill();

  // Облака.
  const cloudRng = makeRng(menu ? 77 : 78);
  ctx.save();
  for (let i = 0; i < 5; i += 1) {
    const cw = 220 + cloudRng() * 380;
    const cx = ((cloudRng() * 1.4 - 0.2) * w + time * (2 + i)) % (w + 500) - 120;
    const cy = 80 + cloudRng() * 210;
    const cg = ctx.createLinearGradient(cx, cy, cx, cy + 60);
    cg.addColorStop(0, rgba(pal.skyMid, 0.38));
    cg.addColorStop(1, rgba(pal.skyLow, 0.05));
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, 34 + i * 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Снежная дымка у горизонта.
  const haze = ctx.createLinearGradient(0, 390, 0, ROAD_TOP);
  haze.addColorStop(0, 'rgba(0,0,0,0)');
  haze.addColorStop(1, rgba(pal.snow, 0.08 + bridgeMix * 0.05));
  ctx.fillStyle = haze;
  ctx.fillRect(0, 390, w, ROAD_TOP - 390);
}

function mixHexLocal(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) + ((((pb >> 16) & 255) - ((pa >> 16) & 255)) * t));
  const g = Math.round(((pa >> 8) & 255) + ((((pb >> 8) & 255) - ((pa >> 8) & 255)) * t));
  const bl = Math.round((pa & 255) + (((pb & 255) - (pa & 255)) * t));
  return `rgb(${r},${g},${bl})`;
}

function litWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pal: Palette,
  seed: number,
  kind = 0,
): void {
  const roll = hash2(seed, 7);
  if (roll > 0.56) {
    ctx.fillStyle = 'rgba(14,20,28,0.66)';
    ctx.fillRect(x, y, w, h);
    return;
  }
  ctx.fillStyle =
    kind === 2 && roll < 0.08
      ? rgba(pal.windowAlt, 0.9)
      : roll > 0.28
        ? rgba(pal.window, 0.88)
        : rgba(pal.window, 0.38);
  ctx.fillRect(x, y, w, h);
  if (roll > 0.42) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, y, w * 0.28, h);
  }
}

function wallTone(pal: Palette, seed: number, district: DistrictId): string {
  const variants =
    district === 'left'
      ? ['#55504a', '#6a5146', '#4c5559', '#7a5a42', '#5d4a48']
      : ['#9a4c3d', '#a87945', '#6c5a4c', '#59686c', '#8a5b47', '#7f6a4e'];
  return mixHexLocal(pal.near, variants[Math.floor(hash2(seed, 3) * variants.length)], 0.62);
}

function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  w: number,
  h: number,
  pal: Palette,
  seed: number,
): void {
  const rng = makeRng(seed);
  const top = base - h;
  ctx.fillStyle = mixHexLocal(wallTone(pal, seed, 'center'), '#363b43', 0.35);
  ctx.fillRect(x, top, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(x + w - 6, top, 6, h);
  // Швы панелей.
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 1;
  for (let fy = top + 26; fy < base; fy += 52) {
    ctx.beginPath();
    ctx.moveTo(x, fy);
    ctx.lineTo(x + w, fy);
    ctx.stroke();
  }
  const cols = Math.max(2, Math.floor((w - 34) / 56));
  const rows = Math.max(3, Math.floor((h - 74) / 47));
  const pad = 22;
  const cw = (w - pad * 2) / cols;
  const rh = (h - 72) / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const wx = x + pad + c * cw + cw * 0.19;
      const wy = top + 20 + r * rh;
      const ww = Math.min(27, cw * 0.56);
      litWindow(ctx, wx, wy, ww, Math.min(29, rh * 0.55), pal, seed + r * 13 + c * 5, r);
      // Балкон.
      if (r % 3 === 1) {
        ctx.fillStyle = 'rgba(20,24,28,0.22)';
        ctx.fillRect(wx - 5, wy + 31, ww + 10, 3);
        ctx.strokeStyle = 'rgba(220,225,225,0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(wx - 5, wy + 34);
        ctx.lineTo(wx - 5, wy + 42);
        ctx.lineTo(wx + ww + 5, wy + 42);
        ctx.lineTo(wx + ww + 5, wy + 34);
        ctx.stroke();
      }
    }
  }
  // Крыша и снег.
  ctx.fillStyle = '#242a33';
  ctx.fillRect(x - 3, top - 12, w + 6, 14);
  ctx.fillStyle = pal.snow;
  ctx.beginPath();
  ctx.moveTo(x - 4, top - 12);
  ctx.quadraticCurveTo(x + w * 0.4, top - 20, x + w + 4, top - 11);
  ctx.lineTo(x + w + 4, top - 7);
  ctx.quadraticCurveTo(x + w * 0.5, top - 14, x - 4, top - 7);
  ctx.closePath();
  ctx.fill();
  // Вход.
  ctx.fillStyle = 'rgba(20,24,28,0.55)';
  ctx.fillRect(x + 14, base - 42, 34, 42);
  ctx.fillStyle = 'rgba(255,196,107,0.28)';
  ctx.fillRect(x + 18, base - 38, 26, 34);
  // Номер.
  ctx.fillStyle = 'rgba(246,239,223,0.45)';
  ctx.font = '700 9px Onest, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${2 + Math.floor(rng() * 80)}`, x + w * 0.5, top + 13);
  void rng;
}

function drawBrick(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  w: number,
  h: number,
  pal: Palette,
  seed: number,
): void {
  const rng = makeRng(seed);
  const top = base - h;
  ctx.fillStyle = wallTone(pal, seed, 'center');
  ctx.fillRect(x, top, w, h);
  // Кирпичная фактура.
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let by = top + 7; by < base; by += 9) ctx.fillRect(x, by, w, 1);
  for (let bx = x + 11; bx < x + w; bx += 23) {
    for (let by = top + 7 + ((bx / 23) % 2) * 4; by < base; by += 9) {
      ctx.fillRect(bx, by, 9, 1);
    }
  }
  // Окна с арками.
  const cols = Math.max(2, Math.floor((w - 40) / 66));
  const rows = Math.max(2, Math.floor((h - 88) / 51));
  const pad = 24;
  const cw = (w - pad * 2) / cols;
  const rh = (h - 84) / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const wx = x + pad + c * cw + cw * 0.24;
      const wy = top + 24 + r * rh;
      const ww = Math.min(32, cw * 0.52);
      const wh = Math.min(38, rh * 0.56);
      ctx.fillStyle = 'rgba(20,22,26,0.55)';
      ctx.fillRect(wx - 3, wy - 4, ww + 6, wh + 7);
      ctx.beginPath();
      ctx.arc(wx + ww / 2, wy - 2, ww / 2 + 2, Math.PI, 0);
      ctx.fill();
      litWindow(ctx, wx, wy, ww, wh, pal, seed + r * 31 + c * 11, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(wx - 3, wy + wh + 2, ww + 6, 2);
      // Подоконник со снегом.
      ctx.fillStyle = 'rgba(246,241,232,0.35)';
      ctx.fillRect(wx - 3, wy + wh + 1, ww + 6, 1);
    }
  }
  // Карниз.
  ctx.fillStyle = '#2d2525';
  ctx.fillRect(x - 4, top - 16, w + 8, 18);
  ctx.fillStyle = 'rgba(246,241,232,0.9)';
  ctx.fillRect(x - 4, top - 19, w + 8, 5);
  // Водосточные трубы.
  ctx.fillStyle = '#3a2a28';
  ctx.fillRect(x + 8, top, 4, h);
  ctx.fillRect(x + w - 12, top, 4, h);
  // Трубы.
  if (rng() > 0.6) {
    ctx.fillStyle = '#3a2a28';
    ctx.fillRect(x + w * 0.76, top - 52, 12, 40);
    ctx.fillStyle = pal.snow;
    ctx.fillRect(x + w * 0.76 - 1, top - 53, 14, 4);
  }
  // Первый этаж: дверь и вывеска.
  ctx.fillStyle = 'rgba(24,26,30,0.55)';
  ctx.fillRect(x + 20, base - 50, 38, 50);
  ctx.fillStyle = 'rgba(255,196,107,0.32)';
  ctx.fillRect(x + 25, base - 44, 28, 38);
  if (rng() > 0.35) {
    const label = ['АПТЕКА', 'ЧАЙ', 'БУЛОЧНАЯ', 'РЕМОНТ', 'КНИГИ', 'ОМСК', 'ЛЮБИНСКИЙ', 'ИРТЫШ', 'ОМСКШИНА'][Math.floor(rng() * 9)];
    drawSign(ctx, label, x + w * 0.58, base - 68, Math.min(w * 0.5, 160), 25, '#171c22', pal.lamp);
  }
}

function drawWood(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  w: number,
  h: number,
  pal: Palette,
  seed: number,
): void {
  const rng = makeRng(seed);
  const top = base - h;
  ctx.fillStyle = mixHexLocal('#6b4b36', '#8a6a4b', hash2(seed, 9) * 0.5);
  ctx.fillRect(x, top, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  for (let by = top; by < base; by += 9) ctx.fillRect(x, by, w, 1);
  const cols = 2 + (rng() > 0.5 ? 1 : 0);
  const rows = Math.max(2, Math.floor((h - 76) / 58));
  const cw = (w - 40) / cols;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const ww = Math.min(46, cw * 0.55);
      const wh = Math.min(42, (h - 70) / rows * 0.55);
      const wx = x + 20 + c * cw + (cw - ww) / 2;
      const wy = top + 22 + r * ((h - 70) / rows);
      ctx.fillStyle = '#e7dcc8';
      ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      litWindow(ctx, wx, wy, ww, wh, pal, seed + r * 17 + c * 5, 1);
      ctx.strokeStyle = 'rgba(255,240,210,0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx - 4, wy - 4, ww + 8, wh + 8);
      ctx.beginPath();
      ctx.moveTo(wx - 5, wy - 5);
      ctx.lineTo(wx + ww / 2, wy - 18);
      ctx.lineTo(wx + ww + 5, wy - 5);
      ctx.stroke();
      // Ставни.
      ctx.fillStyle = 'rgba(70,90,80,0.55)';
      ctx.fillRect(wx - 12, wy - 2, 7, wh + 4);
      ctx.fillRect(wx + ww + 5, wy - 2, 7, wh + 4);
    }
  }
  // Крыша.
  ctx.fillStyle = '#2f2723';
  ctx.beginPath();
  ctx.moveTo(x - 8, top + 6);
  ctx.lineTo(x + w / 2, top - 34);
  ctx.lineTo(x + w + 8, top + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = pal.snow;
  ctx.beginPath();
  ctx.moveTo(x - 8, top + 6);
  ctx.lineTo(x + w / 2, top - 34);
  ctx.lineTo(x + w / 2, top - 29);
  ctx.lineTo(x - 2, top + 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + w + 8, top + 6);
  ctx.lineTo(x + w / 2, top - 34);
  ctx.lineTo(x + w / 2, top - 29);
  ctx.lineTo(x + w + 2, top + 2);
  ctx.closePath();
  ctx.fill();
  // Труба и дым.
  if (rng() > 0.4) {
    ctx.fillStyle = '#4a3328';
    ctx.fillRect(x + w * 0.7, top - 62, 14, 50);
    ctx.fillStyle = pal.snow;
    ctx.fillRect(x + w * 0.7 - 1, top - 63, 16, 4);
    ctx.fillStyle = 'rgba(220,220,220,0.08)';
    for (let s = 0; s < 3; s += 1) {
      ctx.beginPath();
      ctx.arc(x + w * 0.7 + 12 + s * 8, top - 78 - s * 12, 11 + s * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Крыльцо.
  ctx.fillStyle = '#4a3528';
  ctx.fillRect(x + 20, base - 26, 54, 26);
  ctx.fillStyle = 'rgba(255,196,107,0.25)';
  ctx.fillRect(x + 26, base - 22, 42, 20);
}

function drawShop(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  w: number,
  h: number,
  pal: Palette,
  seed: number,
): void {
  const rng = makeRng(seed);
  const top = base - h;
  ctx.fillStyle = wallTone(pal, seed, 'center');
  ctx.fillRect(x, top, w, h);
  const rows = Math.max(1, Math.floor((h - 118) / 48));
  for (let r = 0; r < rows; r += 1) {
    const cols = Math.max(2, Math.floor((w - 34) / 58));
    for (let c = 0; c < cols; c += 1) {
      const wx = x + 20 + c * ((w - 40) / cols) + 8;
      const wy = top + 18 + r * 48;
      litWindow(ctx, wx, wy, 24, 28, pal, seed + r * 21 + c * 3, 1);
    }
  }
  // Витрина.
  const gy = base - 82;
  ctx.fillStyle = 'rgba(255,196,107,0.18)';
  ctx.fillRect(x + 8, gy, w - 16, 58);
  ctx.fillStyle = 'rgba(255,220,160,0.6)';
  ctx.fillRect(x + 14, gy + 9, w - 28, 31);
  ctx.fillStyle = 'rgba(20,25,30,0.78)';
  for (let i = 0; i < 5; i += 1) {
    ctx.fillRect(x + 20 + i * ((w - 40) / 5), gy + 17, 8 + (i % 2) * 6, 25);
  }
  // Товары/люди в витрине.
  ctx.fillStyle = 'rgba(180,80,60,0.45)';
  ctx.beginPath();
  ctx.arc(x + w * 0.32, gy + 24, 6, 0, Math.PI * 2);
  ctx.fill();
  const labels = ['ПЕЛЬМЕНИ', 'ШАУРМА', 'ЦВЕТЫ', 'КОФЕ', 'МОРОЖЕНОЕ', 'ХЛЕБ', 'РЕМОНТ', 'СИБИРЬ', 'ЧАЙ', 'КНИГИ'];
  drawSign(
    ctx,
    labels[Math.floor(rng() * labels.length)],
    x + w * 0.5,
    top + h * 0.29,
    Math.min(w * 0.65, 188),
    26,
    '#161c23',
    pal.lamp,
  );
  // Навес.
  ctx.fillStyle = pal.accent;
  ctx.fillRect(x + 4, gy - 10, w - 8, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let i = 0; i < 8; i += 1) ctx.fillRect(x + 8 + i * ((w - 16) / 8), gy - 10, 8, 10);
  // Крыша.
  ctx.fillStyle = '#2b2524';
  ctx.fillRect(x - 3, top - 15, w + 6, 17);
  ctx.fillStyle = pal.snow;
  ctx.fillRect(x - 3, top - 18, w + 6, 5);
  // Лампа у входа.
  ctx.fillStyle = pal.lamp;
  ctx.beginPath();
  ctx.arc(x + w - 26, gy - 18, 3, 0, Math.PI * 2);
  ctx.fill();
}

export function drawFactory(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  w: number,
  h: number,
  pal: Palette,
  seed: number,
): void {
  const rng = makeRng(seed);
  const top = base - h;
  ctx.fillStyle = mixHexLocal(pal.mid, '#542e29', 0.28);
  ctx.fillRect(x, top, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(x + w * 0.7, top, w * 0.3, h);
  // Высокие окна.
  const cols = Math.max(4, Math.floor((w - 28) / 56));
  for (let c = 0; c < cols; c += 1) {
    const wx = x + 14 + c * ((w - 28) / cols);
    for (let r = 0; r < 3; r += 1) {
      litWindow(ctx, wx, top + 24 + r * 48, 26, 34, pal, seed + c * 9 + r * 4, 2);
    }
  }
  // Трубы.
  const chimneys = rng() > 0.5 ? 2 : 1;
  for (let i = 0; i < chimneys; i += 1) {
    const cx = x + w * (0.24 + i * 0.42);
    ctx.fillStyle = '#5e3a31';
    ctx.fillRect(cx, top - 170 - i * 30, 26, 180 + i * 30);
    ctx.fillStyle = '#242a30';
    ctx.fillRect(cx - 3, top - 176 - i * 30, 32, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let s = 0; s < 3; s += 1) {
      ctx.beginPath();
      ctx.arc(cx + 40 + s * 18, top - 190 - i * 30 - s * 14, 14 + s * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#242a30';
  ctx.fillRect(x - 4, top - 10, w + 8, 12);
  ctx.fillStyle = pal.snow;
  ctx.fillRect(x - 4, top - 13, w + 8, 4);
  // Знак.
  drawSign(ctx, 'ТЭЦ', x + w * 0.5, top + 30, 80, 24, 'rgba(20,24,29,0.85)', pal.lamp);
}

export function drawTheater(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  w: number,
  h: number,
  pal: Palette,
  seed: number,
  showSign = true,
): void {
  const top = base - h;
  ctx.fillStyle = '#6d3a32';
  ctx.fillRect(x, top, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(x, top, w, 10);
  // Колонны.
  const cols = 6;
  const colW = 28;
  const colGap = (w - 100) / (cols - 1);
  for (let i = 0; i < cols; i += 1) {
    const cx = x + 50 + i * colGap - colW / 2;
    ctx.fillStyle = '#d8c8ae';
    ctx.fillRect(cx, top + h * 0.32, colW, h * 0.5);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(cx + colW - 6, top + h * 0.32, 6, h * 0.5);
    ctx.fillStyle = '#b8a589';
    ctx.fillRect(cx - 4, top + h * 0.3, colW + 8, 8);
    ctx.fillRect(cx - 4, top + h * 0.81, colW + 8, 8);
  }
  // Фронтон.
  ctx.fillStyle = '#e0d2bb';
  ctx.beginPath();
  ctx.moveTo(x + 20, top + h * 0.3);
  ctx.lineTo(x + w / 2, top + 10);
  ctx.lineTo(x + w - 20, top + h * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6d3a32';
  ctx.beginPath();
  ctx.moveTo(x + w / 2 - 40, top + 44);
  ctx.lineTo(x + w / 2, top + 22);
  ctx.lineTo(x + w / 2 + 40, top + 44);
  ctx.closePath();
  ctx.fill();
  // Окна/двери.
  ctx.fillStyle = 'rgba(255,196,107,0.5)';
  for (let i = 0; i < 4; i += 1) {
    ctx.fillRect(x + 80 + i * (w - 160) / 4, top + h * 0.55, 42, 34);
  }
  if (showSign) drawSign(ctx, 'ДРАМТЕАТР', x + w / 2, top + h * 0.37, 260, 34, '#171b22', pal.lamp);
  // Снег.
  ctx.fillStyle = pal.snow;
  ctx.beginPath();
  ctx.moveTo(x + 18, top + h * 0.3);
  ctx.lineTo(x + w / 2, top + 8);
  ctx.lineTo(x + w - 18, top + h * 0.3);
  ctx.lineTo(x + w - 18, top + h * 0.3 + 5);
  ctx.lineTo(x + 18, top + h * 0.3 + 5);
  ctx.closePath();
  ctx.fill();
  void seed;
}

export function drawSign(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  w: number,
  h: number,
  bg: string,
  fg: string,
): void {
  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - w / 2 + 2, cy - h / 2 + 2, w - 4, h - 4);
  ctx.fillStyle = fg;
  ctx.font = `800 ${Math.min(13, h * 0.52)}px Onest, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
  ctx.restore();
}

export function drawFarCity(
  ctx: CanvasRenderingContext2D,
  w: number,
  scroll: number,
  district: DistrictId,
  bridgeMix: number,
  time: number,
): void {
  const pal = p(district);
  const factor = 0.055;
  const off = scroll * factor;
  const base = FAR_BASE - bridgeMix * 74;
  const slotW = 250;
  const start = Math.floor((off - 300) / slotW);
  const end = Math.floor((off + w + 300) / slotW);
  for (let i = start; i <= end; i += 1) {
    const rng = makeRng((i + 1000) * 9176 + 13);
    const x = i * slotW - off;
    const bw = 140 + rng() * 120;
    const bh = 55 + rng() * (district === 'left' ? 145 : 115);
    const top = base - bh;
    ctx.fillStyle = pal.far;
    ctx.fillRect(x, top, bw, bh);
    // Дальние окна.
    const rows = Math.floor(bh / 22);
    for (let r = 1; r < rows; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        if (hash2(i * 77 + r, c * 13) > (bridgeMix > 0.5 ? 0.5 : 0.68)) {
          ctx.fillStyle = rgba(pal.farLit, 0.5 + hash2(i + r, c) * 0.4);
          ctx.fillRect(x + 12 + c * (bw - 24) / 4, top + r * 22, 7, 3);
        }
      }
    }
    ctx.fillStyle = pal.snow;
    ctx.fillRect(x - 2, top - 4, bw + 4, 3);
    if (rng() > 0.72) {
      // Антенна.
      ctx.strokeStyle = 'rgba(180,195,205,0.36)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + bw * 0.7, top);
      ctx.lineTo(x + bw * 0.7, top - 28 - rng() * 30);
      ctx.stroke();
    }
    if (district === 'center' && rng() > 0.78) {
      // Купол.
      ctx.fillStyle = pal.far;
      ctx.beginPath();
      ctx.arc(x + bw / 2, top, 28, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(210,180,130,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + bw / 2, top - 28);
      ctx.lineTo(x + bw / 2, top - 46);
      ctx.lineTo(x + bw / 2 - 8, top - 38);
      ctx.moveTo(x + bw / 2, top - 46);
      ctx.lineTo(x + bw / 2 + 8, top - 38);
      ctx.stroke();
    }
    if (district === 'left' && rng() > 0.55) {
      // Дым.
      const sx = x + bw * 0.3;
      ctx.fillStyle = 'rgba(220,220,210,0.08)';
      for (let s = 0; s < 3; s += 1) {
        ctx.beginPath();
        ctx.arc(sx + s * 15 + Math.sin(time * 0.2 + i) * 6, top - 30 - s * 18, 12 + s * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function drawMidCity(
  ctx: CanvasRenderingContext2D,
  w: number,
  scroll: number,
  district: DistrictId,
  bridgeMix: number,
  time: number,
): void {
  if (bridgeMix > 0.55) {
    // Дальний берег на мосту.
    drawFarCity(ctx, w, scroll, district, bridgeMix, time);
    return;
  }
  const pal = p(district);
  const factor = 0.19;
  const off = scroll * factor;
  const slotW = 430;
  const start = Math.floor((off - 500) / slotW);
  const end = Math.floor((off + w + 500) / slotW);
  for (let i = start; i <= end; i += 1) {
    const rng = makeRng(i * 3331 + 77);
    const x = i * slotW - off;
    const bw = 250 + rng() * 110;
    const bh = 145 + rng() * 195;
    const kind = rng();
    if (kind < 0.36) drawPanel(ctx, x, FAR_BASE, bw, bh, pal, i * 19 + 7);
    else if (kind < 0.66) drawBrick(ctx, x, FAR_BASE, bw, bh, pal, i * 23 + 9);
    else if (kind < 0.82) drawShop(ctx, x, FAR_BASE, bw, bh * 0.8, pal, i * 29 + 11);
    else drawWood(ctx, x, FAR_BASE, bw, bh * 0.7, pal, i * 31 + 13);
    // Двор, деревья.
    if (rng() > 0.62) {
      const tx = x + bw + 22;
      drawTree(ctx, tx, FAR_BASE, 26 + rng() * 16, pal, i);
    }
    if (hash2(i, 71) > 0.87) {
      drawRoofCat(ctx, x + bw * 0.35, FAR_BASE - bh - 1, 1.05);
    }
    // Фонарь.
    if (rng() > 0.55) {
      drawLamp(ctx, x + bw + 60, FAR_BASE, 0.55, pal, time, false);
    }
  }
}

export function drawNearCity(
  ctx: CanvasRenderingContext2D,
  w: number,
  scroll: number,
  district: DistrictId,
  bridgeMix: number,
  time: number,
): void {
  if (bridgeMix > 0.18) return;
  const pal = p(district);
  const factor = 0.52;
  const off = scroll * factor;
  const slotW = 500;
  const start = Math.floor((off - 600) / slotW);
  const end = Math.floor((off + w + 600) / slotW);
  for (let i = start; i <= end; i += 1) {
    const rng = makeRng(i * 8191 + 5);
    const x = i * slotW - off;
    const bw = 330 + rng() * 170;
    const bh = 235 + rng() * 205;
    const kind = rng();
    if (district === 'left') {
      if (kind < 0.42) drawFactory(ctx, x, ROAD_TOP + 4, bw, bh, pal, i * 41 + 3);
      else if (kind < 0.74) drawPanel(ctx, x, ROAD_TOP + 4, bw, bh, pal, i * 43 + 5);
      else drawShop(ctx, x, ROAD_TOP + 4, bw, bh * 0.85, pal, i * 47 + 7);
    } else if (kind < 0.33) drawBrick(ctx, x, ROAD_TOP + 4, bw, bh, pal, i * 37 + 3);
    else if (kind < 0.55) drawShop(ctx, x, ROAD_TOP + 4, bw, bh * 0.9, pal, i * 53 + 5);
    else if (kind < 0.75) drawPanel(ctx, x, ROAD_TOP + 4, bw, bh, pal, i * 59 + 7);
    else drawWood(ctx, x, ROAD_TOP + 4, bw, bh * 0.8, pal, i * 61 + 9);
    // Тёплый свет с улицы на первом этаже.
    const wash = ctx.createLinearGradient(0, ROAD_TOP - 130, 0, ROAD_TOP + 4);
    wash.addColorStop(0, 'rgba(255,196,107,0)');
    wash.addColorStop(1, 'rgba(255,196,107,0.07)');
    ctx.fillStyle = wash;
    ctx.fillRect(x, ROAD_TOP - 130, bw, 134);
    // Дерево у дома.
    if (rng() > 0.58) drawTree(ctx, x + bw + 18, ROAD_TOP + 4, 34 + rng() * 24, pal, i * 3);
    if (hash2(i, 97) > 0.84) {
      drawRoofCat(ctx, x + bw * 0.4, ROAD_TOP + 4 - bh - 1, 1.2);
    }
  }
}

function drawTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  size: number,
  pal: Palette,
  seed: number,
): void {
  const rng = makeRng(seed * 13 + 1);
  ctx.strokeStyle = '#3b2e27';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, base);
  ctx.lineTo(x + 2, base - size);
  ctx.stroke();
  ctx.fillStyle = 'rgba(30,45,42,0.55)';
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(x + (rng() - 0.5) * size, base - size - i * 8, size * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = pal.snow;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(x - size * 0.15 + i * 9, base - size + 4 + i * 10, size * 0.18, 0, Math.PI);
    ctx.fill();
  }
}

export function drawLamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  scale: number,
  pal: Palette,
  time: number,
  near = true,
): void {
  const h = 175 * scale;
  ctx.strokeStyle = near ? '#2b3038' : 'rgba(40,45,52,0.7)';
  ctx.lineWidth = 3 * scale;
  ctx.beginPath();
  ctx.moveTo(x, base);
  ctx.lineTo(x, base - h);
  ctx.quadraticCurveTo(x, base - h - 14 * scale, x + 22 * scale, base - h - 14 * scale);
  ctx.stroke();
  const lx = x + 24 * scale;
  const ly = base - h - 12 * scale;
  const flicker = 0.92 + Math.sin(time * 3 + x) * 0.05 + Math.sin(time * 7.3 + x) * 0.02;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 70 * scale);
  glow.addColorStop(0, rgba(pal.lamp, 0.34 * flicker));
  glow.addColorStop(0.25, rgba(pal.lamp, 0.13 * flicker));
  glow.addColorStop(1, rgba(pal.lamp, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(lx - 80 * scale, ly - 80 * scale, 160 * scale, 160 * scale);
  ctx.fillStyle = pal.lamp;
  ctx.beginPath();
  ctx.ellipse(lx, ly, 5 * scale, 3 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawTrolleyWires(
  ctx: CanvasRenderingContext2D,
  w: number,
  scroll: number,
  pal: Palette,
  bridgeMix: number,
): void {
  if (bridgeMix > 0.5) return;
  const factor = 0.58;
  const off = scroll * factor;
  ctx.save();
  ctx.strokeStyle = 'rgba(160,175,185,0.18)';
  ctx.lineWidth = 1;
  for (const baseY of [360, 402]) {
    ctx.beginPath();
    for (let x = -20; x <= w + 20; x += 20) {
      const sag = Math.sin((x + off) * 0.004) * 5;
      if (x === -20) ctx.moveTo(x, baseY + sag);
      else ctx.lineTo(x, baseY + sag);
    }
    ctx.stroke();
  }
  // Птицы на проводах — маленькая городская пасхалка.
  for (let i = 0; i < 5; i += 1) {
    const bx = ((i * 277 + off * 0.3) % (w + 120)) - 60;
    const by = 360 + Math.sin((bx + off) * 0.004) * 5 - 3;
    ctx.fillStyle = 'rgba(22,28,34,0.72)';
    ctx.beginPath();
    ctx.ellipse(bx, by, 2.6, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx + 2.4, by - 1.2, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Опоры.
  const poleGap = 620;
  const start = Math.floor((off - 100) / poleGap);
  const end = Math.floor((off + w + 100) / poleGap);
  for (let i = start; i <= end; i += 1) {
    const x = i * poleGap - off;
    ctx.strokeStyle = 'rgba(35,42,48,0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, 548);
    ctx.lineTo(x, 280);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 16, 360);
    ctx.lineTo(x + 16, 360);
    ctx.moveTo(x - 16, 402);
    ctx.lineTo(x + 16, 402);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRiver(
  ctx: CanvasRenderingContext2D,
  w: number,
  scroll: number,
  pal: Palette,
  mix: number,
  time: number,
): void {
  if (mix <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = mix;
  const top = 452;
  const bottom = ROAD_TOP + 6;
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, '#142a3b');
  g.addColorStop(0.55, '#1d3f55');
  g.addColorStop(1, '#0d1b27');
  ctx.fillStyle = g;
  ctx.fillRect(0, top, w, bottom - top);
  // Блик солнца.
  const sunX = w * 0.72;
  const sg = ctx.createLinearGradient(sunX, top, sunX, bottom);
  sg.addColorStop(0, rgba(pal.sun, 0.32));
  sg.addColorStop(1, rgba(pal.sun, 0));
  ctx.fillStyle = sg;
  ctx.fillRect(sunX - 70, top, 140, bottom - top);
  // Волны.
  ctx.strokeStyle = 'rgba(190,225,240,0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i += 1) {
    const y = top + 8 + i * 8;
    const off = (scroll * 0.04 + i * 37) % 300;
    ctx.beginPath();
    for (let x = -300; x < w + 300; x += 30) {
      const yy = y + Math.sin((x + off) * 0.018 + time * 0.7 + i) * 1.6;
      if (x === -300) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Льдины.
  const rng = makeRng(913);
  for (let i = 0; i < 16; i += 1) {
    const x = ((rng() * w + scroll * (0.04 + rng() * 0.03)) % (w + 300)) - 150;
    const y = top + 10 + rng() * (bottom - top - 20);
    ctx.fillStyle = rgba(pal.ice, 0.14 + rng() * 0.12);
    ctx.beginPath();
    ctx.ellipse(x, y, 20 + rng() * 34, 2 + rng() * 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawBridge(
  ctx: CanvasRenderingContext2D,
  w: number,
  scroll: number,
  pal: Palette,
  mix: number,
  time: number,
): void {
  if (mix <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = mix;
  // Пилоны плывут медленнее дороги, но всегда есть в кадре.
  const spacing = 760;
  const off = (scroll * 0.32) % spacing;
  for (let i = -1; i < Math.ceil(w / spacing) + 2; i += 1) {
    const x = i * spacing - off;
    const tall = 470;
    // Наклонные стойки.
    ctx.strokeStyle = 'rgba(52,68,80,0.95)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x - 26, 540);
    ctx.lineTo(x - 12, 540 - tall);
    ctx.moveTo(x + 26, 540);
    ctx.lineTo(x + 12, 540 - tall);
    ctx.stroke();
    // Перекладины.
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 18, 540 - tall * 0.72);
    ctx.lineTo(x + 18, 540 - tall * 0.72);
    ctx.moveTo(x - 15, 540 - tall * 0.5);
    ctx.lineTo(x + 15, 540 - tall * 0.5);
    ctx.stroke();
    // Ванты.
    ctx.strokeStyle = 'rgba(175,200,215,0.26)';
    ctx.lineWidth = 1.1;
    for (let k = 0; k < 7; k += 1) {
      const ty = 540 - tall + 50 + k * 62;
      const spread = 120 + k * 74;
      ctx.beginPath();
      ctx.moveTo(x - 11 + k * 2, ty);
      ctx.lineTo(x - spread, 540);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 11 - k * 2, ty);
      ctx.lineTo(x + spread, 540);
      ctx.stroke();
    }
    // Огонёк.
    const blink = 0.55 + Math.sin(time * 2.2 + i) * 0.35;
    ctx.fillStyle = `rgba(255,80,60,${blink})`;
    ctx.beginPath();
    ctx.arc(x, 540 - tall - 2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    const glow = ctx.createRadialGradient(x, 540 - tall - 2, 1, x, 540 - tall - 2, 18);
    glow.addColorStop(0, `rgba(255,80,60,${blink * 0.35})`);
    glow.addColorStop(1, 'rgba(255,80,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 20, 540 - tall - 22, 40, 40);
  }
  // Перила верхнего края.
  ctx.fillStyle = '#3e4c56';
  ctx.fillRect(0, 532, w, 9);
  ctx.fillStyle = 'rgba(236,244,248,0.8)';
  ctx.fillRect(0, 529, w, 4);
  ctx.fillStyle = 'rgba(210,225,232,0.55)';
  for (let x = -((scroll * 0.9) % 64); x < w; x += 64) {
    ctx.fillRect(x, 521, 3, 20);
  }
  // Нижний край моста — парапет у тротуара.
  ctx.fillStyle = '#3e4c56';
  ctx.fillRect(0, 808, w, 10);
  ctx.fillStyle = 'rgba(231,239,244,0.75)';
  ctx.fillRect(0, 804, w, 5);
  ctx.fillStyle = 'rgba(210,225,232,0.5)';
  for (let x = -((scroll * 0.95) % 64); x < w; x += 64) {
    ctx.fillRect(x, 798, 3, 16);
  }
  // Фонари на мосту.
  for (let x = -((scroll * 0.97) % 430); x < w; x += 430) {
    drawLamp(ctx, x + 90, 808, 0.72, pal, time, true);
  }
  ctx.restore();
}

export function drawMenuCity(
  ctx: CanvasRenderingContext2D,
  w: number,
  time: number,
  routeId = 'evening-347',
): void {
  const night = routeId === 'night-amur';
  const district: DistrictId = night ? 'left' : 'center';
  const scroll = 12_000 + Math.sin(time * 0.05) * 80;
  drawSky(ctx, w, 900, district, 0, time, true);
  drawFarCity(ctx, w, scroll, district, 0, time);
  drawMidCity(ctx, w, scroll, district, 0, time);
  drawTrolleyWires(ctx, w, scroll, p(district), 0);
  drawNearCity(ctx, w, scroll, district, 0, time);
  if (night) {
    drawFactory(ctx, w * 0.56 - 280, ROAD_TOP + 4, 620, 330, p('left'), 11);
  } else {
    // Драмтеатр на входе.
    drawTheater(ctx, w * 0.56 - 280, ROAD_TOP + 4, 620, 330, p('center'), 7, false);
  }
  // Заснеженный тротуар.
  ctx.fillStyle = '#d9d2c4';
  ctx.fillRect(0, 516, w, 34);
  ctx.fillStyle = '#f1ebdf';
  ctx.fillRect(0, 512, w, 5);
  // Дальние фонари.
  for (let i = 0; i < 5; i += 1) {
    drawLamp(ctx, 120 + i * 310, 548, 0.7, p(district), time, false);
  }
}

export { ROAD_TOP, FAR_BASE };
