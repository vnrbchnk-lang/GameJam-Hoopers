import type { EventEffect, PendingEvent } from '../../game/types';
import { clamp } from '../../utils/math';
import { el } from '../dom';
import { eventIconMarkup } from './eventIcons';

function signed(value: number): string {
  return `${value > 0 ? '+' : '−'}${Math.abs(value)}`;
}

/** Цена выбора иконками: время, деньги, кузов, репутация. */
function costMarkup(effect: EventEffect): string {
  const bits: string[] = [];
  const add = (icon: string, value: number | undefined, unit = ''): void => {
    if (!value) return;
    const tone = value > 0 ? 'good' : 'bad';
    bits.push(
      `<span class="cost cost--${tone}">${icon} ${signed(value)}${unit ? ` ${unit}` : ''}</span>`,
    );
  };
  add('◷', effect.time, 'с');
  add('₽', effect.money);
  add('♥', effect.condition, 'кузов');
  add('★', effect.reputation, 'репутация');
  return bits.join('');
}

/**
 * Карточка дорожного события: два варианта и таймер до авто-решения.
 * Компонент только рисует; решение обрабатывает приложение.
 */
export class EventCard {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly icon: HTMLElement;
  private readonly choices: HTMLElement;
  private readonly timerFill: HTMLElement;
  private signature = '';

  constructor(onChoice: (index: number) => void) {
    this.root = el('event');
    this.title = el('event-title');
    this.icon = el('event-icon');
    this.choices = el('event-choices');
    this.timerFill = el('event-timer-fill');
    this.choices.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-choice]');
      if (!target) return;
      onChoice(Number(target.dataset.choice));
    });
  }

  get isOpen(): boolean {
    return this.signature !== '';
  }

  show(pending: PendingEvent): void {
    this.signature = pending.defId;
    this.title.textContent = pending.title;
    this.icon.innerHTML = eventIconMarkup(pending.visual);
    this.choices.replaceChildren();
    pending.choices.forEach((choice, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'event__choice';
      button.dataset.choice = String(index);
      button.dataset.tone = choice.effect.tone;
      button.setAttribute('aria-label', `${choice.label}. ${choice.hint}`);
      const key = document.createElement('kbd');
      key.textContent = index === 0 ? '←' : '→';
      const copy = document.createElement('span');
      const label = document.createElement('b');
      label.textContent = choice.label;
      const cost = document.createElement('em');
      cost.className = 'event__cost';
      cost.innerHTML = costMarkup(choice.effect);
      copy.append(label, cost);
      button.append(key, copy);
      this.choices.appendChild(button);
    });
    this.root.classList.add('is-on');
    this.timerFill.style.width = '100%';
    this.choices.querySelector<HTMLButtonElement>('[data-choice="0"]')?.focus({
      preventScroll: true,
    });
  }

  update(pending: PendingEvent | null): void {
    if (!pending) {
      if (this.isOpen) this.hide();
      return;
    }
    if (this.signature !== pending.defId) this.show(pending);
    // Без таймера (режим доступности) полоса стоит полной и не давит на игрока.
    if (pending.duration <= 0) {
      this.timerFill.style.width = '100%';
      this.timerFill.style.background = 'var(--yellow)';
      return;
    }
    const left = clamp(1 - pending.t / pending.duration, 0, 1);
    this.timerFill.style.width = `${left * 100}%`;
    this.timerFill.style.background = left < 0.3 ? 'var(--red)' : 'var(--yellow)';
  }

  hide(): void {
    this.signature = '';
    this.root.classList.remove('is-on');
  }
}
