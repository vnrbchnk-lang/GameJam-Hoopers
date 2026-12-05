import type { TrafficCar } from '../game/types';
import { CAR_COLORS, VAN_COLORS, rgba, type Palette } from './theme';

interface VanArgs {
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  time: number;
  speed: number;
  braking: boolean;
  boarding: boolean;
  slip: number;
  lean?: number;
  pal: Palette;
  scale?: number;
}

export function drawVan(a: VanArgs): void {
  const { ctx, x, y, time, speed, braking, boarding, slip, lean = 0, pal, scale = 1 } = a;
  const bob = Math.sin(time * 9) * (speed > 2 ? 1.4 : 0.5) + (slip > 0 ? Math.sin(time * 30) * 2 : 0);
  ctx.save();
  ctx.translate(x, y + bob * scale);
  ctx.scale(scale, scale);
  // Лёгкий крен в сторону перестроения: движение читается, но не дёргается.
  ctx.rotate(clampLocal(lean, -1, 1) * 0.055);

  // Тень.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 47, 118, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Заднее колесо.
  drawWheel(ctx, -66, 38, 21, speed, time);
  // Переднее колесо.
  drawWheel(ctx, 68, 38, 21, speed, time);

  // Кузов.
  ctx.beginPath();
  ctx.moveTo(-112, 30);
  ctx.quadraticCurveTo(-117, 12, -115, -12);
  ctx.lineTo(-112, -36);
  ctx.quadraticCurveTo(-110, -48, -96, -49);
  ctx.lineTo(38, -50);
  ctx.quadraticCurveTo(54, -49, 66, -36);
  ctx.lineTo(100, 2);
  ctx.quadraticCurveTo(112, 12, 114, 26);
  ctx.lineTo(114, 32);
  ctx.quadraticCurveTo(112, 42, 98, 42);
  ctx.lineTo(-98, 42);
  ctx.quadraticCurveTo(-110, 42, -112, 30);
  ctx.closePath();
  const bodyG = ctx.createLinearGradient(0, -52, 0, 44);
  bodyG.addColorStop(0, '#fbf2de');
  bodyG.addColorStop(0.45, VAN_COLORS.body);
  bodyG.addColorStop(1, VAN_COLORS.bodyShade);
  ctx.fillStyle = bodyG;
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,55,35,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Полоса.
  ctx.beginPath();
  ctx.moveTo(-113, 2);
  ctx.lineTo(112, 2);
  ctx.lineTo(112, 17);
  ctx.lineTo(-113, 17);
  ctx.closePath();
  ctx.fillStyle = VAN_COLORS.stripe;
  ctx.fill();
  ctx.fillStyle = VAN_COLORS.stripeLight;
  ctx.fillRect(-113, 2, 226, 3);
  // Нижняя грязь.
  ctx.fillStyle = 'rgba(60,50,38,0.12)';
  ctx.fillRect(-110, 33, 222, 9);

  // Заднее окно.
  roundRect(ctx, -102, -40, 42, 26, 5);
  ctx.fillStyle = VAN_COLORS.window;
  ctx.fill();
  ctx.fillStyle = 'rgba(130,190,210,0.14)';
  ctx.beginPath();
  ctx.moveTo(-98, -38);
  ctx.lineTo(-78, -38);
  ctx.lineTo(-96, -14);
  ctx.lineTo(-98, -14);
  ctx.closePath();
  ctx.fill();

  // Боковые окна.
  for (const [wx, ww] of [
    [-50, 58],
    [16, 58],
  ] as const) {
    roundRect(ctx, wx, -40, ww, 27, 5);
    ctx.fillStyle = VAN_COLORS.window;
    ctx.fill();
    ctx.fillStyle = 'rgba(120,180,200,0.12)';
    ctx.beginPath();
    ctx.moveTo(wx + 4, -38);
    ctx.lineTo(wx + 24, -38);
    ctx.lineTo(wx + 4, -13);
    ctx.lineTo(wx + 4, -13);
    ctx.closePath();
    ctx.fill();
  }

  // Лобовое.
  ctx.beginPath();
  ctx.moveTo(78, -38);
  ctx.lineTo(94, -22);
  ctx.lineTo(94, -8);
  ctx.lineTo(78, -8);
  ctx.closePath();
  ctx.fillStyle = VAN_COLORS.window;
  ctx.fill();
  ctx.fillStyle = 'rgba(150,205,225,0.14)';
  ctx.beginPath();
  ctx.moveTo(80, -36);
  ctx.lineTo(92, -22);
  ctx.lineTo(92, -12);
  ctx.lineTo(80, -12);
  ctx.closePath();
  ctx.fill();

  // Водитель за стеклом.
  ctx.fillStyle = 'rgba(12,20,26,0.72)';
  ctx.beginPath();
  ctx.arc(84, -27, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(83, -18, 10, 8, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(210,170,130,0.22)';
  ctx.beginPath();
  ctx.arc(86, -28, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Дверные швы.
  ctx.strokeStyle = 'rgba(100,80,55,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-4, -40);
  ctx.lineTo(-4, 38);
  ctx.moveTo(72, -40);
  ctx.lineTo(72, 38);
  ctx.stroke();

  // Дверь (открыта при посадке).
  if (boarding) {
    roundRect(ctx, 10, -34, 48, 66, 4);
    ctx.fillStyle = 'rgba(20,30,38,0.82)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,196,107,0.35)';
    ctx.fillRect(14, -28, 40, 54);
    ctx.strokeStyle = 'rgba(255,220,160,0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, -28, 40, 54);
  } else {
    roundRect(ctx, 10, -34, 48, 66, 4);
    ctx.strokeStyle = 'rgba(80,65,45,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(14, -28, 40, 2);
  }

  // Маршрутная табличка.
  ctx.fillStyle = '#111820';
  roundRect(ctx, 30, -62, 52, 18, 3);
  ctx.fill();
  ctx.fillStyle = '#f5c451';
  ctx.font = '900 12px Unbounded, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('347', 56, -52);
  // Маленькая табличка сбоку.
  ctx.fillStyle = 'rgba(17,24,32,0.85)';
  ctx.fillRect(-108, -6, 28, 11);
  ctx.fillStyle = '#f5c451';
  ctx.font = '900 7px Onest, sans-serif';
  ctx.fillText('347', -94, 0);

  // Зеркало.
  ctx.strokeStyle = '#2c333a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(90, -26);
  ctx.lineTo(105, -32);
  ctx.stroke();
  ctx.fillStyle = '#1b2229';
  ctx.fillRect(102, -38, 9, 6);

  // Фары и стопы.
  const head = ctx.createRadialGradient(112, 25, 2, 112, 25, 46);
  head.addColorStop(0, 'rgba(255,235,180,0.65)');
  head.addColorStop(1, 'rgba(255,235,180,0)');
  ctx.fillStyle = head;
  ctx.fillRect(66, -21, 100, 90);
  ctx.fillStyle = '#ffe9ad';
  ctx.beginPath();
  ctx.ellipse(109, 24, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = braking ? '#ff4b38' : '#c0392b';
  ctx.beginPath();
  ctx.ellipse(-110, 24, 6, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (braking) {
    ctx.fillStyle = 'rgba(255,60,40,0.25)';
    ctx.beginPath();
    ctx.ellipse(-110, 24, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Снег на крыше.
  ctx.fillStyle = VAN_COLORS.snow;
  ctx.beginPath();
  ctx.moveTo(-108, -48);
  ctx.quadraticCurveTo(-40, -56, 34, -53);
  ctx.quadraticCurveTo(40, -50, 52, -42);
  ctx.lineTo(30, -44);
  ctx.quadraticCurveTo(-40, -48, -108, -42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(220,230,235,0.7)';
  ctx.beginPath();
  ctx.ellipse(-60, -51, 34, 3, -0.03, 0, Math.PI * 2);
  ctx.fill();

  // Багажник.
  ctx.strokeStyle = 'rgba(40,45,50,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-80, -56);
  ctx.lineTo(-80, -26);
  ctx.moveTo(-72, -56);
  ctx.lineTo(-72, -26);
  ctx.stroke();

  ctx.restore();

  // Выхлоп.
  if (speed > 4) {
    for (let i = 0; i < 3; i += 1) {
      const t = (time * 0.9 + i * 0.31) % 1;
      ctx.fillStyle = `rgba(190,195,195,${0.12 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(x - 120 - t * 34, y + 34, 5 + t * 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Снежная пыль из-под колёс.
  if (speed > 10) {
    ctx.fillStyle = 'rgba(240,245,248,0.16)';
    for (let i = 0; i < 5; i += 1) {
      const t = (time * 1.7 + i * 0.23) % 1;
      ctx.beginPath();
      ctx.arc(x - 80 - t * 70, y + 44 - t * 16, 3 + t * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void pal;
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  speed: number,
  time: number,
): void {
  ctx.fillStyle = VAN_COLORS.tire;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#202832';
  ctx.beginPath();
  ctx.arc(x, y, r - 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = VAN_COLORS.hub;
  ctx.beginPath();
  ctx.arc(x, y, r - 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5d666d';
  ctx.lineWidth = 1.4;
  const a = (speed * time * 0.35) % (Math.PI * 2);
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8));
  ctx.lineTo(x - Math.cos(a) * (r - 8), y - Math.sin(a) * (r - 8));
  ctx.stroke();
  ctx.fillStyle = '#c7cdd1';
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
}

interface CarArgs {
  ctx: CanvasRenderingContext2D;
  car: TrafficCar;
  x: number;
  y: number;
  time: number;
  pal: Palette;
  scale?: number;
}

export function drawTrafficCar({ ctx, car, x, y, time, pal, scale = 1 }: CarArgs): void {
  const col = CAR_COLORS[car.color % CAR_COLORS.length];
  const bob = Math.sin(time * 6 + car.wobble) * 0.8;
  ctx.save();
  ctx.translate(x, y + bob * scale);
  ctx.scale(scale, scale);
  // Тень.
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath();
  ctx.ellipse(0, car.height * 0.36, car.len * 0.48, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  if (car.kind === 'snowplow') {
    drawSnowplow(ctx, car, time, pal);
    ctx.restore();
    return;
  }
  if (car.kind === 'bus') {
    drawBus(ctx, car, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'truck') {
    drawTruck(ctx, car, col, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'gazelle') {
    drawTruck(ctx, car, col, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'paz') {
    drawBus(ctx, car, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'retro') {
    drawRetro(ctx, car, col, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'uaz') {
    drawUaz(ctx, car, col, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'pickup') {
    drawPickup(ctx, car, col, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'ambulance') {
    drawAmbulance(ctx, car, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'tractor') {
    drawTractor(ctx, car, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'food') {
    drawFoodTruck(ctx, car, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'limo') {
    drawLimo(ctx, car, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'scooter') {
    drawScooter(ctx, car, time);
    ctx.restore();
    return;
  }
  if (car.kind === 'wedding') {
    drawWedding(ctx, car, col, time);
    ctx.restore();
    return;
  }

  const L = car.len;
  const H = car.height;
  const wheelY = H * 0.32;
  const wheelR = H * 0.19;
  drawWheel(ctx, -L * 0.28, wheelY, wheelR, 12, time);
  drawWheel(ctx, L * 0.3, wheelY, wheelR, 12, time);

  // Кузов.
  const top = -H * 0.62;
  ctx.beginPath();
  if (car.kind === 'hatch') {
    ctx.moveTo(-L * 0.46, H * 0.28);
    ctx.lineTo(-L * 0.48, -H * 0.18);
    ctx.quadraticCurveTo(-L * 0.42, -H * 0.62, -L * 0.18, -H * 0.64);
    ctx.lineTo(L * 0.26, -H * 0.58);
    ctx.quadraticCurveTo(L * 0.46, -H * 0.4, L * 0.48, -H * 0.05);
    ctx.lineTo(L * 0.46, H * 0.28);
  } else {
    ctx.moveTo(-L * 0.48, H * 0.26);
    ctx.lineTo(-L * 0.49, -H * 0.14);
    ctx.quadraticCurveTo(-L * 0.44, -H * 0.42, -L * 0.22, -H * 0.44);
    ctx.lineTo(L * 0.16, -H * 0.4);
    ctx.quadraticCurveTo(L * 0.36, -H * 0.3, L * 0.46, -H * 0.08);
    ctx.lineTo(L * 0.48, H * 0.26);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, top, 0, H * 0.3);
  g.addColorStop(0, col.body);
  g.addColorStop(1, col.shade);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Окна.
  ctx.fillStyle = col.glass;
  if (car.kind === 'hatch') {
    roundRect(ctx, -L * 0.33, -H * 0.5, L * 0.24, H * 0.25, 4);
    ctx.fill();
    roundRect(ctx, -L * 0.02, -H * 0.49, L * 0.3, H * 0.24, 4);
    ctx.fill();
  } else {
    roundRect(ctx, -L * 0.34, -H * 0.36, L * 0.24, H * 0.22, 4);
    ctx.fill();
    roundRect(ctx, -L * 0.04, -H * 0.34, L * 0.28, H * 0.2, 4);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(160,210,230,0.12)';
  ctx.fillRect(-L * 0.32, -H * 0.34, L * 0.08, H * 0.16);

  // Снег.
  ctx.fillStyle = 'rgba(245,241,233,0.9)';
  ctx.beginPath();
  ctx.ellipse(0, -H * 0.53, L * 0.24, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Такси: шашечки и фонарь на крыше.
  if (car.kind === 'taxi') {
    ctx.fillStyle = 'rgba(246,239,223,0.9)';
    for (let i = 0; i < 8; i += 1) {
      if (i % 2 === 0) ctx.fillRect(-L * 0.4 + i * (L * 0.1), -H * 0.02, L * 0.07, H * 0.08);
    }
    ctx.fillStyle = '#f5c451';
    roundRect(ctx, -L * 0.12, -H * 0.72, L * 0.28, H * 0.12, 3);
    ctx.fill();
    ctx.fillStyle = '#14181c';
    ctx.font = `900 ${Math.max(6, H * 0.07)}px Onest, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ТАКСИ', L * 0.02, -H * 0.66);
  }

  // Задние фонари.
  ctx.fillStyle = '#e8563f';
  ctx.fillRect(-L * 0.48, H * 0.02, 5, H * 0.12);
  if (car.blink > 0) {
    ctx.fillStyle = Math.floor(car.blink * 8) % 2 ? '#ffc451' : '#7a4a1a';
    ctx.fillRect(-L * 0.48, -H * 0.02, 6, 6);
    ctx.fillRect(L * 0.44, -H * 0.02, 6, 6);
  }
  // Передняя фара.
  ctx.fillStyle = '#ffe6ad';
  ctx.fillRect(L * 0.44, H * 0.05, 5, H * 0.09);
  ctx.restore();
  void top;
  void pal;
}

function drawRetro(
  ctx: CanvasRenderingContext2D,
  car: TrafficCar,
  col: { body: string; shade: string; glass: string },
  time: number,
): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.31, H * 0.3, H * 0.17, 8, time);
  drawWheel(ctx, L * 0.3, H * 0.3, H * 0.17, 8, time);
  ctx.beginPath();
  ctx.moveTo(-L * 0.48, H * 0.24);
  ctx.lineTo(-L * 0.44, -H * 0.08);
  ctx.quadraticCurveTo(-L * 0.3, -H * 0.42, -L * 0.04, -H * 0.44);
  ctx.quadraticCurveTo(L * 0.22, -H * 0.4, L * 0.4, -H * 0.08);
  ctx.lineTo(L * 0.46, H * 0.24);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -H * 0.45, 0, H * 0.25);
  g.addColorStop(0, col.body);
  g.addColorStop(1, col.shade);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Хром и окна.
  ctx.fillStyle = 'rgba(225,228,220,0.75)';
  ctx.fillRect(-L * 0.46, H * 0.02, L * 0.92, H * 0.05);
  ctx.fillStyle = col.glass;
  roundRect(ctx, -L * 0.28, -H * 0.34, L * 0.24, H * 0.2, 5);
  ctx.fill();
  roundRect(ctx, L * 0.02, -H * 0.33, L * 0.24, H * 0.19, 5);
  ctx.fill();
  // Круглые фары.
  ctx.fillStyle = '#ffe6ad';
  ctx.beginPath();
  ctx.arc(L * 0.4, H * 0.08, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8563f';
  ctx.fillRect(-L * 0.47, H * 0.06, 5, 7);
  // Снег на крыше.
  ctx.fillStyle = 'rgba(245,241,233,0.9)';
  ctx.beginPath();
  ctx.ellipse(-L * 0.02, -H * 0.43, L * 0.22, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawUaz(
  ctx: CanvasRenderingContext2D,
  car: TrafficCar,
  col: { body: string; shade: string; glass: string },
  time: number,
): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.3, H * 0.32, H * 0.18, 8, time);
  drawWheel(ctx, L * 0.3, H * 0.32, H * 0.18, 8, time);
  ctx.fillStyle = col.body;
  roundRect(ctx, -L * 0.47, -H * 0.48, L * 0.94, H * 0.76, 5);
  ctx.fill();
  ctx.fillStyle = col.shade;
  ctx.fillRect(-L * 0.47, H * 0.12, L * 0.94, H * 0.1);
  ctx.fillStyle = col.glass;
  for (let i = 0; i < 3; i += 1) {
    roundRect(ctx, -L * 0.34 + i * L * 0.23, -H * 0.36, L * 0.18, H * 0.18, 3);
    ctx.fill();
  }
  // Запаска и решётка.
  ctx.fillStyle = 'rgba(20,26,30,0.7)';
  ctx.beginPath();
  ctx.arc(-L * 0.48, -H * 0.12, H * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b333a';
  for (let i = 0; i < 4; i += 1) ctx.fillRect(L * 0.28 + i * 5, -H * 0.1, 3, H * 0.14);
  ctx.fillStyle = '#ffe6ad';
  ctx.fillRect(L * 0.44, H * 0.02, 5, H * 0.1);
  ctx.fillStyle = 'rgba(245,241,233,0.9)';
  ctx.fillRect(-L * 0.4, -H * 0.5, L * 0.8, 3);
}

function drawPickup(
  ctx: CanvasRenderingContext2D,
  car: TrafficCar,
  col: { body: string; shade: string; glass: string },
  time: number,
): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.31, H * 0.3, H * 0.17, 8, time);
  drawWheel(ctx, L * 0.28, H * 0.3, H * 0.17, 8, time);
  // Кузов и кабина.
  ctx.fillStyle = col.body;
  roundRect(ctx, -L * 0.48, -H * 0.3, L * 0.98, H * 0.55, 4);
  ctx.fill();
  roundRect(ctx, L * 0.18, -H * 0.52, L * 0.3, H * 0.34, 4);
  ctx.fill();
  ctx.fillStyle = col.shade;
  ctx.fillRect(-L * 0.48, H * 0.05, L * 0.66, H * 0.12);
  // Открытый кузов с коробками.
  ctx.fillStyle = '#8f6b47';
  ctx.fillRect(-L * 0.46, -H * 0.28, L * 0.62, H * 0.1);
  ctx.fillStyle = '#b98a58';
  ctx.fillRect(-L * 0.4, -H * 0.4, L * 0.16, H * 0.15);
  ctx.fillRect(-L * 0.22, -H * 0.36, L * 0.14, H * 0.11);
  ctx.fillStyle = col.glass;
  roundRect(ctx, L * 0.24, -H * 0.45, L * 0.18, H * 0.18, 3);
  ctx.fill();
  ctx.fillStyle = '#ffe6ad';
  ctx.fillRect(L * 0.45, H * 0.02, 5, H * 0.09);
  ctx.fillStyle = '#e8563f';
  ctx.fillRect(-L * 0.47, H * 0.04, 5, 7);
}

function drawAmbulance(ctx: CanvasRenderingContext2D, car: TrafficCar, time: number): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.3, H * 0.3, H * 0.17, 8, time);
  drawWheel(ctx, L * 0.3, H * 0.3, H * 0.17, 8, time);
  ctx.fillStyle = '#e9e7dc';
  roundRect(ctx, -L * 0.48, -H * 0.58, L * 0.96, H * 0.86, 6);
  ctx.fill();
  ctx.fillStyle = '#c43d32';
  ctx.fillRect(-L * 0.48, -H * 0.08, L * 0.96, H * 0.12);
  ctx.fillStyle = '#25343d';
  roundRect(ctx, L * 0.18, -H * 0.42, L * 0.24, H * 0.2, 3);
  ctx.fill();
  // Крест.
  ctx.fillStyle = '#c43d32';
  ctx.fillRect(-L * 0.12, -H * 0.42, 8, H * 0.22);
  ctx.fillRect(-L * 0.18, -H * 0.35, L * 0.14, 8);
  // Маячок.
  const on = Math.floor(time * 8) % 2 === 0;
  ctx.fillStyle = on ? '#6fc6ff' : '#b63b35';
  ctx.beginPath();
  ctx.arc(0, -H * 0.64, 5, 0, Math.PI * 2);
  ctx.fill();
  if (on) {
    const g = ctx.createRadialGradient(0, -H * 0.64, 2, 0, -H * 0.64, 38);
    g.addColorStop(0, 'rgba(111,198,255,0.45)');
    g.addColorStop(1, 'rgba(111,198,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-42, -H * 0.64 - 42, 84, 84);
  }
  ctx.fillStyle = '#ffe6ad';
  ctx.fillRect(L * 0.44, H * 0.02, 5, H * 0.08);
}

function drawTractor(ctx: CanvasRenderingContext2D, car: TrafficCar, time: number): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.28, H * 0.3, H * 0.24, 4, time);
  drawWheel(ctx, L * 0.28, H * 0.3, H * 0.14, 4, time);
  ctx.fillStyle = '#c8543a';
  roundRect(ctx, -L * 0.38, -H * 0.34, L * 0.55, H * 0.44, 4);
  ctx.fill();
  ctx.fillStyle = '#3b454b';
  roundRect(ctx, -L * 0.12, -H * 0.56, L * 0.28, H * 0.26, 4);
  ctx.fill();
  ctx.fillStyle = '#9ed3df';
  roundRect(ctx, -L * 0.06, -H * 0.52, L * 0.16, H * 0.16, 2);
  ctx.fill();
  // Труба и дымок.
  ctx.fillStyle = '#2e363b';
  ctx.fillRect(L * 0.06, -H * 0.74, 5, H * 0.24);
  for (let i = 0; i < 3; i += 1) {
    const t = (time * 0.4 + i * 0.22) % 1;
    ctx.fillStyle = `rgba(210,215,215,${0.14 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(L * 0.08 + t * 22, -H * 0.76 - t * 34, 4 + t * 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffe6ad';
  ctx.fillRect(L * 0.32, H * 0.02, 5, H * 0.08);
}

function drawFoodTruck(ctx: CanvasRenderingContext2D, car: TrafficCar, time: number): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.3, H * 0.29, H * 0.16, 6, time);
  drawWheel(ctx, L * 0.28, H * 0.29, H * 0.16, 6, time);
  ctx.fillStyle = '#c8b48e';
  roundRect(ctx, -L * 0.48, -H * 0.55, L * 0.96, H * 0.84, 5);
  ctx.fill();
  ctx.fillStyle = '#3f938c';
  ctx.fillRect(-L * 0.48, -H * 0.3, L * 0.96, H * 0.14);
  // Окно и навес.
  ctx.fillStyle = '#ffd88a';
  roundRect(ctx, -L * 0.38, -H * 0.3, L * 0.44, H * 0.22, 3);
  ctx.fill();
  ctx.fillStyle = '#e3543c';
  ctx.fillRect(-L * 0.42, -H * 0.34, L * 0.52, 4);
  ctx.fillStyle = '#1a2026';
  roundRect(ctx, -L * 0.26, -H * 0.52, L * 0.36, H * 0.13, 3);
  ctx.fill();
  ctx.fillStyle = '#f5c451';
  ctx.font = `900 ${Math.max(6, H * 0.075)}px Onest, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ШАУРМА', -L * 0.08, -H * 0.455);
  ctx.fillStyle = '#ffe6ad';
  ctx.fillRect(L * 0.44, H * 0.02, 5, H * 0.08);
}

function drawLimo(ctx: CanvasRenderingContext2D, car: TrafficCar, time: number): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.3, H * 0.28, H * 0.16, 8, time);
  drawWheel(ctx, L * 0.28, H * 0.28, H * 0.16, 8, time);
  ctx.fillStyle = '#1d2026';
  roundRect(ctx, -L * 0.49, -H * 0.34, L * 0.98, H * 0.5, 4);
  ctx.fill();
  ctx.fillStyle = '#2d333b';
  roundRect(ctx, -L * 0.28, -H * 0.52, L * 0.58, H * 0.2, 3);
  ctx.fill();
  ctx.fillStyle = '#9fd6e4';
  for (let i = 0; i < 3; i += 1) {
    roundRect(ctx, -L * 0.24 + i * L * 0.24, -H * 0.47, L * 0.18, H * 0.12, 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(230,235,235,0.55)';
  ctx.fillRect(-L * 0.48, H * 0.02, L * 0.96, 2);
  ctx.fillStyle = '#ffe6ad';
  ctx.fillRect(L * 0.46, H * 0.02, 5, H * 0.07);
  ctx.fillStyle = '#e8563f';
  ctx.fillRect(-L * 0.48, H * 0.02, 5, H * 0.07);
}

function drawScooter(ctx: CanvasRenderingContext2D, car: TrafficCar, time: number): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.3, H * 0.34, H * 0.13, 14, time);
  drawWheel(ctx, L * 0.3, H * 0.34, H * 0.13, 14, time);
  ctx.fillStyle = '#3f938c';
  roundRect(ctx, -L * 0.22, -H * 0.1, L * 0.42, H * 0.22, 4);
  ctx.fill();
  // Курьер.
  ctx.fillStyle = '#e3543c';
  roundRect(ctx, -L * 0.02, -H * 0.58, L * 0.22, H * 0.42, 5);
  ctx.fill();
  ctx.fillStyle = '#f0c9a3';
  ctx.beginPath();
  ctx.arc(L * 0.09, -H * 0.66, H * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5c451';
  roundRect(ctx, -L * 0.32, -H * 0.44, L * 0.24, H * 0.26, 3);
  ctx.fill();
  ctx.fillStyle = '#14181c';
  ctx.font = `900 ${Math.max(5, H * 0.08)}px Onest, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ЕДА', -L * 0.2, -H * 0.31);
  ctx.fillStyle = '#ffe6ad';
  ctx.beginPath();
  ctx.arc(L * 0.33, -H * 0.06, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawWedding(
  ctx: CanvasRenderingContext2D,
  car: TrafficCar,
  col: { body: string; shade: string; glass: string },
  time: number,
): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.28, H * 0.3, H * 0.17, 8, time);
  drawWheel(ctx, L * 0.28, H * 0.3, H * 0.17, 8, time);
  ctx.beginPath();
  ctx.moveTo(-L * 0.48, H * 0.24);
  ctx.lineTo(-L * 0.45, -H * 0.1);
  ctx.quadraticCurveTo(-L * 0.3, -H * 0.45, 0, -H * 0.45);
  ctx.quadraticCurveTo(L * 0.28, -H * 0.42, L * 0.44, -H * 0.08);
  ctx.lineTo(L * 0.47, H * 0.24);
  ctx.closePath();
  ctx.fillStyle = col.body;
  ctx.fill();
  ctx.fillStyle = col.glass;
  roundRect(ctx, -L * 0.3, -H * 0.34, L * 0.23, H * 0.18, 3);
  ctx.fill();
  roundRect(ctx, L * 0.02, -H * 0.33, L * 0.24, H * 0.17, 3);
  ctx.fill();
  // Белые ленты и цветы.
  ctx.strokeStyle = 'rgba(250,248,238,0.95)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-L * 0.36, -H * 0.37);
  ctx.quadraticCurveTo(0, -H * 0.58, L * 0.36, -H * 0.37);
  ctx.stroke();
  ctx.fillStyle = '#f5c451';
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.arc(-L * 0.32 + i * L * 0.16, -H * 0.4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffe6ad';
  ctx.fillRect(L * 0.44, H * 0.02, 5, H * 0.08);
}

function drawTruck(
  ctx: CanvasRenderingContext2D,
  car: TrafficCar,
  col: { body: string; shade: string; glass: string },
  time: number,
): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.3, H * 0.3, H * 0.18, 8, time);
  drawWheel(ctx, L * 0.26, H * 0.3, H * 0.18, 8, time);
  // Фургон.
  ctx.fillStyle = '#b9b3a4';
  roundRect(ctx, -L * 0.48, -H * 0.55, L * 0.6, H * 0.85, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let i = 0; i < 5; i += 1) ctx.fillRect(-L * 0.44 + i * L * 0.11, -H * 0.5, 2, H * 0.7);
  ctx.fillStyle = 'rgba(30,35,40,0.16)';
  ctx.fillRect(-L * 0.42, -H * 0.12, L * 0.48, 4);
  // Кабина.
  ctx.fillStyle = col.body;
  roundRect(ctx, L * 0.12, -H * 0.38, L * 0.34, H * 0.64, 5);
  ctx.fill();
  ctx.fillStyle = col.glass;
  roundRect(ctx, L * 0.18, -H * 0.32, L * 0.22, H * 0.2, 3);
  ctx.fill();
  ctx.fillStyle = '#ffe6ad';
  ctx.fillRect(L * 0.42, H * 0.02, 5, 6);
  ctx.fillStyle = '#e8563f';
  ctx.fillRect(-L * 0.48, 0, 5, 8);
  ctx.fillStyle = 'rgba(245,241,233,0.9)';
  ctx.beginPath();
  ctx.ellipse(-L * 0.18, -H * 0.57, L * 0.3, 3, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBus(ctx: CanvasRenderingContext2D, car: TrafficCar, time: number): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.3, H * 0.32, H * 0.16, 6, time);
  drawWheel(ctx, L * 0.28, H * 0.32, H * 0.16, 6, time);
  ctx.fillStyle = '#c9c3b0';
  roundRect(ctx, -L * 0.48, -H * 0.58, L * 0.96, H * 0.94, 7);
  ctx.fill();
  ctx.fillStyle = '#e0b54b';
  ctx.fillRect(-L * 0.48, -H * 0.06, L * 0.96, H * 0.16);
  ctx.fillStyle = '#20323b';
  for (let i = 0; i < 6; i += 1) {
    roundRect(ctx, -L * 0.44 + i * L * 0.147, -H * 0.46, L * 0.115, H * 0.24, 2);
    ctx.fill();
  }
  // Пассажиры в окнах.
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = ['#b85b4a', '#4b6f73', '#b08a4a', '#5b5d7a'][i];
    ctx.beginPath();
    ctx.arc(-L * 0.4 + i * L * 0.19, -H * 0.34, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffe6ad';
  ctx.fillRect(L * 0.43, -H * 0.06, 5, H * 0.1);
  ctx.fillStyle = '#e8563f';
  ctx.fillRect(-L * 0.48, -H * 0.04, 5, H * 0.12);
  ctx.fillStyle = 'rgba(245,241,233,0.9)';
  ctx.beginPath();
  ctx.ellipse(0, -H * 0.6, L * 0.4, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a222a';
  ctx.font = '900 10px Onest, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ОМСК', 0, -H * 0.16);
}

function drawSnowplow(
  ctx: CanvasRenderingContext2D,
  car: TrafficCar,
  time: number,
  pal: Palette,
): void {
  const L = car.len;
  const H = car.height;
  drawWheel(ctx, -L * 0.26, H * 0.28, H * 0.16, 4, time);
  drawWheel(ctx, L * 0.18, H * 0.28, H * 0.16, 4, time);
  ctx.fillStyle = '#d8752e';
  roundRect(ctx, -L * 0.36, -H * 0.38, L * 0.58, H * 0.66, 5);
  ctx.fill();
  ctx.fillStyle = '#e9d9b8';
  ctx.fillRect(-L * 0.34, -H * 0.05, L * 0.54, H * 0.12);
  ctx.fillStyle = '#22313a';
  roundRect(ctx, L * 0.06, -H * 0.33, L * 0.14, H * 0.2, 3);
  ctx.fill();
  // Отвал.
  ctx.beginPath();
  ctx.moveTo(L * 0.3, H * 0.22);
  ctx.lineTo(L * 0.5, H * 0.02);
  ctx.lineTo(L * 0.5, H * 0.44);
  ctx.closePath();
  ctx.fillStyle = '#f0b13b';
  ctx.fill();
  ctx.strokeStyle = '#7a4b17';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Маячок.
  const on = Math.floor(time * 4) % 2 === 0;
  ctx.fillStyle = on ? '#ffb340' : '#6b4520';
  ctx.beginPath();
  ctx.arc(-L * 0.2, -H * 0.46, 5, 0, Math.PI * 2);
  ctx.fill();
  if (on) {
    const g = ctx.createRadialGradient(-L * 0.2, -H * 0.46, 2, -L * 0.2, -H * 0.46, 46);
    g.addColorStop(0, 'rgba(255,179,64,0.35)');
    g.addColorStop(1, 'rgba(255,179,64,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-L * 0.2 - 50, -H * 0.46 - 50, 100, 100);
  }
  // Красные фонари.
  ctx.fillStyle = '#e8563f';
  ctx.fillRect(-L * 0.36, 0, 5, H * 0.1);
  ctx.fillRect(-L * 0.36, 0, 5, H * 0.1);
  void pal;
}

function clampLocal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export { roundRect };
