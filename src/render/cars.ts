import type { TrafficCar } from '../game/types';
import type { Palette } from './theme';
import { CAR_COLORS, rgba } from './theme';

interface RearCarArgs {
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  unit: number;
  car: TrafficCar;
  time: number;
  pal: Palette;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

const SIZE: Record<TrafficCar['kind'], { w: number; h: number }> = {
  car: { w: 0.6, h: 0.62 },
  hatch: { w: 0.56, h: 0.7 },
  truck: { w: 0.8, h: 1.02 },
  bus: { w: 0.92, h: 1.16 },
  snowplow: { w: 0.88, h: 0.86 },
  gazelle: { w: 0.72, h: 0.94 },
  paz: { w: 0.86, h: 1.06 },
};

/** Машина сзади: крыша, заднее стекло, фонари, снег. */
export function drawTrafficRear(a: RearCarArgs): void {
  const { ctx, x, y, unit, car, time, pal } = a;
  const size = SIZE[car.kind] ?? SIZE.car;
  const w = unit * size.w;
  const fullH = w * size.h;
  // Задняя часть ниже, сверху видно крышу — камера смотрит вниз.
  const h = fullH * 0.84;
  const roofH = fullH * 0.2;
  const body = CAR_COLORS[car.color % CAR_COLORS.length];
  const bob = Math.sin(time * 2.1 + car.id) * Math.min(1.4, w * 0.012);

  ctx.save();
  ctx.translate(x, y + bob);
  // Тень.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 4, w * 0.56, w * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  const left = -w / 2;
  const top = -h;

  // Крыша: трапеция, сужается к дальней кромке.
  ctx.fillStyle = body.body;
  ctx.beginPath();
  ctx.moveTo(left + w * 0.03, top + h * 0.05);
  ctx.lineTo(left + w * 0.97, top + h * 0.05);
  ctx.lineTo(left + w * 0.88, top - roofH);
  ctx.lineTo(left + w * 0.12, top - roofH);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(left + w * 0.12, top - roofH * 0.32, w * 0.76, Math.max(1, roofH * 0.12));

  // Колёса.
  ctx.fillStyle = '#11151a';
  ctx.fillRect(left + w * 0.08, -h * 0.22, w * 0.13, h * 0.2);
  ctx.fillRect(left + w * 0.79, -h * 0.22, w * 0.13, h * 0.2);

  // Корпус.
  ctx.fillStyle = body.shade;
  roundRect(ctx, left, top + h * 0.08, w, h * 0.86, w * 0.1);
  ctx.fill();
  if (
    car.kind === 'truck' ||
    car.kind === 'bus' ||
    car.kind === 'paz' ||
    car.kind === 'gazelle' ||
    car.kind === 'snowplow'
  ) {
    // Бортовой кузов / высокий фургон.
    ctx.fillStyle = body.body;
    roundRect(ctx, left + w * 0.04, top + h * 0.16, w * 0.92, h * 0.66, w * 0.04);
    ctx.fill();
    // Заднее стекло автобуса/маршрутки.
    if (car.kind === 'bus' || car.kind === 'paz' || car.kind === 'gazelle') {
      ctx.fillStyle = body.glass;
      roundRect(ctx, left + w * 0.16, top + h * 0.22, w * 0.68, h * 0.18, w * 0.02);
      ctx.fill();
      ctx.fillStyle = 'rgba(190,225,240,0.1)';
      ctx.beginPath();
      ctx.moveTo(left + w * 0.2, top + h * 0.4);
      ctx.lineTo(left + w * 0.38, top + h * 0.22);
      ctx.lineTo(left + w * 0.46, top + h * 0.22);
      ctx.lineTo(left + w * 0.28, top + h * 0.4);
      ctx.closePath();
      ctx.fill();
      // Маршрут.
      ctx.fillStyle = '#f6efdf';
      ctx.font = `900 ${Math.max(5, w * 0.1)}px Unbounded, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(car.kind === 'bus' ? '55' : '347', 0, top + h * 0.53);
    }
    // Задние двери.
    ctx.strokeStyle = 'rgba(10,14,18,0.45)';
    ctx.lineWidth = Math.max(1, w * 0.012);
    ctx.beginPath();
    ctx.moveTo(0, top + h * 0.44);
    ctx.lineTo(0, top + h * 0.8);
    ctx.stroke();
    ctx.strokeRect(left + w * 0.08, top + h * 0.46, w * 0.84, h * 0.3);
    ctx.fillStyle = 'rgba(10,14,18,0.25)';
    ctx.fillRect(left + w * 0.1, top + h * 0.3, w * 0.12, h * 0.05);
    ctx.fillRect(left + w * 0.78, top + h * 0.3, w * 0.12, h * 0.05);
  } else {
    // Легковая: покатая крыша и стекло.
    ctx.fillStyle = body.body;
    roundRect(ctx, left + w * 0.03, top + h * 0.16, w * 0.94, h * 0.55, w * 0.12);
    ctx.fill();
    ctx.fillStyle = body.glass;
    roundRect(ctx, left + w * 0.14, top + h * 0.22, w * 0.72, h * 0.33, w * 0.07);
    ctx.fill();
    // Блик.
    ctx.fillStyle = 'rgba(190,225,240,0.13)';
    ctx.beginPath();
    ctx.moveTo(left + w * 0.18, top + h * 0.54);
    ctx.lineTo(left + w * 0.4, top + h * 0.24);
    ctx.lineTo(left + w * 0.52, top + h * 0.24);
    ctx.lineTo(left + w * 0.3, top + h * 0.54);
    ctx.closePath();
    ctx.fill();
  }

  // Бампер.
  ctx.fillStyle = 'rgba(18,22,28,0.75)';
  ctx.fillRect(left + w * 0.02, -h * 0.12, w * 0.96, h * 0.06);

  // Фонари.
  const glow = car.kind === 'snowplow' ? '#ffbf3f' : '#ff4a35';
  ctx.fillStyle = glow;
  ctx.fillRect(left + w * 0.06, -h * 0.29, w * 0.18, h * 0.07);
  ctx.fillRect(left + w * 0.76, -h * 0.29, w * 0.18, h * 0.07);
  ctx.shadowColor = glow;
  ctx.shadowBlur = w * 0.12;
  ctx.fillStyle = glow;
  ctx.fillRect(left + w * 0.08, -h * 0.28, w * 0.14, h * 0.035);
  ctx.fillRect(left + w * 0.78, -h * 0.28, w * 0.14, h * 0.035);
  ctx.shadowBlur = 0;

  // Номерной знак.
  ctx.fillStyle = '#e8e2d4';
  ctx.fillRect(-w * 0.12, -h * 0.15, w * 0.24, h * 0.05);
  ctx.fillStyle = 'rgba(22,26,30,0.75)';
  ctx.font = `700 ${Math.max(5, w * 0.06)}px Onest, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('55', 0, -h * 0.125);

  // Снег на дальней кромке крыши.
  ctx.fillStyle = rgba(pal.snow, 0.9);
  ctx.beginPath();
  ctx.ellipse(0, top - roofH * 0.55, w * 0.36, Math.max(1.5, w * 0.045), 0, 0, Math.PI * 2);
  ctx.fill();

  if (car.kind === 'snowplow') {
    // Отвал.
    ctx.fillStyle = '#d9a12f';
    ctx.beginPath();
    ctx.moveTo(left - w * 0.18, -h * 0.2);
    ctx.lineTo(left + w * 0.12, -h * 0.08);
    ctx.lineTo(left + w * 0.12, -h * 0.02);
    ctx.lineTo(left - w * 0.18, -h * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f5c451';
    ctx.fillRect(left - w * 0.04, top + h * 0.18, w * 0.08, h * 0.1);
  }

  ctx.restore();
}

interface PlayerVanArgs {
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  unit: number;
  time: number;
  speed: number;
  braking: boolean;
  boarding: boolean;
  laneLean: number;
  pal: Palette;
  passengerHeads: number;
}

/** Маршрутка сзади-сверху — главный герой кадра. */
export function drawPlayerVan(a: PlayerVanArgs): void {
  const { ctx, x, y, unit, time, speed, braking, boarding, laneLean, pal, passengerHeads } = a;
  // Кузов уже, чем полоса: с высокой камеры видно дорогу поверх крыши.
  const w = unit * 0.64;
  const fullH = w * 1.08;
  const h = fullH * 0.8;
  const roofH = fullH * 0.3;
  const bob = Math.sin(time * (2.2 + speed * 0.02)) * Math.min(2, w * 0.014);
  const tilt = laneLean * 0.035;

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(tilt);

  // Тень.
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 6, w * 0.58, w * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Выхлоп.
  if (speed < 20) {
    for (let i = 0; i < 3; i += 1) {
      const t = (time * 0.5 + i * 0.3) % 1;
      ctx.fillStyle = `rgba(220,220,215,${0.1 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(w * 0.34 + Math.sin(time + i) * 3, -h * 0.12 - t * 24, 4 + t * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Колёса.
  ctx.fillStyle = '#0e1318';
  ctx.fillRect(-w * 0.44, -h * 0.17, w * 0.15, h * 0.16);
  ctx.fillRect(w * 0.29, -h * 0.17, w * 0.15, h * 0.16);

  // Крыша: ближняя кромка шире дальней — камера смотрит сверху.
  const roofNear = -h;
  const roofFar = -h - roofH;
  ctx.fillStyle = '#b7a88e';
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, roofNear);
  ctx.lineTo(w * 0.5, roofNear);
  ctx.lineTo(w * 0.39, roofFar);
  ctx.quadraticCurveTo(0, roofFar - h * 0.03, -w * 0.39, roofFar);
  ctx.closePath();
  ctx.fill();
  // Снег на всей крыше: светлая плоскость, а не торец кузова.
  const roofSnow = ctx.createLinearGradient(0, roofNear, 0, roofFar);
  roofSnow.addColorStop(0, 'rgba(232,236,236,0.95)');
  roofSnow.addColorStop(0.55, 'rgba(246,239,223,0.98)');
  roofSnow.addColorStop(1, 'rgba(214,224,228,0.98)');
  ctx.fillStyle = roofSnow;
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, roofNear - h * 0.01);
  ctx.lineTo(w * 0.46, roofNear - h * 0.01);
  ctx.lineTo(w * 0.36, roofFar + h * 0.03);
  ctx.quadraticCurveTo(0, roofFar + h * 0.005, -w * 0.36, roofFar + h * 0.03);
  ctx.closePath();
  ctx.fill();
  // Наледь и следы на крыше.
  ctx.strokeStyle = 'rgba(150,170,180,0.28)';
  ctx.lineWidth = Math.max(1, w * 0.008);
  for (const off of [-0.28, 0.05, 0.24]) {
    ctx.beginPath();
    ctx.moveTo(w * off, roofNear - h * 0.05);
    ctx.lineTo(w * off * 0.82, roofFar + h * 0.08);
    ctx.stroke();
  }
  // Рейлинги.
  ctx.strokeStyle = 'rgba(70,60,44,0.5)';
  ctx.lineWidth = Math.max(1, w * 0.012);
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.44, roofNear - h * 0.04);
    ctx.lineTo(side * w * 0.34, roofFar + h * 0.04);
    ctx.stroke();
  }
  // Вентиляционный люк.
  ctx.fillStyle = 'rgba(120,105,80,0.45)';
  ctx.fillRect(-w * 0.1, roofFar + h * 0.27, w * 0.2, h * 0.055);
  // Тёмная кромка крыши над задней панелью.
  ctx.fillStyle = 'rgba(50,44,36,0.55)';
  ctx.fillRect(-w * 0.49, roofNear - h * 0.02, w * 0.98, Math.max(1.5, h * 0.018));

  // Кузов (задняя панель).
  ctx.fillStyle = '#d8c9a8';
  roundRect(ctx, -w * 0.5, -h, w, h * 0.98, w * 0.08);
  ctx.fill();
  ctx.fillStyle = '#f1e4c8';
  roundRect(ctx, -w * 0.48, -h * 0.97, w * 0.96, h * 0.88, w * 0.07);
  ctx.fill();

  // Задние двери.
  ctx.strokeStyle = 'rgba(70,60,44,0.35)';
  ctx.lineWidth = Math.max(1, w * 0.008);
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.92);
  ctx.lineTo(0, -h * 0.16);
  ctx.stroke();
  ctx.fillStyle = 'rgba(120,100,70,0.18)';
  ctx.fillRect(-w * 0.44, -h * 0.9, w * 0.37, h * 0.64);
  ctx.fillRect(w * 0.07, -h * 0.9, w * 0.37, h * 0.64);

  // Тёплое заднее стекло.
  const glass = ctx.createLinearGradient(0, -h * 0.9, 0, -h * 0.6);
  glass.addColorStop(0, '#1a2b36');
  glass.addColorStop(1, '#2e4752');
  ctx.fillStyle = glass;
  roundRect(ctx, -w * 0.35, -h * 0.9, w * 0.7, h * 0.27, w * 0.04);
  ctx.fill();
  // Пассажиры за стеклом.
  if (passengerHeads > 0) {
    const shown = Math.min(3, passengerHeads);
    for (let i = 0; i < shown; i += 1) {
      const hx = -w * 0.2 + i * w * 0.2;
      const hy = -h * 0.66 + Math.sin(time * 1.8 + i) * 1.2;
      ctx.fillStyle = '#d9a276';
      ctx.beginPath();
      ctx.arc(hx, hy, w * 0.035, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i % 2 ? '#8b4a64' : '#3f6f73';
      ctx.beginPath();
      ctx.arc(hx, hy + w * 0.03, w * 0.05, Math.PI, 0);
      ctx.fill();
    }
  }
  // Блик на стекле.
  ctx.fillStyle = 'rgba(190,225,240,0.12)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.64);
  ctx.lineTo(-w * 0.05, -h * 0.9);
  ctx.lineTo(w * 0.02, -h * 0.9);
  ctx.lineTo(-w * 0.2, -h * 0.64);
  ctx.closePath();
  ctx.fill();

  // Полоса маршрутки.
  ctx.fillStyle = '#2f7d76';
  ctx.fillRect(-w * 0.5, -h * 0.38, w, h * 0.1);
  ctx.fillStyle = '#4aa39a';
  ctx.fillRect(-w * 0.5, -h * 0.38, w, h * 0.025);

  // Номер 347 и город.
  ctx.fillStyle = '#121820';
  ctx.font = `900 ${Math.max(9, w * 0.12)}px Unbounded, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('347', 0, -h * 0.5);
  ctx.fillStyle = 'rgba(18,24,32,0.62)';
  ctx.font = `800 ${Math.max(4, w * 0.035)}px Onest, sans-serif`;
  ctx.fillText('ОМСК · 347', 0, -h * 0.43);

  // Фонари.
  const light = braking || boarding ? '#ff3b2b' : '#e3543c';
  ctx.fillStyle = light;
  ctx.fillRect(-w * 0.42, -h * 0.28, w * 0.18, h * 0.085);
  ctx.fillRect(w * 0.24, -h * 0.28, w * 0.18, h * 0.085);
  if (braking || boarding) {
    ctx.shadowColor = '#ff3b2b';
    ctx.shadowBlur = w * 0.18;
    ctx.fillStyle = 'rgba(255,59,43,0.7)';
    ctx.fillRect(-w * 0.46, -h * 0.31, w * 0.26, h * 0.12);
    ctx.fillRect(w * 0.2, -h * 0.31, w * 0.26, h * 0.12);
    ctx.shadowBlur = 0;
  }

  // Бампер и номер.
  ctx.fillStyle = 'rgba(18,22,28,0.82)';
  ctx.fillRect(-w * 0.5, -h * 0.17, w, h * 0.1);
  ctx.fillStyle = '#f6efdf';
  ctx.fillRect(-w * 0.13, -h * 0.155, w * 0.26, h * 0.06);
  ctx.fillStyle = '#121820';
  ctx.font = `800 ${Math.max(5, w * 0.045)}px Onest, sans-serif`;
  ctx.fillText('347', 0, -h * 0.125);

  ctx.restore();
}
