import { ROUTE, districtAt } from './route';
import { buildRoster, requestLine, rosterTotal } from './passengers';
import { eventById, planEvents } from './events';
import { STAR_GOALS } from './scoring';
import { WEATHER, weatherForSeed, type WeatherId } from './weather';
import type {
  EventEffect,
  GameEvent,
  GameState,
  PendingEvent,
  RunOptions,
  RunResult,
  SideEventDef,
  TrafficCar,
  TrafficLightDef,
  TrafficLightState,
  RouteDef,
  StopDef,
} from './types';
import { clamp, lerp, makeRng } from '../utils/math';

const PX_PER_KMH = 12;
const CRUISE = 64;
const MAX_SPEED = 86;
const ACCEL = 17;
const BRAKE = 54;
const VAN_LEN = 230;
/** Геометрия зебры: общая для модели и рендера, чтобы штраф совпадал с картинкой. */
export const CROSSWALK_OFFSET = 62;
export const CROSSWALK_WIDTH = 76;
/** Маршрутка полностью прошла зебру: её центр ушёл за дальний край перехода. */
export const RED_LIGHT_CLEARANCE = CROSSWALK_OFFSET + CROSSWALK_WIDTH / 2 + VAN_LEN / 2;
const STOP_ZONE = 1200;
/** Остановка: прижаться к тротуару и сбросить скорость. */
export const STOP_RULES = {
  zone: STOP_ZONE,
  boardSpeed: 30,
  perfectSpeed: 8,
  boardLane: 1.55,
  perfectLane: 1.85,
} as const;
/** Ларёк между «Площадью» и мостом: просьба пассажира и остановка по требованию. */
const KIOSK_Z = 63_000;
const KIOSK_ZONE = 700;
const REQUEST_ANNOUNCE_Z = 59_000;
const REQUEST_SPEED = 24;
const REQUEST_TIP = 60;
/** Сколько секунд висит карточка события, прежде чем диспетчер решит сам. */
const EVENT_DECISION_TIME = 12;
/** Событие срабатывает только рядом с точкой: телепорты в тестах его не будят. */
const EVENT_WINDOW = 2600;

/** Габариты и скорость для каждого типа машины. */
const VEHICLE_PROFILES: Record<TrafficCar['kind'], { len: number; height: number; speed: [number, number] }> = {
  car: { len: 190, height: 82, speed: [40, 55] },
  hatch: { len: 165, height: 76, speed: [44, 56] },
  truck: { len: 310, height: 120, speed: [33, 41] },
  bus: { len: 360, height: 132, speed: [34, 40] },
  snowplow: { len: 370, height: 140, speed: [19, 25] },
  gazelle: { len: 250, height: 100, speed: [42, 50] },
  paz: { len: 300, height: 120, speed: [36, 42] },
  retro: { len: 215, height: 78, speed: [38, 46] },
  uaz: { len: 205, height: 88, speed: [36, 44] },
  pickup: { len: 250, height: 92, speed: [38, 46] },
  taxi: { len: 190, height: 82, speed: [44, 56] },
  ambulance: { len: 310, height: 122, speed: [48, 56] },
  tractor: { len: 210, height: 110, speed: [16, 22] },
  food: { len: 290, height: 112, speed: [32, 38] },
  limo: { len: 430, height: 82, speed: [44, 52] },
  scooter: { len: 120, height: 72, speed: [30, 38] },
  wedding: { len: 235, height: 88, speed: [38, 46] },
};

/** Светофор: зелёный, жёлтый, красный. Красный — короткий, 4 секунды. */
const LIGHT_GREEN = 7;
const LIGHT_YELLOW = 2;
const LIGHT_RED = 4;
const LIGHT_CYCLE = LIGHT_GREEN + LIGHT_YELLOW + LIGHT_RED;
/** Штраф за проезд на красный: четверть выручки, лёгкая встряска кузова. */
const RED_LIGHT_DAMAGE = 2;
const RED_LIGHT_REP = -2;
const RED_LIGHT_FINE = 0.25;
/** Интервал между машинами в очереди и место остановки перед светофором. */
const TRAFFIC_GAP = 30;
const TRAFFIC_STOP_OFFSET = 200;

function initialLight(def: TrafficLightDef): TrafficLightState {
  const t = ((def.offset % LIGHT_CYCLE) + LIGHT_CYCLE) % LIGHT_CYCLE;
  if (t < LIGHT_GREEN) {
    return { id: def.id, at: def.at, phase: 'green', left: LIGHT_GREEN - t, playerPassed: false };
  }
  if (t < LIGHT_GREEN + LIGHT_YELLOW) {
    return {
      id: def.id,
      at: def.at,
      phase: 'yellow',
      left: LIGHT_GREEN + LIGHT_YELLOW - t,
      playerPassed: false,
    };
  }
  return { id: def.id, at: def.at, phase: 'red', left: LIGHT_CYCLE - t, playerPassed: false };
}

const DEFAULT_OPTIONS: Required<RunOptions> = {
  startCondition: 100,
  startMoney: 0,
  startReputation: 54,
  timeBonus: 0,
  fareMul: 1,
  trafficMul: 1,
  damageMul: 1,
  events: true,
  eventDecisionTime: EVENT_DECISION_TIME,
  avoidEvents: [],
  weather: 'snow',
  label: '',
};

interface Control {
  lane: number;
  brake: boolean;
}

/** Чистая модель рейса: без DOM, канваса и звука. */
export class GameModel {
  route: RouteDef;
  state: GameState;
  private opts: Required<RunOptions> = { ...DEFAULT_OPTIONS };
  private rng: () => number;
  private nextCarId = 1;
  private nextHazardId = 1;
  private nextCarAt = 0;
  private nextHazardAt = 0;
  private plowSpawned = false;
  private busSpawned = false;
  private roadworksSpawned = false;

