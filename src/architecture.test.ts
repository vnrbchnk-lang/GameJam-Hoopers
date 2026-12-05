import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Архитектурный страж. Модель рейса должна оставаться чистой:
 * никакого DOM, canvas, звука и хранения. Иначе её нельзя гонять
 * в тестах и headless-симуляции, и она начинает зависеть от экрана.
 */
const src = path.dirname(fileURLToPath(import.meta.url));

function filesIn(dir: string): string[] {
  return readdirSync(path.join(src, dir), { recursive: true })
    .filter((name): name is string => typeof name === 'string' && name.endsWith('.ts'))
    .map((name) => path.join(src, dir, name));
}

function importsOf(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  const matches = text.matchAll(/from\s+['"]([^'"]+)['"]/g);
  return [...matches].map((m) => m[1]);
}

describe('границы архитектуры', () => {
  it('игровая модель не тянет UI, рендер, звук и хранение', () => {
    const forbidden = ['/ui/', '/render/', '/audio/', '/persistence/'];
    // input.ts — адаптер клавиатуры и тача, ему DOM разрешён по определению.
    for (const file of filesIn('game').filter((f) => !f.endsWith('/input.ts'))) {
      const text = readFileSync(file, 'utf8');
      for (const imp of importsOf(file)) {
        expect(forbidden.some((part) => imp.includes(part)), `${file} → ${imp}`).toBe(false);
      }
      expect(/\bdocument\b|\bwindow\b|\blocalStorage\b|\bCanvasRenderingContext2D\b/.test(text), file).toBe(false);
    }
  });

  it('рендер не знает про UI и сохранения', () => {
    for (const file of filesIn('render')) {
      for (const imp of importsOf(file)) {
        expect(imp.includes('/ui/') || imp.includes('/persistence/'), `${file} → ${imp}`).toBe(false);
      }
    }
  });

  it('хранение не импортирует рендер и UI', () => {
    for (const file of filesIn('persistence')) {
      for (const imp of importsOf(file)) {
        expect(imp.includes('/render/') || imp.includes('/ui/') || imp.includes('/audio/'), `${file} → ${imp}`).toBe(false);
      }
    }
  });
});
