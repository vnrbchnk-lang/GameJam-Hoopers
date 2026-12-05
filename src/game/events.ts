import type { SideEventDef } from './types';
import { makeRng } from '../utils/math';

/**
 * Дорожные события вечернего рейса.
 *
 * Каждое — маленький выбор с ценой: время, деньги, состояние машины или
 * репутация в автопарке. Первый вариант всегда спокойный, второй — быстрый,
 * но с последствиями. Если игрок молчит, диспетчер выбирает спокойный путь.
 *
 * Позиции подобраны между остановками, чтобы событие не сбивало посадку.
 */
export const SIDE_EVENTS: SideEventDef[] = [
  {
    id: 'tram',
    at: 24_000,
    always: true,
    title: 'Трамвай на переезде',
    radio: 'Трамвай на переезде. Ждём или проскакиваем?',
    prompt: 'Впереди трамвай пересекает дорогу. В салоне тихо, все смотрят на тебя.',
    visual: 'tram',
    choices: [
      {
        id: 'wait',
        label: 'Подождать трамвай',
        hint: '−9 с · репутация +2',
        effect: {
          text: 'Постояли. Трамвай проехал, пассажиры оценили спокойствие.',
          tone: 'good',
          time: -9,
          reputation: 2,
        },
      },
      {
        id: 'dash',
        label: 'Проскочить перед ним',
        hint: '+4 с · состояние −7 · репутация −3',
        effect: {
          text: 'Проскочили перед трамваем. Пассажиры схватились за поручни.',
          tone: 'bad',
          time: 4,
          condition: -7,
          reputation: -3,
          comboReset: true,
          speedCap: 45,
        },
      },
    ],
  },
  {
    id: 'closure',
    at: 46_000,
    always: true,
    title: 'Перекрытие на Любинском',
    radio: 'Любинский перекрыт. Дворы или пути?',
    prompt: 'Ограждения перегородили полосу. Объезд есть, но он не бесплатный.',
    visual: 'barrier',
    choices: [
      {
        id: 'detour',
        label: 'Крюк через дворы',
        hint: '−12 с · −35 ₽ на топливо',
        effect: {
          text: 'Крюк через дворы. Дольше, зато без царапин.',
          tone: 'neutral',
          time: -12,
          money: -35,
          reputation: 1,
        },
      },
      {
        id: 'rails',
        label: 'По трамвайным путям',
        hint: '+2 с · состояние −9',
        effect: {
          text: 'Тряхнуло на путях. Подвеска запомнит этот вечер.',
          tone: 'bad',
          time: 2,
          condition: -9,
          reputation: -2,
          comboReset: true,
        },
      },
    ],
  },
  {
    id: 'evac',
    at: 66_000,
    title: 'Эвакуатор у Площади',
    radio: 'У Площади эвакуатор. Карман занят.',
    prompt: 'Кто-то оставил машину прямо у остановки. Пассажиры уже встали.',
    visual: 'evac',
    choices: [
      {
        id: 'second-row',
        label: 'Встать вторым рядом',
        hint: '−8 с · репутация +2',
        effect: {
          text: 'Встали вторым рядом. Пассажиры успели, эвакуатор уехал.',
          tone: 'good',
          time: -8,
          reputation: 2,
        },
      },
      {
        id: 'roadside',
        label: 'Высадить на дороге',
        hint: '+2 с · репутация −8',
        effect: {
          text: 'Высадили на дороге. В спину смотрели осуждающе.',
          tone: 'bad',
          time: 2,
          reputation: -8,
        },
      },
    ],
  },
  {
    id: 'signal',
    at: 84_000,
    title: 'Светофор на мосту',
    radio: 'На мосту светофор мигает. Не гони.',
    prompt: 'Красный не горит, жёлтый мигает. Поток идёт навстречу.',
    visual: 'signal',
    choices: [
      {
        id: 'yield',
        label: 'Пропустить поток',
        hint: '−10 с · репутация +2',
        effect: {
          text: 'Пропустили поток. На мосту стало тише.',
          tone: 'good',
          time: -10,
          reputation: 2,
        },
      },
      {
        id: 'creep',
        label: 'Проехать на мигающий',
        hint: '+3 с · состояние −6',
        effect: {
          text: 'Проехали на мигающий. Сердце стучит быстрее двигателя.',
          tone: 'bad',
          time: 3,
          condition: -6,
          reputation: -3,
          comboReset: true,
          speedCap: 50,
        },
      },
    ],
  },
  {
    id: 'wind',
    at: 104_000,
    title: 'Ветер на мосту',
    radio: 'Ветер с Иртыша. Держи руль.',
    prompt: 'Кузов ведёт в сторону. Внизу чёрная вода и огни.',
    visual: 'wind',
    choices: [
      {
        id: 'slow',
        label: 'Сбросить скорость',
        hint: '−8 с · репутация +1',
        effect: {
          text: 'Сбросили скорость. Ветер толкает, но руль держим.',
          tone: 'good',
          time: -8,
          reputation: 1,
        },
      },
      {
        id: 'hold',
        label: 'Держать курс',
        hint: '+4 с · состояние −7',
        effect: {
          text: 'Держали курс. Кузов качнуло, пассажиры притихли.',
          tone: 'bad',
          time: 4,
          condition: -7,
          reputation: -2,
          comboReset: true,
          speedCap: 55,
        },
      },
    ],
  },
  {
    id: 'faint',
    at: 124_000,
    title: 'Пассажирке плохо',
    radio: 'В салоне плохо человеку. Аптека через квартал.',
    prompt: 'Женщина у окна побледнела. До Заводской ещё далеко.',
    visual: 'none',
    requiresOnboard: 3,
    choices: [
      {
        id: 'pharmacy',
        label: 'Остановиться у аптеки',
        hint: '−14 с · репутация +7',
        effect: {
          text: 'Остановились у аптеки. Пассажирке дали воды, она улыбнулась.',
          tone: 'good',
          time: -14,
          reputation: 7,
        },
      },
      {
        id: 'drive-on',
        label: 'Довезти до Заводской',
        hint: '+4 с · репутация −5',
        effect: {
          text: 'Довезли до Заводской. Пассажирка вышла молча.',
          tone: 'bad',
          time: 4,
          reputation: -5,
        },
      },
    ],
  },
  {
    id: 'crosswalk',
    at: 12_000,
    title: 'Пешеходы у Драмтеатра',
    radio: 'У театра люди на переходе. Пропускаем.',
    prompt: 'Спектакль кончился, народ идёт к трамваю прямо перед капотом.',
    visual: 'crowd',
    choices: [
      {
        id: 'wait',
        label: 'Пропустить людей',
        hint: '−7 с · репутация +2',
        effect: {
          text: 'Постояли. Люди перешли, кто-то кивнул.',
          tone: 'good',
          time: -7,
          reputation: 2,
        },
      },
      {
        id: 'squeeze',
        label: 'Протиснуться',
        hint: '+2 с · состояние −4 · репутация −2',
        effect: {
          text: 'Протиснулись. Кто-то постучал по борту.',
          tone: 'bad',
          time: 2,
          condition: -4,
          reputation: -2,
          comboReset: true,
          speedCap: 45,
        },
      },
    ],
  },
  {
    id: 'taxi',
    at: 32_000,
    title: 'Таксист-лихач',
    radio: 'Слева таксист. Не связывайся.',
    prompt: 'Жёлтая машина виляет между полосами и тормозит без поворотника.',
    visual: 'taxi',
    choices: [
      {
        id: 'behind',
        label: 'Держаться позади',
        hint: '−6 с · репутация +1',
        effect: {
          text: 'Отпустили таксиста вперёд. В салоне выдохнули.',
          tone: 'good',
          time: -6,
          reputation: 1,
        },
      },
      {
        id: 'race',
        label: 'Обогнать по правой',
        hint: '+3 с · состояние −5 · репутация −2',
        effect: {
          text: 'Обогнали. Таксист мигнул дальним и ушёл в отрыв.',
          tone: 'bad',
          time: 3,
          condition: -5,
          reputation: -2,
          comboReset: true,
          speedCap: 50,
        },
      },
    ],
  },
  {
    id: 'rival',
    at: 52_000,
    title: 'Конкурент на остановке',
    radio: 'Рядом маршрутка конкурента. Остановка одна.',
    prompt: 'Вторая маршрутка подрезает к тротуару. Люди смотрят, кто встанет первым.',
    visual: 'rival',
    choices: [
      {
        id: 'yield',
        label: 'Уступить и встать следом',
        hint: '−9 с · репутация +3',
        effect: {
          text: 'Встали следом. Люди всё равно сели к тебе.',
          tone: 'good',
          time: -9,
          reputation: 3,
        },
      },
      {
        id: 'cut',
        label: 'Встать первым',
        hint: '+3 с · состояние −6 · репутация −2',
        effect: {
          text: 'Встали первым. Борт помяли о бордюр, конкурент уехал пустым.',
          tone: 'bad',
          time: 3,
          condition: -6,
          reputation: -2,
          comboReset: true,
          speedCap: 40,
        },
      },
    ],
  },
  {
    id: 'fare',
    at: 72_000,
    title: 'Передаём за проезд',
    radio: 'В салоне передают за проезд. Не отвлекайся.',
    prompt: 'Монеты идут по рядам, кто-то не успевает. До остановки ещё далеко.',
    visual: 'fare',
    requiresOnboard: 4,
    choices: [
      {
        id: 'wait',
        label: 'Подождать, пока рассчитаются',
        hint: '−5 с · +45 ₽ · репутация +2',
        effect: {
          text: 'Подождали. Мелочь дошла до кабины, никто не остался в долгу.',
          tone: 'good',
          time: -5,
          money: 45,
          reputation: 2,
        },
      },
      {
        id: 'trust',
        label: 'Ехать, разберутся',
        hint: '+3 с · −30 ₽ · репутация −2',
        effect: {
          text: 'Поехали. Пара монет осталась под сиденьем.',
          tone: 'bad',
          time: 3,
          money: -30,
          reputation: -2,
        },
      },
    ],
  },
  {
    id: 'snowplow',
    at: 96_000,
    title: 'Снегоуборщик впереди',
    radio: 'Впереди снегоуборщик. Не лезь под нож.',
    prompt: 'Оранжевая машина чистит правую полосу и кидает снег на стекло.',
    visual: 'snow',
    choices: [
      {
        id: 'behind',
        label: 'Держаться позади',
        hint: '−10 с · репутация +2',
        effect: {
          text: 'Проехали за уборщиком. Медленно, зато чисто.',
          tone: 'good',
          time: -10,
          reputation: 2,
        },
      },
      {
        id: 'pass',
        label: 'Обогнать по сугробу',
        hint: '+3 с · состояние −8 · репутация −1',
        effect: {
          text: 'Обогнали. Снег ударил в борт, дворники взвыли.',
          tone: 'bad',
          time: 3,
          condition: -8,
          reputation: -1,
          comboReset: true,
          speedCap: 40,
        },
      },
    ],
  },
  {
    id: 'rush',
    at: 63_000,
    runs: [1],
    title: 'Час пик на Площади',
    radio: 'Час пик. Площадь стоит. Держись правого края.',
    prompt: 'Пробка сжалась в одну полосу, а до остановки ещё два квартала.',
    visual: 'crowd',
    choices: [
      {
        id: 'edge',
        label: 'Красться по краю',
        hint: '−8 с · репутация +2',
        effect: {
          text: 'Проползли по краю. Никого не задели, люди оценили.',
          tone: 'good',
          time: -8,
          reputation: 2,
        },
      },
      {
        id: 'push',
        label: 'Толкаться в общем ряду',
        hint: '+3 с · состояние −5 · репутация −2',
        effect: {
          text: 'Втиснулись в ряд. Кто-то задел зеркало и уехал.',
          tone: 'bad',
          time: 3,
          condition: -5,
          reputation: -2,
          comboReset: true,
          speedCap: 45,
        },
      },
    ],
  },
  {
    id: 'night',
    at: 118_000,
    runs: [2],
    title: 'Последний рейс',
    radio: 'Последний рейс. На остановке кто-то машет.',
    prompt: 'Уже почти пусто, но человек бежит к маршрутке через двор.',
    visual: 'crowd',
    requiresOnboard: 1,
    choices: [
      {
        id: 'wait',
        label: 'Подождать бегущего',
        hint: '−8 с · репутация +4',
        effect: {
          text: 'Подождали. Человек влетел в салон и долго не мог отдышаться.',
          tone: 'good',
          time: -8,
          reputation: 4,
        },
      },
      {
        id: 'leave',
        label: 'Уехать по расписанию',
        hint: '+2 с · репутация −3',
        effect: {
          text: 'Уехали. В окне осталась фигура с поднятой рукой.',
          tone: 'bad',
          time: 2,
          reputation: -3,
        },
      },
    ],
  },
  {
    id: 'lost',
    at: 136_000,
    title: 'Вышел не там',
    radio: 'Пассажир вышел не на той остановке. Что делаем?',
    prompt: 'Мужчина с сумкой стоит на обочине и смотрит вслед. До его улицы далеко.',
    visual: 'crowd',
    requiresOnboard: 2,
    choices: [
      {
        id: 'back',
        label: 'Вернуться и довезти',
        hint: '−12 с · репутация +5',
        effect: {
          text: 'Вернулись. Мужчина сел обратно и долго благодарил.',
          tone: 'good',
          time: -12,
          reputation: 5,
        },
      },
      {
        id: 'forward',
        label: 'Ехать дальше',
        hint: '+2 с · репутация −4',
        effect: {
          text: 'Поехали дальше. В спину смотрели молча.',
          tone: 'bad',
          time: 2,
          reputation: -4,
        },
      },
    ],
  },
];