  constructor(route: RouteDef = ROUTE, seed = Date.now() >>> 0, options: RunOptions = {}) {
    this.route = route;
    this.opts = { ...DEFAULT_OPTIONS, ...options };
    this.rng = makeRng(seed);
    this.state = this.createState(seed);
  }

  /** Длительность текущего рейса с учётом бонусов автопарка. */
  get runDuration(): number {
    return Math.max(90, this.route.duration + this.opts.timeBonus);
  }

  get runLabel(): string {
    return this.opts.label;
  }

  /** Сменить вечер без пересоздания модели: следующий reset пойдёт по новому маршруту. */
  setRoute(route: RouteDef): void {
    this.route = route;
  }

  reset(seed = Date.now() >>> 0, options: RunOptions = {}): void {
    this.opts = { ...DEFAULT_OPTIONS, ...options };
    this.rng = makeRng(seed);
    this.nextCarId = 1;
    this.nextHazardId = 1;
    this.nextCarAt = 0;
    this.nextHazardAt = 0;
    this.plowSpawned = false;
    this.busSpawned = false;
    this.roadworksSpawned = false;
    this.state = this.createState(seed);
  }

  private createState(seed: number): GameState {
    const firstStop = 0;
    const queues = buildRoster(this.route, seed);
    const waiting = rosterTotal(queues);
    return {
      phase: 'countdown',
      clock: this.route.startClock,
      timeLeft: this.runDuration,
      z: 0,
      speed: 0,
      lane: 1,
      laneFloat: 1,
      laneTarget: 1,
      condition: clamp(this.opts.startCondition, 1, 100),
      onboard: 0,
      delivered: 0,
      totalWaiting: waiting,
      waitingLeft: waiting,
      money: Math.max(0, Math.round(this.opts.startMoney)),
      tips: 0,
      reputation: clamp(this.opts.startReputation, 0, 100),
      stopsServed: 0,
      stopsMissed: 0,
      perfectStops: 0,
      combo: 1,
      cleanTime: 0,
      shake: 0,
      flash: 0,
      slip: 0,
      boarding: null,
      served: this.route.stops.map(() => false),
      missed: this.route.stops.map(() => false),
      boardedAt: this.route.stops.map(() => 0),
      queues,
      onboardList: [],
      deliveredList: [],
      complaintList: [],
      leftBehind: 0,
      sideRequest: null,
      sideRequestDone: [],
      requestsServed: 0,
      requestsFailed: 0,
      pendingEvent: null,
      eventPlan: planEvents(seed, this.opts.avoidEvents, undefined, this.route.id),
      doneEvents: [],
      eventLog: [],
      flags: [],
      nextStop: firstStop,
      failure: null,
      arrivalT: 0,
      traffic: [],
      hazards: [],
      trafficLights: this.route.lights.map(initialLight),
      radioShown: -1,
      events: [],
      seed,
      runTime: 0,
      weather: this.opts.weather,
    };
  }

  get weather(): WeatherId {
    return this.state.weather;
  }

  /** Подпись погоды для карточки рейса и итогов. */
  weatherLabel(): string {
    return WEATHER[this.state.weather].label;
  }

  get stop(): StopDef {
    return this.route.stops[this.state.nextStop];
  }

  start(): void {
    if (this.state.phase === 'countdown') {
      this.state.phase = 'driving';
      this.state.speed = 18;
    }
  }

  update(dtRaw: number, control: Control): GameEvent[] {
    const dt = clamp(dtRaw, 0, 0.05);
    const s = this.state;
    s.events = [];
    if (s.phase === 'failed' || s.phase === 'arrived') {
      this.updateEffects(dt);
      if (s.phase === 'arrived') s.arrivalT += dt;
      return s.events;
    }
    if (s.phase === 'countdown') {
      this.updateEffects(dt);
      return s.events;
    }
    if (s.phase === 'event') {
      // Рейс и таймер стоят: водитель решает, как быть. Если молчит —
      // диспетчер выбирает спокойный вариант, чтобы игра не зависла.
      this.updateEffects(dt);
      const pending = s.pendingEvent;
      if (pending) {
        pending.t += dt;
        // duration 0 — режим доступности «без таймера»: ждём решения игрока.
        if (pending.duration > 0 && pending.t >= pending.duration) this.resolveEvent(0, true);
      }
      return s.events;
    }

    s.runTime += dt;
    s.clock =
      this.route.startClock +
      Math.min(1, s.z / this.route.finalAt) * (19 * 60 + 48 - this.route.startClock);
    s.timeLeft = Math.max(0, s.timeLeft - dt);

    const prevZ = s.z;
    if (s.phase === 'boarding') {
      this.updateBoarding(dt, control);
    } else {
      this.updateDriving(dt, control);
    }

    this.checkTrafficLights(prevZ);
    this.updateTrafficLights(dt);
    this.updateEffects(dt);
    this.checkRadio();

    if (s.timeLeft <= 0 && (s.phase as string) !== 'arrived') {
      this.fail('Смена закончилась раньше, чем рейс');
    }

    return s.events;
  }

