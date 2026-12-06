import { AudioEngine, type MusicId } from '../audio/audio';
import { GameModel } from '../game/model';
import { castForRoute } from '../game/passengers';
import { Input } from '../game/input';
import { ROUTE, districtAt, routeById } from '../game/route';
import { weatherForSeed, weatherById, type WeatherId } from '../game/weather';
import type { GameEvent, GameState, RouteDef, RunOptions } from '../game/types';
import { Scene } from '../render/scene';
import { clamp, formatClock, plural } from '../utils/math';
import { loadSave, requestPersistentStorage, resetSave, writeSave } from '../persistence/save';
import { MAX_RECORDS, type SaveData } from '../persistence/schema';
import { downloadSave, readSaveFile } from '../persistence/transfer';
import { el } from './dom';
import { Feedback } from './components/feedback';
import { Hud } from './components/hud';
import { EventCard } from './components/eventCard';
import { renderSalon } from './components/salon';
import { bindRecords, renderRecords } from './components/records';
import { posterFromRecord, posterFromResult, renderIssue } from './components/issue';
import { renderDiary } from './components/diary';
import { sharePoster } from '../share/poster';
import { buildResultView, paintResult, type ResultElements } from './screens/result';
import {
  enterFullscreen,
  isStandalone,
  isTouch,
  syncFullscreenLabel,
  toggleFullscreen,
} from './platform/fullscreen';
import { InstallManager } from './platform/install';
import { buzz as hapticBuzz } from './platform/haptics';

type ScreenName = 'loading' | 'menu' | 'game' | 'result';

/** Сколько последних событий помнить, чтобы новый рейс не повторял их. */
const RECENT_EVENTS = 8;

export class App {
  private scene: Scene;
  private route: RouteDef = ROUTE;
  private model = new GameModel();
  private input: Input;
  private audio = new AudioEngine();
  private save: SaveData;
  private screen: ScreenName = 'loading';
  private quitRequested = false;
  private paused = false;
  private uiPaused = false;
  private resultTimer = 0;
  private resultShown = false;
  private introActive = false;
  private introTimer = 0;
  private lastFocus: HTMLElement | null = null;
  private lastFrame = performance.now();
  private runSeed = 0;
  private weatherOverride: WeatherId | null = null;
  private brakeSoundAt = -10;
  private announcedLights = new Set<string>();
  private warnedLights = new Set<string>();

  private screens: Record<ScreenName, HTMLElement>;
  private feedback: Feedback;
  private hud: Hud;
  private eventCard: EventCard;
  private install: InstallManager;
  private resultEls: ResultElements & { share: HTMLElement };

  constructor() {
    this.save = loadSave();
    this.route = routeById(this.save.lastRoute);
    this.model.setRoute(this.route);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.save.settings.calm = true;
    }
    document.body.classList.toggle('is-standalone', isStandalone());
    this.scene = new Scene(el<HTMLCanvasElement>('stage'));
    this.input = new Input();
    this.input.onPause = () => this.togglePause();
    this.input.setEnabled(false);

    this.screens = {
      loading: el('screen-loading'),
      menu: el('screen-menu'),
      game: el('screen-game'),
      result: el('screen-result'),
    };

