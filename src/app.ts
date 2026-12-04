import { AudioEngine, type MusicId } from './audio/audio';
import { GameModel } from './game/model';
import { Input } from './game/input';
import { ROUTE, districtAt } from './game/route';
import { passengerKindLabel } from './game/passengers';
import type {
  GameEvent,
  GameState,
  Passenger,
  PendingEvent,
  RunOptions,
  RunResult,
} from './game/types';
import {
  ENDING_META,
  UPGRADES,
  buyUpgrade,
  completeRun,
  createShift,
  nextRunLabel,
  nextRunOptions,
  nextRunSeed,
  shiftResultPeople,
  shiftTotals,
  upgradeAvailable,
  type EndingId,
  type ShiftState,
  type UpgradeId,
} from './game/shift';
import { Scene } from './render/scene';
import {
  clamp,
  formatClock,
  formatMeters,
  formatMoney,
  formatTime,
  pad2,
  plural,
} from './utils/math';
import { loadSave, resetSave, writeSave, type SaveData } from './utils/storage';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Не найден элемент #${id}`);
  return node as T;
}

/** Плоские иконки событий в языке игры: толстый контур, 3–4 цвета. */
function eventIconMarkup(visual: PendingEvent['visual']): string {
  const open = '<svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" stroke="#0b1119" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">';
  if (visual === 'tram') {
    return `${open}<rect x="10" y="18" width="44" height="28" rx="3" fill="#f6efdf"/><rect x="10" y="36" width="44" height="10" rx="2" fill="#e3543c"/><rect x="15" y="23" width="9" height="9" fill="#f5c451"/><rect x="27" y="23" width="9" height="9" fill="#f5c451"/><rect x="39" y="23" width="9" height="9" fill="#f5c451"/><circle cx="20" cy="49" r="4" fill="#0b1119"/><circle cx="44" cy="49" r="4" fill="#0b1119"/><path d="M22 18 L22 10 L42 10 L42 18" stroke="#3f938c"/><path d="M14 10 L50 10" stroke="#3f938c"/></svg>`;
  }
  if (visual === 'barrier') {
    return `${open}<path d="M12 40 L52 40" stroke-width="8"/><path d="M18 40 L18 54 M46 40 L46 54" stroke-width="4"/><rect x="10" y="22" width="44" height="14" rx="2" fill="#e3543c"/><path d="M16 22 L22 36 M28 22 L34 36 M40 22 L46 36" stroke="#f6efdf" stroke-width="5"/><circle cx="50" cy="17" r="4" fill="#f5c451"/></svg>`;
  }
  if (visual === 'evac') {
    return `${open}<rect x="8" y="34" width="48" height="14" rx="2" fill="#f5c451"/><path d="M12 34 L12 24 L28 24 L28 34" fill="#f5c451"/><rect x="16" y="27" width="8" height="6" fill="#1a2a33"/><rect x="34" y="26" width="16" height="8" rx="2" fill="#e3543c"/><circle cx="18" cy="49" r="5" fill="#0b1119"/><circle cx="34" cy="49" r="5" fill="#0b1119"/><circle cx="48" cy="49" r="5" fill="#0b1119"/><path d="M14 20 L18 16 L22 20" stroke="#e3543c"/></svg>`;
  }
  if (visual === 'signal') {
    return `${open}<path d="M32 54 L32 32" stroke-width="5"/><rect x="23" y="10" width="18" height="26" rx="3" fill="#0b1119"/><circle cx="32" cy="18" r="5" fill="#f5c451"/><circle cx="32" cy="28" r="4" fill="#3f938c"/><path d="M16 54 L48 54" stroke-width="4"/></svg>`;
  }
  if (visual === 'wind') {
    return `${open}<path d="M14 18 L14 48" stroke-width="4"/><path d="M14 18 L44 24 L14 32 Z" fill="#e3543c"/><path d="M36 42 C42 38 48 46 54 42 M38 49 C44 45 50 53 56 49" stroke="#88cde0"/></svg>`;
  }
  return `${open}<path d="M32 50 C18 40 12 33 12 24 C12 17 18 13 24 15 C28 16 31 20 32 23 C33 20 36 16 40 15 C46 13 52 17 52 24 C52 33 46 40 32 50Z" fill="#e3543c"/><path d="M20 32 L27 32 L30 26 L34 38 L37 32 L44 32" stroke="#f6efdf" stroke-width="3"/></svg>`;
}

function svgEl<T extends SVGElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Не найден SVG-элемент #${id}`);
  return node as unknown as T;
}

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type ScreenName = 'loading' | 'menu' | 'game' | 'garage' | 'result';
type RunMode = 'shift' | 'daily' | 'quick';
type RunResultPeople = RunResult['people'];

const TOTAL_RUNS = 3;

export class App {
  private scene: Scene;
  private model = new GameModel();
  private input: Input;
  private audio = new AudioEngine();
  private save: SaveData;
  private screen: ScreenName = 'loading';
  private mode: RunMode = 'shift';
  private shift: ShiftState | null = null;
  private quitRequested = false;
  private paused = false;
  private uiPaused = false;
  private resultTimer = 0;
  private resultShown = false;
  private lastTutorialKey = '';
  private lastDistrict = '';
  private locationTimer = 0;
  private radioTimer = 0;
  private salonTutorialTimer = 0;
  private toastTimeouts = new Set<number>();
  private lastFrame = performance.now();
  private runSeed = 0;
  private dailyRun = false;
  private lastSalonSignature = '';
  private installPrompt: InstallPromptEvent | null = null;
  private standalone = false;

  private screens: Record<ScreenName, HTMLElement>;
  private hud: {
    stop: HTMLElement;
    distance: HTMLElement;
    exit: HTMLElement;
    time: HTMLElement;
    timerFill: HTMLElement;
    timerLabel: HTMLElement;
    speedoValue: HTMLElement;
    speedoFill: SVGCircleElement;
    seats: HTMLElement;
    condition: HTMLElement;
    money: HTMLElement;
    progress: HTMLElement;
    dots: HTMLElement;
    district: HTMLElement;
    reputation: HTMLElement;
  };
  private tutorialEl: HTMLElement;
  private salonButton: HTMLElement;
  private radioEl: HTMLElement;
  private radioLabel: HTMLElement;
  private radioText: HTMLElement;
  private toastsEl: HTMLElement;
  private comboEl: HTMLElement;
  private eventEl: HTMLElement;
  private eventTitle: HTMLElement;
  private eventIcon: HTMLElement;
  private eventChoices: HTMLElement;
  private eventTimerFill: HTMLElement;
  private eventSignature = '';
  private garageTitle: HTMLElement;
  private garageMeta: HTMLElement;
  private garageMoney: HTMLElement;
  private garageCondition: HTMLElement;
  private garageReputation: HTMLElement;
  private garageUpgrades: HTMLElement;
  private garageAlert: HTMLElement;
  private garagePreview: HTMLElement;
  private locationEl: HTMLElement;
  private locationKicker: HTMLElement;
  private locationSub: HTMLElement;
  private pauseModal: HTMLElement;
  private resultEls: Record<string, HTMLElement> = {};

  constructor() {
    this.save = loadSave();
    this.standalone = this.detectStandalone();
    document.body.classList.toggle('is-standalone', this.standalone);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.save.settings.calm = true;
    }
    this.scene = new Scene(el<HTMLCanvasElement>('stage'));
    this.input = new Input();
    this.input.onPause = () => this.togglePause();
    this.input.setEnabled(false);

