import { passengerKindLabel } from '../../game/passengers';
import type { GameState, Passenger, RouteDef } from '../../game/types';

function salonRow(person: Passenger, route: RouteDef): HTMLElement {
  const row = document.createElement('div');
  row.className = `salon-person salon-person--${person.kind}`;
  const badge = document.createElement('i');
  badge.className = 'salon-person__badge';
  badge.textContent = passengerKindLabel(person.kind).slice(0, 2).toUpperCase();
  const copy = document.createElement('div');
  copy.className = 'salon-person__copy';
  const name = document.createElement('b');
  name.textContent = person.name;
  const line = document.createElement('span');
  line.textContent = person.line;
  copy.append(name, line);
  const to = document.createElement('em');
  to.className = 'salon-person__to';
  to.textContent = route.stops[person.to]?.name ?? 'Конечная';
  row.append(badge, copy, to);
  return row;
}

/** Список салона: кто едет, куда выходит, кто выходит на следующей. */
export function renderSalon(
  list: HTMLElement,
  fine: HTMLElement | null,
  state: GameState,
  route: RouteDef,
): void {
  const people = [...state.onboardList].sort((a, b) => a.to - b.to);
  list.replaceChildren();
  if (people.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'salon-empty';
    empty.textContent = 'Салон пуст. Остановитесь у тротуара и посадите первых пассажиров.';
    list.appendChild(empty);
  } else {
    for (const person of people) {
      const row = salonRow(person, route);
      if (person.to === state.nextStop) row.classList.add('is-next');
      list.appendChild(row);
    }
  }
  if (fine) {
    fine.textContent = `Занято ${people.length} из ${route.capacity} мест. Ближайший выход — «${route.stops[state.nextStop]?.name ?? 'Левый берег'}».`;
  }
}
