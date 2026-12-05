import type { RunRecord } from '../../persistence/schema';
import { plural } from '../../utils/math';

const ROUTE_NAMES: Record<string, string> = {
  'evening-347': 'Вечерний 347',
  'night-amur': 'Ночной Амур',
};

/**
 * Подшивка газет: пять лучших рейсов как первые полосы, а не строки таблицы.
 * Карточка открывает старый выпуск, кнопка ↻ повторяет тот же вечер.
 */
export function bindRecords(
  list: HTMLElement,
  onReplay: (seed: number, routeId: string) => void,
  onOpen: (index: number) => void,
): void {
  list.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const replay = target.closest<HTMLButtonElement>('[data-seed]');
    if (replay) {
      event.stopPropagation();
      const seed = Number(replay.dataset.seed);
      if (Number.isFinite(seed)) onReplay(seed >>> 0, replay.dataset.routeId ?? 'evening-347');
      return;
    }
    const card = target.closest<HTMLElement>('[data-index]');
    if (card) {
      const index = Number(card.dataset.index);
      if (Number.isFinite(index)) onOpen(index);
    }
  });
  list.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const card = (event.target as HTMLElement).closest<HTMLElement>('[data-index]');
    if (!card) return;
    event.preventDefault();
    const index = Number(card.dataset.index);
    if (Number.isFinite(index)) onOpen(index);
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
    if (fine) fine.textContent = 'Пусто. Первый удачный рейс попадёт в подшивку.';
    return;
  }

  records.forEach((record, index) => {
    const card = document.createElement('li');
    card.className = 'record';
    card.dataset.index = String(index);
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Открыть выпуск: ${record.headline || 'рейс 347-го'}`);

    const place = document.createElement('span');
    place.className = 'record__place';
    place.textContent = String(index + 1);

    const copy = document.createElement('div');
    copy.className = 'record__copy';
    const stars = document.createElement('span');
    stars.className = 'record__stars';
    stars.textContent = `${'★'.repeat(record.stars)}${'☆'.repeat(3 - record.stars)}`;
    const headline = document.createElement('b');
    headline.textContent = record.headline || 'Рейс 347-го';
    const line = document.createElement('span');
    const route = ROUTE_NAMES[record.routeId] ?? 'Вечерний 347';
    const weather = record.weather ? ` · ${record.weather}` : '';
    line.textContent = `${route} · ${record.delivered} ${plural(record.delivered, ['пассажир', 'пассажира', 'пассажиров'])} · ${formatDate(record.date)}${weather}`;
    const score = document.createElement('em');
    score.textContent = `${record.score.toLocaleString('ru-RU')} очков`;
    copy.append(stars, headline, line, score);

    const replay = document.createElement('button');
    replay.type = 'button';
    replay.className = 'record__replay';
    replay.dataset.seed = String(record.seed);
    replay.dataset.routeId = record.routeId;
    replay.title = 'Повторить этот вечер';
    replay.setAttribute('aria-label', 'Повторить этот рейс');
    replay.textContent = '↻';

    card.append(place, copy, replay);
    list.appendChild(card);
  });

  if (fine) {
    fine.textContent = 'Открой выпуск, чтобы прочитать истории. ↻ — тот же вечер.';
  }
}
