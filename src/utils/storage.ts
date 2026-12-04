export interface Settings {
  music: boolean;
  sfx: boolean;
  calm: boolean;
}

export interface SaveData {
  bestScore: number;
  bestStars: number;
  bestDelivered: number;
  bestMoney: number;
  runs: number;
  completed: boolean;
  installed: boolean;
  settings: Settings;
}

const KEY = 'omsk347.save.v1';

const DEFAULTS: SaveData = {
  bestScore: 0,
  bestStars: 0,
  bestDelivered: 0,
  bestMoney: 0,
  runs: 0,
  completed: false,
  installed: false,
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

export function loadSave(): SaveData {
  const s = storage();
  if (!s) return { ...DEFAULTS, settings: { ...DEFAULTS.settings } };
  try {
    const raw = s.getItem(KEY);
    if (!raw) return { ...DEFAULTS, settings: { ...DEFAULTS.settings } };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...DEFAULTS,
      ...parsed,
      settings: { ...DEFAULTS.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return { ...DEFAULTS, settings: { ...DEFAULTS.settings } };
  }
}

export function writeSave(data: SaveData): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(KEY, JSON.stringify(data));
  } catch {
    /* переполнение или приватный режим — не критично */
  }
}

export function resetSave(): SaveData {
  const fresh: SaveData = {
    ...DEFAULTS,
    settings: { ...DEFAULTS.settings },
  };
  writeSave(fresh);
  return fresh;
}
