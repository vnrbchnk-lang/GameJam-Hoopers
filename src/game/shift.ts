import type { RunOptions, RunResult } from './types';
import { clamp } from '../utils/math';

/**
 * Мета-смена: один вечер = три рейса.
 *
 * Между рейсами — автопарк №7: можно потратить выручку на ремонт,
 * шипованные шины, термос или чистый салон. Состояние и репутация
 * переходят из рейса в рейс, а финал зависит от того, как прошла смена.
 */

export type UpgradeId = 'repair' | 'tires' | 'thermos' | 'salon' | 'debt';
export type EndingId = 'legend' | 'steady' | 'survivor' | 'failed';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  cost: number;
  icon: string;
  /** Покупается один раз за смену. */
  unique: boolean;
}

export interface ShiftState {
  seed: number;
  /** Сколько рейсов уже закрыто: 0..3. */
  run: number;
  /** Кошелёк смены: выручка минус траты в автопарке. */
  money: number;
  condition: number;
  reputation: number;
  upgrades: UpgradeId[];
  results: RunResult[];
  ended: boolean;
  ending: EndingId | null;
  /** За один заезд в автопарк можно принять только одно решение. */
  purchasedThisGarage: boolean;
}

export interface ShiftTotals {
  delivered: number;
  totalWaiting: number;
  earned: number;
  wallet: number;
  condition: number;
  reputation: number;
  runTime: number;
  complaints: number;
  leftBehind: number;
  perfectStops: number;
  stars: number;
  score: number;
}

interface RunPlan {
  label: string;
  timeBonus: number;
  trafficMul: number;
  fareMul: number;
}

export const RUN_PLANS: RunPlan[] = [
  {
    label: '18:40 · вечерний рейс',
    timeBonus: 0,
    trafficMul: 1,
    fareMul: 1,
  },
  {
    label: '19:25 · час пик',
    timeBonus: -15,
    trafficMul: 1.5,
    fareMul: 1.1,
  },
  {
    label: '20:15 · последний рейс',
    timeBonus: -30,
    trafficMul: 1.2,
    fareMul: 1.25,
  },
];

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'repair',
    name: 'Ремонт в автопарке',
    desc: 'Подтянуть подвеску и заменить лампочки. +28 к состоянию.',
    cost: 320,
    icon: '✚',
    unique: false,
  },
  {
    id: 'tires',
    name: 'Шипованные шины',
    desc: 'До конца смены урон от ям, конусов и аварий снижен на 35%.',
    cost: 420,
    icon: '◉',
    unique: true,
  },
  {
    id: 'thermos',
    name: 'Термос и бутерброды',
    desc: 'Запас времени на каждый следующий рейс: +30 секунд.',
    cost: 280,
    icon: '▣',
    unique: true,
  },
  {
    id: 'salon',
    name: 'Чистый салон',
    desc: 'Помыть полы и повесить новую табличку. +9 к репутации.',
    cost: 240,
    icon: '✦',
    unique: true,
  },
  {
    id: 'debt',
    name: 'Долг автопарка',
    desc: 'Аварийный ремонт до 35 состояния без денег. −4 к репутации.',
    cost: 0,
    icon: '⌁',
    unique: true,
  },
];

export const ENDING_META: Record<
  EndingId,
  { title: string; kicker: string; text: string; stamp: string }
> = {
  legend: {
    title: 'Легенда автопарка',
    kicker: 'СМЕНА ЗАКРЫТА · ЛУЧШАЯ В ГОРОДЕ',
    text: 'Три рейса, полный салон, ни одной жалобы. Завтра тебя поставят на лучшую машину.',
    stamp: 'ЛЕГЕНДА 347',
  },
  steady: {
    title: 'Рабочая лошадка',
    kicker: 'СМЕНА ЗАКРЫТА',
    text: 'Город доехал домой. Диспетчер ставит чайник и твою фамилию в график на завтра.',
    stamp: 'СМЕНА ЗАКРЫТА',
  },
  survivor: {
    title: 'Дожили до утра',
    kicker: 'СМЕНА ЗАКРЫТА · НА ПРЕДЕЛЕ',
    text: 'Маршрутка скрипит, но рейс закрыт. Завтра — ремонт и снова в путь.',
    stamp: 'ДОЖИЛИ ДО УТРА',
  },
  failed: {
    title: 'Смена, которую забудут',
    kicker: 'СМЕНА СОРВАНА',
    text: 'Вечер не задался. Диспетчер вычеркивает рейс, а город едет дальше без нас.',
    stamp: 'СМЕНА СОРВАНА',
  },
};

export function createShift(seed: number): ShiftState {
  return {
    seed: seed >>> 0,
    run: 0,
    money: 300,
    condition: 86,
    reputation: 54,
    upgrades: [],
    results: [],
    ended: false,
    ending: null,
    purchasedThisGarage: false,
  };
}

/** Параметры следующего рейса с учётом износа и покупок. */
export function nextRunOptions(shift: ShiftState): RunOptions {
  const plan = RUN_PLANS[clamp(shift.run, 0, RUN_PLANS.length - 1)];
  const thermos = shift.upgrades.includes('thermos');
  const tires = shift.upgrades.includes('tires');
  return {
    startCondition: shift.condition,
    startReputation: shift.reputation,
    startMoney: 0,
    timeBonus: plan.timeBonus + (thermos ? 30 : 0),
    fareMul: plan.fareMul,
    trafficMul: plan.trafficMul,
    damageMul: tires ? 0.65 : 1,
    events: true,
    runIndex: clamp(shift.run, 0, RUN_PLANS.length - 1),
    label: plan.label,
  };
}

