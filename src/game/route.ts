import type {
  DistrictDef,
  LandmarkDef,
  RadioLine,
  RouteDef,
  RouteSpecials,
  SideRequestDef,
  StopDef,
  TrafficLightDef,
} from './types';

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
    cast: ['nina', 'pyotr', 'vera', 'timur'],
    castCount: 2,
    extra: 2,
    blurb: 'Театральная площадь. Вечер только начинается.',
    crowd: ['student', 'musician', 'worker', 'babushka'],
  },
  {
    id: 'lubinsky',
    name: 'Любинский',
    short: 'ЛЮБИНСКИЙ',
    at: 38_000,
    cast: ['artem', 'grisha', 'olya', 'maksim'],
    castCount: 2,
    extra: 3,
    blurb: 'Главная пешеходная улица. Огни, снег, кофе с собой.',
    crowd: ['student', 'student', 'babushka', 'worker', 'cat'],
  },
  {
    id: 'square',
    name: 'Площадь',
    short: 'ПЛОЩАДЬ',
    at: 58_000,
    cast: ['volodya', 'anya', 'kostya'],
    castCount: 1,
    extra: 3,
    blurb: 'Центр города. Кто-то спешит домой, кто-то — на смену.',
    crowd: ['worker', 'babushka', 'student', 'worker'],
  },
  {
    id: 'bridge',
    name: 'Мост',
    short: 'МОСТ',
    at: 80_000,
    cast: ['markiz', 'sveta', 'polina', 'rustam'],
    castCount: 2,
    extra: 4,
    blurb: 'Ветер с Иртыша. Держи руль крепче.',
    crowd: ['worker', 'worker', 'student', 'babushka', 'musician', 'student'],
  },
  {
    id: 'zavodskaya',
    name: 'Заводская',
    short: 'ЗАВОДСКАЯ',
    at: 112_000,
    cast: ['lena', 'zhenya', 'dasha'],
    castCount: 1,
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
    castCount: 0,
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
    at: 46_000,
    text: 'Краеведческий музей. Колонны в снегу, как в открытке.',
  },
  {
    at: 50_000,
    text: 'Площадь. Каланча на месте, у меня тихо.',
  },
  {
    at: 57_000,
    text: 'Цирк. Купол блестит, дети уже дома.',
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
    at: 92_000,
    text: 'Вокзал. Поезда по расписанию, не подрезай.',
  },
  {
    at: 96_000,
    text: 'Заводская. Крайняя закрыта, слышишь? Не гони.',
  },
  {
    at: 109_000,
    text: 'Собор на Заводской. Тихо, красиво, снег.',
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

const LANDMARKS: LandmarkDef[] = [
  { kind: 'sign', at: 2_000, offset: -180, scale: 0.9, title: 'ОМСК', subtitle: 'ГОРОД ТРУДОВОЙ ДОБЛЕСТИ' },
  { kind: 'gates', at: 9_000, offset: -310, scale: 0.95 },
  { kind: 'theater', at: 14_000, offset: -380, scale: 1 },
  { kind: 'fire-tower', at: 27_000, offset: -330, scale: 0.95 },
  { kind: 'lyuba', at: 36_000, offset: -250, scale: 1.05 },
  { kind: 'museum', at: 48_000, offset: -360, scale: 0.92 },
  { kind: 'circus', at: 58_000, offset: -350, scale: 0.95 },
  { kind: 'station', at: 96_000, offset: -390, scale: 0.95 },
  { kind: 'church', at: 112_000, offset: -300, scale: 0.95 },
  { kind: 'factory', at: 121_000, offset: -330, scale: 1 },
  { kind: 'depot', at: 146_000, offset: -350, scale: 1 },
];

const SIDE_REQUESTS: SideRequestDef[] = [
  {
    id: 'kiosk',
    z: 63_000,
    announceZ: 59_000,
    zone: 700,
    speed: 24,
    tip: 60,
    reputation: 3,
  },
];

const SPECIALS: RouteSpecials = {
  plowFrom: 104_000,
  plowTo: 118_000,
  busFrom: 58_000,
  busTo: 66_000,
  roadworksFrom: 84_000,
  roadworksTo: 90_000,
  roadworksAt: 88_500,
};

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
  landmarks: LANDMARKS,
  sideRequests: SIDE_REQUESTS,
  specials: SPECIALS,
};

const NIGHT_STOPS: StopDef[] = [
  {
    id: 'amur',
    name: 'Амур',
    short: 'АМУР',
    at: 16_000,
    cast: ['amur-ivan', 'amur-katya'],
    castCount: 2,
    extra: 3,
    blurb: 'Амур. Ночь, дым из котельных, окна ещё горят.',
    crowd: ['worker', 'student', 'babushka', 'worker'],
  },
  {
    id: 'pobedy',
    name: 'Парк Победы',
    short: 'ПАРК ПОБЕДЫ',
    at: 40_000,
    cast: ['pobedy-svetlana', 'pobedy-denis'],
    castCount: 2,
    extra: 2,
    blurb: 'Парк Победы. Снег на памятниках и редкие фонари.',
    crowd: ['babushka', 'student', 'worker', 'musician'],
  },
  {
    id: 'most60',
    name: 'Мост 60-летия',
    short: 'МОСТ 60',
    at: 68_000,
    cast: ['most60-oleg', 'most60-alina'],
    castCount: 1,
    extra: 4,
    blurb: 'Мост 60-летия Октября. Ветер с Иртыша сильнее.',
    crowd: ['worker', 'student', 'worker', 'babushka', 'student'],
  },
  {
    id: 'chkalovsk',
    name: 'Чкаловск',
    short: 'ЧКАЛОВСК',
    at: 102_000,
    cast: ['chkalovsk-marina', 'chkalovsk-pavel'],
    castCount: 2,
    extra: 3,
    blurb: 'Чкаловск. Частный сектор, тёплые окна, собаки во дворах.',
    crowd: ['musician', 'worker', 'babushka', 'student'],
  },
  {
    id: 'neftyaniki',
    name: 'Нефтяники',
    short: 'НЕФТЯНИКИ',
    at: 128_000,
    cast: ['neftyaniki-ira', 'neftyaniki-tolya'],
    castCount: 1,
    extra: 4,
    blurb: 'Нефтяники. Панельки, фонари и последний чай на кухне.',
    crowd: ['worker', 'babushka', 'student', 'worker', 'student'],
  },
  {
    id: 'depot-left',
    name: 'Автопарк',
    short: 'АВТОПАРК',
    at: 146_000,
    cast: [],
    castCount: 0,
    extra: 0,
    blurb: 'Автопарк. Конечная, чай и снег под фонарями.',
    crowd: [],
  },
];

