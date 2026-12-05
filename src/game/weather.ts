import { makeRng } from '../utils/math';

export type WeatherId = 'clear' | 'snow' | 'blizzard' | 'ice';

export interface WeatherDef {
  id: WeatherId;
  label: string;
  short: string;
  /** Множитель крейсерской скорости: в метель едешь осторожнее. */
  speedMul: number;
  /** Множитель урона от ям, конусов и машин. */
  damageMul: number;
  /** Плотность снега на экране. */
  snow: number;
  /** Боковой ветер: влияет на снег и ощущение скорости. */
  wind: number;
  /** Как часто появляется лёд: 1 — как сейчас, 2 — вдвое чаще. */
  ice: number;
  /** Длительность заноса в секундах. */
  slip: number;
  /** Дымка/видимость: 0 — чисто, 1 — молоко. */
  fog: number;
}

/**
 * Погода — не отдельный режим, а вариант одного вечера. Она выбирается
 * детерминированно от seed и меняет ощущение дороги, а не правила.
 */
export const WEATHER: Record<WeatherId, WeatherDef> = {
  clear: {
    id: 'clear',
    label: 'ясно · сухой асфальт',
    short: 'ясно',
    speedMul: 1.04,
    damageMul: 0.9,
    snow: 0.35,
    wind: 0.6,
    ice: 0,
    slip: 1,
    fog: 0,
  },
  snow: {
    id: 'snow',
    label: 'снег · скользко',
    short: 'снег',
    speedMul: 1,
    damageMul: 1,
    snow: 1,
    wind: 1,
    ice: 1,
    slip: 1.5,
    fog: 0.06,
  },
  blizzard: {
    id: 'blizzard',
    label: 'метель · видимость хуже',
    short: 'метель',
    speedMul: 0.92,
    damageMul: 1.1,
    snow: 1.8,
    wind: 1.9,
    ice: 1.35,
    slip: 1.8,
    fog: 0.18,
  },
  ice: {
    id: 'ice',
    label: 'гололёд · держи дистанцию',
    short: 'гололёд',
    speedMul: 0.96,
    damageMul: 1.15,
    snow: 0.6,
    wind: 1.1,
    ice: 2.2,
    slip: 2.4,
    fog: 0.04,
  },
};

export function weatherForSeed(seed: number): WeatherId {
  const rng = makeRng((seed ^ 0x9e3779b9) >>> 0);
  const roll = rng();
  if (roll < 0.2) return 'clear';
  if (roll < 0.62) return 'snow';
  if (roll < 0.82) return 'ice';
  return 'blizzard';
}

export function weatherById(id: string | null | undefined): WeatherId {
  if (id === 'clear' || id === 'blizzard' || id === 'ice' || id === 'snow') return id;
  return 'snow';
}
