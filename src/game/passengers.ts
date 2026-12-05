import type { Passenger, PassengerKind, RouteDef, StopDef } from './types';
import { makeRng } from '../utils/math';

/**
 * Люди рейса. Имена и истории — авторские, не случайные строки:
 * это те, кого водитель 347-го запомнит к концу смены.
 */

interface CastDef {
  id: string;
  kind: PassengerKind;
  name: string;
  from: string;
  to: string;
  line: string;
  thanks: string;
  story: string;
}

export const CAST: CastDef[] = [
  {
    id: 'nina',
    kind: 'babushka',
    name: 'Нина Петровна',
    from: 'drama',
    to: 'zavodskaya',
    line: 'Сынок, до Заводской. Только не гони — у меня яйца в сумке.',
    thanks: 'Вот, возьми конфетку. За аккуратную езду.',
    story: 'Нина Петровна доехала до Заводской и угостила водителя ирисками.',
  },
  {
    id: 'pyotr',
    kind: 'worker',
    name: 'Пётр Иванович',
    from: 'drama',
    to: 'lubinsky',
    line: 'До Любинского, за билетами в театр.',
    thanks: 'Спасибо, шеф. Успел в кассу.',
    story: 'Пётр Иванович успел за билетами в Драмтеатр за десять минут до закрытия.',
  },
  {
    id: 'artem',
    kind: 'student',
    name: 'Артём',
    from: 'lubinsky',
    to: 'square',
    line: 'На вечернюю пару. Только бы не опоздать.',
    thanks: 'Спасибо! С меня шоколадка.',
    story: 'Студент Артём успел на вечернюю пару и не потерял наушники.',
  },
  {
    id: 'grisha',
    kind: 'musician',
    name: 'Гриша',
    from: 'lubinsky',
    to: 'left-bank',
    line: 'С гитарой можно? Она не кусается.',
    thanks: 'Держи аккорд в честь рейса.',
    story: 'Музыкант Гриша доехал до Левого берега и сыграл на остановке короткий сет.',
  },
  {
    id: 'volodya',
    kind: 'worker',
    name: 'Дядя Володя',
    from: 'square',
    to: 'zavodskaya',
    line: 'На завод, в ночную. Опять.',
    thanks: 'Хорошо доехали. Завтра снова в шесть.',
    story: 'Дядя Володя ушёл на ночную смену с горячим чаем в термосе.',
  },
  {
    id: 'markiz',
    kind: 'cat',
    name: 'Кот Маркиз',
    from: 'bridge',
    to: 'left-bank',
    line: 'Мяу.',
    thanks: 'Мурр.',
    story: 'Кот Маркиз проехал весь мост на коленях у хозяйки и ни разу не мяукнул.',
  },
  {
    id: 'sveta',
    kind: 'student',
    name: 'Света',
    from: 'bridge',
    to: 'zavodskaya',
    line: 'Домой, наконец. Три пары и практика.',
    thanks: 'Спасибо, что довезли. Я уже сплю.',
    story: 'Света доехала до Заводской и заснула на последнем сиденье.',
  },
  {
    id: 'lena',
    kind: 'musician',
    name: 'Лена',
    from: 'zavodskaya',
    to: 'left-bank',
    line: 'До автопарка. Я там работаю.',
    thanks: 'Увидимся завтра. Смена в семь.',
    story: 'Лена вышла у автопарка и пожелала водителю спокойной смены.',
  },
];

const EXTRA_NAMES = [
  'Сергей',
  'Оля',
  'Тимур',
  'Аня',
  'Максим',
  'Вера',
  'Костя',
  'Рустам',
  'Ника',
  'Женя',
  'Полина',
  'Саша',
  'Марина',
  'Илья',
  'Даша',
  'Антон',
  'Юля',
  'Рома',
  'Катя',
  'Вадим',
];

