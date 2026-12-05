import { describe, expect, it } from 'vitest';
import { SAVE_VERSION, freshSave, parseSave } from './schema';

describe('схема сохранения', () => {
  it('понимает мусор и возвращает безопасные значения по умолчанию', () => {
    for (const junk of [null, 42, 'save', [], { settings: 'bad' }]) {
      const save = parseSave(junk);
      expect(save.version).toBe(SAVE_VERSION);
      expect(save.bestScore).toBe(0);
      expect(save.recentEvents).toEqual([]);
      expect(save.settings.music).toBe(true);
    }
  });

  it('чистит и ограничивает числа, рекорды и список событий', () => {
    const save = parseSave({
      bestScore: -10,
      bestStars: 99,
      bestDelivered: Number.NaN,
      bestMoney: 500.7,
      runs: 2.9,
      wins: 1.8,
      recentEvents: ['tram', 'tram', 7, 'taxi'],
      settings: { music: false },
    });
    expect(save.bestScore).toBe(0);
    expect(save.bestStars).toBe(3);
    expect(save.bestDelivered).toBe(0);
    expect(save.bestMoney).toBe(501);
    expect(save.runs).toBe(3);
    expect(save.wins).toBe(2);
    expect(save.recentEvents).toEqual(['tram', 'taxi']);
    expect(save.settings.music).toBe(false);
    expect(save.settings.sfx).toBe(true);
  });

  it('мигрирует старое поле completed в победы', () => {
    const save = parseSave({ completed: true, bestShiftScore: 9999 });
    expect(save.wins).toBe(1);
    expect(save.bestScore).toBe(0);
  });

  it('сохраняет выключенный таймер события и не верит мусору', () => {
    expect(parseSave({ settings: { eventTimer: false } }).settings.eventTimer).toBe(false);
    expect(parseSave({ settings: { eventTimer: 'no' } }).settings.eventTimer).toBe(true);
    expect(parseSave({ settings: { music: 0 } }).settings.music).toBe(true);
  });

  it('свежий сейв не делит массивы с шаблоном', () => {
    const a = freshSave();
    const b = freshSave();
    a.recentEvents.push('tram');
    a.records.push({
      score: 100,
      stars: 1,
      delivered: 3,
      money: 90,
      condition: 80,
      date: 1,
      seed: 2,
      routeId: 'evening-347',
      headline: 'Тестовый рейс',
      sub: '',
      weather: 'снег',
      people: [],
      decisions: [],
    });
    expect(b.recentEvents).toEqual([]);
    expect(b.records).toEqual([]);
  });

  it('архив рейсов: чистит поля, сортирует по очкам и оставляет пять', () => {
    const save = parseSave({
      records: [
        { score: 120, stars: 2, delivered: 10, money: 500, condition: 70, date: 10, seed: 7 },
        { score: 'bad' },
        null,
        { score: 900, stars: 99, delivered: -4, money: -5, condition: 200, date: 20, seed: 42 },
        { score: 300, stars: 1, delivered: 5, money: 100, condition: 60, date: 30, seed: 8 },
        { score: 50, stars: 1, delivered: 2, money: 10, condition: 10, date: 40, seed: 9 },
        { score: 400, stars: 2, delivered: 6, money: 200, condition: 50, date: 50, seed: 10 },
        { score: 250, stars: 1, delivered: 4, money: 80, condition: 40, date: 60, seed: 11 },
      ],
    });
    expect(save.records).toHaveLength(5);
    expect(save.records.map((r) => r.score)).toEqual([900, 400, 300, 250, 120]);
    expect(save.records[0]).toMatchObject({
      stars: 3,
      delivered: 0,
      money: 0,
      condition: 100,
      seed: 42,
    });
    expect(save.records[4].seed).toBe(7);
  });
});

describe('дневник и подшивка v6', () => {
  it('чистит дневник, маршрут и расширенный архив', () => {
    const save = parseSave({
      version: 5,
      metPassengers: ['nina', 'nina', 42, 'artem'],
      lastRoute: 'night-amur',
      records: [
        {
          score: 300,
          stars: 2,
          delivered: 10,
          money: 500,
          condition: 70,
          date: 10,
          seed: 7,
          routeId: 'night-amur',
          headline: 'Ночной рейс',
          sub: 'Довёз',
          weather: 'метель',
          people: [{ name: 'Иван', story: 'Доехал' }, { name: 3 }],
          decisions: ['Встать следом', 7],
        },
      ],
    });
    expect(save.metPassengers).toEqual(['nina', 'artem']);
    expect(save.lastRoute).toBe('night-amur');
    expect(save.records[0]).toMatchObject({
      routeId: 'night-amur',
      headline: 'Ночной рейс',
      weather: 'метель',
      decisions: ['Встать следом'],
    });
    expect(save.records[0].people).toEqual([{ name: 'Иван', story: 'Доехал' }]);
  });
});
