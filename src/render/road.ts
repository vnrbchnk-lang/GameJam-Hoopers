import type { GameState } from '../game/types';
import type { Palette } from './theme';
import { rgba } from './theme';
import { clamp, makeRng } from '../utils/math';
import { STOP_RULES } from '../game/model';

/**
 * Боковая камера: дорога — горизонтальная полоса из трёх рядов.
 * Геометрия пересчитывается под высоту экрана: на телефоне сцена
 * остаётся читаемой, а не превращается в полоску 16:9.
 */
export let ROAD_TOP = 548;
export let ROAD_BOTTOM = 808;
export let LANE_H = (ROAD_BOTTOM - ROAD_TOP) / 3;
export let SIDEWALK_TOP = ROAD_BOTTOM;
export let VIEW_H = 900;
export let WORLD_SCALE = 1;

export function setRoadLayout(w: number, h: number): void {
  const portrait = w < h * 0.9;
  VIEW_H = h;
  if (portrait) {
    // На вертикальном экране дорога выше и чуть уже по масштабу объектов.
    WORLD_SCALE = clamp(w / 750, 0.42, 0.72);
    ROAD_TOP = Math.round(h * 0.53);
    ROAD_BOTTOM = Math.round(h * 0.79);
  } else {
    WORLD_SCALE = clamp(h / 900, 0.4, 1.6);
    ROAD_TOP = Math.round(548 * WORLD_SCALE);
    ROAD_BOTTOM = Math.round(808 * WORLD_SCALE);
  }
  LANE_H = (ROAD_BOTTOM - ROAD_TOP) / 3;
  SIDEWALK_TOP = ROAD_BOTTOM;
}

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
  const S = WORLD_SCALE;

  // Дальний тротуар.
  ctx.fillStyle = '#cfc8ba';
  ctx.fillRect(0, ROAD_TOP - 34 * S, w, 34 * S);
  ctx.fillStyle = '#eee8dc';
  ctx.fillRect(0, ROAD_TOP - 34 * S, w, Math.max(2, 6 * S));
  // Снежные наносы у бордюра.
  ctx.fillStyle = 'rgba(245,241,233,0.85)';
  for (let x = -((scroll * 0.9 * S) % (140 * S)); x < w; x += 140 * S) {
    ctx.beginPath();
    ctx.ellipse(x + 70 * S, ROAD_TOP - 32 * S, 80 * S, 8 * S, 0, 0, Math.PI * 2);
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
    ctx.lineWidth = 8 * S;
    for (let x = -((scroll * 0.32 * S) % (760 * S)); x < w + 760 * S; x += 760 * S) {
      ctx.beginPath();
      ctx.moveTo(x - 100 * S, ROAD_TOP);
      ctx.lineTo(x + 260 * S, ROAD_BOTTOM);
      ctx.stroke();
    }
  }

  // Пятна и заплатки.
  const patchRng = makeRng(991);
  for (let i = 0; i < 8; i += 1) {
    const x = ((patchRng() * 9000 * S + scroll * 0.94 * S) % (w + 900 * S)) - 450 * S;
    const y = ROAD_TOP + 20 * S + patchRng() * (ROAD_BOTTOM - ROAD_TOP - 40 * S);
    ctx.fillStyle = `rgba(10,15,20,${0.12 + patchRng() * 0.1})`;
    ctx.beginPath();
    ctx.ellipse(x, y, (50 + patchRng() * 80) * S, (8 + patchRng() * 12) * S, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Следы шин.
  ctx.fillStyle = 'rgba(10,15,20,0.08)';
  for (const lane of [0, 1, 2]) {
    const cy = laneCenter(lane);
    ctx.fillRect(0, cy - 26 * S, w, 9 * S);
    ctx.fillRect(0, cy + 17 * S, w, 9 * S);
  }

  // Трамвайные рельсы в средней полосе.
  const railY = laneCenter(1);
  ctx.strokeStyle = 'rgba(185,198,205,0.2)';
  ctx.lineWidth = Math.max(1, 2 * S);
  for (const dy of [-22, 18]) {
    ctx.beginPath();
    ctx.moveTo(0, railY + dy * S);
    ctx.lineTo(w, railY + dy * S);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(10,14,18,0.1)';
  for (let x = -((scroll * 0.99 * S) % (96 * S)); x < w; x += 96 * S) {
    ctx.fillRect(x, railY - 16 * S, 3 * S, 32 * S);
  }
  ctx.fillStyle = 'rgba(180,195,205,0.1)';
  for (const dy of [-22, 18]) ctx.fillRect(0, railY + dy * S - 1, w, 1);

  // Отражения фонарей на мокром асфальте.
  const reflOffset = (scroll * 0.98 * S) % (540 * S);
  for (let x = -reflOffset; x < w; x += 540 * S) {
    const gx = x + 160 * S;
    const rg = ctx.createLinearGradient(0, ROAD_BOTTOM - 18 * S, 0, ROAD_BOTTOM + 100 * S);
    rg.addColorStop(0, rgba(pal.lamp, 0.1));
    rg.addColorStop(1, rgba(pal.lamp, 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(gx, ROAD_BOTTOM - 2 * S, 30 * S, 62 * S, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ночная синева и лёгкий блик.
  const sheen = ctx.createLinearGradient(0, ROAD_TOP, 0, ROAD_BOTTOM);
  sheen.addColorStop(0, 'rgba(120,170,200,0.035)');
  sheen.addColorStop(0.55, 'rgba(120,170,200,0.01)');
  sheen.addColorStop(1, 'rgba(120,170,200,0.03)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, ROAD_TOP, w, ROAD_BOTTOM - ROAD_TOP);

  // Разметка. Границы полос должны читаться с первого взгляда, особенно
  // на телефоне: тонкие пунктиры терялись на тёмном асфальте.
  const dash = 74 * S;
  const gap = 58 * S;
  const offset = (scroll * S) % (dash + gap);
  ctx.fillStyle = 'rgba(240,234,220,0.72)';
  for (const y of [ROAD_TOP + LANE_H, ROAD_TOP + LANE_H * 2]) {
    for (let x = -offset; x < w + dash; x += dash + gap) {
      ctx.fillRect(x, y - 2 * S, dash, Math.max(2, 4 * S));
    }
  }
  // Мягкая подсветка полосы, в которой едет маршрутка.
  const activeY = laneCenter(clamp(state.laneFloat, 0, 2));
  const glow = ctx.createLinearGradient(0, activeY - LANE_H * 0.46, 0, activeY + LANE_H * 0.46);
  glow.addColorStop(0, 'rgba(245,196,81,0)');
  glow.addColorStop(0.5, 'rgba(245,196,81,0.075)');
  glow.addColorStop(1, 'rgba(245,196,81,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, activeY - LANE_H * 0.46, w, LANE_H * 0.92);
  // Сплошная у тротуара.
  ctx.fillStyle = 'rgba(245,196,81,0.5)';
  ctx.fillRect(0, ROAD_BOTTOM - 5 * S, w, Math.max(2, 3 * S));

  // Края: снег и грязь.
  ctx.fillStyle = 'rgba(242,238,230,0.7)';
  for (let x = -((scroll * 0.92 * S) % (260 * S)); x < w; x += 260 * S) {
    ctx.beginPath();
    ctx.ellipse(x + 130 * S, ROAD_TOP + 4 * S, 160 * S, 6 * S, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Люки.
  const manholeOffset = (scroll * S) % (2800 * S);
  for (let x = -manholeOffset; x < w; x += 2800 * S) {
    const my = laneCenter(1) + 30 * S;
    ctx.strokeStyle = 'rgba(150,160,165,0.22)';
    ctx.lineWidth = Math.max(1, 2 * S);
    ctx.beginPath();
    ctx.ellipse(x + 900 * S, my, 18 * S, 7 * S, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Мост: деформационные швы.
  if (bridgeMix > 0.35) {
    ctx.save();
    ctx.globalAlpha = bridgeMix;
    ctx.strokeStyle = 'rgba(120,145,160,0.25)';
    ctx.lineWidth = Math.max(1, 3 * S);
    const jointOffset = (scroll * S) % (1400 * S);
    for (let x = -jointOffset; x < w; x += 1400 * S) {
      ctx.beginPath();
      ctx.moveTo(x, ROAD_TOP);
      ctx.lineTo(x + 26 * S, ROAD_BOTTOM);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Небольшие трещины.
  const crackRng = makeRng(313);
  ctx.strokeStyle = 'rgba(8,12,16,0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i += 1) {
    const x = ((crackRng() * 7000 * S + scroll * S) % (w + 400 * S)) - 200 * S;
    const y = ROAD_TOP + 30 * S + crackRng() * 200 * S;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 14 * S, y + 4 * S);
    ctx.lineTo(x + 20 * S, y + 13 * S);
    ctx.lineTo(x + 36 * S, y + 16 * S);
    ctx.stroke();
  }

  // Препятствия.
  for (const h of state.hazards) {
    const x = playerX + (h.z - scroll) * S;
    if (x < -260 * S || x > w + 260 * S) continue;
    const y = laneCenter(h.lane);
    if (h.kind === 'pothole') {
      drawPothole(ctx, x, y, h.seed, S);
    } else if (h.kind === 'cones') {
      drawCones(ctx, x, y, h.len, h.seed, S);
    } else {
      drawIce(ctx, x, y, h.len, h.seed, pal, time, S);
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
  ctx.fillRect(0, SIDEWALK_TOP + 8 * S, w, VIEW_H - SIDEWALK_TOP - 8 * S);
  // Бордюр.
  ctx.fillStyle = '#8e887c';
  ctx.fillRect(0, SIDEWALK_TOP, w, 9 * S);
  ctx.fillStyle = '#f2ede2';
  ctx.fillRect(0, SIDEWALK_TOP, w, 4 * S);
  // Плитка.
  ctx.strokeStyle = 'rgba(90,88,80,0.12)';
  ctx.lineWidth = 1;
  const tileOff = (scroll * 0.98 * S) % (90 * S);
  for (let x = -tileOff; x < w; x += 90 * S) {
    ctx.beginPath();
    ctx.moveTo(x, SIDEWALK_TOP + 10 * S);
    ctx.lineTo(x - 18 * S, VIEW_H);
    ctx.stroke();
  }
  for (let y = SIDEWALK_TOP + 34 * S; y < VIEW_H; y += 30 * S) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  // Снег на тротуаре.
  ctx.fillStyle = 'rgba(248,245,238,0.7)';
  for (let x = -((scroll * 0.93 * S) % (300 * S)); x < w; x += 300 * S) {
    ctx.beginPath();
    ctx.ellipse(x + 120 * S, SIDEWALK_TOP + 30 * S, 170 * S, 12 * S, 0, 0, Math.PI * 2);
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
    ctx.fillRect(0, SIDEWALK_TOP + 8 * S, w, VIEW_H - SIDEWALK_TOP - 8 * S);
    ctx.fillStyle = 'rgba(232,240,244,0.7)';
    for (let x = -((scroll * 0.96 * S) % (90 * S)); x < w; x += 90 * S) {
      ctx.fillRect(x, SIDEWALK_TOP + 14 * S, 62 * S, 2 * S);
    }
    ctx.fillStyle = 'rgba(10,14,18,0.2)';
    for (let x = -((scroll * 0.96 * S) % (180 * S)); x < w; x += 180 * S) {
      ctx.fillRect(x, SIDEWALK_TOP + 18 * S, 3 * S, VIEW_H - SIDEWALK_TOP);
    }
    // Перила.
    ctx.fillStyle = '#48555f';
    ctx.fillRect(0, SIDEWALK_TOP + 4 * S, w, 5 * S);
    ctx.fillStyle = 'rgba(230,240,245,0.75)';
    for (let x = -((scroll * 0.98 * S) % (54 * S)); x < w; x += 54 * S) {
      ctx.fillRect(x, SIDEWALK_TOP - 4 * S, 3 * S, 14 * S);
    }
    ctx.restore();
  }

  // Тени от фонарей.
  const lampOffset = (scroll * 0.98 * S) % (540 * S);
  for (let x = -lampOffset; x < w; x += 540 * S) {
    const lg = ctx.createRadialGradient(x + 70 * S, SIDEWALK_TOP + 40 * S, 4, x + 70 * S, SIDEWALK_TOP + 40 * S, 150 * S);
    lg.addColorStop(0, rgba(pal.lamp, 0.18));
    lg.addColorStop(1, rgba(pal.lamp, 0));
    ctx.fillStyle = lg;
    ctx.fillRect(x - 100 * S, SIDEWALK_TOP - 60 * S, 340 * S, 260 * S);
  }
}

function drawPothole(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  seed: number,
  S: number,
): void {
  const rng = makeRng(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(4,7,10,0.78)';
  ctx.beginPath();
  ctx.ellipse(0, 0, (30 + rng() * 10) * S, (10 + rng() * 4) * S, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,96,100,0.5)';
  ctx.lineWidth = Math.max(1, 1.5 * S);
  ctx.beginPath();
  ctx.ellipse(0, -S, (32 + rng() * 9) * S, (11 + rng() * 4) * S, 0.05, Math.PI, Math.PI * 2);
  ctx.stroke();
  // Трещины.
  ctx.strokeStyle = 'rgba(8,12,16,0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const a = rng() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 18 * S, Math.sin(a) * 5 * S);
    ctx.lineTo(Math.cos(a) * (34 + rng() * 16) * S, Math.sin(a) * (11 + rng() * 6) * S);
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
  S: number,
): void {
  const rng = makeRng(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(190,232,244,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 0, len * 0.45 * S, (16 + rng() * 6) * S, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,250,255,0.6)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const sx = -len * 0.3 * S + rng() * len * 0.6 * S;
    ctx.beginPath();
    ctx.moveTo(sx, (-10 + rng() * 20) * S);
    ctx.lineTo(sx + (30 + rng() * 40) * S, (-6 + rng() * 12) * S);
    ctx.stroke();
  }
  // Блик.
  ctx.fillStyle = `rgba(255,255,255,${0.12 + Math.sin(time * 2 + seed) * 0.05})`;
  ctx.beginPath();
  ctx.ellipse(-len * 0.1 * S, -4 * S, len * 0.16 * S, 3 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCones(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  seed: number,
  S: number,
): void {
  const rng = makeRng(seed);
  const count = 8;
  for (let i = 0; i < count; i += 1) {
    const cx = x + (i / count - 0.5) * len * S;
    const s = 14 * S;
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, y + s * 0.8, s * 0.9, s * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e3543c';
    ctx.beginPath();
    ctx.moveTo(cx, y - s * 1.25);
    ctx.lineTo(cx - s * 0.5, y + s * 0.5);
    ctx.lineTo(cx + s * 0.5, y + s * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f6efdf';
    ctx.fillRect(cx - s * 0.32, y - s * 0.35, s * 0.64, s * 0.26);
  }
  // Отбойник.
  const bx = x + len * 0.5 * S + 16 * S;
  ctx.fillStyle = '#e3543c';
  ctx.fillRect(bx - 34 * S, y - 20 * S, 68 * S, 8 * S);
  ctx.fillStyle = '#f6efdf';
  for (let i = 0; i < 4; i += 1) {
    ctx.fillRect(bx - 34 * S + i * 17 * S, y - 20 * S, 8 * S, 8 * S);
  }
  ctx.fillStyle = '#f5c451';
  ctx.font = `900 ${Math.max(6, 9 * S)}px Unbounded, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('РЕМОНТ', bx, y - 30 * S);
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
  const S = WORLD_SCALE;
  ctx.fillStyle = rgba(pal.snow, 0.82);
  for (let x = -((scroll * 0.97 * S) % (220 * S)); x < w; x += 220 * S) {
    ctx.beginPath();
    ctx.ellipse(x + 110 * S, y, 120 * S, 9 * S, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Подсказка у остановки: где тормозить, когда полоса и скорость готовы.
 * Раньше идеальная остановка требовала ≤8 км/ч, но игрок этого не видел.
 */
export function drawStopApproach(
  ctx: CanvasRenderingContext2D,
  x: number,
  dist: number,
  speed: number,
  laneFloat: number,
  w: number,
  S: number,
): void {
  if (dist < -700 || dist > 7000) return;
  if (x < -320 * S || x > w + 320 * S) return;
  const y = laneCenter(2);
  const fade = clamp(1 - Math.max(0, dist - 4200) / 2800, 0, 1);
  const laneReady = laneFloat > STOP_RULES.boardLane;
  const slow = speed <= STOP_RULES.boardSpeed;
  const perfect = speed <= STOP_RULES.perfectSpeed && laneFloat > STOP_RULES.perfectLane;
  ctx.save();
  ctx.globalAlpha = fade;

  // Стоп-линия и карман остановки.
  ctx.strokeStyle = perfect
    ? 'rgba(127,214,168,0.95)'
    : laneReady && slow
      ? 'rgba(245,196,81,0.9)'
      : 'rgba(245,196,81,0.55)';
  ctx.lineWidth = Math.max(2, 4 * S);
  ctx.setLineDash([16 * S, 8 * S]);
  ctx.beginPath();
  ctx.moveTo(x, y - LANE_H * 0.43);
  ctx.lineTo(x, y + LANE_H * 0.43);
  ctx.stroke();
  ctx.setLineDash([]);

  // Шевроны перед карманом: подсказывают прижаться вниз.
  if (dist > 0) {
    ctx.strokeStyle = laneReady ? 'rgba(127,214,168,0.7)' : 'rgba(245,196,81,0.62)';
    ctx.lineWidth = Math.max(2, 3 * S);
    for (let i = 0; i < 3; i += 1) {
      const cx = x - (90 + i * 74) * S;
      ctx.beginPath();
      ctx.moveTo(cx - 16 * S, y - 14 * S);
      ctx.lineTo(cx, y);
      ctx.lineTo(cx - 16 * S, y + 14 * S);
      ctx.stroke();
    }
  }

  // Подпись состояния — коротко, без абзацев.
  const label = perfect ? 'ИДЕАЛЬНО' : laneReady && slow ? 'СТОП' : 'ВНИЗ · ТОРМОЗ';
  const color = perfect ? '#7fd6a8' : laneReady && slow ? '#f5c451' : '#ffb4a2';
  ctx.fillStyle = color;
  ctx.font = `900 ${Math.max(7, 11 * S)}px Unbounded, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, x, y - LANE_H * 0.5);
  ctx.restore();
}
