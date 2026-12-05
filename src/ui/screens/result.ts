import type { RunResult } from '../../game/types';
import { starGoalsFor, type StarGoalView } from '../../game/scoring';
import { formatMoney, formatTime, plural } from '../../utils/math';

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
  goals: HTMLElement;
  breakdown: HTMLElement;
  hint: HTMLElement;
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
  goals: StarGoalView[];
  breakdown: { label: string; value: number }[];
  hint: string;
}

/** Всё, что нужно нарисовать в газете, без побочных эффектов и записи сейва. */
export function buildResultView(res: RunResult, prevBest: number): ResultView {
  let kicker = 'РЕЙС ЗАКРЫТ';
  let headline = 'Водитель 347-го довёз город';
  let sub = 'Пассажиры расходятся по домам. Диспетчер ставит чайник.';
  let stampText = 'ЛИЧНЫЙ РЕКОРД';
  let stampOn = false;

  if (!res.win) {
    kicker = 'РЕЙС СОРВАН';
    headline = 'Рейс, который лучше забыть';
    sub = res.reason ?? 'Что-то пошло не так.';
    stampText = 'РЕЙС СОРВАН';
  } else if (res.stars === 3) {
    headline = 'Водитель 347-го вошёл в историю Омска';
    sub = 'Идеальный рейс: маршрутка цела, пассажиры доставлены, чай ещё горячий.';
    stampOn = res.score > prevBest;
    if (stampOn) stampText = 'ЛУЧШИЙ РЕЙС';
  } else if (res.stars === 2) {
    headline = 'Весь город говорит о 347-м';
    sub = res.complaints > 0
      ? 'Рейс доведён до конца, но не все вышли там, где просили.'
      : 'Пара ям и снег на крыше, но рейс доведён до конца.';
    stampOn = res.score > prevBest;
    if (stampOn) stampText = 'ЛУЧШИЙ РЕЙС';
  } else {
    headline = '347-й доехал. Не без приключений';
    sub = res.complaints > 0
      ? 'Конечная есть. Жалобы в диспетчерской уже лежат.'
      : 'Конечная есть. Осталось выспаться и подкрасить бампер.';
    stampOn = res.score > prevBest;
    if (stampOn) stampText = 'ЛУЧШИЙ РЕЙС';
  }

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
  const decisions = res.events.map((e) => e.label);
  const goals = starGoalsFor(res);
  const unmet = goals.filter((goal) => !goal.ok);
  let hint = '';
  if (!res.win) {
    if (res.complaints > 0) hint = 'Жалобы: пассажирам важна именно их остановка.';
    else if (res.leftBehind > 0) hint = 'Люди остались: тормози у каждой остановки, даже если очередь большая.';
    else if (res.condition < 45) hint = 'Кузов: объезжай ямы, конусы и не бей машины.';
    else if (res.timeLeft <= 5) hint = 'Время: не стой на красный дольше, чем нужно, и не жди лишнего.';
    else hint = 'Повтори этот вечер и попробуй другой набор решений.';
  } else if (unmet.length > 0) {
    hint = `До ★★★: ${unmet.map((goal) => `${goal.label} (${goal.value})`).join(' · ')}.`;
  } else {
    hint = 'Идеальный рейс. Город запомнит этот вечер.';
  }

  return {
    kicker,
    headline,
    sub,
    stampText,
    stampOn,
    stars: res.stars,
    people: res.people.slice(0, 3),
    peopleEmptyWin: res.win,
    passengers: String(res.delivered),
    money: formatMoney(res.money),
    moneyLabel: 'выручка',
    condition: `${res.condition}%`,
    reputation: String(res.reputation),
    time: formatTime(res.runTime),
    reason: res.win
      ? `${res.delivered}/${res.totalWaiting} · ${res.perfectStops} идеальных${missed ? ` · ${missed} пропуск` : ''}${complaintBit}${leftBit}${requestBit} · ${res.score}`
      : `${res.reason ?? 'Рейс не завершён'} · ${res.delivered} пассажиров · ${res.score}`,
    events: decisions.length > 0 ? decisions.slice(0, 3).join(' · ') : 'без происшествий',
    goals,
    breakdown: res.scoreParts,
    hint,
  };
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
  els.hint.textContent = view.hint;

  els.goals.replaceChildren();
  for (const goal of view.goals) {
    const item = document.createElement('span');
    item.className = `paper__goal${goal.ok ? ' is-ok' : ''}`;
    item.textContent = `${goal.ok ? '✓' : '·'} ${goal.label} — ${goal.value}`;
    item.title = `сейчас: ${goal.value}`;
    els.goals.appendChild(item);
  }

  els.breakdown.replaceChildren();
  for (const part of view.breakdown) {
    const row = document.createElement('span');
    row.className = `paper__part${part.value < 0 ? ' is-minus' : ''}`;
    const label = document.createElement('em');
    label.textContent = part.label;
    const value = document.createElement('b');
    const rounded = Math.round(part.value);
    value.textContent = `${rounded > 0 ? '+' : ''}${rounded}`;
    row.append(label, value);
    els.breakdown.appendChild(row);
  }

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