  private updateDriving(dt: number, control: Control): void {
    const s = this.state;

    // Полоса.
    if (control.lane !== 0 && s.slip <= 0) {
      const next = clamp(s.laneTarget + control.lane, 0, 2);
      if (next !== s.laneTarget) {
        s.laneTarget = next;
        s.events.push({ type: 'lane', lane: next });
      }
    }
    const laneRate = s.slip > 0 ? 4.5 : 8.5;
    s.laneFloat = lerp(s.laneFloat, s.laneTarget, 1 - Math.exp(-laneRate * dt));
    s.lane = Math.round(s.laneFloat);

    // Скорость: газ автоматический, тормоз — ручной.
    if (control.brake) {
      s.speed = Math.max(0, s.speed - BRAKE * dt);
      if (s.speed < 1) s.speed = 0;
    } else {
      const weather = WEATHER[s.weather];
      const target = (s.slip > 0 ? 52 : CRUISE) * weather.speedMul;
      s.speed = Math.min(MAX_SPEED, s.speed + ACCEL * dt * (s.speed < target ? 1 : 0.5));
      if (s.speed > target) s.speed = Math.max(target, s.speed - 7 * dt);
    }

    // Движение по маршруту.
    s.z += s.speed * PX_PER_KMH * dt;

    // События живого города: трамвай, перекрытие, ветер, пассажир.
    if (this.checkSideEvents()) return;

    // Чистая езда.
    s.cleanTime += dt;
    const nextCombo = Math.min(4, 1 + Math.floor(s.cleanTime / 22));
    if (nextCombo > s.combo) {
      s.combo = nextCombo;
      s.events.push({ type: 'combo', level: s.combo });
    }

    this.updateTraffic(dt);
    this.updateHorns(dt);
    this.updateHazards(dt);
    this.checkStops();
    this.updateSideRequest();
    this.checkCollisions();

    if (s.z >= this.route.length - 900) {
      this.arrive(true);
    }
  }

  private updateBoarding(dt: number, control: Control): void {
    const s = this.state;
    const b = s.boarding;
    if (!b) {
      s.phase = 'driving';
      return;
    }
    void control;
    s.speed = Math.max(0, s.speed - 90 * dt);
    s.laneFloat = lerp(s.laneFloat, 2, 1 - Math.exp(-12 * dt));
    b.t += dt;
    if (b.stage === 'arriving') {
      const stop = this.route.stops[b.stopIndex];
      const dur = b.approachDur ?? 0.32;
      const k = clamp(b.t / dur, 0, 1);
      const e = k * k * (3 - 2 * k);
      s.z = (b.approachFrom ?? s.z) + (stop.at - (b.approachFrom ?? s.z)) * e;
      if (b.t > dur) {
        b.stage = 'loading';
        s.z = stop.at;
      }
    }
    if (b.t >= b.duration) {
      this.completeBoarding();
    }
  }

  /**
   * Полный проезд зебры: штраф за красный, только когда маршрутка прошла
   * переход целиком — всеми колёсами, а не только носом.
   */
  private checkTrafficLights(prevZ: number): void {
    const s = this.state;
    const delta = s.z - prevZ;
    if (delta <= 0) return;
    // Телепорт (тесты, отладка) не должен штрафовать за свет позади.
    const teleport = delta > 2500;
    for (const light of s.trafficLights) {
      const clearZ = light.at + RED_LIGHT_CLEARANCE;
      if (light.playerPassed || s.z < clearZ) continue;
      light.playerPassed = true;
      if (teleport || light.phase !== 'red' || prevZ >= clearZ) continue;
      const fine = Math.round(Math.max(0, s.money) * RED_LIGHT_FINE);
      s.money = Math.max(0, s.money - fine);
      s.condition = Math.max(0, s.condition - this.weatherDamage(RED_LIGHT_DAMAGE));
      s.flash = Math.max(s.flash, 0.55);
      s.shake = Math.max(s.shake, 0.4);
      s.combo = 1;
      s.cleanTime = 0;
      s.events.push({ type: 'redLight', light, fine });
      this.addReputation(RED_LIGHT_REP, 'Красный свет');
      if (s.condition <= 0) {
        this.fail('Маршрутка не пережила этот вечер');
        return;
      }
    }
  }

  private updateTrafficLights(dt: number): void {
    for (const light of this.state.trafficLights) {
      // Фаза живёт независимо от того, проехал ли игрок: иначе за спиной
      // красный «замерзает», машины едут, а пешеходы исчезают.
      light.left -= dt;
      let guard = 0;
      while (light.left <= 0 && guard < 4) {
        guard += 1;
        if (light.phase === 'green') {
          light.phase = 'yellow';
          light.left += LIGHT_YELLOW;
        } else if (light.phase === 'yellow') {
          light.phase = 'red';
          light.left += LIGHT_RED;
        } else {
          light.phase = 'green';
          light.left += LIGHT_GREEN;
        }
      }
    }
  }

  private checkStops(): void {
    const s = this.state;
    for (let i = 0; i < this.route.stops.length; i += 1) {
      if (s.served[i] || s.missed[i]) continue;
      const stop = this.route.stops[i];
      const dz = stop.at - s.z;

      if (Math.abs(dz) <= STOP_RULES.zone) {
        const nearLane = s.laneFloat > STOP_RULES.boardLane;
        const slow = s.speed <= STOP_RULES.boardSpeed;
        if (nearLane && slow) {
          this.beginBoarding(i);
          return;
        }
      }

      if (s.z > stop.at + STOP_RULES.zone) {
        this.missStop(i);
        if (i === this.route.stops.length - 1) {
          this.arrive(true);
          return;
        }
        s.nextStop = this.findNextStop();
      }
    }
  }

