import type { Palette } from './theme';
import { rgba } from './theme';
import { roundRect } from './vehicles';

/**
 * Омские ориентиры крупным боковым планом. Не фотографии, а узнаваемые
 * силуэты: арка Тарских ворот, каланча, музей, цирк, вокзал, собор и Любочка.
 * Всё рисуется кодом, без сторонних изображений.
 */

interface MarkArgs {
  ctx: CanvasRenderingContext2D;
  x: number;
  base: number;
  s: number;
  pal: Palette;
  time?: number;
}

function snowCap(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, s: number): void {
  ctx.fillStyle = 'rgba(246,241,232,0.92)';
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(x, y - 8 * s, x + w / 2, y);
  ctx.lineTo(x + w / 2, y + 3 * s);
  ctx.quadraticCurveTo(x, y - 4 * s, x - w / 2, y + 3 * s);
  ctx.closePath();
  ctx.fill();
}

function sign(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  s: number,
  fg = '#f5c451',
): void {
  const w = Math.max(54, text.length * 5.2) * s;
  ctx.fillStyle = 'rgba(16,22,28,0.92)';
  ctx.fillRect(x - w / 2, y - 7 * s, w, 12 * s);
  ctx.fillStyle = fg;
  ctx.font = `800 ${Math.max(4, 6 * s)}px Onest, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - s);
}

/** Тарские ворота: две приземистые башни и широкий каменный архив. */
export function drawTarskieGates({ ctx, x, base, s, pal }: MarkArgs): void {
  const w = 250 * s;
  const h = 155 * s;
  ctx.fillStyle = '#7a7367';
  ctx.fillRect(x - w * 0.36, base - h, w * 0.72, h);
  // Каменная кладка.
  ctx.strokeStyle = 'rgba(40,40,38,0.18)';
  ctx.lineWidth = Math.max(1, s);
  for (let y = base - h + 16 * s; y < base; y += 16 * s) {
    ctx.beginPath();
    ctx.moveTo(x - w * 0.36, y);
    ctx.lineTo(x + w * 0.36, y);
    ctx.stroke();
  }
  // Арка.
  ctx.fillStyle = '#171d22';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.18, base);
  ctx.lineTo(x - w * 0.18, base - h * 0.46);
  ctx.arc(x, base - h * 0.46, w * 0.18, Math.PI, 0);
  ctx.lineTo(x + w * 0.18, base);
  ctx.closePath();
  ctx.fill();
  // Башни.
  for (const side of [-1, 1]) {
    const tx = x + side * w * 0.39;
    ctx.fillStyle = '#8b8274';
    ctx.fillRect(tx - w * 0.1, base - h * 1.12, w * 0.2, h * 1.12);
    ctx.fillStyle = '#6c6459';
    ctx.fillRect(tx - w * 0.1, base - h * 1.12, w * 0.2, 6 * s);
    // Окна-бойницы.
    ctx.fillStyle = '#20262b';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(tx - 5 * s, base - h * (0.78 - i * 0.2), 10 * s, 12 * s);
    }
    // Зелёный шатёр.
    ctx.fillStyle = '#2e6b62';
    ctx.beginPath();
    ctx.moveTo(tx - w * 0.13, base - h * 1.12);
    ctx.lineTo(tx, base - h * 1.42);
    ctx.lineTo(tx + w * 0.13, base - h * 1.12);
    ctx.closePath();
    ctx.fill();
    snowCap(ctx, tx, base - h * 1.13, w * 0.25, s);
    ctx.fillStyle = pal.lamp;
    ctx.beginPath();
    ctx.arc(tx, base - h * 1.3, 2.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Каменный парапет и снег.
  snowCap(ctx, x, base - h, w * 0.74, s);
  sign(ctx, 'ТАРСКИЕ ВОРОТА', x, base - h * 1.58, s);
}

/** Пожарная каланча: красная кирпичная башня с белыми поясами и дозорной. */
export function drawFireTower({ ctx, x, base, s, pal }: MarkArgs): void {
  const bodyW = 220 * s;
  const bodyH = 105 * s;
  ctx.fillStyle = '#8c3e34';
  ctx.fillRect(x - bodyW / 2, base - bodyH, bodyW, bodyH);
  ctx.fillStyle = '#6d3029';
  ctx.fillRect(x - bodyW / 2, base - 9 * s, bodyW, 9 * s);
  // Окна первого этажа.
  ctx.fillStyle = '#ffd08a';
  for (let i = 0; i < 5; i += 1) {
    ctx.fillRect(x - bodyW * 0.4 + i * bodyW * 0.2, base - bodyH * 0.62, 13 * s, 18 * s);
  }
  // Башня.
  const tw = 96 * s;
  const th = 255 * s;
  ctx.fillStyle = '#963f34';
  ctx.fillRect(x - tw / 2, base - bodyH - th, tw, th);
  ctx.fillStyle = 'rgba(246,239,223,0.85)';
  for (let i = 0; i < 4; i += 1) {
    ctx.fillRect(x - tw / 2, base - bodyH - th + (28 + i * 52) * s, tw, 7 * s);
  }
  // Окна башни.
  ctx.fillStyle = '#20262b';
  for (let i = 0; i < 4; i += 1) {
    ctx.fillRect(x - 7 * s, base - bodyH - th + (38 + i * 52) * s, 14 * s, 20 * s);
  }
  // Дозорная площадка.
  const deckY = base - bodyH - th;
  ctx.fillStyle = '#6f2d27';
  ctx.fillRect(x - tw * 0.72, deckY - 10 * s, tw * 1.44, 12 * s);
  ctx.fillStyle = '#3e4a4f';
  for (let i = 0; i < 7; i += 1) {
    ctx.fillRect(x - tw * 0.66 + i * tw * 0.22, deckY - 24 * s, 3 * s, 16 * s);
  }
  ctx.fillStyle = '#2e6b62';
  ctx.beginPath();
  ctx.moveTo(x - tw * 0.62, deckY - 10 * s);
  ctx.lineTo(x, deckY - 62 * s);
  ctx.lineTo(x + tw * 0.62, deckY - 10 * s);
  ctx.closePath();
  ctx.fill();
  snowCap(ctx, x, deckY - 12 * s, tw * 1.3, s);
  // Флюгер.
  ctx.strokeStyle = '#d8c8a8';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(x, deckY - 62 * s);
  ctx.lineTo(x, deckY - 82 * s);
  ctx.stroke();
  ctx.fillStyle = pal.lamp;
  ctx.beginPath();
  ctx.arc(x, deckY - 85 * s, 3 * s, 0, Math.PI * 2);
  ctx.fill();
  sign(ctx, 'ПОЖАРНАЯ КАЛАНЧА', x, base - bodyH - th - 92 * s, s);
}

/** Краеведческий музей: светлый классический фасад с колоннами и куполом. */
export function drawMuseum({ ctx, x, base, s }: MarkArgs): void {
  const w = 430 * s;
  const h = 190 * s;
  ctx.fillStyle = '#e2d6bd';
  ctx.fillRect(x - w / 2, base - h, w, h);
  ctx.fillStyle = '#c9bda4';
  ctx.fillRect(x - w / 2, base - 14 * s, w, 14 * s);
  // Боковые крылья.
  ctx.fillStyle = '#d7c9ae';
  ctx.fillRect(x - w * 0.48, base - h * 0.82, w * 0.96, h * 0.82);
  // Портик.
  ctx.fillStyle = '#f0e6d2';
  ctx.fillRect(x - w * 0.2, base - h * 0.95, w * 0.4, h * 0.95);
  ctx.fillStyle = '#cfc1a6';
  for (let i = 0; i < 5; i += 1) {
    ctx.fillRect(x - w * 0.17 + i * w * 0.085, base - h * 0.75, 10 * s, h * 0.52);
  }
  // Фронтон.
  ctx.fillStyle = '#e9ddc7';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.22, base - h * 0.82);
  ctx.lineTo(x, base - h * 1.08);
  ctx.lineTo(x + w * 0.22, base - h * 0.82);
  ctx.closePath();
  ctx.fill();
  // Купол.
  ctx.fillStyle = '#3f6f5d';
  ctx.beginPath();
  ctx.arc(x, base - h * 0.95, 34 * s, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#d8b55a';
  ctx.beginPath();
  ctx.arc(x, base - h * 1.16, 8 * s, 0, Math.PI * 2);
  ctx.fill();
  // Окна.
  ctx.fillStyle = '#39434a';
  for (let i = 0; i < 6; i += 1) {
    if (i === 2 || i === 3) continue;
    ctx.fillRect(x - w * 0.42 + i * w * 0.15, base - h * 0.45, 18 * s, 28 * s);
  }
  snowCap(ctx, x, base - h, w * 0.96, s);
  sign(ctx, 'КРАЕВЕДЧЕСКИЙ МУЗЕЙ', x, base - h * 1.26, s);
}

/** Омский цирк: круглый зал с серебристым куполом. */
export function drawCircus({ ctx, x, base, s }: MarkArgs): void {
  const w = 360 * s;
  const h = 150 * s;
  ctx.fillStyle = '#cfd8db';
  ctx.beginPath();
  ctx.ellipse(x, base - h * 0.2, w * 0.5, h * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9aaeb8';
  ctx.beginPath();
  ctx.ellipse(x, base - h * 0.55, w * 0.46, h * 0.42, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  // Синий пояс и вход.
  ctx.fillStyle = '#315f78';
  ctx.fillRect(x - w * 0.44, base - h * 0.38, w * 0.88, 13 * s);
  ctx.fillStyle = '#1c2a32';
  for (let i = 0; i < 4; i += 1) {
    ctx.fillRect(x - w * 0.3 + i * w * 0.2, base - h * 0.25, 26 * s, 34 * s);
  }
  ctx.fillStyle = '#e3543c';
  ctx.fillRect(x - w * 0.14, base - h * 0.24, w * 0.28, 34 * s);
  // Мачта.
  ctx.strokeStyle = '#d8c8a8';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(x, base - h * 0.95);
  ctx.lineTo(x, base - h * 1.18);
  ctx.stroke();
  ctx.fillStyle = '#f5c451';
  ctx.beginPath();
  ctx.arc(x, base - h * 1.2, 3 * s, 0, Math.PI * 2);
  ctx.fill();
  snowCap(ctx, x, base - h * 0.86, w * 0.72, s);
  sign(ctx, 'ЦИРК', x, base - h * 1.28, s);
}

/** Вокзал: длинный фасад, башня с часами и зелёная крыша. */
export function drawStation({ ctx, x, base, s }: MarkArgs): void {
  const w = 540 * s;
  const h = 170 * s;
  ctx.fillStyle = '#d8c7a5';
  ctx.fillRect(x - w / 2, base - h, w, h);
  ctx.fillStyle = '#b9a884';
  ctx.fillRect(x - w / 2, base - 12 * s, w, 12 * s);
  // Окна.
  ctx.fillStyle = '#3b4a50';
  for (let i = 0; i < 9; i += 1) {
    ctx.fillRect(x - w * 0.44 + i * w * 0.11, base - h * 0.58, 20 * s, 28 * s);
  }
  // Центральная башня.
  const tw = 110 * s;
  const th = 150 * s;
  ctx.fillStyle = '#e2d2b0';
  ctx.fillRect(x - tw / 2, base - h - th, tw, th);
  ctx.fillStyle = '#2f6f69';
  ctx.beginPath();
  ctx.moveTo(x - tw * 0.64, base - h - th);
  ctx.lineTo(x, base - h - th - 46 * s);
  ctx.lineTo(x + tw * 0.64, base - h - th);
  ctx.closePath();
  ctx.fill();
  // Часы.
  ctx.fillStyle = '#f6efdf';
  ctx.beginPath();
  ctx.arc(x, base - h - th * 0.55, 22 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#20262b';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(x, base - h - th * 0.55);
  ctx.lineTo(x, base - h - th * 0.66);
  ctx.moveTo(x, base - h - th * 0.55);
  ctx.lineTo(x + 10 * s, base - h - th * 0.55);
  ctx.stroke();
  sign(ctx, 'ОМСК · ВОКЗАЛ', x, base - h - th * 0.18, s);
  snowCap(ctx, x, base - h, w, s);
  snowCap(ctx, x, base - h - th, tw * 1.3, s);
}

/** Успенский собор: белые стены, зелёная кровля, золотые купола. */
export function drawChurch({ ctx, x, base, s }: MarkArgs): void {
  const w = 230 * s;
  const h = 160 * s;
  ctx.fillStyle = '#eee7d8';
  ctx.fillRect(x - w / 2, base - h, w, h);
  ctx.fillStyle = '#d5cbb8';
  ctx.fillRect(x - w / 2, base - 10 * s, w, 10 * s);
  // Окна-арки.
  ctx.fillStyle = '#3d4b52';
  for (let i = 0; i < 3; i += 1) {
    const wx = x - w * 0.3 + i * w * 0.3;
    ctx.beginPath();
    ctx.arc(wx, base - h * 0.55, 10 * s, Math.PI, 0);
    ctx.lineTo(wx + 10 * s, base - h * 0.28);
    ctx.lineTo(wx - 10 * s, base - h * 0.28);
    ctx.closePath();
    ctx.fill();
  }
  // Купола.
  for (const [cx, cy, r] of [
    [x, base - h * 1.02, 30],
    [x - w * 0.34, base - h * 0.78, 19],
    [x + w * 0.34, base - h * 0.78, 19],
  ] as const) {
    ctx.fillStyle = '#2f6f69';
    ctx.beginPath();
    ctx.arc(cx, cy, r * s, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#d8b55a';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.35 * s, r * 0.55 * s, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#d8b55a';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.9 * s);
    ctx.lineTo(cx, cy - r * 1.25 * s);
    ctx.moveTo(cx - 5 * s, cy - r * 1.12 * s);
    ctx.lineTo(cx + 5 * s, cy - r * 1.12 * s);
    ctx.stroke();
  }
  sign(ctx, 'УСПЕНСКИЙ СОБОР', x, base - h * 1.56, s);
}

/** Любочка: маленькая бронзовая горожанка на лавочке. */
export function drawLyuba({ ctx, x, base, s, pal }: MarkArgs): void {
  ctx.fillStyle = 'rgba(20,24,28,0.22)';
  ctx.beginPath();
  ctx.ellipse(x, base + 3 * s, 55 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Лавочка.
  ctx.fillStyle = '#4b3a2e';
  ctx.fillRect(x - 42 * s, base - 32 * s, 84 * s, 7 * s);
  ctx.fillRect(x - 38 * s, base - 26 * s, 6 * s, 26 * s);
  ctx.fillRect(x + 32 * s, base - 26 * s, 6 * s, 26 * s);
  // Фигура.
  ctx.fillStyle = '#8a6a42';
  ctx.beginPath();
  ctx.ellipse(x - 4 * s, base - 44 * s, 13 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 4 * s, base - 67 * s, 9 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6c5030';
  ctx.fillRect(x + 4 * s, base - 52 * s, 22 * s, 4 * s);
  ctx.fillRect(x + 22 * s, base - 52 * s, 4 * s, 22 * s);
  // Птицы у ног.
  ctx.fillStyle = '#3c3f42';
  for (let i = 0; i < 2; i += 1) {
    ctx.beginPath();
    ctx.arc(x + 24 * s + i * 10 * s, base - 4 * s, 2.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = pal.lamp;
  ctx.beginPath();
  ctx.arc(x - 4 * s, base - 74 * s, 2 * s, 0, Math.PI * 2);
  ctx.fill();
  sign(ctx, 'ЛЮБОЧКА', x, base - 92 * s, s);
}

/** Баржа на Иртыше — маленькая пасхалка в речной полосе. */
export function drawBarge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
): void {
  ctx.fillStyle = '#26323c';
  ctx.beginPath();
  ctx.moveTo(x - 60 * s, y);
  ctx.lineTo(x + 68 * s, y);
  ctx.lineTo(x + 52 * s, y + 13 * s);
  ctx.lineTo(x - 48 * s, y + 13 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b06a3e';
  ctx.fillRect(x - 44 * s, y - 14 * s, 30 * s, 13 * s);
  ctx.fillStyle = '#3f938c';
  ctx.fillRect(x - 8 * s, y - 18 * s, 34 * s, 17 * s);
  ctx.fillStyle = '#f5c451';
  ctx.fillRect(x + 28 * s, y - 10 * s, 6 * s, 8 * s);
}

/** Кот на карнизе: редкая деталь, которая делает город живым. */
export function drawRoofCat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  dark = '#1a2026',
): void {
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(x, y - 5 * s, 7 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 6 * s, y - 10 * s, 3.2 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 4 * s, y - 12 * s);
  ctx.lineTo(x + 5 * s, y - 16 * s);
  ctx.lineTo(x + 7 * s, y - 12 * s);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 8 * s, y - 12 * s);
  ctx.lineTo(x + 10 * s, y - 16 * s);
  ctx.lineTo(x + 11 * s, y - 12 * s);
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(x - 7 * s, y - 5 * s);
  ctx.quadraticCurveTo(x - 18 * s, y - 9 * s, x - 16 * s, y - 17 * s);
  ctx.stroke();
  ctx.fillStyle = rgba('#f5c451', 0.9);
  ctx.beginPath();
  ctx.arc(x + 8.5 * s, y - 10.5 * s, 0.8 * s, 0, Math.PI * 2);
  ctx.fill();
}
