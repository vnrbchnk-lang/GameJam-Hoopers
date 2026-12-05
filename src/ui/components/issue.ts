import type { RunResult } from '../../game/types';
import type { RunRecord } from '../../persistence/schema';
import type { ResultView } from '../screens/result';
import { formatClock, formatMoney, formatTime, plural } from '../../utils/math';
import { routeById } from '../../game/route';
import type { RouteDef } from '../../game/types';
import type { PosterData } from '../../share/poster';

const ROUTE_NAMES: Record<string, string> = {
  'evening-347': 'Вечерний 347',
  'night-amur': 'Ночной Амур',
};

export function routeName(id: string): string {
  return ROUTE_NAMES[id] ?? 'Вечерний 347';
}

export function renderIssue(record: RunRecord): void {
  const set = (id: string, text: string): void => {
    const node = document.getElementById(id);
    if (node) node.textContent = text;
  };
  set('issue-date', record.date ? new Date(record.date).toLocaleDateString('ru-RU') : 'архив');
  set('issue-kicker', record.stars === 3 ? 'ЛУЧШИЙ РЕЙС' : 'ВЫПУСК ИЗ АРХИВА');
  set('issue-title', record.headline || 'Рейс 347-го');
  set('issue-sub', record.sub || 'Пассажиры доехали. Газета сохранила этот вечер.');
  set(
    'issue-fine',
    `${routeName(record.routeId)} · ${record.weather || 'вечер'} · ${record.score.toLocaleString('ru-RU')} очков`,
  );

  const stats = document.getElementById('issue-stats');
  if (stats) {
    stats.replaceChildren();
    const rows: [string, string][] = [
      ['пассажиров', `${record.delivered}`],
      ['выручка', formatMoney(record.money)],
      ['состояние', `${record.condition}%`],
      ['звёзды', `${'★'.repeat(record.stars)}${'☆'.repeat(3 - record.stars)}`],
    ];
    for (const [label, value] of rows) {
      const cell = document.createElement('div');
      const valueNode = document.createElement('b');
      const labelNode = document.createElement('span');
      valueNode.textContent = value;
      labelNode.textContent = label;
      cell.append(valueNode, labelNode);
      stats.appendChild(cell);
    }
  }

  const people = document.getElementById('issue-people');
  if (people) {
    people.replaceChildren();
    for (const person of record.people) {
      const row = document.createElement('div');
      row.className = 'paper__person';
      const name = document.createElement('b');
      name.textContent = person.name;
      const story = document.createElement('span');
      story.textContent = person.story;
      row.append(name, story);
      people.appendChild(row);
    }
    if (record.people.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'paper__person paper__person--empty';
      empty.textContent = 'Газета не сохранила историй этого рейса.';
      people.appendChild(empty);
    }
  }

  const decisions = document.getElementById('issue-decisions');
  if (decisions) {
    decisions.textContent =
      record.decisions.length > 0
        ? `Решения в пути: ${record.decisions.join(' · ')}`
        : 'Без происшествий.';
  }
}

function routeStops(route: RouteDef): { name: string; time: string }[] {
  const span = route.id === 'night-amur' ? 52 : 68;
  return route.stops.map((stop) => ({
    name: stop.name,
    time: formatClock(route.startClock + Math.round((stop.at / route.finalAt) * span)),
  }));
}

export function posterFromResult(
  res: RunResult,
  view: ResultView,
  weather: string,
  route: RouteDef = routeById('evening-347'),
): PosterData {
  return {
    headline: view.headline,
    sub: view.sub,
    kicker: view.kicker,
    date: new Date().toLocaleDateString('ru-RU'),
    stars: res.stars,
    score: res.score,
    weather,
    stats: [
      { label: 'пассажиров', value: String(res.delivered) },
      { label: 'выручка', value: formatMoney(res.money) },
      { label: 'состояние', value: `${res.condition}%` },
      { label: 'репутация', value: String(res.reputation) },
      { label: 'время', value: formatTime(res.runTime) },
    ],
    people: res.people.slice(0, 3).map((person) => ({ name: person.name, story: person.story })),
    decisions: res.events.map((event) => event.label),
    routeLine: `${route.stops[0]?.name.toUpperCase() ?? 'ОМСК'} — ${route.stops.at(-1)?.name.toUpperCase() ?? 'КОНЕЧНАЯ'}`,
    stops: routeStops(route),
  };
}

export function posterFromRecord(record: RunRecord): PosterData {
  const route = routeById(record.routeId);
  return {
    headline: record.headline || 'Рейс 347-го',
    sub: record.sub || 'Вечер, который остался в подшивке.',
    kicker: record.stars === 3 ? 'ЛУЧШИЙ РЕЙС' : 'ВЫПУСК ИЗ АРХИВА',
    date: record.date ? new Date(record.date).toLocaleDateString('ru-RU') : 'архив',
    stars: record.stars,
    score: record.score,
    weather: record.weather,
    stats: [
      { label: 'пассажиров', value: String(record.delivered) },
      { label: 'выручка', value: formatMoney(record.money) },
      { label: 'состояние', value: `${record.condition}%` },
      { label: 'маршрут', value: routeName(record.routeId) },
      { label: 'очки', value: String(record.score) },
    ],
    people: record.people,
    decisions: record.decisions,
    routeLine: `${route.stops[0]?.name.toUpperCase() ?? 'ОМСК'} — ${route.stops.at(-1)?.name.toUpperCase() ?? 'КОНЕЧНАЯ'}`,
    stops: routeStops(route),
  };
}

export function pluralPassengers(count: number): string {
  return `${count} ${plural(count, ['пассажир', 'пассажира', 'пассажиров'])}`;
}