    this.screens = {
      loading: el('screen-loading'),
      menu: el('screen-menu'),
      game: el('screen-game'),
      garage: el('screen-garage'),
      result: el('screen-result'),
    };
    this.hud = {
      stop: el('hud-stop'),
      distance: el('hud-distance'),
      exit: el('hud-exit'),
      time: el('hud-time'),
      timerFill: el('hud-timer-fill'),
      timerLabel: el('hud-timer-label'),
      speedoValue: el('speedo-value'),
      speedoFill: svgEl<SVGCircleElement>('speedo-fill'),
      seats: el('hud-seats'),
      condition: el('hud-condition'),
      money: el('hud-money'),
      reputation: el('hud-reputation'),
      progress: el('hud-progress-fill'),
      dots: el('hud-progress-dots'),
      district: el('hud-district'),
    };
    this.tutorialEl = el('tutorial');
    this.salonButton = el('btn-salon');
    this.radioEl = el('radio');
    this.radioLabel = el('radio-label');
    this.radioText = el('radio-text');
    this.toastsEl = el('toasts');
    this.comboEl = el('combo');
    this.eventEl = el('event');
    this.eventTitle = el('event-title');
    this.eventIcon = el('event-icon');
    this.eventChoices = el('event-choices');
    this.eventTimerFill = el('event-timer-fill');
    this.garageTitle = el('garage-title');
    this.garageMeta = el('garage-meta');
    this.garageMoney = el('garage-money');
    this.garageCondition = el('garage-condition');
    this.garageReputation = el('garage-reputation');
    this.garageUpgrades = el('garage-upgrades');
    this.garageAlert = el('garage-alert');
    this.garagePreview = el('garage-preview');
    this.locationEl = el('location');
    this.locationKicker = el('location-kicker');
    this.locationSub = el('location-sub');
    this.pauseModal = el('pause');
    this.resultEls = {
      kicker: el('result-kicker'),
      headline: el('result-headline'),
      sub: el('result-sub'),
      passengers: el('result-passengers'),
      money: el('result-money'),
      moneyLabel: el('result-money-label'),
      condition: el('result-condition'),
      reputation: el('result-reputation'),
      time: el('result-time'),
      stars: el('result-stars'),
      reason: el('result-reason'),
      events: el('result-events'),
      stamp: el('result-stamp'),
      people: el('result-people'),
      share: el('btn-share'),
      again: el('btn-again'),
      menu: el('btn-result-menu'),
    };

