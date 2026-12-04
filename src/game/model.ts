import { ROUTE, districtAt } from './route';
import { buildRoster, requestLine, rosterTotal } from './passengers';
import type {
  GameEvent,
  GameState,
  RunResult,
  TrafficCar,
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
const STOP_ZONE = 1200;
const BOARD_ZONE = 520;
const BOARD_SPEED = 30;
/** Ларёк между «Площадью» и мостом: просьба пассажира и остановка по требованию. */
const KIOSK_Z = 63_000;
const KIOSK_ZONE = 700;
const REQUEST_ANNOUNCE_Z = 59_000;
const REQUEST_SPEED = 24;
const REQUEST_TIP = 60;

interface Control {
  lane: number;
  brake: boolean;
}

/** Чистая модель рейса: без DOM, канваса и звука. */
export class GameModel {
  readonly route: RouteDef;
  state: GameState;
  private rng: () => number;
  private nextCarId = 1;
  private nextHazardId = 1;
  private nextCarAt = 0;
  private nextHazardAt = 0;
  private plowSpawned = false;
  private busSpawned = false;
  private roadworksSpawned = false;

  constructor(route: RouteDef = ROUTE, seed = Date.now() >>> 0) {
    this.route = route;
    this.rng = makeRng(seed);
    this.state = this.createState(seed);
  }

  reset(seed = Date.now() >>> 0): void {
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
      timeLeft: this.route.duration,
      z: 0,
      speed: 0,
      lane: 1,
      laneFloat: 1,
      laneTarget: 1,
      condition: 100,
      onboard: 0,
      delivered: 0,
      totalWaiting: waiting,
      waitingLeft: waiting,
      money: 0,
      tips: 0,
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
      hinted: this.route.stops.map(() => false),
      boardedAt: this.route.stops.map(() => 0),
      queues,
      onboardList: [],
      deliveredList: [],
      complaintList: [],
      leftBehind: 0,
      sideRequest: null,
      requestsServed: 0,
      requestsFailed: 0,
      nextStop: firstStop,
      tutorial: 0,
      tutorialDone: false,
      failure: null,
      arrivalT: 0,
      traffic: [],
      hazards: [],
      radioShown: -1,
      events: [],
      seed,
      runTime: 0,
    };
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

    s.runTime += dt;
    s.clock =
      this.route.startClock +
      Math.min(1, s.z / this.route.finalAt) * (19 * 60 + 48 - this.route.startClock);
    s.timeLeft = Math.max(0, s.timeLeft - dt);

    if (s.phase === 'boarding') {
      this.updateBoarding(dt, control);
    } else {
      this.updateDriving(dt, control);
    }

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
        if (!s.tutorialDone && s.tutorial === 0) s.tutorial = 1;
      }
    }
    const laneRate = s.slip > 0 ? 4.5 : 8.5;
    s.laneFloat = lerp(s.laneFloat, s.laneTarget, 1 - Math.exp(-laneRate * dt));
    s.lane = Math.round(s.laneFloat);

    // Скорость: газ автоматический, тормоз — ручной.
    if (control.brake) {
      s.speed = Math.max(0, s.speed - BRAKE * dt);
      if (!s.tutorialDone && s.tutorial <= 1) s.tutorial = 2;
    } else {
      const target = s.slip > 0 ? 52 : CRUISE;
      s.speed = Math.min(MAX_SPEED, s.speed + ACCEL * dt * (s.speed < target ? 1 : 0.5));
      if (s.speed > target) s.speed = Math.max(target, s.speed - 7 * dt);
    }
    if (s.speed < 1) s.speed = 0;

    // Движение по маршруту.
    s.z += s.speed * PX_PER_KMH * dt;

    // Чистая езда.
    s.cleanTime += dt;
    const nextCombo = Math.min(4, 1 + Math.floor(s.cleanTime / 22));
    if (nextCombo > s.combo) {
      s.combo = nextCombo;
      s.events.push({ type: 'combo', level: s.combo });
    }

    this.updateTraffic(dt);
    this.updateHazards(dt);
    this.checkStops();
    this.updateSideRequest();
    this.checkCollisions();
    this.updateTutorial();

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

  private checkStops(): void {
    const s = this.state;
    for (let i = 0; i < this.route.stops.length; i += 1) {
      if (s.served[i] || s.missed[i]) continue;
      const stop = this.route.stops[i];
      const dz = stop.at - s.z;

      if (Math.abs(dz) <= STOP_ZONE) {
        const nearLane = s.laneFloat > 1.55;
        const slow = s.speed <= BOARD_SPEED;
        if (nearLane && slow && dz >= -100 && dz <= BOARD_ZONE) {
          this.beginBoarding(i);
          return;
        }
        if (!s.hinted[i]) {
          s.hinted[i] = true;
          if (!nearLane) {
            s.events.push({ type: 'hint', text: 'Остановка: прижмись к тротуару — нижняя полоса' });
          } else if (!slow) {
            s.events.push({ type: 'hint', text: 'Остановка: слишком быстро. Тормози заранее' });
          }
        }
      }

      if (s.z > stop.at + STOP_ZONE) {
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
    }

    const stranded = s.onboardList.filter((p) => p.to === index);
    if (stranded.length > 0) {
      s.onboardList = s.onboardList.filter((p) => p.to !== index);
      s.onboard = s.onboardList.length;
      s.complaintList.push(...stranded);
      for (const passenger of stranded) {
        s.events.push({ type: 'complaint', passenger, stopIndex: index });
      }
    }
  }

  /** Просьба «останови у ларька»: появилась, выполнена или провалена. */
  private updateSideRequest(): void {
    const s = this.state;
    const request = s.sideRequest;
    if (request) {
      if (request.status !== 'announced') return;
      const inZone = Math.abs(s.z - request.z) <= KIOSK_ZONE;
      if (inZone && s.laneFloat > 1.55 && s.speed <= REQUEST_SPEED) {
        request.status = 'done';
        s.requestsServed += 1;
        s.tips += REQUEST_TIP;
        s.money += REQUEST_TIP;
        s.events.push({ type: 'requestDone', request, tip: REQUEST_TIP });
      } else if (s.z > request.z + KIOSK_ZONE + 500) {
        request.status = 'failed';
        s.requestsFailed += 1;
        s.events.push({ type: 'requestFailed', request });
      }
      return;
    }

    if (s.z < REQUEST_ANNOUNCE_Z || s.z > KIOSK_Z - 1500) return;
    const passenger = s.onboardList.find((p) => p.named && p.to >= 4);
    if (!passenger) return;
    const next = {
      id: 'kiosk',
      passengerId: passenger.id,
      passengerName: passenger.name,
      z: KIOSK_Z,
      status: 'announced' as const,
    };
    s.sideRequest = next;
    s.events.push({ type: 'request', request: next, text: requestLine(passenger.kind) });
  }

  private beginBoarding(index: number): void {
    const s = this.state;
    const stop = this.route.stops[index];
    const perfect = s.speed <= 8 && s.laneFloat > 1.85;
    s.phase = 'boarding';
    const approach = clamp((stop.at - s.z) / 900, 0.3, 0.7);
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
    }
    if (!s.tutorialDone && s.tutorial <= 2) s.tutorial = 3;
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
    const fare = dropped * this.route.fare * s.combo;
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
    s.money += left * this.route.fare * s.combo;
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

  private updateTutorial(): void {
    const s = this.state;
    if (s.tutorialDone) return;
    if (s.tutorial === 2 && s.z > this.route.stops[0].at - 3500) {
      // Подсказка про остановку появляется в сцене по расстоянию до первой остановки.
    }
  }

  private updateTraffic(dt: number): void {
    const s = this.state;
    const district = districtAt(s.z);

    // Спавн: интервал привязан к пройденному расстоянию, а не к кадрам.
    if (s.z >= this.nextCarAt && s.traffic.length < 12) {
      this.spawnCar(s.z + 1900 + this.rng() * 900, district.id);
      const gap = district.id === 'bridge' ? 2200 : district.id === 'left' ? 1700 : 1900;
      this.nextCarAt = s.z + gap + this.rng() * 450;
    }
    if (s.z > 104_000 && s.z < 118_000 && !this.plowSpawned) {
      this.plowSpawned = true;
      this.spawnCar(s.z + 2300, 'left', true);
    }
    if (s.z > 58_000 && s.z < 66_000 && !this.busSpawned) {
      this.busSpawned = true;
      this.spawnBus();
    }

    // Движение и перестроения.
    for (const car of s.traffic) {
      car.z += car.speed * PX_PER_KMH * dt;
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

  private laneFree(lane: number, z: number, exceptId: number): boolean {
    return !this.state.traffic.some(
      (c) => c.id !== exceptId && c.lane === lane && Math.abs(c.z - z) < 1600,
    );
  }

  private spawnCar(z: number, district: string, forcePlow = false): void {
    const s = this.state;
    const lanes = [0, 1, 2].filter((lane) =>
      !s.traffic.some((c) => c.lane === lane && Math.abs(c.z - z) < 1200),
    );
    if (lanes.length === 0) return;
    const lane = lanes[Math.floor(this.rng() * lanes.length)];
    const kindRoll = this.rng();
    let kind: TrafficCar['kind'] = 'car';
    let len = 190;
    let height = 82;
    let speed = 40 + this.rng() * 15;
    if (forcePlow) {
      kind = 'snowplow';
      len = 370;
      height = 140;
      speed = 22;
    } else if (district === 'left' && kindRoll > 0.78) {
      kind = 'truck';
      len = 310;
      height = 120;
      speed = 33 + this.rng() * 8;
    } else if (district === 'left' && kindRoll > 0.67) {
      kind = 'paz';
      len = 300;
      height = 120;
      speed = 36 + this.rng() * 6;
    } else if (kindRoll > 0.7) {
      kind = 'gazelle';
      len = 250;
      height = 100;
      speed = 42 + this.rng() * 8;
    } else if (kindRoll > 0.54) {
      kind = 'hatch';
      len = 165;
      height = 76;
      speed = 44 + this.rng() * 12;
    } else if (district === 'left' && kindRoll < 0.1) {
      kind = 'bus';
      len = 360;
      height = 132;
      speed = 34 + this.rng() * 6;
    }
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
      len,
      height,
      hit: false,
      blink: 0,
      laneChangeIn: 3 + this.rng() * 6,
      wobble: this.rng() * 10,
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
    });
  }

  private updateHazards(dt: number): void {
    const s = this.state;
    const district = districtAt(s.z);
    if (s.z >= this.nextHazardAt) {
      if (district.id === 'bridge') {
        this.spawnIce(s.z + 2400 + this.rng() * 1200);
        this.nextHazardAt = s.z + 2200 + this.rng() * 1100;
      } else {
        this.spawnPothole(s.z + 2600 + this.rng() * 1200);
        this.nextHazardAt = s.z + 1900 + this.rng() * 1300;
      }
    }
    if (s.z > 84_000 && s.z < 90_000 && !this.roadworksSpawned) {
      this.roadworksSpawned = true;
      s.hazards.push({
        id: this.nextHazardId++,
        kind: 'cones',
        lane: 0,
        z: 88_500,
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
          s.condition = Math.max(0, s.condition - 8);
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
          s.condition = Math.max(0, s.condition - 4);
          s.speed *= 0.9;
          s.shake = Math.max(s.shake, 0.7);
          s.combo = 1;
          s.cleanTime = 0;
          s.events.push({ type: 'pothole', hazard: h });
          if (s.condition <= 0) this.fail('Подвеска не выдержала омских дорог');
        }
      } else if (laneDiff < 0.7 && Math.abs(h.z - s.z) < h.len / 2 + 60 && s.slip <= 0) {
        s.slip = 1.5;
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
          : car.kind === 'truck' || car.kind === 'bus' || car.kind === 'paz'
            ? 14
            : car.kind === 'gazelle'
              ? 12
              : 10;
      s.condition = Math.max(0, s.condition - damage);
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
      if (s.delivered >= 16 && s.condition >= 45) stars = 2;
      if (s.delivered >= 21 && s.condition >= 65 && s.timeLeft >= 45 && s.complaintList.length === 0) {
        stars = 3;
      }
    }
    const complaints = s.complaintList.length;
    const score = Math.round(
      s.money +
        s.delivered * 22 +
        s.condition * 9 +
        s.timeLeft * 4 +
        s.perfectStops * 30 +
        s.stopsServed * 12 +
        s.requestsServed * 35 -
        complaints * 18 -
        s.leftBehind * 4 -
        s.requestsFailed * 12,
    );
    const people = s.deliveredList.map((p) => ({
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
      timeLeft: Math.max(0, s.timeLeft),
      runTime: s.runTime,
      stopsServed: s.stopsServed,
      stopsMissed: s.stopsMissed,
      perfectStops: s.perfectStops,
      complaints,
      leftBehind: s.leftBehind,
      requestsServed: s.requestsServed,
      requestsFailed: s.requestsFailed,
      people,
      stars,
      score,
    };
  }
}
