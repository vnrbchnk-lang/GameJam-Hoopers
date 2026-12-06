import type { TrafficLightState } from '../game/types';
import { CROSSWALK_OFFSET, CROSSWALK_WIDTH } from '../game/model';
import { ROAD_BOTTOM, ROAD_TOP } from './road';

const RED = '#ff6b52';
const YELLOW = '#ffd166';
const GREEN = '#7ef0b0';
const WHITE = '#fffaf0';
const INK = '#0a111a';
const OFF = 'rgba(246,239,223,0.18)';

/** Зебра — под машинами. */
export function drawTrafficCrossings(
  ctx: CanvasRenderingContext2D,
  lights: TrafficLightState[],
  z: number,
  playerX: number,
  w: number,
  scale: number,
): void {
  for (const light of lights) {
    const x = playerX + (light.at - z) * scale;
    if (x < -320 * scale || x > w + 320 * scale) continue;
    drawCrossing(ctx, x, scale);
  }
}

/**
 * Столб и корпус светофора — поверх потока: огонь должен быть виден
 * даже когда под ним проезжает машина. На красный по зебре идут люди.
 */
export function drawTrafficSignals(
  ctx: CanvasRenderingContext2D,
  lights: TrafficLightState[],
  z: number,
  playerX: number,
  w: number,
  time: number,
  scale: number,
): void {
  for (const light of lights) {
    const x = playerX + (light.at - z) * scale;
    if (x < -320 * scale) continue;
    // Знак живёт левее светофора, поэтому появляется на экране раньше него.
    drawLightAheadSign(ctx, x, w, time, scale);
    if (x > w + 320 * scale) continue;
    drawSignal(ctx, x, light, time, scale);
    if (light.phase === 'red') drawCrossingPeople(ctx, x, time, scale);
  }
}

function drawCrossing(ctx: CanvasRenderingContext2D, x: number, scale: number): void {
  ctx.save();
  // Зебра: короткие горизонтальные полосы-ступеньки через дорогу.
  // Начинается сразу за корпусом светофора, чтобы он не закрывал рисунок.
  const crossX = x + CROSSWALK_OFFSET * scale;
  const barW = CROSSWALK_WIDTH * scale;
  const barH = 7 * scale;
  const step = barH + 11 * scale;
  const top = ROAD_TOP + 12 * scale;
  const count = Math.floor((ROAD_BOTTOM - ROAD_TOP - 24 * scale) / step);
  ctx.fillStyle = 'rgba(255,250,240,0.94)';
  for (let i = 0; i < count; i += 1) {
    ctx.fillRect(crossX - barW / 2, top + i * step, barW, barH);
  }
  ctx.restore();
}

/** Предупреждающий знак за пару секунд до светофора. */
function drawLightAheadSign(
  ctx: CanvasRenderingContext2D,
  x: number,
  w: number,
  time: number,
  scale: number,
): void {
  const sx = x - 2350 * scale;
  const base = ROAD_TOP + 2 * scale;
  const sy = base - 56 * scale;
  if (sx < -120 * scale || sx > w + 120 * scale) return;
  const pulse = 0.85 + Math.sin(time * 4) * 0.15;

  ctx.save();
  ctx.globalAlpha = pulse;
  // Столб.
  ctx.fillStyle = '#2b333c';
  ctx.fillRect(sx - 2.5 * scale, sy, 5 * scale, 58 * scale);
  // Жёлтый щит.
  const plateW = 34 * scale;
  const plateH = 42 * scale;
  ctx.fillStyle = YELLOW;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5 * scale;
  rounded(ctx, sx - plateW / 2, sy - plateH, plateW, plateH, 5 * scale);
  ctx.fill();
  ctx.stroke();
  // Мини-светофор на щите.
  const dot = 3.4 * scale;
  const dx = sx;
  const dy = sy - plateH + 9 * scale;
  ctx.fillStyle = '#1b2530';
  rounded(ctx, dx - 7 * scale, dy - 6 * scale, 14 * scale, 31 * scale, 4 * scale);
  ctx.fill();
  lampDot(ctx, dx, dy, dot, RED, true);
  lampDot(ctx, dx, dy + 11 * scale, dot, YELLOW, true);
  lampDot(ctx, dx, dy + 22 * scale, dot, GREEN, true);
  ctx.restore();
}

