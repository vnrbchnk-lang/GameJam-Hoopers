import { describe, expect, it } from 'vitest';
import { ENDING_IDS, SAVE_VERSION, freshSave, parseSave, validShift } from './schema';

describe('схема сохранения', () => {
  it('понимает мусор и возвращает безопасные значения по умолчанию', () => {
    for (const junk of [null, 42, 'save', [], { settings: 'bad' }]) {
      const save = parseSave(junk);
      expect(save.version).toBe(SAVE_VERSION);
      expect(save.bestScore).toBe(0);
      expect(save.endings).toEqual([]);
      expect(save.activeShift).toBeNull();
      expect(save.settings.music).toBe(true);
    }
  });

  it('чистит и ограничивает числа, неизвестные концовки и улучшения', () => {
    const save = parseSave({
      bestScore: -10,
      bestStars: 99,
      bestDelivered: Number.NaN,
      runs: 2.9,
      endings: ['legend', 'nonsense', 'legend', 7],
      settings: { music: false },
      activeShift: {
        seed: 11,
        money: -5,
        condition: 500,
        reputation: -2,
        upgrades: ['tires', 'hack', 'tires'],
        results: [{ win: true }, null, { win: false, delivered: 3, money: 10, score: 50 }],
        ended: false,
      },
    });
    expect(save.bestScore).toBe(0);
    expect(save.bestStars).toBe(3);
    expect(save.bestDelivered).toBe(0);
    expect(save.runs).toBe(3);
    expect(save.endings).toEqual(['legend']);
    expect(save.settings.music).toBe(false);
    expect(save.settings.sfx).toBe(true);
    expect(save.activeShift?.money).toBe(0);
    expect(save.activeShift?.condition).toBe(100);
    expect(save.activeShift?.reputation).toBe(0);
    expect(save.activeShift?.upgrades).toEqual(['tires']);
    expect(save.activeShift?.results).toHaveLength(1);
  });

  it('сохраняет выключенный таймер события и не верит мусору', () => {
    expect(parseSave({ settings: { eventTimer: false } }).settings.eventTimer).toBe(false);
    expect(parseSave({ settings: { eventTimer: 'no' } }).settings.eventTimer).toBe(true);
    expect(parseSave({ settings: { music: 0 } }).settings.music).toBe(true);
  });

  it('не восстанавливает смену без seed', () => {
    expect(validShift({ money: 100 })).toBeNull();
    expect(validShift('shift')).toBeNull();
  });

  it('каждая известная концовка остаётся в списке', () => {
    const save = parseSave({ endings: [...ENDING_IDS, 'failed', 'failed'] });
    expect(save.endings).toEqual(ENDING_IDS);
  });

  it('свежий сейв не делит массивы с шаблоном', () => {
    const a = freshSave();
    const b = freshSave();
    a.endings.push('legend');
    expect(b.endings).toEqual([]);
  });
});