const NIGHT_DISTRICTS: DistrictDef[] = [
  {
    id: 'left',
    name: 'АМУР',
    subtitle: 'левый берег · ночь',
    from: 0,
    to: 58_000,
  },
  {
    id: 'bridge',
    name: 'МОСТ 60-ЛЕТИЯ',
    subtitle: 'Иртыш · ветер',
    from: 58_000,
    to: 96_000,
  },
  {
    id: 'left',
    name: 'ЧКАЛОВСК',
    subtitle: 'частный сектор',
    from: 96_000,
    to: 150_000,
  },
];

const NIGHT_RADIO: RadioLine[] = [
  { at: 1_000, text: '347-й, добрый вечер. Ночной до Чкаловска. Снег, не гони.' },
  { at: 10_000, text: 'Амур. Котельные дымят, дорога узкая.' },
  { at: 34_000, text: 'Парк Победы. Фонари через один, аккуратнее.' },
  { at: 54_000, text: 'Вокзал и мост 60-летия. Ветер с Иртыша, на насте лёд.' },
  { at: 72_000, text: 'На мосту ремонт. Правая закрыта, слышишь?' },
  { at: 94_000, text: 'Чкаловск. Собаки во дворах, не сигналь зря.' },
  { at: 112_000, text: 'Рынок уже закрыт. Люди едут домой.' },
  { at: 126_000, text: 'Нефтяники. Последние окна горят, ждут.' },
  { at: 140_000, text: 'Автопарк близко. Довезёшь всех — чай с меня.' },
];

const NIGHT_LIGHTS: TrafficLightDef[] = [
  { id: 'amur', at: 28_000, offset: 3 },
  { id: 'most60', at: 74_000, offset: 8.5 },
  { id: 'chkalovsk', at: 116_000, offset: 1.5 },
];

const NIGHT_LANDMARKS: LandmarkDef[] = [
  { kind: 'sign', at: 2_500, offset: -180, scale: 0.9, title: 'АМУР', subtitle: 'ЛЕВЫЙ БЕРЕГ · 22:10' },
  { kind: 'factory', at: 30_000, offset: -330, scale: 1.05 },
  { kind: 'station', at: 54_000, offset: -390, scale: 0.9 },
  { kind: 'sign', at: 108_000, offset: -220, scale: 0.85, title: 'ЧКАЛОВСК', subtitle: 'ЧАСТНЫЙ СЕКТОР' },
  { kind: 'factory', at: 110_000, offset: -360, scale: 0.9 },
  { kind: 'depot', at: 146_000, offset: -350, scale: 1 },
];

const NIGHT_SIDE_REQUESTS: SideRequestDef[] = [
  {
    id: 'market',
    z: 110_000,
    announceZ: 106_000,
    zone: 760,
    speed: 24,
    tip: 70,
    reputation: 4,
    line: 'Шеф, у рынка притормози — за молоком. Успею?',
  },
];

const NIGHT_SPECIALS: RouteSpecials = {
  plowFrom: 92_000,
  plowTo: 104_000,
  busFrom: 60_000,
  busTo: 66_000,
  roadworksFrom: 118_000,
  roadworksTo: 124_000,
  roadworksAt: 121_000,
};

/** Второй вечер: тот же город, другой район и другие люди. */
export const NIGHT_ROUTE: RouteDef = {
  id: 'night-amur',
  name: 'Ночной рейс · Амур',
  length: 150_000,
  finalAt: 146_000,
  capacity: 14,
  fare: 55,
  stops: NIGHT_STOPS,
  districts: NIGHT_DISTRICTS,
  radio: NIGHT_RADIO,
  lights: NIGHT_LIGHTS,
  startClock: 22 * 60 + 10,
  duration: 4 * 60 + 20,
  landmarks: NIGHT_LANDMARKS,
  sideRequests: NIGHT_SIDE_REQUESTS,
  specials: NIGHT_SPECIALS,
};

export const ROUTES: RouteDef[] = [ROUTE, NIGHT_ROUTE];

export function routeById(id: string): RouteDef {
  return ROUTES.find((route) => route.id === id) ?? ROUTE;
}

export function districtAt(z: number, route: RouteDef = ROUTE): DistrictDef {
  for (const d of route.districts) {
    if (z >= d.from && z < d.to) return d;
  }
  return route.districts[route.districts.length - 1];
}

export function nextStopIndex(z: number, served: boolean[]): number {
  for (let i = 0; i < STOPS.length; i += 1) {
    if (!served[i] && STOPS[i].at + 900 >= z) return i;
  }
  return STOPS.length - 1;
}

export function totalWaiting(): number {
  return STOPS.reduce((sum, s) => sum + (s.castCount ?? s.cast.length) + s.extra, 0);
}
