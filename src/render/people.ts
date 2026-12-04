import type { GameState, PassengerKind, StopDef } from '../game/types';
import { ROUTE } from '../game/route';
import type { Palette } from './theme';
import { SKIN, rgba } from './theme';
import { makeRng } from '../utils/math';
import { laneCenter } from './road';

const COAT_BY_KIND: Record<PassengerKind, string[]> = {
  student: ['#3f6f73', '#b8493a', '#44607a'],
  worker: ['#5a5d78', '#6d7c52', '#44607a'],
  babushka: ['#8b4a64', '#b0823f', '#6d7c52'],
  musician: ['#b0823f', '#8b4a64', '#3f6f73'],
  cat: ['#6d7c52', '#b8493a', '#5a5d78'],
};

interface StopArgs {
  ctx: CanvasRenderingContext2D;
  w: number;
  playerX: number;
  stop: StopDef;
  index: number;
  x: number;
  state: GameState;
  pal: Palette;
  time: number;
}

/** Задняя часть остановки: карман, навес, табличка. Рисуется до машин. */
export function drawStopBack(a: StopArgs): void {
  const { ctx, playerX, stop, index, x, state, pal, time } = a;
  if (x < -460 || x > a.w + 460) return;

  const served = state.served[index];
  const missed = state.missed[index];
  const boarding = state.boarding?.stopIndex === index;

  drawBay(ctx, x, pal, served || missed, boarding, time);

  ctx.save();
  ctx.translate(x, 0);

  const glow = ctx.createRadialGradient(0, 850, 10, 0, 850, 240);
  glow.addColorStop(0, rgba(pal.lamp, 0.19));
  glow.addColorStop(1, rgba(pal.lamp, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(-250, 640, 500, 260);

  const shelterW = 300;
  // Навес остановки: тёмный каркас, стекло, снег.
  ctx.fillStyle = 'rgba(20,26,33,0.92)';
  ctx.fillRect(-shelterW / 2 + 4, 812, shelterW - 8, 9);
  ctx.fillStyle = pal.snow;
  ctx.beginPath();
  ctx.moveTo(-shelterW / 2, 812);
  ctx.quadraticCurveTo(0, 804, shelterW / 2, 812);
  ctx.lineTo(shelterW / 2, 818);
  ctx.quadraticCurveTo(0, 810, -shelterW / 2, 818);
  ctx.closePath();
  ctx.fill();
  // Задняя стенка.
  ctx.fillStyle = 'rgba(35,47,56,0.82)';
  ctx.fillRect(-shelterW / 2 + 10, 820, shelterW - 20, 74);
  // Стекло с тёплым светом.
  const glass = ctx.createLinearGradient(0, 800, 0, 868);
  glass.addColorStop(0, 'rgba(160,205,220,0.18)');
  glass.addColorStop(1, 'rgba(255,196,107,0.14)');
  ctx.fillStyle = glass;
  ctx.fillRect(-shelterW / 2 + 18, 826, shelterW - 36, 60);
  ctx.strokeStyle = 'rgba(190,220,230,0.2)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-shelterW / 2 + 18, 826, shelterW - 36, 60);
  ctx.beginPath();
  ctx.moveTo(-shelterW / 2 + 98, 826);
  ctx.lineTo(-shelterW / 2 + 98, 886);
  ctx.moveTo(-shelterW / 2 + 184, 826);
  ctx.lineTo(-shelterW / 2 + 184, 886);
  ctx.stroke();
  // Стойки.
  ctx.fillStyle = '#262f38';
  ctx.fillRect(-shelterW / 2 + 12, 816, 6, 82);
  ctx.fillRect(shelterW / 2 - 18, 816, 6, 82);
  // Лавка.
  ctx.fillStyle = '#6a5541';
  ctx.fillRect(-92, 872, 150, 7);
  ctx.fillStyle = '#3b322a';
  ctx.fillRect(-84, 879, 7, 19);
  ctx.fillRect(40, 879, 7, 19);
  // Мусорка.
  ctx.fillStyle = '#39434a';
  ctx.fillRect(98, 870, 16, 28);
  ctx.fillStyle = '#242c32';
  ctx.fillRect(96, 868, 20, 4);
  // Номер маршрута на навесе.
  ctx.fillStyle = '#111820';
  ctx.fillRect(-38, 820, 76, 18);
  ctx.fillStyle = '#f5c451';
  ctx.font = '900 11px Unbounded, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('347', 0, 829);
  // Фонарь остановки.
  ctx.strokeStyle = '#2e353d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-shelterW / 2 - 10, 898);
  ctx.lineTo(-shelterW / 2 - 10, 748);
  ctx.stroke();
  ctx.fillStyle = pal.lamp;
  ctx.beginPath();
  ctx.arc(-shelterW / 2 - 10, 748, 4, 0, Math.PI * 2);
  ctx.fill();
  const lg = ctx.createRadialGradient(-shelterW / 2 - 10, 748, 2, -shelterW / 2 - 10, 748, 72);
  lg.addColorStop(0, rgba(pal.lamp, 0.34));
  lg.addColorStop(1, rgba(pal.lamp, 0));
  ctx.fillStyle = lg;
  ctx.fillRect(-shelterW / 2 - 82, 676, 144, 144);

  // Табличка на стойке справа от навеса.
  ctx.fillStyle = '#2e353d';
  ctx.fillRect(257, 762, 6, 134);
  ctx.save();
  ctx.translate(260, 756);
  ctx.rotate(-0.015);
  ctx.fillStyle = '#f5c451';
  ctx.fillRect(-104, -22, 208, 38);
  ctx.fillStyle = '#121820';
  ctx.font = '900 14px Unbounded, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(stop.short, 0, 0);
  ctx.fillStyle = 'rgba(18,24,32,0.65)';
  ctx.font = '700 7px Onest, sans-serif';
  ctx.fillText('ОСТАНОВКА · 347', 0, 12);
  ctx.restore();

  ctx.fillStyle = '#121820';
  ctx.fillRect(194, 735, 24, 20);
  ctx.fillStyle = '#f5c451';
  ctx.font = '900 8px Onest, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('347', 206, 749);

  if (missed) {
    ctx.fillStyle = 'rgba(227,84,60,0.9)';
    ctx.fillRect(-104, 734, 208, 2);
    ctx.font = '800 9px Onest, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ПРОПУЩЕНА', 0, 728);
  }

  ctx.restore();
  void playerX;
  void served;
}

/** Передняя часть: пассажиры. Рисуется после машин. */
export function drawStopPeople(a: StopArgs): void {
  const { ctx, playerX, stop, index, x, state, pal, time } = a;
  if (x < -460 || x > a.w + 460) return;
  const boarding = state.boarding?.stopIndex === index;
  const queue = state.queues[index] ?? [];
  const waiting = queue.length;
  if (waiting <= 0 && !boarding) return;

  const willBoard = Math.min(waiting, Math.max(0, ROUTE.capacity - state.onboard));
  ctx.save();
  ctx.translate(x, 0);
  const shown = Math.min(waiting, 5);
  for (let i = 0; i < shown; i += 1) {
    const kind = queue[i]?.kind ?? stop.crowd[i % stop.crowd.length] ?? 'worker';
    const px = -104 + i * 39 + (i % 2) * 5;
    const bob = Math.sin(time * 2.2 + i * 1.7) * 1.5;
    const walk = boarding && i < willBoard
      ? Math.min(1, Math.max(0, (state.boarding?.t ?? 0) * 1.5 - i * 0.07))
      : 0;
    const target = playerX - x + 28;
    drawPassengerSprite(
      ctx,
      px + walk * (target - px),
      898 - walk * 90 + bob,
      kind,
      index * 17 + i * 31,
      boarding ? 1.42 - walk * 0.9 : 1.42,
      walk,
      pal,
      time + i,
    );
  }
  if (waiting > 5) {
    ctx.fillStyle = 'rgba(246,239,223,0.7)';
    ctx.font = '800 10px Onest, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`+${waiting - 5}`, 116, 874);
  }
  ctx.restore();
}

function drawBay(
  ctx: CanvasRenderingContext2D,
  x: number,
  pal: Palette,
  off: boolean,
  boarding: boolean,
  time: number,
): void {
  const y = laneCenter(2);
  ctx.save();
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = off ? 'rgba(180,180,170,0.15)' : boarding ? '#f5c451' : 'rgba(245,196,81,0.42)';
  ctx.strokeRect(x - 700, y - 26, 1400, 54);
  ctx.setLineDash([]);
  if (!off) {
    ctx.fillStyle = boarding ? 'rgba(245,196,81,0.09)' : 'rgba(245,196,81,0.035)';
    ctx.fillRect(x - 698, y - 24, 1396, 50);
    ctx.fillStyle = 'rgba(245,196,81,0.6)';
    ctx.font = '900 10px Onest, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ОСТАНОВКА', x, y + 4);
  }
  if (boarding) {
    const a = 0.5 + Math.sin(time * 6) * 0.3;
    ctx.fillStyle = `rgba(245,196,81,${a})`;
    ctx.beginPath();
    ctx.moveTo(x - 348, y);
    ctx.lineTo(x - 366, y - 8);
    ctx.lineTo(x - 366, y + 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  void pal;
}

interface PassengerArgs {
  ctx: CanvasRenderingContext2D;
  x: number;
  footY: number;
  kind: PassengerKind;
  seed: number;
  scale: number;
  walk: number;
  pal: Palette;
  time: number;
}

export function drawPassengerSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  footY: number,
  kind: PassengerKind,
  seed: number,
  scale: number,
  walk: number,
  pal: Palette,
  time: number,
): void {
  const rng = makeRng(seed * 7 + 3);
  const skin = SKIN[Math.floor(rng() * SKIN.length)];
  const coatList = COAT_BY_KIND[kind] ?? ['#6d7c52'];
  const coat = coatList[Math.floor(rng() * coatList.length)];
  const h = 66 * scale;
  const bodyW = 24 * scale;
  const headR = 8.5 * scale;
  const step = Math.sin(time * 8) * walk * 3;

  ctx.save();
  ctx.translate(x, footY);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 14 * scale, 3.2 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ноги.
  ctx.strokeStyle = '#23262c';
  ctx.lineWidth = 5 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4 * scale, -20 * scale);
  ctx.lineTo(-5 * scale + step, -2);
  ctx.moveTo(4 * scale, -20 * scale);
  ctx.lineTo(5 * scale - step, -2);
  ctx.stroke();
  ctx.fillStyle = '#191c21';
  ctx.fillRect(-10 * scale + step, -4, 9 * scale, 4);
  ctx.fillRect(1 * scale - step, -4, 9 * scale, 4);

  // Пальто.
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.5, -h * 0.72);
  ctx.quadraticCurveTo(-bodyW * 0.6, -h * 0.35, -bodyW * 0.56, -h * 0.2);
  ctx.lineTo(bodyW * 0.56, -h * 0.2);
  ctx.quadraticCurveTo(bodyW * 0.6, -h * 0.35, bodyW * 0.5, -h * 0.72);
  ctx.quadraticCurveTo(0, -h * 0.82, -bodyW * 0.5, -h * 0.72);
  ctx.closePath();
  ctx.fillStyle = coat;
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.beginPath();
  ctx.moveTo(bodyW * 0.18, -h * 0.74);
  ctx.lineTo(bodyW * 0.5, -h * 0.72);
  ctx.lineTo(bodyW * 0.56, -h * 0.2);
  ctx.lineTo(bodyW * 0.2, -h * 0.2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = kind === 'babushka' ? '#d9b56b' : '#d9d2c0';
  ctx.fillRect(-bodyW * 0.34, -h * 0.78, bodyW * 0.68, 5 * scale);

  // Руки.
  ctx.strokeStyle = coat;
  ctx.lineWidth = 5 * scale;
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.46, -h * 0.62);
  ctx.lineTo(-bodyW * 0.58, -h * 0.4);
  ctx.moveTo(bodyW * 0.46, -h * 0.62);
  ctx.lineTo(bodyW * 0.56, -h * 0.38);
  ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(-bodyW * 0.58, -h * 0.38, 2.6 * scale, 0, Math.PI * 2);
  ctx.arc(bodyW * 0.56, -h * 0.36, 2.6 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Голова.
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, -h * 0.88, headR, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'worker') {
    ctx.fillStyle = '#5a4634';
    ctx.beginPath();
    ctx.arc(0, -h * 0.93, headR + 2 * scale, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-headR - 2 * scale, -h * 0.93, 4 * scale, 10 * scale);
    ctx.fillRect(headR - 2 * scale, -h * 0.93, 4 * scale, 10 * scale);
  } else if (kind === 'babushka') {
    ctx.fillStyle = '#b8493a';
    ctx.beginPath();
    ctx.arc(0, -h * 0.92, headR + 3 * scale, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-headR - 2 * scale, -h * 0.9);
    ctx.lineTo(-headR - 6 * scale, -h * 0.78);
    ctx.lineTo(-headR + 1 * scale, -h * 0.82);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(headR + 2 * scale, -h * 0.9);
    ctx.lineTo(headR + 6 * scale, -h * 0.78);
    ctx.lineTo(headR - 1 * scale, -h * 0.82);
    ctx.fill();
  } else if (kind === 'musician') {
    ctx.fillStyle = '#2c3038';
    ctx.fillRect(-headR - 3 * scale, -h * 0.96, headR * 2 + 6 * scale, 3 * scale);
    ctx.fillRect(-headR * 0.7, -h * 1.03, headR * 1.4, 7 * scale);
  } else {
    ctx.fillStyle = kind === 'student' ? '#f5c451' : '#3f6f73';
    ctx.beginPath();
    ctx.arc(0, -h * 0.94, headR + 1.5 * scale, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-headR - 1.5 * scale, -h * 0.95, headR * 2 + 3 * scale, 3.5 * scale);
  }
  if (kind === 'student') {
    ctx.fillStyle = '#e3543c';
    ctx.beginPath();
    ctx.arc(0, -h * 1.03, 3 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  // Лицо.
  ctx.fillStyle = 'rgba(30,25,22,0.65)';
  ctx.beginPath();
  ctx.arc(-2.6 * scale, -h * 0.89, 0.8 * scale, 0, Math.PI * 2);
  ctx.arc(2.6 * scale, -h * 0.89, 0.8 * scale, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'student') {
    ctx.fillStyle = '#2c3942';
    roundRectLocal(ctx, -bodyW * 0.3, -h * 0.66, bodyW * 0.6, h * 0.28, 4 * scale);
    ctx.fill();
    ctx.strokeStyle = '#7f8b91';
    ctx.lineWidth = 1 * scale;
    ctx.beginPath();
    ctx.arc(0, -h * 0.88, headR + 1.5 * scale, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (kind === 'worker') {
    ctx.fillStyle = '#9e3d35';
    ctx.fillRect(bodyW * 0.45, -h * 0.32, 10 * scale, 7 * scale);
    ctx.fillStyle = '#303740';
    ctx.fillRect(bodyW * 0.4, -h * 0.16, 5 * scale, 15 * scale);
  } else if (kind === 'babushka') {
    ctx.strokeStyle = '#6b5f52';
    ctx.lineWidth = 1.5 * scale;
    ctx.beginPath();
    ctx.moveTo(-bodyW * 0.55, -h * 0.34);
    ctx.lineTo(-bodyW * 0.85, -h * 0.12);
    ctx.stroke();
    ctx.fillStyle = '#5f6b5c';
    roundRectLocal(ctx, -bodyW * 1.05, -h * 0.16, 16 * scale, 19 * scale, 3 * scale);
    ctx.fill();
    ctx.fillStyle = '#2f3732';
    ctx.beginPath();
    ctx.arc(-bodyW * 0.95, -1, 3 * scale, 0, Math.PI * 2);
    ctx.arc(-bodyW * 0.72, -1, 3 * scale, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'musician') {
    ctx.save();
    ctx.translate(bodyW * 0.5, -h * 0.35);
    ctx.rotate(0.16);
    ctx.fillStyle = '#3b2f28';
    roundRectLocal(ctx, 0, -24 * scale, 16 * scale, 46 * scale, 7 * scale);
    ctx.fill();
    ctx.strokeStyle = '#8f7a5f';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  } else if (kind === 'cat') {
    ctx.fillStyle = '#414c53';
    roundRectLocal(ctx, bodyW * 0.28, -h * 0.36, 18 * scale, 14 * scale, 2 * scale);
    ctx.fill();
    ctx.fillStyle = '#d9b56b';
    ctx.beginPath();
    ctx.moveTo(bodyW * 0.34, -h * 0.36);
    ctx.lineTo(bodyW * 0.36, -h * 0.41);
    ctx.lineTo(bodyW * 0.4, -h * 0.37);
    ctx.lineTo(bodyW * 0.44, -h * 0.41);
    ctx.lineTo(bodyW * 0.46, -h * 0.36);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(235,240,245,0.22)';
  ctx.beginPath();
  ctx.arc(headR + 5 * scale, -h * 0.86 + Math.sin(time * 1.7 + seed) * 2, 2.2 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function roundRectLocal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
