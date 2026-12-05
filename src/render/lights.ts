import type { TrafficLightState } from '../game/types';
import { ROAD_BOTTOM, ROAD_TOP } from './road';

const RED = '#ff5a44';
const YELLOW = '#f5c451';
const GREEN = '#6fd3a0';
const OFF = 'rgba(246,239,223,0.16)';

/** Зебра и стоп-линия — под машинами. */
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
    if (x < -260 * scale || x > w + 260 * scale) continue;
    drawCrossing(ctx, x, scale);
  }
}

/**
 * Столб и корпус светофора — поверх потока: огонь должен быть виден
 * даже когда под ним проезжает машина.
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
    if (x < -260 * scale || x > w + 260 * scale) continue;
    drawSignal(ctx, x, light, time, scale);
  }
}

function drawCrossing(ctx: CanvasRenderingContext2D, x: number, scale: number): void {
  ctx.save();
  // Стоп-линия.
  ctx.fillStyle = 'rgba(246,239,223,0.55)';
  ctx.fillRect(x - 46 * scale, ROAD_TOP + 6 * scale, 4 * scale, ROAD_BOTTOM - ROAD_TOP - 12 * scale);
  // Зебра: полосы поперёк дороги.
  ctx.fillStyle = 'rgba(246,239,223,0.22)';
  for (let i = 0; i < 5; i += 1) {
    ctx.fillRect(
      x - 6 * scale + i * 13 * scale,
      ROAD_TOP + 8 * scale,
      7 * scale,
      ROAD_BOTTOM - ROAD_TOP - 16 * scale,
    );
  }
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
  const boxW = 34 * scale;
  const boxH = 78 * scale;
  const bx = x - boxW / 2;
  const by = base + 16 * scale;
  const green = isGreenActive(light, time);
  const yellow = light.phase === 'yellow';
  const red = light.phase === 'red';
  const poleX = x - 92 * scale;

  ctx.save();
  // Столб на дальнем тротуаре, консоль и провод к корпусу.
  ctx.fillStyle = '#2b333c';
  ctx.fillRect(poleX - 3 * scale, base - 172 * scale, 6 * scale, 172 * scale);
  ctx.fillRect(poleX - 3 * scale, base - 172 * scale, 98 * scale, 6 * scale);
  ctx.fillRect(x - 2 * scale, base - 168 * scale, 4 * scale, 184 * scale);
  ctx.fillStyle = 'rgba(246,239,223,0.9)';
  ctx.fillRect(poleX - 6 * scale, base - 178 * scale, 12 * scale, 5 * scale);

  // Корпус.
  ctx.fillStyle = '#111922';
  ctx.beginPath();
  rounded(ctx, bx, by, boxW, boxH, 8 * scale);
  ctx.fill();
  ctx.lineWidth = 2.5 * scale;
  ctx.strokeStyle = 'rgba(246,239,223,0.82)';
  ctx.stroke();

  const r = 8.5 * scale;
  const cx = x;
  drawLamp(ctx, cx, by + 15 * scale, r, RED, red, red ? time : 0, scale);
  drawLamp(ctx, cx, by + 39 * scale, r, YELLOW, yellow, yellow ? time : 0, scale);
  drawLamp(ctx, cx, by + 63 * scale, r, GREEN, green, green ? time : 0, scale);

  // Козырёк над огнями.
  ctx.fillStyle = '#0a111a';
  ctx.fillRect(bx - 4 * scale, by - 2 * scale, boxW + 8 * scale, 5 * scale);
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
  const pulse = 0.72 + Math.sin(time * 5) * 0.08;
  const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 3.4);
  glow.addColorStop(0, color);
  glow.addColorStop(0.32, `${color}bb`);
  glow.addColorStop(1, `${color}00`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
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
