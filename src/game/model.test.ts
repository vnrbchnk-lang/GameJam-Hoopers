import { describe, expect, it } from 'vitest';
import { GameModel, RED_LIGHT_CLEARANCE } from './model';
import { NIGHT_ROUTE, ROUTE, districtAt, totalWaiting } from './route';
import { weatherForSeed } from './weather';
import { buildRoster } from './passengers';
import { SIDE_EVENTS } from './events';
import type { Passenger } from './types';
import { plural } from '../utils/math';

function model(): GameModel {
  const m = new GameModel(ROUTE, 42);
  m.start();
  return m;
}

function step(m: GameModel, seconds: number, lane = 0, brake = false): void {
  const n = Math.ceil(seconds * 60);
  for (let i = 0; i < n; i += 1) {
    m.update(1 / 60, { lane: i === 0 ? lane : 0, brake });
  }
}

/** Оставить в плане рейса одно событие: тесту не важен случайный выбор. */
function planOnly(m: GameModel, id: string): void {
  m.state.eventPlan = [id];
}

function person(partial: Partial<Passenger> & Pick<Passenger, 'id' | 'name'>): Passenger {
  return {
    kind: 'worker',
    line: 'Реплика',
    thanks: 'Спасибо',
    story: 'История',
    from: 0,
    to: 1,
    named: false,
    ...partial,
  };
}


describe('route', () => {
  it('has a full campaign route', () => {
    expect(ROUTE.stops).toHaveLength(6);
    expect(ROUTE.districts).toHaveLength(3);
    expect(ROUTE.stops[0].at).toBeLessThan(ROUTE.stops[1].at);
    expect(totalWaiting()).toBe(24);
  });

  it('builds the same roster for the same seed and different people for another', () => {
    const a = buildRoster(ROUTE, 42);
    const b = buildRoster(ROUTE, 42);
    const c = buildRoster(ROUTE, 43);
    const names = (roster: Passenger[][]): string => roster.flat().map((p) => `${p.name}:${p.to}`).join('|');
    expect(names(a)).toBe(names(b));
    expect(names(a)).not.toBe(names(c));
    expect(a.flat()).toHaveLength(24);
    expect(a[0].filter((p) => p.named)).toHaveLength(2);
    expect(a[0].every((p) => p.named ? p.from === 0 : true)).toBe(true);
    expect(a.flat().every((p) => p.to > p.from)).toBe(true);
  });

  it('maps districts by distance', () => {
    expect(districtAt(0).id).toBe('center');
    expect(districtAt(70_000).id).toBe('bridge');
    expect(districtAt(110_000).id).toBe('left');
  });

  it('ночной маршрут — полноценный второй вечер', () => {
    expect(NIGHT_ROUTE.stops).toHaveLength(6);
    expect(NIGHT_ROUTE.districts).toHaveLength(3);
    expect(NIGHT_ROUTE.stops[0].name).toBe('Амур');
    expect(NIGHT_ROUTE.stops.at(-1)?.name).toBe('Автопарк');
    expect(NIGHT_ROUTE.sideRequests).toHaveLength(1);
    expect(NIGHT_ROUTE.landmarks.length).toBeGreaterThan(2);
    const total = NIGHT_ROUTE.stops.reduce(
      (sum, stop) => sum + (stop.castCount ?? stop.cast.length) + stop.extra,
      0,
    );
    expect(total).toBe(24);
  });
});

