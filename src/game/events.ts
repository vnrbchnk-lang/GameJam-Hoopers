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
    title: 'Трамвай на переезде',
    visual: 'tram',
    choices: [
      {
        id: 'wait',
        label: 'Подождать трамвай',
        hint: '−9 с · репутация +2',
        effect: {
          tone: 'good',
          time: -9,
          reputation: 2,
          flags: ['waited_tram'],
        },
      },
      {
        id: 'dash',
        label: 'Проскочить перед ним',
        hint: '+4 с · состояние −7 · репутация −3',
        effect: {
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
    visual: 'barrier',
    choices: [
      {
        id: 'detour',
        label: 'Крюк через дворы',
        hint: '−12 с · −35 ₽ на топливо',
        effect: {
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
    visual: 'evac',
    choices: [
      {
        id: 'second-row',
        label: 'Встать вторым рядом',
        hint: '−8 с · репутация +2',
        effect: {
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
    visual: 'signal',
    choices: [
      {
        id: 'yield',
        label: 'Пропустить поток',
        hint: '−10 с · репутация +2',
        effect: {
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
    visual: 'wind',
    choices: [
      {
        id: 'slow',
        label: 'Сбросить скорость',
        hint: '−8 с · репутация +1',
        effect: {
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
    visual: 'none',
    requiresOnboard: 3,
    choices: [
      {
        id: 'pharmacy',
        label: 'Остановиться у аптеки',
        hint: '−14 с · репутация +7',
        effect: {
          tone: 'good',
          time: -14,
          reputation: 7,
          flags: ['helped_faint'],
        },
      },
      {
        id: 'drive-on',
        label: 'Довезти до Заводской',
        hint: '+4 с · репутация −5',
        effect: {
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
    visual: 'crowd',
    choices: [
      {
        id: 'wait',
        label: 'Пропустить людей',
        hint: '−7 с · репутация +2',
        effect: {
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
    visual: 'taxi',
    choices: [
      {
        id: 'behind',
        label: 'Держаться позади',
        hint: '−6 с · репутация +1',
        effect: {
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
          tone: 'bad',
          time: 3,
          condition: -5,
          reputation: -2,
          comboReset: true,
          speedCap: 50,
          flags: ['taxi_race'],
        },
      },
    ],
  },
  {
    id: 'rival',
    at: 52_000,
    title: 'Конкурент на остановке',
    visual: 'rival',
    choices: [
      {
        id: 'yield',
        label: 'Уступить и встать следом',
        hint: '−9 с · репутация +3',
        effect: {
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
    visual: 'fare',
    requiresOnboard: 4,
    choices: [
      {
        id: 'wait',
        label: 'Подождать, пока рассчитаются',
        hint: '−5 с · +45 ₽ · репутация +2',
        effect: {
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
    visual: 'snow',
    choices: [
      {
        id: 'behind',
        label: 'Держаться позади',
        hint: '−10 с · репутация +2',
        effect: {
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
    title: 'Час пик на Площади',
    visual: 'crowd',
    choices: [
      {
        id: 'edge',
        label: 'Красться по краю',
        hint: '−8 с · репутация +2',
        effect: {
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
    title: 'Последний рейс',
    visual: 'crowd',
    requiresOnboard: 1,
    choices: [
      {
        id: 'wait',
        label: 'Подождать бегущего',
        hint: '−8 с · репутация +4',
        effect: {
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
    visual: 'crowd',
    requiresOnboard: 2,
    choices: [
      {
        id: 'back',
        label: 'Вернуться и довезти',
        hint: '−12 с · репутация +5',
        effect: {
          tone: 'good',
          time: -12,
          reputation: 5,
          flags: ['returned_lost'],
        },
      },
      {
        id: 'forward',
        label: 'Ехать дальше',
        hint: '+2 с · репутация −4',
        effect: {
          tone: 'bad',
          time: 2,
          reputation: -4,
        },
      },
    ],
  },
  {
    id: 'dog',
    at: 28_000,
    title: 'Собака на дороге',
    visual: 'crowd',
    choices: [
      {
        id: 'stop',
        label: 'Остановиться и пропустить',
        hint: '−6 с · репутация +3',
        effect: {
          tone: 'good',
          time: -6,
          reputation: 3,
        },
      },
      {
        id: 'around',
        label: 'Объехать по соседней',
        hint: '+2 с · состояние −3 · репутация −1',
        effect: {
          tone: 'bad',
          time: 2,
          condition: -3,
          reputation: -1,
          comboReset: true,
          speedCap: 40,
        },
      },
    ],
  },
  {
    id: 'sale',
    at: 44_000,
    title: 'Пирожки у ларька',
    visual: 'fare',
    choices: [
      {
        id: 'stop',
        label: 'Прижаться и взять партию',
        hint: '−7 с · +60 ₽ · репутация +2',
        effect: {
          tone: 'good',
          time: -7,
          money: 60,
          reputation: 2,
        },
      },
      {
        id: 'pass',
        label: 'Ехать по расписанию',
        hint: '+2 с · репутация −1',
        effect: {
          tone: 'bad',
          time: 2,
          reputation: -1,
        },
      },
    ],
  },
  {
    id: 'snowball',
    at: 70_000,
    title: 'Дети у горки',
    visual: 'crowd',
    choices: [
      {
        id: 'slow',
        label: 'Сбросить скорость',
        hint: '−5 с · репутация +2',
        effect: {
          tone: 'good',
          time: -5,
          reputation: 2,
        },
      },
      {
        id: 'fast',
        label: 'Проехать быстро',
        hint: '+2 с · состояние −3 · репутация −2',
        effect: {
          tone: 'bad',
          time: 2,
          condition: -3,
          reputation: -2,
          comboReset: true,
          speedCap: 45,
        },
      },
    ],
  },
  {
    id: 'ambulance',
    at: 90_000,
    title: 'Скорая сзади',
    visual: 'taxi',
    choices: [
      {
        id: 'yield',
        label: 'Прижаться и пропустить',
        hint: '−7 с · репутация +4',
        effect: {
          tone: 'good',
          time: -7,
          reputation: 4,
        },
      },
      {
        id: 'hold',
        label: 'Держать полосу',
        hint: '+2 с · состояние −4 · репутация −4',
        effect: {
          tone: 'bad',
          time: 2,
          condition: -4,
          reputation: -4,
          comboReset: true,
          speedCap: 40,
        },
      },
    ],
  },
  {
    id: 'bag',
    at: 108_000,
    title: 'Забытая сумка',
    visual: 'fare',
    requiresOnboard: 2,
    choices: [
      {
        id: 'back',
        label: 'Вернуться на остановку',
        hint: '−9 с · репутация +4',
        effect: {
          tone: 'good',
          time: -9,
          reputation: 4,
        },
      },
      {
        id: 'keep',
        label: 'Отвезти в автопарк',
        hint: '+1 с · репутация −2',
        effect: {
          tone: 'bad',
          time: 1,
          reputation: -2,
        },
      },
    ],
  },
  {
    id: 'photo',
    at: 130_000,
    title: 'Фотограф на мосту',
    visual: 'crowd',
    choices: [
      {
        id: 'slow',
        label: 'Сбавить и объехать',
        hint: '−5 с · репутация +2',
        effect: {
          tone: 'good',
          time: -5,
          reputation: 2,
        },
      },
      {
        id: 'horn',
        label: 'Пошуметь и проехать',
        hint: '+1 с · репутация −2',
        effect: {
          tone: 'bad',
          time: 1,
          reputation: -2,
        },
      },
    ],
  },
  {
    id: 'gates',
    at: 8_000,
    route: 'evening-347',
    title: 'Свадьба у Тарских ворот',
    visual: 'crowd',
    choices: [
      {
        id: 'honk',
        label: 'Гуднуть на счастье',
        hint: '−1 с · репутация +3',
        effect: {
          tone: 'good',
          time: -1,
          reputation: 3,
        },
      },
      {
        id: 'quiet',
        label: 'Проехать тихо',
        hint: '+1 с · репутация −1',
        effect: {
          tone: 'neutral',
          time: 1,
          reputation: -1,
        },
      },
    ],
  },
  {
    id: 'tire',
    at: 50_000,
    route: 'evening-347',
    title: 'Шиномонтаж у Площади',
    visual: 'fare',
    choices: [
      {
        id: 'fix',
        label: 'Заехать на подъёмник',
        hint: '−12 с · −40 ₽ · кузов +8',
        effect: {
          tone: 'good',
          time: -12,
          money: -40,
          condition: 8,
          reputation: 1,
        },
      },
      {
        id: 'skip',
        label: 'Ехать дальше',
        hint: '+2 с · без ремонта',
        effect: {
          tone: 'neutral',
          time: 2,
        },
      },
    ],
  },
  {
    id: 'express',
    at: 100_000,
    title: 'На электричку',
    visual: 'taxi',
    requiresOnboard: 2,
    choices: [
      {
        id: 'rush',
        label: 'Поднажать',
        hint: '+5 с · кузов −5 · чаевые +70 ₽ · репутация −1',
        effect: {
          tone: 'neutral',
          time: 5,
          money: 70,
          condition: -5,
          reputation: -1,
          comboReset: true,
          speedCap: 55,
        },
      },
      {
        id: 'steady',
        label: 'Ехать ровно',
        hint: '−5 с · репутация +2',
        effect: {
          tone: 'good',
          time: -5,
          reputation: 2,
        },
      },
    ],
  },
  {
    id: 'candy',
    at: 20_000,
    title: 'Ириски от Нины Петровны',
    visual: 'crowd',
    requiresOnboard: 2,
    choices: [
      {
        id: 'take',
        label: 'Взять конфетку',
        hint: '−2 с · репутация +2',
        effect: {
          tone: 'good',
          time: -2,
          reputation: 2,
          flags: ['nina_friend'],
        },
      },
      {
        id: 'refuse',
        label: 'Смотреть на дорогу',
        hint: '+1 с · без перемен',
        effect: {
          tone: 'neutral',
          time: 1,
        },
      },
    ],
  },
  {
    id: 'nina-kiosk',
    at: 119_000,
    title: 'Нина Петровна просит к ларьку',
    visual: 'fare',
    requiresFlags: ['nina_friend'],
    choices: [
      {
        id: 'stop',
        label: 'Прижаться и подождать',
        hint: '−8 с · +50 ₽ · репутация +3',
        effect: {
          tone: 'good',
          time: -8,
          money: 50,
          reputation: 3,
          flags: ['nina_thanked'],
        },
      },
      {
        id: 'later',
        label: 'Извиниться и ехать',
        hint: '+2 с · репутация −2',
        effect: {
          tone: 'bad',
          time: 2,
          reputation: -2,
          flags: ['nina_offended'],
        },
      },
    ],
  },
  {
    id: 'regulars',
    at: 44_000,
    title: 'Постоянные пассажиры',
    visual: 'crowd',
    minReputation: 70,
    choices: [
      {
        id: 'greet',
        label: 'Поздороваться с каждым',
        hint: '−4 с · +30 ₽ · репутация +3',
        effect: {
          tone: 'good',
          time: -4,
          money: 30,
          reputation: 3,
        },
      },
      {
        id: 'schedule',
        label: 'Ехать по расписанию',
        hint: '+2 с · репутация −2',
        effect: {
          tone: 'bad',
          time: 2,
          reputation: -2,
        },
      },
    ],
  },
  {
    id: 'inspector',
    at: 71_000,
    title: 'Контролёр на остановке',
    visual: 'crowd',
    maxReputation: 35,
    choices: [
      {
        id: 'papers',
        label: 'Показать документы',
        hint: '−9 с · репутация +1',
        effect: {
          tone: 'neutral',
          time: -9,
          reputation: 1,
          flags: ['checked'],
        },
      },
      {
        id: 'argue',
        label: 'Спорить и ехать',
        hint: '+3 с · репутация −4',
        effect: {
          tone: 'bad',
          time: 3,
          reputation: -4,
        },
      },
    ],
  },
  {
    id: 'taxi-block',
    at: 102_000,
    title: 'Таксист возвращается',
    visual: 'taxi',
    requiresFlags: ['taxi_race'],
    choices: [
      {
        id: 'yield',
        label: 'Пропустить и извиниться',
        hint: '−5 с · репутация +2',
        effect: {
          tone: 'good',
          time: -5,
          reputation: 2,
        },
      },
      {
        id: 'hold',
        label: 'Держать полосу',
        hint: '+2 с · кузов −5 · репутация −2',
        effect: {
          tone: 'bad',
          time: 2,
          condition: -5,
          reputation: -2,
          comboReset: true,
        },
      },
    ],
  },
  {
    id: 'grateful',
    at: 133_000,
    title: 'Слух о добром водителе',
    visual: 'crowd',
    requiresFlags: ['helped_faint'],
    choices: [
      {
        id: 'free',
        label: 'Подвезти бесплатно',
        hint: '−3 с · −30 ₽ · репутация +4',
        effect: {
          tone: 'good',
          time: -3,
          money: -30,
          reputation: 4,
        },
      },
      {
        id: 'ticket',
        label: 'По билету, как всех',
        hint: '+1 с · +20 ₽ · репутация +1',
        effect: {
          tone: 'neutral',
          time: 1,
          money: 20,
          reputation: 1,
        },
      },
    ],
  },
  {
    id: 'radio-praise',
    at: 56_000,
    title: 'Диспетчер хвалит в эфире',
    visual: 'none',
    minReputation: 60,
    choices: [
      {
        id: 'modest',
        label: 'Скромно согласиться',
        hint: '−1 с · репутация +1',
        effect: {
          tone: 'good',
          time: -1,
          reputation: 1,
        },
      },
      {
        id: 'joke',
        label: 'Пошутить в ответ',
        hint: '−2 с · репутация +2',
        effect: {
          tone: 'good',
          time: -2,
          reputation: 2,
        },
      },
    ],
  },
  {
    id: 'night-owl',
    at: 138_000,
    title: 'Ночной пассажир',
    visual: 'crowd',
    maxReputation: 40,
    choices: [
      {
        id: 'drive',
        label: 'Довезти до конечной',
        hint: '−6 с · +40 ₽ · репутация +4',
        effect: {
          tone: 'good',
          time: -6,
          money: 40,
          reputation: 4,
        },
      },
      {
        id: 'drop',
        label: 'Высадить у моста',
        hint: '+2 с · репутация −5',
        effect: {
          tone: 'bad',
          time: 2,
          reputation: -5,
        },
      },
    ],
  },
  {
    id: 'lyuba',
    at: 36_000,
    route: 'evening-347',
    title: 'Любочка у голубей',
    visual: 'crowd',
    choices: [
      {
        id: 'photo',
        label: 'Сфотографировать на память',
        hint: '−4 с · репутация +3',
        effect: {
          tone: 'good',
          time: -4,
          reputation: 3,
          flags: ['lyuba_photo'],
        },
      },
      {
        id: 'pass',
        label: 'Проехать по расписанию',
        hint: '+1 с · репутация −1',
        effect: {
          tone: 'bad',
          time: 1,
          reputation: -1,
        },
      },
    ],
  },
  {
    id: 'amur-fog',
    at: 34_000,
    route: 'night-amur',
    title: 'Туман с Иртыша',
    visual: 'wind',
    choices: [
      {
        id: 'slow',
        label: 'Сбросить и включить дворники',
        hint: '−7 с · репутация +2',
        effect: {
          tone: 'good',
          time: -7,
          reputation: 2,
        },
      },
      {
        id: 'hold',
        label: 'Держать курс по памяти',
        hint: '+3 с · кузов −5',
        effect: {
          tone: 'bad',
          time: 3,
          condition: -5,
          comboReset: true,
          speedCap: 45,
        },
      },
    ],
  },
  {
    id: 'night-bus',
    at: 64_000,
    route: 'night-amur',
    title: 'Ночной автобус',
    visual: 'rival',
    choices: [
      {
        id: 'behind',
        label: 'Встать следом',
        hint: '−8 с · репутация +2',
        effect: {
          tone: 'good',
          time: -8,
          reputation: 2,
        },
      },
      {
        id: 'pass',
        label: 'Обогнать по правой',
        hint: '+3 с · кузов −6 · репутация −2',
        effect: {
          tone: 'bad',
          time: 3,
          condition: -6,
          reputation: -2,
          comboReset: true,
          speedCap: 50,
        },
      },
    ],
  },
  {
    id: 'chkalovsk-market',
    at: 114_000,
    route: 'night-amur',
    title: 'Ночной рынок',
    visual: 'fare',
    choices: [
      {
        id: 'stop',
        label: 'Прижаться, люди с сумками',
        hint: '−6 с · +40 ₽ · репутация +2',
        effect: {
          tone: 'good',
          time: -6,
          money: 40,
          reputation: 2,
        },
      },
      {
        id: 'pass',
        label: 'Проехать мимо',
        hint: '+2 с · репутация −2',
        effect: {
          tone: 'bad',
          time: 2,
          reputation: -2,
        },
      },
    ],
  },
  {
    id: 'last-stop',
    at: 142_000,
    route: 'night-amur',
    title: 'Последняя остановка',
    visual: 'crowd',
    requiresOnboard: 1,
    choices: [
      {
        id: 'wait',
        label: 'Подождать, пока все выйдут',
        hint: '−5 с · репутация +3',
        effect: {
          tone: 'good',
          time: -5,
          reputation: 3,
        },
      },
      {
        id: 'hurry',
        label: 'Поторопить',
        hint: '+1 с · репутация −3',
        effect: {
          tone: 'bad',
          time: 1,
          reputation: -3,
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
 * План событий на рейс: детерминированный от seed и памяти прошлых рейсов.
 * Сначала берутся события, которых давно не было, потом — знакомые.
 * Зазор не даёт карточкам идти подряд.
 */
export function planEvents(
  seed: number,
  avoid: string[] = [],
  target = EVENTS_PER_RUN,
  routeId?: string,
): string[] {
  const rng = makeRng(seed >>> 0);
  const pool = routeId
    ? SIDE_EVENTS.filter((event) => !event.route || event.route === routeId)
    : SIDE_EVENTS;
  const avoidSet = new Set(avoid);
  const fresh = shuffle(pool.filter((e) => !avoidSet.has(e.id)), rng);
  const stale = shuffle(pool.filter((e) => avoidSet.has(e.id)), rng);
  const picked: SideEventDef[] = [];

  const fill = (items: SideEventDef[], gap: number): void => {
    for (const event of items) {
      if (picked.length >= target) return;
      if (picked.some((p) => p.id === event.id)) continue;
      if (picked.every((p) => Math.abs(p.at - event.at) >= gap)) picked.push(event);
    }
  };
  fill(fresh, MIN_EVENT_GAP);
  if (picked.length < target) fill(stale, MIN_EVENT_GAP);
  if (picked.length < target) fill([...fresh, ...stale], 7_000);
  if (picked.length < target) fill([...fresh, ...stale], 0);

  return picked.sort((a, b) => a.at - b.at).map((e) => e.id);
}
