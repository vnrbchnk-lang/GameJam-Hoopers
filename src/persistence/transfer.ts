import { parseSave, type SaveData } from './schema';

/**
 * Перенос прогресса файлом: страховка от очистки браузера и способ
 * переехать на другое устройство без аккаунтов и бэкенда.
 */

export interface SaveEnvelope {
  app: 'omsk347';
  kind: 'save';
  exportedAt: string;
  save: SaveData;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function stamp(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function buildSaveEnvelope(save: SaveData): SaveEnvelope {
  return {
    app: 'omsk347',
    kind: 'save',
    exportedAt: new Date().toISOString(),
    save,
  };
}

export function saveFileName(date = new Date()): string {
  return `omsk-347-save-${stamp(date)}.json`;
}

/** Скачать файл сейва. Возвращает false, если браузер не дал. */
export function downloadSave(save: SaveData, date = new Date()): boolean {
  try {
    const blob = new Blob([JSON.stringify(buildSaveEnvelope(save), null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = saveFileName(date);
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}

/** Прочитать файл сейва. Бросает понятную ошибку на мусоре. */
export async function readSaveFile(file: File): Promise<SaveData> {
  const text = await file.text();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Файл не похож на сохранение');
  }
  const candidate =
    raw && typeof raw === 'object' && 'save' in raw
      ? (raw as { save?: unknown }).save
      : raw;
  if (!candidate || typeof candidate !== 'object') {
    throw new Error('В файле нет сохранения');
  }
  return parseSave(candidate);
}