  /** Остановка пропущена: ожидавшие остались, а тем, кому здесь выходить, — жалоба. */
  private missStop(index: number): void {
    const s = this.state;
    s.missed[index] = true;
    s.stopsMissed += 1;
    s.events.push({ type: 'miss', stopIndex: index });

    const queue = s.queues[index];
    if (queue.length > 0) {
      s.leftBehind += queue.length;
      s.waitingLeft = Math.max(0, s.waitingLeft - queue.length);
      s.queues[index] = [];
      s.events.push({ type: 'leftBehind', stopIndex: index, count: queue.length });
      this.addReputation(-2, 'Люди остались на остановке');
    }

    const stranded = s.onboardList.filter((p) => p.to === index);
    if (stranded.length > 0) {
      s.onboardList = s.onboardList.filter((p) => p.to !== index);
      s.onboard = s.onboardList.length;
      s.complaintList.push(...stranded);
      for (const passenger of stranded) {
        s.events.push({ type: 'complaint', passenger, stopIndex: index });
      }
      this.addReputation(-4 * stranded.length, 'Жалобы пассажиров');
    }
  }

  /** Просьбы по пути: ларёк, рынок, аптека. Точки заданы в RouteDef. */
  private updateSideRequest(): void {
    const s = this.state;
    const defs = this.route.sideRequests;
    if (defs.length === 0) return;
    const request = s.sideRequest;

    if (request) {
      const zone = request.zone ?? 700;
      const speed = request.speed ?? 24;
      if (request.status === 'announced') {
        const inZone = Math.abs(s.z - request.z) <= zone;
        if (inZone && s.laneFloat > 1.55 && s.speed <= speed) {
          request.status = 'done';
          s.requestsServed += 1;
          const tip = request.tip ?? 60;
          s.tips += tip;
          s.money += tip;
          s.events.push({ type: 'requestDone', request, tip });
          const def = defs.find((item) => item.id === request.id);
          this.addReputation(def?.reputation ?? 3, 'Остановка по просьбе');
        } else if (s.z > request.z + zone + 500) {
          request.status = 'failed';
          s.requestsFailed += 1;
          s.events.push({ type: 'requestFailed', request });
        }
        return;
      }
      // Отработанную точку держим для рисунка, затем освобождаем место следующей.
      if (s.z > request.z + (request.zone ?? 700) + 900) {
        s.sideRequest = null;
      } else {
        return;
      }
    }

    const next = defs.find((def) => {
      if (s.sideRequestDone.includes(def.id)) return false;
      const announce = def.announceZ ?? def.z - 4000;
      return s.z >= announce && s.z <= def.z - 1200;
    });
    if (!next) return;

    const passenger = next.requiresNamed
      ? s.onboardList.find((p) => p.named)
      : s.onboardList.find((p) => p.to > s.nextStop) ?? s.onboardList[0];
    if (!passenger) return;

    const requestNext = {
      id: next.id,
      passengerId: passenger.id,
      passengerName: passenger.name,
      z: next.z,
      zone: next.zone,
      speed: next.speed,
      tip: next.tip,
      status: 'announced' as const,
    };
    s.sideRequest = requestNext;
    s.sideRequestDone.push(next.id);
    s.events.push({
      type: 'request',
      request: requestNext,
      text: next.line ?? requestLine(passenger.kind),
    });
  }

  /**
   * Проверяет ближайшее дорожное событие. Возвращает true, если рейс
   * остановлен на выбор. Телепорт далеко вперёд просто помечает события
   * пройденными, чтобы тесты и отладка не застревали.
   */
  private checkSideEvents(): boolean {
    if (!this.opts.events) return false;
    const s = this.state;
    for (const id of s.eventPlan) {
      const def = eventById(id);
      if (!def || s.doneEvents.includes(def.id)) continue;
      if (def.route && def.route !== this.route.id) {
        s.doneEvents.push(def.id);
        continue;
      }
      if (s.z < def.at) continue;
      if (s.z > def.at + EVENT_WINDOW) {
        s.doneEvents.push(def.id);
        continue;
      }
      if (def.requiresOnboard && s.onboardList.length < def.requiresOnboard) {
        s.doneEvents.push(def.id);
        continue;
      }
      if (def.requiresFlags?.some((flag) => !s.flags.includes(flag))) {
        s.doneEvents.push(def.id);
        continue;
      }
      if (def.forbidsFlags?.some((flag) => s.flags.includes(flag))) {
        s.doneEvents.push(def.id);
        continue;
      }
      if (def.minReputation !== undefined && s.reputation < def.minReputation) {
        s.doneEvents.push(def.id);
        continue;
      }
      if (def.maxReputation !== undefined && s.reputation > def.maxReputation) {
        s.doneEvents.push(def.id);
        continue;
      }
      const event: PendingEvent = {
        defId: def.id,
        title: def.title,
        visual: def.visual,
        choices: def.choices,
        t: 0,
        duration: Math.max(0, this.opts.eventDecisionTime),
      };
      s.pendingEvent = event;
      s.phase = 'event';
      s.speed = Math.min(s.speed, 22);
      s.events.push({ type: 'event', event });
      return true;
    }
    return false;
  }

  /** Игрок выбрал вариант в дорожном событии. */
  resolveEvent(index: number, auto = false): GameEvent[] {
    const s = this.state;
    const pending = s.pendingEvent;
    if (!pending) return s.events;
    const def = eventById(pending.defId);
    const choice = pending.choices[clamp(index, 0, pending.choices.length - 1)];
    if (!def || !choice) return s.events;

    s.doneEvents.push(def.id);
    s.eventLog.push({
      defId: def.id,
      choiceId: choice.id,
      label: choice.label,
      tone: choice.effect.tone,
    });
    this.applyEventEffect(choice.effect);
    // Диспетчер не должен провалить рейс за молчание: авто-выбор
    // оставляет хотя бы полсекунды, чтобы игрок успел продолжить.
    if (auto) s.timeLeft = Math.max(s.timeLeft, 0.5);
    s.pendingEvent = null;
    s.events.push({
      type: 'eventResult',
      eventId: def.id,
      choiceId: choice.id,
      label: choice.label,
      effect: choice.effect,
    });
    if (s.phase === 'event') s.phase = 'driving';
    if (s.condition <= 0) {
      this.fail('Маршрутка не пережила этот вечер');
    } else if (s.timeLeft <= 0) {
      this.fail('Смена закончилась раньше, чем рейс');
    }
    return s.events;
  }

