import {
  ENDING_META,
  shiftResultPeople,
  type EndingId,
  type ShiftState,
  type ShiftTotals,
} from '../../game/shift';
import type { RunResult } from '../../game/types';
import { formatMoney, formatTime, plural } from '../../utils/math';

export type ResultMode = 'shift' | 'daily' | 'quick';

export interface ResultElements {
  kicker: HTMLElement;
  headline: HTMLElement;
  sub: HTMLElement;
  passengers: HTMLElement;
  money: HTMLElement;
  moneyLabel: HTMLElement;
  condition: HTMLElement;
  reputation: HTMLElement;
  time: HTMLElement;
  stars: HTMLElement;
  reason: HTMLElement;
  events: HTMLElement;
  stamp: HTMLElement;
  people: HTMLElement;
}

export interface ResultInput {
  res: RunResult;
  mode: ResultMode;
  dailyRun: boolean;
  shift: ShiftState | null;
  totals: ShiftTotals | null;
  ending: EndingId | null;
  prevBest: number;
  prevShiftBest: number;
}

/** Всё, что нужно нарисовать в газете, без побочных эффектов и записи сейва. */
export function buildResultView(input: ResultInput): {
  view: ResultView;
  newRecord: boolean;
  isShift: boolean;
} {
  const { res, mode, dailyRun, shift, totals, ending, prevBest, prevShiftBest } = input;
  const isShift = mode === 'shift' && Boolean(shift);
  const singleRun = mode === 'quick';
  let newRecord = false;
  let kicker = dailyRun ? 'РЕЙС ДНЯ ЗАКРЫТ' : singleRun ? 'РЕЙС ЗАКРЫТ' : 'СМЕНА ЗАКРЫТА';
  let headline = 'Водитель 347-го довёз город';
  let sub = 'Пассажиры расходятся по домам. Диспетчер ставит чайник.';
  let stampText = 'ЛИЧНЫЙ РЕКОРД';
  let stampOn = false;
  let stars = res.stars;
  let people = res.people.slice(0, 3);
  let winForPeople = res.win;
  let passengers = String(res.delivered);
  let money = formatMoney(res.money);
  let moneyLabel = 'выручка';
  let condition = `${res.condition}%`;
  let reputation = String(res.reputation);
  let time = formatTime(res.runTime);
  let reason = '';
  let events = '';
  let peopleEmptyWin = res.win;

  if (isShift && shift && totals && ending) {
    const meta = ENDING_META[ending];
    kicker = meta.kicker;
    headline = meta.title;
    sub = ending === 'failed' && res.reason ? res.reason : meta.text;
    stampText = meta.stamp;
    stampOn = ending !== 'failed';
    newRecord = ending !== 'failed' && totals.score > prevShiftBest;
    if (newRecord) stampText = 'ЛУЧШАЯ СМЕНА';
    stars = totals.stars;
    people = shiftResultPeople(shift, 3);
    winForPeople = totals.delivered > 0;
    peopleEmptyWin = winForPeople;
    passengers = `${totals.delivered}`;
    money = formatMoney(totals.wallet);
    moneyLabel = 'кошелёк';
    condition = `${totals.condition}%`;
    reputation = `${totals.reputation}`;
    time = formatTime(totals.runTime);
    const complaintBit = totals.complaints > 0
      ? ` · ${totals.complaints} ${plural(totals.complaints, ['жалоба', 'жалобы', 'жалоб'])}`
      : ' · без жалоб';
    reason =
      `${shift.run} ${plural(shift.run, ['рейс', 'рейса', 'рейсов'])} · ` +
      `${totals.delivered} ${plural(totals.delivered, ['пассажир', 'пассажира', 'пассажиров'])} · ` +
      `${totals.perfectStops} ${plural(totals.perfectStops, ['идеальная остановка', 'идеальные остановки', 'идеальных остановок'])}` +
      `${complaintBit} · рейтинг ${totals.score}`;
    const decisions = shift.results.flatMap((r) => r.events.map((e) => e.label));
    events = decisions.length > 0
      ? `Решения в пути: ${decisions.slice(-4).join(' · ')}.`
      : 'В пути обошлось без происшествий.';
  } else {
    newRecord = res.win && res.score > prevBest;
    const missed = res.stopsMissed;
    const complaintBit = res.complaints > 0
      ? ` · ${res.complaints} ${plural(res.complaints, ['жалоба', 'жалобы', 'жалоб'])}`
      : '';
    const leftBit = res.leftBehind > 0
      ? ` · ${res.leftBehind} ${plural(res.leftBehind, ['остался на остановке', 'остались на остановке', 'остались на остановке'])}`
      : '';
    const requestBit = res.requestsServed > 0
      ? ' · остановил у ларька'
      : res.requestsFailed > 0
        ? ' · ларёк не дождался'
        : '';
    reason = res.win
      ? `${res.delivered} ${plural(res.delivered, ['пассажир', 'пассажира', 'пассажиров'])} из ${res.totalWaiting} · ${res.perfectStops} ${plural(res.perfectStops, ['идеальная остановка', 'идеальные остановки', 'идеальных остановок'])}${missed ? ` · ${missed} ${plural(missed, ['остановка', 'остановки', 'остановок'])} пропущено` : ''}${complaintBit}${leftBit}${requestBit} · репутация ${res.reputation} · рейтинг ${res.score}`
      : `${res.reason ?? 'Рейс не завершён'} · ${res.delivered} ${plural(res.delivered, ['пассажир', 'пассажира', 'пассажиров'])} · рейтинг ${res.score}`;
    const decisions = res.events.map((e) => e.label);
    events = decisions.length > 0
      ? `Решения в пути: ${decisions.slice(0, 4).join(' · ')}.`
      : 'В пути обошлось без происшествий.';
    if (!res.win) {
      kicker = dailyRun ? 'РЕЙС ДНЯ СОРВАН' : singleRun ? 'РЕЙС СОРВАН' : 'СМЕНА СОРВАНА';
      headline = 'Смена, которую лучше забыть';
      sub = res.reason ?? 'Что-то пошло не так.';
    } else if (res.stars === 3) {
      headline = 'Водитель 347-го вошёл в историю Омска';
      sub = 'Идеальная смена: маршрутка цела, пассажиры доставлены, чай ещё горячий.';
    } else if (res.stars === 2) {
      headline = 'Весь город говорит о 347-м';
      sub = res.complaints > 0
        ? 'Рейс доведён до конца, но не все вышли там, где просили.'
        : 'Пара ям и снег на крыше, но рейс доведён до конца.';
    } else {
      headline = '347-й доехал. Не без приключений';
      sub = res.complaints > 0
        ? 'Конечная есть. Жалобы в диспетчерской уже лежат.'
        : 'Конечная есть. Осталось выспаться и подкрасить бампер.';
    }
    stampText = 'ЛИЧНЫЙ РЕКОРД';
    stampOn = newRecord;
  }

  return {
    isShift,
    newRecord,
    view: {
      kicker,
      headline,
      sub,
      stampText,
      stampOn,
      stars,
      people,
      peopleEmptyWin,
      passengers,
      money,
      moneyLabel,
      condition,
      reputation,
      time,
      reason,
      events,
    },
  };
}

