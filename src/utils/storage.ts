import type { EndingId, ShiftState, UpgradeId } from '../game/shift';

export interface Settings {
  music: boolean;
  sfx: boolean;
  calm: boolean;
}

export interface SaveData {
  version: 3;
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
  endings: string[];
  /** Незакрытая смена: чекпоинт на старте рейса и после автопарка. */
  activeShift: ShiftState | null;
  settings: Settings;
}

const KEY = 'omsk347.save.v3';
const KEY_V2 = 'omsk347.save.v2';
const KEY_V1 = 'omsk347.save.v1';

const UPGRADE_IDS: UpgradeId[] = ['repair', 'tires', 'thermos', 'salon', 'debt'];
const ENDING_IDS: EndingId[] = ['legend', 'steady', 'survivor', 'failed'];

const DEFAULTS: SaveData = {
  version: 3,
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
  settings: { music: true, sfx: true, calm: false },
};

function storage(): Storage | null {
  try {
    const s = window.localStorage;
    const k = '__omsk_test__';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return null;
  }
}

function fresh(): SaveData {
  return { ...DEFAULTS, endings: [], activeShift: null, settings: { ...DEFAULTS.settings } };
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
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
function validShift(value: unknown): ShiftState | null {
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

function parse(raw: string): SaveData {
  const parsed = JSON.parse(raw) as Partial<SaveData> & {
    endings?: unknown;
    activeShift?: unknown;
  };
  const endings = Array.isArray(parsed.endings)
    ? parsed.endings.filter((e): e is string => typeof e === 'string')
    : [];
  return {
    ...fresh(),
    ...parsed,
    version: 3,
    endings: [...new Set(endings)],
    activeShift: validShift(parsed.activeShift),
    settings: { ...DEFAULTS.settings, ...(parsed.settings ?? {}) },
  };
}

export function loadSave(): SaveData {
  const s = storage();
  if (!s) return fresh();
  try {
    const current = s.getItem(KEY);
    if (current) return parse(current);
    // Миграции: v2 и v1 сохраняют рекорды, настройки и собранные концовки.
    for (const key of [KEY_V2, KEY_V1]) {
      const old = s.getItem(key);
      if (old) {
        const migrated = parse(old);
        writeSave(migrated);
        return migrated;
      }
    }
    return fresh();
  } catch {
    return fresh();
  }
}

export function writeSave(data: SaveData): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(KEY, JSON.stringify({ ...data, version: 3 }));
  } catch {
    /* переполнение или приватный режим — не критично */
  }
}

export function resetSave(): SaveData {
  const freshSave = fresh();
  writeSave(freshSave);
  return freshSave;
}