const EXTRA_LINES: Record<PassengerKind, string[]> = {
  student: [
    'Успеваю на пару? Отлично.',
    'Наушники не потерял — уже хорошо.',
    'До общежития, если можно.',
  ],
  worker: [
    'С ночной на дневную — и обратно.',
    'На завод, к семи.',
    'Главное — успеть на проходную.',
  ],
  babushka: [
    'Сынок, до магазина и обратно.',
    'Довезёшь? Сумка тяжёлая.',
    'Мне недалеко, но по льду страшно.',
  ],
  musician: [
    'С гитарой пустите?',
    'Играем сегодня на Левом.',
    'Чехол не мешает?',
  ],
  cat: ['Мяу.', 'Мур-р.', 'Кот в переноске, не волнуйтесь.'],
};

const EXTRA_THANKS: Record<PassengerKind, string> = {
  student: 'Спасибо! Успеваю.',
  worker: 'Спасибо, шеф.',
  babushka: 'Спасибо, сынок.',
  musician: 'Спасибо, с меня аккорд.',
  cat: 'Мурр.',
};

const KIND_LABEL: Record<PassengerKind, string> = {
  student: 'студент',
  worker: 'работяга',
  babushka: 'бабушка',
  musician: 'музыкант',
  cat: 'кот',
};

export function passengerKindLabel(kind: PassengerKind): string {
  return KIND_LABEL[kind];
}

/** Просьба остановиться у ларька — вне обычной остановки. */
export function requestLine(kind: PassengerKind): string {
  switch (kind) {
    case 'babushka':
      return 'Сынок, притормози у ларька — за пирожками.';
    case 'worker':
      return 'Шеф, у ларька останови, воды возьму.';
    case 'student':
      return 'Можно у ларька? Энергетик кончился.';
    case 'musician':
      return 'У ларька тормозни, за водой.';
    case 'cat':
      return 'Мяу! (хозяйка: «Ему водички, пожалуйста».)';
  }
}

function shuffle<T>(list: T[], rng: () => number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function castPassenger(def: CastDef, stopIndex: Map<string, number>): Passenger {
  const from = stopIndex.get(def.from);
  const to = stopIndex.get(def.to);
  if (from === undefined || to === undefined || to <= from) {
    throw new Error(`Неверный маршрут пассажира ${def.id}`);
  }
  return {
    id: def.id,
    kind: def.kind,
    name: def.name,
    line: def.line,
    thanks: def.thanks,
    story: def.story,
    from,
    to,
    named: true,
  };
}

/**
 * Собирает очередь пассажиров на каждую остановку.
 * Детерминированно от seed: тот же вечер — те же люди и адреса.
 */
export function buildRoster(route: RouteDef, seed: number): Passenger[][] {
  const rng = makeRng((seed ^ 0x5bd1e995) >>> 0);
  const stopIndex = new Map<string, number>();
  route.stops.forEach((stop, i) => stopIndex.set(stop.id, i));

  const names = shuffle(EXTRA_NAMES, rng);
  let nameCursor = 0;
  const queues: Passenger[][] = route.stops.map(() => []);

  route.stops.forEach((stop: StopDef, from) => {
    for (const id of stop.cast) {
      const def = CAST.find((c) => c.id === id);
      if (!def) throw new Error(`Не найден пассажир ${id}`);
      queues[from].push(castPassenger(def, stopIndex));
    }

    for (let j = 0; j < stop.extra; j += 1) {
      const kind = stop.crowd[Math.floor(rng() * Math.max(1, stop.crowd.length))] ?? 'worker';
      // Первый «лишний» на каждой остановке едет до следующей:
      // так у каждой остановки есть свой выход, а не только посадка.
      const span = route.stops.length - 1 - from;
      const to = span <= 0 ? from : j === 0 ? from + 1 : from + 1 + Math.floor(rng() * span);
      const name = names[nameCursor % names.length] ?? `Пассажир ${from + 1}`;
      nameCursor += 1;
      const pool = EXTRA_LINES[kind];
      const line = pool[(j + Math.floor(rng() * pool.length)) % pool.length];
      queues[from].push({
        id: `extra-${from}-${j}`,
        kind,
        name,
        line,
        thanks: EXTRA_THANKS[kind],
        story: `«${line}» — ${name}, остановка «${route.stops[to].name}».`,
        from,
        to,
        named: false,
      });
    }
  });

  return queues;
}

export function rosterTotal(queues: Passenger[][]): number {
  return queues.reduce((sum, queue) => sum + queue.length, 0);
}
