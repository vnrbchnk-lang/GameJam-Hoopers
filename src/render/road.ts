import type { GameState } from '../game/types';
import type { Palette } from './theme';
import { rgba } from './theme';
import { makeRng } from '../utils/math';

export const ROAD_TOP = 548;
export const ROAD_BOTTOM = 808;
export const LANE_H = (ROAD_BOTTOM - ROAD_TOP) / 3;
export const SIDEWALK_TOP = ROAD_BOTTOM;
export const VIEW_H = 900;

export function laneCenter(lane: number): number {
  return ROAD_TOP + LANE_H * (lane + 0.5);
}

interface RoadArgs {
  ctx: CanvasRenderingContext2D;
  w: number;
  scroll: number;
  playerX: number;
  bridgeMix: number;
  district: 'center' | 'bridge' | 'left';
  pal: Palette;
  time: number;
  state: GameState;
}

export function drawRoad(args: RoadArgs): void {
  const { ctx, w, scroll, playerX, bridgeMix, pal, time, state } = args;

  // Дальний тротуар.
  ctx.fillStyle = '#cfc8ba';
  ctx.fillRect(0, ROAD_TOP - 34, w, 34);
  ctx.fillStyle = '#eee8dc';
  ctx.fillRect(0, ROAD_TOP - 34, w, 6);
  // Снежные наносы у бордюра.
  ctx.fillStyle = 'rgba(245,241,233,0.85)';
  for (let x = -((scroll * 0.9) % 140); x < w; x += 140) {
    ctx.beginPath();
    ctx.ellipse(x + 70, ROAD_TOP - 32, 80, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Асфальт.
  const asphalt = bridgeMix > 0.45 ? '#2b3440' : pal.asphalt;
  const g = ctx.createLinearGradient(0, ROAD_TOP, 0, ROAD_BOTTOM);
  g.addColorStop(0, asphalt);
  g.addColorStop(0.45, mixLocal(asphalt, '#39414d', 0.28));
  g.addColorStop(1, mixLocal(asphalt, '#171c24', 0.25));
  ctx.fillStyle = g;
  ctx.fillRect(0, ROAD_TOP, w, ROAD_BOTTOM - ROAD_TOP);

  // Ледяной отблеск моста.
  if (bridgeMix > 0.2) {
    ctx.fillStyle = `rgba(136,205,224,${0.035 * bridgeMix})`;
    ctx.fillRect(0, ROAD_TOP, w, ROAD_BOTTOM - ROAD_TOP);
    ctx.strokeStyle = `rgba(10,16,22,${0.18 * bridgeMix})`;
    ctx.lineWidth = 8;
    for (let x = -((scroll * 0.32) % 760); x < w + 760; x += 760) {
      ctx.beginPath();
      ctx.moveTo(x - 100, ROAD_TOP);
      ctx.lineTo(x + 260, ROAD_BOTTOM);
      ctx.stroke();
    }
  }

  // Пятна и заплатки.
  const patchRng = makeRng(991);
  for (let i = 0; i < 8; i += 1) {
    const x = ((patchRng() * 9000 + scroll * 0.94) % (w + 900)) - 450;
    const y = ROAD_TOP + 20 + patchRng() * (ROAD_BOTTOM - ROAD_TOP - 40);
    ctx.fillStyle = `rgba(10,15,20,${0.12 + patchRng() * 0.1})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 50 + patchRng() * 80, 8 + patchRng() * 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Следы шин.
  ctx.fillStyle = 'rgba(10,15,20,0.08)';
  for (const lane of [0, 1, 2]) {
    const cy = laneCenter(lane);
    ctx.fillRect(0, cy - 26, w, 9);
    ctx.fillRect(0, cy + 17, w, 9);
  }

  // Трамвайные рельсы в средней полосе.
  const railY = laneCenter(1);
  ctx.strokeStyle = 'rgba(185,198,205,0.2)';
  ctx.lineWidth = 2;
  for (const dy of [-22, 18]) {
    ctx.beginPath();
    ctx.moveTo(0, railY + dy);
    ctx.lineTo(w, railY + dy);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(10,14,18,0.1)';
  for (let x = -((scroll * 0.99) % 96); x < w; x += 96) {
    ctx.fillRect(x, railY - 16, 3, 32);
  }
  ctx.fillStyle = 'rgba(180,195,205,0.1)';
  for (const dy of [-22, 18]) ctx.fillRect(0, railY + dy - 1, w, 1);

  // Отражения фонарей на мокром асфальте.
  const reflOffset = (scroll * 0.98) % 540;
  for (let x = -reflOffset; x < w; x += 540) {
    const gx = x + 160;
    const rg = ctx.createLinearGradient(0, ROAD_BOTTOM - 18, 0, ROAD_BOTTOM + 100);
    rg.addColorStop(0, rgba(pal.lamp, 0.1));
    rg.addColorStop(1, rgba(pal.lamp, 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(gx, ROAD_BOTTOM - 2, 30, 62, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ночная синева и лёгкий блик.
  const sheen = ctx.createLinearGradient(0, ROAD_TOP, 0, ROAD_BOTTOM);
  sheen.addColorStop(0, 'rgba(120,170,200,0.035)');
  sheen.addColorStop(0.55, 'rgba(120,170,200,0.01)');
  sheen.addColorStop(1, 'rgba(120,170,200,0.03)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, ROAD_TOP, w, ROAD_BOTTOM - ROAD_TOP);

  // Разметка.
  const dash = 74;
  const gap = 58;
  const offset = scroll % (dash + gap);
  ctx.fillStyle = 'rgba(240,234,220,0.58)';
  for (const y of [ROAD_TOP + LANE_H, ROAD_TOP + LANE_H * 2]) {
    for (let x = -offset; x < w + dash; x += dash + gap) {
      ctx.fillRect(x, y - 2, dash, 4);
    }
  }
  // Сплошная у тротуара.
  ctx.fillStyle = 'rgba(245,196,81,0.38)';
  ctx.fillRect(0, ROAD_BOTTOM - 5, w, 3);

  // Края: снег и грязь.
  ctx.fillStyle = 'rgba(242,238,230,0.7)';
  for (let x = -((scroll * 0.92) % 260); x < w; x += 260) {
    ctx.beginPath();
    ctx.ellipse(x + 130, ROAD_TOP + 4, 160, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Люки.
  const manholeOffset = scroll % 2800;
  for (let x = -manholeOffset; x < w; x += 2800) {
    const my = laneCenter(1) + 30;
    ctx.strokeStyle = 'rgba(150,160,165,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x + 900, my, 18, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Мост: деформационные швы.
  if (bridgeMix > 0.35) {
    ctx.save();
    ctx.globalAlpha = bridgeMix;
    ctx.strokeStyle = 'rgba(120,145,160,0.25)';
    ctx.lineWidth = 3;
    const jointOffset = scroll % 1400;
    for (let x = -jointOffset; x < w; x += 1400) {
      ctx.beginPath();
      ctx.moveTo(x, ROAD_TOP);
      ctx.lineTo(x + 26, ROAD_BOTTOM);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Небольшие трещины.
  const crackRng = makeRng(313);
  ctx.strokeStyle = 'rgba(8,12,16,0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i += 1) {
    const x = ((crackRng() * 7000 + scroll) % (w + 400)) - 200;
    const y = ROAD_TOP + 30 + crackRng() * 200;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 14, y + 4);
    ctx.lineTo(x + 20, y + 13);
    ctx.lineTo(x + 36, y + 16);
    ctx.stroke();
  }

  // Препятствия.
  for (const h of state.hazards) {
    const x = playerX + (h.z - scroll);
    if (x < -200 || x > w + 200) continue;
    const y = laneCenter(h.lane);
    if (h.kind === 'pothole') {
      drawPothole(ctx, x, y, h.seed);
    } else {
      drawIce(ctx, x, y, h.len, h.seed, pal, time);
    }
  }

  // Тротуар.
  ctx.fillStyle = '#c9c2b3';
  ctx.fillRect(0, SIDEWALK_TOP, w, VIEW_H - SIDEWALK_TOP);
  const sg = ctx.createLinearGradient(0, SIDEWALK_TOP, 0, VIEW_H);
  sg.addColorStop(0, '#e7e0d1');
  sg.addColorStop(0.25, '#d4ccbc');
  sg.addColorStop(1, '#bdb5a5');
  ctx.fillStyle = sg;
  ctx.fillRect(0, SIDEWALK_TOP + 8, w, VIEW_H - SIDEWALK_TOP - 8);
  // Бордюр.
  ctx.fillStyle = '#8e887c';
  ctx.fillRect(0, SIDEWALK_TOP, w, 9);
  ctx.fillStyle = '#f2ede2';
  ctx.fillRect(0, SIDEWALK_TOP, w, 4);
  // Плитка.
  ctx.strokeStyle = 'rgba(90,88,80,0.12)';
  ctx.lineWidth = 1;
  const tileOff = (scroll * 0.98) % 90;
  for (let x = -tileOff; x < w; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, SIDEWALK_TOP + 10);
    ctx.lineTo(x - 18, VIEW_H);
    ctx.stroke();
  }
  for (let y = SIDEWALK_TOP + 34; y < VIEW_H; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  // Снег на тротуаре.
  ctx.fillStyle = 'rgba(248,245,238,0.7)';
  for (let x = -((scroll * 0.93) % 300); x < w; x += 300) {
    ctx.beginPath();
    ctx.ellipse(x + 120, SIDEWALK_TOP + 30, 170, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Мост: металлический настил вместо обычного тротуара.
  if (bridgeMix > 0.3) {
    ctx.save();
    ctx.globalAlpha = bridgeMix;
    const walk = ctx.createLinearGradient(0, SIDEWALK_TOP, 0, VIEW_H);
    walk.addColorStop(0, '#3b4650');
    walk.addColorStop(1, '#252d35');
    ctx.fillStyle = walk;
    ctx.fillRect(0, SIDEWALK_TOP + 8, w, VIEW_H - SIDEWALK_TOP - 8);
    ctx.fillStyle = 'rgba(232,240,244,0.7)';
    for (let x = -((scroll * 0.96) % 90); x < w; x += 90) {
      ctx.fillRect(x, SIDEWALK_TOP + 14, 62, 2);
    }
    ctx.fillStyle = 'rgba(10,14,18,0.2)';
    for (let x = -((scroll * 0.96) % 180); x < w; x += 180) {
      ctx.fillRect(x, SIDEWALK_TOP + 18, 3, VIEW_H - SIDEWALK_TOP);
    }
    // Перила.
    ctx.fillStyle = '#48555f';
    ctx.fillRect(0, SIDEWALK_TOP + 4, w, 5);
    ctx.fillStyle = 'rgba(230,240,245,0.75)';
    for (let x = -((scroll * 0.98) % 54); x < w; x += 54) {
      ctx.fillRect(x, SIDEWALK_TOP - 4, 3, 14);
    }
    ctx.restore();
  }

  // Тени от фонарей.
  const lampOffset = (scroll * 0.98) % 540;
  for (let x = -lampOffset; x < w; x += 540) {
    const lg = ctx.createRadialGradient(x + 70, SIDEWALK_TOP + 40, 4, x + 70, SIDEWALK_TOP + 40, 150);
    lg.addColorStop(0, rgba(pal.lamp, 0.18));
    lg.addColorStop(1, rgba(pal.lamp, 0));
    ctx.fillStyle = lg;
    ctx.fillRect(x - 100, SIDEWALK_TOP - 60, 340, 260);
  }
}

function drawPothole(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number): void {
  const rng = makeRng(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(4,7,10,0.78)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 30 + rng() * 10, 10 + rng() * 4, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,96,100,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, -1, 32 + rng() * 9, 11 + rng() * 4, 0.05, Math.PI, Math.PI * 2);
  ctx.stroke();
  // Трещины.
  ctx.strokeStyle = 'rgba(8,12,16,0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const a = rng() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 5);
    ctx.lineTo(Math.cos(a) * (34 + rng() * 16), Math.sin(a) * (11 + rng() * 6));
    ctx.stroke();
  }
  ctx.restore();
}

function drawIce(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  seed: number,
  pal: Palette,
  time: number,
): void {
  const rng = makeRng(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(190,232,244,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 0, len * 0.45, 16 + rng() * 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,250,255,0.6)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const sx = -len * 0.3 + rng() * len * 0.6;
    ctx.beginPath();
    ctx.moveTo(sx, -10 + rng() * 20);
    ctx.lineTo(sx + 30 + rng() * 40, -6 + rng() * 12);
    ctx.stroke();
  }
  // Блик.
  ctx.fillStyle = `rgba(255,255,255,${0.12 + Math.sin(time * 2 + seed) * 0.05})`;
  ctx.beginPath();
  ctx.ellipse(-len * 0.1, -4, len * 0.16, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function mixLocal(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) + ((((pb >> 16) & 255) - ((pa >> 16) & 255)) * t));
  const g = Math.round(((pa >> 8) & 255) + ((((pb >> 8) & 255) - ((pa >> 8) & 255)) * t));
  const bl = Math.round((pa & 255) + (((pb & 255) - (pa & 255)) * t));
  return `rgb(${r},${g},${bl})`;
}

export function drawSnowBank(
  ctx: CanvasRenderingContext2D,
  w: number,
  scroll: number,
  y: number,
  pal: Palette,
): void {
  ctx.fillStyle = rgba(pal.snow, 0.82);
  for (let x = -((scroll * 0.97) % 220); x < w; x += 220) {
    ctx.beginPath();
    ctx.ellipse(x + 110, y, 120, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

