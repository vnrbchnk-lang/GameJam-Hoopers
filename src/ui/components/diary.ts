import { castForRoute, passengerKindLabel } from '../../game/passengers';
import { ROUTE } from '../../game/route';

/**
 * Дневник пассажиров: не рекорды, а люди. Запись открывается, когда
 * водитель реально довёз человека до его остановки.
 */
export function renderDiary(
  list: HTMLElement,
  fine: HTMLElement | null,
  met: string[],
  route = ROUTE,
): void {
  const seen = new Set(met);
  const stopName = new Map(route.stops.map((stop) => [stop.id, stop.name]));
  list.replaceChildren();

  const cast = castForRoute(route.id);
  for (const person of cast) {
    const card = document.createElement('article');
    card.className = `diary__card${seen.has(person.id) ? ' is-met' : ''}`;
    const name = document.createElement('b');
    const kind = document.createElement('span');
    kind.className = 'diary__kind';
    kind.textContent = seen.has(person.id) ? passengerKindLabel(person.kind) : 'не довёз';
    const story = document.createElement('p');
    const from = stopName.get(person.from) ?? person.from;
    const to = stopName.get(person.to) ?? person.to;
    if (seen.has(person.id)) {
      name.textContent = person.name;
      story.textContent = person.story;
      const routeLine = document.createElement('em');
      routeLine.className = 'diary__route';
      routeLine.textContent = `${from} → ${to}`;
      card.append(name, kind, story, routeLine);
    } else {
      name.textContent = '•••';
      story.textContent = 'Ещё не встречались на этом маршруте.';
      card.append(name, kind, story);
    }
    list.appendChild(card);
  }

  if (fine) {
    fine.textContent = `${cast.filter((person) => seen.has(person.id)).length} из ${cast.length} · довези человека до его остановки, чтобы открыть историю.`;
  }
}
