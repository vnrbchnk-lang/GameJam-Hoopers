import { describe, expect, it } from 'vitest';
import { GameModel } from './model';
import { ROUTE, districtAt, totalWaiting } from './route';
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

describe('route', () => {
  it('has a full campaign route', () => {
    expect(ROUTE.stops).toHaveLength(6);
    expect(ROUTE.districts).toHaveLength(3);
    expect(ROUTE.stops[0].at).toBeLessThan(ROUTE.stops[1].at);
    expect(totalWaiting()).toBe(24);
  });

  it('maps districts by distance', () => {
    expect(districtAt(0).id).toBe('center');
    expect(districtAt(70_000).id).toBe('bridge');
    expect(districtAt(110_000).id).toBe('left');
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
    expect(m.state.z).toBe(stop.at);
    step(m, 1.8, 0, true);
    expect(m.state.served[0]).toBe(true);
    expect(m.state.onboard).toBeLessThanOrEqual(ROUTE.capacity);
    expect(m.state.onboard).toBeGreaterThan(0);
    expect(m.state.nextStop).toBe(1);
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
      },
    ];
    m.update(1 / 60, { lane: 0, brake: false });
    expect(m.state.condition).toBeLessThan(100);
    expect(m.state.traffic[0].hit).toBe(true);
    expect(m.state.events.some((e) => e.type === 'collision')).toBe(true);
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

  it('fails when the shift timer runs out', () => {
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
    m.state.onboard = 14;
    m.state.delivered = 8;
    m.state.condition = 90;
    m.state.perfectStops = 5;
    step(m, 2.2, 0, true);
    expect(m.state.phase).toBe('arrived');
    const result = m.getResult();
    expect(result.win).toBe(true);
    expect(result.delivered).toBe(22);
    expect(result.stars).toBeGreaterThanOrEqual(1);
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