function drawSignal(
  ctx: CanvasRenderingContext2D,
  x: number,
  light: TrafficLightState,
  time: number,
  scale: number,
): void {
  const base = ROAD_TOP + 2 * scale;
  const boxW = 42 * scale;
  const boxH = 96 * scale;
  const bx = x - boxW / 2;
  const by = base + 14 * scale;
  const green = isGreenActive(light, time);
  const yellow = light.phase === 'yellow';
  const red = light.phase === 'red';
  const poleX = x - 108 * scale;

  ctx.save();
  // Столб на дальнем тротуаре, консоль и провод к корпусу.
  ctx.fillStyle = '#2b333c';
  ctx.fillRect(poleX - 4 * scale, base - 190 * scale, 8 * scale, 190 * scale);
  ctx.fillRect(poleX - 4 * scale, base - 190 * scale, 112 * scale, 8 * scale);
  ctx.fillRect(x - 3 * scale, base - 184 * scale, 6 * scale, 200 * scale);
  ctx.fillStyle = 'rgba(246,239,223,0.92)';
  ctx.fillRect(poleX - 7 * scale, base - 197 * scale, 14 * scale, 6 * scale);

  // Красный свет подсвечивает весь корпус — видно издалека.
  if (red) {
    const glow = ctx.createRadialGradient(x, by + 20 * scale, 4 * scale, x, by + 20 * scale, 64 * scale);
    glow.addColorStop(0, 'rgba(255,90,68,0.42)');
    glow.addColorStop(1, 'rgba(255,90,68,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(bx - 40 * scale, by - 40 * scale, boxW + 80 * scale, boxH + 80 * scale);
  }

  // Корпус.
  ctx.fillStyle = INK;
  ctx.beginPath();
  rounded(ctx, bx, by, boxW, boxH, 10 * scale);
  ctx.fill();
  ctx.lineWidth = 3.2 * scale;
  ctx.strokeStyle = red ? RED : 'rgba(255,250,240,0.92)';
  ctx.stroke();

  const r = 11 * scale;
  const cx = x;
  drawLamp(ctx, cx, by + 18 * scale, r, RED, red, red ? time : 0, scale);
  drawLamp(ctx, cx, by + 48 * scale, r, YELLOW, yellow, yellow ? time : 0, scale);
  drawLamp(ctx, cx, by + 78 * scale, r, GREEN, green, green ? time : 0, scale);

  // Козырёк над огнями.
  ctx.fillStyle = INK;
  ctx.fillRect(bx - 5 * scale, by - 3 * scale, boxW + 10 * scale, 6 * scale);
  ctx.restore();
}

/** Зелёный мигает в последнюю секунду — предупреждение без текста. */
function isGreenActive(light: TrafficLightState, time: number): boolean {
  if (light.phase !== 'green') return false;
  if (light.left < 1.2) return Math.sin(time * 16) > -0.2;
  return true;
}

function drawLamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  active: boolean,
  time: number,
  scale: number,
): void {
  if (!active) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = OFF;
    ctx.fill();
    return;
  }
  const pulse = 0.84 + Math.sin(time * 5) * 0.1;
  const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 4.6);
  glow.addColorStop(0, color);
  glow.addColorStop(0.28, color);
  glow.addColorStop(0.55, `${color}66`);
  glow.addColorStop(1, `${color}00`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = pulse;
  ctx.lineWidth = 2 * scale;
  ctx.strokeStyle = 'rgba(8,14,22,0.45)';
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Блик, чтобы огонь читался как стекло.
  ctx.beginPath();
  ctx.arc(x - r * 0.28, y - r * 0.32, r * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fill();
}

/** Люди идут по зебре, пока горит красный. */
function drawCrossingPeople(
  ctx: CanvasRenderingContext2D,
  x: number,
  time: number,
  scale: number,
): void {
  const top = ROAD_TOP + 10 * scale;
  const bottom = ROAD_BOTTOM - 10 * scale;
  const coats = [GREEN, YELLOW, RED];
  const scarves = [WHITE, INK, WHITE];
  for (let i = 0; i < 3; i += 1) {
    const phase = (time * (0.2 + i * 0.025) + i * 0.31) % 1;
    const t = i % 2 === 0 ? phase : 1 - phase;
    const y = top + t * (bottom - top);
    // Люди идут по зебре правее корпуса светофора, а не сквозь него.
    const px = x + 42 * scale + i * 9 * scale;
    const h = 32 * scale;
    ctx.save();
    ctx.globalAlpha = 0.95;
    // Тень.
    ctx.fillStyle = 'rgba(8,14,22,0.22)';
    ctx.beginPath();
    ctx.ellipse(px, y + 2 * scale, 5 * scale, 1.8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Ноги.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6 * scale;
    ctx.beginPath();
    ctx.moveTo(px, y - h * 0.46);
    ctx.lineTo(px - 2.2 * scale, y);
    ctx.moveTo(px, y - h * 0.46);
    ctx.lineTo(px + 2.4 * scale, y);
    ctx.stroke();
    // Куртка: цветная, чтобы человека было видно на тёмной дороге.
    ctx.fillStyle = coats[i];
    ctx.strokeStyle = 'rgba(255,250,240,0.9)';
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    ctx.ellipse(px, y - h * 0.62, 5.4 * scale, h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Шарф.
    ctx.fillStyle = scarves[i];
    ctx.fillRect(px - 4 * scale, y - h * 0.82, 8 * scale, 2.4 * scale);
    // Голова.
    ctx.beginPath();
    ctx.arc(px, y - h * 0.95, 3.8 * scale, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,250,240,0.65)';
    ctx.lineWidth = 0.9 * scale;
    ctx.stroke();
    ctx.restore();
  }
}

function lampDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  active: boolean,
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = active ? color : OFF;
  ctx.fill();
}

function rounded(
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
