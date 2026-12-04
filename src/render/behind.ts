import type { GameState, PassengerKind, StopDef, TrafficCar } from '../game/types';
import { ROUTE } from '../game/route';
import type { Palette } from './theme';
import { PALETTES, SKIN, COAT, rgba } from './theme';
import { hash2, makeRng, clamp } from '../utils/math';
import {
  type Camera3D,
  laneX,
  laneWidth,
  projectZ,
  roadEdge,
  roadNearScale,
} from './perspective';
import { drawPlayerVan, drawTrafficRear } from './cars';

/* ------------------------------------------------------------------ */
/*  Небо, дальний город                                                */
/* ------------------------------------------------------------------ */

export function drawSkyRear(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  district: 'center' | 'bridge' | 'left',
  bridgeMix: number,
  time: number,
): void {
  const pal = PALETTES[district];
  const sky = ctx.createLinearGradient(0, 0, 0, cam.horizon + 40);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.55, pal.skyMid);
  sky.addColorStop(1, pal.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, cam.w, cam.horizon + 40);

  // Луна/солнце над городом.
  const sunX = cam.w * (cam.portrait ? 0.24 : 0.7);
  const sunY = cam.horizon * 0.42;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, cam.w * 0.3);
  glow.addColorStop(0, rgba(pal.sun, 0.38));
  glow.addColorStop(0.3, rgba(pal.sun, 0.12));
  glow.addColorStop(1, rgba(pal.sun, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, cam.w, cam.horizon);
  ctx.fillStyle = rgba(pal.sun, 0.82);
  ctx.beginPath();
  ctx.arc(sunX, sunY, cm(cam, 16), 0, Math.PI * 2);
  ctx.fill();

  // Дальний силуэт города.
  const rng = makeRng(771 + district.length * 13);
  const baseY = cam.horizon + 2;
  let x = -20;
  while (x < cam.w + 20) {
    const bw = 16 + rng() * 46;
    const bh = 14 + rng() * 84;
    const shade = rng() > 0.5 ? pal.far : pal.farLit;
    ctx.fillStyle = shade;
    ctx.fillRect(x, baseY - bh, bw, bh + 30);
    // Окна.
    if (bh > 30) {
      for (let wy = baseY - bh + 8; wy < baseY - 6; wy += 10) {
        for (let wx = x + 4; wx < x + bw - 4; wx += 8) {
          if (rng() > 0.55) {
            ctx.fillStyle = rng() > 0.2 ? pal.window : pal.windowAlt;
            ctx.globalAlpha = 0.25 + rng() * 0.4;
            ctx.fillRect(wx, wy, 2, 3);
          }
        }
      }
      ctx.globalAlpha = 1;
    }
    // Дымки.
    if (rng() > 0.82) {
      ctx.fillStyle = rgba(pal.snow, 0.08);
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(x + bw / 2 + Math.sin(time * 0.2 + i) * 5, baseY - bh - 12 - i * 14, 7 + i * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    x += bw + 2 + rng() * 12;
  }

  // Вода под мостом по бокам.
  if (bridgeMix > 0.01) {
    ctx.save();
    ctx.globalAlpha = bridgeMix;
    const water = ctx.createLinearGradient(0, cam.horizon, 0, cam.h);
    water.addColorStop(0, '#102738');
    water.addColorStop(1, '#07131c');
    ctx.fillStyle = water;
    ctx.fillRect(0, cam.horizon, cam.w, cam.h - cam.horizon);
    // Лунная дорожка.
    for (let i = 0; i < 18; i += 1) {
      const y = cam.horizon + 10 + i * (cam.h - cam.horizon) / 22;
      const half = 20 + i * 7 + Math.sin(time + i) * 8;
      ctx.fillStyle = rgba(pal.sun, 0.06);
      ctx.fillRect(sunX - half, y, half * 2, 1.5);
    }
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ */
/*  Улица: дома, вывески, фонари                                       */
/* ------------------------------------------------------------------ */

const SIGNS = [
  'БУЛОЧНАЯ',
  'АПТЕКА',
  'ХЛЕБ',
  'РЕМОНТ',
  'КНИГИ',
  'ПИРОЖКИ',
  'ОМСК',
  'ТЕПЛО',
  'ШИНЫ',
  'ЧАЙ',
  'МОРОЖЕНОЕ',
  'САЛОН',
  'ОМСКИЕ КУРАНТЫ',
  'САЛАМАНДРА',
  'КАМЕРГЕРСКИЙ',
  'МОСКОВСКИЕ РЯДЫ',
  'ПТИЧЬЯ ГАВАНЬ',
];

export function drawStreetRear(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  state: GameState,
  pal: Palette,
  time: number,
  menu: boolean,
): void {
  const step = 700;
  const start = Math.floor((cam.playerZ - 900) / step) * step;
  const end = cam.playerZ + cam.viewDistance + step;
  const rows: number[] = [];
  for (let z = start; z <= end; z += step) rows.push(z);
  const bridge = bridgeMixAt(state.z);

  // Дальние дома к ближним. На мосту город расступается.
  if (bridge < 0.55) {
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      drawBuildingRow(ctx, cam, rows[i], cam.playerZ, pal, time, menu);
    }
  }

  // Мостовые опоры и ванты.
  if (bridge > 0.01) drawBridgeRear(ctx, cam, state, pal, bridge, time);

  // Припаркованные машины у тротуаров — город не пустует.
  if (bridge < 0.5) drawParkedCars(ctx, cam, rows, pal, time);

  // Крупные городские объекты.
  drawLandmark(ctx, cam, state, pal, time, 'tara', 6_200, 1.1);
  drawLandmark(ctx, cam, state, pal, time, 'omsk', 8_500, 1.0);
  drawLandmark(ctx, cam, state, pal, time, 'theater', 14_500, 1.15);
  drawLandmark(ctx, cam, state, pal, time, 'luba', 34_000, 0.55);
  drawLandmark(ctx, cam, state, pal, time, 'fire', 52_000, 1.0);
  drawLandmark(ctx, cam, state, pal, time, 'factory', 119_000, 1.2);
  drawLandmark(ctx, cam, state, pal, time, 'depot', 143_000, 1.3);
  drawGantries(ctx, cam, pal);

  // Пешеходы на тротуарах.
  drawSidewalkPeople(ctx, cam, rows, pal, time);

  // Фонари вдоль дороги.
  drawLampsRear(ctx, cam, state, pal, time);
}

function cm(cam: Camera3D, v: number): number {
  return v * Math.min(1.35, Math.max(0.72, cam.w / 1400));
}

function drawParkedCars(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  rows: number[],
  pal: Palette,
  time: number,
): void {
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const z = rows[i] + 260;
    const p = projectZ(cam, z);
    if (!p || p.scale < 0.12) continue;
    const edge = roadEdge(cam, p.scale);
    for (const side of [-1, 1] as const) {
      const roll = hash2(Math.floor(z / 700) + 101, side + 7);
      if (roll < 0.55) continue;
      const unit = cam.roadWidth * 0.28 * p.scale;
      const x = side < 0
        ? edge.left - cam.roadWidth * 0.05 * p.scale
        : edge.right + cam.roadWidth * 0.05 * p.scale;
      const car: TrafficCar = {
        id: 80_000 + i * 2 + (side > 0 ? 1 : 0),
        lane: 0,
        laneFrom: 0,
        laneTo: 0,
        laneT: 1,
        z,
        speed: 0,
        kind: roll > 0.85 ? 'hatch' : 'car',
        color: Math.floor(roll * 6),
        len: 190,
        height: 82,
        hit: true,
        blink: 0,
        laneChangeIn: 99,
        wobble: 0,
      };
      drawTrafficRear({ ctx, x, y: p.y, unit, car, time, pal });
    }
  }
}

function bridgeMixAt(z: number): number {
  if (z < 62_000) return 0;
  if (z < 71_000) return (z - 62_000) / 9_000;
  if (z < 99_000) return 1;
  if (z < 109_000) return 1 - (z - 99_000) / 10_000;
  return 0;
}

function drawBuildingRow(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  z: number,
  playerZ: number,
  pal: Palette,
  time: number,
  menu: boolean,
): void {
  const p = projectZ(cam, z);
  if (!p || p.scale < 0.035) return;
  const scale = p.scale;
  const edge = roadEdge(cam, scale);
  const sidewalk = cam.roadWidth * 0.075 * scale;
  const seed = Math.floor(z / 700) + 13;
  const leftH = 80 + hash2(seed, 1) * 210;
  const rightH = 80 + hash2(seed, 2) * 240;
  const leftW = cam.roadWidth * (0.08 + hash2(seed, 3) * 0.1) * scale;
  const rightW = cam.roadWidth * (0.08 + hash2(seed, 4) * 0.1) * scale;

  drawFacade(ctx, cam, edge.left - sidewalk - leftW, p.y, leftW, leftH * scale, pal, seed, true, time, menu);
  drawFacade(ctx, cam, edge.right + sidewalk, p.y, rightW, rightH * scale, pal, seed + 51, false, time, menu);
}

function drawFacade(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  x: number,
  groundY: number,
  w: number,
  h: number,
  pal: Palette,
  seed: number,
  left: boolean,
  time: number,
  menu: boolean,
): void {
  if (w < 3 || h < 3) return;
  const rng = makeRng(seed * 7919 + 17);
  const top = groundY - h;
  const body = left ? pal.mid : pal.near;
  ctx.fillStyle = body;
  ctx.fillRect(x, top, w, h);
  // Цоколь и тень у земли.
  ctx.fillStyle = 'rgba(6,10,14,0.35)';
  ctx.fillRect(x, groundY - Math.max(2, h * 0.035), w, Math.max(2, h * 0.035));
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.5, groundY, w * 0.62, Math.max(1, h * 0.025), 0, 0, Math.PI * 2);
  ctx.fill();
  // Крыша и снег.
  ctx.fillStyle = 'rgba(10,14,20,0.35)';
  ctx.fillRect(x, top, w, Math.max(2, h * 0.06));
  ctx.fillStyle = rgba(pal.snow, 0.9);
  ctx.fillRect(x - w * 0.02, top - Math.max(1, h * 0.02), w * 1.04, Math.max(1.2, h * 0.035));
  // Окна.
  const cols = clamp(Math.floor(w / Math.max(5, cm(cam, 20))), 2, 7);
  const rows = clamp(Math.floor(h / Math.max(7, cm(cam, 26))), 2, 8);
  const gapX = w / cols;
  const gapY = h / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const wx = x + gapX * c + gapX * 0.26;
      const wy = top + gapY * r + gapY * 0.22;
      const ww = gapX * 0.48;
      const wh = gapY * 0.48;
      const on = rng() > 0.28;
      if (on) {
        ctx.fillStyle = rng() > 0.22 ? pal.window : pal.windowAlt;
        ctx.globalAlpha = 0.55 + rng() * 0.4;
      } else {
        ctx.fillStyle = 'rgba(10,16,22,0.5)';
        ctx.globalAlpha = 1;
      }
      ctx.fillRect(wx, wy, ww, wh);
      ctx.globalAlpha = 1;
      // Рамы.
      if (w > 12) {
        ctx.strokeStyle = 'rgba(10,15,20,0.3)';
        ctx.lineWidth = Math.max(0.5, w * 0.01);
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.beginPath();
        ctx.moveTo(wx + ww / 2, wy);
        ctx.lineTo(wx + ww / 2, wy + wh);
        ctx.stroke();
      }
    }
  }

  // Табличка.
  if (scaleSign(w, h) && rng() > 0.48) {
    const text = SIGNS[Math.floor(rng() * SIGNS.length)];
    const sw = Math.min(w * 0.86, cm(cam, 90));
    const sh = Math.max(5, Math.min(h * 0.16, cm(cam, 18)));
    ctx.fillStyle = 'rgba(10,16,22,0.82)';
    ctx.fillRect(x + w / 2 - sw / 2, top + h * 0.08, sw, sh);
    ctx.strokeStyle = rgba(pal.window, 0.7);
    ctx.lineWidth = Math.max(0.5, sh * 0.06);
    ctx.strokeRect(x + w / 2 - sw / 2, top + h * 0.08, sw, sh);
    ctx.fillStyle = pal.window;
    ctx.font = `800 ${Math.max(3, sh * 0.55)}px Onest, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, top + h * 0.08 + sh / 2);
  }

  // Тёплый отсвет на снегу у подъезда.
  if (h > 30) {
    const g = ctx.createRadialGradient(x + w * 0.5, groundY, 1, x + w * 0.5, groundY, w * 0.9);
    g.addColorStop(0, rgba(pal.window, 0.14));
    g.addColorStop(1, rgba(pal.window, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - w * 0.4, groundY - h * 0.5, w * 1.8, h * 0.8);
  }
  // Дымок.
  if (rng() > 0.86 && h > 40 && !menu) {
    for (let i = 0; i < 3; i += 1) {
      const t = (time * 0.2 + i * 0.3) % 1;
      ctx.fillStyle = `rgba(220,220,215,${0.07 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(x + w * 0.72 + Math.sin(time + i) * 4, top - 8 - t * h * 0.5, 4 + t * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function scaleSign(w: number, h: number): boolean {
  return w > 34 && h > 38;
}

const GANTRIES = [
  { z: 34_500, text: 'ЛЮБИНСКИЙ ПРОСПЕКТ' },
  { z: 68_500, text: 'ЛЕНИНГРАДСКИЙ МОСТ' },
  { z: 104_500, text: 'ЛЕВЫЙ БЕРЕГ' },
  { z: 141_500, text: 'АВТОПАРК №7' },
];

function drawGantries(ctx: CanvasRenderingContext2D, cam: Camera3D, pal: Palette): void {
  for (const g of GANTRIES) {
    const p = projectZ(cam, g.z);
    if (!p || p.scale < 0.045) continue;
    const edge = roadEdge(cam, p.scale);
    const poleH = cam.roadWidth * 0.3 * p.scale;
    const beamY = p.y - poleH;
    ctx.strokeStyle = 'rgba(28,36,44,0.92)';
    ctx.lineWidth = Math.max(1.2, 4 * p.scale);
    ctx.beginPath();
    ctx.moveTo(edge.left, p.y);
    ctx.lineTo(edge.left, beamY);
    ctx.moveTo(edge.right, p.y);
    ctx.lineTo(edge.right, beamY);
    ctx.stroke();
    // Балка.
    ctx.lineWidth = Math.max(1.5, 6 * p.scale);
    ctx.beginPath();
    ctx.moveTo(edge.left, beamY);
    ctx.lineTo(edge.right, beamY);
    ctx.stroke();
    // Табличка.
    const sw = Math.min(cam.roadWidth * 0.62 * p.scale, cam.w * 0.7);
    const sh = Math.max(9, poleH * 0.3);
    ctx.fillStyle = '#101820';
    ctx.fillRect(cam.w / 2 - sw / 2, beamY - sh, sw, sh);
    ctx.strokeStyle = rgba(pal.window, 0.75);
    ctx.lineWidth = Math.max(0.5, 1.5 * p.scale);
    ctx.strokeRect(cam.w / 2 - sw / 2, beamY - sh, sw, sh);
    ctx.fillStyle = pal.window;
    ctx.font = `900 ${Math.max(4, sh * 0.5)}px Onest, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.text, cam.w / 2, beamY - sh / 2);
    // Фонари на балке.
    ctx.fillStyle = '#f5c451';
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(edge.left + (edge.right - edge.left) * (0.25 + i * 0.25), beamY + Math.max(2, 3 * p.scale), Math.max(1, 2 * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSidewalkPeople(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  rows: number[],
  pal: Palette,
  time: number,
): void {
  if (bridgeMixAt(cam.playerZ) > 0.35) return;
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const z = rows[i] + 380;
    const p = projectZ(cam, z);
    if (!p || p.scale < 0.16) continue;
    const seed = Math.floor(z / 700);
    for (const side of [-1, 1] as const) {
      // Не ставим людей поверх припаркованных машин.
      if (hash2(seed + 101, side + 7) >= 0.55) continue;
      const roll = hash2(seed + 211, side + 3);
      if (roll < 0.62) continue;
      const edge = roadEdge(cam, p.scale);
      const x = side < 0
        ? edge.left - cam.roadWidth * 0.055 * p.scale
        : edge.right + cam.roadWidth * 0.055 * p.scale;
      const kind: PassengerKind = roll > 0.9 ? 'babushka' : roll > 0.8 ? 'student' : roll > 0.72 ? 'worker' : 'student';
      drawPersonBack(ctx, x, p.y, cam.roadWidth * p.scale, kind, seed * 3 + side, time, pal);
    }
  }
}


/* ------------------------------------------------------------------ */
/*  Мост                                                              */
/* ------------------------------------------------------------------ */

function drawBridgeRear(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  state: GameState,
  pal: Palette,
  mix: number,
  time: number,
): void {
  ctx.save();
  ctx.globalAlpha = mix;
  const towers = [70_000, 82_000, 96_000, 108_000];
  for (const tz of towers) {
    const p = projectZ(cam, tz);
    if (!p || p.scale < 0.04) continue;
    const edge = roadEdge(cam, p.scale);
    for (const side of [-1, 1]) {
      const x = side < 0 ? edge.left - cm(cam, 34) : edge.right + cm(cam, 34);
      const h = cm(cam, 220) * p.scale;
      const w = cm(cam, 14) * p.scale;
      ctx.fillStyle = '#2b3742';
      ctx.fillRect(x - w / 2, p.y - h, w, h);
      ctx.fillStyle = '#465562';
      ctx.fillRect(x - w / 2, p.y - h, w, Math.max(1, h * 0.04));
      // Ванты.
      ctx.strokeStyle = 'rgba(170,200,215,0.36)';
      ctx.lineWidth = Math.max(0.5, 1.5 * p.scale);
      for (let i = 1; i <= 5; i += 1) {
        const yy = p.y - h + (h / 6) * i;
        ctx.beginPath();
        ctx.moveTo(x, yy);
        ctx.lineTo(edge.right + cm(cam, 90) * p.scale, p.y - cm(cam, 8));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, yy);
        ctx.lineTo(edge.left - cm(cam, 90) * p.scale, p.y - cm(cam, 8));
        ctx.stroke();
      }
    }
  }
  // Перила по краям дороги.
  const near = projectZ(cam, state.z + 100);
  if (near) {
    const edge = roadEdge(cam, near.scale);
    ctx.strokeStyle = 'rgba(190,215,225,0.38)';
    ctx.lineWidth = Math.max(1, 2 * near.scale);
    ctx.beginPath();
    ctx.moveTo(edge.left, near.y);
    ctx.lineTo(edge.left + cam.roadWidth * 0.06, near.y);
    ctx.moveTo(edge.right, near.y);
    ctx.lineTo(edge.right - cam.roadWidth * 0.06, near.y);
    ctx.stroke();
  }
  // Столбики ограждения вдоль моста.
  const step = 230;
  const first = Math.floor(cam.playerZ / step) * step;
  for (let z = first; z < cam.playerZ + cam.viewDistance; z += step) {
    const p = projectZ(cam, z);
    if (!p || p.scale < 0.06) continue;
    const edge = roadEdge(cam, p.scale);
    const h = cm(cam, 10) * p.scale;
    ctx.strokeStyle = 'rgba(155,190,205,0.32)';
    ctx.lineWidth = Math.max(0.6, 1.2 * p.scale);
    for (const x of [edge.left, edge.right]) {
      ctx.beginPath();
      ctx.moveTo(x, p.y);
      ctx.lineTo(x, p.y - h);
      ctx.stroke();
    }
  }
  void pal;
  void time;
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Дорога                                                             */
/* ------------------------------------------------------------------ */

export function drawRoadRear(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  state: GameState,
  pal: Palette,
  time: number,
  bridgeMix = 0,
): void {
  const edgePlayer = roadEdge(cam, 1);
  const near = roadNearScale(cam, cam.h);
  const bottomHalf = (cam.roadWidth / 2) * near;

  // Тротуары/обочины.
  const sidewalk = cam.roadWidth * 0.13;
  const sidePath = (side: -1 | 1): void => {
    const outerX = side < 0 ? 0 : cam.w;
    ctx.beginPath();
    ctx.moveTo(outerX, cam.horizon);
    ctx.lineTo(cam.w / 2, cam.horizon);
    ctx.lineTo(side < 0 ? edgePlayer.left : edgePlayer.right, cam.playerY);
    ctx.lineTo(cam.w / 2 + side * (bottomHalf + sidewalk), cam.h);
    ctx.lineTo(outerX, cam.h);
    ctx.closePath();
  };
  ctx.fillStyle = pal.snowShade;
  const sideGrad = (side: -1 | 1): CanvasGradient => {
    const inner = side < 0 ? edgePlayer.left : edgePlayer.right;
    const outer = side < 0 ? 0 : cam.w;
    const g = ctx.createLinearGradient(outer, 0, inner, 0);
    g.addColorStop(0, 'rgba(12,17,24,0.9)');
    g.addColorStop(0.45, 'rgba(42,45,48,0.94)');
    g.addColorStop(0.82, 'rgba(92,90,84,0.94)');
    g.addColorStop(1, pal.snow);
    return g;
  };
  ctx.fillStyle = sideGrad(-1);
  sidePath(-1);
  ctx.fill();
  ctx.fillStyle = sideGrad(1);
  sidePath(1);
  ctx.fill();
  // Снежный край у бордюра.
  ctx.fillStyle = rgba(pal.snow, 0.92);
  ctx.globalAlpha = 0.7;
  ctx.save();
  sidePath(-1);
  ctx.clip();
  ctx.fillRect(edgePlayer.left - cam.w * 0.065, cam.horizon, cam.w * 0.065, cam.h - cam.horizon);
  ctx.restore();
  ctx.save();
  sidePath(1);
  ctx.clip();
  ctx.fillRect(edgePlayer.right, cam.horizon, cam.w * 0.065, cam.h - cam.horizon);
  ctx.restore();
  ctx.globalAlpha = 1;

  // Мост: вместо тротуаров — вода и перила.
  if (bridgeMix > 0.01) {
    ctx.save();
    ctx.globalAlpha = bridgeMix;
    const water = ctx.createLinearGradient(0, cam.horizon, 0, cam.h);
    water.addColorStop(0, '#123044');
    water.addColorStop(1, '#07151f');
    ctx.fillStyle = water;
    sidePath(-1);
    ctx.fill();
    sidePath(1);
    ctx.fill();
    const edge = roadEdge(cam, 1);
    for (const side of [-1, 1] as const) {
      const ex = side < 0 ? edge.left : edge.right;
      ctx.strokeStyle = 'rgba(185,210,222,0.55)';
      ctx.lineWidth = Math.max(1, cam.w * 0.0018);
      ctx.beginPath();
      ctx.moveTo(cam.w / 2 + side * (cam.roadWidth / 2) * 0.05, cam.horizon + 4);
      ctx.lineTo(ex, cam.playerY);
      ctx.lineTo(ex + side * sidewalk * 0.4, cam.h);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Асфальт.
  const asphalt = ctx.createLinearGradient(0, cam.horizon, 0, cam.h);
  asphalt.addColorStop(0, pal.asphaltLight);
  asphalt.addColorStop(0.45, pal.asphalt);
  asphalt.addColorStop(1, '#151b23');
  ctx.fillStyle = asphalt;
  ctx.beginPath();
  ctx.moveTo(cam.w / 2, cam.horizon);
  ctx.lineTo(edgePlayer.left, cam.playerY);
  ctx.lineTo(cam.w / 2 - bottomHalf, cam.h);
  ctx.lineTo(cam.w / 2 + bottomHalf, cam.h);
  ctx.lineTo(edgePlayer.right, cam.playerY);
  ctx.closePath();
  ctx.fill();

  // Блик на асфальте.
  const sheen = ctx.createLinearGradient(0, cam.horizon, 0, cam.h);
  sheen.addColorStop(0, 'rgba(140,180,210,0.05)');
  sheen.addColorStop(0.6, 'rgba(140,180,210,0.02)');
  sheen.addColorStop(1, 'rgba(140,180,210,0.08)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.moveTo(cam.w / 2, cam.horizon);
  ctx.lineTo(edgePlayer.left, cam.playerY);
  ctx.lineTo(cam.w / 2 - bottomHalf, cam.h);
  ctx.lineTo(cam.w / 2 + bottomHalf, cam.h);
  ctx.lineTo(edgePlayer.right, cam.playerY);
  ctx.closePath();
  ctx.fill();

  // Разметка.
  const dashLen = 115;
  const gap = 130;
  const period = dashLen + gap;
  const first = Math.floor(cam.playerZ / period) * period;
  for (const boundary of [0.5, 1.5]) {
    for (let z = first; z < cam.playerZ + cam.viewDistance; z += period) {
      const a = projectZ(cam, z);
      const b = projectZ(cam, z + dashLen);
      if (!a || !b) continue;
      const ax = cam.w / 2 + (boundary - 1) * (cam.roadWidth / 3) * a.scale;
      const bx = cam.w / 2 + (boundary - 1) * (cam.roadWidth / 3) * b.scale;
      ctx.strokeStyle = 'rgba(240,234,220,0.6)';
      ctx.lineWidth = Math.max(1, 5 * a.scale);
      ctx.beginPath();
      ctx.moveTo(ax, a.y);
      ctx.lineTo(bx, b.y);
      ctx.stroke();
    }
  }
  // Сплошные у тротуаров.
  for (const side of [-1, 1]) {
    const a = projectZ(cam, cam.playerZ);
    const b = projectZ(cam, cam.playerZ + cam.viewDistance);
    if (!a || !b) continue;
    const ax = cam.w / 2 + side * (cam.roadWidth / 2) * a.scale;
    const bx = cam.w / 2 + side * (cam.roadWidth / 2) * b.scale;
    ctx.strokeStyle = 'rgba(245,196,81,0.45)';
    ctx.lineWidth = Math.max(1.2, 5 * a.scale);
    ctx.beginPath();
    ctx.moveTo(ax, a.y);
    ctx.lineTo(bx, b.y);
    ctx.stroke();
  }

  // Трамвайные рельсы в средней полосе.
  ctx.strokeStyle = 'rgba(185,198,205,0.18)';
  ctx.lineWidth = Math.max(1, 3);
  for (const side of [-1, 1]) {
    const nx = cam.w / 2 + side * cam.roadWidth * 0.07;
    ctx.beginPath();
    ctx.moveTo(nx, cam.playerY);
    ctx.lineTo(cam.w / 2 + side * cam.roadWidth * 0.004, cam.horizon);
    ctx.stroke();
  }
  // Шпалы.
  for (let i = 0; i < 26; i += 1) {
    const z = cam.playerZ + 300 + i * 380;
    const p = projectZ(cam, z);
    if (!p) continue;
    const half = cam.roadWidth * 0.085 * p.scale;
    ctx.strokeStyle = 'rgba(10,14,18,0.16)';
    ctx.lineWidth = Math.max(0.6, 3 * p.scale);
    ctx.beginPath();
    ctx.moveTo(cam.w / 2 - half, p.y);
    ctx.lineTo(cam.w / 2 + half, p.y);
    ctx.stroke();
  }

  // Пятна, cracks, люки.
  const rng = makeRng(913);
  for (let i = 0; i < 26; i += 1) {
    const z = cam.playerZ + 500 + rng() * cam.viewDistance;
    const p = projectZ(cam, z);
    if (!p) continue;
    const lane = Math.floor(rng() * 3);
    const x = laneX(cam, lane, p.scale);
    const w = cm(cam, 28) * p.scale * (0.6 + rng());
    ctx.fillStyle = `rgba(8,12,16,${0.08 + rng() * 0.1})`;
    ctx.beginPath();
    ctx.ellipse(x, p.y, w, Math.max(1, w * 0.2), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ямы и лёд.
  for (const h of state.hazards) {
    const p = projectZ(cam, h.z);
    if (!p || p.scale < 0.035) continue;
    const x = laneX(cam, h.lane, p.scale);
    if (h.kind === 'pothole') {
      const w = cm(cam, 32) * p.scale;
      ctx.fillStyle = 'rgba(4,7,10,0.82)';
      ctx.beginPath();
      ctx.ellipse(x, p.y, w, w * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(105,112,116,0.45)';
      ctx.lineWidth = Math.max(0.5, 1.5 * p.scale);
      ctx.beginPath();
      ctx.ellipse(x, p.y - 1, w, w * 0.34, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    } else if (h.kind === 'cones') {
      // Перекрытие полосы: конусы, отбойник и знак ремонта.
      const count = 10;
      for (let i = 0; i < count; i += 1) {
        const z = h.z - h.len / 2 + (h.len / count) * i;
        const cp = projectZ(cam, z);
        if (!cp) continue;
        const cx = laneX(cam, h.lane, cp.scale);
        const s = Math.max(2, cm(cam, 18) * cp.scale);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.ellipse(cx, cp.y + 1, s * 0.7, s * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e3543c';
        ctx.beginPath();
        ctx.moveTo(cx, cp.y - s * 1.6);
        ctx.lineTo(cx - s * 0.55, cp.y);
        ctx.lineTo(cx + s * 0.55, cp.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f6efdf';
        ctx.fillRect(cx - s * 0.36, cp.y - s * 0.85, s * 0.72, s * 0.28);
      }
      // Отбойник у начала перекрытия.
      const sp = projectZ(cam, h.z - h.len / 2 - 120);
      if (sp) {
        const sx = laneX(cam, h.lane, sp.scale);
        const bw = laneWidth(cam, sp.scale) * 0.9;
        const bh = Math.max(3, cm(cam, 18) * sp.scale);
        ctx.fillStyle = '#e3543c';
        ctx.fillRect(sx - bw / 2, sp.y - bh * 2.2, bw, bh * 0.55);
        ctx.fillStyle = '#f6efdf';
        for (let i = 0; i < 5; i += 1) {
          ctx.fillRect(sx - bw / 2 + (bw / 5) * i, sp.y - bh * 2.2, bw / 10, bh * 0.55);
        }
        // Стрелка вправо.
        ctx.fillStyle = '#f5c451';
        ctx.fillRect(sx - bw * 0.34, sp.y - bh * 3.3, bw * 0.68, bh * 0.85);
        ctx.fillStyle = '#121820';
        ctx.font = `900 ${Math.max(4, bh * 0.5)}px Unbounded, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('→ РЕМОНТ', sx, sp.y - bh * 2.85);
      }
    } else {
      ctx.fillStyle = 'rgba(190,232,244,0.34)';
      ctx.beginPath();
      ctx.ellipse(x, p.y, cm(cam, 110) * p.scale, cm(cam, 28) * p.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${0.1 + Math.sin(time * 2 + h.seed) * 0.04})`;
      ctx.beginPath();
      ctx.ellipse(x - cm(cam, 18) * p.scale, p.y - 2, cm(cam, 30) * p.scale, cm(cam, 4) * p.scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Снежные наносы у бордюра.
  for (let i = 0; i < 40; i += 1) {
    const z = cam.playerZ + 200 + i * 300;
    const p = projectZ(cam, z);
    if (!p) continue;
    const edge = roadEdge(cam, p.scale);
    ctx.fillStyle = rgba(pal.snow, 0.65);
    ctx.beginPath();
    ctx.ellipse(edge.left + cm(cam, 10) * p.scale, p.y, cm(cam, 38) * p.scale, cm(cam, 5) * p.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(edge.right - cm(cam, 10) * p.scale, p.y, cm(cam, 38) * p.scale, cm(cam, 5) * p.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ------------------------------------------------------------------ */
/*  Остановки, ларёк, люди                                             */
/* ------------------------------------------------------------------ */

export function drawStopsRear(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  state: GameState,
  pal: Palette,
  time: number,
): void {
  for (let i = 0; i < ROUTE.stops.length; i += 1) {
    const stop = ROUTE.stops[i];
    const p = projectZ(cam, stop.at);
    if (!p || p.scale < 0.025) continue;
    drawStopBay(ctx, cam, stop, p.scale, state, i);
    drawShelterRear(ctx, cam, stop, i, p.y, p.scale, state, pal, time);
    drawWaitingPeople(ctx, cam, stop, i, state, pal, time);
  }
}

function drawStopBay(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  stop: StopDef,
  scale: number,
  state: GameState,
  index: number,
): void {
  if (state.served[index] || state.missed[index]) return;
  const z0 = stop.at - 900;
  const z1 = stop.at + 900;
  const a = projectZ(cam, z0);
  const b = projectZ(cam, z1);
  if (!a || !b) return;
  const ax = laneX(cam, 2, a.scale);
  const bx = laneX(cam, 2, b.scale);
  const aw = laneWidth(cam, a.scale) * 0.5;
  const bw = laneWidth(cam, b.scale) * 0.5;
  ctx.save();
  ctx.setLineDash([Math.max(2, 12 * scale), Math.max(2, 9 * scale)]);
  ctx.lineWidth = Math.max(1, 2.5 * scale);
  ctx.strokeStyle = 'rgba(245,196,81,0.8)';
  ctx.beginPath();
  ctx.moveTo(ax - aw, a.y);
  ctx.lineTo(bx - bw, b.y);
  ctx.lineTo(bx + bw, b.y);
  ctx.lineTo(ax + aw, a.y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(245,196,81,0.07)';
  ctx.fill();
  ctx.restore();
}

function drawShelterRear(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  stop: StopDef,
  index: number,
  groundY: number,
  scale: number,
  state: GameState,
  pal: Palette,
  time: number,
): void {
  const edge = roadEdge(cam, scale);
  const x = edge.right + cam.roadWidth * 0.035 * scale;
  const sw = cam.roadWidth * 0.11 * scale;
  const sh = cam.roadWidth * 0.115 * scale;
  const top = groundY - sh;
  const served = state.served[index];
  const missed = state.missed[index];
  const boarding = state.boarding?.stopIndex === index;

  ctx.save();
  // Навес.
  ctx.fillStyle = 'rgba(20,26,33,0.9)';
  ctx.fillRect(x - sw / 2, top, sw, Math.max(2, sh * 0.08));
  ctx.fillStyle = rgba(pal.snow, 0.9);
  ctx.fillRect(x - sw / 2, top - Math.max(1, sh * 0.04), sw, Math.max(1, sh * 0.04));
  // Стекло.
  ctx.fillStyle = boarding ? 'rgba(245,196,81,0.22)' : 'rgba(160,205,220,0.16)';
  ctx.fillRect(x - sw * 0.42, top + sh * 0.12, sw * 0.84, sh * 0.55);
  ctx.strokeStyle = 'rgba(190,220,230,0.24)';
  ctx.lineWidth = Math.max(0.5, 1.2 * scale);
  ctx.strokeRect(x - sw * 0.42, top + sh * 0.12, sw * 0.84, sh * 0.55);
  // Стойки.
  ctx.fillStyle = '#262f38';
  ctx.fillRect(x - sw * 0.46, top + sh * 0.1, Math.max(1, sw * 0.03), sh * 0.8);
  ctx.fillRect(x + sw * 0.43, top + sh * 0.1, Math.max(1, sw * 0.03), sh * 0.8);
  // Табличка.
  ctx.fillStyle = missed ? 'rgba(120,60,50,0.8)' : '#f5c451';
  ctx.fillRect(x - sw * 0.28, top + sh * 0.14, sw * 0.56, sh * 0.17);
  ctx.fillStyle = '#121820';
  ctx.font = `900 ${Math.max(3, sh * 0.1)}px Unbounded, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('347', x, top + sh * 0.225);
  // Название.
  ctx.fillStyle = 'rgba(246,239,223,0.82)';
  ctx.font = `800 ${Math.max(3, sh * 0.07)}px Onest, sans-serif`;
  ctx.fillText(stop.short, x, top + sh * 0.4);
  // Тёплый свет.
  const lg = ctx.createRadialGradient(x, groundY - sh * 0.2, 1, x, groundY - sh * 0.2, sw * 1.4);
  lg.addColorStop(0, rgba(pal.lamp, 0.18));
  lg.addColorStop(1, rgba(pal.lamp, 0));
  ctx.fillStyle = lg;
  ctx.fillRect(x - sw * 1.5, groundY - sh, sw * 3, sh * 2);
  if (missed) {
    ctx.fillStyle = 'rgba(227,84,60,0.9)';
    ctx.fillRect(x - sw * 0.4, top + sh * 0.36, sw * 0.8, Math.max(1, sh * 0.02));
  }
  ctx.restore();
  void served;
  void time;
}

function drawWaitingPeople(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  stop: StopDef,
  index: number,
  state: GameState,
  pal: Palette,
  time: number,
): void {
  const queue = state.queues[index] ?? [];
  if (queue.length === 0) return;
  const boarding = state.boarding?.stopIndex === index;
  const walkers = Math.min(queue.length, Math.max(0, ROUTE.capacity - state.onboard));
  for (let i = 0; i < Math.min(queue.length, 6); i += 1) {
    const person = queue[i];
    const z = stop.at + 40 + i * 95;
    const p = projectZ(cam, z);
    if (!p) continue;
    const pEdge = roadEdge(cam, p.scale);
    const walk = boarding && i < walkers
      ? Math.min(1, Math.max(0, (state.boarding?.t ?? 0) * 1.6 - i * 0.08))
      : 0;
    const fromX = pEdge.right + cam.roadWidth * 0.055 * p.scale;
    const targetX = laneX(cam, 2.35, p.scale);
    const x = fromX + (targetX - fromX) * walk;
    const y = p.y - walk * (p.y - cam.playerY) * 0.15;
    drawPersonBack(ctx, x, y, cam.roadWidth * p.scale, person.kind, index * 17 + i * 31, time, pal);
  }
}

function drawPersonBack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  unit: number,
  kind: PassengerKind,
  seed: number,
  time: number,
  pal: Palette,
): void {
  const rng = makeRng(seed * 13 + 3);
  const w = Math.max(4, unit * 0.055);
  const h = w * 3.7;
  const coat = COAT[Math.floor(rng() * COAT.length)];
  const skin = SKIN[Math.floor(rng() * SKIN.length)];
  const bob = Math.sin(time * 2.1 + seed) * Math.min(1, w * 0.04);

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 1, w * 0.8, w * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ноги.
  ctx.strokeStyle = '#23262c';
  ctx.lineWidth = Math.max(1, w * 0.22);
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, -h * 0.2);
  ctx.lineTo(-w * 0.3, 0);
  ctx.moveTo(w * 0.2, -h * 0.2);
  ctx.lineTo(w * 0.3, 0);
  ctx.stroke();
  // Пальто.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.roundRect?.(-w * 0.5, -h * 0.82, w, h * 0.64, w * 0.25);
  if (!ctx.roundRect) {
    ctx.rect(-w * 0.5, -h * 0.82, w, h * 0.64);
  }
  ctx.fill();
  // Руки.
  ctx.strokeStyle = coat;
  ctx.lineWidth = Math.max(1, w * 0.2);
  ctx.beginPath();
  ctx.moveTo(-w * 0.45, -h * 0.65);
  ctx.lineTo(-w * 0.55, -h * 0.3);
  ctx.moveTo(w * 0.45, -h * 0.65);
  ctx.lineTo(w * 0.55, -h * 0.3);
  ctx.stroke();
  // Голова.
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, -h * 0.88, w * 0.33, 0, Math.PI * 2);
  ctx.fill();
  // Шапка/шарф.
  if (kind === 'babushka') {
    ctx.fillStyle = '#b8493a';
    ctx.beginPath();
    ctx.arc(0, -h * 0.9, w * 0.4, Math.PI, 0);
    ctx.fill();
  } else if (kind === 'worker') {
    ctx.fillStyle = '#5a4634';
    ctx.fillRect(-w * 0.4, -h * 0.98, w * 0.8, h * 0.12);
  } else if (kind === 'student') {
    ctx.fillStyle = '#2c3942';
    ctx.beginPath();
    ctx.arc(0, -h * 0.92, w * 0.38, Math.PI, 0);
    ctx.fill();
  } else if (kind === 'musician') {
    ctx.fillStyle = '#2c3038';
    ctx.fillRect(-w * 0.36, -h * 1.0, w * 0.72, h * 0.1);
    // Гитара.
    ctx.save();
    ctx.translate(w * 0.5, -h * 0.45);
    ctx.rotate(0.2);
    ctx.fillStyle = '#3b2f28';
    ctx.fillRect(-w * 0.15, -h * 0.15, w * 0.3, h * 0.3);
    ctx.restore();
  } else if (kind === 'cat') {
    ctx.fillStyle = '#414c53';
    ctx.fillRect(w * 0.35, -h * 0.32, w * 0.45, h * 0.22);
    ctx.fillStyle = '#d9b56b';
    ctx.beginPath();
    ctx.arc(w * 0.57, -h * 0.35, w * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  // Снег на плечах.
  ctx.fillStyle = rgba(pal.snow, 0.55);
  ctx.fillRect(-w * 0.42, -h * 0.84, w * 0.84, Math.max(0.8, h * 0.02));
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Ларёк и карман                                                     */
/* ------------------------------------------------------------------ */

export function drawKioskRear(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  state: GameState,
  pal: Palette,
  time: number,
): void {
  const request = state.sideRequest;
  if (!request) return;
  const p = projectZ(cam, request.z);
  if (!p || p.scale < 0.025) return;
  const edge = roadEdge(cam, p.scale);
  const x = edge.right + cam.roadWidth * 0.045 * p.scale;
  const w = cam.roadWidth * 0.16 * p.scale;
  const h = w * 0.85;
  const ground = p.y;
  const top = ground - h;

  ctx.save();
  // Тёплый ореол.
  const glow = ctx.createRadialGradient(x, top + h * 0.55, 2, x, top + h * 0.55, w * 1.5);
  glow.addColorStop(0, rgba(pal.lamp, 0.32));
  glow.addColorStop(1, rgba(pal.lamp, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(x - w * 1.6, top - h * 0.4, w * 3.2, h * 2);
  // Корпус.
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(x - w / 2, top, w, h);
  ctx.fillStyle = '#382b23';
  ctx.fillRect(x - w * 0.46, top + h * 0.08, w * 0.92, h * 0.84);
  // Окно.
  const win = ctx.createLinearGradient(0, top + h * 0.18, 0, top + h * 0.62);
  win.addColorStop(0, '#ffd98a');
  win.addColorStop(1, '#e59a4e');
  ctx.fillStyle = win;
  ctx.fillRect(x - w * 0.37, top + h * 0.2, w * 0.74, h * 0.42);
  ctx.strokeStyle = 'rgba(30,24,20,0.5)';
  ctx.lineWidth = Math.max(0.5, w * 0.01);
  ctx.strokeRect(x - w * 0.37, top + h * 0.2, w * 0.74, h * 0.42);
  // Пирожки.
  ctx.fillStyle = 'rgba(80,48,30,0.5)';
  ctx.fillRect(x - w * 0.3, top + h * 0.5, w * 0.6, Math.max(1, h * 0.025));
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i % 2 ? '#d9a35f' : '#c98645';
    ctx.beginPath();
    ctx.ellipse(x - w * 0.18 + i * w * 0.18, top + h * 0.46, w * 0.06, h * 0.035, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Навес.
  ctx.fillStyle = '#f5c451';
  ctx.fillRect(x - w / 2 - w * 0.04, top, w * 1.08, Math.max(1, h * 0.08));
  ctx.fillStyle = '#3f938c';
  const stripes = 4;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillRect(x - w / 2 + i * (w / stripes), top, w / stripes / 2, Math.max(1, h * 0.08));
  }
  // Снег.
  ctx.fillStyle = rgba(pal.snow, 0.95);
  ctx.fillRect(x - w / 2 - w * 0.06, top - Math.max(1, h * 0.035), w * 1.12, Math.max(1, h * 0.035));
  // Вывеска.
  ctx.fillStyle = '#121820';
  ctx.fillRect(x - w * 0.28, top + h * 0.7, w * 0.56, h * 0.16);
  ctx.fillStyle = '#f5c451';
  ctx.font = `900 ${Math.max(3, h * 0.1)}px Unbounded, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ЛАРЁК', x, top + h * 0.78);

  if (request.status === 'announced') {
    ctx.fillStyle = 'rgba(245,196,81,0.9)';
    ctx.font = `800 ${Math.max(4, h * 0.09)}px Onest, sans-serif`;
    ctx.fillText('ОСТАНОВИСЬ', x, top - h * 0.12);
  } else if (request.status === 'done') {
    ctx.fillStyle = '#7fd6a8';
    ctx.font = `900 ${Math.max(4, h * 0.12)}px Onest, sans-serif`;
    ctx.fillText('СПАСИБО', x, top - h * 0.12);
  } else {
    ctx.fillStyle = 'rgba(227,84,60,0.9)';
    ctx.font = `900 ${Math.max(4, h * 0.1)}px Onest, sans-serif`;
    ctx.fillText('ПРОЕХАЛИ', x, top - h * 0.12);
  }
  ctx.restore();
  void time;
}

/* ------------------------------------------------------------------ */
/*  Фонари, трафик, игрок                                              */
/* ------------------------------------------------------------------ */

function drawLampsRear(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  state: GameState,
  pal: Palette,
  time: number,
): void {
  const step = 600;
  const first = Math.floor(cam.playerZ / step) * step;
  for (let z = first; z < cam.playerZ + cam.viewDistance; z += step) {
    const p = projectZ(cam, z);
    if (!p || p.scale < 0.04) continue;
    const edge = roadEdge(cam, p.scale);
    for (const side of [-1, 1]) {
      const x = side < 0 ? edge.left - cam.roadWidth * 0.025 * p.scale : edge.right + cam.roadWidth * 0.025 * p.scale;
      const h = cam.roadWidth * 0.16 * p.scale;
      ctx.strokeStyle = '#202831';
      ctx.lineWidth = Math.max(1, 2.2 * p.scale);
      ctx.beginPath();
      ctx.moveTo(x, p.y);
      ctx.lineTo(x, p.y - h);
      ctx.stroke();
      // Свет.
      const lx = x - side * cam.roadWidth * 0.015 * p.scale;
      const ly = p.y - h;
      ctx.fillStyle = rgba(pal.lamp, 0.95);
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(1, 2.2 * p.scale), 0, Math.PI * 2);
      ctx.fill();
      const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, cam.roadWidth * 0.05 * p.scale);
      lg.addColorStop(0, rgba(pal.lamp, 0.28));
      lg.addColorStop(1, rgba(pal.lamp, 0));
      ctx.fillStyle = lg;
      ctx.fillRect(lx - cam.roadWidth * 0.06 * p.scale, ly - cam.roadWidth * 0.06 * p.scale, cam.roadWidth * 0.12 * p.scale, cam.roadWidth * 0.12 * p.scale);
    }
  }
  void state;
  void time;
}

export function drawTrafficRearAll(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  state: GameState,
  pal: Palette,
  time: number,
): void {
  const cars = [...state.traffic].sort((a, b) => b.z - a.z);
  for (const car of cars) {
    const p = projectZ(cam, car.z);
    if (!p || p.scale < 0.025) continue;
    const unit = laneWidth(cam, p.scale);
    const lane = car.laneT < 1 ? car.laneFrom + (car.laneTo - car.laneFrom) * car.laneT : car.lane;
    drawTrafficRear({
      ctx,
      x: laneX(cam, lane, p.scale),
      y: p.y,
      unit,
      car,
      time,
      pal,
    });
  }
}

export function drawPlayerRear(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  state: GameState,
  pal: Palette,
  time: number,
): void {
  const unit = laneWidth(cam, 1);
  const lean = state.laneFloat - state.laneTarget;
  drawPlayerVan({
    ctx,
    x: laneX(cam, state.laneFloat, 1),
    y: cam.playerY,
    unit,
    time,
    speed: state.speed,
    braking: Boolean(state.boarding) || state.speed < 8,
    boarding: Boolean(state.boarding),
    laneLean: lean,
    pal,
    passengerHeads: state.onboardList.length,
  });
}

/* ------------------------------------------------------------------ */
/*  Landmarks                                                          */
/* ------------------------------------------------------------------ */

function drawLandmark(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  state: GameState,
  pal: Palette,
  time: number,
  kind: string,
  z: number,
  size: number,
): void {
  const p = projectZ(cam, z);
  if (!p || p.scale < 0.035) return;
  const edge = roadEdge(cam, p.scale);
  const s = p.scale * size;
  const rightX = edge.right + cam.roadWidth * 0.02 * p.scale;
  const leftX = edge.left - cam.roadWidth * 0.02 * p.scale;
  ctx.save();
  if (kind === 'tara') {
    // Тарские ворота — каменная арка на правой стороне.
    const w = cam.roadWidth * 0.11 * s;
    const h = w * 1.25;
    ctx.fillStyle = '#8e5a43';
    ctx.fillRect(rightX, p.y - h, w, h);
    ctx.fillStyle = '#b77755';
    ctx.beginPath();
    ctx.moveTo(rightX, p.y - h);
    ctx.lineTo(rightX + w / 2, p.y - h * 1.35);
    ctx.lineTo(rightX + w, p.y - h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(20,16,14,0.7)';
    ctx.beginPath();
    ctx.moveTo(rightX + w * 0.32, p.y);
    ctx.lineTo(rightX + w * 0.32, p.y - h * 0.55);
    ctx.arc(rightX + w / 2, p.y - h * 0.55, w * 0.18, Math.PI, 0);
    ctx.lineTo(rightX + w * 0.68, p.y);
    ctx.closePath();
    ctx.fill();
    // Снег.
    ctx.fillStyle = rgba(pal.snow, 0.9);
    ctx.beginPath();
    ctx.moveTo(rightX, p.y - h);
    ctx.lineTo(rightX + w / 2, p.y - h * 1.35);
    ctx.lineTo(rightX + w, p.y - h);
    ctx.lineTo(rightX + w, p.y - h * 0.96);
    ctx.lineTo(rightX + w / 2, p.y - h * 1.28);
    ctx.lineTo(rightX, p.y - h * 0.96);
    ctx.closePath();
    ctx.fill();
    // Табличка.
    ctx.fillStyle = '#f5c451';
    ctx.fillRect(rightX + w * 0.2, p.y - h * 0.86, w * 0.6, h * 0.08);
    ctx.fillStyle = '#121820';
    ctx.font = `800 ${Math.max(3, h * 0.055)}px Onest, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ТАРСКИЕ ВОРОТА', rightX + w / 2, p.y - h * 0.82);
  } else if (kind === 'omsk') {
    // Билборд на въезде: Омск — город трудовой доблести.
    const w = cam.roadWidth * 0.16 * s;
    const h = w * 0.45;
    ctx.fillStyle = '#f5c451';
    ctx.fillRect(rightX - w * 0.2, p.y - h * 1.4, w, h);
    ctx.fillStyle = '#0d131a';
    ctx.font = `900 ${Math.max(5, h * 0.2)}px Unbounded, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ОМСК', rightX + w * 0.3, p.y - h * 1.12);
    ctx.font = `800 ${Math.max(3, h * 0.09)}px Onest, sans-serif`;
    ctx.fillText('ГОРОД ТРУДОВОЙ ДОБЛЕСТИ', rightX + w * 0.3, p.y - h * 0.94);
    ctx.font = `900 ${Math.max(4, h * 0.16)}px Unbounded, sans-serif`;
    ctx.fillText('347', rightX + w * 0.3, p.y - h * 0.74);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = Math.max(0.5, h * 0.01);
    ctx.strokeRect(rightX - w * 0.2, p.y - h * 1.4, w, h);
    // Снег на козырьке.
    ctx.fillStyle = rgba(pal.snow, 0.9);
    ctx.fillRect(rightX - w * 0.22, p.y - h * 1.44, w * 1.04, Math.max(1, h * 0.04));
  } else if (kind === 'theater') {
    // Драмтеатр: колоннада, фронтон, тёплые окна.
    const w = cam.roadWidth * 0.18 * s;
    const h = w * 0.72;
    ctx.fillStyle = '#5b3a33';
    ctx.fillRect(rightX - w * 0.55, p.y - h, w, h);
    ctx.fillStyle = '#7b5142';
    ctx.fillRect(rightX - w * 0.55, p.y - h * 0.92, w, h * 0.1);
    // Колонны.
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = '#d8c5a8';
      ctx.fillRect(rightX - w * 0.46 + i * w * 0.2, p.y - h * 0.72, Math.max(1, w * 0.035), h * 0.6);
    }
    // Фронтон.
    ctx.fillStyle = '#d8c5a8';
    ctx.beginPath();
    ctx.moveTo(rightX - w * 0.58, p.y - h * 0.72);
    ctx.lineTo(rightX - w * 0.5, p.y - h);
    ctx.lineTo(rightX - w * 0.05, p.y - h);
    ctx.lineTo(rightX - w * 0.05, p.y - h * 0.72);
    ctx.closePath();
    ctx.fill();
    // Окна.
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = pal.window;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(rightX - w * 0.43 + i * w * 0.2, p.y - h * 0.5, w * 0.08, h * 0.16);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f5c451';
    ctx.fillRect(rightX - w * 0.3, p.y - h * 0.18, w * 0.4, h * 0.07);
    ctx.fillStyle = '#121820';
    ctx.font = `900 ${Math.max(4, h * 0.06)}px Unbounded, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ДРАМТЕАТР', rightX - w * 0.1, p.y - h * 0.145);
  } else if (kind === 'luba') {
    // Любочка на скамейке.
    const h = cam.roadWidth * 0.055 * s;
    ctx.fillStyle = '#8a6a3f';
    ctx.fillRect(rightX - h * 0.3, p.y - h * 0.3, h * 0.6, h * 0.08);
    ctx.fillStyle = '#b98a4e';
    ctx.beginPath();
    ctx.arc(rightX, p.y - h * 0.72, h * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(rightX - h * 0.08, p.y - h * 0.62, h * 0.16, h * 0.3);
    ctx.fillStyle = rgba(pal.snow, 0.9);
    ctx.fillRect(rightX - h * 0.1, p.y - h * 0.8, h * 0.2, h * 0.04);
    ctx.fillStyle = '#f5c451';
    ctx.font = `900 ${Math.max(3, h * 0.16)}px Onest, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ЛЮБОЧКА', rightX, p.y - h * 0.98);
  } else if (kind === 'fire') {
    // Пожарная каланча.
    const w = cam.roadWidth * 0.06 * s;
    const h = cam.roadWidth * 0.24 * s;
    ctx.fillStyle = '#7a4c3b';
    ctx.fillRect(rightX, p.y - h, w, h);
    ctx.fillStyle = '#9c6249';
    ctx.fillRect(rightX - w * 0.12, p.y - h * 0.86, w * 1.24, h * 0.08);
    ctx.fillStyle = rgba(pal.snow, 0.9);
    ctx.fillRect(rightX - w * 0.12, p.y - h * 0.9, w * 1.24, h * 0.04);
    ctx.fillStyle = pal.window;
    ctx.fillRect(rightX + w * 0.25, p.y - h * 0.78, w * 0.5, h * 0.08);
    // Василич.
    ctx.fillStyle = '#1c2228';
    ctx.beginPath();
    ctx.arc(rightX + w * 0.5, p.y - h * 0.94, w * 0.1, 0, Math.PI * 2);
    ctx.fill();
    // Табличка.
    ctx.fillStyle = '#f5c451';
    ctx.font = `900 ${Math.max(3, h * 0.055)}px Onest, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('КАЛАНЧА', rightX + w * 0.5, p.y - h * 0.7);
  } else if (kind === 'factory') {
    // Завод: трубы, корпуса, дым.
    const w = cam.roadWidth * 0.2 * s;
    const h = cam.roadWidth * 0.16 * s;
    ctx.fillStyle = '#3a3330';
    ctx.fillRect(leftX - w, p.y - h, w, h);
    for (let i = 0; i < 3; i += 1) {
      const cx = leftX - w * 0.8 + i * w * 0.35;
      const ch = h * (1.4 + i * 0.2);
      ctx.fillStyle = '#4b4440';
      ctx.fillRect(cx, p.y - ch, w * 0.08, ch);
      ctx.fillStyle = rgba(pal.snow, 0.8);
      ctx.fillRect(cx, p.y - ch, w * 0.08, Math.max(1, h * 0.02));
      for (let s2 = 0; s2 < 3; s2 += 1) {
        const t = (time * 0.16 + i * 0.3 + s2 * 0.2) % 1;
        ctx.fillStyle = `rgba(210,210,205,${0.1 * (1 - t)})`;
        ctx.beginPath();
        ctx.arc(cx + w * 0.04 + Math.sin(time + i) * 4, p.y - ch - t * h * 0.7, 4 + t * 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#f5c451';
    ctx.font = `900 ${Math.max(4, h * 0.1)}px Unbounded, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('ТЭЦ', leftX - w * 0.9, p.y - h * 0.4);
  } else if (kind === 'depot') {
    // Автопарк.
    const w = cam.roadWidth * 0.2 * s;
    const h = w * 0.42;
    ctx.fillStyle = '#4b3a32';
    ctx.fillRect(leftX - w, p.y - h, w, h);
    ctx.fillStyle = '#352a25';
    ctx.fillRect(leftX - w, p.y - h, w, h * 0.12);
    for (let i = 0; i < 3; i += 1) {
      const gx = leftX - w * 0.9 + i * w * 0.3;
      ctx.fillStyle = '#201b19';
      ctx.fillRect(gx, p.y - h * 0.78, w * 0.2, h * 0.7);
      ctx.fillStyle = 'rgba(255,196,107,0.45)';
      ctx.fillRect(gx + w * 0.015, p.y - h * 0.74, w * 0.17, h * 0.62);
    }
    ctx.fillStyle = '#f5c451';
    ctx.font = `900 ${Math.max(4, h * 0.12)}px Unbounded, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('АВТОПАРК №7', leftX - w * 0.5, p.y - h * 0.55);
  }
  ctx.restore();
}
