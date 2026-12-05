/**
 * Схема локального сейва. Один режим — один рейс, поэтому в сейве только
 * рекорды, настройки и память о недавних событиях.
 *
 * Формат версионируется: любое изменение структуры увеличивает `SAVE_VERSION`
 * и добавляет миграцию в `save.ts`. Читатель обязан пережить битые данные.
 */

export const SAVE_VERSION = 5;
export const SAVE_KEY = 'omsk347.save.v5';
export const LEGACY_KEYS = [
  'omsk347.save.v4',
  'omsk347.save.v3',
  'omsk347.save.v2',
  'omsk347.save.v1',
] as const;

/** Сколько лучших рейсов хранит архив автопарка. */
export const MAX_RECORDS = 5;

export interface Settings {
  music: boolean;
  sfx: boolean;
  calm: boolean;
  /** Автоматическое решение события по таймеру. Отключено — ждём игрока. */
  eventTimer: boolean;
}

/** Один удавшийся рейс в локальном архиве. */
export interface RunRecord {
  score: number;
  stars: number;
  delivered: number;
  money: number;
  condition: number;
  /** Метка времени завершения рейса. */
  date: number;
  /** Seed рейса: кнопка ↻ повторяет тот же вечер. */
  seed: number;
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
  /** Пять лучших рейсов: очки, звёзды, пассажиры и seed. */
  records: RunRecord[];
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
  records: [],
  settings: { music: true, sfx: true, calm: false, eventTimer: true },
};

export function freshSave(): SaveData {
  return {
    ...DEFAULTS,
    recentEvents: [],
    records: [],
    settings: { ...DEFAULTS.settings },
  };
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

/** Архив переживает мусор, битые поля и чужие версии. */
function parseRecords(value: unknown): RunRecord[] {
  if (!Array.isArray(value)) return [];
  const rows: RunRecord[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Partial<RunRecord>;
    if (typeof record.score !== 'number' || !Number.isFinite(record.score)) continue;
    rows.push({
      score: Math.round(clampNumber(record.score, 0, 1_000_000_000, 0)),
      stars: Math.round(clampNumber(record.stars, 0, 3, 0)),
      delivered: Math.round(clampNumber(record.delivered, 0, 10_000, 0)),
      money: Math.round(clampNumber(record.money, 0, 100_000_000, 0)),
      condition: Math.round(clampNumber(record.condition, 0, 100, 0)),
      date: Math.round(clampNumber(record.date, 0, 9_999_999_999_999, 0)),
      seed: Math.round(clampNumber(record.seed, 0, 0xffff_ffff, 0)) >>> 0,
    });
  }
  return rows
    .sort((a, b) => b.score - a.score || b.date - a.date)
    .slice(0, MAX_RECORDS);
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
    records: parseRecords(parsed.records),
    settings: {
      music: parsed.settings?.music !== false,
      sfx: parsed.settings?.sfx !== false,
      calm: parsed.settings?.calm === true,
      eventTimer: parsed.settings?.eventTimer !== false,
    },
  };
}
