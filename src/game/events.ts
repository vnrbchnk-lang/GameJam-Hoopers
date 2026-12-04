import type { SideEventDef } from './types';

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
];

/** Найти определение события по id. */
export function eventById(id: string): SideEventDef | undefined {
  return SIDE_EVENTS.find((e) => e.id === id);
}
