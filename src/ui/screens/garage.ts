import {
  UPGRADES,
  nextRunLabel,
  shiftTotals,
  upgradeAvailable,
  type ShiftState,
  type UpgradeId,
} from '../../game/shift';
import { formatMoney, plural } from '../../utils/math';

export interface GarageElements {
  title: HTMLElement;
  meta: HTMLElement;
  alert: HTMLElement;
  money: HTMLElement;
  condition: HTMLElement;
  reputation: HTMLElement;
  upgrades: HTMLElement;
  preview: HTMLElement;
}

/** Автопарк между рейсами: ремонт, шины, термос и чистый салон. */
export function renderGarage(
  els: GarageElements,
  shift: ShiftState,
  runsLeft: number,
  onBuy: (id: UpgradeId) => void,
): void {
  const totals = shiftTotals(shift);
  const last = shift.results[shift.results.length - 1];
  const towed = Boolean(last && !last.win);

  els.title.textContent = `После рейса ${shift.run} из 3`;
  els.meta.textContent =
    `Заработано ${formatMoney(totals.earned)} · довезено ${totals.delivered} · ` +
    `идеальных остановок ${totals.perfectStops}`;
  els.alert.hidden = !towed;
  els.alert.textContent = towed
    ? 'Эвакуатор привёз машину. Рейс сорван, но смена продолжается.'
    : '';
  els.money.textContent = `${Math.round(shift.money).toLocaleString('ru-RU')} ₽`;
  els.condition.textContent = `${Math.round(shift.condition)}%`;
  els.reputation.textContent = String(Math.round(shift.reputation));
  els.upgrades.replaceChildren();

  for (const def of UPGRADES) {
    // Долг показываем только когда он реально нужен и ещё не взят.
    if (def.id === 'debt' && !shift.upgrades.includes('debt') && !upgradeAvailable(shift, def.id)) {
      continue;
    }
    const owned = !upgradeAvailable(shift, def.id);
    const affordable = shift.money >= def.cost;
    const card = document.createElement('article');
    card.className = 'upgrade';
    if (owned) card.classList.add('is-owned');
    else if (!affordable) card.classList.add('is-locked');

    const icon = document.createElement('span');
    icon.className = 'upgrade__icon';
    icon.textContent = def.icon;
    icon.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('div');
    copy.className = 'upgrade__copy';
    const name = document.createElement('h3');
    name.textContent = def.name;
    const desc = document.createElement('p');
    desc.textContent = def.desc;
    copy.append(name, desc);
    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'upgrade__buy';
    buy.disabled = owned || !affordable || shift.purchasedThisGarage;
    buy.textContent = owned
      ? 'Уже стоит'
      : shift.purchasedThisGarage
        ? 'Решение принято'
        : affordable
          ? `Купить · ${def.cost} ₽`
          : `Нужно ${def.cost} ₽`;
    buy.addEventListener('click', () => onBuy(def.id));
    card.append(icon, copy, buy);
    els.upgrades.appendChild(card);
  }

  els.preview.textContent =
    `${nextRunLabel(shift)} · состояние ${Math.round(shift.condition)}% · ` +
    `репутация ${Math.round(shift.reputation)} · осталось ${runsLeft} ${plural(runsLeft, ['рейс', 'рейса', 'рейсов'])}` +
    (shift.purchasedThisGarage ? ' · заезд закрыт' : ' · одно решение за заезд');
}
