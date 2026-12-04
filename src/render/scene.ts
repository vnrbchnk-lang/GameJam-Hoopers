import type { GameState, TrafficCar } from '../game/types';
import { districtAt, ROUTE } from '../game/route';
import { buildRoster } from '../game/passengers';
import { clamp } from '../utils/math';
import { CanvasView } from './view';
import { Snow, Effects } from './effects';
import { PALETTES, rgba, type Palette } from './theme';
import {
  makeCamera,
  laneX,
  laneWidth,
  type Camera3D,
} from './perspective';
import {
  drawKioskRear,
  drawPlayerRear,
  drawRoadRear,
  drawSkyRear,
  drawStopsRear,
  drawStreetRear,
  drawTrafficRearAll,
} from './behind';

/** Сцена «из-за маршрутки»: дорога уходит к горизонту, город живёт по сторонам. */
export class Scene {
  readonly view: CanvasView;
  readonly snow = new Snow(150);
  readonly effects = new Effects();
  time = 0;
  calm = false;
  private cam: Camera3D | null = null;
  private menuTick = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.view = new CanvasView(canvas);
  }

  get w(): number {
    return this.view.w;
  }

  get h(): number {
    return this.view.h;
  }

  /** Точка маршрутки на экране — для всплывающих цифр и искр. */
  playerPoint(state?: GameState): { x: number; y: number } {
    const cam = this.cam;
    if (!cam) return { x: this.view.w / 2, y: this.view.h * 0.62 };
    const lane = state?.laneFloat ?? 1;
    return {
      x: laneX(cam, lane, 1),
      y: cam.playerY - laneWidth(cam, 1) * 0.95 - 16,
    };
  }

  playerX(state?: GameState): number {
    return this.playerPoint(state).x;
  }

  bridgeMix(z: number): number {
    if (z < 62_000) return 0;
    if (z < 71_000) return (z - 62_000) / 9_000;
    if (z < 99_000) return 1;
    if (z < 109_000) return 1 - (z - 99_000) / 10_000;
    return 0;
  }

  renderMenu(dt: number, state: GameState): void {
    this.menuTick += dt;
    const traffic: TrafficCar[] = [
      {
        id: 9001,
        lane: 0,
        laneFrom: 0,
        laneTo: 0,
        laneT: 1,
        z: 16_400,
        speed: 30,
        kind: 'car',
        color: 1,
        len: 190,
        height: 82,
        hit: false,
        blink: 0,
        laneChangeIn: 9,
        wobble: 0,
      },
      {
        id: 9002,
        lane: 2,
        laneFrom: 2,
        laneTo: 2,
        laneT: 1,
        z: 17_200,
        speed: 24,
        kind: 'gazelle',
        color: 3,
        len: 250,
        height: 100,
        hit: false,
        blink: 0,
        laneChangeIn: 9,
        wobble: 2,
      },
    ];
    const menuQueues = state.queues.some((q) => q.length > 0) ? state.queues : buildRoster(ROUTE, 347);
    const menuState: GameState = {
      ...state,
      z: 14_200,
      speed: 0,
      lane: 1,
      laneFloat: 1,
      laneTarget: 1,
      boarding: null,
      phase: 'countdown',
      served: ROUTE.stops.map(() => false),
      missed: ROUTE.stops.map(() => false),
      nextStop: 0,
      queues: menuQueues,
      traffic,
      hazards: [],
    } as GameState;
    this.renderWorld(menuState, dt, true);
  }

  renderGame(state: GameState, dt: number): void {
    this.renderWorld(state, dt, false);
  }

  private renderWorld(state: GameState, dt: number, menu: boolean): void {
    this.time += dt;
    const { ctx, w, h } = this.view;
    this.view.begin();
    this.snow.update(dt, state.speed);
    this.effects.update(dt);

    const district = districtAt(state.z).id;
    const pal = PALETTES[district];
    const cam = makeCamera(w, h, state.z);
    this.cam = cam;
    const bridge = this.bridgeMix(state.z);

    ctx.save();
    if (!this.calm && !menu && state.shake > 0.001) {
      const s = state.shake * 7;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    drawSkyRear(ctx, cam, district, bridge, this.time);
    drawRoadRear(ctx, cam, state, pal, this.time, bridge);
    drawStreetRear(ctx, cam, state, pal, this.time, menu);
    drawStopsRear(ctx, cam, state, pal, this.time);
    drawKioskRear(ctx, cam, state, pal, this.time);
    drawTrafficRearAll(ctx, cam, state, pal, this.time);
    this.drawTailGlow(cam, state, pal);
    drawPlayerRear(ctx, cam, state, pal, this.time);
    this.effects.draw(ctx);
    drawSpeedLinesRear(ctx, cam, state, pal, this.time);
    this.snow.draw(ctx, w, h, pal, menu);

    if (state.flash > 0) {
      ctx.fillStyle = `rgba(227,84,60,${state.flash * 0.22})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (state.phase === 'arrived') {
      const a = clamp(state.arrivalT / 2.5, 0, 1);
      ctx.fillStyle = `rgba(248,241,226,${a * 0.08})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  private drawTailGlow(cam: Camera3D, state: GameState, pal: Palette): void {
    const { ctx } = this.view;
    const x = laneX(cam, state.laneFloat, 1);
    const y = cam.playerY;
    const glow = ctx.createRadialGradient(x, y + 4, 2, x, y + 4, cam.roadWidth * 0.18);
    glow.addColorStop(0, 'rgba(255,64,44,0.2)');
    glow.addColorStop(1, 'rgba(255,64,44,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - cam.roadWidth * 0.2, y - 30, cam.roadWidth * 0.4, 90);
    void pal;
  }
}

/** Радиальные следы скорости из точки схода. */
function drawSpeedLinesRear(
  ctx: CanvasRenderingContext2D,
  cam: Camera3D,
  state: GameState,
  pal: Palette,
  time: number,
): void {
  const k = Math.max(0, (state.speed - 52) / 34);
  if (k <= 0) return;
  const cx = cam.w / 2;
  const cy = cam.horizon + 6;
  ctx.save();
  ctx.globalAlpha = k * 0.22;
  ctx.strokeStyle = rgba(pal.snow, 0.9);
  ctx.lineWidth = 1;
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2 + time * 0.06;
    const r0 = cam.w * (0.16 + ((time * 0.16 + i * 0.07) % 1) * 0.22);
    const r1 = r0 + cam.w * 0.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.45);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.45);
    ctx.stroke();
  }
  ctx.restore();
}