export function nextRunSeed(shift: ShiftState): number {
  return (shift.seed + shift.run * 7919) >>> 0;
}

export function nextRunLabel(shift: ShiftState): string {
  return RUN_PLANS[clamp(shift.run, 0, RUN_PLANS.length - 1)].label;
}

export function upgradeAvailable(shift: ShiftState, id: UpgradeId): boolean {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return false;
  if (def.unique && shift.upgrades.includes(id)) return false;
  // Аварийный ремонт — только когда денег на нормальный нет, а машина на дне.
  if (id === 'debt' && (shift.money >= 320 || shift.condition >= 40)) return false;
  return true;
}

/** Купить улучшение. Возвращает новое состояние или null, если нельзя. */
export function buyUpgrade(shift: ShiftState, id: UpgradeId): ShiftState | null {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return null;
  if (shift.purchasedThisGarage) return null;
  if (!upgradeAvailable(shift, id)) return null;
  if (shift.money < def.cost) return null;

  const next: ShiftState = {
    ...shift,
    money: shift.money - def.cost,
    upgrades: [...shift.upgrades, id],
    results: [...shift.results],
    purchasedThisGarage: true,
  };
  if (id === 'repair') next.condition = clamp(next.condition + 28, 1, 100);
  if (id === 'salon') next.reputation = clamp(next.reputation + 9, 0, 100);
  if (id === 'debt') {
    next.condition = Math.max(next.condition, 35);
    next.reputation = clamp(next.reputation - 4, 0, 100);
  }
  return next;
}

export function endingFor(shift: ShiftState): EndingId {
  const delivered = shift.results.reduce((sum, r) => sum + r.delivered, 0);
  const complaints = shift.results.reduce((sum, r) => sum + r.complaints, 0);
  const losses = shift.results.filter((r) => !r.win).length;
  if (losses >= 2 || shift.condition <= 0) return 'failed';
  if (
    losses === 0 &&
    shift.reputation >= 78 &&
    complaints === 0 &&
    delivered >= 55 &&
    shift.condition >= 55
  ) {
    return 'legend';
  }
  if (shift.reputation >= 62 || delivered >= 45) return 'steady';
  return 'survivor';
}

/** Закрыть рейс и решить, продолжается ли смена. */
export function completeRun(shift: ShiftState, result: RunResult): ShiftState {
  const next: ShiftState = {
    ...shift,
    run: shift.run + 1,
    money: shift.money + result.money,
    condition: result.condition,
    reputation: result.reputation,
    upgrades: [...shift.upgrades],
    results: [...shift.results, result],
    purchasedThisGarage: false,
  };
  const losses = next.results.filter((r) => !r.win).length;
  if (next.run >= RUN_PLANS.length || losses >= 2) {
    next.ended = true;
    next.ending = endingFor(next);
    return next;
  }
  // Один сорванный рейс не стирает вечер: эвакуатор привозит машину
  // в автопарк, состояние поднимают до аварийного минимума, смена идёт дальше.
  if (!result.win) {
    next.condition = Math.max(30, result.condition);
    next.reputation = clamp(result.reputation - 6, 0, 100);
    next.ended = false;
    next.ending = null;
  }
  return next;
}

export function shiftTotals(shift: ShiftState): ShiftTotals {
  const results = shift.results;
  const delivered = results.reduce((sum, r) => sum + r.delivered, 0);
  const totalWaiting = results.reduce((sum, r) => sum + r.totalWaiting, 0);
  const earned = results.reduce((sum, r) => sum + r.money, 0);
  const runTime = results.reduce((sum, r) => sum + r.runTime, 0);
  const complaints = results.reduce((sum, r) => sum + r.complaints, 0);
  const leftBehind = results.reduce((sum, r) => sum + r.leftBehind, 0);
  const perfectStops = results.reduce((sum, r) => sum + r.perfectStops, 0);
  const won = results.filter((r) => r.win).length;
  const stars = won === 0
    ? 0
    : clamp(
        Math.round(results.reduce((sum, r) => sum + r.stars, 0) / Math.max(1, won)),
        1,
        3,
      );
  const baseScore = results.reduce((sum, r) => sum + r.score, 0);
  const endingBonus =
    shift.ending === 'legend' ? 600 : shift.ending === 'steady' ? 300 : 0;
  const score = Math.round(
    baseScore +
      shift.reputation * 14 +
      shift.money * 0.4 +
      stars * 120 +
      endingBonus,
  );
  return {
    delivered,
    totalWaiting,
    earned,
    wallet: shift.money,
    condition: shift.condition,
    reputation: shift.reputation,
    runTime,
    complaints,
    leftBehind,
    perfectStops,
    stars,
    score,
  };
}

export function shiftResultPeople(shift: ShiftState, limit = 3): RunResult['people'] {
  const seen = new Set<string>();
  const people: RunResult['people'] = [];
  for (const result of shift.results) {
    for (const person of result.people) {
      const key = `${person.name}:${person.story}`;
      if (seen.has(key)) continue;
      seen.add(key);
      people.push(person);
    }
  }
  return people.slice(0, limit);
}