describe('game model', () => {
  it('starts and moves, spawning traffic and hazards', () => {
    const m = model();
    step(m, 6);
    expect(m.state.phase).toBe('driving');
    expect(m.state.z).toBeGreaterThan(1000);
    expect(m.state.speed).toBeGreaterThan(0);
    expect(m.state.traffic.length).toBeGreaterThan(0);
    expect(m.state.hazards.length).toBeGreaterThan(0);
    expect(Number.isFinite(m.state.z)).toBe(true);
  });

  it('boards passengers when slow in the near lane', () => {
    const m = model();
    const stop = ROUTE.stops[0];
    m.state.z = stop.at - 100;
    m.state.speed = 10;
    m.state.lane = 2;
    m.state.laneFloat = 2;
    m.state.laneTarget = 2;
    m.update(1 / 60, { lane: 0, brake: true });
    expect(m.state.phase).toBe('boarding');
    expect(m.state.z).toBeLessThan(stop.at);
    expect(m.state.z).toBeGreaterThan(stop.at - 120);
    step(m, 1.8, 0, true);
    expect(Math.abs(m.state.z - stop.at)).toBeLessThan(60);
    expect(m.state.served[0]).toBe(true);
    expect(m.state.onboard).toBeLessThanOrEqual(ROUTE.capacity);
    expect(m.state.onboard).toBeGreaterThan(0);
    expect(m.state.onboardList).toHaveLength(m.state.onboard);
    expect(m.state.onboardList.some((p) => p.named)).toBe(true);
    expect(m.state.queues[0]).toHaveLength(0);
    expect(m.state.nextStop).toBe(1);
  });

  it('accelerates again after braking to a full stop', () => {
    const m = model();
    m.state.z = 10_000;
    m.state.speed = 5;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    m.state.laneTarget = 1;
    step(m, 0.5, 0, true);
    expect(m.state.speed).toBe(0);
    const z = m.state.z;
    step(m, 1, 0, false);
    expect(m.state.speed).toBeGreaterThan(10);
    expect(m.state.z).toBeGreaterThan(z + 100);
  });

  it('changes lanes smoothly instead of snapping', () => {
    const m = model();
    expect(m.state.laneFloat).toBe(1);
    m.update(1 / 60, { lane: -1, brake: false });
    const first = m.state.laneFloat;
    expect(first).toBeLessThan(1);
    expect(first).toBeGreaterThan(0.8);
    step(m, 0.12);
    const middle = m.state.laneFloat;
    expect(middle).toBeLessThan(first);
    expect(middle).toBeGreaterThan(0.2);
    step(m, 0.5);
    expect(m.state.laneFloat).toBeLessThan(0.03);
    expect(m.state.laneTarget).toBe(0);
  });

  it('starts boarding even if the player stopped early in the stop zone', () => {
    const m = model();
    const stop = ROUTE.stops[0];
    m.state.z = stop.at - 1100;
    m.state.speed = 0;
    m.state.lane = 2;
    m.state.laneFloat = 2;
    m.state.laneTarget = 2;
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.phase).toBe('boarding');
    step(m, 1.8, 0, false);
    expect(m.state.served[0]).toBe(true);
  });

  it('rolls up to the stop instead of teleporting', () => {
    const m = model();
    const stop = ROUTE.stops[0];
    m.state.z = stop.at - 900;
    m.state.speed = 20;
    m.state.lane = 2;
    m.state.laneFloat = 2;
    m.state.laneTarget = 2;
    m.update(1 / 60, { lane: 0, brake: true });
    expect(m.state.phase).toBe('boarding');
    const start = m.state.z;
    step(m, 0.15, 0, true);
    expect(m.state.z).toBeGreaterThan(start);
    expect(m.state.z).toBeLessThan(stop.at);
    step(m, 0.5, 0, true);
    expect(m.state.z).toBe(stop.at);
  });

  it('lets passengers off at their own stop and charges the fare', () => {
    const m = model();
    const drop = person({ id: 'test-drop', name: 'Тестовый пассажир', from: 0, to: 1 });
    const stay = person({ id: 'test-stay', name: 'Остаётся', from: 1, to: 3 });
    m.state.onboardList = [drop, stay];
    m.state.onboard = 2;
    m.state.money = 0;
    m.state.combo = 2;
    m.state.served = [true, false, false, false, false, false];
    m.state.nextStop = 1;
    // Вторая остановка: сначала выходит drop, затем садится очередь.
    m.state.z = ROUTE.stops[1].at - 100;
    m.state.speed = 10;
    m.state.lane = 2;
    m.state.laneFloat = 2;
    m.state.laneTarget = 2;
    m.update(1 / 60, { lane: 0, brake: true });
    step(m, 1.8, 0, true);
    expect(m.state.delivered).toBe(1);
    expect(m.state.onboardList.some((p) => p.id === 'test-drop')).toBe(false);
    expect(m.state.onboardList.some((p) => p.id === 'test-stay')).toBe(true);
    expect(m.state.money).toBeGreaterThanOrEqual(ROUTE.fare);
  });

  it('leaves people behind when the salon is full', () => {
    const m = model();
    m.state.onboardList = Array.from({ length: ROUTE.capacity }, (_, i) =>
      person({ id: `full-${i}`, name: `Полный ${i}`, from: 1, to: 2 }),
    );
    m.state.onboard = ROUTE.capacity;
    m.state.z = ROUTE.stops[0].at - 100;
    m.state.speed = 10;
    m.state.lane = 2;
    m.state.laneFloat = 2;
    m.state.laneTarget = 2;
    m.update(1 / 60, { lane: 0, brake: true });
    step(m, 1.8, 0, true);
    expect(m.state.onboard).toBe(ROUTE.capacity);
    expect(m.state.leftBehind).toBeGreaterThan(0);
  });

  it('files a complaint when a passenger is carried past their stop', () => {
    const m = model();
    m.state.onboardList = [person({ id: 'late', name: 'Опоздавший', from: 0, to: 0 })];
    m.state.onboard = 1;
    m.state.z = ROUTE.stops[0].at + 1400;
    m.state.speed = 60;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.missed[0]).toBe(true);
    expect(m.state.onboard).toBe(0);
    expect(m.state.complaintList.map((p) => p.id)).toContain('late');
    expect(m.state.events.some((e) => e.type === 'complaint')).toBe(true);
  });

  it('asks to stop at the kiosk when a named passenger is onboard', () => {
    const m = model();
    m.state.served = [true, true, true, false, false, false];
    m.state.nextStop = 3;
    m.state.onboardList = [
      person({ id: 'nina-test', name: 'Нина', from: 0, to: 4, named: true, kind: 'babushka' }),
    ];
    m.state.onboard = 1;
    m.state.z = 59_000;
    m.state.speed = 40;
    m.state.traffic = [];
    m.state.hazards = [];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.sideRequest?.status).toBe('announced');
    expect(m.state.events.some((e) => e.type === 'request')).toBe(true);
  });

  it('rewards a stop at the kiosk and penalises driving past', () => {
    const m = model();
    m.state.served = [true, true, true, false, false, false];
    m.state.nextStop = 3;
    m.state.sideRequest = {
      id: 'kiosk',
      passengerId: 'nina-test',
      passengerName: 'Нина',
      z: 63_000,
      status: 'announced',
    };
    m.state.z = 63_000;
    m.state.speed = 10;
    m.state.lane = 2;
    m.state.laneFloat = 2;
    m.state.money = 0;
    m.state.traffic = [];
    m.state.hazards = [];
    m.update(1 / 60, { lane: 0, brake: true });
    expect(m.state.sideRequest.status).toBe('done');
    expect(m.state.requestsServed).toBe(1);
    expect(m.state.money).toBeGreaterThanOrEqual(60);

    const n = model();
    n.state.served = [true, true, true, false, false, false];
    n.state.nextStop = 3;
    n.state.sideRequest = {
      id: 'kiosk',
      passengerId: 'nina-test',
      passengerName: 'Нина',
      z: 63_000,
      status: 'announced',
    };
    n.state.z = 64_300;
    n.state.speed = 50;
    n.state.traffic = [];
    n.state.hazards = [];
    n.update(1 / 60, { lane: 0, brake: false });
    expect(n.state.sideRequest.status).toBe('failed');
    expect(n.state.requestsFailed).toBe(1);
  });

  it('marks a stop missed and points to the next one', () => {
    const m = model();
    const stop = ROUTE.stops[0];
    m.state.z = stop.at + 1400;
    m.state.speed = 60;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.missed[0]).toBe(true);
    expect(m.state.nextStop).toBe(1);
    expect(m.state.events.some((e) => e.type === 'miss')).toBe(true);
  });

  it('штрафует за красный, только когда маршрутка полностью прошла зебру', () => {
    const red = model();
    red.state.eventPlan = [];
    red.state.traffic = [];
    red.state.hazards = [];
    red.state.money = 400;
    red.state.z = 34_100;
    red.state.speed = 0;
    red.state.lane = 1;
    red.state.laneFloat = 1;
    const redLight = red.state.trafficLights.find((l) => l.id === 'luby');
    expect(redLight).toBeTruthy();
    if (redLight) {
      redLight.phase = 'red';
      redLight.left = 4;
    }
    // Стоим на зебре: это ещё не «проехал на красный».
    red.update(1 / 60, { lane: 0, brake: false });
    expect(red.state.money).toBe(400);
    expect(red.state.condition).toBe(100);
    expect(red.state.events.some((e) => e.type === 'redLight')).toBe(false);

    // Полностью переехали переход на красный — вот теперь штраф.
    red.state.z = 34_000 + RED_LIGHT_CLEARANCE - 3;
    red.state.speed = 40;
    red.update(1 / 60, { lane: 0, brake: false });
    expect(red.state.z).toBeGreaterThan(34_000 + RED_LIGHT_CLEARANCE);
    expect(red.state.condition).toBe(98);
    expect(red.state.money).toBe(300);
    const redEvent = red.state.events.find((e) => e.type === 'redLight');
    expect(redEvent).toBeTruthy();
    if (redEvent?.type === 'redLight') expect(redEvent.fine).toBe(100);

    const green = model();
    green.state.eventPlan = [];
    green.state.traffic = [];
    green.state.hazards = [];
    green.state.z = 34_000 + RED_LIGHT_CLEARANCE - 3;
    green.state.speed = 40;
    green.state.lane = 1;
    green.state.laneFloat = 1;
    const greenLight = green.state.trafficLights.find((l) => l.id === 'luby');
    if (greenLight) {
      greenLight.phase = 'green';
      greenLight.left = 4;
    }
    const greenBefore = green.state.condition;
    green.update(1 / 60, { lane: 0, brake: false });
    expect(green.state.condition).toBe(greenBefore);
    expect(green.state.events.some((e) => e.type === 'redLight')).toBe(false);
  });

  it('ставит поток перед красным светофором', () => {
    const m = model();
    m.state.eventPlan = [];
    m.state.z = 33_000;
    m.state.speed = 0;
    m.state.lane = 0;
    m.state.laneFloat = 0;
    m.state.laneTarget = 0;
    m.state.traffic = [
      {
        id: 1,
        lane: 1,
        laneFrom: 1,
        laneTo: 1,
        laneT: 1,
        z: 33_100,
        speed: 50,
        kind: 'car',
        color: 0,
        len: 190,
        height: 80,
        hit: false,
        blink: 0,
        laneChangeIn: 9,
        wobble: 0,
        honkCooldown: 0,
      },
    ];
    const light = m.state.trafficLights.find((l) => l.id === 'luby');
    if (light) {
      light.phase = 'red';
      light.left = 3;
    }
    step(m, 1.5);
    const car = m.state.traffic.find((c) => c.id === 1);
    expect(car).toBeTruthy();
    expect(car?.z).toBeLessThanOrEqual(33_800);
    expect(car?.z).toBeGreaterThan(33_700);
  });

  it('держит интервал и не пускает вторую машину на красный', () => {
    const m = model();
    m.state.eventPlan = [];
    m.state.z = 33_000;
    m.state.speed = 0;
    m.state.lane = 0;
    m.state.laneFloat = 0;
    m.state.laneTarget = 0;
    const trafficCar = (id: number, z: number) => ({
      id,
      lane: 1,
      laneFrom: 1,
      laneTo: 1,
      laneT: 1,
      z,
      speed: 50,
      kind: 'car' as const,
      color: 0,
      len: 190,
      height: 80,
      hit: false,
      blink: 0,
      laneChangeIn: 9,
      wobble: 0,
      honkCooldown: 0,
    });
    m.state.traffic = [trafficCar(9001, 33_800), trafficCar(9002, 33_600)];
    const light = m.state.trafficLights.find((l) => l.id === 'luby');
    if (light) {
      light.phase = 'red';
      light.left = 3;
    }
    step(m, 1.5);
    const cars = m.state.traffic
      .filter((car) => car.id === 9001 || car.id === 9002)
      .sort((a, b) => b.z - a.z);
    expect(cars).toHaveLength(2);
    expect(cars[0].z).toBeLessThan(34_000);
    expect(cars[1].z).toBeLessThan(cars[0].z);
    expect(cars[0].z - cars[1].z).toBeGreaterThan(150);
  });

  it('ведёт хвост за лидером без дёрганья', () => {
    const m = model();
    m.state.eventPlan = [];
    m.state.traffic = [];
    m.state.hazards = [];
    m.state.z = 8_000;
    m.state.speed = 0;
    m.state.lane = 0;
    m.state.laneFloat = 0;
    m.state.laneTarget = 0;
    const trafficCar = (id: number, z: number, speed: number) => ({
      id,
      lane: 1,
      laneFrom: 1,
      laneTo: 1,
      laneT: 1,
      z,
      speed,
      kind: 'car' as const,
      color: 0,
      len: 190,
      height: 80,
      hit: false,
      blink: 0,
      laneChangeIn: 99,
      wobble: 0,
      honkCooldown: 0,
    });
    m.state.traffic = [trafficCar(9301, 10_500, 40), trafficCar(9302, 10_200, 50)];
    let last = 10_200;
    let stalls = 0;
    for (let i = 0; i < 180; i += 1) {
      m.update(1 / 60, { lane: 0, brake: false });
      const rear = m.state.traffic.find((car) => car.id === 9302);
      if (!rear) break;
      if (rear.z === last) stalls += 1;
      last = rear.z;
    }
    // Хвост может стоять только на красном; на свободной дороге он едет
    // каждый кадр, а не прыгает «шаг — стоп — шаг».
    expect(stalls).toBeLessThan(3);
  });

  it('не гасит светофор и очередь после проезда игрока', () => {
    const m = model();
    m.state.eventPlan = [];
    m.state.traffic = [];
    m.state.hazards = [];
    m.state.z = 34_000 + RED_LIGHT_CLEARANCE - 1;
    m.state.speed = 30;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    const light = m.state.trafficLights.find((l) => l.id === 'luby');
    if (light) {
      light.phase = 'red';
      light.left = 4;
    }
    m.update(1 / 60, { lane: 0, brake: false });
    expect(light?.playerPassed).toBe(true);
    expect(light?.phase).toBe('red');
    step(m, 0.5);
    expect(light?.left).toBeLessThan(4);
  });

  it('damages the van on a collision', () => {
    const m = model();
    m.state.z = 10_000;
    m.state.speed = 60;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    m.state.traffic = [
      {
        id: 1,
        lane: 1,
        laneFrom: 1,
        laneTo: 1,
        laneT: 1,
        z: m.state.z + 40,
        speed: 0,
        kind: 'car',
        color: 0,
        len: 190,
        height: 80,
        hit: false,
        blink: 0,
        laneChangeIn: 9,
        wobble: 0,
        honkCooldown: 0,
      },
    ];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.condition).toBeLessThan(100);
    expect(m.state.traffic[0].hit).toBe(true);
    expect(m.state.events.some((e) => e.type === 'collision')).toBe(true);
  });

  it('honks when closing on a car in the same lane, then waits', () => {
    const m = model();
    m.state.eventPlan = [];
    m.state.z = 10_000;
    m.state.speed = 60;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    m.state.traffic = [
      {
        id: 1,
        lane: 1,
        laneFrom: 1,
        laneTo: 1,
        laneT: 1,
        z: m.state.z + 800,
        speed: 30,
        kind: 'car',
        color: 0,
        len: 190,
        height: 80,
        hit: false,
        blink: 0,
        laneChangeIn: 9,
        wobble: 0,
        honkCooldown: 0,
      },
    ];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.events.some((e) => e.type === 'honk')).toBe(true);
    m.state.events = [];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.events.some((e) => e.type === 'honk')).toBe(false);
  });

  it('takes damage from a pothole', () => {
    const m = model();
    m.state.z = 20_000;
    m.state.speed = 50;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    m.state.hazards = [
      { id: 1, kind: 'pothole', lane: 1, z: m.state.z + 10, len: 90, hit: false, seed: 1 },
    ];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.condition).toBe(96);
    expect(m.state.events.some((e) => e.type === 'pothole')).toBe(true);
  });

  it('damages the van on roadworks cones', () => {
    const m = model();
    m.state.z = 88_500;
    m.state.speed = 50;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    m.state.hazards = [
      { id: 1, kind: 'cones', lane: 1, z: m.state.z + 10, len: 800, hit: false, seed: 347 },
    ];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.condition).toBe(92);
    expect(m.state.events.some((e) => e.type === 'cones')).toBe(true);
  });

  it('fails when the van is wrecked', () => {
    const m = model();
    m.state.condition = 4;
    m.state.z = 20_000;
    m.state.speed = 50;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    m.state.hazards = [
      { id: 1, kind: 'pothole', lane: 1, z: m.state.z + 10, len: 90, hit: false, seed: 1 },
    ];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.phase).toBe('failed');
    expect(m.getResult().win).toBe(false);
  });

  it('fails when the run timer runs out', () => {
    const m = model();
    m.state.timeLeft = 0.005;
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.phase).toBe('failed');
  });

  it('arrives at the final stop and scores a win', () => {
    const m = model();
    const final = ROUTE.stops[ROUTE.stops.length - 1];
    m.state.served = [true, true, true, true, true, false];
    m.state.nextStop = 5;
    m.state.z = final.at - 100;
    m.state.speed = 10;
    m.state.lane = 2;
    m.state.laneFloat = 2;
    m.state.laneTarget = 2;
    m.state.onboardList = [person({ id: 'final-one', name: 'До конечной', from: 0, to: 5 })];
    m.state.onboard = 1;
    m.state.delivered = 8;
    m.state.condition = 90;
    m.state.perfectStops = 5;
    step(m, 2.2, 0, true);
    expect(m.state.phase).toBe('arrived');
    const result = m.getResult();
    expect(result.win).toBe(true);
    expect(result.delivered).toBe(9);
    expect(result.people.map((p) => p.name)).toContain('До конечной');
    expect(result.stars).toBeGreaterThanOrEqual(1);
  });

  it('can deliver the whole route when every stop is served', () => {
    const m = model();
    m.state.traffic = [];
    m.state.hazards = [];
    for (let i = 0; i < ROUTE.stops.length; i += 1) {
      const stop = ROUTE.stops[i];
      m.state.served = m.state.served.map((v, idx) => (idx < i ? true : v));
      m.state.nextStop = i;
      m.state.z = stop.at - 100;
      m.state.speed = 10;
      m.state.lane = 2;
      m.state.laneFloat = 2;
      m.state.laneTarget = 2;
      m.update(1 / 60, { lane: 0, brake: true });
      step(m, 1.9, 0, true);
      m.state.traffic = [];
      m.state.hazards = [];
    }
    expect(m.state.phase).toBe('arrived');
    const result = m.getResult();
    expect(result.delivered).toBe(24);
    expect(result.complaints).toBe(0);
    expect(result.leftBehind).toBe(0);
    expect(result.stars).toBe(3);
  });

  it('stops the run at a road event and applies the calm choice', () => {
    const m = model();
    planOnly(m, 'tram');
    const tram = SIDE_EVENTS.find((e) => e.id === 'tram');
    expect(tram).toBeTruthy();
    m.state.z = tram?.at ?? 24_000;
    m.state.speed = 50;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    m.state.traffic = [];
    m.state.hazards = [];
    const beforeTime = m.state.timeLeft;
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.phase).toBe('event');
    expect(m.state.pendingEvent?.defId).toBe('tram');
    expect(m.state.pendingEvent?.choices).toHaveLength(2);
    const events = m.resolveEvent(0);
    expect(events.some((e) => e.type === 'eventResult')).toBe(true);
    expect(m.state.phase).toBe('driving');
    expect(m.state.pendingEvent).toBeNull();
    expect(m.state.doneEvents).toContain('tram');
    expect(m.state.timeLeft).toBeLessThan(beforeTime);
    expect(m.state.condition).toBe(100);
  });

  it('auto-resolves an ignored event with the calm choice', () => {
    const m = model();
    planOnly(m, 'tram');
    const tram = SIDE_EVENTS.find((e) => e.id === 'tram');
    m.state.z = tram?.at ?? 24_000;
    m.state.speed = 50;
    m.state.traffic = [];
    m.state.hazards = [];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.phase).toBe('event');
    step(m, 12.2);
    expect(m.state.pendingEvent).toBeNull();
    expect(m.state.doneEvents).toContain('tram');
    expect(m.state.phase === 'driving' || m.state.phase === 'failed').toBe(true);
  });

  it('keeps the event card open without a timer when accessibility mode is on', () => {
    const m = new GameModel(ROUTE, 42, { eventDecisionTime: 0 });
    m.start();
    planOnly(m, 'tram');
    const tram = SIDE_EVENTS.find((e) => e.id === 'tram');
    m.state.z = tram?.at ?? 24_000;
    m.state.speed = 50;
    m.state.traffic = [];
    m.state.hazards = [];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.phase).toBe('event');
    expect(m.state.pendingEvent?.duration).toBe(0);
    step(m, 30);
    expect(m.state.phase).toBe('event');
    expect(m.state.pendingEvent?.defId).toBe('tram');
  });

  it('charges condition and combo for the risky event choice', () => {
    const m = model();
    planOnly(m, 'closure');
    const closure = SIDE_EVENTS.find((e) => e.id === 'closure');
    m.state.z = closure?.at ?? 33_500;
    m.state.speed = 50;
    m.state.combo = 3;
    m.state.cleanTime = 50;
    m.state.traffic = [];
    m.state.hazards = [];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.phase).toBe('event');
    const before = m.state.condition;
    m.resolveEvent(1);
    expect(m.state.condition).toBe(before - 9);
    expect(m.state.combo).toBe(1);
  });

  it('applies run options: worn van, time bonus and reputation', () => {
    const m = new GameModel(ROUTE, 42, {
      startCondition: 52,
      startMoney: 120,
      startReputation: 71,
      timeBonus: -30,
      events: false,
      damageMul: 0.5,
    });
    m.start();
    expect(m.state.condition).toBe(52);
    expect(m.state.money).toBe(120);
    expect(m.state.reputation).toBe(71);
    expect(m.state.timeLeft).toBe(ROUTE.duration - 30);
    expect(m.runDuration).toBe(ROUTE.duration - 30);
    m.state.z = 20_000;
    m.state.speed = 50;
    m.state.lane = 1;
    m.state.laneFloat = 1;
    m.state.hazards = [
      { id: 1, kind: 'pothole', lane: 1, z: m.state.z + 10, len: 90, hit: false, seed: 1 },
    ];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.condition).toBe(50);
  });

  it('finishes a full route with calm choices at every event', () => {
    const m = model();
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 360; i += 1) {
      const s = m.state;
      if (s.phase === 'arrived' || s.phase === 'failed') break;
      if (s.pendingEvent) {
        m.resolveEvent(0, true);
        continue;
      }
      // Проверяем бюджет времени и событий, а не мастерство бота:
      // убираем случайный трафик и ямы из этого прогона.
      s.traffic = [];
      s.hazards = [];
      const stop = ROUTE.stops[Math.min(s.nextStop, ROUTE.stops.length - 1)];
      const dist = stop.at - s.z;
      let lane = 0;
      let brake = false;
      if (dist < 7000 && dist > -400) {
        if (s.laneFloat < 1.92) lane = 1;
        if (dist < 3600 && s.speed > 24) brake = true;
        if (dist < 1000) brake = true;
      }
      m.update(dt, { lane, brake });
    }
    const result = m.getResult();
    expect(m.state.phase).toBe('arrived');
    expect(result.win).toBe(true);
    expect(result.complaints).toBe(0);
    expect(result.delivered).toBeGreaterThan(20);
    expect(result.timeLeft).toBeGreaterThan(30);
  });

  it('never produces NaN during a long simulation', () => {
    const m = model();
    for (let i = 0; i < 3600; i += 1) {
      const lane = i % 240 === 0 ? (i % 3) - 1 : 0;
      m.update(1 / 60, { lane, brake: i % 900 > 880 });
    }
    const s = m.state;
    expect(Number.isFinite(s.z)).toBe(true);
    expect(Number.isFinite(s.speed)).toBe(true);
    expect(Number.isFinite(s.laneFloat)).toBe(true);
    expect(Number.isFinite(s.condition)).toBe(true);
  });
});