    this.feedback = new Feedback({
      isTouch,
      playRadio: () => this.audio.play('radio', { volume: 0.2, pan: -0.1 }),
      playPassenger: () => this.audio.play('door', { volume: 0.28, pan: 0.25 }),
    });
    this.hud = new Hud({
      onDistrict: (d) => this.feedback.location(d.name, d.subtitle, 3.2),
      isSalonOpen: () => Boolean(document.getElementById('modal-salon')?.classList.contains('is-open')),
      renderSalon: () => this.renderSalon(),
    });
    this.eventCard = new EventCard((index) => this.resolveEventChoice(index));
    this.install = new InstallManager({
      onChange: () => this.refreshInstallUi(),
      onInstalled: () => {
        this.save.installed = true;
        writeSave(this.save);
        this.feedback.toast('Приложение на телефоне', 'good');
      },
    });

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
      goals: el('result-goals'),
      breakdown: el('result-breakdown'),
      hint: el('result-hint'),
      share: el('btn-share'),
    };

    this.bindUi();
    this.applySettings(false);
    this.updateSaveUi();
    this.refreshInstallUi();
    syncFullscreenLabel();
    this.hud.buildDots(this.route);
    this.renderTicket();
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
    void requestPersistentStorage();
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
    this.applyLaunchAction();
    // Первый запуск: короткое обучение само открывается поверх меню.
    // После первого завершённого рейса больше не мешает.
    if (this.save.runs === 0) {
      window.setTimeout(() => {
        if (this.screen === 'menu' && !this.anyModalOpen()) this.openModal('modal-howto');
      }, 650);
    }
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

  /** Ярлыки PWA: «Начать рейс» и «Рекорды» открывают игру сразу. */
  private applyLaunchAction(): void {
    const params = new URLSearchParams(window.location.search);
    const play = params.get('play') === '1';
    const records = params.get('records') === '1';
    if (!play && !records) return;
    params.delete('play');
    params.delete('records');
    const query = params.toString();
    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
      );
    } catch {
      /* file:// */
    }
    window.setTimeout(() => {
      if (play) void this.startRun();
      else this.openRecords();
    }, 240);
  }

  private bindUi(): void {
    el('btn-start').addEventListener('click', () => void this.startRun());
    el('btn-howto').addEventListener('click', () => this.openModal('modal-howto'));
    el('btn-settings').addEventListener('click', () => this.openModal('modal-settings'));
    el('btn-about').addEventListener('click', () => this.openModal('modal-about'));
    el('btn-records').addEventListener('click', () => this.openRecords());
    el('btn-diary').addEventListener('click', () => this.openDiary());
    document.querySelectorAll<HTMLElement>('.route-chip[data-route]').forEach((button) => {
      button.addEventListener('click', () => this.setRoute(button.dataset.route ?? 'evening-347'));
    });
    bindRecords(
      el('records-list'),
      (seed, routeId) => this.replaySeed(seed, routeId),
      (index) => this.openIssue(index),
    );
    el('btn-reset').addEventListener('click', () => {
      if (!window.confirm('Сбросить рекорды, настройки и память о событиях? Это нельзя отменить.')) return;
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
    el('btn-again').addEventListener('click', () => void this.startRun());
    el('btn-retry').addEventListener('click', () => this.replayCurrent());
    el('btn-result-menu').addEventListener('click', () => this.goMenu());
    el('btn-share').addEventListener('click', () => void this.share());
    el('btn-poster').addEventListener('click', () => void this.shareResultPoster());
    el('btn-issue-poster').addEventListener('click', () => void this.shareIssuePoster());
    el('btn-issue-replay').addEventListener('click', () => this.replayIssue());
    el('btn-fullscreen').addEventListener('click', () => void toggleFullscreen());
    el('btn-install').addEventListener('click', () => void this.promptInstall());
    el('btn-install-settings').addEventListener('click', () => void this.promptInstall());
    el('btn-salon').addEventListener('click', () => this.openSalon());
    el('btn-salon-close').addEventListener('click', () => this.closeModal('modal-salon'));
    el('btn-close-install').addEventListener('click', () => this.closeModal('modal-install'));
    el('btn-save-export').addEventListener('click', () => this.exportProgress());
    el('btn-save-import').addEventListener('click', () => el<HTMLInputElement>('save-import').click());
    el<HTMLInputElement>('save-import').addEventListener('change', (event) => {
      void this.importProgress(event.target as HTMLInputElement);
    });

    window.addEventListener('fullscreenchange', () => syncFullscreenLabel());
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
    el('set-event-timer').addEventListener('change', (e) => {
      this.save.settings.eventTimer = (e.target as HTMLInputElement).checked;
      this.applySettings(true);
      writeSave(this.save);
    });
    document.querySelectorAll<HTMLElement>('[data-close]').forEach((b) => {
      b.addEventListener('click', () => this.closeModal(`modal-${b.dataset.close}`));
    });
    document.querySelectorAll<HTMLElement>('.modal').forEach((m) => {
      m.addEventListener('pointerdown', (e) => {
        if (e.target === m) this.closeModal(m.id);
      });
    });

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

    document.getElementById('run-intro')?.addEventListener('pointerdown', () => this.finishIntro());

    window.addEventListener('keydown', (e) => {
      if (this.introActive) {
        if (e.key === 'm' || e.key === 'M') return;
        e.preventDefault();
        this.finishIntro();
        return;
      }
      // Сначала выбор в событии: Input тоже слушает стрелки и помечает их
      // defaultPrevented, поэтому проверка ниже не должна съедать выбор.
      if (
        this.screen === 'game' &&
        this.model.state.pendingEvent &&
        !this.paused &&
        !this.anyModalOpen()
      ) {
        if (e.key === '1' || e.key === 'ArrowLeft') {
          e.preventDefault();
          this.resolveEventChoice(0);
          return;
        }
        if (e.key === '2' || e.key === 'ArrowRight') {
          e.preventDefault();
          this.resolveEventChoice(1);
          return;
        }
      }
      if (e.defaultPrevented) return;
      if ((e.key === 'm' || e.key === 'M') && !e.repeat) {
        this.toggleSound();
        return;
      }
      if (e.key === 'Enter' && !e.repeat) {
        if (this.screen === 'menu' && !this.anyModalOpen()) {
          e.preventDefault();
          void this.startRun();
        } else if (this.screen === 'result' && !this.anyModalOpen()) {
          e.preventDefault();
          void this.startRun();
        }
      }
      if (e.key === 'Tab' && this.anyModalOpen()) {
        const modal = document.querySelector<HTMLElement>('.modal.is-open');
        if (modal) {
          const items = [...modal.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
          )].filter((node) => node.offsetParent !== null);
          if (items.length > 0) {
            const first = items[0];
            const last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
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
      if (!document.hidden) return;
      writeSave(this.save);
      if (this.screen === 'game' && !this.paused) this.togglePause(true);
    });
    // Телефон убивает вкладку без предупреждения: сохраняем последний чекпоинт.
    window.addEventListener('pagehide', () => writeSave(this.save));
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

  private refreshInstallUi(): void {
    const chip = document.getElementById('btn-install');
    const settings = document.getElementById('btn-install-settings');
    const installable = this.install.available;
    if (chip) chip.hidden = !installable;
    if (settings) {
      settings.hidden = this.install.installed;
      settings.textContent = 'Установить';
    }
  }

  private async promptInstall(): Promise<void> {
    if (this.install.installed) {
      this.feedback.toast('Уже установлено на этом устройстве', 'good');
      return;
    }
    const outcome = await this.install.ask();
    if (outcome === 'accepted') {
      this.save.installed = true;
      writeSave(this.save);
      return;
    }
    if (outcome === 'unavailable') this.openModal('modal-install');
    this.refreshInstallUi();
  }

  private openSalon(): void {
    this.renderSalon();
    this.uiPaused = true;
    this.input.setEnabled(false);
    this.openModal('modal-salon');
  }

  private openDiary(): void {
    renderDiary(el('diary-list'), document.getElementById('diary-fine'), this.save.metPassengers, this.route);
    this.openModal('modal-diary');
  }

  private issueIndex = -1;
  private lastView: ReturnType<typeof buildResultView> | null = null;

  private openIssue(index: number): void {
    const record = this.save.records[index];
    if (!record) return;
    this.issueIndex = index;
    renderIssue(record);
    this.openModal('modal-issue');
  }

  private replayIssue(): void {
    const record = this.save.records[this.issueIndex];
    if (!record) return;
    this.closeModal('modal-issue');
    this.closeModal('modal-records');
    this.replaySeed(record.seed, record.routeId);
  }

  private async shareIssuePoster(): Promise<void> {
    const record = this.save.records[this.issueIndex];
    if (!record) return;
    const result = await sharePoster(posterFromRecord(record));
    const button = el('btn-issue-poster');
    button.textContent = result === 'failed' ? 'Не вышло' : result === 'shared' ? 'Отправлено' : 'Скачано';
    window.setTimeout(() => { button.textContent = 'Скачать газету'; }, 1800);
  }

  private async shareResultPoster(): Promise<void> {
    if (!this.lastView) return;
    const button = el('btn-poster');
    button.textContent = 'Собираем…';
    const result = await sharePoster(
      posterFromResult(this.model.getResult(), this.lastView, this.model.weatherLabel(), this.route),
    );
    button.textContent = result === 'failed' ? 'Не вышло' : result === 'shared' ? 'Отправлено' : 'Скачано';
    window.setTimeout(() => { button.textContent = 'Газета PNG'; }, 1800);
  }

  private openRecords(): void {
    renderRecords(
      el('records-list'),
      document.getElementById('records-fine'),
      this.save.records,
    );
    this.openModal('modal-records');
  }

  /** Повторить вечер из архива: тот же seed, те же события и трафик. */
  private replaySeed(seed: number, routeId = this.route.id): void {
    if (this.screen === 'loading') return;
    this.setRoute(routeId);
    this.closeAllModals();
    void enterFullscreen();
    this.launchRun(seed >>> 0);
  }

  /** Тот же вечер: seed, события, трафик и пассажиры. */
  private replayCurrent(): void {
    this.closeAllModals();
    void enterFullscreen();
    this.launchRun(this.runSeed);
  }

  private renderSalon(): void {
    const list = document.getElementById('salon-list');
    const fine = document.getElementById('salon-fine');
    if (!list) return;
    renderSalon(list, fine, this.model.state, this.route);
  }

  private buzz(pattern: number | number[]): void {
    hapticBuzz(pattern, this.save.settings.calm);
  }

  /** Смена вечера: билет, HUD и модель переезжают на другой маршрут. */
  private setRoute(id: string): void {
    const route = routeById(id);
    if (route.id === this.route.id && this.screen !== 'menu') return;
    this.route = route;
    this.model.setRoute(route);
    this.save.lastRoute = route.id;
    writeSave(this.save);
    this.renderTicket();
    this.hud.buildDots(route);
    this.updateSaveUi();
    document.querySelectorAll<HTMLElement>('.route-chip[data-route]').forEach((button) => {
      button.classList.toggle('is-on', button.dataset.route === route.id);
    });
    this.audio.play('click', { volume: 0.22 });
  }

  private renderTicket(): void {
    const route = this.route;
    const eyebrow = document.getElementById('menu-eyebrow');
    if (eyebrow) {
      eyebrow.textContent = route.id === 'night-amur' ? 'ночной рейс · 22:10' : 'вечерний рейс · 18:40';
    }
    const number = document.getElementById('ticket-number');
    const shift = document.getElementById('ticket-shift');
    if (number) number.textContent = route.id === 'night-amur' ? '347' : '347';
    if (shift) shift.textContent = route.id === 'night-amur' ? 'НОЧЬ' : 'ВЕЧЕР';
    const list = document.getElementById('ticket-stops');
    if (!list) return;
    const span = route.id === 'night-amur' ? 52 : 68;
    list.replaceChildren();
    route.stops.forEach((stop, index) => {
      const item = document.createElement('li');
      item.className = index === 0 ? 'is-first' : index === route.stops.length - 1 ? 'is-last' : '';
      const dot = document.createElement('i');
      const name = document.createElement('span');
      name.textContent = stop.name;
      const time = document.createElement('em');
      time.textContent = formatClock(route.startClock + Math.round((stop.at / route.finalAt) * span));
      item.append(dot, name, time);
      list.appendChild(item);
    });
    document.querySelectorAll<HTMLElement>('.route-chip[data-route]').forEach((button) => {
      button.classList.toggle('is-on', button.dataset.route === route.id);
    });
  }

  private updateSaveUi(): void {
    const html =
      this.save.bestScore > 0
        ? `рекорд: <b>${this.save.bestScore.toLocaleString('ru-RU')}</b> · ${'★'.repeat(this.save.bestStars)}${'☆'.repeat(3 - this.save.bestStars)}`
        : 'рекорд: —';
    const best = document.getElementById('menu-best');
    if (best) best.innerHTML = html;
    const inline = document.getElementById('menu-best-inline');
    if (inline) inline.innerHTML = html;
    const diary = document.getElementById('btn-diary');
    if (diary) {
      const cast = castForRoute(this.route.id);
      const met = cast.filter((person) => this.save.metPassengers.includes(person.id)).length;
      diary.textContent = `Дневник · ${met}/${cast.length}`;
    }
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
    const soundButton = el('btn-sound');
    soundButton.setAttribute('aria-pressed', String(on));
    soundButton.setAttribute('aria-label', on ? 'Звук включён' : 'Звук выключен');
    const music = el<HTMLInputElement>('set-music');
    const sfx = el<HTMLInputElement>('set-sfx');
    const calm = el<HTMLInputElement>('set-calm');
    const eventTimer = el<HTMLInputElement>('set-event-timer');
    music.checked = this.save.settings.music;
    sfx.checked = this.save.settings.sfx;
    calm.checked = this.save.settings.calm;
    eventTimer.checked = this.save.settings.eventTimer;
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

  private async startRun(): Promise<void> {
    if (this.screen === 'loading') return;
    void enterFullscreen();
    this.closeAllModals();
    const params = new URLSearchParams(window.location.search);
    const urlSeed = Number(params.get('seed')) || 0;
    const urlWeather = params.get('weather');
    const urlRoute = params.get('route');
    this.weatherOverride = urlWeather ? weatherById(urlWeather) : null;
    if (urlRoute) this.setRoute(routeById(urlRoute).id);
    // Ссылка с seed — один заход. Дальше «Новый рейс» действительно новый,
    // а тот же вечер запускается кнопкой «Повторить».
    if (urlSeed) {
      params.delete('seed');
      params.delete('route');
      const query = params.toString();
      const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
      try {
        window.history.replaceState(null, '', nextUrl);
      } catch {
        /* file:// и старые браузеры */
      }
    }
    const seed = urlSeed || ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
    this.launchRun(seed);
  }

  private launchRun(seed: number): void {
    this.hideCinema();
    this.runSeed = seed >>> 0;
    this.model.setRoute(this.route);
    this.model.reset(this.runSeed, this.runOptions(this.runSeed));
    this.scene.effects.texts.length = 0;
    this.scene.effects.shards.length = 0;
    this.paused = false;
    this.quitRequested = false;
    this.resultTimer = 0;
    this.resultShown = false;
    this.announcedLights.clear();
    this.warnedLights.clear();
    this.hud.reset();
    this.input.clear();
    this.input.setEnabled(false);
    this.feedback.reset();
    this.eventCard.hide();
    this.showScreen('game');
    this.audio.setMode('game');
    this.audio.setDistrict('city');
    void this.audio.ensureMusic('city');
    void this.audio.prepareRunAudio();
    void this.audio.ensureMusic('bridge');
    void this.audio.ensureMusic('left');
    void this.audio.unlock();
    this.hud.update(this.model.state, this.route, this.model.runDuration);
    el<HTMLButtonElement>('btn-again').blur();
    this.beginIntro();
  }

  /** Короткая карточка перед стартом: город, время и рейс. */
  private beginIntro(): void {
    window.clearTimeout(this.introTimer);
    this.introActive = true;
    this.input.setEnabled(false);
    const intro = document.getElementById('run-intro');
    if (!intro) {
      this.finishIntro();
      return;
    }
    const route = this.model.route;
    const district = route.districts[0];
    const kicker = document.getElementById('run-intro-kicker');
    const title = document.getElementById('run-intro-title');
    const sub = document.getElementById('run-intro-sub');
    const weather = document.getElementById('run-intro-weather');
    if (kicker) kicker.textContent = `${formatClock(route.startClock)} · ${route.name.toUpperCase()}`;
    if (title) title.textContent = district?.name ?? route.name.toUpperCase();
    if (sub) sub.textContent = `${route.id === 'evening-347' ? '347' : route.stops[0]?.short ?? '347'} · до ${route.stops.at(-1)?.name ?? 'конечной'}`;
    if (weather) weather.textContent = this.model.weatherLabel();
    intro.classList.add('is-on');
    this.introTimer = window.setTimeout(() => this.finishIntro(), 1900);
  }

  private finishIntro(): void {
    if (!this.introActive) return;
    this.introActive = false;
    window.clearTimeout(this.introTimer);
    document.getElementById('run-intro')?.classList.remove('is-on');
    if (this.screen === 'game' && this.model.state.phase === 'countdown') {
      this.model.start();
      this.audio.play('whoosh', { volume: 0.34 });
      const district = this.route.districts[0];
      if (district) this.feedback.location(district.name, district.subtitle, 3.4);
    }
    if (this.screen === 'game' && !this.paused && !this.uiPaused) this.input.setEnabled(true);
  }

  private showOutro(win: boolean, kicker: string, title: string, sub: string): void {
    const outro = document.getElementById('run-outro');
    if (!outro) return;
    outro.classList.toggle('is-fail', !win);
    const k = document.getElementById('run-outro-kicker');
    const t = document.getElementById('run-outro-title');
    const s = document.getElementById('run-outro-sub');
    if (k) k.textContent = kicker;
    if (t) t.textContent = title;
    if (s) s.textContent = sub;
    outro.classList.add('is-on');
  }

  private hideCinema(): void {
    window.clearTimeout(this.introTimer);
    this.introActive = false;
    document.getElementById('run-intro')?.classList.remove('is-on');
    document.getElementById('run-outro')?.classList.remove('is-on');
  }

  private runOptions(seed: number): RunOptions {
    const options: RunOptions = {
      events: true,
      avoidEvents: this.save.recentEvents,
      weather: this.weatherOverride ?? weatherForSeed(seed),
    };
    if (!this.save.settings.eventTimer) options.eventDecisionTime = 0;
    return options;
  }

  private quitRun(): void {
    if (this.screen !== 'game') return;
    el('pause').classList.remove('is-open');
    this.paused = false;
    this.quitRequested = true;
    this.model.state.phase = 'failed';
    this.model.state.failure = 'Рейс завершён досрочно';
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
    el('pause').classList.toggle('is-open', this.paused);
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
        if (this.input.brake && state.speed > 12 && now - this.brakeSoundAt > 900) {
          this.brakeSoundAt = now;
          this.audio.play('brake', { volume: 0.22, rate: 0.92 + Math.random() * 0.12 });
        }
        const events = this.model.update(dt, {
          lane: this.input.consumeLane(),
          brake: this.input.brake,
        });
        this.handleEvents(events);
        this.announceLights();
        this.audio.update(state.speed, this.scene.bridgeMix(state.z, this.route));
        this.audio.setDistrict(this.districtMusic(state.z));
        this.hud.update(state, this.route, this.model.runDuration);
        this.updateTimers(dt);
        this.eventCard.update(state.pendingEvent);
        if (state.phase === 'arrived' || state.phase === 'failed') {
          this.input.setEnabled(false);
          this.resultTimer += dt;
          if (!this.resultShown) {
            if (state.phase === 'arrived' && this.resultTimer > 3.0) this.showResult();
            if (state.phase === 'failed' && this.resultTimer > 2.3) this.showResult();
          }
        }
      }
      this.scene.renderGame(state, this.paused ? 0 : dt, this.route);
    } else {
      this.scene.renderMenu(dt * (this.screen === 'result' ? 0.55 : 1), state, this.route);
    }
  };

  /** Заблаговременная подсказка: сначала «светофор впереди», затем красный. */
  private announceLights(): void {
    const s = this.model.state;
    for (const light of s.trafficLights) {
      if (light.playerPassed) continue;
      const ahead = light.at - s.z;
      if (ahead <= 0) continue;
      if (ahead < 5200 && !this.announcedLights.has(light.id)) {
        this.announcedLights.add(light.id);
        this.feedback.toast('Светофор впереди', '');
      }
      // Предупреждение относим к конкретному красному: после зелёного
      // следующий красный снова должен напомнить о торможении.
      if (light.phase !== 'red') {
        this.warnedLights.delete(light.id);
      } else if (ahead < 2400 && !this.warnedLights.has(light.id)) {
        this.warnedLights.add(light.id);
        this.feedback.toast('Красный — тормози', 'bad');
      }
    }
  }

  private districtMusic(z: number): MusicId {
    const d = districtAt(z, this.route).id;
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
          this.playHorn(0.5, 0.15, 0.9);
          this.scene.effects.burst(px, py - 10, '#f5c451', 16);
          this.scene.effects.text(px, py - 80, '−10', '#ff7055', 30);
          this.feedback.toast('−10', 'bad');
          break;
        }
        case 'redLight': {
          this.audio.play('bell', { volume: 0.22, rate: 0.55 });
          this.scene.effects.text(
            px,
            py - 86,
            ev.fine > 0 ? `−${ev.fine} ₽` : 'стоп',
            '#ff7055',
            28,
          );
          this.feedback.toast(
            ev.fine > 0 ? `Красный · штраф ${ev.fine} ₽` : 'Красный — стоп',
            'bad',
          );
          this.buzz([14, 40, 14]);
          break;
        }
        case 'honk': {
          this.playHorn(ev.ahead ? 0.22 : 0.28, ev.ahead ? 0.35 : -0.4, ev.gap);
          break;
        }
        case 'pothole': {
          this.audio.play('thud', { volume: 0.7 });
          this.scene.effects.text(px, py + 20, '−4', '#ff7055', 24);
          this.feedback.toast('−4', 'bad');
          break;
        }
        case 'cones': {
          this.audio.play('crash', { volume: 0.7 });
          this.scene.effects.text(px, py + 10, '−8', '#ff7055', 27);
          this.feedback.toast('−8', 'bad');
          this.buzz([12, 40, 12]);
          break;
        }
        case 'ice': {
          this.audio.play('skid', { volume: 0.6 });
          this.scene.effects.text(px, py - 60, 'ГОЛОЛЁД', '#b8e4ef', 24);
          this.feedback.toast('гололёд', 'bad');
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
          this.feedback.toast(`${ev.count} остались`, 'bad');
          break;
        }
        case 'complaint': {
          this.audio.play('bell', { volume: 0.2, rate: 0.68 });
          this.feedback.toast('жалоба', 'bad');
          this.buzz([16, 50, 16]);
          break;
        }
        case 'request': {
          this.feedback.passenger(ev.request.passengerName, ev.text);
          this.feedback.toast('ларёк ↓', '');
          break;
        }
        case 'requestDone': {
          this.audio.play('coin', { volume: 0.32, pan: 0.2 });
          this.scene.effects.text(px, py - 80, `+${ev.tip} ₽`, '#7fd6a8', 27);
          this.feedback.toast(`${ev.request.passengerName}: спасибо, с меня пирожок`, 'good');
          this.buzz([8, 30, 8]);
          break;
        }
        case 'requestFailed': {
          this.audio.play('bell', { volume: 0.18, rate: 0.62 });
          this.feedback.toast(`${ev.request.passengerName} не дождался ларька`, 'bad');
          break;
        }
        case 'event': {
          this.input.clear();
          this.audio.play('radio', { volume: 0.24, pan: -0.15 });
          this.buzz([18, 60, 18]);
          this.eventCard.show(ev.event);
          break;
        }
        case 'eventResult': {
          this.eventCard.hide();
          const effect = ev.effect;
          if (effect.tone === 'good') {
            this.audio.play('coin', { volume: 0.3, pan: 0.15 });
            this.buzz([8, 30, 8]);
          } else if (effect.tone === 'bad') {
            this.audio.play('bell', { volume: 0.22, rate: 0.68 });
            this.buzz([16, 50, 16]);
          } else {
            this.audio.play('click', { volume: 0.32 });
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
            this.feedback.toast(`★ ${ev.amount > 0 ? '+' : ''}${ev.amount}`, ev.amount > 0 ? 'good' : 'bad');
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
          this.feedback.toast('пропуск', 'bad');
          break;
        }
        case 'radio': {
          this.feedback.radio(ev.text);
          break;
        }
        case 'combo': {
          this.audio.play('star', { volume: 0.12, rate: 1.15 });
          this.feedback.toast(`Чистая езда ×${ev.level}`, 'good');
          break;
        }
        case 'arrive': {
          this.audio.play('arrive', { volume: 0.65 });
          this.audio.setMode('result');
          const finalName = (this.route.stops.at(-1)?.name ?? 'КОНЕЧНАЯ').toUpperCase();
          this.feedback.location(finalName, 'конечная · автопарк №7', 5);
          this.scene.effects.text(px, py - 160, 'КОНЕЧНАЯ', '#f5c451', 42);
          this.showOutro(true, 'КОНЕЧНАЯ · СМЕНА ЗАКРЫТА', finalName, 'автопарк №7 · чай ещё горячий');
          break;
        }
        case 'fail': {
          this.audio.play('fail', { volume: 0.6 });
          this.audio.setMode('result');
          this.feedback.toast(ev.reason, 'bad');
          this.showOutro(false, 'РЕЙС СОРВАН', 'НЕ В ЭТОТ РАЗ', ev.reason);
          break;
        }
        case 'lane':
        case 'brake':
        case 'milestone':
          break;
      }
    }
  }

  /** Гудок соседней машины: тише и глуше, если она далеко; слева или справа по сцене. */
  private playHorn(baseVolume: number, pan: number, gap: number): void {
    const near = clamp(1 - gap / 1600, 0.15, 1);
    const volume = baseVolume * (0.55 + near * 0.65);
    const rate = 0.94 + Math.random() * 0.12;
    const id = Math.random() > 0.5 ? 'horn' : 'horn2';
    this.audio.play(id, { volume, pan, rate });
  }

  private resolveEventChoice(index: number): void {
    if (this.screen !== 'game' || this.paused) return;
    const pending = this.model.state.pendingEvent;
    if (!pending) return;
    this.audio.play('click', { volume: 0.28 });
    const events = this.model.resolveEvent(index);
    this.handleEvents(events);
    this.eventCard.hide();
    this.input.clear();
    this.hud.update(this.model.state, this.route, this.model.runDuration);
  }

  /** Именные пассажиры говорят при посадке и высадке. */
  private announceBoard(ev: Extract<GameEvent, { type: 'board' }>): void {
    const namedOut = ev.droppedPeople.filter((p) => p.named);
    if (namedOut.length > 0) {
      const first = namedOut[0];
      this.feedback.toast(`${first.name}: «${first.thanks}»`, 'good');
    } else if (ev.dropped > 0) {
      this.feedback.toast(`Вышли ${ev.dropped} ${plural(ev.dropped, ['пассажир', 'пассажира', 'пассажиров'])}`, 'good');
    }
    const namedIn = ev.boardedPeople.filter((p) => p.named);
    if (namedIn.length > 0) {
      const first = namedIn[0];
      const rest = namedIn.length - 1;
      this.feedback.toast(`${first.name}: «${first.line}»${rest > 0 ? ` и ещё ${rest}` : ''}`, 'good');
    } else if (ev.boarded > 0) {
      this.feedback.toast(`Сели ${ev.boarded} ${plural(ev.boarded, ['пассажир', 'пассажира', 'пассажиров'])}`, 'good');
    }
    if (ev.perfect) this.feedback.toast('Идеальная остановка. Чаевые в кармане', 'good');
  }

  private updateTimers(dt: number): void {
    this.feedback.update(dt);
  }

  private showResult(): void {
    if (this.resultShown) return;
    this.resultShown = true;
    const res = this.model.getResult();
    const prevBest = this.save.bestScore;
    const view = buildResultView(res, prevBest);
    this.save.runs += 1;
    this.save.lastRoute = this.route.id;
    for (const person of res.people) {
      if (person.named && !this.save.metPassengers.includes(person.id)) {
        this.save.metPassengers.push(person.id);
      }
    }
    if (res.win) {
      this.save.wins += 1;
      this.save.bestScore = Math.max(this.save.bestScore, res.score);
      this.save.bestStars = Math.max(this.save.bestStars, res.stars);
      this.save.bestDelivered = Math.max(this.save.bestDelivered, res.delivered);
      this.save.bestMoney = Math.max(this.save.bestMoney, res.money);
      this.save.records = [
        ...this.save.records,
        {
          score: res.score,
          stars: res.stars,
          delivered: res.delivered,
          money: res.money,
          condition: res.condition,
          date: Date.now(),
          seed: this.runSeed,
          routeId: this.route.id,
          headline: view.headline,
          sub: view.sub,
          weather: this.model.weatherLabel(),
          people: res.people.slice(0, 3).map((person) => ({ name: person.name, story: person.story })),
          decisions: res.events.map((event) => event.label).slice(0, 5),
        },
      ]
        .sort((a, b) => b.score - a.score || b.date - a.date)
        .slice(0, MAX_RECORDS);
    }
    const plan = this.model.state.eventPlan;
    this.save.recentEvents = [...new Set([...this.save.recentEvents, ...plan])].slice(-RECENT_EVENTS);
    writeSave(this.save);
    this.updateSaveUi();

    this.lastView = view;
    paintResult(this.resultEls, view);
    const date = document.getElementById('result-date');
    if (date) date.textContent = new Date().toLocaleDateString('ru-RU');
    const weather = document.getElementById('result-weather');
    if (weather) weather.textContent = `${this.model.weatherLabel()} · вечерний выпуск`;
    this.resultEls.share.textContent = 'Поделиться';
    el('btn-again').textContent = 'Новый рейс';
    this.showScreen('result');
    this.screens.result.scrollTop = 0;
    this.audio.setMode('result');
    this.audio.setDistrict('garage');
    this.audio.play(res.win ? 'star' : 'fail', { volume: 0.32 });
    window.setTimeout(() => {
      if (this.screen === 'result') el<HTMLButtonElement>('btn-again').focus({ preventScroll: true });
    }, 450);
  }

  private async share(): Promise<void> {
    const res = this.model.getResult();
    const canonical = 'https://vnrbchnk-lang.github.io/GameJam-Hoopers/';
    const seedUrl = window.location.protocol === 'file:'
      ? `${canonical}?seed=${this.runSeed}&route=${this.route.id}`
      : `${window.location.origin}${window.location.pathname}?seed=${this.runSeed}&route=${this.route.id}`;
    const routeName = this.route.id === 'night-amur' ? 'Ночной Амур' : 'Вечерний 347';
    const text = `«ОМСК 347» · ${routeName} — ${res.win ? 'рейс закрыт' : 'рейс сорван'}. ${res.delivered}/${res.totalWaiting} пассажиров, ${res.stars}★, ${res.score} очков. ${this.model.weatherLabel()}. #GameJam2026 #Омск`;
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

  private setSaveStatus(text: string): void {
    const status = document.getElementById('save-status');
    if (status) status.textContent = text;
  }

  private exportProgress(): void {
    writeSave(this.save);
    const ok = downloadSave(this.save);
    this.setSaveStatus(ok ? 'Файл сохранения скачан.' : 'Браузер не дал скачать файл.');
  }

  private async importProgress(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!window.confirm('Загрузить сохранение из файла? Текущий прогресс на этом устройстве будет заменён.')) {
      return;
    }
    try {
      const imported = await readSaveFile(file);
      this.save = imported;
      writeSave(this.save);
      this.applySettings(false);
      this.updateSaveUi();
      this.setSaveStatus('Прогресс загружен.');
      this.feedback.toast('Сохранение загружено', 'good');
    } catch (error) {
      this.setSaveStatus(error instanceof Error ? error.message : 'Не удалось прочитать файл.');
    }
  }

  private goMenu(): void {
    this.hideCinema();
    el('pause').classList.remove('is-open');
    this.paused = false;
    this.input.setEnabled(false);
    this.showScreen('menu');
    this.audio.setMode('menu');
    this.audio.setDistrict('city');
    this.updateSaveUi();
  }

  private openModal(id: string): void {
    const modal = document.getElementById(id);
    if (!modal) return;
    this.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modal.classList.add('is-open');
    const first = modal.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select, textarea',
    );
    window.setTimeout(() => first?.focus({ preventScroll: true }), 40);
    this.audio.play('click', { volume: 0.25 });
  }

  private closeModal(id: string): void {
    document.getElementById(id)?.classList.remove('is-open');
    if (id === 'modal-salon') this.resumeFromUi();
    this.restoreFocus();
  }

  private closeAllModals(): void {
    document.querySelectorAll('.modal').forEach((m) => m.classList.remove('is-open'));
    this.resumeFromUi();
    this.restoreFocus();
  }

  private restoreFocus(): void {
    if (!this.lastFocus) return;
    const target = this.lastFocus;
    this.lastFocus = null;
    if (target.isConnected) window.setTimeout(() => target.focus({ preventScroll: true }), 0);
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

  /** Не даём одному исключению оставить игрока на мёртвом экране. */
  handleFatal(error: unknown): void {
    console.error('ОМСК 347:', error);
    try {
      this.feedback.toast('Сбой в рейсе. Можно продолжить или начать заново', 'bad');
      if (this.screen === 'game' && !this.paused) this.togglePause(true);
    } catch {
      /* если DOM уже сломан, хотя бы консоль */
    }
  }

  // Для тестов и скриншотов: не влияет на обычную игру.
  debug(): {
    model: GameModel;
    scene: Scene;
    app: App;
    readonly state: GameState;
    start: () => Promise<void>;
    skipIntro: () => void;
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
      start: () => this.startRun(),
      skipIntro: () => this.finishIntro(),
      resolveEvent: (index: number) => this.resolveEventChoice(index),
      result: () => this.showResult(),
    };
  }
}