  private applyEventEffect(effect: EventEffect): void {
    const s = this.state;
    if (effect.time) {
      s.timeLeft = clamp(s.timeLeft + effect.time, 0, 999);
    }
    if (effect.money) {
      s.money = Math.max(0, s.money + effect.money);
    }
    if (effect.condition) {
      s.condition = clamp(s.condition + effect.condition, 0, 100);
    }
    if (effect.reputation) {
      this.addReputation(effect.reputation, 'Событие в пути');
    }
    if (effect.comboReset) {
      s.combo = 1;
      s.cleanTime = 0;
    }
    if (effect.speedCap !== undefined) {
      s.speed = Math.min(s.speed, effect.speedCap);
    }
    if (effect.flags) {
      for (const flag of effect.flags) {
        if (!s.flags.includes(flag)) s.flags.push(flag);
      }
    }
  }

  /** Погода и сложность умножают урон, но не отменяют его полностью. */
  private weatherDamage(base: number): number {
    const weather = WEATHER[this.state.weather];
    return Math.max(1, Math.round(base * weather.damageMul * this.opts.damageMul));
  }

  private addReputation(amount: number, reason: string): void {
    if (!amount) return;
    const s = this.state;
    const before = s.reputation;
    s.reputation = clamp(s.reputation + amount, 0, 100);
    const applied = Math.round(s.reputation - before);
    if (applied !== 0) {
      s.events.push({ type: 'reputation', amount: applied, reason });
    }
  }

  private beginBoarding(index: number): void {
    const s = this.state;
    const stop = this.route.stops[index];
    const perfect = s.speed <= STOP_RULES.perfectSpeed && s.laneFloat > STOP_RULES.perfectLane;
    s.phase = 'boarding';
    const approach = clamp((stop.at - s.z) / 1500, 0.35, 0.9);
    s.boarding = {
      stopIndex: index,
      t: 0,
      duration: 1.55,
      stage: 'arriving',
      perfect,
      approachFrom: s.z,
      approachDur: approach,
    };
    s.speed = Math.min(s.speed, 20);
    // Мир мягко прокручивается, пока маршрутка подъезжает к табличке.
    s.nextStop = index;
    if (perfect) {
      const tip = 25 + (s.combo - 1) * 10;
      s.tips += tip;
      s.money += tip;
      s.perfectStops += 1;
      s.events.push({ type: 'tip', amount: tip });
      this.addReputation(1, 'Идеальная остановка');
    }
  }

  private completeBoarding(): void {
    const s = this.state;
    const b = s.boarding;
    if (!b) return;

    // Сначала выходят те, кому здесь выходить.
    const droppedPeople = s.onboardList.filter((p) => p.to === b.stopIndex);
    if (droppedPeople.length > 0) {
      s.onboardList = s.onboardList.filter((p) => p.to !== b.stopIndex);
      s.deliveredList.push(...droppedPeople);
    }
    const dropped = droppedPeople.length;
    const fare = dropped * this.route.fare * s.combo * this.opts.fareMul;
    s.delivered += dropped;
    s.money += fare;

    // Затем сажаем очередь, сколько влезет.
    const queue = s.queues[b.stopIndex];
    const room = Math.max(0, this.route.capacity - s.onboardList.length);
    const boardedPeople = queue.splice(0, room);
    s.onboardList.push(...boardedPeople);
    const boarded = boardedPeople.length;
    s.waitingLeft = Math.max(0, s.waitingLeft - boarded);
    s.boardedAt[b.stopIndex] = boarded;

    // Кто не влез — остаётся на остановке.
    const left = queue.length;
    if (left > 0) {
      s.leftBehind += left;
      s.waitingLeft = Math.max(0, s.waitingLeft - left);
      queue.length = 0;
      s.events.push({ type: 'leftBehind', stopIndex: b.stopIndex, count: left });
      this.addReputation(-1, 'Не все влезли в салон');
    }

    s.onboard = s.onboardList.length;
    s.served[b.stopIndex] = true;
    s.stopsServed += 1;
    s.events.push({
      type: 'board',
      stopIndex: b.stopIndex,
      boarded,
      dropped,
      perfect: b.perfect,
      boardedPeople,
      droppedPeople,
    });

    const isFinal = b.stopIndex === this.route.stops.length - 1;
    s.boarding = null;

    if (isFinal) {
      this.arrive(false);
      return;
    }

    s.phase = 'driving';
    s.speed = 12;
    s.nextStop = this.findNextStop();
  }

  private findNextStop(): number {
    const s = this.state;
    for (let i = 0; i < this.route.stops.length; i += 1) {
      if (!s.served[i] && !s.missed[i]) return i;
    }
    return this.route.stops.length - 1;
  }

