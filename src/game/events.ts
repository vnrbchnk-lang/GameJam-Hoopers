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
  {
    id: 'dog',
    at: 28_000,
    title: 'Собака на дороге',
    radio: 'Собака выбежала на дорогу. Держи ухо востро.',
    prompt: 'Рыжий пёс стоит между полосами и смотрит на фары.',
    visual: 'crowd',
    choices: [
      {
        id: 'stop',
        label: 'Остановиться и пропустить',
        hint: '−6 с · репутация +3',
        effect: {
          text: 'Пёс перебежал и сел у тротуара. В салоне заулыбались.',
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
          text: 'Объехали. Пёс метнулся в сторону, пассажиры охнули.',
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
    radio: 'У ларька горячие пирожки. Пассажиры оживились.',
    prompt: 'Очередь у ларька машет маршрутке. До остановки ещё далеко.',
    visual: 'fare',
    choices: [
      {
        id: 'stop',
        label: 'Прижаться и взять партию',
        hint: '−7 с · +60 ₽ · репутация +2',
        effect: {
          text: 'Взяли партию горячих. В салоне запахло тестом и корицей.',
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
          text: 'Проехали мимо. Кто-то вздохнул про пирожки.',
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
    radio: 'У горки дети. Не гони, слышишь?',
    prompt: 'Снежки летят через дорогу, один уже стукнул по стеклу.',
    visual: 'crowd',
    choices: [
      {
        id: 'slow',
        label: 'Сбросить скорость',
        hint: '−5 с · репутация +2',
        effect: {
          text: 'Проехали медленно. Дети помахали вслед.',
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
          text: 'Проскочили. Ещё один снежок догнал борт.',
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
    radio: 'Сзади скорая с мигалкой. Уступи.',
    prompt: 'Синий свет бьёт в зеркала. Дорога узкая, но разъехаться можно.',
    visual: 'taxi',
    choices: [
      {
        id: 'yield',
        label: 'Прижаться и пропустить',
        hint: '−7 с · репутация +4',
        effect: {
          text: 'Прижались. Скорая прошла, водитель поднял руку.',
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
          text: 'Не уступили. Скорая объехала по сугробу, сигнал ещё долго звенел.',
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
    radio: 'В салоне забыли сумку. Что с ней?',
    prompt: 'На сиденье осталась сумка с продуктами. Хозяин уже далеко.',
    visual: 'fare',
    requiresOnboard: 2,
    choices: [
      {
        id: 'back',
        label: 'Вернуться на остановку',
        hint: '−9 с · репутация +4',
        effect: {
          text: 'Вернулись. Хозяин сумки уже ждал на остановке.',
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
          text: 'Сумка поехала в автопарк. Хозяин остался ни с чем.',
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
    radio: 'На мосту кто-то снимает закат. Аккуратнее.',
    prompt: 'Человек с штативом стоит у самой кромки. Красивый кадр, опасное место.',
    visual: 'crowd',
    choices: [
      {
        id: 'slow',
        label: 'Сбавить и объехать',
        hint: '−5 с · репутация +2',
        effect: {
          text: 'Объехали тихо. Фотограф поймал кадр и кивнул.',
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
          text: 'Гуднули. Штатив качнулся, кадр пропал.',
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
    title: 'Свадьба у Тарских ворот',
    radio: 'У Тарских ворот свадьба. Гудни, если не жалко.',
    prompt: 'Молодожёны машут маршрутке и просят сигнал на счастье.',
    visual: 'crowd',
    choices: [
      {
        id: 'honk',
        label: 'Гуднуть на счастье',
        hint: '−1 с · репутация +3',
        effect: {
          text: 'Гуднули. Свадьба зааплодировала, кто-то снял видео.',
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
          text: 'Проехали тихо. Молодожёны проводили маршрутку взглядом.',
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
    title: 'Шиномонтаж у Площади',
    radio: 'Справа шиномонтаж. Мужик машет: подтянет за десять минут.',
    prompt: 'Кузов поскрипывает, а мастер уже поднял домкрат.',
    visual: 'fare',
    choices: [
      {
        id: 'fix',
        label: 'Заехать на подъёмник',
        hint: '−12 с · −40 ₽ · кузов +8',
        effect: {
          text: 'Мастер подтянул и подкачал. Маршрутка поехала мягче.',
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
          text: 'Проехали мимо. Мастер пожал плечами.',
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
    radio: 'Пассажир просит поднажать: электричка через двадцать минут.',
    prompt: 'Мужчина с рюкзаком смотрит на часы и на дорогу.',
    visual: 'taxi',
    requiresOnboard: 2,
    choices: [
      {
        id: 'rush',
        label: 'Поднажать',
        hint: '+5 с · кузов −5 · чаевые +70 ₽ · репутация −1',
        effect: {
          text: 'Поднажали. Пассажир успел, оставил чаевые и выдохнул.',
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
          text: 'Ехали ровно. Пассажир нервничал, но в салоне было спокойно.',
          tone: 'good',
          time: -5,
          reputation: 2,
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
): string[] {
  const rng = makeRng(seed >>> 0);
  const pool = SIDE_EVENTS;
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
