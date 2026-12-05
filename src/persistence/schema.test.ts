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
    expect(b.recentEvents).toEqual([]);
  });
});
