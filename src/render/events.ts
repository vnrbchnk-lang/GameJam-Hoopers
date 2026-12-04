import type { GameState, SideEventDef } from '../game/types';
import type { Palette } from './theme';
import { rgba } from './theme';
import { clamp } from '../utils/math';
import { laneCenter, ROAD_TOP, ROAD_BOTTOM } from './road';

/**
 * Дорожные декорации событий: трамвай, ограждения, эвакуатор, светофор,
 * ветер. Всё процедурное, в том же плоском плакатном языке, что и город.
 */
export function drawEventProp(
  ctx: CanvasRenderingContext2D,
  def: SideEventDef,
  x: number,
  state: GameState,
  pal: Palette,
  time: number,
  scale: number,
): void {
  const S = scale;
  if (def.visual === 'tram') drawTram(ctx, x, laneCenter(0), pal, time, S);
  else if (def.visual === 'barrier') drawBarrier(ctx, x, pal, time, S);
  else if (def.visual === 'evac') drawEvac(ctx, x, laneCenter(2), pal, time, S);
  else if (def.visual === 'signal') drawSignal(ctx, x, pal, time, S);
  else if (def.visual === 'wind') drawWind(ctx, x, pal, time, S);
  void state;
}

function drawTram(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pal: Palette,
  time: number,
  S: number,
): void {
  const w = 660 * S;
  const h = 128 * S;
  const base = y + 26 * S;
  const top = base - h;
  ctx.save();
  // Тень и рельсы.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, base + 8 * S, w * 0.52, 9 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,195,205,0.28)';
  ctx.fillRect(x - w * 0.6, base + 2 * S, w * 1.2, 3 * S);
  // Кузов.
  ctx.fillStyle = '#efe2c4';
  ctx.fillRect(x - w / 2, top, w, h);
  ctx.fillStyle = '#d5c4a2';
  ctx.fillRect(x - w / 2, top, w, 8 * S);
  // Красная юбка.
  ctx.fillStyle = '#b84134';
  ctx.fillRect(x - w / 2, base - h * 0.28, w, h * 0.28);
  ctx.fillStyle = '#f6efdf';
  ctx.fillRect(x - w / 2, base - h * 0.3, w, 5 * S);
  // Окна.
  for (let i = 0; i < 5; i += 1) {
    const wx = x - w * 0.43 + i * w * 0.17;
    const warm = 0.7 + Math.sin(time * 0.7 + i) * 0.08;
    ctx.fillStyle = `rgba(255,206,130,${warm})`;
    ctx.fillRect(wx, top + h * 0.2, w * 0.12, h * 0.32);
    ctx.fillStyle = 'rgba(24,32,40,0.55)';
    ctx.fillRect(wx, top + h * 0.2, w * 0.12, 5 * S);
  }
  // Двери.
  ctx.fillStyle = '#20303a';
  ctx.fillRect(x + w * 0.2, top + h * 0.22, w * 0.11, h * 0.48);
  // Номер и маршрут.
  ctx.fillStyle = '#121820';
  ctx.fillRect(x - w * 0.1, top + h * 0.12, w * 0.2, h * 0.28);
  ctx.fillStyle = '#f5c451';
  ctx.font = `900 ${Math.max(8, 22 * S)}px Unbounded, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('4', x, top + h * 0.26);
  // Фары.
  ctx.fillStyle = '#ffe6a8';
  ctx.beginPath();
  ctx.arc(x - w * 0.46, base - h * 0.36, 5 * S, 0, Math.PI * 2);
  ctx.fill();
  // Пантограф.
  ctx.strokeStyle = '#2c3339';
  ctx.lineWidth = Math.max(1, 3 * S);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.1, top);
  ctx.lineTo(x, top - 26 * S);
  ctx.lineTo(x + w * 0.12, top);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,205,215,0.5)';
  ctx.lineWidth = Math.max(1, 1.5 * S);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.6, top - 26 * S);
  ctx.lineTo(x + w * 0.6, top - 26 * S);
  ctx.stroke();
  // Мигающая фара.
  const blink = 0.55 + Math.sin(time * 4) * 0.45;
  const glow = ctx.createRadialGradient(x - w * 0.48, base - h * 0.38, 2, x - w * 0.48, base - h * 0.38, 70 * S);
  glow.addColorStop(0, `rgba(255,230,168,${0.35 * blink})`);
  glow.addColorStop(1, 'rgba(255,230,168,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - w * 0.48 - 80 * S, base - h * 0.38 - 60 * S, 160 * S, 120 * S);
  // Снег на крыше.
  ctx.fillStyle = rgba(pal.snow, 0.9);
  ctx.fillRect(x - w / 2, top - 3 * S, w, 4 * S);
  ctx.restore();
}

function drawBarrier(
  ctx: CanvasRenderingContext2D,
  x: number,
  pal: Palette,
  time: number,
  S: number,
): void {
  ctx.save();
  const y = laneCenter(1) + 22 * S;
  // Три ограждения вдоль дороги.
  for (let i = -1; i <= 1; i += 1) {
    const bx = x + i * 210 * S;
    ctx.fillStyle = '#2c3339';
    ctx.fillRect(bx - 90 * S, y - 8 * S, 6 * S, 30 * S);
    ctx.fillRect(bx + 84 * S, y - 8 * S, 6 * S, 30 * S);
    ctx.fillStyle = '#e3543c';
    ctx.fillRect(bx - 96 * S, y - 54 * S, 192 * S, 24 * S);
    ctx.fillStyle = '#f6efdf';
    for (let j = 0; j < 5; j += 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx - 96 * S, y - 54 * S, 192 * S, 24 * S);
      ctx.clip();
      ctx.translate(bx - 96 * S + j * 42 * S, y - 54 * S);
      ctx.rotate(-0.35);
      ctx.fillRect(0, -8 * S, 18 * S, 40 * S);
      ctx.restore();
    }
    // Мигалка.
    const on = Math.sin(time * 5 + i) > 0;
    ctx.fillStyle = on ? '#ffd76e' : 'rgba(255,215,110,0.28)';
    ctx.beginPath();
    ctx.arc(bx, y - 62 * S, 6 * S, 0, Math.PI * 2);
    ctx.fill();
    if (on) {
      const glow = ctx.createRadialGradient(bx, y - 62 * S, 1, bx, y - 62 * S, 40 * S);
      glow.addColorStop(0, 'rgba(255,215,110,0.3)');
      glow.addColorStop(1, 'rgba(255,215,110,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(bx - 45 * S, y - 108 * S, 90 * S, 90 * S);
    }
  }
  // Табличка объезда.
  ctx.fillStyle = '#f5c451';
  ctx.fillRect(x - 1.2 * S * 90, ROAD_TOP - 86 * S, 170 * S, 34 * S);
  ctx.fillStyle = '#121820';
  ctx.font = `900 ${Math.max(7, 13 * S)}px Unbounded, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ОБЪЕЗД →', x - 1.2 * S * 90 + 85 * S, ROAD_TOP - 69 * S);
  void pal;
  ctx.restore();
}

