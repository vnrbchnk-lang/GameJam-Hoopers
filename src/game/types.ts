import type { WeatherId } from './weather';

export type DistrictId = 'center' | 'bridge' | 'left';

export type PassengerKind =
  | 'student'
  | 'worker'
  | 'babushka'
  | 'musician'
  | 'cat';

export interface Passenger {
  id: string;
  kind: PassengerKind;
  name: string;
  /** Реплика при посадке. */
  line: string;
  /** Реплика при выходе. */
  thanks: string;
  /** Строка для финальной газеты. */
  story: string;
  /** Индекс остановки, где садится. */
  from: number;
  /** Индекс остановки, где выходит. */
  to: number;
  /** Сквозной персонаж с именем и историей. */
  named: boolean;
}

/** Просьба пассажира остановиться по пути, вне обычной остановки. */
export interface SideRequest {
  id: string;
  passengerId: string;
  passengerName: string;
  /** Позиция точки вдоль маршрута. */
  z: number;
  /** Радиус кармана, порог скорости и чаевые — из RouteDef. */
  zone?: number;
  speed?: number;
  tip?: number;
  status: 'announced' | 'done' | 'failed';
}

export interface StopDef {
  id: string;
  name: string;
  short: string;
  /** Позиция вдоль маршрута, в дорожных пикселях. */
  at: number;
  /** Пул именных пассажиров из каталога CAST. */
  cast: string[];
  /** Сколько именных из пула сажаем на этом рейсе. */
  castCount?: number;
  /** Сколько безымянных пассажиров добавляет генератор. */
  extra: number;
  blurb: string;
  crowd: PassengerKind[];
}

export interface DistrictDef {
  id: DistrictId;
  name: string;
  subtitle: string;
  from: number;
  to: number;
}

export interface RadioLine {
  at: number;
  text: string;
}

export type TrafficLightPhase = 'red' | 'yellow' | 'green';

/** Светофор на маршруте: позиция и сдвиг фазы, чтобы огни не мигали хором. */
export interface TrafficLightDef {
  id: string;
  at: number;
  offset: number;
}

export interface TrafficLightState {
  id: string;
  at: number;
  phase: TrafficLightPhase;
  /** Секунд до следующей фазы. */
  left: number;
  /** Игрок полностью проехал зебру — второй раз не штрафуем. */
  playerPassed: boolean;
}

export type LandmarkKind =
  | 'theater'
  | 'factory'
  | 'depot'
  | 'sign'
  | 'gates'
  | 'fire-tower'
  | 'museum'
  | 'circus'
  | 'station'
  | 'church'
  | 'lyuba';

/** Крупный объект города на фоне: театр, завод, автопарк, плакат. */
export interface LandmarkDef {
  kind: LandmarkKind;
  at: number;
  /** Смещение по X от маршрутки, в мировых пикселях. */
  offset?: number;
  /** Масштаб относительно базового. */
  scale?: number;
  title?: string;
  subtitle?: string;
}

/** Остановка по просьбе пассажира: ларёк, аптека, рынок. */
export interface SideRequestDef {
  id: string;
  z: number;
  announceZ?: number;
  zone?: number;
  speed?: number;
  tip: number;
  reputation: number;
  /** Своя реплика; иначе берётся по типу пассажира. */
  line?: string;
  /** Требовать именного пассажира в салоне. */
  requiresNamed?: boolean;
}

/** Особые точки маршрута: снегоуборщик, автобус, ремонт. */
export interface RouteSpecials {
  plowFrom: number;
  plowTo: number;
  busFrom: number;
  busTo: number;
  roadworksFrom: number;
  roadworksTo: number;
  roadworksAt: number;
}

export interface RouteDef {
  id: string;
  name: string;
  length: number;
  finalAt: number;
  capacity: number;
  fare: number;
  stops: StopDef[];
  districts: DistrictDef[];
  radio: RadioLine[];
  lights: TrafficLightDef[];
  startClock: number;
  duration: number;
  landmarks: LandmarkDef[];
  sideRequests: SideRequestDef[];
  specials: RouteSpecials;
}