export interface ResultView {
  kicker: string;
  headline: string;
  sub: string;
  stampText: string;
  stampOn: boolean;
  stars: number;
  people: RunResult['people'];
  peopleEmptyWin: boolean;
  passengers: string;
  money: string;
  moneyLabel: string;
  condition: string;
  reputation: string;
  time: string;
  reason: string;
  events: string;
}

export function paintResult(els: ResultElements, view: ResultView): void {
  els.kicker.textContent = view.kicker;
  els.headline.textContent = view.headline;
  els.sub.textContent = view.sub;
  els.stamp.classList.toggle('is-on', view.stampOn);
  els.stamp.textContent = view.stampText;
  els.passengers.textContent = view.passengers;
  els.money.textContent = view.money;
  els.moneyLabel.textContent = view.moneyLabel;
  els.condition.textContent = view.condition;
  els.reputation.textContent = view.reputation;
  els.time.textContent = view.time;
  els.reason.textContent = view.reason;
  els.events.textContent = view.events;

  const stars = els.stars.children;
  for (let i = 0; i < stars.length; i += 1) {
    (stars[i] as HTMLElement).classList.toggle('is-on', i < view.stars);
  }

  els.people.replaceChildren();
  for (const person of view.people) {
    const row = document.createElement('div');
    row.className = 'paper__person';
    const name = document.createElement('b');
    name.textContent = person.name;
    const story = document.createElement('span');
    story.textContent = person.story;
    row.append(name, story);
    els.people.appendChild(row);
  }
  if (view.people.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'paper__person paper__person--empty';
    empty.textContent = view.peopleEmptyWin
      ? 'В этот раз никто не доехал до своей остановки.'
      : 'Салон опустел раньше конечной.';
    els.people.appendChild(empty);
  }
}
