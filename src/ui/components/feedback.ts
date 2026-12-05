import { el } from '../dom';

interface FeedbackHooks {
  isTouch: () => boolean;
  playRadio: () => void;
  playPassenger: () => void;
}

/**
 * Некритичный слой обратной связи: радио диспетчера, реплика пассажира,
 * тосты и баннер района. Живёт по таймерам и не влияет на модель.
 */
export class Feedback {
  private readonly locationEl: HTMLElement;
  private readonly locationKicker: HTMLElement;
  private readonly locationSub: HTMLElement;
  private readonly radioEl: HTMLElement;
  private readonly radioLabel: HTMLElement;
  private readonly radioText: HTMLElement;
  private readonly toastsEl: HTMLElement;
  private readonly hooks: FeedbackHooks;
  private locationTimer = 0;
  private radioTimer = 0;
  private readonly toastTimeouts = new Set<number>();

  constructor(hooks: FeedbackHooks) {
    this.hooks = hooks;
    this.locationEl = el('location');
    this.locationKicker = el('location-kicker');
    this.locationSub = el('location-sub');
    this.radioEl = el('radio');
    this.radioLabel = el('radio-label');
    this.radioText = el('radio-text');
    this.toastsEl = el('toasts');
  }

  location(kicker: string, sub: string, seconds = 3): void {
    this.locationKicker.textContent = kicker;
    this.locationSub.textContent = sub;
    this.locationEl.classList.add('is-on');
    this.locationTimer = seconds;
  }

  radio(text: string): void {
    this.radioLabel.textContent = 'ДИСПЕТЧЕР';
    this.radioEl.classList.remove('radio--passenger');
    this.radioText.textContent = text;
    this.radioEl.classList.add('is-on');
    this.radioTimer = 6;
    this.hooks.playRadio();
  }

  passenger(name: string, text: string): void {
    this.radioLabel.textContent = name.toUpperCase();
    this.radioEl.classList.add('radio--passenger');
    this.radioText.textContent = text;
    this.radioEl.classList.add('is-on');
    this.radioTimer = 8;
    this.hooks.playPassenger();
  }

  toast(text: string, kind: 'good' | 'bad' | '' = ''): void {
    const toast = document.createElement('div');
    toast.className = `toast${kind ? ` toast--${kind}` : ''}`;
    toast.textContent = text;
    this.toastsEl.appendChild(toast);
    while (this.toastsEl.children.length > (this.hooks.isTouch() ? 3 : 4)) {
      this.toastsEl.firstElementChild?.remove();
    }
    const id = window.setTimeout(() => {
      toast.classList.add('is-out');
      window.setTimeout(() => toast.remove(), 320);
      this.toastTimeouts.delete(id);
    }, 2300);
    this.toastTimeouts.add(id);
  }

  update(dt: number): void {
    if (this.locationTimer > 0) {
      this.locationTimer -= dt;
      if (this.locationTimer <= 0) this.locationEl.classList.remove('is-on');
    }
    if (this.radioTimer > 0) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) this.radioEl.classList.remove('is-on');
    }
  }

  reset(): void {
    this.toastsEl.innerHTML = '';
    this.radioEl.classList.remove('is-on', 'radio--passenger');
    this.locationEl.classList.remove('is-on');
    this.locationTimer = 0;
    this.radioTimer = 0;
  }

  dispose(): void {
    for (const id of this.toastTimeouts) window.clearTimeout(id);
    this.toastTimeouts.clear();
  }
}