  private arrive(skippedFinal: boolean): void {
    const s = this.state;
    if (s.phase === 'arrived' || s.phase === 'failed') return;
    const finalIndex = this.route.stops.length - 1;
    if (skippedFinal) {
      if (!s.missed[finalIndex]) this.missStop(finalIndex);
    }
    s.served[finalIndex] = true;
    const leftPeople = s.onboardList;
    s.deliveredList.push(...leftPeople);
    const left = leftPeople.length;
    s.delivered += left;
    s.onboardList = [];
    s.onboard = 0;
    s.money += left * this.route.fare * s.combo * this.opts.fareMul;
    s.phase = 'arrived';
    s.arrivalT = 0;
    s.speed = 0;
    s.boarding = null;
    s.events.push({ type: 'arrive' });
  }

  private fail(reason: string): void {
    const s = this.state;
    if (s.phase === 'arrived' || s.phase === 'failed') return;
    s.phase = 'failed';
    s.failure = reason;
    s.speed = 0;
    s.boarding = null;
    s.events.push({ type: 'fail', reason });
  }

  private updateEffects(dt: number): void {
    const s = this.state;
    s.shake = Math.max(0, s.shake - dt * 2.4);
    s.flash = Math.max(0, s.flash - dt * 2.2);
    s.slip = Math.max(0, s.slip - dt);
  }

  private updateTraffic(dt: number): void {
    const s = this.state;
    const district = districtAt(s.z, this.route);

    // Спавн: интервал привязан к пройденному расстоянию, а не к кадрам.
    if (s.z >= this.nextCarAt && s.traffic.length < 12) {
      this.spawnCar(s.z + 1900 + this.rng() * 900, district.id);
      const baseGap = district.id === 'bridge' ? 2200 : district.id === 'left' ? 1700 : 1900;
      this.nextCarAt = s.z + baseGap / this.opts.trafficMul + this.rng() * 450;
    }
    const specials = this.route.specials;
    if (s.z > specials.plowFrom && s.z < specials.plowTo && !this.plowSpawned) {
      this.plowSpawned = true;
      this.spawnCar(s.z + 2300, 'left', true);
    }
    if (s.z > specials.busFrom && s.z < specials.busTo && !this.busSpawned) {
      this.busSpawned = true;
      this.spawnBus();
    }

    // Движение и перестроения. Ведём поток от передней машины к задней:
    // хвост должен видеть уже сдвинувшегося лидера, иначе он дёргается.
    const cars = [...s.traffic].sort((a, b) => b.z - a.z);
    for (const car of cars) {
      const stopAt = this.trafficStopLimit(car);
      const nextZ = car.z + car.speed * PX_PER_KMH * dt;
      // Если лимит уже позади (машина догнала очередь), не двигаем её
      // сквозь впереди стоящую. Если впереди — двигаем ровно до лимита,
      // а не на полный шаг: иначе хвост прыгает вперёд-назад.
      car.z = stopAt >= car.z ? Math.min(nextZ, stopAt) : car.z;
      car.wobble += dt;
      if (car.laneT < 1) {
        car.laneT = Math.min(1, car.laneT + dt / 1.1);
        if (car.laneT >= 1) {
          car.lane = car.laneTo;
          car.laneFrom = car.laneTo;
        }
      } else if (district.id !== 'bridge' && car.kind !== 'snowplow') {
        car.laneChangeIn -= dt;
        if (car.laneChangeIn <= 0 && car.z > s.z + 900 && car.z < s.z + 5000) {
          const dir = this.rng() < 0.5 ? -1 : 1;
          const target = clamp(car.lane + dir, 0, 2);
          if (target !== car.lane && this.laneFree(target, car.z, car.id)) {
            car.laneFrom = car.lane;
            car.laneTo = target;
            car.laneT = 0;
            car.blink = 1.3;
            car.laneChangeIn = 4 + this.rng() * 5;
          } else {
            car.laneChangeIn = 2.5;
          }
        }
      }
      if (car.blink > 0) car.blink = Math.max(0, car.blink - dt);
    }
    s.traffic = s.traffic.filter((c) => c.z > s.z - 3000 && c.z < s.z + 14_000);
  }

  /**
   * Красный свет и впереди идущая машина задают предел движения.
   * Ограничение считается по фактической позиции лидера, а не по номеру
   * в очереди: иначе машина, уже стоящая близко, проскакивает вперёд.
   */
  private trafficStopLimit(car: TrafficCar): number {
    const s = this.state;
    let limit = Number.POSITIVE_INFINITY;
    for (const other of s.traffic) {
      if (other === car || other.lane !== car.lane || other.z <= car.z) continue;
      const gap = (other.len + car.len) / 2 + TRAFFIC_GAP;
      limit = Math.min(limit, other.z - gap);
    }
    for (const light of s.trafficLights) {
      if (light.phase !== 'red') continue;
      if (car.z >= light.at) continue;
      limit = Math.min(limit, light.at - TRAFFIC_STOP_OFFSET);
    }
    return limit;
  }

  /**
   * Гудки соседей: сигналят, только если реально сближаются в одной полосе.
   * Кулдаун на машину не даёт превратить это в непрерывный оркестр.
   */
  private updateHorns(dt: number): void {
    const s = this.state;
    for (const car of s.traffic) {
      if (car.honkCooldown > 0) car.honkCooldown = Math.max(0, car.honkCooldown - dt);
      if (car.hit || car.honkCooldown > 0) continue;
      const carLane = car.laneT < 1 ? lerp(car.laneFrom, car.laneTo, car.laneT) : car.lane;
      if (Math.abs(carLane - s.laneFloat) > 0.55) continue;
      const gap = Math.abs(car.z - s.z);
      if (gap < 240 || gap > 1500) continue;
      const ahead = car.z > s.z;
      const closing = ahead ? s.speed > car.speed + 2 : car.speed > s.speed + 2;
      if (!closing) continue;
      car.honkCooldown = 3.5 + this.rng() * 4;
      s.events.push({ type: 'honk', car, gap, ahead });
    }
  }

