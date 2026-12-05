import type { RunRecord } from '../../persistence/schema';
import { plural } from '../../utils/math';

/**
 * Архив лучших рейсов: пятёрка результатов и кнопка «повторить вечер».
 * Компонент только рисует; запуск рейса — колбэк приложения.
 */
export function bindRecords(list: HTMLElement, onReplay: (seed: number) => void): void {
  list.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-seed]');
    if (!button) return;
    const seed = Number(button.dataset.seed);
    if (Number.isFinite(seed)) onReplay(seed >>> 0);
  });
}

function formatDate(timestamp: number): string {
  if (!timestamp) return 'архив';
  return new Date(timestamp).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
  });
}

export function renderRecords(
  list: HTMLElement,
  fine: HTMLElement | null,
  records: RunRecord[],
): void {
  list.replaceChildren();
  if (records.length === 0) {
    if (fine) fine.textContent = 'Пока пусто. Первый рейс ещё впереди.';
    return;
  }

  records.forEach((record, index) => {
    const row = document.createElement('li');
    row.className = 'record';

    const place = document.createElement('span');
    place.className = 'record__place';
    place.textContent = String(index + 1);

    const copy = document.createElement('div');
    copy.className = 'record__copy';
    const score = document.createElement('b');
    score.textContent = record.score.toLocaleString('ru-RU');
    const line = document.createElement('span');
    const stars = `${'★'.repeat(record.stars)}${'☆'.repeat(3 - record.stars)}`;
    line.textContent = `${stars} · ${record.delivered} ${plural(record.delivered, ['пассажир', 'пассажира', 'пассажиров'])} · ${formatDate(record.date)}`;
    copy.append(score, line);

    const replay = document.createElement('button');
    replay.type = 'button';
    replay.className = 'record__replay';
    replay.dataset.seed = String(record.seed);
    replay.title = 'Повторить этот вечер';
    replay.setAttribute('aria-label', 'Повторить этот рейс');
    replay.textContent = '↻';

    row.append(place, copy, replay);
    list.appendChild(row);
  });

  if (fine) {
    fine.textContent = '↻ запускает тот же вечер: те же события, тот же трафик.';
  }
}
