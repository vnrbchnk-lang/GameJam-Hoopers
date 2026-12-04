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
  /** Позиция ларька вдоль маршрута. */
  z: number;
  status: 'announced' | 'done' | 'failed';
}

export interface StopDef {
  id: string;
  name: string;
  short: string;
  /** Позиция вдоль маршрута, в дорожных пикселях. */
  at: number;
  /** Id именных пассажиров из каталога CAST. */
  cast: string[];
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
  startClock: number;
  duration: number;
}

export type GamePhase = 'countdown' | 'driving' | 'boarding' | 'arrived' | 'failed';

export interface TrafficCar {
  id: number;
  lane: number;
  laneFrom: number;
  laneTo: number;
  laneT: number;
  z: number;
  speed: number;
  kind: 'car' | 'hatch' | 'truck' | 'bus' | 'snowplow' | 'gazelle' | 'paz';
  color: number;
  len: number;
  height: number;
  hit: boolean;
  blink: number;
  laneChangeIn: number;
  wobble: number;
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
  hinted: boolean[];
  boardedAt: number[];
  /** Очереди ожидающих на остановках. Опустошаются по мере посадки. */
  queues: Passenger[][];
  onboardList: Passenger[];
  deliveredList: Passenger[];
  complaintList: Passenger[];
  /** Не влезли в салон или остались на пропущенной остановке. */
  leftBehind: number;
  sideRequest: SideRequest | null;
  requestsServed: number;
  requestsFailed: number;
  nextStop: number;
  tutorial: number;
  tutorialDone: boolean;
  failure: string | null;
  arrivalT: number;
  traffic: TrafficCar[];
  hazards: Hazard[];
  radioShown: number;
  events: GameEvent[];
  seed: number;
  runTime: number;
}

export type GameEvent =
  | { type: 'lane'; lane: number }
  | { type: 'brake' }
  | { type: 'collision'; car: TrafficCar }
  | { type: 'pothole'; hazard: Hazard }
  | { type: 'ice' }
  | { type: 'cones'; hazard: Hazard }
  | { type: 'board'; stopIndex: number; boarded: number; dropped: number; perfect: boolean; boardedPeople: Passenger[]; droppedPeople: Passenger[] }
  | { type: 'leftBehind'; stopIndex: number; count: number }
  | { type: 'complaint'; passenger: Passenger; stopIndex: number }
  | { type: 'request'; request: SideRequest; text: string }
  | { type: 'requestDone'; request: SideRequest; tip: number }
  | { type: 'requestFailed'; request: SideRequest }
  | { type: 'miss'; stopIndex: number }
  | { type: 'tip'; amount: number }
  | { type: 'radio'; text: string }
  | { type: 'combo'; level: number }
  | { type: 'arrive' }
  | { type: 'fail'; reason: string }
  | { type: 'milestone'; z: number }
  | { type: 'hint'; text: string };

export interface ResultPerson {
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
  timeLeft: number;
  runTime: number;
  stopsServed: number;
  stopsMissed: number;
  perfectStops: number;
  complaints: number;
  leftBehind: number;
  requestsServed: number;
  requestsFailed: number;
  people: ResultPerson[];
  stars: number;
  score: number;
}
