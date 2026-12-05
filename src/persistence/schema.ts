import type { EndingId, ShiftState, UpgradeId } from '../game/shift';

/**
 * Схема локального сейва.
 *
 * Формат версионируется: любое изменение структуры увеличивает `SAVE_VERSION`
 * и добавляет миграцию в `migrations.ts`. Читатель обязан пережить битые данные
 * и не ронять игру — localStorage может содержать что угодно.
 */

export const SAVE_VERSION = 3;
export const SAVE_KEY = 'omsk347.save.v3';
export const LEGACY_KEYS = ['omsk347.save.v2', 'omsk347.save.v1'] as const;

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
  completed: boolean;
  installed: boolean;
  bestShiftScore: number;
  bestShiftStars: number;
  shifts: number;
  /** Собранные концовки смен: legend, steady, survivor, failed. */
  endings: EndingId[];
  /** Незакрытая смена: чекпоинт на старте рейса и после автопарка. */
  activeShift: ShiftState | null;
  settings: Settings;
}

export const UPGRADE_IDS: UpgradeId[] = ['repair', 'tires', 'thermos', 'salon', 'debt'];
export const ENDING_IDS: EndingId[] = ['legend', 'steady', 'survivor', 'failed'];

const DEFAULTS: SaveData = {
  version: SAVE_VERSION,
  bestScore: 0,
  bestStars: 0,
  bestDelivered: 0,
  bestMoney: 0,
  runs: 0,
  completed: false,
  installed: false,
  bestShiftScore: 0,
  bestShiftStars: 0,
  shifts: 0,
  endings: [],
  activeShift: null,
  settings: { music: true, sfx: true, calm: false, eventTimer: true },
};

export function freshSave(): SaveData {
  return {
    ...DEFAULTS,
    endings: [],
    activeShift: null,
    settings: { ...DEFAULTS.settings },
  };
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function validRun(value: unknown): value is ShiftState['results'][number] {
  if (!value || typeof value !== 'object') return false;
  const run = value as Record<string, unknown>;
  return (
    typeof run.win === 'boolean' &&
    typeof run.delivered === 'number' &&
    typeof run.money === 'number' &&
    typeof run.score === 'number'
  );
}

/**
 * Проверяем сохранённую смену перед восстановлением: битый или
 * частичный localStorage не должен ронять игру и терять весь профиль.
 */
export function validShift(value: unknown): ShiftState | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.seed !== 'number' || !Number.isFinite(raw.seed)) return null;
  const results = Array.isArray(raw.results) ? raw.results.filter(validRun) : [];
  const run = Math.min(3, results.length);
  const upgrades = Array.isArray(raw.upgrades)
    ? [...new Set(raw.upgrades.filter((u): u is UpgradeId => UPGRADE_IDS.includes(u as UpgradeId)))]
    : [];
  const ending = ENDING_IDS.includes(raw.ending as EndingId)
    ? (raw.ending as EndingId)
    : null;
  const ended = Boolean(raw.ended) || run >= 3;
  return {
    seed: raw.seed >>> 0,
    run,
    money: clampNumber(raw.money, 0, 1_000_000, 0),
    condition: clampNumber(raw.condition, 0, 100, 60),
    reputation: clampNumber(raw.reputation, 0, 100, 54),
    upgrades,
    results,
    ended,
    ending: ended ? (ending ?? 'survivor') : null,
    purchasedThisGarage: Boolean(raw.purchasedThisGarage),
  };
}

/** Разобрать объект сейва из любого источника: localStorage или импорта. */
export function parseSave(value: unknown): SaveData {
  const parsed = (value && typeof value === 'object' ? value : {}) as Partial<SaveData> & {
    endings?: unknown;
    activeShift?: unknown;
    settings?: Partial<Settings> | null;
  };
  const endings = Array.isArray(parsed.endings)
    ? parsed.endings.filter((e): e is EndingId => ENDING_IDS.includes(e as EndingId))
    : [];
  return {
    ...freshSave(),
    ...parsed,
    version: SAVE_VERSION,
    bestScore: Math.round(clampNumber(parsed.bestScore, 0, 1_000_000_000, 0)),
    bestStars: Math.round(clampNumber(parsed.bestStars, 0, 3, 0)),
    bestDelivered: Math.round(clampNumber(parsed.bestDelivered, 0, 10_000, 0)),
    bestMoney: Math.round(clampNumber(parsed.bestMoney, 0, 100_000_000, 0)),
    runs: Math.round(clampNumber(parsed.runs, 0, 1_000_000, 0)),
    completed: Boolean(parsed.completed),
    installed: Boolean(parsed.installed),
    bestShiftScore: Math.round(clampNumber(parsed.bestShiftScore, 0, 1_000_000_000, 0)),
    bestShiftStars: Math.round(clampNumber(parsed.bestShiftStars, 0, 3, 0)),
    shifts: Math.round(clampNumber(parsed.shifts, 0, 1_000_000, 0)),
    endings: [...new Set(endings)],
    activeShift: validShift(parsed.activeShift),
    settings: {
      music: parsed.settings?.music !== false,
      sfx: parsed.settings?.sfx !== false,
      calm: parsed.settings?.calm === true,
      eventTimer: parsed.settings?.eventTimer !== false,
    },
  };
}