/** Найти определение события по id. */
export function eventById(id: string): SideEventDef | undefined {
  return SIDE_EVENTS.find((e) => e.id === id);
}

/** Минимальный зазор между событиями одного рейса, в дорожных пикселях. */
const MIN_EVENT_GAP = 12_000;
/** Сколько событий максимум за рейс: больше — уже не выбор, а поток карточек. */
const EVENTS_PER_RUN = 5;

function shuffle<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * План событий на рейс: детерминированный от seed и номера рейса.
 * Якорные события (трамвай, перекрытие) остаются всегда, остальные
 * выбираются с зазором, чтобы карточки не шли подряд.
 */
export function planEvents(seed: number, runIndex = 0, target = EVENTS_PER_RUN): string[] {
  const rng = makeRng((seed ^ Math.imul(runIndex + 1, 2_654_435_761)) >>> 0);
  const pool = SIDE_EVENTS.filter((e) => !e.runs || e.runs.includes(runIndex));
  const picked = pool.filter((e) => e.always);
  const rest = shuffle(pool.filter((e) => !e.always), rng);

  const fill = (gap: number): void => {
    for (const event of rest) {
      if (picked.length >= target) return;
      if (picked.some((p) => p.id === event.id)) continue;
      if (picked.every((p) => Math.abs(p.at - event.at) >= gap)) picked.push(event);
    }
  };
  fill(MIN_EVENT_GAP);
  if (picked.length < target) fill(7_000);
  if (picked.length < target) fill(0);

  return picked.sort((a, b) => a.at - b.at).map((e) => e.id);
}