  private laneFree(lane: number, z: number, exceptId: number): boolean {
    return !this.state.traffic.some(
      (c) => c.id !== exceptId && c.lane === lane && Math.abs(c.z - z) < 1600,
    );
  }

  /** Редкие и обычные машины: город должен удивлять, но не превращаться в цирк. */
  private pickTrafficKind(district: string): TrafficCar['kind'] {
    const rare = this.rng();
    if (rare < 0.07) {
      const roll = this.rng();
      if (roll < 0.2) return 'ambulance';
      if (roll < 0.36) return 'limo';
      if (roll < 0.54) return 'food';
      if (roll < 0.7) return 'tractor';
      if (roll < 0.86) return 'scooter';
      return 'wedding';
    }
    const roll = this.rng();
    if (district === 'left') {
      if (roll < 0.08) return 'bus';
      if (roll < 0.22) return 'truck';
      if (roll < 0.34) return 'paz';
      if (roll < 0.46) return 'uaz';
      if (roll < 0.58) return 'pickup';
      if (roll < 0.68) return 'gazelle';
      if (roll < 0.76) return 'retro';
      if (roll < 0.86) return 'hatch';
      return 'car';
    }
    if (district === 'bridge') {
      if (roll < 0.08) return 'gazelle';
      if (roll < 0.18) return 'hatch';
      if (roll < 0.28) return 'taxi';
      if (roll < 0.36) return 'retro';
      if (roll < 0.44) return 'uaz';
      return 'car';
    }
    if (roll < 0.14) return 'taxi';
    if (roll < 0.26) return 'hatch';
    if (roll < 0.38) return 'gazelle';
    if (roll < 0.5) return 'uaz';
    if (roll < 0.6) return 'retro';
    if (roll < 0.68) return 'pickup';
    return 'car';
  }

  private spawnCar(z: number, district: string, forcePlow = false): void {
    const s = this.state;
    const lanes = [0, 1, 2].filter((lane) =>
      !s.traffic.some((c) => c.lane === lane && Math.abs(c.z - z) < 1200),
    );
    if (lanes.length === 0) return;
    const lane = lanes[Math.floor(this.rng() * lanes.length)];
    const kind = forcePlow ? 'snowplow' : this.pickTrafficKind(district);
    const profile = VEHICLE_PROFILES[kind];
    const speed =
      profile.speed[0] + this.rng() * Math.max(0.01, profile.speed[1] - profile.speed[0]);
    s.traffic.push({
      id: this.nextCarId++,
      lane,
      laneFrom: lane,
      laneTo: lane,
      laneT: 1,
      z,
      speed,
      kind,
      color: Math.floor(this.rng() * 6),
      len: profile.len,
      height: profile.height,
      hit: false,
      blink: 0,
      laneChangeIn: 3 + this.rng() * 6,
      wobble: this.rng() * 10,
      honkCooldown: 0,
    });
  }

  private spawnBus(): void {
    const s = this.state;
    const lane = 0;
    if (s.traffic.some((c) => c.kind === 'bus')) return;
    s.traffic.push({
      id: this.nextCarId++,
      lane,
      laneFrom: lane,
      laneTo: lane,
      laneT: 1,
      z: s.z + 2300,
      speed: 31,
      kind: 'bus',
      color: 2,
      len: 380,
      height: 136,
      hit: false,
      blink: 0,
      laneChangeIn: 99,
      wobble: 0,
      honkCooldown: 0,
    });
  }

  private updateHazards(dt: number): void {
    const s = this.state;
    const district = districtAt(s.z, this.route);
    const weather = WEATHER[s.weather];
    if (s.z >= this.nextHazardAt) {
      const icy =
        district.id === 'bridge' ||
        weather.id === 'ice' ||
        (weather.id === 'blizzard' && this.rng() < 0.4);
      if (icy) {
        this.spawnIce(s.z + 2400 + this.rng() * 1200);
        this.nextHazardAt = s.z + (2200 + this.rng() * 1100) / Math.max(0.6, weather.ice);
      } else {
        this.spawnPothole(s.z + 2600 + this.rng() * 1200);
        this.nextHazardAt = s.z + 1900 + this.rng() * 1300;
      }
    }
    const specials = this.route.specials;
    if (s.z > specials.roadworksFrom && s.z < specials.roadworksTo && !this.roadworksSpawned) {
      this.roadworksSpawned = true;
      s.hazards.push({
        id: this.nextHazardId++,
        kind: 'cones',
        lane: 0,
        z: specials.roadworksAt,
        len: 800,
        hit: false,
        seed: 347,
      });
    }
    for (const h of s.hazards) {
      if (h.hit) continue;
      const laneDiff = Math.abs(h.lane - s.laneFloat);
      if (h.kind === 'cones') {
        if (laneDiff < 0.5 && Math.abs(h.z - s.z) < h.len / 2 + 60) {
          h.hit = true;
          s.condition = Math.max(0, s.condition - this.weatherDamage(8));
          s.speed *= 0.72;
          s.shake = Math.max(s.shake, 0.8);
          s.combo = 1;
          s.cleanTime = 0;
          s.events.push({ type: 'cones', hazard: h });
          if (s.condition <= 0) this.fail('Маршрутка не пережила этот вечер');
        }
      } else if (h.kind === 'pothole') {
        if (laneDiff < 0.36 && Math.abs(h.z - s.z) < 65 && s.speed > 10) {
          h.hit = true;
          s.condition = Math.max(0, s.condition - this.weatherDamage(4));
          s.speed *= 0.9;
          s.shake = Math.max(s.shake, 0.7);
          s.combo = 1;
          s.cleanTime = 0;
          s.events.push({ type: 'pothole', hazard: h });
          if (s.condition <= 0) this.fail('Подвеска не выдержала омских дорог');
        }
      } else if (laneDiff < 0.7 && Math.abs(h.z - s.z) < h.len / 2 + 60 && s.slip <= 0) {
        s.slip = WEATHER[s.weather].slip;
        s.shake = Math.max(s.shake, 0.25);
        s.events.push({ type: 'ice' });
      }
    }
    s.hazards = s.hazards.filter((h) => h.z > s.z - 2000 && h.z < s.z + 12_000);
    void dt;
  }