/** Параметры одного рейса: износ, время, погода и мета-бонусы автопарка. */
export interface RunOptions {
  startCondition?: number;
  startMoney?: number;
  startReputation?: number;
  /** Секунды к сменному таймеру (может быть отрицательным). */
  timeBonus?: number;
  fareMul?: number;
  /** Больше единицы — плотнее поток. */
  trafficMul?: number;
  /** Множитель входящего урона: шины и ремонт снижают. */
  damageMul?: number;
  /** Выключить события (для детерминированных тестов и скриншотов). */
  events?: boolean;
  /** Секунд на выбор в событии. 0 — без авто-решения, ждём игрока. */
  eventDecisionTime?: number;
  /** События прошлых рейсов: план старается их не повторять. */
  avoidEvents?: string[];
  /** Погода вечера: снег, метель, гололёд или ясно. */
  weather?: WeatherId;
  label?: string;
}

/** Последствия выбора в дорожном событии. */
export interface EventEffect {
  tone: 'good' | 'bad' | 'neutral';
  /** Секунды: отрицательное — потеря времени. */
  time?: number;
  money?: number;
  condition?: number;
  reputation?: number;
  comboReset?: boolean;
  speedCap?: number;
  /** Флаги-последствия: их проверяют поздние события и газета. */
  flags?: string[];
}

export interface EventChoice {
  id: string;
  label: string;
  hint: string;
  effect: EventEffect;
}

export interface SideEventDef {
  id: string;
  at: number;
  title: string;
  visual: 'tram' | 'barrier' | 'evac' | 'signal' | 'wind' | 'crowd' | 'taxi' | 'rival' | 'fare' | 'snow' | 'none';
  /** Сколько людей должно быть в салоне, чтобы событие случилось. */
  requiresOnboard?: number;
  /** Условия по репутации в момент срабатывания. */
  minReputation?: number;
  maxReputation?: number;
  /** Цепочка: событие нужно, только если игрок уже сделал выбор. */
  requiresFlags?: string[];
  forbidsFlags?: string[];
  /** Маршрут, к которому относится событие. Без поля — общий город. */
  route?: string;
  choices: EventChoice[];
}

export interface PendingEvent {
  defId: string;
  title: string;
  visual: SideEventDef['visual'];
  choices: EventChoice[];
  /** Сколько секунд висит карточка до автоматического решения. */
  t: number;
  duration: number;
}

export interface EventLogEntry {
  defId: string;
  choiceId: string;
  label: string;
  tone: EventEffect['tone'];
}

export type GamePhase =
  | 'countdown'
  | 'driving'
  | 'boarding'
  | 'event'
  | 'arrived'
  | 'failed';

export interface TrafficCar {
  id: number;
  lane: number;
  laneFrom: number;
  laneTo: number;
  laneT: number;
  z: number;
  speed: number;
  kind:
    | 'car'
    | 'hatch'
    | 'truck'
    | 'bus'
    | 'snowplow'
    | 'gazelle'
    | 'paz'
    | 'retro'
    | 'uaz'
    | 'pickup'
    | 'taxi'
    | 'ambulance'
    | 'tractor'
    | 'food'
    | 'limo'
    | 'scooter'
    | 'wedding';
  color: number;
  len: number;
  height: number;
  hit: boolean;
  blink: number;
  laneChangeIn: number;
  wobble: number;
  /** Секунды до следующего гудка: не даём машине сигналить каждый кадр. */
  honkCooldown: number;
}

export interface Hazard {
  id: number;
  kind: 'pothole' | 'ice' | 'cones';
  lane: number;
  z: number;
  len: number;
  hit: boolean;
  seed: number;
}

