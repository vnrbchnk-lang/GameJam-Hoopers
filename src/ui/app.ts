import { AudioEngine, type MusicId } from '../audio/audio';
import { GameModel } from '../game/model';
import { Input } from '../game/input';
import { ROUTE, districtAt } from '../game/route';
import type { GameEvent, GameState, RunOptions } from '../game/types';
import { Scene } from '../render/scene';
import { clamp, pad2, plural } from '../utils/math';
import { loadSave, requestPersistentStorage, resetSave, writeSave } from '../persistence/save';
import { MAX_RECORDS, type SaveData } from '../persistence/schema';
import { downloadSave, readSaveFile } from '../persistence/transfer';
import { el } from './dom';
import { Feedback } from './components/feedback';
import { Hud } from './components/hud';
import { Tutorial } from './components/tutorial';
import { EventCard } from './components/eventCard';
import { renderSalon } from './components/salon';
import { bindRecords, renderRecords } from './components/records';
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
  private lastFrame = performance.now();
  private runSeed = 0;
  private brakeSoundAt = -10;

  private screens: Record<ScreenName, HTMLElement>;
  private feedback: Feedback;
  private hud: Hud;
  private tutorial: Tutorial;
  private eventCard: EventCard;
  private install: InstallManager;
  private resultEls: ResultElements & { share: HTMLElement };

  constructor() {
    this.save = loadSave();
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
    this.tutorial = new Tutorial(el('tutorial'), ROUTE);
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
      share: el('btn-share'),
    };

    this.bindUi();
    this.applySettings(false);
    this.updateSaveUi();
    this.refreshInstallUi();
    syncFullscreenLabel();
    this.hud.buildDots(ROUTE);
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
    el('btn-start').addEventListener('click', () => void this.startRun());
    el('btn-howto').addEventListener('click', () => this.openModal('modal-howto'));
    el('btn-settings').addEventListener('click', () => this.openModal('modal-settings'));
    el('btn-about').addEventListener('click', () => this.openModal('modal-about'));
    el('btn-records').addEventListener('click', () => this.openRecords());
    bindRecords(el('records-list'), (seed) => this.replaySeed(seed));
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
    el('btn-result-menu').addEventListener('click', () => this.goMenu());
    el('btn-share').addEventListener('click', () => void this.share());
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

    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return;
      if ((e.key === 'm' || e.key === 'M') && !e.repeat) {
        this.toggleSound();
        if (this.screen === 'game') this.feedback.toast(this.save.settings.music || this.save.settings.sfx ? 'Звук включён' : 'Звук выключен', '');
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
      settings.textContent = this.install.canPrompt ? 'Установить приложение' : 'Установить на телефон';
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
    this.tutorial.salonOpened(this.model.state);
    this.uiPaused = true;
    this.input.setEnabled(false);
    this.openModal('modal-salon');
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
  private replaySeed(seed: number): void {
    if (this.screen === 'loading') return;
    this.closeAllModals();
    void enterFullscreen();
    this.launchRun(seed >>> 0);
  }

  private renderSalon(): void {
    const list = document.getElementById('salon-list');
    const fine = document.getElementById('salon-fine');
    if (!list) return;
    renderSalon(list, fine, this.model.state, ROUTE);
  }

  private buzz(pattern: number | number[]): void {
    hapticBuzz(pattern, this.save.settings.calm);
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
    const urlSeed = Number(new URLSearchParams(window.location.search).get('seed')) || 0;
    const seed = urlSeed || ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
    this.launchRun(seed);
  }

  private launchRun(seed: number): void {
    this.runSeed = seed >>> 0;
    this.model.reset(this.runSeed, this.runOptions());
    this.model.start();
    this.scene.snow.reset();
    this.scene.effects.texts.length = 0;
    this.scene.effects.shards.length = 0;
    this.paused = false;
    this.quitRequested = false;
    this.resultTimer = 0;
    this.resultShown = false;
    this.hud.reset();
    this.tutorial.reset();
    this.input.clear();
    this.input.setEnabled(true);
    this.feedback.reset();
    this.eventCard.hide();
    this.showScreen('game');
    this.audio.setMode('game');
    this.audio.setDistrict('city');
    void this.audio.ensureMusic('bridge');
    void this.audio.ensureMusic('left');
    void this.audio.unlock();
    this.audio.play('whoosh', { volume: 0.4 });
    this.hud.update(this.model.state, ROUTE, this.model.runDuration);
    this.feedback.location('ЛЮБИНСКИЙ ПРОСПЕКТ', 'исторический центр', 3.4);
    this.feedback.toast('Вечерний рейс. Довезём всех.', 'good');
    el<HTMLButtonElement>('btn-again').blur();
  }

  private runOptions(): RunOptions {
    const options: RunOptions = {
      events: true,
      avoidEvents: this.save.recentEvents,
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
        this.audio.update(state.speed, this.scene.bridgeMix(state.z));
        this.audio.setDistrict(this.districtMusic(state.z));
        this.hud.update(state, ROUTE, this.model.runDuration);
        this.tutorial.update(state);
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
          this.playHorn(0.5, 0.15, 0.9);
          this.scene.effects.burst(px, py - 10, '#f5c451', 16);
          this.scene.effects.text(px, py - 80, '−10', '#ff7055', 30);
          this.feedback.toast('Авария! Состояние −10', 'bad');
          break;
        }
        case 'honk': {
          this.playHorn(ev.ahead ? 0.22 : 0.28, ev.ahead ? 0.35 : -0.4, ev.gap);
          break;
        }
        case 'pothole': {
          this.audio.play('thud', { volume: 0.7 });
          this.scene.effects.text(px, py + 20, '−4', '#ff7055', 24);
          this.feedback.toast('Яма. Подвеска −4', 'bad');
          break;
        }
        case 'cones': {
          this.audio.play('crash', { volume: 0.7 });
          this.scene.effects.text(px, py + 10, '−8', '#ff7055', 27);
          this.feedback.toast('Перекрытие. Объезжай заранее', 'bad');
          this.buzz([12, 40, 12]);
          break;
        }
        case 'ice': {
          this.audio.play('skid', { volume: 0.6 });
          this.scene.effects.text(px, py - 60, 'ГОЛОЛЁД', '#b8e4ef', 24);
          this.feedback.toast('Гололёд! Держи руль', 'bad');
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
          this.feedback.toast(`Не все влезли: ${ev.count} ${plural(ev.count, ['человек остался', 'человека остались', 'человек остались'])}`, 'bad');
          break;
        }
        case 'complaint': {
          this.audio.play('bell', { volume: 0.2, rate: 0.68 });
          this.feedback.toast(`${ev.passenger.name} не доехал(а): жалоба`, 'bad');
          this.buzz([16, 50, 16]);
          break;
        }
        case 'request': {
          this.feedback.passenger(ev.request.passengerName, ev.text);
          this.feedback.toast('Остановка по просьбе: прижмись к тротуару', '');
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
            this.feedback.toast(effect.text, 'good');
            this.buzz([8, 30, 8]);
          } else if (effect.tone === 'bad') {
            this.audio.play('bell', { volume: 0.22, rate: 0.68 });
            this.feedback.toast(effect.text, 'bad');
            this.buzz([16, 50, 16]);
          } else {
            this.audio.play('click', { volume: 0.32 });
            this.feedback.toast(effect.text, '');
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
            this.feedback.toast(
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
          this.feedback.toast('Остановка пропущена', 'bad');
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
          this.feedback.toast('Конечная. Все дома.', 'good');
          this.feedback.location('ЛЕВЫЙ БЕРЕГ', 'конечная · автопарк №7', 5);
          this.scene.effects.text(px, py - 160, 'КОНЕЧНАЯ', '#f5c451', 42);
          break;
        }
        case 'fail': {
          this.audio.play('fail', { volume: 0.6 });
          this.audio.setMode('result');
          this.feedback.toast(ev.reason, 'bad');
          break;
        }
        case 'hint': {
          this.feedback.toast(ev.text, '');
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
    this.hud.update(this.model.state, ROUTE, this.model.runDuration);
  }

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
    this.tutorial.updateTimers(dt, this.model.state);
  }

  private showResult(): void {
    if (this.resultShown) return;
    this.resultShown = true;
    const res = this.model.getResult();
    const prevBest = this.save.bestScore;
    this.save.runs += 1;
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
        },
      ]
        .sort((a, b) => b.score - a.score || b.date - a.date)
        .slice(0, MAX_RECORDS);
    }
    const plan = this.model.state.eventPlan;
    this.save.recentEvents = [...new Set([...this.save.recentEvents, ...plan])].slice(-RECENT_EVENTS);
    writeSave(this.save);
    this.updateSaveUi();

    paintResult(this.resultEls, buildResultView(res, prevBest));
    const date = document.getElementById('result-date');
    if (date) date.textContent = new Date().toLocaleDateString('ru-RU');
    this.resultEls.share.textContent = 'Поделиться';
    el('btn-again').textContent = 'Ещё рейс';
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
      ? `${canonical}?seed=${this.runSeed}`
      : `${window.location.origin}${window.location.pathname}?seed=${this.runSeed}`;
    const text = `«ОМСК 347» — ${res.win ? 'рейс закрыт' : 'рейс сорван'}. ${res.delivered}/${res.totalWaiting} пассажиров, ${res.stars}★, ${res.score} очков. #GameJam2026 #Омск`;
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
    start: () => Promise<void>;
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
      resolveEvent: (index: number) => this.resolveEventChoice(index),
      result: () => this.showResult(),
    };
  }
}
