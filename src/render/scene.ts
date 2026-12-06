import type { GameState, LandmarkDef, RouteDef } from '../game/types';
import { districtAt, ROUTE } from '../game/route';
import { clamp } from '../utils/math';
import { CanvasView } from './view';
import { Effects, drawSpeedLines } from './effects';
import { PALETTES, rgba, type Palette } from './theme';
import {
  drawBridge,
  drawFactory,
  drawFarCity,
  drawLamp,
  drawMenuCity,
  drawMidCity,
  drawNearCity,
  drawSky,
  drawTheater,
  drawTrolleyWires,
} from './background';
import {
  drawRoad,
  drawSnowBank,
  drawStopApproach,
  laneCenter,
  setRoadLayout,
  LANE_H,
  ROAD_TOP,
  ROAD_BOTTOM,
  SIDEWALK_TOP,
  WORLD_SCALE,
} from './road';
import { drawTrafficCar, drawVan } from './vehicles';
import { drawSidewalkWalkers, drawStopBack, drawStopBay, drawStopPeople } from './people';
import { drawSidewalkProps } from './props';
import { drawEventProp } from './events';
import { drawTrafficCrossings, drawTrafficSignals } from './lights';
import { eventById } from '../game/events';
import {
  drawBarge,
  drawChurch,
  drawCircus,
  drawFireTower,
  drawLyuba,
  drawMuseum,
  drawStation,
  drawTarskieGates,
} from './landmarks';
import { WEATHER } from '../game/weather';

/**
 * Боковая сцена первого релиза: маршрутка слева, три полосы уходят
 * вправо, город живёт над дорогой, тротуар — на переднем плане.
 */
export class Scene {
  readonly view: CanvasView;
  readonly effects = new Effects();
  time = 0;
  calm = false;
  private prevLaneFloat = 1;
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

  /** Маршрутка стоит на фиксированной точке слева — как в первом релизе. */
  playerX(): number {
    const v = this.view;
    return v.w * (v.w < v.h * 0.9 ? 0.2 : 0.255);
  }

  playerPoint(state?: GameState): { x: number; y: number } {
    const lane = state?.laneFloat ?? 1;
    return {
      x: this.playerX(),
      y: laneCenter(lane) - 68 * WORLD_SCALE,
    };
  }

  bridgeMix(z: number, route: RouteDef = ROUTE): number {
    const bridge = route.districts.find((district) => district.id === 'bridge');
    if (!bridge) return 0;
    const fade = Math.max(4000, Math.min(10_000, (bridge.to - bridge.from) * 0.42));
    const a = clamp((z - (bridge.from - fade * 0.66)) / fade, 0, 1);
    const b = clamp((z - (bridge.to - fade * 0.55)) / fade, 0, 1);
    return a * (1 - b);
  }