export interface GameState {
  phase: GamePhase;
  clock: number;
  timeLeft: number;
  z: number;
  speed: number;
  lane: number;
  laneFloat: number;
  laneTarget: number;
  condition: number;
  onboard: number;
  delivered: number;
  totalWaiting: number;
  waitingLeft: number;
  money: number;
  tips: number;
  reputation: number;
  stopsServed: number;
  stopsMissed: number;
  perfectStops: number;
  combo: number;
  cleanTime: number;
  shake: number;
  flash: number;
  slip: number;
  boarding: {
    stopIndex: number;
    t: number;
    duration: number;
    stage: 'arriving' | 'loading' | 'done';
    perfect: boolean;
    /** Откуда плавно подъезжаем к табличке. */
    approachFrom?: number;
    /** Сколько длится подъезд, секунды. */
    approachDur?: number;
  } | null;
  served: boolean[];
  missed: boolean[];
  boardedAt: number[];
  /** Очереди ожидающих на остановках. Опустошаются по мере посадки. */
  queues: Passenger[][];
  onboardList: Passenger[];
  deliveredList: Passenger[];
  complaintList: Passenger[];
  /** Не влезли в салон или остались на пропущенной остановке. */
  leftBehind: number;
  sideRequest: SideRequest | null;
  /** Какие просьбы уже отработаны: следующая точка не повторяется. */
  sideRequestDone: string[];
  requestsServed: number;
  requestsFailed: number;
  pendingEvent: PendingEvent | null;
  /** Какие события выбраны на этот рейс: id в порядке маршрута. */
  eventPlan: string[];
  doneEvents: string[];
  eventLog: EventLogEntry[];
  /** Последствия выборов этого рейса. */
  flags: string[];
  nextStop: number;
  failure: string | null;
  arrivalT: number;
  traffic: TrafficCar[];
  hazards: Hazard[];
  trafficLights: TrafficLightState[];
  radioShown: number;
  events: GameEvent[];
  seed: number;
  runTime: number;
  weather: WeatherId;
}

export type GameEvent =
  | { type: 'lane'; lane: number }
  | { type: 'brake' }
  | { type: 'collision'; car: TrafficCar }
  | { type: 'redLight'; light: TrafficLightState; fine: number }
  | { type: 'honk'; car: TrafficCar; gap: number; ahead: boolean }
  | { type: 'pothole'; hazard: Hazard }
  | { type: 'ice' }
  | { type: 'cones'; hazard: Hazard }
  | { type: 'board'; stopIndex: number; boarded: number; dropped: number; perfect: boolean; boardedPeople: Passenger[]; droppedPeople: Passenger[] }
  | { type: 'leftBehind'; stopIndex: number; count: number }
  | { type: 'complaint'; passenger: Passenger; stopIndex: number }
  | { type: 'request'; request: SideRequest; text: string }
  | { type: 'requestDone'; request: SideRequest; tip: number }
  | { type: 'requestFailed'; request: SideRequest }
  | { type: 'event'; event: PendingEvent }
  | {
      type: 'eventResult';
      eventId: string;
      choiceId: string;
      label: string;
      effect: EventEffect;
    }
  | { type: 'reputation'; amount: number; reason: string }
  | { type: 'miss'; stopIndex: number }
  | { type: 'tip'; amount: number }
  | { type: 'radio'; text: string }
  | { type: 'combo'; level: number }
  | { type: 'arrive' }
  | { type: 'fail'; reason: string }
  | { type: 'milestone'; z: number }

export interface ResultPerson {
  id: string;
  name: string;
  kind: PassengerKind;
  story: string;
  named: boolean;
}

export interface RunResult {
  win: boolean;
  reason: string | null;
  delivered: number;
  totalWaiting: number;
  money: number;
  condition: number;
  reputation: number;
  timeLeft: number;
  runTime: number;
  stopsServed: number;
  stopsMissed: number;
  perfectStops: number;
  complaints: number;
  leftBehind: number;
  requestsServed: number;
  requestsFailed: number;
  events: EventLogEntry[];
  people: ResultPerson[];
  stars: number;
  score: number;
  /** Из чего сложились очки: без скрытой арифметики на экране итогов. */
  scoreParts: { label: string; value: number }[];
}
