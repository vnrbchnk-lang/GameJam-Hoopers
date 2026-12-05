import type { DistrictDef, RadioLine, RouteDef, StopDef, TrafficLightDef } from './types';

/**
 * Маршрут 347. Расстояния — в «дорожных пикселях» (1 км ≈ 30 000 px).
 * Маршрут намеренно сжат: одна смена должна проходиться за 3–5 минут.
 */
const STOPS: StopDef[] = [
  {
    id: 'drama',
    name: 'Драмтеатр',
    short: 'ДРАМТЕАТР',
    at: 18_000,
    cast: ['nina', 'pyotr'],
    extra: 2,
    blurb: 'Театральная площадь. Вечер только начинается.',
    crowd: ['student', 'musician', 'worker', 'babushka'],
  },
  {
    id: 'lubinsky',
    name: 'Любинский',
    short: 'ЛЮБИНСКИЙ',
    at: 38_000,
    cast: ['artem', 'grisha'],
    extra: 3,
    blurb: 'Главная пешеходная улица. Огни, снег, кофе с собой.',
    crowd: ['student', 'student', 'babushka', 'worker', 'cat'],
  },
  {
    id: 'square',
    name: 'Площадь',
    short: 'ПЛОЩАДЬ',
    at: 58_000,
    cast: ['volodya'],
    extra: 3,
    blurb: 'Центр города. Кто-то спешит домой, кто-то — на смену.',
    crowd: ['worker', 'babushka', 'student', 'worker'],
  },
  {
    id: 'bridge',
    name: 'Мост',
    short: 'МОСТ',
    at: 80_000,
    cast: ['markiz', 'sveta'],
    extra: 4,
    blurb: 'Ветер с Иртыша. Держи руль крепче.',
    crowd: ['worker', 'worker', 'student', 'babushka', 'musician', 'student'],
  },
  {
    id: 'zavodskaya',
    name: 'Заводская',
    short: 'ЗАВОДСКАЯ',
    at: 112_000,
    cast: ['lena'],
    extra: 4,
    blurb: 'Левый берег. Заводы, тёплый свет в окнах, запах солярки.',
    crowd: ['worker', 'worker', 'babushka', 'student', 'worker'],
  },
  {
    id: 'left-bank',
    name: 'Левый берег',
    short: 'ЛЕВЫЙ БЕРЕГ',
    at: 146_000,
    cast: [],
    extra: 0,
    blurb: 'Конечная. Автопарк, чай и снег под фонарями.',
    crowd: [],
  },
];

const DISTRICTS: DistrictDef[] = [
  {
    id: 'center',
    name: 'ЛЮБИНСКИЙ ПРОСПЕКТ',
    subtitle: 'исторический центр',
    from: 0,
    to: 68_000,
  },
  {
    id: 'bridge',
    name: 'ЛЕНИНГРАДСКИЙ МОСТ',
    subtitle: 'Иртыш · левый берег',
    from: 68_000,
    to: 104_000,
  },
  {
    id: 'left',
    name: 'ЛЕВЫЙ БЕРЕГ',
    subtitle: 'заводской район',
    from: 104_000,
    to: 150_000,
  },
];

const RADIO: RadioLine[] = [
  {
    at: 1_000,
    text: '347-й, добрый вечер. Смена до Левого. Снег — аккуратно.',
  },
  {
    at: 12_000,
    text: 'Вижу Тарские ворота. Город уже зажёг огни.',
  },
  {
    at: 30_000,
    text: 'Слышу Любинский. Не пролетай остановку.',
  },
  {
    at: 36_500,
    text: 'Любочка на месте, Степаныч в люке. У меня всё спокойно.',
  },
  {
    at: 50_000,
    text: 'Площадь. Каланча на месте, у меня тихо.',
  },
  {
    at: 62_000,
    text: 'Мост. Ветер с Иртыша, на насте лёд. Держись.',
  },
  {
    at: 84_000,
    text: 'У меня на мосту ремонт. Левая полоса закрыта.',
  },
  {
    at: 96_000,
    text: 'Заводская. Крайняя закрыта, слышишь? Не гони.',
  },
  {
    at: 106_000,
    text: 'Позади мост. Впереди ТЭЦ и тёплые окна.',
  },
  {
    at: 128_000,
    text: 'Конечная рядом. Довезёшь всех — чай с меня.',
  },
];

/**
 * Светофоры стоят между остановками. Сдвиг фазы делает свет живым:
 * на одном рейсе можно поймать зелёный, на другом — красный.
 */
const LIGHTS: TrafficLightDef[] = [
  { id: 'luby', at: 34_000, offset: 0 },
  { id: 'bridge', at: 77_000, offset: 5.5 },
  { id: 'left', at: 126_000, offset: 11 },
];

export const ROUTE: RouteDef = {
  id: 'evening-347',
  name: 'Вечерний рейс 347',
  length: 150_000,
  finalAt: 146_000,
  capacity: 14,
  fare: 45,
  stops: STOPS,
  districts: DISTRICTS,
  radio: RADIO,
  lights: LIGHTS,
  startClock: 18 * 60 + 40, // 18:40
  duration: 5 * 60, // 5 минут: осторожный водитель доезжает с запасом, но уже без права долго стоять
};

export function districtAt(z: number): DistrictDef {
  for (const d of DISTRICTS) {
    if (z >= d.from && z < d.to) return d;
  }
  return DISTRICTS[DISTRICTS.length - 1];
}

export function nextStopIndex(z: number, served: boolean[]): number {
  for (let i = 0; i < STOPS.length; i += 1) {
    if (!served[i] && STOPS[i].at + 900 >= z) return i;
  }
  return STOPS.length - 1;
}

export function totalWaiting(): number {
  return STOPS.reduce((sum, s) => sum + s.cast.length + s.extra, 0);
}