  renderMenu(dt: number, state: GameState, route: RouteDef = ROUTE): void {
    this.menuTick += dt;
    this.time += dt;
    const { ctx, w, h } = this.view;
    setRoadLayout(w, h);
    const S = WORLD_SCALE;
    this.view.begin();

    this.drawBackdrop(ctx, w, state, 'center', 0, 12_000, true, route);

    const playerX = this.playerX();
    const menuState = {
      ...state,
      z: 12_000,
      hazards: [],
      traffic: [],
      phase: 'countdown',
    } as GameState;
    drawRoad({
      ctx,
      w,
      scroll: 12_000,
      playerX,
      bridgeMix: 0,
      district: 'center',
      pal: PALETTES.center,
      time: this.time,
      state: menuState,
    });

    // Остановка справа от маршрутки.
    const stopX = w * 0.4;
    const fake = state as GameState;
    drawStopBack({
      ctx,
      w,
      playerX,
      stop: route.stops[0],
      index: 0,
      x: stopX,
      state: fake,
      pal: PALETTES.center,
      time: this.time,
      groundY: h - 2 * S,
      scale: S,
    });
    drawStopPeople({
      ctx,
      w,
      playerX,
      stop: route.stops[0],
      index: 0,
      x: stopX,
      state: fake,
      pal: PALETTES.center,
      time: this.time,
      groundY: h - 2 * S,
      scale: S,
    });

    drawSidewalkProps(ctx, w, 12_000, playerX, menuState, PALETTES.center, this.time, h - 2 * S, S, route);
    drawSidewalkWalkers(ctx, w, 12_000, this.time, h - 2 * S + 1 * S, S, PALETTES.center);

    const vx = w * 0.6;
    drawVan({
      ctx,
      x: vx,
      y: laneCenter(2) + 4 * S,
      time: this.menuTick,
      speed: 0,
      braking: false,
      boarding: false,
      slip: 0,
      pal: PALETTES.center,
      scale: S * 1.45,
    });

    // Передний план: фонари и снег.
    const lampOff = (12_000 * S) % (560 * S);
    for (let x = -lampOff; x < w + 200 * S; x += 560 * S) {
      drawLamp(ctx, x + 160 * S, h + 14 * S, 1.02 * S, PALETTES.center, this.time, true);
    }
    drawSnowBank(ctx, w, 12_000, SIDEWALK_TOP + 14 * S, PALETTES.center);
    drawSnowBank(ctx, w, 14_400, ROAD_BOTTOM + 2 * S, PALETTES.center);
  }

