import { describe, expect, it } from 'vitest';
import { buildSaveEnvelope, readSaveFile, saveFileName } from './transfer';
import { freshSave } from './schema';

describe('перенос сохранения файлом', () => {
  it('собирает конверт с версией приложения и датой', () => {
    const envelope = buildSaveEnvelope(freshSave());
    expect(envelope.app).toBe('omsk347');
    expect(envelope.kind).toBe('save');
    expect(Number.isNaN(Date.parse(envelope.exportedAt))).toBe(false);
    expect(saveFileName(new Date('2026-12-04T18:00:00'))).toBe('omsk-347-save-2026-12-04.json');
  });

  it('читает и конверт, и голый сейв', async () => {
    const save = { ...freshSave(), bestScore: 777 };
    const wrapped = new File([JSON.stringify(buildSaveEnvelope(save))], 'save.json');
    const raw = new File([JSON.stringify(save)], 'save.json');
    expect((await readSaveFile(wrapped)).bestScore).toBe(777);
    expect((await readSaveFile(raw)).bestScore).toBe(777);
  });

  it('объясняет мусор понятной ошибкой', async () => {
    await expect(readSaveFile(new File(['{oops'], 'bad.json'))).rejects.toThrow('Файл не похож на сохранение');
    await expect(readSaveFile(new File(['null'], 'null.json'))).rejects.toThrow('В файле нет сохранения');
  });
});
