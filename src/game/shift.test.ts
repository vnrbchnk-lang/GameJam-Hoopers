import { describe, expect, it } from 'vitest';
import {
  ENDING_META,
  RUN_PLANS,
  UPGRADES,
  buyUpgrade,
  completeRun,
  createShift,
  endingFor,
  nextRunOptions,
  nextRunSeed,
  shiftResultPeople,
  shiftTotals,
  upgradeAvailable,
} from './shift';
import type { RunResult } from './types';

function run(overrides: Partial<RunResult> = {}): RunResult {
  return {
    win: true,
    reason: null,
    delivered: 20,
    totalWaiting: 24,
    money: 1000,
    condition: 82,
    reputation: 64,
    timeLeft: 60,
    runTime: 240,
    stopsServed: 6,
    stopsMissed: 0,
    perfectStops: 3,
    complaints: 0,
    leftBehind: 0,
    requestsServed: 1,
    requestsFailed: 0,
    events: [],
    people: [{ name: 'Нина Петровна', kind: 'babushka', story: 'Доехала.', named: true }],
    stars: 2,
    score: 2000,
    ...overrides,
  };
}

describe('shift meta', () => {
  it('starts a shift with a van, wallet and reputation', () => {
    const shift = createShift(347);
    expect(shift.run).toBe(0);
    expect(shift.money).toBeGreaterThan(0);
    expect(shift.condition).toBeGreaterThan(0);
    expect(shift.reputation).toBeGreaterThan(0);
    expect(shift.ended).toBe(false);
    expect(shift.results).toHaveLength(0);
    expect(RUN_PLANS).toHaveLength(3);
  });

  it('carries worn condition into the next run and adds the thermos bonus', () => {
    const shift = createShift(42);
    const first = nextRunOptions(shift);
    expect(first.startCondition).toBe(shift.condition);
    expect(first.startReputation).toBe(shift.reputation);
    expect(first.timeBonus).toBe(RUN_PLANS[0].timeBonus);

    const withThermos = { ...shift, upgrades: ['thermos' as const] };
    expect(nextRunOptions(withThermos).timeBonus).toBe(RUN_PLANS[0].timeBonus + 30);
    const withTires = { ...shift, upgrades: ['tires' as const] };
    expect(nextRunOptions(withTires).damageMul).toBe(0.65);
    expect(nextRunSeed(shift)).not.toBe(nextRunSeed({ ...shift, run: 1 }));
  });

  it('buys repairs and salon care, but not twice or without money', () => {
    const shift = { ...createShift(42), money: 1000 };
    const repaired = buyUpgrade(shift, 'repair');
    expect(repaired).not.toBeNull();
    expect(repaired!.condition).toBe(100);
    expect(repaired!.money).toBe(shift.money - 320);
    // Одно решение за заезд: второй апгрейд в этом же гараже недоступен.
    expect(buyUpgrade(repaired!, 'salon')).toBeNull();

    const salon = buyUpgrade({ ...shift, money: 1000 }, 'salon');
    expect(salon).not.toBeNull();
    expect(salon!.reputation).toBe(shift.reputation + 9);
    expect(upgradeAvailable(salon!, 'salon')).toBe(false);
    expect(buyUpgrade({ ...salon!, purchasedThisGarage: false }, 'salon')).toBeNull();

    const broke = { ...shift, money: 0 };
    for (const upgrade of UPGRADES) {
      expect(buyUpgrade(broke, upgrade.id)).toBeNull();
    }
    // Даже без денег следующий рейс остаётся доступным: softlock невозможен.
    expect(nextRunOptions(broke).startCondition).toBe(broke.condition);
  });

  it('offers an emergency garage debt instead of a softlock', () => {
    const stranded = { ...createShift(42), money: 0, condition: 26 };
    expect(upgradeAvailable(stranded, 'debt')).toBe(true);
    const rescued = buyUpgrade(stranded, 'debt');
    expect(rescued).not.toBeNull();
    expect(rescued!.condition).toBe(35);
    expect(rescued!.reputation).toBe(stranded.reputation - 4);
    expect(rescued!.money).toBe(0);
    expect(buyUpgrade(rescued!, 'repair')).toBeNull();
    // С деньгами и живой машиной долг не предлагается.
    expect(upgradeAvailable(createShift(42), 'debt')).toBe(false);
  });

  it('does not end the shift after the first two successful runs', () => {
    const shift = createShift(42);
    const afterFirst = completeRun(shift, run());
    expect(afterFirst.run).toBe(1);
    expect(afterFirst.ended).toBe(false);
    expect(afterFirst.ending).toBeNull();
    expect(afterFirst.results).toHaveLength(1);

    const afterSecond = completeRun(afterFirst, run({ score: 2100, money: 900 }));
    expect(afterSecond.run).toBe(2);
    expect(afterSecond.ended).toBe(false);
    expect(afterSecond.money).toBe(shift.money + 1900);
  });

  it('ends the shift after three wins and picks a legend ending', () => {
    let shift = createShift(42);
    shift = completeRun(shift, run());
    shift = completeRun(shift, run());
    shift = completeRun(
      shift,
      run({ condition: 88, reputation: 84, money: 1200, stars: 3, score: 2600 }),
    );
    expect(shift.ended).toBe(true);
    expect(shift.run).toBe(3);
    expect(shift.ending).toBe('legend');
    expect(ENDING_META[shift.ending!].title).toContain('Легенда');
    const totals = shiftTotals(shift);
    expect(totals.delivered).toBe(60);
    expect(totals.stars).toBe(2);
    expect(totals.score).toBeGreaterThan(0);
  });

  it('survives one failed run with an emergency repair, but not two', () => {
    let shift = createShift(42);
    shift = completeRun(shift, run());
    shift = completeRun(shift, run({ win: false, reason: 'Подвеска не выдержала', condition: 0 }));
    expect(shift.ended).toBe(false);
    expect(shift.ending).toBeNull();
    expect(shift.run).toBe(2);
    expect(shift.condition).toBe(30);
    expect(shift.reputation).toBeLessThan(64);

    shift = completeRun(shift, run({ win: false, reason: 'Смена закончилась', condition: 12 }));
    expect(shift.ended).toBe(true);
    expect(shift.ending).toBe('failed');
    expect(endingFor(shift)).toBe('failed');
    expect(shift.run).toBe(3);
  });

  it('collects unique passenger stories across runs', () => {
    let shift = createShift(42);
    const nina = run().people[0];
    const artem = { name: 'Артём', kind: 'student' as const, story: 'Успел на пару.', named: true };
    shift = completeRun(shift, run({ people: [nina, artem] }));
    shift = completeRun(shift, run({ people: [nina] }));
    const people = shiftResultPeople(shift, 3);
    expect(people.map((p) => p.name)).toEqual(['Нина Петровна', 'Артём']);
  });
});
