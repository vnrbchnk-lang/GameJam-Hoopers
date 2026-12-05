import type { RunResult } from './types';

/**
 * Пороги звёзд. Один источник правды: модель считает по ним, экран итогов
 * показывает те же цифры игроку. Никаких скрытых правил.
 */
export const STAR_GOALS = {
  two: { delivered: 16, condition: 45 },
  three: { delivered: 21, condition: 65, timeLeft: 45, complaints: 0 },
} as const;

export interface StarGoalView {
  label: string;
  value: string;
  ok: boolean;
}

export function starGoalsFor(result: RunResult): StarGoalView[] {
  const three = STAR_GOALS.three;
  return [
    {
      label: `пассажиров ${three.delivered}`,
      value: String(result.delivered),
      ok: result.delivered >= three.delivered,
    },
    {
      label: `кузов ${three.condition}`,
      value: String(result.condition),
      ok: result.condition >= three.condition,
    },
    {
      label: `запас ${three.timeLeft} с`,
      value: `${Math.round(result.timeLeft)} с`,
      ok: result.timeLeft >= three.timeLeft,
    },
    {
      label: 'без жалоб',
      value: result.complaints === 0 ? '0' : `${result.complaints}`,
      ok: result.complaints === three.complaints,
    },
  ];
}
