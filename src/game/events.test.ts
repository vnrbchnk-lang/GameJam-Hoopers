import { describe, expect, it } from 'vitest';
import { SIDE_EVENTS, eventById, planEvents } from './events';

describe('план событий рейса', () => {
  it('выбирает пять разных событий и укладывается в маршрут', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      const plan = planEvents(seed);
      expect(plan).toHaveLength(5);
      expect(new Set(plan).size).toBe(5);
      for (const id of plan) expect(eventById(id)).toBeTruthy();
    }
  });

  it('держит зазор между карточками и идёт по порядку маршрута', () => {
    for (let seed = 0; seed < 60; seed += 1) {
      const plan = planEvents(seed);
      const positions = plan.map((id) => eventById(id)!.at);
      expect([...positions].sort((a, b) => a - b)).toEqual(positions);
      for (let i = 1; i < positions.length; i += 1) {
        expect(positions[i] - positions[i - 1]).toBeGreaterThanOrEqual(7_000);
      }
    }
  });

  it('детерминирован для seed и старается не повторять прошлые события', () => {
    expect(planEvents(347)).toEqual(planEvents(347));
    const first = planEvents(347);
    const second = planEvents(347, first);
    const repeated = second.filter((id) => first.includes(id));
    expect(repeated.length).toBeLessThanOrEqual(1);
  });

  it('не оставляет пустой план, даже если избегать все события', () => {
    const all = SIDE_EVENTS.map((e) => e.id);
    const plan = planEvents(7, all);
    expect(plan).toHaveLength(5);
  });
});
