/**
 * Схема локального сейва. Один режим — один рейс, поэтому в сейве только
 * рекорды, настройки и память о недавних событиях.
 *
 * Формат версионируется: любое изменение структуры увеличивает `SAVE_VERSION`
 * и добавляет миграцию в `save.ts`. Читатель обязан пережить битые данные.
 */

export const SAVE_VERSION = 4;
export const SAVE_KEY = 'omsk347.save.v4';
export const LEGACY_KEYS = ['omsk347.save.v3', 'omsk347.save.v2', 'omsk347.save.v1'] as const;

export interface Settings {
  music: boolean;
  sfx: boolean;
  calm: boolean;
  /** Автоматическое решение события по таймеру. Отключено — ждём игрока. */
  eventTimer: boolean;
}

export interface SaveData {
  version: number;
  bestScore: number;
  bestStars: number;
  bestDelivered: number;
  bestMoney: number;
  runs: number;
  wins: number;
  installed: boolean;
  /** Последние события: новые рейсы стараются их не повторять. */
  recentEvents: string[];
  settings: Settings;
}

const DEFAULTS: SaveData = {
  version: SAVE_VERSION,
  bestScore: 0,
  bestStars: 0,
  bestDelivered: 0,
  bestMoney: 0,
  runs: 0,
  wins: 0,
  installed: false,
  recentEvents: [],
  settings: { music: true, sfx: true, calm: false, eventTimer: true },
};

export function freshSave(): SaveData {
  return {
    ...DEFAULTS,
    recentEvents: [],
    settings: { ...DEFAULTS.settings },
  };
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

/** Разобрать объект сейва из любого источника: localStorage или импорта. */
export function parseSave(value: unknown): SaveData {
  const parsed = (value && typeof value === 'object' ? value : {}) as Partial<SaveData> & {
    completed?: unknown;
    endings?: unknown;
    recentEvents?: unknown;
    settings?: Partial<Settings> | null;
  };
  const recent = Array.isArray(parsed.recentEvents)
    ? parsed.recentEvents.filter((id): id is string => typeof id === 'string').slice(-12)
    : [];
  return {
    ...freshSave(),
    version: SAVE_VERSION,
    bestScore: Math.round(clampNumber(parsed.bestScore, 0, 1_000_000_000, 0)),
    bestStars: Math.round(clampNumber(parsed.bestStars, 0, 3, 0)),
    bestDelivered: Math.round(clampNumber(parsed.bestDelivered, 0, 10_000, 0)),
    bestMoney: Math.round(clampNumber(parsed.bestMoney, 0, 100_000_000, 0)),
    runs: Math.round(clampNumber(parsed.runs, 0, 1_000_000, 0)),
    wins: Math.round(clampNumber(parsed.wins, 0, 1_000_000, parsed.completed ? 1 : 0)),
    installed: Boolean(parsed.installed),
    recentEvents: [...new Set(recent)],
    settings: {
      music: parsed.settings?.music !== false,
      sfx: parsed.settings?.sfx !== false,
      calm: parsed.settings?.calm === true,
      eventTimer: parsed.settings?.eventTimer !== false,
    },
  };
}
