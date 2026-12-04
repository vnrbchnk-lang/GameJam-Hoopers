export type DistrictId = 'center' | 'bridge' | 'left';

export interface StopDef {
  id: string;
  name: string;
  short: string;
  /** Позиция вдоль маршрута, в дорожных пикселях. */
  at: number;
  waiting: number;
  dropoff: number;
  blurb: string;
  crowd: PassengerKind[];
}

export type PassengerKind =
  | 'student'
  | 'worker'
  | 'babushka'
  | 'musician'
  | 'cat';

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
  kind: 'car' | 'hatch' | 'truck' | 'bus' | 'snowplow';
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
  kind: 'pothole' | 'ice';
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
  } | null;
  served: boolean[];
  missed: boolean[];
  hinted: boolean[];
  boardedAt: number[];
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
  | { type: 'board'; stopIndex: number; boarded: number; dropped: number; perfect: boolean }
  | { type: 'miss'; stopIndex: number }
  | { type: 'tip'; amount: number }
  | { type: 'radio'; text: string }
  | { type: 'combo'; level: number }
  | { type: 'arrive' }
  | { type: 'fail'; reason: string }
  | { type: 'milestone'; z: number }
  | { type: 'hint'; text: string };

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
  stars: number;
  score: number;
}
