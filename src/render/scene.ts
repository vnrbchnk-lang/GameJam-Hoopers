import type { GameState, Passenger, PassengerKind } from '../game/types';
import { districtAt, ROUTE } from '../game/route';
import { clamp, smoothstep, makeRng } from '../utils/math';
import { CanvasView } from './view';
import {
  drawFarCity,
  drawMidCity,
  drawNearCity,
  drawSky,
  drawTrolleyWires,
  drawLamp,
  drawTheater,
  drawFactory,
  drawSign,
  drawBridge,
  drawMenuCity,
} from './background';
import { drawRoad, drawSnowBank, laneCenter, ROAD_BOTTOM, ROAD_TOP, SIDEWALK_TOP } from './road';
import { drawTrafficCar, drawVan } from './vehicles';
import { drawStopBack, drawStopPeople, drawPassengerSprite } from './people';
import { drawSidewalkProps } from './props';
import { Snow, Effects, drawSpeedLines } from './effects';
import { PALETTES, rgba, COAT, SKIN } from './theme';

export class Scene {
  readonly view: CanvasView;
  readonly snow = new Snow(160);
  readonly effects = new Effects();
  time = 0;
  calm = false;
  private lastPlayerX = 0;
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

  playerX(state?: GameState): number {
    const x = this.view.w * 0.255;
    if (state) this.lastPlayerX = x;
    return x;
  }

  bridgeMix(z: number): number {
    return smoothstep(62_000, 71_000, z) * (1 - smoothstep(99_000, 109_000, z));
  }

  renderMenu(dt: number): void {
    this.menuTick += dt;
    this.time += dt;
    const { ctx, w } = this.view;
    this.view.begin();
    this.snow.update(dt, 0);
    drawMenuCity(ctx, w, this.menuTick);
    this.drawMenuStreet(w);
    drawSidewalkProps(ctx, w, 12_000 + Math.sin(this.menuTick * 0.05) * 80, w * 0.63, {
      z: 12_000,
      served: ROUTE.stops.map(() => false),
      missed: ROUTE.stops.map(() => false),
      nextStop: 0,
      boarding: null,
      boardedAt: ROUTE.stops.map(() => 0),
      queues: ROUTE.stops.map(() => []),
      onboard: 0,
      onboardList: [],
      deliveredList: [],
      complaintList: [],
      leftBehind: 0,
    } as unknown as GameState, PALETTES.center, this.menuTick);
    // Фургон у театра.
    const vx = w * 0.60;
    const vy = laneCenter(2) - 24;
    // Табличка остановки за спинами пассажиров.
    this.drawMenuStopSign(ctx, vx - 360, vy + 221);
    // Пассажиры на тротуаре.
    drawPassengerSprite(ctx, vx - 320, 878, 'babushka', 4, 1.35, 0, PALETTES.center, this.menuTick);
    drawPassengerSprite(ctx, vx - 265, 878, 'student', 9, 1.3, 0, PALETTES.center, this.menuTick + 1);
    drawPassengerSprite(ctx, vx - 215, 878, 'cat', 12, 1.24, 0, PALETTES.center, this.menuTick + 2);
    ctx.save();
    ctx.translate(vx, vy);
    ctx.scale(1.55, 1.55);
    drawVan({
      ctx,
      x: 0,
      y: 0,
      time: this.menuTick,
      speed: 0,
      braking: false,
      boarding: false,
      slip: 0,
      pal: PALETTES.center,
    });
    ctx.restore();
    // Свет фар на снегу.
    const hg = ctx.createLinearGradient(vx + 190, vy, vx + 620, vy);
    hg.addColorStop(0, 'rgba(255,230,170,0.26)');
    hg.addColorStop(1, 'rgba(255,230,170,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(vx + 165, vy - 62);
    ctx.lineTo(vx + 660, vy - 120);
    ctx.lineTo(vx + 660, vy + 90);
    ctx.lineTo(vx + 165, vy + 55);
    ctx.closePath();
    ctx.fill();
    // Передний план: фонарь и снег.
    drawLamp(ctx, w * 0.08, 910, 1.2, PALETTES.center, this.menuTick, true);
    drawLamp(ctx, vx - 390, 910, 1.35, PALETTES.center, this.menuTick, true);
    this.drawMenuMarquee(ctx, 1060, 358);
    drawLamp(ctx, w * 0.93, 905, 0.95, PALETTES.center, this.menuTick, true);
    this.snow.draw(ctx, w, this.h, PALETTES.center, true);
  }

  private drawMenuMarquee(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.fillStyle = '#171b22';
    ctx.fillRect(x - 110, y - 16, 220, 32);
    ctx.strokeStyle = 'rgba(245,196,81,0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 108, y - 14, 216, 28);
    ctx.fillStyle = '#f5c451';
    ctx.font = '900 12px Onest, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ДРАМТЕАТР', x, y + 1);
    ctx.restore();
  }

