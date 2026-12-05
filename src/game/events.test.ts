import { describe, expect, it } from 'vitest';
import { SIDE_EVENTS, eventById, planEvents } from './events';

describe('план событий рейса', () => {
  it('всегда содержит якорные события и укладывается в лимит', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      const plan = planEvents(seed, 0);
      expect(plan.length).toBeGreaterThanOrEqual(3);
      expect(plan.length).toBeLessThanOrEqual(5);
      expect(plan).toContain('tram');
      expect(plan).toContain('closure');
      for (const id of plan) expect(eventById(id)).toBeTruthy();
    }
  });

  it('держит зазор между карточками и идёт по порядку маршрута', () => {
    for (let seed = 0; seed < 60; seed += 1) {
      const plan = planEvents(seed, 1);
      const positions = plan.map((id) => eventById(id)!.at);
      expect([...positions].sort((a, b) => a - b)).toEqual(positions);
      for (let i = 1; i < positions.length; i += 1) {
        expect(positions[i] - positions[i - 1]).toBeGreaterThanOrEqual(7_000);
      }
    }
  });

  it('детерминирован для seed и меняется между рейсами смены', () => {
    expect(planEvents(347, 0)).toEqual(planEvents(347, 0));
    const plans = new Set(
      [0, 1, 2].map((run) => planEvents(347, run).join(',')),
    );
    expect(plans.size).toBeGreaterThan(1);
  });

  it('не тянет события, закреплённые за другим рейсом', () => {
    expect(planEvents(12, 0)).not.toContain('rush');
    expect(planEvents(12, 0)).not.toContain('night');
    const hourRush = SIDE_EVENTS.find((e) => e.id === 'rush');
    expect(hourRush?.runs).toEqual([1]);
  });
});
