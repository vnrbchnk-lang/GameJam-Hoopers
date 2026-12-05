import type { GameState, RouteDef } from '../game/types';
import type { Palette } from './theme';
import { ROUTE } from '../game/route';
import { rgba } from './theme';
import { hash2, makeRng } from '../utils/math';

/** Уличная мелочь на ближнем тротуаре: ларьки, урны, деревья, снеговики. */
export function drawSidewalkProps(
  ctx: CanvasRenderingContext2D,
  w: number,
  scroll: number,
  playerX: number,
  state: GameState,
  pal: Palette,
  time: number,
  groundY: number,
  scale: number,
  route: RouteDef = ROUTE,
): void {
  const slot = 950;
  const off = scroll * 0.985;
  const start = Math.floor((off - 300) / slot);
  const end = Math.floor((off + w / Math.max(0.2, scale) + 300) / slot);
  for (let i = start; i <= end; i += 1) {
    const x = (i * slot - off) * scale;
    if (x < -220 * scale || x > w + 220 * scale) continue;
    const rng = makeRng(i * 7919 + 11);
    const roll = rng();
    // Не ставим ларёк на остановку или на карман по просьбе.
    const requestX = state.sideRequest
      ? playerX + (state.sideRequest.z - state.z) * scale
      : Number.POSITIVE_INFINITY;
    const nearStop =
      route.stops.some((s) => Math.abs(playerX + (s.at - state.z) * scale - x) < 430 * scale) ||
      Math.abs(requestX - x) < 430 * scale;
    if (roll < 0.24 && !nearStop) {
      drawProp(ctx, x, groundY, scale, (c) => drawKiosk(c, 0, 0, rng, pal, time));
    } else if (roll < 0.48) {
      drawProp(ctx, x, groundY, scale, (c) => drawTree(c, 0, 0, 130 + rng() * 50, rng, pal, time));
    } else if (roll < 0.62) {
      drawProp(ctx, x, groundY, scale, (c) => drawBench(c, 0, 0, pal));
    } else if (roll < 0.74) {
      drawProp(ctx, x, groundY, scale, (c) => drawBin(c, 0, 0));
    } else if (roll < 0.86) {
      drawProp(ctx, x, groundY, scale, (c) => drawBollards(c, 0, 0, 3));
    } else {
      drawProp(ctx, x, groundY, scale, (c) => drawSnowman(c, 0, 0, rng, pal));
    }
    // Иногда рядом с деревом или ларьком ждёт собака.
    if (hash2(i, 17) > 0.82) {
      drawProp(ctx, x + 58, groundY, scale, (c) => drawDog(c, 0, 0, pal));
    }
  }
  // Снежные валы вдоль бордюра.
  ctx.fillStyle = 'rgba(250,247,240,0.5)';
  for (let x = -((scroll * 0.97 * scale) % (380 * scale)); x < w; x += 380 * scale) {
    ctx.beginPath();
    ctx.ellipse(x + 140 * scale, groundY, 130 * scale, 7 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  scale: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): void {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);
  draw(ctx);
  ctx.restore();
}

function drawKiosk(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  rng: () => number,
  pal: Palette,
  time: number,
): void {
  const w = 92;
  const h = 112;
  const top = base - h;
  ctx.save();
  // Тень.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x, base - 4, w * 0.55, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Корпус.
  ctx.fillStyle = '#3a444b';
  ctx.fillRect(x - w / 2, top, w, h);
  ctx.fillStyle = '#283137';
  ctx.fillRect(x - w / 2, top, w, 6);
  // Крыша со снегом.
  ctx.fillStyle = pal.snow;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 7, top + 3);
  ctx.lineTo(x - w / 2 + 14, top - 16);
  ctx.lineTo(x + w / 2 - 10, top - 16);
  ctx.lineTo(x + w / 2 + 7, top + 3);
  ctx.closePath();
  ctx.fill();
  // Витрина.
  const warm = 0.75 + Math.sin(time * 0.8 + x) * 0.05;
  const g = ctx.createLinearGradient(0, top + 30, 0, top + 84);
  g.addColorStop(0, `rgba(255,214,145,${0.55 * warm})`);
  g.addColorStop(1, `rgba(255,170,80,${0.25 * warm})`);
  ctx.fillStyle = g;
  ctx.fillRect(x - w / 2 + 9, top + 28, w - 18, 52);
  ctx.fillStyle = 'rgba(25,30,34,0.7)';
  for (let i = 0; i < 3; i += 1) {
    ctx.fillRect(x - w / 2 + 14 + i * 22, top + 40, 7, 28);
  }
  // Вывеска.
  const labels = ['ПРЕССА', 'ЦВЕТЫ', 'КОФЕ', 'ХЛЕБ', 'СОЮЗПЕЧАТЬ'];
  const label = labels[Math.floor(rng() * labels.length)];
  ctx.fillStyle = '#f5c451';
  ctx.fillRect(x - w / 2 + 6, top + 12, w - 12, 15);
  ctx.fillStyle = '#121820';
  ctx.font = '800 8px Onest, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, top + 23);
  // Дверь.
  ctx.fillStyle = 'rgba(15,20,24,0.7)';
  ctx.fillRect(x + w / 2 - 26, top + 84, 18, 28);
  ctx.restore();
}

function drawTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  size: number,
  rng: () => number,
  pal: Palette,
  time: number,
): void {
  ctx.save();
  ctx.strokeStyle = '#3b2e27';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x, base);
  ctx.lineTo(x + 2, base - size);
  ctx.stroke();
  ctx.fillStyle = 'rgba(26,40,38,0.62)';
  for (let i = 0; i < 5; i += 1) {
    const bx = x + (rng() - 0.5) * size * 0.7;
    const by = base - size + rng() * size * 0.5;
    ctx.beginPath();
    ctx.arc(bx, by, size * (0.19 + rng() * 0.1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = pal.snow;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(x - 14 + i * 11 + Math.sin(time * 0.2 + i) * 2, base - size + 10 + i * 13, 8 + (i % 2) * 4, 0, Math.PI);
    ctx.fill();
  }
  // Гирлянда.
  if (hash2(Math.floor(x), 3) > 0.55) {
    for (let i = 0; i < 5; i += 1) {
      const gx = x - 22 + i * 11;
      const gy = base - size + 24 + Math.sin(i * 1.7 + time) * 3;
      ctx.fillStyle = i % 2 ? 'rgba(245,196,81,0.9)' : 'rgba(227,84,60,0.85)';
      ctx.beginPath();
      ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBench(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  pal: Palette,
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, base - 2, 44, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5b4b3b';
  ctx.fillRect(x - 42, base - 40, 84, 7);
  ctx.fillRect(x - 42, base - 26, 84, 7);
  ctx.fillStyle = '#3b322a';
  ctx.fillRect(x - 34, base - 33, 5, 33);
  ctx.fillRect(x + 29, base - 33, 5, 33);
  ctx.fillStyle = pal.snow;
  ctx.fillRect(x - 42, base - 43, 84, 3);
  ctx.restore();
}

function drawBin(ctx: CanvasRenderingContext2D, x: number, base: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, base - 2, 16, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d474e';
  ctx.fillRect(x - 10, base - 38, 20, 38);
  ctx.fillStyle = '#242c32';
  ctx.fillRect(x - 13, base - 41, 26, 5);
  ctx.fillStyle = '#1c2227';
  ctx.fillRect(x - 6, base - 30, 12, 4);
}

function drawBollards(ctx: CanvasRenderingContext2D, x: number, base: number, n: number): void {
  for (let i = 0; i < n; i += 1) {
    ctx.fillStyle = '#2d3338';
    ctx.fillRect(x + i * 26 - 3, base - 32, 6, 32);
    ctx.fillStyle = '#f5c451';
    ctx.fillRect(x + i * 26 - 3, base - 22, 6, 4);
    ctx.fillStyle = 'rgba(246,241,232,0.8)';
    ctx.fillRect(x + i * 26 - 4, base - 33, 8, 3);
  }
}

function drawDog(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  pal: Palette,
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, base - 2, 18, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a5a3f';
  ctx.beginPath();
  ctx.ellipse(x, base - 18, 14, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 13, base - 25, 6, 0, Math.PI * 2);
  ctx.fill();
  // Уши и хвост.
  ctx.fillStyle = '#5d4430';
  ctx.beginPath();
  ctx.moveTo(x + 10, base - 29);
  ctx.lineTo(x + 9, base - 35);
  ctx.lineTo(x + 14, base - 31);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 13, base - 22);
  ctx.lineTo(x - 20, base - 29);
  ctx.lineTo(x - 15, base - 19);
  ctx.fill();
  // Лапы.
  ctx.fillStyle = '#4d3828';
  ctx.fillRect(x - 10, base - 13, 3, 13);
  ctx.fillRect(x + 7, base - 13, 3, 13);
  ctx.fillStyle = pal.snow;
  ctx.beginPath();
  ctx.arc(x - 14, base - 4, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSnowman(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  rng: () => number,
  pal: Palette,
): void {
  const s = 0.8 + rng() * 0.4;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  ctx.beginPath();
  ctx.ellipse(x, base - 2, 22 * s, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2f0e8';
  ctx.beginPath();
  ctx.arc(x, base - 18 * s, 17 * s, 0, Math.PI * 2);
  ctx.arc(x, base - 43 * s, 12 * s, 0, Math.PI * 2);
  ctx.arc(x, base - 62 * s, 8.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b2622';
  ctx.beginPath();
  ctx.arc(x - 3 * s, base - 64 * s, 1.1 * s, 0, Math.PI * 2);
  ctx.arc(x + 3 * s, base - 64 * s, 1.1 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e3543c';
  ctx.fillRect(x - 7 * s, base - 74 * s, 14 * s, 3 * s);
  ctx.fillStyle = 'rgba(245,196,81,0.9)';
  ctx.beginPath();
  ctx.moveTo(x, base - 62 * s);
  ctx.lineTo(x + 10 * s, base - 60 * s);
  ctx.lineTo(x, base - 58 * s);
  ctx.fill();
  ctx.restore();
  void pal;
}