  renderGame(state: GameState, dt: number, route: RouteDef = ROUTE): void {
    this.time += dt;
    const { ctx, w, h } = this.view;
    setRoadLayout(w, h);
    const S = WORLD_SCALE;
    this.view.begin();
    const weather = WEATHER[state.weather];
    this.effects.update(dt);

    const district = districtAt(state.z).id;
    const pal = PALETTES[district];
    const bridge = this.bridgeMix(state.z, route);
    const playerX = this.playerX();

    ctx.save();
    if (!this.calm && state.shake > 0.001) {
      const s = state.shake * 7 * S;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    this.drawBackdrop(ctx, w, state, district, bridge, state.z, false, route);
    this.drawLandmarks(ctx, state, playerX, route);
    if (bridge > 0.01) this.drawRiverBand(ctx, w, state.z, pal, bridge);
    drawRoad({
      ctx,
      w,
      scroll: state.z,
      playerX,
      bridgeMix: bridge,
      district,
      pal,
      time: this.time,
      state,
    });
    this.drawHeadlight(state, playerX);
    if (state.sideRequest) this.drawSidePocket(ctx, state.sideRequest.z, state.z, playerX);

    // Подсказка торможения у следующей остановки.
    const targetStop = route.stops[state.nextStop];
    if (targetStop && !state.served[state.nextStop] && !state.missed[state.nextStop]) {
      const dist = targetStop.at - state.z;
      drawStopApproach(
        ctx,
        playerX + dist * S,
        dist,
        state.speed,
        state.laneFloat,
        w,
        S,
      );
    }

    // Дорожные события рейса: только те, что попали в план, и ещё не пройдены.
    for (const id of state.eventPlan) {
      const def = eventById(id);
      if (!def || state.doneEvents.includes(def.id)) continue;
      const x = playerX + (def.at - state.z) * S;
      if (x < -900 * S || x > w + 900 * S) continue;
      drawEventProp(ctx, def, x, state, pal, this.time, S);
    }

    // Жёлтые карманы остановок — под машинами.
    for (let i = 0; i < route.stops.length; i += 1) {
      const stop = route.stops[i];
      const x = playerX + (stop.at - state.z) * S;
      // Карман и его табличка начинаются на 700 px левее центра остановки:
      // отсекаем по краю кармана, чтобы табличка не появлялась уже в кадре.
      if (x < -700 * S || x > w + 700 * S) continue;
      drawStopBay(ctx, x, state, i, pal, this.time, S);
    }

    drawTrafficCrossings(ctx, state.trafficLights, state.z, playerX, w, S);

    // Машины и маршрутка — по полосам, снизу вверх.
    const renderables: { lane: number; draw: () => void }[] = [];
    for (const car of state.traffic) {
      const x = playerX + (car.z - state.z) * S;
      if (x < -600 * S || x > w + 600 * S) continue;
      // Машина должна целиком помещаться в свою полосу: колёса — не ниже её края.
      const carScale = Math.min(S, (LANE_H * 0.96) / (car.height * 1.15));
      renderables.push({
        lane: car.laneT < 1 ? car.laneFrom + (car.laneTo - car.laneFrom) * car.laneT : car.lane,
        draw: () =>
          drawTrafficCar({
            ctx,
            car,
            x,
            y: laneCenter(
              car.laneT < 1 ? car.laneFrom + (car.laneTo - car.laneFrom) * car.laneT : car.lane,
            ),
            time: this.time,
            pal,
            scale: carScale,
          }),
      });
    }
    const laneVel = dt > 0 ? (state.laneFloat - this.prevLaneFloat) / dt : 0;
    this.prevLaneFloat = state.laneFloat;
    const lean = clamp(laneVel * 0.09, -1, 1);
    const vanScale = Math.min(S, (LANE_H * 0.98) / 112);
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
          lean,
          pal,
          scale: vanScale,
        }),
    });
    renderables.sort((a, b) => a.lane - b.lane);
    for (const r of renderables) r.draw();

    // Корпуса светофоров — поверх потока, чтобы огонь был виден.
    drawTrafficSignals(ctx, state.trafficLights, state.z, playerX, w, this.time, S);

    // Тротуар: ларьки, деревья, урны и прохожие.
    drawSidewalkProps(ctx, w, state.z, playerX, state, pal, this.time, h - 2 * S, S, route);
    drawSidewalkWalkers(ctx, w, state.z, this.time, h - 2 * S + 1 * S, S, pal);

    // Ларёк по просьбе пассажира — поверх тротуара.
    if (state.sideRequest) {
      this.drawSideKiosk(ctx, state, playerX, pal, h - 2 * S, S);
    }

    // Остановки: навес и табличка на ближнем тротуаре.
    for (let i = 0; i < route.stops.length; i += 1) {
      const stop = route.stops[i];
      const x = playerX + (stop.at - state.z) * S;
      if (x < -500 * S || x > w + 500 * S) continue;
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
        groundY: h - 2 * S,
        scale: S,
      });
    }
    // Пассажиры поверх машин.
    for (let i = 0; i < route.stops.length; i += 1) {
      const stop = route.stops[i];
      const x = playerX + (stop.at - state.z) * S;
      if (x < -500 * S || x > w + 500 * S) continue;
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
        groundY: h - 2 * S,
        scale: S,
      });
    }

    // Фонари на переднем плане.
    const lampOff = (state.z * 0.98 * S) % (560 * S);
    for (let x = -lampOff; x < w + 200 * S; x += 560 * S) {
      drawLamp(ctx, x + 160 * S, h + 14 * S, 1.02 * S, pal, this.time, true);
    }
    drawSnowBank(ctx, w, state.z, SIDEWALK_TOP + 14 * S, pal);
    drawSnowBank(ctx, w, state.z * 1.2, ROAD_BOTTOM + 2 * S, pal);

    if (weather.fog > 0) {
      const fog = ctx.createLinearGradient(0, ROAD_TOP - 90 * S, 0, h);
      fog.addColorStop(0, 'rgba(215,228,235,0)');
      fog.addColorStop(0.55, `rgba(215,228,235,${weather.fog * 0.5})`);
      fog.addColorStop(1, `rgba(215,228,235,${weather.fog * 0.18})`);
      ctx.fillStyle = fog;
      ctx.fillRect(0, ROAD_TOP - 90 * S, w, h - ROAD_TOP + 90 * S);
    }
    this.effects.draw(ctx);
    drawSpeedLines(ctx, w, state.speed, this.time, pal);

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

  /** Город и небо в виртуальной высоте 900, прижатые к верхней кромке дороги. */
  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    state: GameState,
    district: 'center' | 'bridge' | 'left',
    bridge: number,
    scroll: number,
    menu: boolean,
    route: RouteDef,
  ): void {
    const S = WORLD_SCALE;
    const virtualW = w / S;
    const offsetY = ROAD_TOP - 548 * S;
    ctx.save();
    ctx.translate(0, offsetY);
    ctx.scale(S, S);
    if (menu) {
      drawMenuCity(ctx, virtualW, this.menuTick, route.id);
    } else {
      drawSky(ctx, virtualW, 900, district, bridge, this.time);
      drawFarCity(ctx, virtualW, scroll, district, bridge, this.time);
      if (bridge < 0.55) drawMidCity(ctx, virtualW, scroll, district, bridge, this.time);
      drawTrolleyWires(ctx, virtualW, scroll, PALETTES[district], bridge);
      drawNearCity(ctx, virtualW, scroll, district, bridge, this.time);
      if (bridge > 0.01) drawBridge(ctx, virtualW, scroll, PALETTES[district], bridge, this.time);
    }
    ctx.restore();
    void state;
  }

  private drawHeadlight(state: GameState, playerX: number): void {
    const { ctx } = this.view;
    const S = WORLD_SCALE;
    const y = laneCenter(state.laneFloat);
    const g = ctx.createLinearGradient(playerX + 100 * S, y, playerX + 780 * S, y);
    g.addColorStop(0, 'rgba(255,226,160,0.18)');
    g.addColorStop(0.5, 'rgba(255,226,160,0.07)');
    g.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(playerX + 100 * S, y - 22 * S);
    ctx.lineTo(playerX + 800 * S, y - 100 * S);
    ctx.lineTo(playerX + 800 * S, y + 90 * S);
    ctx.lineTo(playerX + 100 * S, y + 30 * S);
    ctx.closePath();
    ctx.fill();
  }

  private drawLandmarks(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    playerX: number,
    route: RouteDef,
  ): void {
    const S = WORLD_SCALE;
    for (const def of route.landmarks) {
      const dz = def.at - state.z;
      const range =
        def.kind === 'sign'
          ? 3200
          : def.kind === 'lyuba'
            ? 4200
            : def.kind === 'gates'
              ? 5400
              : def.kind === 'fire-tower'
                ? 5600
                : def.kind === 'circus'
                  ? 6200
                  : def.kind === 'museum' || def.kind === 'church'
                    ? 6600
                    : def.kind === 'station'
                      ? 7400
                      : def.kind === 'depot'
                        ? 5200
                        : 6800;
      if (Math.abs(dz) >= range) continue;
      const factor = def.kind === 'theater' || def.kind === 'depot' ? 1 : 0.9;
      const x = playerX + dz * factor * S + (def.offset ?? 0) * S;
      const pal = PALETTES[districtAt(def.at, route).id];
      const scale = def.scale ?? 1;
      ctx.save();
      ctx.globalAlpha = clamp(1 - Math.abs(dz) / range, 0, 1);
      const landmarkS = S * scale;
      const base = ROAD_TOP + 4 * S;
      if (def.kind === 'theater') {
        drawTheater(ctx, x, base, 760 * S * scale, 420 * S * scale, pal, 7);
      } else if (def.kind === 'factory') {
        drawFactory(ctx, x, base, 700 * S * scale, 430 * S * scale, pal, 11);
      } else if (def.kind === 'depot') {
        drawDepot(ctx, x, base, this.time, S * scale);
      } else if (def.kind === 'gates') {
        drawTarskieGates({ ctx, x, base, s: landmarkS, pal });
      } else if (def.kind === 'fire-tower') {
        drawFireTower({ ctx, x, base, s: landmarkS, pal });
      } else if (def.kind === 'museum') {
        drawMuseum({ ctx, x, base, s: landmarkS, pal });
      } else if (def.kind === 'circus') {
        drawCircus({ ctx, x, base, s: landmarkS, pal });
      } else if (def.kind === 'station') {
        drawStation({ ctx, x, base, s: landmarkS, pal });
      } else if (def.kind === 'church') {
        drawChurch({ ctx, x, base, s: landmarkS, pal });
      } else if (def.kind === 'lyuba') {
        drawLyuba({ ctx, x, base, s: landmarkS, pal });
      } else {
        this.drawBillboard(ctx, def, x, pal, S, route);
      }
      ctx.restore();
    }
  }

  private drawBillboard(
    ctx: CanvasRenderingContext2D,
    def: LandmarkDef,
    x: number,
    pal: Palette,
    S: number,
    route: RouteDef,
  ): void {
    const title = def.title ?? 'ОМСК';
    const subtitle = def.subtitle ?? 'ГОРОД ТРУДОВОЙ ДОБЛЕСТИ';
    const scale = def.scale ?? 1;
    ctx.save();
    ctx.translate(x, ROAD_TOP - 118 * S);
    ctx.rotate(-0.02);
    ctx.scale(scale, scale);
    ctx.fillStyle = pal.lamp;
    ctx.fillRect(0, 0, 240 * S, 92 * S);
    ctx.fillStyle = '#0d131a';
    ctx.font = `900 ${Math.max(8, 26 * S)}px Unbounded, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(title, 120 * S, 38 * S);
    ctx.font = `700 ${Math.max(5, 10 * S)}px Onest, sans-serif`;
    ctx.fillText(subtitle, 120 * S, 58 * S);
    ctx.font = `900 ${Math.max(6, 15 * S)}px Unbounded, sans-serif`;
    ctx.fillText(route.id === 'night-amur' ? 'НОЧНОЙ' : '347', 120 * S, 78 * S);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = Math.max(1, 2 * S);
    ctx.strokeRect(8 * S, 8 * S, 224 * S, 76 * S);
    ctx.restore();
  }

  private drawRiverBand(
    ctx: CanvasRenderingContext2D,
    w: number,
    scroll: number,
    pal: Palette,
    mix: number,
  ): void {
    const S = WORLD_SCALE;
    ctx.save();
    ctx.globalAlpha = mix;
    const top = ROAD_TOP - 96 * S;
    const bottom = ROAD_TOP + 2 * S;
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, '#122536');
    g.addColorStop(0.6, '#1d4054');
    g.addColorStop(1, '#0b1823');
    ctx.fillStyle = g;
    ctx.fillRect(0, top, w, bottom - top);
    // Дорожка от солнца — мерцающие полосы.
    const sunX = w * 0.72;
    for (let i = 0; i < 12; i += 1) {
      const y = top + 8 * S + i * 6 * S;
      const half = (22 + Math.sin(i * 1.7 + this.time * 0.8) * 12 + i * 2) * S;
      ctx.fillStyle = rgba(pal.sun, 0.16 * (1 - i / 16));
      ctx.fillRect(sunX - half, y, half * 2, Math.max(1, 1.6 * S));
    }
    ctx.strokeStyle = 'rgba(190,225,240,0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i += 1) {
      const y = top + 8 * S + i * 9 * S;
      const off = (scroll * 0.03 * S + i * 41 * S) % (280 * S);
      ctx.beginPath();
      for (let x = -280 * S; x < w + 280 * S; x += 32 * S) {
        const yy = y + Math.sin((x + off) * 0.02 + this.time * 0.8 + i) * 1.5 * S;
        if (x === -280 * S) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(8,14,20,0.6)';
    ctx.fillRect(0, top, w, Math.max(1, 2 * S));
    ctx.fillStyle = 'rgba(10,18,25,0.55)';
    ctx.fillRect(0, bottom - 4 * S, w, 4 * S);
    const bargeX = ((scroll * 0.06 + 1400 * S) % (w + 700 * S)) - 350 * S;
    drawBarge(ctx, bargeX, top + 34 * S, S * 1.1);
    ctx.restore();
  }

  /** Жёлтый карман для просьбы «останови у ларька». */
  private drawSidePocket(
    ctx: CanvasRenderingContext2D,
    kioskZ: number,
    z: number,
    playerX: number,
  ): void {
    const S = WORLD_SCALE;
    const x = playerX + (kioskZ - z) * S;
    if (x < -400 * S || x > this.w + 400 * S) return;
    const y = laneCenter(2);
    ctx.save();
    ctx.setLineDash([14 * S, 10 * S]);
    ctx.lineWidth = Math.max(1, 2 * S);
    ctx.strokeStyle = 'rgba(245,196,81,0.65)';
    ctx.strokeRect(x - 340 * S, y - 26 * S, 680 * S, 54 * S);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(245,196,81,0.06)';
    ctx.fillRect(x - 338 * S, y - 24 * S, 676 * S, 50 * S);
    ctx.fillStyle = 'rgba(245,196,81,0.7)';
    ctx.font = `900 ${Math.max(6, 10 * S)}px Onest, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ПО ПРОСЬБЕ', x, y + 4 * S);
    ctx.restore();
  }

  private drawSideKiosk(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    playerX: number,
    pal: Palette,
    groundY: number,
    S: number,
  ): void {
    const request = state.sideRequest;
    if (!request) return;
    const x = playerX + (request.z - state.z) * S;
    if (x < -300 * S || x > this.w + 300 * S) return;
    const w = 160 * S;
    const h = 150 * S;
    const top = groundY - h;
    ctx.save();
    // Тёплый ореол.
    const glow = ctx.createRadialGradient(x, top + h * 0.55, 2, x, top + h * 0.55, w * 1.6);
    glow.addColorStop(0, rgba(pal.lamp, 0.34));
    glow.addColorStop(1, rgba(pal.lamp, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - w * 1.8, top - h * 0.5, w * 3.6, h * 2);
    // Корпус.
    ctx.fillStyle = '#4a3a2e';
    ctx.fillRect(x - w / 2, top, w, h);
    ctx.fillStyle = '#382b23';
    ctx.fillRect(x - w * 0.46, top + h * 0.08, w * 0.92, h * 0.84);
    // Витрина.
    const win = ctx.createLinearGradient(0, top + h * 0.18, 0, top + h * 0.62);
    win.addColorStop(0, '#ffd98a');
    win.addColorStop(1, '#e59a4e');
    ctx.fillStyle = win;
    ctx.fillRect(x - w * 0.37, top + h * 0.2, w * 0.74, h * 0.42);
    // Навес.
    ctx.fillStyle = '#f5c451';
    ctx.fillRect(x - w / 2 - w * 0.04, top, w * 1.08, Math.max(2, h * 0.08));
    ctx.fillStyle = '#3f938c';
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(x - w / 2 + i * (w / 4), top, w / 8, Math.max(2, h * 0.08));
    }
    // Снег.
    ctx.fillStyle = rgba(pal.snow, 0.95);
    ctx.fillRect(x - w / 2 - w * 0.06, top - Math.max(1, h * 0.035), w * 1.12, Math.max(2, h * 0.035));
    // Вывеска.
    ctx.fillStyle = '#121820';
    ctx.fillRect(x - w * 0.28, top + h * 0.7, w * 0.56, h * 0.16);
    ctx.fillStyle = '#f5c451';
    ctx.font = `900 ${Math.max(7, h * 0.12)}px Unbounded, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(request.id === 'market' ? 'РЫНОК' : 'ЛАРЁК', x, top + h * 0.78);
    if (request.status === 'announced') {
      ctx.fillStyle = 'rgba(245,196,81,0.92)';
      ctx.font = `800 ${Math.max(7, h * 0.1)}px Onest, sans-serif`;
      ctx.fillText('ОСТАНОВИСЬ', x, top - h * 0.12);
    } else if (request.status === 'done') {
      ctx.fillStyle = '#7fd6a8';
      ctx.font = `900 ${Math.max(7, h * 0.13)}px Onest, sans-serif`;
      ctx.fillText('СПАСИБО', x, top - h * 0.12);
    } else {
      ctx.fillStyle = 'rgba(227,84,60,0.9)';
      ctx.font = `900 ${Math.max(7, h * 0.11)}px Onest, sans-serif`;
      ctx.fillText('ПРОЕХАЛИ', x, top - h * 0.12);
    }
    ctx.restore();
  }
}

function drawDepot(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  time: number,
  S: number,
): void {
  const w = 700 * S;
  const h = 290 * S;
  const top = base - h;
  ctx.save();
  // Тёплый ореол.
  const glow = ctx.createRadialGradient(x + w / 2, top + 120 * S, 20 * S, x + w / 2, top + 120 * S, 380 * S);
  glow.addColorStop(0, 'rgba(255,196,107,0.18)');
  glow.addColorStop(1, 'rgba(255,196,107,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 100 * S, top - 120 * S, w + 200 * S, h + 200 * S);
  // Здание.
  ctx.fillStyle = '#4b3a32';
  ctx.fillRect(x, top, w, h);
  ctx.fillStyle = '#352a25';
  ctx.fillRect(x, top, w, 22 * S);
  ctx.fillStyle = '#f3ded0';
  ctx.beginPath();
  ctx.moveTo(x - 8 * S, top);
  ctx.lineTo(x + w / 2, top - 34 * S);
  ctx.lineTo(x + w + 8 * S, top);
  ctx.closePath();
  ctx.fill();
  // Ворота.
  for (let i = 0; i < 4; i += 1) {
    const gx = x + (52 + i * 158) * S;
    ctx.fillStyle = '#201b19';
    ctx.fillRect(gx, top + 90 * S, 118 * S, 170 * S);
    const g = ctx.createLinearGradient(0, top + 90 * S, 0, top + 260 * S);
    g.addColorStop(0, 'rgba(255,196,107,0.45)');
    g.addColorStop(1, 'rgba(255,150,70,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(gx + 8 * S, top + 98 * S, 102 * S, 162 * S);
    ctx.fillStyle = 'rgba(30,26,24,0.5)';
    for (let s = 0; s < 4; s += 1) ctx.fillRect(gx + 8 * S, top + (108 + s * 40) * S, 102 * S, 3 * S);
  }
  // Вывеска.
  ctx.fillStyle = '#101820';
  ctx.fillRect(x + w / 2 - 165 * S, top + 28 * S, 330 * S, 40 * S);
  ctx.fillStyle = '#f5c451';
  ctx.font = `900 ${Math.max(7, 18 * S)}px Unbounded, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('АВТОПАРК №7', x + w / 2, top + 48 * S);
  // Снег.
  ctx.fillStyle = 'rgba(246,241,232,0.9)';
  ctx.beginPath();
  ctx.moveTo(x - 8 * S, top);
  ctx.lineTo(x + w / 2, top - 34 * S);
  ctx.lineTo(x + w + 8 * S, top);
  ctx.lineTo(x + w, top + 4 * S);
  ctx.lineTo(x, top + 4 * S);
  ctx.closePath();
  ctx.fill();
  // Дымок.
  for (let i = 0; i < 3; i += 1) {
    const t = (time * 0.25 + i * 0.3) % 1;
    ctx.fillStyle = `rgba(220,220,215,${0.08 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(
      x + w * 0.8 + Math.sin(time + i) * 20 * S,
      top - 30 * S - t * 90 * S,
      (16 + t * 26) * S,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}