  private drawMenuStopSign(ctx: CanvasRenderingContext2D, x: number, base: number): void {
    ctx.save();
    ctx.strokeStyle = '#2e353d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, base + 40);
    ctx.lineTo(x, base - 190);
    ctx.stroke();
    ctx.fillStyle = '#f5c451';
    ctx.fillRect(x - 62, base - 236, 124, 48);
    ctx.fillStyle = '#121820';
    ctx.font = '900 22px Unbounded, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('347', x, base - 216);
    ctx.fillStyle = 'rgba(18,24,32,0.7)';
    ctx.font = '700 8px Onest, sans-serif';
    ctx.fillText('ОСТАНОВКА', x, base - 198);
    ctx.fillStyle = '#0c1420';
    ctx.fillRect(x - 80, base - 180, 160, 24);
    ctx.fillStyle = '#f5c451';
    ctx.font = '800 9px Onest, sans-serif';
    ctx.fillText('ДРАМТЕАТР · ЛЮБИНСКИЙ', x, base - 168);
    ctx.restore();
  }

  private drawMenuStreet(w: number): void {
    const { ctx } = this.view;
    // Асфальт.
    const g = ctx.createLinearGradient(0, ROAD_TOP, 0, ROAD_BOTTOM);
    g.addColorStop(0, '#1d232c');
    g.addColorStop(0.5, '#2a303b');
    g.addColorStop(1, '#171c24');
    ctx.fillStyle = g;
    ctx.fillRect(0, ROAD_TOP, w, ROAD_BOTTOM - ROAD_TOP);
    // Разметка.
    ctx.fillStyle = 'rgba(240,234,220,0.2)';
    for (const y of [ROAD_TOP + (ROAD_BOTTOM - ROAD_TOP) / 3, ROAD_TOP + ((ROAD_BOTTOM - ROAD_TOP) * 2) / 3]) {
      for (let x = 40; x < w; x += 150) ctx.fillRect(x, y - 2, 82, 4);
    }
    // Тротуар.
    ctx.fillStyle = '#cfc7b7';
    ctx.fillRect(0, SIDEWALK_TOP, w, 900 - SIDEWALK_TOP);
    ctx.fillStyle = '#8e887c';
    ctx.fillRect(0, SIDEWALK_TOP, w, 8);
    ctx.fillStyle = '#f2ede2';
    ctx.fillRect(0, SIDEWALK_TOP, w, 4);
    // Снег на асфальте.
    ctx.fillStyle = 'rgba(242,238,230,0.55)';
    for (let x = 30; x < w; x += 260) {
      ctx.beginPath();
      ctx.ellipse(x, ROAD_TOP + 8, 130, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + 120, ROAD_BOTTOM - 8, 110, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Лёд/блики.
    ctx.fillStyle = 'rgba(180,220,235,0.05)';
    for (let x = 80; x < w; x += 340) {
      ctx.beginPath();
      ctx.ellipse(x, 700, 150, 12, 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  renderGame(state: GameState, dt: number): void {
    this.time += dt;
    const { ctx, w, h } = this.view;
    this.view.begin();
    this.snow.update(dt, state.speed);
    this.effects.update(dt);

    const district = districtAt(state.z).id;
    const pal = PALETTES[district];
    const bridgeMix = this.bridgeMix(state.z);
    const scroll = state.z;
    const playerX = this.playerX(state);

    ctx.save();
    if (!this.calm && state.shake > 0.001) {
      const s = state.shake * 7;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    drawSky(ctx, w, h, district, bridgeMix, this.time);
    drawFarCity(ctx, w, scroll, district, bridgeMix, this.time);
    if (bridgeMix < 0.55) {
      drawMidCity(ctx, w, scroll, district, bridgeMix, this.time);
    }
    // Река и мост.
    if (bridgeMix > 0.01) {
      // Река видна в разрыве между городом и дорогой.
      drawRiverBand(ctx, w, scroll, pal, bridgeMix, this.time);
    }
    drawTrolleyWires(ctx, w, scroll, pal, bridgeMix);
    drawNearCity(ctx, w, scroll, district, bridgeMix, this.time);
    if (bridgeMix > 0.01) drawBridge(ctx, w, scroll, pal, bridgeMix, this.time);
    this.drawLandmarks(ctx, state, playerX);

    drawRoad({
      ctx,
      w,
      scroll,
      playerX,
      bridgeMix,
      district,
      pal,
      time: this.time,
      state,
    });

    // Фары маршрутки — на дорогу.
    this.drawHeadlight(state, playerX);
    this.drawKioskBay(state, playerX);

    // Машины и маршрутка, по полосам.
    const renderables: { lane: number; draw: () => void }[] = [];
    for (const car of state.traffic) {
      const x = playerX + (car.z - state.z);
      if (x < -500 || x > w + 500) continue;
      const lane = car.laneT < 1 ? car.laneFrom + (car.laneTo - car.laneFrom) * car.laneT : car.lane;
      renderables.push({
        lane,
        draw: () =>
          drawTrafficCar({
            ctx,
            car,
            x,
            y: laneCenter(lane),
            time: this.time,
            pal,
          }),
      });
    }
    renderables.push({
      lane: state.laneFloat + 0.01,
      draw: () =>
        drawVan({
          ctx,
          x: playerX,
          y: laneCenter(state.laneFloat),
          time: this.time,
          speed: state.speed,
          braking: Boolean(state.boarding) || state.speed < 8,
          boarding: Boolean(state.boarding),
          slip: state.slip,
          pal,
        }),
    });
    renderables.sort((a, b) => a.lane - b.lane);
    for (const r of renderables) r.draw();

    // Ближний тротуар: ларьки, деревья, урны.
    drawSidewalkProps(ctx, w, scroll, playerX, state, pal, this.time);

    // Остановки поверх машин: навес и табличка стоят на ближнем тротуаре.
    for (let i = 0; i < ROUTE.stops.length; i += 1) {
      const stop = ROUTE.stops[i];
      const x = playerX + (stop.at - state.z);
      if (x < -500 || x > w + 500) continue;
      drawStopBack({
        ctx,
        w,
        playerX,
        stop,
        index: i,
        x,
        state,
        pal,
        time: this.time,
      });
    }

    // Пассажиры поверх машин.
    for (let i = 0; i < ROUTE.stops.length; i += 1) {
      const stop = ROUTE.stops[i];
      const x = playerX + (stop.at - state.z);
      if (x < -500 || x > w + 500) continue;
      drawStopPeople({
        ctx,
        w,
        playerX,
        stop,
        index: i,
        x,
        state,
        pal,
        time: this.time,
      });
    }

    this.drawKiosk(state, playerX, pal);
    this.drawSalonMirror(state, pal);

    // Фонари на переднем плане.
    const lampOff = (scroll * 0.98) % 560;
    for (let x = -lampOff; x < w + 200; x += 560) {
      drawLamp(ctx, x + 160, 914, 1.02, pal, this.time, true);
    }
    drawSnowBank(ctx, w, scroll, SIDEWALK_TOP + 14, pal);
    drawSnowBank(ctx, w, scroll * 1.2, ROAD_BOTTOM + 2, pal);

    this.effects.draw(ctx);
    drawSpeedLines(ctx, w, state.speed, this.time, pal);
    this.snow.draw(ctx, w, h, pal);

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

  /**
   * Зеркало салона: маленький кадр «изнутри», где видно людей, которых везёшь.
   * Это не HUD, а часть кадра — тёплое стекло, отражение и лица пассажиров.
   */
  /** Карман на дороге у ларька. Рисуется до машин, чтобы не перекрывать маршрутку. */
  private drawKioskBay(state: GameState, playerX: number): void {
    const request = state.sideRequest;
    if (!request || request.status !== 'announced') return;
    const { ctx, w } = this.view;
    const x = playerX + (request.z - state.z);
    if (x < -800 || x > w + 800) return;
    const bayY = laneCenter(2);
    ctx.save();
    ctx.setLineDash([12, 9]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(245,196,81,0.95)';
    ctx.strokeRect(x - 700, bayY - 27, 1400, 54);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(245,196,81,0.09)';
    ctx.fillRect(x - 698, bayY - 25, 1396, 50);
    ctx.fillStyle = '#f5c451';
    ctx.font = '900 12px Onest, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ОСТАНОВКА ПО ПРОСЬБЕ', x, bayY);
    ctx.restore();
  }

  /** Ларёк по просьбе пассажира: тёплое окно, снег на крыше и карман на дороге. */
  private drawKiosk(state: GameState, playerX: number, pal: (typeof PALETTES)['center']): void {
    const request = state.sideRequest;
    if (!request) return;
    const { ctx, w } = this.view;
    // Ларёк стоит чуть впереди кармана, чтобы не закрывать маршрутку в момент остановки.
    const x = playerX + (request.z - state.z) + 520;
    if (x < -700 || x > w + 700) return;
    const base = 892;
    const kx = x - 85;
    const ky = base - 128;

    ctx.save();
    // Тень.
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.beginPath();
    ctx.ellipse(x, base + 4, 120, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Тёплый ореол.
    const glow = ctx.createRadialGradient(x, ky + 78, 10, x, ky + 78, 190);
    glow.addColorStop(0, rgba(pal.lamp, 0.3));
    glow.addColorStop(1, rgba(pal.lamp, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - 210, ky - 40, 420, 220);

    // Корпус.
    ctx.fillStyle = '#4a3a2e';
    roundRect(ctx, kx, ky, 170, 128, 5);
    ctx.fill();
    ctx.fillStyle = '#382b23';
    ctx.fillRect(kx + 8, ky + 8, 154, 112);
    // Окно.
    const win = ctx.createLinearGradient(0, ky + 26, 0, ky + 92);
    win.addColorStop(0, '#ffd98a');
    win.addColorStop(1, '#e59a4e');
    ctx.fillStyle = win;
    ctx.fillRect(kx + 18, ky + 30, 134, 62);
    ctx.strokeStyle = 'rgba(30,24,20,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(kx + 18, ky + 30, 134, 62);
    // Полка с пирожками.
    ctx.fillStyle = 'rgba(80,48,30,0.55)';
    ctx.fillRect(kx + 24, ky + 68, 122, 4);
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = i % 2 ? '#d9a35f' : '#c98645';
      ctx.beginPath();
      ctx.ellipse(kx + 40 + i * 28, ky + 62, 11, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Прилавок.
    ctx.fillStyle = '#2a211c';
    ctx.fillRect(kx + 18, ky + 96, 134, 20);
    // Навес.
    ctx.fillStyle = '#f5c451';
    ctx.fillRect(kx - 6, ky + 4, 182, 18);
    ctx.fillStyle = '#3f938c';
    for (let i = 0; i < 5; i += 1) ctx.fillRect(kx + 4 + i * 36, ky + 4, 18, 18);
    // Снег на крыше.
    ctx.fillStyle = '#f3ecdf';
    ctx.beginPath();
    ctx.moveTo(kx - 10, ky - 2);
    ctx.quadraticCurveTo(x, ky - 16, kx + 180, ky - 2);
    ctx.lineTo(kx + 180, ky + 4);
    ctx.quadraticCurveTo(x, ky - 8, kx - 10, ky + 4);
    ctx.closePath();
    ctx.fill();
    // Вывеска.
    ctx.fillStyle = '#121820';
    ctx.fillRect(kx + 40, ky + 106, 90, 16);
    ctx.fillStyle = '#f5c451';
    ctx.font = '900 10px Unbounded, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ЛАРЁК', x, ky + 115);

    if (request.status === 'announced') {
      // Стрелка на тротуар.
      ctx.fillStyle = 'rgba(245,196,81,0.85)';
      ctx.beginPath();
      ctx.moveTo(x, ky + 128);
      ctx.lineTo(x - 8, ky + 146);
      ctx.lineTo(x + 8, ky + 146);
      ctx.closePath();
      ctx.fill();
    } else if (request.status === 'done') {
      ctx.fillStyle = '#7fd6a8';
      ctx.font = '900 16px Onest, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('СПАСИБО', x, ky - 24);
    } else {
      ctx.fillStyle = 'rgba(227,84,60,0.85)';
      ctx.font = '900 12px Onest, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ПРОЕХАЛИ', x, ky - 24);
    }
    ctx.restore();
  }

  private drawSalonMirror(state: GameState, pal: (typeof PALETTES)['center']): void {
    const { ctx, w } = this.view;
    if (state.onboardList.length === 0) return;
    const mw = 470;
    const mh = 104;
    const x = w * 0.5 - mw / 2;
    const y = 414;
    const people = state.onboardList.slice(0, 6);

    ctx.save();
    // Крепление к «потолку».
    ctx.strokeStyle = 'rgba(18,24,32,0.62)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y - 3);
    ctx.lineTo(w * 0.5, y - 34);
    ctx.stroke();
    ctx.fillStyle = 'rgba(18,24,32,0.62)';
    ctx.fillRect(w * 0.5 - 52, y - 39, 104, 7);

    // Корпус зеркала.
    roundRect(ctx, x, y, mw, mh, 38);
    const glass = ctx.createLinearGradient(0, y, 0, y + mh);
    glass.addColorStop(0, '#4a3f31');
    glass.addColorStop(0.38, '#2b241c');
    glass.addColorStop(1, '#14100d');
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,196,81,0.72)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Внутренняя рамка.
    roundRect(ctx, x + 5, y + 5, mw - 10, mh - 10, 33);
    ctx.strokeStyle = 'rgba(10,14,18,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Тёплый отсвет салона.
    const glow = ctx.createRadialGradient(w * 0.5, y + mh + 6, 6, w * 0.5, y + mh + 6, 250);
    glow.addColorStop(0, rgba(pal.lamp, 0.34));
    glow.addColorStop(1, rgba(pal.lamp, 0));
    ctx.save();
    roundRect(ctx, x + 2, y + 2, mw - 4, mh - 4, 35);
    ctx.clip();
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, mw, mh);
    // Тёплые полосы — свет из салона.
    ctx.fillStyle = 'rgba(255,196,107,0.07)';
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(x + 40 + i * 92, y + 20, 2, mh);
    }
    // Блики на стекле.
    ctx.fillStyle = 'rgba(200,230,240,0.08)';
    ctx.beginPath();
    ctx.moveTo(x + 34, y + mh);
    ctx.lineTo(x + 168, y);
    ctx.lineTo(x + 232, y);
    ctx.lineTo(x + 98, y + mh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Подпись.
    ctx.fillStyle = 'rgba(246,239,223,0.72)';
    ctx.font = '900 15px Onest, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('САЛОН', x + 30, y + 19);
    ctx.fillStyle = '#f5c451';
    ctx.textAlign = 'right';
    ctx.fillText(`${state.onboard}/${ROUTE.capacity}`, x + mw - 30, y + 19);

    // Ёлочка-ароматизатор внутри зеркала.
    const sway = Math.sin(this.time * 1.3) * 2;
    ctx.strokeStyle = 'rgba(246,239,223,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + mw / 2 + 138, y + 6);
    ctx.lineTo(x + mw / 2 + 138 + sway, y + 26);
    ctx.stroke();
    ctx.fillStyle = '#3f938c';
    ctx.beginPath();
    ctx.moveTo(x + mw / 2 + 138 + sway, y + 26);
    ctx.lineTo(x + mw / 2 + 131 + sway, y + 42);
    ctx.lineTo(x + mw / 2 + 145 + sway, y + 42);
    ctx.closePath();
    ctx.fill();

    const gap = Math.min(68, (mw - 150) / Math.max(1, people.length));
    const start = w * 0.5 - ((people.length - 1) * gap) / 2;
    people.forEach((person, i) => {
      drawMirrorHead(ctx, start + i * gap, y + mh - 12, person, this.time, i);
    });
    ctx.restore();
  }

  private drawHeadlight(state: GameState, playerX: number): void {
    const { ctx } = this.view;
    const y = laneCenter(state.laneFloat);
    const g = ctx.createLinearGradient(playerX + 100, y, playerX + 780, y);
    g.addColorStop(0, 'rgba(255,226,160,0.18)');
    g.addColorStop(0.5, 'rgba(255,226,160,0.07)');
    g.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(playerX + 100, y - 22);
    ctx.lineTo(playerX + 800, y - 100);
    ctx.lineTo(playerX + 800, y + 90);
    ctx.lineTo(playerX + 100, y + 30);
    ctx.closePath();
    ctx.fill();
  }

  private drawLandmarks(ctx: CanvasRenderingContext2D, state: GameState, playerX: number): void {
    // Драмтеатр в начале.
    {
      const x = playerX + (14_000 - state.z) * 0.92 - 380;
      if (x > -800 && x < this.w + 800) {
        ctx.save();
        ctx.globalAlpha = clamp(1 - Math.abs(14_000 - state.z) / 6000, 0, 1);
        drawTheater(ctx, x, ROAD_TOP + 4, 760, 420, PALETTES.center, 7);
        ctx.restore();
      }
    }
    // Завод на Левом берегу.
    {
      const x = playerX + (121_000 - state.z) * 0.9 - 330;
      if (x > -800 && x < this.w + 800) {
        ctx.save();
        ctx.globalAlpha = clamp(1 - Math.abs(121_000 - state.z) / 7000, 0, 1);
        drawFactory(ctx, x, ROAD_TOP + 4, 700, 430, PALETTES.left, 11);
        ctx.restore();
      }
    }
    // Автопарк на конечной.
    {
      const x = playerX + (146_000 - state.z) - 350;
      if (x > -800 && x < this.w + 800) {
        drawDepot(ctx, x, ROAD_TOP + 4, this.time);
      }
    }
    // Плакат «ОМСК» на въезде.
    {
      const x = playerX + (7_000 - state.z) * 0.9 - 180;
      if (x > -400 && x < this.w + 400) {
        ctx.save();
        ctx.translate(x, 430);
        ctx.rotate(-0.02);
        ctx.fillStyle = '#f5c451';
        ctx.fillRect(0, 0, 240, 92);
        ctx.fillStyle = '#0d131a';
        ctx.font = '900 26px Unbounded, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ОМСК', 120, 38);
        ctx.font = '700 10px Onest, sans-serif';
        ctx.fillText('ГОРОД ТРУДОВОЙ ДОБЛЕСТИ', 120, 58);
        ctx.font = '900 15px Unbounded, sans-serif';
        ctx.fillText('347', 120, 78);
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 2;
        ctx.strokeRect(8, 8, 224, 76);
        ctx.restore();
      }
    }
  }
}

function drawRiverBand(
  ctx: CanvasRenderingContext2D,
  w: number,
  scroll: number,
  pal: (typeof PALETTES)['center'],
  mix: number,
  time: number,
): void {
  ctx.save();
  ctx.globalAlpha = mix;
  const top = 452;
  const bottom = ROAD_TOP + 2;
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, '#122536');
  g.addColorStop(0.6, '#1d4054');
  g.addColorStop(1, '#0b1823');
  ctx.fillStyle = g;
  ctx.fillRect(0, top, w, bottom - top);
  // Дорожка от солнца — мерцающие полосы, а не прямоугольник.
  const sunX = w * 0.72;
  for (let i = 0; i < 16; i += 1) {
    const y = top + 10 + i * 6;
    const half = 22 + Math.sin(i * 1.7 + time * 0.8) * 12 + i * 2;
    ctx.fillStyle = rgba(pal.sun, 0.16 * (1 - i / 20));
    ctx.fillRect(sunX - half, y, half * 2, 1.6);
  }
  ctx.strokeStyle = 'rgba(190,225,240,0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i += 1) {
    const y = top + 10 + i * 9;
    const off = (scroll * 0.03 + i * 41) % 280;
    ctx.beginPath();
    for (let x = -280; x < w + 280; x += 32) {
      const yy = y + Math.sin((x + off) * 0.02 + time * 0.8 + i) * 1.5;
      if (x === -280) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Льдины.
  for (let i = 0; i < 12; i += 1) {
    const x = ((i * 173 + scroll * 0.02) % (w + 200)) - 100;
    const y = top + 18 + ((i * 53) % 70);
    ctx.fillStyle = rgba(pal.ice, 0.13);
    ctx.beginPath();
    ctx.ellipse(x, y, 26 + (i % 4) * 12, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Отражения городских огней.
  const rng = makeRng(551);
  for (let i = 0; i < 34; i += 1) {
    const x = rng() * w;
    const y = top + 12 + rng() * 42;
    const h = 8 + rng() * 54;
    const warm = rng() > 0.35;
    ctx.fillStyle = warm ? 'rgba(255,196,107,0.12)' : 'rgba(180,225,240,0.08)';
    ctx.fillRect(x, y, 1.4, h);
  }
  // Дальний берег.
  ctx.fillStyle = 'rgba(8,14,20,0.6)';
  ctx.fillRect(0, top, w, 2);
  // Берег.
  ctx.fillStyle = 'rgba(10,18,25,0.55)';
  ctx.fillRect(0, bottom - 4, w, 4);
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function nameSeed(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Голова пассажира в зеркале салона: плечи, шапка/шарф, характер. */
function drawMirrorHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottom: number,
  passenger: Passenger,
  time: number,
  index: number,
): void {
  const rng = makeRng(nameSeed(passenger.name));
  const skin = SKIN[Math.floor(rng() * SKIN.length)];
  const coat = COAT[Math.floor(rng() * COAT.length)];
  const bob = Math.sin(time * 1.9 + index * 1.3) * 1.4;
  const kind: PassengerKind = passenger.kind;

  ctx.save();
  ctx.translate(x, bottom + bob);

  if (kind === 'cat') {
    // Переноска с котом.
    ctx.fillStyle = '#414c53';
    roundRect(ctx, -18, -25, 36, 24, 3);
    ctx.fill();
    ctx.strokeStyle = '#2b3338';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = '#414c53';
    ctx.beginPath();
    ctx.arc(0, -25, 10, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#d9b56b';
    ctx.beginPath();
    ctx.arc(0, -13, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-7, -18);
    ctx.lineTo(-5, -25);
    ctx.lineTo(-1, -19);
    ctx.moveTo(7, -18);
    ctx.lineTo(5, -25);
    ctx.lineTo(1, -19);
    ctx.fill();
    ctx.fillStyle = 'rgba(30,25,22,0.75)';
    ctx.beginPath();
    ctx.arc(-2.6, -13, 1, 0, Math.PI * 2);
    ctx.arc(2.6, -13, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Плечи.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-17, 0);
  ctx.quadraticCurveTo(-17, -15, -8, -18);
  ctx.lineTo(8, -18);
  ctx.quadraticCurveTo(17, -15, 17, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.beginPath();
  ctx.moveTo(3, -18);
  ctx.lineTo(8, -18);
  ctx.quadraticCurveTo(17, -15, 17, 0);
  ctx.lineTo(4, 0);
  ctx.closePath();
  ctx.fill();

  // Шарф.
  ctx.fillStyle = kind === 'babushka' ? '#b8493a' : 'rgba(246,239,223,0.75)';
  ctx.fillRect(-8, -19, 16, 4);

  // Голова.
  const headY = -27;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, headY, 9.5, 0, Math.PI * 2);
  ctx.fill();
  // Глаза.
  ctx.fillStyle = 'rgba(30,25,22,0.7)';
  ctx.beginPath();
  ctx.arc(-3.2, headY - 0.5, 0.9, 0, Math.PI * 2);
  ctx.arc(3.2, headY - 0.5, 0.9, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'worker') {
    ctx.fillStyle = '#5a4634';
    ctx.beginPath();
    ctx.arc(0, headY - 2, 10.5, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-12, headY - 2, 24, 3);
  } else if (kind === 'babushka') {
    ctx.fillStyle = '#b8493a';
    ctx.beginPath();
    ctx.arc(0, headY - 2, 11, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-10, headY - 1);
    ctx.lineTo(-15, headY + 9);
    ctx.lineTo(-8, headY + 5);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, headY - 1);
    ctx.lineTo(15, headY + 9);
    ctx.lineTo(8, headY + 5);
    ctx.fill();
  } else if (kind === 'student') {
    ctx.fillStyle = '#2c3942';
    ctx.beginPath();
    ctx.arc(0, headY - 2, 10, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#7f8b91';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, headY - 1, 11, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#2c3038';
    ctx.beginPath();
    ctx.arc(0, headY - 4, 9.5, Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();
}

function drawDepot(ctx: CanvasRenderingContext2D, x: number, base: number, time: number): void {
  const w = 700;
  const h = 290;
  const top = base - h;
  ctx.save();
  // Тёплый ореол.
  const glow = ctx.createRadialGradient(x + w / 2, top + 120, 20, x + w / 2, top + 120, 380);
  glow.addColorStop(0, 'rgba(255,196,107,0.18)');
  glow.addColorStop(1, 'rgba(255,196,107,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 100, top - 120, w + 200, h + 200);
  // Здание.
  ctx.fillStyle = '#4b3a32';
  ctx.fillRect(x, top, w, h);
  ctx.fillStyle = '#352a25';
  ctx.fillRect(x, top, w, 22);
  ctx.fillStyle = '#f3ded0';
  ctx.beginPath();
  ctx.moveTo(x - 8, top);
  ctx.lineTo(x + w / 2, top - 34);
  ctx.lineTo(x + w + 8, top);
  ctx.closePath();
  ctx.fill();
  // Ворота.
  for (let i = 0; i < 4; i += 1) {
    const gx = x + 52 + i * 158;
    ctx.fillStyle = '#201b19';
    ctx.fillRect(gx, top + 90, 118, 170);
    const g = ctx.createLinearGradient(0, top + 90, 0, top + 260);
    g.addColorStop(0, 'rgba(255,196,107,0.45)');
    g.addColorStop(1, 'rgba(255,150,70,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(gx + 8, top + 98, 102, 162);
    ctx.fillStyle = 'rgba(30,26,24,0.5)';
    for (let s = 0; s < 4; s += 1) ctx.fillRect(gx + 8, top + 108 + s * 40, 102, 3);
  }
  // Вывеска.
  drawSign(ctx, 'АВТОПАРК №7', x + w / 2, top + 48, 330, 40, '#101820', '#f5c451');
  // Флаги/лампы.
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = '#f5c451';
    ctx.beginPath();
    ctx.arc(x + 80 + i * 270, top + 66, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Снег.
  ctx.fillStyle = 'rgba(246,241,232,0.9)';
  ctx.beginPath();
  ctx.moveTo(x - 8, top);
  ctx.lineTo(x + w / 2, top - 34);
  ctx.lineTo(x + w + 8, top);
  ctx.lineTo(x + w, top + 4);
  ctx.lineTo(x, top + 4);
  ctx.closePath();
  ctx.fill();
  // Дымок.
  for (let i = 0; i < 3; i += 1) {
    const t = (time * 0.25 + i * 0.3) % 1;
    ctx.fillStyle = `rgba(220,220,215,${0.08 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(x + w * 0.8 + Math.sin(time + i) * 20, top - 30 - t * 90, 16 + t * 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