function drawEvac(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pal: Palette,
  time: number,
  S: number,
): void {
  const base = y + 20 * S;
  const w = 430 * S;
  const h = 96 * S;
  const top = base - h;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, base + 6 * S, w * 0.55, 8 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  // Платформа.
  ctx.fillStyle = '#c9b13c';
  ctx.fillRect(x - w / 2, top + h * 0.45, w, h * 0.42);
  ctx.fillStyle = '#8d7b25';
  ctx.fillRect(x - w / 2, top + h * 0.78, w, 8 * S);
  // Кабина.
  ctx.fillStyle = '#d8b93e';
  ctx.fillRect(x - w / 2 + 8 * S, top, w * 0.3, h);
  ctx.fillStyle = '#1a2a33';
  ctx.fillRect(x - w / 2 + 20 * S, top + 14 * S, w * 0.17, h * 0.32);
  // Колёса.
  for (const wx of [-w * 0.34, w * 0.02, w * 0.34]) {
    ctx.fillStyle = '#11161d';
    ctx.beginPath();
    ctx.arc(x + wx, base + 2 * S, 16 * S, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9da6ad';
    ctx.beginPath();
    ctx.arc(x + wx, base + 2 * S, 6 * S, 0, Math.PI * 2);
    ctx.fill();
  }
  // Машина на платформе.
  ctx.fillStyle = '#9e3d35';
  ctx.fillRect(x + w * 0.04, top + h * 0.2, w * 0.34, h * 0.28);
  ctx.fillStyle = '#1a2a33';
  ctx.fillRect(x + w * 0.09, top + h * 0.23, w * 0.1, h * 0.16);
  // Мигалка.
  const blink = Math.sin(time * 6) > 0;
  ctx.fillStyle = blink ? '#ffd76e' : 'rgba(255,215,110,0.3)';
  ctx.beginPath();
  ctx.arc(x - w / 2 + w * 0.17, top - 6 * S, 7 * S, 0, Math.PI * 2);
  ctx.fill();
  if (blink) {
    const glow = ctx.createRadialGradient(
      x - w / 2 + w * 0.17, top - 6 * S, 1,
      x - w / 2 + w * 0.17, top - 6 * S, 46 * S,
    );
    glow.addColorStop(0, 'rgba(255,215,110,0.34)');
    glow.addColorStop(1, 'rgba(255,215,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - w / 2 - 20 * S, top - 60 * S, 120 * S, 110 * S);
  }
  ctx.fillStyle = rgba(pal.snow, 0.8);
  ctx.fillRect(x - w / 2, top - 2 * S, w, 3 * S);
  ctx.restore();
}

function drawSignal(
  ctx: CanvasRenderingContext2D,
  x: number,
  pal: Palette,
  time: number,
  S: number,
): void {
  ctx.save();
  const px = x + 30 * S;
  const base = ROAD_TOP + 8 * S;
  // Стойка.
  ctx.fillStyle = '#2b3339';
  ctx.fillRect(px - 3 * S, base - 150 * S, 6 * S, 150 * S);
  ctx.fillStyle = '#f5c451';
  for (let i = 0; i < 6; i += 1) {
    ctx.fillRect(px - 3 * S, base - 20 * S - i * 22 * S, 6 * S, 10 * S);
  }
  // Корпус светофора.
  ctx.fillStyle = '#121a21';
  ctx.fillRect(px - 22 * S, base - 220 * S, 44 * S, 84 * S);
  // Мигающий жёлтый.
  const on = Math.sin(time * 5) > -0.2;
  ctx.fillStyle = on ? '#ffd76e' : 'rgba(255,215,110,0.25)';
  ctx.beginPath();
  ctx.arc(px, base - 178 * S, 12 * S, 0, Math.PI * 2);
  ctx.fill();
  if (on) {
    const glow = ctx.createRadialGradient(px, base - 178 * S, 2, px, base - 178 * S, 70 * S);
    glow.addColorStop(0, 'rgba(255,215,110,0.35)');
    glow.addColorStop(1, 'rgba(255,215,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 80 * S, base - 258 * S, 160 * S, 160 * S);
  }
  ctx.fillStyle = 'rgba(246,239,223,0.18)';
  ctx.beginPath();
  ctx.arc(px, base - 206 * S, 11 * S, 0, Math.PI * 2);
  ctx.arc(px, base - 152 * S, 11 * S, 0, Math.PI * 2);
  ctx.fill();
  // Снег.
  ctx.fillStyle = rgba(pal.snow, 0.9);
  ctx.fillRect(px - 24 * S, base - 224 * S, 48 * S, 5 * S);
  ctx.restore();
}

function drawWind(
  ctx: CanvasRenderingContext2D,
  x: number,
  pal: Palette,
  time: number,
  S: number,
): void {
  ctx.save();
  // Флажки на перилах моста.
  for (let i = 0; i < 3; i += 1) {
    const px = x + (i - 1) * 170 * S;
    const sway = Math.sin(time * 3.2 + i) * 12 * S;
    ctx.strokeStyle = '#48555f';
    ctx.lineWidth = Math.max(1, 4 * S);
    ctx.beginPath();
    ctx.moveTo(px, ROAD_BOTTOM + 26 * S);
    ctx.lineTo(px, ROAD_BOTTOM - 44 * S);
    ctx.stroke();
    ctx.fillStyle = i % 2 ? '#f5c451' : '#e3543c';
    ctx.beginPath();
    ctx.moveTo(px, ROAD_BOTTOM - 44 * S);
    ctx.quadraticCurveTo(px + 46 * S + sway, ROAD_BOTTOM - 38 * S, px + 70 * S, ROAD_BOTTOM + 2 * S);
    ctx.lineTo(px, ROAD_BOTTOM - 14 * S);
    ctx.closePath();
    ctx.fill();
  }
  // Порывы ветра.
  ctx.strokeStyle = 'rgba(200,232,244,0.4)';
  ctx.lineWidth = Math.max(1, 2 * S);
  for (let i = 0; i < 7; i += 1) {
    const wy = ROAD_TOP + 70 * S + i * 26 * S + Math.sin(time * 4 + i) * 8 * S;
    const wx = x + Math.sin(time * 2 + i * 1.7) * 90 * S;
    ctx.beginPath();
    ctx.moveTo(wx - 120 * S, wy);
    ctx.lineTo(wx + 150 * S, wy - 6 * S);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(245,196,81,0.9)';
  ctx.font = `900 ${Math.max(6, 11 * S)}px Onest, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('ВЕТЕР С ИРТЫША', x, ROAD_TOP - 34 * S);
  void pal;
  void clamp;
  ctx.restore();
}