  private spawnPothole(z: number): void {
    const s = this.state;
    const lane = Math.floor(this.rng() * 3);
    const nearStop = this.route.stops.some((st) => Math.abs(st.at - z) < 1300);
    if (nearStop) return;
    s.hazards.push({
      id: this.nextHazardId++,
      kind: 'pothole',
      lane,
      z,
      len: 90,
      hit: false,
      seed: Math.floor(this.rng() * 100000),
    });
  }

  private spawnIce(z: number): void {
    const s = this.state;
    const lane = Math.floor(this.rng() * 3);
    s.hazards.push({
      id: this.nextHazardId++,
      kind: 'ice',
      lane,
      z,
      len: 560 + this.rng() * 420,
      hit: false,
      seed: Math.floor(this.rng() * 100000),
    });
  }

  private checkCollisions(): void {
    const s = this.state;
    for (const car of s.traffic) {
      if (car.hit) continue;
      const carLane = car.laneT < 1 ? lerp(car.laneFrom, car.laneTo, car.laneT) : car.lane;
      if (Math.abs(carLane - s.laneFloat) > 0.46) continue;
      const overlap = (car.len + VAN_LEN) * 0.38;
      if (Math.abs(car.z - s.z) >= overlap) continue;
      car.hit = true;
      const damage =
        car.kind === 'snowplow'
          ? 18
          : car.kind === 'tractor'
            ? 16
            : car.kind === 'truck' || car.kind === 'bus' || car.kind === 'paz'
              ? 14
              : car.kind === 'gazelle' || car.kind === 'ambulance' || car.kind === 'limo'
                ? 12
                : car.kind === 'scooter'
                  ? 5
                  : 10;
      s.condition = Math.max(0, s.condition - this.weatherDamage(damage));
      s.speed = Math.min(s.speed, car.speed * 0.55);
      s.shake = 1;
      s.flash = 0.6;
      s.combo = 1;
      s.cleanTime = 0;
      s.events.push({ type: 'collision', car });
      if (s.condition <= 0) {
        this.fail('Маршрутка не пережила этот вечер');
      }
      break;
    }
  }

  private checkRadio(): void {
    const s = this.state;
    // Пока открыт выбор в событии, не заваливаем экран ещё и радио.
    if (s.pendingEvent) return;
    for (let i = 0; i < this.route.radio.length; i += 1) {
      if (s.z >= this.route.radio[i].at && s.radioShown < i) {
        s.radioShown = i;
        s.events.push({ type: 'radio', text: this.route.radio[i].text });
      }
    }
  }

  getResult(): RunResult {
    const s = this.state;
    const win = s.phase === 'arrived';
    let stars = 0;
    if (win) {
      stars = 1;
      if (s.delivered >= STAR_GOALS.two.delivered && s.condition >= STAR_GOALS.two.condition) stars = 2;
      if (
        s.delivered >= STAR_GOALS.three.delivered &&
        s.condition >= STAR_GOALS.three.condition &&
        s.timeLeft >= STAR_GOALS.three.timeLeft &&
        s.complaintList.length === STAR_GOALS.three.complaints
      ) {
        stars = 3;
      }
    }
    const complaints = s.complaintList.length;
    const scoreParts = [
      { label: 'выручка', value: Math.round(s.money) },
      { label: 'пассажиры', value: s.delivered * 22 },
      { label: 'кузов', value: Math.round(s.condition * 9) },
      { label: 'время', value: Math.round(s.timeLeft * 4) },
      { label: 'идеальные', value: s.perfectStops * 30 },
      { label: 'остановки', value: s.stopsServed * 12 },
      { label: 'просьбы', value: s.requestsServed * 35 },
      { label: 'репутация', value: Math.round(s.reputation * 8) },
      { label: 'жалобы', value: -complaints * 18 },
      { label: 'оставшиеся', value: -s.leftBehind * 4 },
      { label: 'ларёк', value: -s.requestsFailed * 12 },
    ].filter((part) => part.value !== 0);
    const score = Math.round(scoreParts.reduce((sum, part) => sum + part.value, 0));
    const people = s.deliveredList.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      story: p.story,
      named: p.named,
    }));
    people.sort((a, b) => Number(b.named) - Number(a.named));
    return {
      win,
      reason: s.failure,
      delivered: s.delivered,
      totalWaiting: s.totalWaiting,
      money: Math.round(s.money),
      condition: Math.round(s.condition),
      reputation: Math.round(s.reputation),
      timeLeft: Math.max(0, s.timeLeft),
      runTime: s.runTime,
      stopsServed: s.stopsServed,
      stopsMissed: s.stopsMissed,
      perfectStops: s.perfectStops,
      complaints,
      leftBehind: s.leftBehind,
      requestsServed: s.requestsServed,
      requestsFailed: s.requestsFailed,
      events: [...s.eventLog],
      people,
      stars,
      score,
      scoreParts,
    };
  }
}