describe('plural', () => {
  it('declines Russian nouns', () => {
    expect(plural(1, ['пассажир', 'пассажира', 'пассажиров'])).toBe('пассажир');
    expect(plural(2, ['пассажир', 'пассажира', 'пассажиров'])).toBe('пассажира');
    expect(plural(5, ['пассажир', 'пассажира', 'пассажиров'])).toBe('пассажиров');
    expect(plural(21, ['пассажир', 'пассажира', 'пассажиров'])).toBe('пассажир');
    expect(plural(11, ['пассажир', 'пассажира', 'пассажиров'])).toBe('пассажиров');
  });
});

describe('погода и просьбы', () => {
  it('выбирает погоду детерминированно и принимает её в модель', () => {
    expect(weatherForSeed(347)).toBe(weatherForSeed(347));
    const m = new GameModel(ROUTE, 42, { weather: 'ice' });
    expect(m.state.weather).toBe('ice');
    expect(m.weatherLabel()).toContain('гололёд');
  });

  it('поднимает просьбу на ночном рынке и платит чаевые', () => {
    const m = new GameModel(NIGHT_ROUTE, 42, { events: false });
    m.start();
    m.state.onboardList = [person({ id: 'market-guest', name: 'Рынок', from: 0, to: 4 })];
    m.state.onboard = 1;
    m.state.z = 106_000;
    m.state.speed = 40;
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.sideRequest?.id).toBe('market');
    m.state.z = 110_000;
    m.state.speed = 10;
    m.state.lane = 2;
    m.state.laneFloat = 2;
    m.state.laneTarget = 2;
    m.update(1 / 60, { lane: 0, brake: true });
    expect(m.state.sideRequest?.status).toBe('done');
    expect(m.state.requestsServed).toBe(1);
    expect(m.state.money).toBeGreaterThanOrEqual(70);
  });
});

