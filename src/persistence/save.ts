import {
  LEGACY_KEYS,
  SAVE_KEY,
  SAVE_VERSION,
  freshSave,
  parseSave,
  type SaveData,
} from './schema';

/**
 * Единственное место, которое трогает localStorage.
 *
 * Сейв маленький (килобайты), поэтому localStorage достаточно. Если появятся
 * ghost-рейсы с трассой — им место в IndexedDB, а не здесь.
 */

function storage(): Storage | null {
  try {
    const s = window.localStorage;
    const probe = '__omsk_test__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export function loadSave(): SaveData {
  const s = storage();
  if (!s) return freshSave();
  try {
    const current = s.getItem(SAVE_KEY);
    if (current) return parseSave(JSON.parse(current));
    // Миграции: старые версии сохраняют рекорды, настройки и концовки.
    for (const key of LEGACY_KEYS) {
      const old = s.getItem(key);
      if (old) {
        const migrated = parseSave(JSON.parse(old));
        writeSave(migrated);
        return migrated;
      }
    }
    return freshSave();
  } catch {
    return freshSave();
  }
}

export function writeSave(data: SaveData): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(SAVE_KEY, JSON.stringify({ ...data, version: SAVE_VERSION }));
  } catch {
    /* переполнение или приватный режим — не критично */
  }
}

export function resetSave(): SaveData {
  const fresh = freshSave();
  writeSave(fresh);
  return fresh;
}

/**
 * Попросить браузер не вытеснять сейв при нехватке места.
 * Chromium и Firefox могут дать «постоянное» хранилище, Safari обычно игнорирует.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