    this.bindUi();
    this.applySettings(false);
    this.updateSaveUi();
    this.refreshInstallUi();
    this.syncFullscreenUi();
    this.buildDots();
    this.loop();
  }

  async boot(): Promise<void> {
    const bar = el('load-bar');
    const note = document.getElementById('load-note');
    const setProgress = (pct: number): void => {
      bar.style.width = `${clamp(pct, 0, 100)}%`;
      if (note) note.textContent = pct < 26 ? 'прогреваем двигатель' : pct < 96 ? 'загружаем город и звук' : 'готово к рейсу';
    };
    setProgress(8);
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('900 48px Unbounded', 'ОМСК 347'),
          document.fonts.load('700 20px Onest', 'ОМСК 347'),
          document.fonts.ready,
        ]),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    } catch {
      /* играем системным шрифтом */
    }
    setProgress(24);
    try {
      await this.audio.init((done, total) => {
        setProgress(24 + (done / Math.max(1, total)) * 72);
      });
    } catch {
      /* без звука тоже можно */
    }
    setProgress(100);
    await new Promise((resolve) => setTimeout(resolve, 280));
    this.showScreen('menu');
    this.audio.setMode('menu');
    this.updateSaveUi();
    this.updateDailyLabel();
    // Разблокируем звук при первом осознанном действии.
    const unlock = (): void => {
      void this.audio.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    (window as unknown as { __OMSK_READY__?: boolean }).__OMSK_READY__ = true;
  }

  private bindUi(): void {
    el('btn-start').addEventListener('click', () => void this.startRun('shift'));
    el('btn-daily').addEventListener('click', () => void this.startRun('daily'));
    el('btn-quick').addEventListener('click', () => void this.startRun('quick'));
    el('btn-drive').addEventListener('click', () => this.startNextShiftRun());
    el('btn-howto').addEventListener('click', () => this.openModal('modal-howto'));
    el('btn-settings').addEventListener('click', () => this.openModal('modal-settings'));
    el('btn-about').addEventListener('click', () => this.openModal('modal-about'));
    el('btn-reset').addEventListener('click', () => {
      if (!window.confirm('Сбросить рекорды, концовки и активную смену? Это нельзя отменить.')) return;
      this.save = resetSave();
      this.applySettings(false);
      this.updateSaveUi();
      const best = document.getElementById('menu-best');
      if (best) best.textContent = 'рекорд сброшен';
    });
    el('btn-sound').addEventListener('click', () => this.toggleSound());
    el('btn-pause-sound').addEventListener('click', () => this.toggleSound());
    el('btn-pause').addEventListener('click', () => this.togglePause());
    el('btn-resume').addEventListener('click', () => this.togglePause(false));
    el('btn-pause-howto').addEventListener('click', () => this.openModal('modal-howto'));
    el('btn-quit').addEventListener('click', () => this.quitRun());
    el('btn-again').addEventListener('click', () => {
      if (this.mode === 'shift' && (!this.shift || this.shift.ended)) {
        void this.startRun('shift');
      } else {
        void this.startRun(this.mode);
      }
    });
    el('btn-result-menu').addEventListener('click', () => this.goMenu());
    el('btn-share').addEventListener('click', () => void this.share());
    el('btn-fullscreen').addEventListener('click', () => void this.toggleFullscreen());
    el('btn-install').addEventListener('click', () => void this.promptInstall());
    el('btn-install-settings').addEventListener('click', () => void this.promptInstall());
    el('btn-salon').addEventListener('click', () => this.openSalon());
    el('btn-salon-close').addEventListener('click', () => this.closeModal('modal-salon'));
    el('btn-close-install').addEventListener('click', () => this.closeModal('modal-install'));

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.installPrompt = event as InstallPromptEvent;
      this.refreshInstallUi();
    });
    window.addEventListener('appinstalled', () => {
      this.installPrompt = null;
      this.save.installed = true;
      writeSave(this.save);
      this.refreshInstallUi();
      this.showToast('Приложение на телефоне', 'good');
    });
    window.addEventListener('fullscreenchange', () => this.syncFullscreenUi());
    window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', (e) => {
      this.standalone = e.matches;
      document.body.classList.toggle('is-standalone', this.standalone);
      this.refreshInstallUi();
    });
    el('set-music').addEventListener('change', (e) => {
      this.save.settings.music = (e.target as HTMLInputElement).checked;
      this.applySettings(true);
      writeSave(this.save);
    });
    el('set-sfx').addEventListener('change', (e) => {
      this.save.settings.sfx = (e.target as HTMLInputElement).checked;
      this.applySettings(true);
      writeSave(this.save);
    });
    el('set-calm').addEventListener('change', (e) => {
      this.save.settings.calm = (e.target as HTMLInputElement).checked;
      this.applySettings(true);
      writeSave(this.save);
    });
    // Выбор в дорожном событии: кнопки создаются динамически.
    this.eventChoices.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-choice]');
      if (!target) return;
      const index = Number(target.dataset.choice);
      this.resolveEventChoice(index);
    });
    document.querySelectorAll<HTMLElement>('[data-close]').forEach((b) => {
      b.addEventListener('click', () => this.closeModal(`modal-${b.dataset.close}`));
    });
    document.querySelectorAll<HTMLElement>('.modal').forEach((m) => {
      m.addEventListener('pointerdown', (e) => {
        if (e.target === m) this.closeModal(m.id);
      });
    });

    // Экранные кнопки.
    const left = el('btn-left');
    const right = el('btn-right');
    const brake = el('btn-brake');
    this.bindHold(left, () => this.input.lane(-1), null);
    this.bindHold(right, () => this.input.lane(1), null);
    this.bindHold(
      brake,
      () => this.input.setBrakePointer(true),
      () => this.input.setBrakePointer(false),
    );

    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return;
      if ((e.key === 'm' || e.key === 'M') && !e.repeat) {
        this.toggleSound();
        if (this.screen === 'game') this.showToast(this.save.settings.music || this.save.settings.sfx ? 'Звук включён' : 'Звук выключен', '');
        return;
      }
      if (e.key === 'Enter' && !e.repeat) {
        if (this.screen === 'menu' && !this.anyModalOpen()) {
          e.preventDefault();
          void this.startRun('shift');
        } else if (this.screen === 'result' && !this.anyModalOpen()) {
          e.preventDefault();
          if (this.mode === 'shift') void this.startRun('shift');
          else void this.startRun(this.mode);
        } else if (this.screen === 'garage' && !this.anyModalOpen()) {
          e.preventDefault();
          this.startNextShiftRun();
        }
      }
      if (
        this.screen === 'game' &&
        this.model.state.pendingEvent &&
        !this.paused &&
        !this.anyModalOpen()
      ) {
        if (e.key === '1') {
          e.preventDefault();
          this.resolveEventChoice(0);
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          this.resolveEventChoice(1);
          return;
        }
      }
      if (e.key === 'Escape') {
        if (this.anyModalOpen()) {
          this.closeAllModals();
          if (this.paused) this.togglePause(false);
          e.preventDefault();
        } else if (this.screen === 'game' && this.paused) {
          this.togglePause(false);
          e.preventDefault();
        }
      }
    });

    window.addEventListener('visibilitychange', () => {
      if (document.hidden && this.screen === 'game' && !this.paused) this.togglePause(true);
    });
  }

  private bindHold(
    node: HTMLElement,
    down: () => void,
    up: (() => void) | null,
  ): void {
    const onDown = (e: PointerEvent): void => {
      e.preventDefault();
      node.classList.add('is-down');
      try {
        node.setPointerCapture?.(e.pointerId);
      } catch {
        /* синтетические события и некоторые браузеры */
      }
      down();
    };
    const onUp = (e: PointerEvent): void => {
      e.preventDefault();
      node.classList.remove('is-down');
      up?.();
    };
    node.addEventListener('pointerdown', onDown);
    node.addEventListener('pointerup', onUp);
    node.addEventListener('pointercancel', onUp);
    node.addEventListener('pointerleave', (e) => {
      if (e.buttons === 0) return;
      node.classList.remove('is-down');
      up?.();
    });
    node.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private detectStandalone(): boolean {
    const media = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
    const ios = Boolean((navigator as unknown as { standalone?: boolean }).standalone);
    return media || ios;
  }

  private isTouch(): boolean {
    return window.matchMedia?.('(pointer: coarse)').matches ?? false;
  }

  private isIos(): boolean {
    return /iPad|iPhone|iPod/.test(navigator.userAgent);
  }

  /** Полноэкранный режим и, где можно, фиксация горизонтали. Только по жесту. */
  private async enterImmersive(force = false): Promise<void> {
    if (!force && !this.isTouch()) return;
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (!document.fullscreenElement) {
        if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
        else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
      }
    } catch {
      /* iOS Safari и некоторые WebView не дают fullscreen — не критично */
    }
    this.syncFullscreenUi();
  }

  private async toggleFullscreen(): Promise<void> {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        /* ignore */
      }
      return;
    }
    await this.enterImmersive(true);
  }

  private syncFullscreenUi(): void {
    const on = Boolean(document.fullscreenElement);
    const label = document.getElementById('fullscreen-label');
    if (label) label.textContent = on ? 'Выйти из полного экрана' : 'На весь экран';
  }

  private refreshInstallUi(): void {
    const chip = document.getElementById('btn-install');
    const settings = document.getElementById('btn-install-settings');
    const installable = !this.standalone && (Boolean(this.installPrompt) || this.isIos());
    if (chip) chip.hidden = !installable;
    if (settings) {
      settings.hidden = this.standalone;
      settings.textContent = this.installPrompt ? 'Установить приложение' : 'Установить на телефон';
    }
  }

  private async promptInstall(): Promise<void> {
    if (this.standalone) {
      this.showToast('Уже установлено на этом устройстве', 'good');
      return;
    }
    if (this.installPrompt) {
      const prompt = this.installPrompt;
      this.installPrompt = null;
      try {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice.outcome === 'accepted') {
          this.save.installed = true;
          writeSave(this.save);
        }
      } catch {
        /* ignore */
      }
      this.refreshInstallUi();
      return;
    }
    this.openModal('modal-install');
  }

  private openSalon(): void {
    this.renderSalon();
    this.model.state.tutorial = 4;
    this.model.state.tutorialDone = true;
    this.salonTutorialTimer = 0;
    this.uiPaused = true;
    this.input.setEnabled(false);
    this.openModal('modal-salon');
  }

  private renderSalon(): void {
    const list = document.getElementById('salon-list');
    const fine = document.getElementById('salon-fine');
    if (!list) return;
    const people = [...this.model.state.onboardList].sort((a, b) => a.to - b.to);
    list.replaceChildren();
    if (people.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'salon-empty';
      empty.textContent = 'Салон пуст. Остановитесь у тротуара и посадите первых пассажиров.';
      list.appendChild(empty);
    } else {
      for (const person of people) {
        const row = this.salonRow(person);
        if (person.to === this.model.state.nextStop) row.classList.add('is-next');
        list.appendChild(row);
      }
    }
    if (fine) {
      fine.textContent = `Занято ${people.length} из ${ROUTE.capacity} мест. Ближайший выход — «${ROUTE.stops[this.model.state.nextStop]?.name ?? 'Левый берег'}».`;
    }
  }

  private salonRow(person: Passenger): HTMLElement {
    const row = document.createElement('div');
    row.className = `salon-person salon-person--${person.kind}`;
    const badge = document.createElement('i');
    badge.className = 'salon-person__badge';
    badge.textContent = passengerKindLabel(person.kind).slice(0, 2).toUpperCase();
    const copy = document.createElement('div');
    copy.className = 'salon-person__copy';
    const name = document.createElement('b');
    name.textContent = person.name;
    const line = document.createElement('span');
    line.textContent = person.line;
    copy.append(name, line);
    const to = document.createElement('em');
    to.className = 'salon-person__to';
    to.textContent = ROUTE.stops[person.to]?.name ?? 'Конечная';
    row.append(badge, copy, to);
    return row;
  }

  private buzz(pattern: number | number[]): void {
    if (this.save.settings.calm || !this.isTouch()) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      /* не поддерживается */
    }
  }

  private updateSaveUi(): void {
    const active = this.save.activeShift;
    const resumable = Boolean(active && !active.ended && active.run < TOTAL_RUNS);
    const label = document.querySelector<HTMLElement>('#btn-start span');
    if (label) label.textContent = resumable ? 'Продолжить смену' : 'Начать смену';
    const best = document.getElementById('menu-best');
    if (!best) return;
    const activeBit = resumable && active ? ` · смена ${active.run + 1}/3` : '';
    if (this.save.bestShiftScore > 0) {
      best.innerHTML =
        `лучшая смена: <b>${this.save.bestShiftScore.toLocaleString('ru-RU')}</b>` +
        ` · концовки ${this.save.endings.length}/4${activeBit}`;
      return;
    }
    best.innerHTML =
      this.save.bestScore > 0
        ? `рекорд: <b>${this.save.bestScore.toLocaleString('ru-RU')}</b> · ${'★'.repeat(this.save.bestStars)}${'☆'.repeat(3 - this.save.bestStars)}${activeBit}`
        : `рекорд: —${activeBit}`;
  }

  private toggleSound(): void {
    const next = !(this.save.settings.music || this.save.settings.sfx);
    this.save.settings.music = next;
    this.save.settings.sfx = next;
    this.applySettings(true);
    writeSave(this.save);
  }

  private applySettings(playClick: boolean): void {
    document.body.classList.toggle('calm', this.save.settings.calm);
    this.scene.calm = this.save.settings.calm;
    this.audio.setMusicEnabled(this.save.settings.music);
    this.audio.setSfxEnabled(this.save.settings.sfx);
    const on = this.save.settings.music || this.save.settings.sfx;
    this.audio.setMuted(!on);
    const label = el('sound-label');
    label.textContent = on ? 'ЗВУК ВКЛ' : 'ЗВУК ВЫКЛ';
    el('btn-sound').setAttribute('aria-pressed', String(on));
    const music = el<HTMLInputElement>('set-music');
    const sfx = el<HTMLInputElement>('set-sfx');
    const calm = el<HTMLInputElement>('set-calm');
    music.checked = this.save.settings.music;
    sfx.checked = this.save.settings.sfx;
    calm.checked = this.save.settings.calm;
    const pauseSound = document.getElementById('btn-pause-sound');
    if (pauseSound) pauseSound.textContent = on ? 'Звук: вкл' : 'Звук: выкл';
    if (playClick) this.audio.play('click', { volume: 0.3 });
  }

  private showScreen(name: ScreenName): void {
    this.screen = name;
    for (const [key, node] of Object.entries(this.screens)) {
      node.classList.toggle('is-active', key === name);
    }
    if (name === 'game') {
      const app = document.getElementById('app');
      if (app) app.scrollTop = 0;
      window.scrollTo(0, 0);
    }
    if (name === 'menu') this.updateSaveUi();
  }

  private buildDots(): void {
    this.hud.dots.innerHTML = '';
    for (let i = 0; i < ROUTE.stops.length; i += 1) {
      const dot = document.createElement('i');
      dot.title = ROUTE.stops[i].name;
      this.hud.dots.appendChild(dot);
    }
  }

  private async startRun(mode: RunMode = 'shift'): Promise<void> {
    if (this.screen === 'loading') return;
    void this.enterImmersive();
    this.closeAllModals();
    const urlSeed = Number(new URLSearchParams(window.location.search).get('seed')) || 0;
    const dailySeed = this.dailySeed();
    this.mode = mode;
    this.dailyRun = mode === 'daily' && !urlSeed;

    if (mode === 'shift') {
      const active = this.save.activeShift;
      const resumable = active && !active.ended && active.run < TOTAL_RUNS;
      this.shift = resumable ? active : createShift(urlSeed || ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0));
      this.launchRun(nextRunSeed(this.shift), nextRunOptions(this.shift), nextRunLabel(this.shift));
      return;
    }

    this.shift = null;
    const seed = urlSeed || (mode === 'daily' ? dailySeed : ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0));
    this.launchRun(seed, { events: true }, mode === 'daily' ? 'Рейс дня' : 'Один рейс');
  }

  private startNextShiftRun(): void {
    if (this.screen === 'loading' || !this.shift || this.shift.ended) return;
    this.closeAllModals();
    this.launchRun(
      nextRunSeed(this.shift),
      nextRunOptions(this.shift),
      nextRunLabel(this.shift),
    );
  }

  private launchRun(seed: number, options: RunOptions, label: string): void {
    this.runSeed = seed >>> 0;
    this.model.reset(seed, options);
    this.model.start();
    this.scene.snow.reset();
    this.scene.effects.texts.length = 0;
    this.scene.effects.shards.length = 0;
    this.paused = false;
    this.quitRequested = false;
    this.resultTimer = 0;
    this.resultShown = false;
    this.lastTutorialKey = '';
    this.lastDistrict = '';
    this.lastSalonSignature = '';
    this.salonTutorialTimer = 0;
    this.input.clear();
    this.input.setEnabled(true);
    this.pauseModal.classList.remove('is-open');
    this.toastsEl.innerHTML = '';
    this.radioEl.classList.remove('is-on');
    this.radioEl.classList.remove('radio--passenger');
    this.comboEl.classList.remove('is-on');
    this.eventEl.classList.remove('is-on');
    this.eventSignature = '';
    this.showScreen('game');
    this.audio.setMode('game');
    this.audio.setDistrict('city');
    void this.audio.ensureMusic('bridge');
    void this.audio.ensureMusic('left');
    void this.audio.ensureMusic('garage');
    void this.audio.unlock();
    this.audio.play('whoosh', { volume: 0.4 });
    this.updateHud();
    this.showLocation('ЛЮБИНСКИЙ ПРОСПЕКТ', 'исторический центр', 3.4);
    if (this.mode === 'shift' && this.shift) {
      this.showToast(`Рейс ${this.shift.run + 1} из 3 · ${label}`, 'good');
    } else if (this.dailyRun) {
      this.showToast('Рейс дня. У всех сегодня те же пассажиры и дорога.', 'good');
    } else {
      this.showToast('Один рейс. Довезём всех.', 'good');
    }
    this.persistShift();
    el<HTMLButtonElement>('btn-again').blur();
  }

  /** Чекпоинт активной смены: старт рейса, автопарк, покупка. */
  private persistShift(): void {
    if (this.mode !== 'shift') return;
    this.save.activeShift = this.shift && !this.shift.ended ? this.shift : null;
    writeSave(this.save);
    this.updateSaveUi();
  }

  private dailySeed(): number {
    const d = new Date();
    return Number(`${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`) >>> 0;
  }

  private updateDailyLabel(): void {
    const label = document.getElementById('daily-date');
    if (!label) return;
    const d = new Date();
    label.textContent = `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`;
  }

  private quitRun(): void {
    if (this.screen !== 'game') return;
    this.pauseModal.classList.remove('is-open');
    this.paused = false;
    this.quitRequested = true;
    this.model.state.phase = 'failed';
    this.model.state.failure = 'Смена завершена досрочно';
    this.audio.setMode('result');
    this.audio.play('fail', { volume: 0.5 });
    this.showResult();
  }

  private togglePause(force?: boolean): void {
    if (this.screen !== 'game') return;
    const next = force ?? !this.paused;
    if (next === this.paused) return;
    if (
      this.model.state.phase !== 'driving' &&
      this.model.state.phase !== 'boarding' &&
      this.model.state.phase !== 'countdown' &&
      this.model.state.phase !== 'event'
    ) {
      return;
    }
    this.paused = next;
    this.pauseModal.classList.toggle('is-open', this.paused);
    this.input.setEnabled(!this.paused);
    if (this.paused) {
      void this.audio.pause();
    } else {
      void this.audio.resume();
    }
  }

  private loop = (): void => {
    requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = clamp((now - this.lastFrame) / 1000, 0, 0.05);
    this.lastFrame = now;
    this.audio.tick();
    const state = this.model.state;
    if (this.screen === 'game') {
      if (!this.paused && !this.uiPaused) {
        const events = this.model.update(dt, {
          lane: this.input.consumeLane(),
          brake: this.input.brake,
        });
        this.handleEvents(events);
        this.audio.update(state.speed, this.scene.bridgeMix(state.z));
        this.audio.setDistrict(this.districtMusic(state.z));
        this.updateHud();
        this.updateTutorial();
        this.updateTimers(dt);
        this.updateEventUi();
        if (state.phase === 'arrived' || state.phase === 'failed') {
          this.input.setEnabled(false);
          this.resultTimer += dt;
          if (!this.resultShown) {
            if (state.phase === 'arrived' && this.resultTimer > 3.0) this.showResult();
            if (state.phase === 'failed' && this.resultTimer > 2.3) this.showResult();
          }
        }
      }
      this.scene.renderGame(state, this.paused ? 0 : dt);
    } else {
      this.scene.renderMenu(dt * (this.screen === 'result' ? 0.55 : 1), state);
    }
  };

  private districtMusic(z: number): MusicId {
    const d = districtAt(z).id;
    return d === 'bridge' ? 'bridge' : d === 'left' ? 'left' : 'city';
  }

  private handleEvents(events: GameEvent[]): void {
    const state = this.model.state;
    const point = this.scene.playerPoint(state);
    const px = point.x;
    const py = point.y;
    for (const ev of events) {
      switch (ev.type) {
        case 'collision': {
          this.audio.play('crash', { volume: 0.9, pan: 0.1 });
          this.scene.effects.burst(px, py - 10, '#f5c451', 16);
          this.scene.effects.text(px, py - 80, '−10', '#ff7055', 30);
          this.showToast('Авария! Состояние −10', 'bad');
          break;
        }
        case 'pothole': {
          this.audio.play('thud', { volume: 0.7 });
          this.scene.effects.text(px, py + 20, '−4', '#ff7055', 24);
          this.showToast('Яма. Подвеска −4', 'bad');
          break;
        }
        case 'cones': {
          this.audio.play('crash', { volume: 0.7 });
          this.scene.effects.text(px, py + 10, '−8', '#ff7055', 27);
          this.showToast('Перекрытие. Объезжай заранее', 'bad');
          this.buzz([12, 40, 12]);
          break;
        }
        case 'ice': {
          this.audio.play('skid', { volume: 0.6 });
          this.scene.effects.text(px, py - 60, 'ГОЛОЛЁД', '#b8e4ef', 24);
          this.showToast('Гололёд! Держи руль', 'bad');
          break;
        }
        case 'board': {
          this.audio.play('door', { volume: 0.55, pan: 0.2 });
          window.setTimeout(() => this.audio.play('coin', { volume: 0.28, pan: 0.25 }), 420);
          this.buzz(ev.perfect ? [10, 40, 18] : 12);
          if (ev.dropped > 0) {
            this.scene.effects.text(px, py - 116, `−${ev.dropped}`, '#7fd6a8', 26);
          }
          if (ev.boarded > 0) {
            this.scene.effects.text(px, py - 100, `+${ev.boarded}`, '#f5c451', 33);
          }
          this.announceBoard(ev);
          break;
        }
        case 'leftBehind': {
          this.showToast(`Не все влезли: ${ev.count} ${plural(ev.count, ['человек остался', 'человека остались', 'человек остались'])}`, 'bad');
          break;
        }
        case 'complaint': {
          this.audio.play('bell', { volume: 0.2, rate: 0.68 });
          this.showToast(`${ev.passenger.name} не доехал(а): жалоба`, 'bad');
          this.buzz([16, 50, 16]);
          break;
        }
        case 'request': {
          this.showPassenger(ev.request.passengerName, ev.text);
          this.showToast('Остановка по просьбе: прижмись к тротуару', '');
          break;
        }
        case 'requestDone': {
          this.audio.play('coin', { volume: 0.32, pan: 0.2 });
          this.scene.effects.text(px, py - 80, `+${ev.tip} ₽`, '#7fd6a8', 27);
          this.showToast(`${ev.request.passengerName}: спасибо, с меня пирожок`, 'good');
          this.buzz([8, 30, 8]);
          break;
        }
        case 'requestFailed': {
          this.audio.play('bell', { volume: 0.18, rate: 0.62 });
          this.showToast(`${ev.request.passengerName} не дождался ларька`, 'bad');
          break;
        }
        case 'event': {
          this.input.clear();
          this.audio.play('radio', { volume: 0.24, pan: -0.15 });
          this.buzz([18, 60, 18]);
          this.renderEventCard(ev.event);
          break;
        }
        case 'eventResult': {
          this.hideEventCard();
          const effect = ev.effect;
          if (effect.tone === 'good') {
            this.audio.play('coin', { volume: 0.3, pan: 0.15 });
            this.showToast(effect.text, 'good');
            this.buzz([8, 30, 8]);
          } else if (effect.tone === 'bad') {
            this.audio.play('bell', { volume: 0.22, rate: 0.68 });
            this.showToast(effect.text, 'bad');
            this.buzz([16, 50, 16]);
          } else {
            this.audio.play('click', { volume: 0.32 });
            this.showToast(effect.text, '');
          }
          const bits: string[] = [];
          if (effect.time) bits.push(`${effect.time > 0 ? '+' : ''}${effect.time} с`);
          if (effect.money) bits.push(`${effect.money > 0 ? '+' : ''}${effect.money} ₽`);
          if (effect.condition) bits.push(`кузов ${effect.condition > 0 ? '+' : ''}${effect.condition}`);
          if (effect.reputation) bits.push(`репутация ${effect.reputation > 0 ? '+' : ''}${effect.reputation}`);
          if (bits.length > 0) {
            this.scene.effects.text(
              px,
              py - 120,
              bits.join(' · '),
              effect.tone === 'bad' ? '#ff7055' : '#f5c451',
              24,
            );
          }
          break;
        }
        case 'reputation': {
          if (Math.abs(ev.amount) >= 3) {
            this.showToast(
              `Репутация ${ev.amount > 0 ? '+' : ''}${ev.amount}: ${ev.reason}`,
              ev.amount > 0 ? 'good' : 'bad',
            );
          }
          break;
        }
        case 'tip': {
          this.scene.effects.text(px + 40, py - 130, `+${ev.amount} ₽`, '#7fd6a8', 24);
          break;
        }
        case 'miss': {
          this.audio.play('bell', { volume: 0.22, rate: 0.72 });
          this.scene.effects.text(px, py - 70, 'ПРОПУСК', '#ff7055', 24);
          this.showToast('Остановка пропущена', 'bad');
          break;
        }
        case 'radio': {
          this.showRadio(ev.text);
          break;
        }
        case 'combo': {
          this.audio.play('star', { volume: 0.12, rate: 1.15 });
          this.showToast(`Чистая езда ×${ev.level}`, 'good');
          break;
        }
        case 'arrive': {
          this.audio.play('arrive', { volume: 0.65 });
          this.audio.setMode('result');
          this.showToast('Конечная. Все дома.', 'good');
          this.showLocation('ЛЕВЫЙ БЕРЕГ', 'конечная · автопарк №7', 5);
          this.scene.effects.text(px, py - 160, 'КОНЕЧНАЯ', '#f5c451', 42);
          break;
        }
        case 'fail': {
          this.audio.play('fail', { volume: 0.6 });
          this.audio.setMode('result');
          this.showToast(ev.reason, 'bad');
          break;
        }
        case 'hint': {
          this.showToast(ev.text, '');
          break;
        }
        case 'lane':
        case 'brake':
        case 'milestone':
          break;
      }
    }
  }

  /** Карточка дорожного события: два варианта и таймер до авто-решения. */
  private renderEventCard(pending: PendingEvent): void {
    this.eventSignature = pending.defId;
    this.eventTitle.textContent = pending.title;
    this.eventIcon.innerHTML = eventIconMarkup(pending.visual);
    this.eventChoices.replaceChildren();
    pending.choices.forEach((choice, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'event__choice';
      button.dataset.choice = String(index);
      button.dataset.tone = choice.effect.tone;
      const key = document.createElement('kbd');
      key.textContent = String(index + 1);
      const copy = document.createElement('span');
      const label = document.createElement('b');
      label.textContent = choice.label;
      const hint = document.createElement('em');
      hint.textContent = choice.hint;
      copy.append(label, hint);
      button.append(key, copy);
      this.eventChoices.appendChild(button);
    });
    this.eventEl.classList.add('is-on');
    this.eventTimerFill.style.width = '100%';
    this.eventChoices.querySelector<HTMLButtonElement>('[data-choice="0"]')?.focus({
      preventScroll: true,
    });
  }

  private hideEventCard(): void {
    this.eventSignature = '';
    this.eventEl.classList.remove('is-on');
  }

  private updateEventUi(): void {
    const pending = this.model.state.pendingEvent;
    if (!pending) {
      if (this.eventSignature) this.hideEventCard();
      return;
    }
    if (this.eventSignature !== pending.defId) this.renderEventCard(pending);
    const left = clamp(1 - pending.t / Math.max(0.001, pending.duration), 0, 1);
    this.eventTimerFill.style.width = `${left * 100}%`;
    this.eventTimerFill.style.background = left < 0.3 ? 'var(--red)' : 'var(--yellow)';
  }

  private resolveEventChoice(index: number): void {
    if (this.screen !== 'game' || this.paused) return;
    const pending = this.model.state.pendingEvent;
    if (!pending) return;
    this.audio.play('click', { volume: 0.28 });
    const events = this.model.resolveEvent(index);
    this.handleEvents(events);
    this.hideEventCard();
    this.input.clear();
    this.updateHud();
  }

  private announceBoard(ev: Extract<GameEvent, { type: 'board' }>): void {
    const namedOut = ev.droppedPeople.filter((p) => p.named);
    if (namedOut.length > 0) {
      const first = namedOut[0];
      this.showToast(`${first.name}: «${first.thanks}»`, 'good');
    } else if (ev.dropped > 0) {
      this.showToast(`Вышли ${ev.dropped} ${plural(ev.dropped, ['пассажир', 'пассажира', 'пассажиров'])}`, 'good');
    }
    const namedIn = ev.boardedPeople.filter((p) => p.named);
    if (namedIn.length > 0) {
      const first = namedIn[0];
      const rest = namedIn.length - 1;
      this.showToast(`${first.name}: «${first.line}»${rest > 0 ? ` и ещё ${rest}` : ''}`, 'good');
    } else if (ev.boarded > 0) {
      this.showToast(`Сели ${ev.boarded} ${plural(ev.boarded, ['пассажир', 'пассажира', 'пассажиров'])}`, 'good');
    }
    if (ev.perfect) this.showToast('Идеальная остановка. Чаевые в кармане', 'good');
  }

  private updateHud(): void {
    const s = this.model.state;
    const stop = ROUTE.stops[clamp(s.nextStop, 0, ROUTE.stops.length - 1)] ?? ROUTE.stops[0];
    const dist = Math.max(0, stop.at - s.z);
    this.hud.stop.textContent = stop.name;
    this.hud.distance.textContent = formatMeters(dist);
    const exits = s.onboardList.filter((p) => p.to === s.nextStop).length;
    this.hud.exit.textContent = exits > 0 ? `выходят ${exits}` : '';
    this.hud.exit.classList.toggle('is-on', exits > 0);
    this.hud.time.textContent = formatClock(s.clock);
    this.hud.timerLabel.textContent = formatTime(s.timeLeft);
    const kmh = Math.round(s.speed);
    this.hud.speedoValue.textContent = String(kmh);
    this.hud.speedoValue.style.color = s.speed <= 30 ? 'var(--teal)' : 'var(--paper)';
    this.hud.speedoFill.style.strokeDasharray = `${clamp(kmh / 90, 0, 1) * 75} 100`;
    this.hud.timerFill.style.width = `${clamp((s.timeLeft / this.model.runDuration) * 100, 0, 100)}%`;
    this.hud.timerFill.style.background = s.timeLeft < 60 ? 'var(--red)' : 'var(--yellow)';
    this.hud.seats.textContent = `${s.onboard}/${ROUTE.capacity}`;
    this.salonButton.classList.toggle('is-highlight', s.tutorial === 3 && !s.tutorialDone);
    const salonSig = `${s.onboard}:${s.nextStop}:${s.onboardList.map((p) => p.id).join(',')}`;
    if (salonSig !== this.lastSalonSignature) {
      this.lastSalonSignature = salonSig;
      if (document.getElementById('modal-salon')?.classList.contains('is-open')) this.renderSalon();
    }
    this.hud.condition.textContent = String(Math.round(s.condition));
    this.hud.condition.style.color = s.condition < 35 ? 'var(--red-2)' : '';
    this.hud.money.textContent = Math.round(s.money).toLocaleString('ru-RU');
    this.hud.reputation.textContent = String(Math.round(s.reputation));
    this.hud.reputation.style.color = s.reputation < 40 ? 'var(--red-2)' : '';
    this.hud.progress.style.width = `${clamp((s.z / ROUTE.finalAt) * 100, 0, 100)}%`;
    this.hud.district.textContent = districtAt(s.z).name;
    if (s.combo > 1) {
      this.comboEl.classList.add('is-on');
      const b = this.comboEl.querySelector('b');
      if (b) b.textContent = String(s.combo);
    } else {
      this.comboEl.classList.remove('is-on');
    }
    const dots = this.hud.dots.children;
    for (let i = 0; i < dots.length; i += 1) {
      const dot = dots[i] as HTMLElement;
      dot.className = '';
      if (s.served[i]) dot.classList.add('is-passed');
      else if (s.missed[i]) dot.classList.add('is-missed');
      else if (i === s.nextStop) dot.classList.add('is-next');
    }
    const d = districtAt(s.z);
    if (d.id !== this.lastDistrict) {
      this.lastDistrict = d.id;
      if (s.runTime > 1) this.showLocation(d.name, d.subtitle, 3.2);
    }
  }

  private setTutorialVisible(visible: boolean): void {
    this.tutorialEl.classList.toggle('is-on', visible);
    document.body.classList.toggle('is-tutorial', visible);
  }

  private updateTutorial(): void {
    const s = this.model.state;
    if (s.tutorialDone || s.phase === 'arrived' || s.phase === 'failed' || s.phase === 'event') {
      this.setTutorialVisible(false);
      this.tutorialEl.innerHTML = '';
      this.lastTutorialKey = 'off';
      return;
    }
    if (s.tutorial === 0 && s.runTime > 7) s.tutorial = 1;
    if (s.tutorial === 1 && s.runTime > 14) s.tutorial = 2;
    if (s.tutorial >= 4) {
      s.tutorialDone = true;
      this.setTutorialVisible(false);
      this.tutorialEl.innerHTML = '';
      this.lastTutorialKey = 'off';
      return;
    }
    if (s.tutorial === 3 && this.salonTutorialTimer <= 0) this.salonTutorialTimer = 8;
    const firstStop = ROUTE.stops[0];
    const past = firstStop.at - s.z;
    const step = s.tutorial === 3
      ? 3
      : s.tutorial === 2 && past < 9500
        ? 2
        : Math.min(1, s.tutorial);
    const visible = step === 3 ? true : step === 2 ? past < 9500 && past > -900 : true;
    const key = visible ? `t${step}` : 'off';
    if (key === this.lastTutorialKey) {
      this.setTutorialVisible(visible);
      return;
    }
    this.lastTutorialKey = key;
    if (!visible) {
      this.setTutorialVisible(false);
      return;
    }
    const data =
      step === 0
        ? { n: 1, t: 'Держи полосу', p: '↑ ↓ (или W S) — перестроиться. Вниз — к остановке, вверх — от тихоходов.' }
        : step === 1
          ? { n: 2, t: 'Тормози заранее', p: 'Space — тормоз. Перед остановкой сбрось скорость ниже 30.' }
          : step === 2
            ? { n: 3, t: 'Первый пассажир', p: 'Прижмись вниз (↓) и остановись в жёлтом кармане у тротуара.' }
            : { n: 4, t: 'Кто едет?', p: 'Нажми «салон» в HUD: имена, адреса и кто выходит на следующей.' };
    this.tutorialEl.innerHTML = `
      <div class="tutorial__card">
        <div class="tutorial__num">${data.n}</div>
        <div class="tutorial__copy"><strong>${data.t}</strong><p>${data.p}</p></div>
        <button class="tutorial__skip" type="button">Пропустить</button>
      </div>`;
    this.setTutorialVisible(true);
    this.tutorialEl.querySelector('.tutorial__skip')?.addEventListener('click', () => {
      this.model.state.tutorialDone = true;
      this.model.state.tutorial = 4;
      this.setTutorialVisible(false);
    });
  }

  private updateTimers(dt: number): void {
    if (this.salonTutorialTimer > 0) {
      this.salonTutorialTimer -= dt;
      if (this.salonTutorialTimer <= 0) {
        this.model.state.tutorial = 4;
        this.model.state.tutorialDone = true;
      }
    }
    if (this.locationTimer > 0) {
      this.locationTimer -= dt;
      if (this.locationTimer <= 0) this.locationEl.classList.remove('is-on');
    }
    if (this.radioTimer > 0) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) this.radioEl.classList.remove('is-on');
    }
  }

  private showLocation(kicker: string, sub: string, seconds = 3): void {
    this.locationKicker.textContent = kicker;
    this.locationSub.textContent = sub;
    this.locationEl.classList.add('is-on');
    this.locationTimer = seconds;
  }

  private showRadio(text: string): void {
    this.radioLabel.textContent = 'ДИСПЕТЧЕР';
    this.radioEl.classList.remove('radio--passenger');
    this.radioText.textContent = text;
    this.radioEl.classList.add('is-on');
    this.radioTimer = 6;
    this.audio.play('radio', { volume: 0.2, pan: -0.1 });
  }

  private showPassenger(name: string, text: string): void {
    this.radioLabel.textContent = name.toUpperCase();
    this.radioEl.classList.add('radio--passenger');
    this.radioText.textContent = text;
    this.radioEl.classList.add('is-on');
    this.radioTimer = 8;
    this.audio.play('door', { volume: 0.28, pan: 0.25 });
  }

  private showToast(text: string, kind: 'good' | 'bad' | '' = ''): void {
    const toast = document.createElement('div');
    toast.className = `toast${kind ? ` toast--${kind}` : ''}`;
    toast.textContent = text;
    this.toastsEl.appendChild(toast);
    while (this.toastsEl.children.length > (this.isTouch() ? 3 : 4)) {
      this.toastsEl.firstElementChild?.remove();
    }
    const id = window.setTimeout(() => {
      toast.classList.add('is-out');
      window.setTimeout(() => toast.remove(), 320);
      this.toastTimeouts.delete(id);
    }, 2300);
    this.toastTimeouts.add(id);
  }

  /** Автопарк между рейсами: ремонт, шины, термос и чистый салон. */
  private showGarage(): void {
    if (!this.shift || this.shift.ended) return;
    this.renderGarage();
    this.persistShift();
    this.showScreen('garage');
    this.screens.garage.scrollTop = 0;
    this.audio.setMode('menu');
    this.audio.setDistrict('garage');
    this.audio.play('click', { volume: 0.35 });
  }

  private renderGarage(): void {
    const shift = this.shift;
    if (!shift) return;
    const totals = shiftTotals(shift);
    const last = shift.results[shift.results.length - 1];
    const towed = Boolean(last && !last.win);
    this.garageTitle.textContent = `После рейса ${shift.run} из 3`;
    this.garageMeta.textContent =
      `Заработано ${formatMoney(totals.earned)} · довезено ${totals.delivered} · ` +
      `идеальных остановок ${totals.perfectStops}`;
    this.garageAlert.hidden = !towed;
    this.garageAlert.textContent = towed
      ? 'Эвакуатор привёз машину. Рейс сорван, но смена продолжается.'
      : '';
    this.garageMoney.textContent = `${Math.round(shift.money).toLocaleString('ru-RU')} ₽`;
    this.garageCondition.textContent = `${Math.round(shift.condition)}%`;
    this.garageReputation.textContent = String(Math.round(shift.reputation));
    this.garageUpgrades.replaceChildren();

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
      buy.addEventListener('click', () => {
        if (!this.shift) return;
        const next = buyUpgrade(this.shift, def.id);
        if (!next) return;
        this.shift = next;
        this.persistShift();
        this.audio.play('coin', { volume: 0.34, pan: 0.1 });
        this.renderGarage();
      });
      card.append(icon, copy, buy);
      this.garageUpgrades.appendChild(card);
    }

    const runsLeft = TOTAL_RUNS - shift.run;
    this.garagePreview.textContent =
      `${nextRunLabel(shift)} · состояние ${Math.round(shift.condition)}% · ` +
      `репутация ${Math.round(shift.reputation)} · осталось ${runsLeft} ${plural(runsLeft, ['рейс', 'рейса', 'рейсов'])}` +
      (shift.purchasedThisGarage ? ' · заезд закрыт' : ' · одно решение за заезд');
  }

  private showResult(): void {
    if (this.resultShown) return;
    this.resultShown = true;
    const res = this.model.getResult();
    const isShift = this.mode === 'shift' && Boolean(this.shift);
    let shiftEnding: EndingId | null = null;
    let totals: ReturnType<typeof shiftTotals> | null = null;

    if (isShift && this.shift) {
      if (this.quitRequested) {
        // «Завершить смену» в паузе закрывает весь вечер, а не один рейс.
        this.shift = { ...this.shift, ended: true, ending: 'failed' };
      } else {
        this.shift = completeRun(this.shift, res);
      }
      if (!this.shift.ended) {
        this.showGarage();
        return;
      }
      shiftEnding = this.shift.ending ?? 'survivor';
      totals = shiftTotals(this.shift);
    }

    const prevBest = this.save.bestScore;
    const prevShiftBest = this.save.bestShiftScore;
    if (isShift && this.shift && totals && shiftEnding) {
      this.save.activeShift = null;
      this.save.shifts += 1;
      if (shiftEnding !== 'failed') {
        this.save.bestShiftScore = Math.max(this.save.bestShiftScore, totals.score);
        this.save.bestShiftStars = Math.max(this.save.bestShiftStars, totals.stars);
        this.save.completed = true;
      }
      if (!this.save.endings.includes(shiftEnding)) this.save.endings.push(shiftEnding);
      this.save.runs += this.shift.run;
      // Личный рекорд рейса тоже обновляем — по последнему рейсу.
      if (res.win) {
        this.save.bestScore = Math.max(this.save.bestScore, res.score);
        this.save.bestStars = Math.max(this.save.bestStars, res.stars);
        this.save.bestDelivered = Math.max(this.save.bestDelivered, res.delivered);
        this.save.bestMoney = Math.max(this.save.bestMoney, res.money);
      }
    } else {
      this.save.runs += 1;
      if (res.win) {
        this.save.completed = true;
        this.save.bestScore = Math.max(this.save.bestScore, res.score);
        this.save.bestStars = Math.max(this.save.bestStars, res.stars);
        this.save.bestDelivered = Math.max(this.save.bestDelivered, res.delivered);
        this.save.bestMoney = Math.max(this.save.bestMoney, res.money);
      }
    }
    writeSave(this.save);
    this.updateSaveUi();

    let newRecord = false;
    let kicker = this.dailyRun ? 'РЕЙС ДНЯ ЗАКРЫТ' : 'СМЕНА ЗАКРЫТА';
    let headline = 'Водитель 347-го довёз город';
    let sub = 'Пассажиры расходятся по домам. Диспетчер ставит чайник.';
    let stampText = 'ЛИЧНЫЙ РЕКОРД';
    let stampOn = false;

    if (isShift && totals && shiftEnding) {
      const meta = ENDING_META[shiftEnding];
      kicker = meta.kicker;
      headline = meta.title;
      sub = shiftEnding === 'failed' && res.reason ? res.reason : meta.text;
      stampText = meta.stamp;
      stampOn = shiftEnding !== 'failed';
      newRecord = shiftEnding !== 'failed' && totals.score > prevShiftBest;
      if (newRecord) stampText = 'ЛУЧШАЯ СМЕНА';
      this.resultEls.passengers.textContent = `${totals.delivered}`;
      this.resultEls.money.textContent = formatMoney(totals.wallet);
      this.resultEls.moneyLabel.textContent = 'кошелёк';
      this.resultEls.condition.textContent = `${totals.condition}%`;
      this.resultEls.reputation.textContent = `${totals.reputation}`;
      this.resultEls.time.textContent = formatTime(totals.runTime);
      this.setStars(totals.stars);
      this.renderPeople(shiftResultPeople(this.shift!, 3), totals.delivered > 0);
      const complaintBit = totals.complaints > 0
        ? ` · ${totals.complaints} ${plural(totals.complaints, ['жалоба', 'жалобы', 'жалоб'])}`
        : ' · без жалоб';
      this.resultEls.reason.textContent =
        `${this.shift!.run} ${plural(this.shift!.run, ['рейс', 'рейса', 'рейсов'])} · ` +
        `${totals.delivered} ${plural(totals.delivered, ['пассажир', 'пассажира', 'пассажиров'])} · ` +
        `${totals.perfectStops} ${plural(totals.perfectStops, ['идеальная остановка', 'идеальные остановки', 'идеальных остановок'])}` +
        `${complaintBit} · рейтинг ${totals.score}`;
      const decisions = this.shift!.results.flatMap((r) => r.events.map((e) => e.label));
      this.resultEls.events.textContent = decisions.length > 0
        ? `Решения в пути: ${decisions.slice(-4).join(' · ')}.`
        : 'В пути обошлось без происшествий.';
    } else {
      newRecord = res.win && res.score > prevBest;
      this.resultEls.passengers.textContent = `${res.delivered}`;
      this.resultEls.money.textContent = formatMoney(res.money);
      this.resultEls.moneyLabel.textContent = 'выручка';
      this.resultEls.condition.textContent = `${res.condition}%`;
      this.resultEls.reputation.textContent = `${res.reputation}`;
      this.resultEls.time.textContent = formatTime(res.runTime);
      this.setStars(res.stars);
      this.renderPeople(res.people.slice(0, 3), res.win);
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
      this.resultEls.reason.textContent = res.win
        ? `${res.delivered} ${plural(res.delivered, ['пассажир', 'пассажира', 'пассажиров'])} из ${res.totalWaiting} · ${res.perfectStops} ${plural(res.perfectStops, ['идеальная остановка', 'идеальные остановки', 'идеальных остановок'])}${missed ? ` · ${missed} ${plural(missed, ['остановка', 'остановки', 'остановок'])} пропущено` : ''}${complaintBit}${leftBit}${requestBit} · репутация ${res.reputation} · рейтинг ${res.score}`
        : `${res.reason ?? 'Рейс не завершён'} · ${res.delivered} ${plural(res.delivered, ['пассажир', 'пассажира', 'пассажиров'])} · рейтинг ${res.score}`;
      const decisions = res.events.map((e) => e.label);
      this.resultEls.events.textContent = decisions.length > 0
        ? `Решения в пути: ${decisions.slice(0, 4).join(' · ')}.`
        : 'В пути обошлось без происшествий.';
      if (!res.win) {
        kicker = this.dailyRun ? 'РЕЙС ДНЯ СОРВАН' : 'СМЕНА СОРВАНА';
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

    this.resultEls.kicker.textContent = kicker;
    this.resultEls.headline.textContent = headline;
    this.resultEls.sub.textContent = sub;
    this.resultEls.stamp.classList.toggle('is-on', stampOn);
    this.resultEls.stamp.textContent = stampText;
    this.resultEls.share.textContent = 'Поделиться';
    this.showScreen('result');
    this.screens.result.scrollTop = 0;
    this.audio.setMode('result');
    this.audio.setDistrict('garage');
    this.audio.play(res.win || (totals && shiftEnding !== 'failed') ? 'star' : 'fail', {
      volume: 0.32,
    });
    window.setTimeout(() => {
      if (this.screen === 'result') el<HTMLButtonElement>('btn-again').focus({ preventScroll: true });
    }, 450);
  }

  private setStars(value: number): void {
    const stars = this.resultEls.stars.children;
    for (let i = 0; i < stars.length; i += 1) {
      (stars[i] as HTMLElement).classList.toggle('is-on', i < value);
    }
  }

  private renderPeople(people: RunResultPeople, win: boolean): void {
    this.resultEls.people.replaceChildren();
    for (const person of people) {
      const row = document.createElement('div');
      row.className = 'paper__person';
      const name = document.createElement('b');
      name.textContent = person.name;
      const story = document.createElement('span');
      story.textContent = person.story;
      row.append(name, story);
      this.resultEls.people.appendChild(row);
    }
    if (people.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'paper__person paper__person--empty';
      empty.textContent = win ? 'В этот раз никто не доехал до своей остановки.' : 'Салон опустел раньше конечной.';
      this.resultEls.people.appendChild(empty);
    }
  }

  private async share(): Promise<void> {
    const res = this.model.getResult();
    const canonical = 'https://vnrbchnk-lang.github.io/GameJam-Hoopers/';
    const shareSeed = this.shift?.seed ?? this.runSeed;
    const seedUrl = window.location.protocol === 'file:'
      ? `${canonical}?seed=${shareSeed}`
      : `${window.location.origin}${window.location.pathname}?seed=${shareSeed}`;
    let text = `«ОМСК 347» — ${res.win ? 'смена закрыта' : 'смена сорвана'}. ${res.delivered}/${res.totalWaiting} пассажиров, ${res.stars}★, ${res.score} очков. #GameJam2026 #Омск`;
    if (this.mode === 'shift' && this.shift?.ended && this.shift.ending) {
      const totals = shiftTotals(this.shift);
      const meta = ENDING_META[this.shift.ending];
      text = `«ОМСК 347» — ${meta.title}. ${totals.delivered} пассажиров за 3 рейса, ${totals.stars}★, ${totals.score} очков. #GameJam2026 #Омск`;
    }
    this.resultEls.share.textContent = 'Поделиться';
    if (navigator.share) {
      try {
        await navigator.share({ title: 'ОМСК 347 — вечерний рейс', text, url: seedUrl });
        return;
      } catch {
        /* пользователь отменил — предложим копию */
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${seedUrl}`);
      this.resultEls.share.textContent = 'Скопировано';
      window.setTimeout(() => {
        this.resultEls.share.textContent = 'Поделиться';
      }, 1800);
    } catch {
      this.resultEls.share.textContent = 'Не вышло :(';
      window.setTimeout(() => {
        this.resultEls.share.textContent = 'Поделиться';
      }, 1800);
    }
  }

  private goMenu(): void {
    this.pauseModal.classList.remove('is-open');
    this.paused = false;
    this.shift = null;
    this.input.setEnabled(false);
    this.showScreen('menu');
    this.audio.setMode('menu');
    this.audio.setDistrict('city');
    this.updateSaveUi();
  }

  private openModal(id: string): void {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.add('is-open');
    this.audio.play('click', { volume: 0.25 });
  }

  private closeModal(id: string): void {
    document.getElementById(id)?.classList.remove('is-open');
    if (id === 'modal-salon') this.resumeFromUi();
  }

  private closeAllModals(): void {
    document.querySelectorAll('.modal').forEach((m) => m.classList.remove('is-open'));
    this.resumeFromUi();
  }

  private resumeFromUi(): void {
    if (!this.uiPaused) return;
    this.uiPaused = false;
    if (this.screen === 'game' && !this.paused) {
      this.input.setEnabled(true);
    }
  }

  private anyModalOpen(): boolean {
    return Boolean(document.querySelector('.modal.is-open'));
  }

  // Для тестов и скриншотов: не влияет на обычную игру.
  debug(): {
    model: GameModel;
    scene: Scene;
    app: App;
    readonly state: GameState;
    readonly shift: ShiftState | null;
    start: (mode?: RunMode) => Promise<void>;
    resolveEvent: (index: number) => void;
    result: () => void;
  } {
    const app = this;
    return {
      model: this.model,
      scene: this.scene,
      app: this,
      get state() {
        return app.model.state;
      },
      get shift() {
        return app.shift;
      },
      start: (mode: RunMode = 'shift') => this.startRun(mode),
      resolveEvent: (index: number) => this.resolveEventChoice(index),
      result: () => this.showResult(),
    };
  }
}