describe('последствия событий', () => {
  it('ставит флаг выбора и открывает позднюю цепочку', () => {
    const m = model();
    m.state.eventPlan = ['candy', 'nina-kiosk'];
    m.state.onboardList = [
      person({ id: 'chain', name: 'Цепочка', from: 0, to: 3 }),
      person({ id: 'chain-2', name: 'Второй', from: 0, to: 4 }),
    ];
    m.state.onboard = 2;
    m.state.z = 20_000;
    m.state.speed = 40;
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.pendingEvent?.defId).toBe('candy');
    m.resolveEvent(0);
    expect(m.state.flags).toContain('nina_friend');

    m.state.z = 119_000;
    m.state.speed = 40;
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.pendingEvent?.defId).toBe('nina-kiosk');
  });

  it('не запускает событие, если репутация ниже порога', () => {
    const m = model();
    m.state.eventPlan = ['regulars'];
    m.state.reputation = 20;
    m.state.z = 44_000;
    m.state.speed = 40;
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.pendingEvent).toBeNull();
    expect(m.state.doneEvents).toContain('regulars');
  });
});

describe('итоговая арифметика', () => {
  it('не показывает дробные очки в разбивке', () => {
    const m = model();
    m.state.phase = 'arrived';
    m.state.timeLeft = 230.7399999;
    m.state.condition = 84.35;
    m.state.reputation = 81.7;
    const result = m.getResult();
    expect(result.scoreParts.every((part) => Number.isInteger(part.value))).toBe(true);
    expect(result.score).toBe(
      result.scoreParts.reduce((sum, part) => sum + part.value, 0),
    );
  });
});
