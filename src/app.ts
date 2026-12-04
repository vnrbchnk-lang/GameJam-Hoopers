import { AudioEngine, type MusicId } from './audio/audio';
import { GameModel } from './game/model';
import { Input } from './game/input';
import { ROUTE, districtAt } from './game/route';
import type { GameEvent, GameState } from './game/types';
import { Scene } from './render/scene';
import { laneCenter } from './render/road';
import {
  clamp,
  formatClock,
  formatMeters,
  formatMoney,
  formatTime,
  plural,
} from './utils/math';
import { loadSave, resetSave, writeSave, type SaveData } from './utils/storage';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Не найден элемент #${id}`);
  return node as T;
}

type ScreenName = 'loading' | 'menu' | 'game' | 'result';

export class App {
  private scene: Scene;
  private model = new GameModel();
  private input: Input;
  private audio = new AudioEngine();
  private save: SaveData;
  private screen: ScreenName = 'loading';
  private paused = false;
  private resultTimer = 0;
  private resultShown = false;
  private lastTutorialKey = '';
  private lastDistrict = '';
  private locationTimer = 0;
  private radioTimer = 0;
  private rotateDismissed = false;
  private orientationBlocked = false;
  private toastTimeouts = new Set<number>();
  private lastFrame = performance.now();

  private screens: Record<ScreenName, HTMLElement>;
  private hud: {
    stop: HTMLElement;
    distance: HTMLElement;
    time: HTMLElement;
    timerFill: HTMLElement;
    timerLabel: HTMLElement;
    speed: HTMLElement;
    seats: HTMLElement;
    condition: HTMLElement;
    money: HTMLElement;
    progress: HTMLElement;
    dots: HTMLElement;
    district: HTMLElement;
  };
  private tutorialEl: HTMLElement;
  private radioEl: HTMLElement;
  private radioText: HTMLElement;
  private toastsEl: HTMLElement;
  private comboEl: HTMLElement;
  private locationEl: HTMLElement;
  private locationKicker: HTMLElement;
  private locationSub: HTMLElement;
  private rotateEl: HTMLElement;
  private pauseModal: HTMLElement;
  private resultEls: Record<string, HTMLElement> = {};

  constructor() {
    this.save = loadSave();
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
      result: el('screen-result'),
    };
    this.hud = {
      stop: el('hud-stop'),
      distance: el('hud-distance'),
      time: el('hud-time'),
      timerFill: el('hud-timer-fill'),
      timerLabel: el('hud-timer-label'),
      speed: el('hud-speed'),
      seats: el('hud-seats'),
      condition: el('hud-condition'),
      money: el('hud-money'),
      progress: el('hud-progress-fill'),
      dots: el('hud-progress-dots'),
      district: el('hud-district'),
    };
    this.tutorialEl = el('tutorial');
    this.radioEl = el('radio');
    this.radioText = el('radio-text');
    this.toastsEl = el('toasts');
    this.comboEl = el('combo');
    this.locationEl = el('location');
    this.locationKicker = el('location-kicker');
    this.locationSub = el('location-sub');
    this.rotateEl = el('rotate');
    this.pauseModal = el('pause');
    this.resultEls = {
      kicker: el('result-kicker'),
      headline: el('result-headline'),
      sub: el('result-sub'),
      passengers: el('result-passengers'),
      money: el('result-money'),
      condition: el('result-condition'),
      time: el('result-time'),
      stars: el('result-stars'),
      reason: el('result-reason'),
      stamp: el('result-stamp'),
      share: el('btn-share'),
      again: el('btn-again'),
      menu: el('btn-result-menu'),
    };

    this.bindUi();
    this.applySettings(false);
    this.updateSaveUi();
    this.buildDots();
    this.loop();
  }

  async boot(): Promise<void> {
    const bar = el('load-bar');
    const setProgress = (pct: number): void => {
      bar.style.width = `${clamp(pct, 0, 100)}%`;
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
    this.checkOrientation();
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
    el('btn-reset').addEventListener('click', () => {
      if (!window.confirm('Сбросить личный рекорд? Это нельзя отменить.')) return;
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
    el('btn-rotate-anyway').addEventListener('click', () => {
      this.rotateDismissed = true;
      this.orientationBlocked = false;
      this.rotateEl.classList.remove('is-on');
      void this.audio.resume();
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
    document.querySelectorAll<HTMLElement>('[data-close]').forEach((b) => {
      b.addEventListener('click', () => this.closeModal(`modal-${b.dataset.close}`));
    });
    document.querySelectorAll<HTMLElement>('.modal').forEach((m) => {
      m.addEventListener('pointerdown', (e) => {
        if (e.target === m) this.closeModal(m.id);
      });
    });

    // Экранные кнопки.
    const up = el('btn-up');
    const down = el('btn-down');
    const brake = el('btn-brake');
    this.bindHold(up, () => this.input.lane(-1), null);
    this.bindHold(down, () => this.input.lane(1), null);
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
          void this.startRun();
        } else if (this.screen === 'result' && !this.anyModalOpen()) {
          e.preventDefault();
          void this.startRun();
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
    window.addEventListener('resize', () => this.checkOrientation());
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

  private updateSaveUi(): void {
    const best = document.getElementById('menu-best');
    if (!best) return;
    best.innerHTML =
      this.save.bestScore > 0
        ? `рекорд: <b>${this.save.bestScore.toLocaleString('ru-RU')}</b> · ${'★'.repeat(this.save.bestStars)}${'☆'.repeat(3 - this.save.bestStars)}`
        : 'рекорд: —';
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
    if (name === 'game') this.checkOrientation();
    else this.rotateEl.classList.remove('is-on');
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

  private async startRun(): Promise<void> {
    if (this.screen === 'loading') return;
    this.closeAllModals();
    const seed =
      Number(new URLSearchParams(window.location.search).get('seed')) ||
      ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
    this.model.reset(seed);
    this.model.start();
    this.scene.snow.reset();
    this.scene.effects.texts.length = 0;
    this.scene.effects.shards.length = 0;
    this.paused = false;
    this.resultTimer = 0;
    this.resultShown = false;
    this.lastTutorialKey = '';
    this.lastDistrict = '';
    this.input.clear();
    this.input.setEnabled(true);
    this.pauseModal.classList.remove('is-open');
    this.toastsEl.innerHTML = '';
    this.radioEl.classList.remove('is-on');
    this.comboEl.classList.remove('is-on');
    this.showScreen('game');
    this.audio.setMode('game');
    this.audio.setDistrict('city');
    void this.audio.unlock();
    this.audio.play('whoosh', { volume: 0.4 });
    this.updateHud();
    this.showLocation('ЛЮБИНСКИЙ ПРОСПЕКТ', 'исторический центр', 3.4);
    this.showToast('Смена началась. Довезём всех.', 'good');
    el<HTMLButtonElement>('btn-again').blur();
  }

  private quitRun(): void {
    if (this.screen !== 'game') return;
    this.pauseModal.classList.remove('is-open');
    this.paused = false;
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
    if (this.model.state.phase !== 'driving' && this.model.state.phase !== 'boarding' && this.model.state.phase !== 'countdown') {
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
    if (this.screen === 'game') {
      const state = this.model.state;
      if (!this.paused && !this.orientationBlocked) {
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
        if (state.phase === 'arrived' || state.phase === 'failed') {
          this.input.setEnabled(false);
          this.resultTimer += dt;
          if (!this.resultShown) {
            if (state.phase === 'arrived' && this.resultTimer > 3.0) this.showResult();
            if (state.phase === 'failed' && this.resultTimer > 2.3) this.showResult();
          }
        }
      }
      this.scene.renderGame(state, this.paused || this.orientationBlocked ? 0 : dt);
    } else {
      this.scene.renderMenu(dt * (this.screen === 'result' ? 0.55 : 1));
    }
  };

  private districtMusic(z: number): MusicId {
    const d = districtAt(z).id;
    return d === 'bridge' ? 'bridge' : d === 'left' ? 'left' : 'city';
  }

  private handleEvents(events: GameEvent[]): void {
    const state = this.model.state;
    const px = this.scene.playerX(state);
    const py = laneCenter(state.laneFloat);
    for (const ev of events) {
      switch (ev.type) {
        case 'collision': {
          this.audio.play('crash', { volume: 0.9, pan: 0.1 });
          this.scene.effects.burst(px + 90, py - 10, '#f5c451', 16);
          this.scene.effects.text(px + 40, py - 80, '−10', '#ff7055', 20);
          this.showToast('Авария! Состояние −10', 'bad');
          break;
        }
        case 'pothole': {
          this.audio.play('thud', { volume: 0.7 });
          this.scene.effects.text(px + 30, py + 20, '−4', '#ff7055', 16);
          this.showToast('Яма. Подвеска −4', 'bad');
          break;
        }
        case 'ice': {
          this.audio.play('skid', { volume: 0.6 });
          this.scene.effects.text(px + 60, py - 60, 'ГОЛОЛЁД', '#b8e4ef', 16);
          this.showToast('Гололёд! Держи руль', 'bad');
          break;
        }
        case 'board': {
          this.audio.play('door', { volume: 0.55, pan: 0.2 });
          window.setTimeout(() => this.audio.play('coin', { volume: 0.42, pan: 0.25 }), 420);
          this.scene.effects.text(px + 10, py - 100, `+${ev.boarded}`, '#f5c451', 22);
          const bits: string[] = [];
          if (ev.dropped > 0) bits.push(`вышли ${ev.dropped}`);
          bits.push(`сели ${ev.boarded}`);
          this.showToast(bits.join(' · '), 'good');
          if (ev.perfect) this.showToast('Идеальная остановка', 'good');
          break;
        }
        case 'tip': {
          this.scene.effects.text(px + 110, py - 130, `+${ev.amount} ₽`, '#7fd6a8', 16);
          break;
        }
        case 'miss': {
          this.audio.play('bell', { volume: 0.35, rate: 0.72 });
          this.scene.effects.text(px + 170, py - 70, 'ПРОПУСК', '#ff7055', 16);
          this.showToast('Остановка пропущена', 'bad');
          break;
        }
        case 'radio': {
          this.showRadio(ev.text);
          break;
        }
        case 'combo': {
          this.audio.play('star', { volume: 0.2, rate: 1.15 });
          this.showToast(`Чистая езда ×${ev.level}`, 'good');
          break;
        }
        case 'arrive': {
          this.audio.play('arrive', { volume: 0.65 });
          this.audio.setMode('result');
          this.showToast('Конечная. Все дома.', 'good');
          this.showLocation('ЛЕВЫЙ БЕРЕГ', 'конечная · автопарк №7', 5);
          this.scene.effects.text(px, py - 160, 'КОНЕЧНАЯ', '#f5c451', 30);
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

  private updateHud(): void {
    const s = this.model.state;
    const stop = ROUTE.stops[clamp(s.nextStop, 0, ROUTE.stops.length - 1)] ?? ROUTE.stops[0];
    const dist = Math.max(0, stop.at - s.z);
    this.hud.stop.textContent = stop.name;
    this.hud.distance.textContent = formatMeters(dist);
    this.hud.time.textContent = formatClock(s.clock);
    this.hud.timerLabel.textContent = formatTime(s.timeLeft);
    this.hud.speed.textContent = `${Math.round(s.speed)} км/ч`;
    this.hud.speed.style.color = s.speed <= 30 ? 'var(--teal)' : 'rgba(246,239,223,0.55)';
    this.hud.timerFill.style.width = `${clamp((s.timeLeft / ROUTE.duration) * 100, 0, 100)}%`;
    this.hud.timerFill.style.background = s.timeLeft < 60 ? 'var(--red)' : 'var(--yellow)';
    this.hud.seats.textContent = `${s.onboard}/${ROUTE.capacity}`;
    this.hud.condition.textContent = String(Math.round(s.condition));
    this.hud.condition.style.color = s.condition < 35 ? 'var(--red-2)' : '';
    this.hud.money.textContent = Math.round(s.money).toLocaleString('ru-RU');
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

  private updateTutorial(): void {
    const s = this.model.state;
    if (s.tutorialDone || s.phase === 'arrived' || s.phase === 'failed') {
      this.tutorialEl.classList.remove('is-on');
      this.tutorialEl.innerHTML = '';
      this.lastTutorialKey = 'off';
      return;
    }
    if (s.tutorial === 0 && s.runTime > 7) s.tutorial = 1;
    if (s.tutorial === 1 && s.runTime > 14) s.tutorial = 2;
    if (s.tutorial >= 3) {
      s.tutorialDone = true;
      this.tutorialEl.classList.remove('is-on');
      this.tutorialEl.innerHTML = '';
      this.lastTutorialKey = 'off';
      return;
    }
    const firstStop = ROUTE.stops[0];
    const past = firstStop.at - s.z;
    const step = s.tutorial === 2 && past < 9500 ? 2 : Math.min(1, s.tutorial);
    const visible = step === 2 ? past < 9500 && past > -900 : true;
    const key = visible ? `t${step}` : 'off';
    if (key === this.lastTutorialKey) {
      this.tutorialEl.classList.toggle('is-on', visible);
      return;
    }
    this.lastTutorialKey = key;
    if (!visible) {
      this.tutorialEl.classList.remove('is-on');
      return;
    }
    const data =
      step === 0
        ? { n: 1, t: 'Держи полосу', p: '↑ ↓ (или W S) — перестроиться. Держись подальше от ям и тихоходов.' }
        : step === 1
          ? { n: 2, t: 'Тормози заранее', p: 'Space — тормоз. Перед остановкой сбрось скорость ниже 30.' }
          : { n: 3, t: 'Первый пассажир', p: 'Прижмись к тротуару (↓) и остановись в жёлтом кармане.' };
    this.tutorialEl.innerHTML = `
      <div class="tutorial__card">
        <div class="tutorial__num">${data.n}</div>
        <div class="tutorial__copy"><strong>${data.t}</strong><p>${data.p}</p></div>
        <button class="tutorial__skip" type="button">Пропустить</button>
      </div>`;
    this.tutorialEl.classList.add('is-on');
    this.tutorialEl.querySelector('.tutorial__skip')?.addEventListener('click', () => {
      this.model.state.tutorialDone = true;
      this.model.state.tutorial = 3;
      this.tutorialEl.classList.remove('is-on');
    });
  }

  private updateTimers(dt: number): void {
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
    this.radioText.textContent = text;
    this.radioEl.classList.add('is-on');
    this.radioTimer = 7;
    this.audio.play('radio', { volume: 0.35, pan: -0.1 });
  }

  private showToast(text: string, kind: 'good' | 'bad' | '' = ''): void {
    const toast = document.createElement('div');
    toast.className = `toast${kind ? ` toast--${kind}` : ''}`;
    toast.textContent = text;
    this.toastsEl.appendChild(toast);
    while (this.toastsEl.children.length > 4) {
      this.toastsEl.firstElementChild?.remove();
    }
    const id = window.setTimeout(() => {
      toast.classList.add('is-out');
      window.setTimeout(() => toast.remove(), 320);
      this.toastTimeouts.delete(id);
    }, 2300);
    this.toastTimeouts.add(id);
  }

  private showResult(): void {
    if (this.resultShown) return;
    this.resultShown = true;
    const res = this.model.getResult();
    const prevBest = this.save.bestScore;
    this.save.runs += 1;
    let newRecord = false;
    if (res.win) {
      this.save.completed = true;
      newRecord = res.score > prevBest;
      this.save.bestScore = Math.max(this.save.bestScore, res.score);
      this.save.bestStars = Math.max(this.save.bestStars, res.stars);
      this.save.bestDelivered = Math.max(this.save.bestDelivered, res.delivered);
      this.save.bestMoney = Math.max(this.save.bestMoney, res.money);
    }
    writeSave(this.save);
    this.updateSaveUi();

    let kicker = 'СМЕНА ЗАКРЫТА';
    let headline = 'Водитель 347-го довёз город';
    let sub = 'Пассажиры расходятся по домам. Диспетчер ставит чайник.';
    if (!res.win) {
      kicker = 'СМЕНА СОРВАНА';
      headline = 'Смена, которую лучше забыть';
      sub = res.reason ?? 'Что-то пошло не так.';
    } else if (res.stars === 3) {
      headline = 'Водитель 347-го вошёл в историю Омска';
      sub = 'Идеальная смена: маршрутка цела, пассажиры доставлены, чай ещё горячий.';
    } else if (res.stars === 2) {
      headline = 'Весь город говорит о 347-м';
      sub = 'Пара ям и снег на крыше, но рейс доведён до конца.';
    } else {
      headline = '347-й доехал. Не без приключений';
      sub = 'Конечная есть. Осталось выспаться и подкрасить бампер.';
    }
    this.resultEls.kicker.textContent = kicker;
    this.resultEls.headline.textContent = headline;
    this.resultEls.sub.textContent = sub;
    this.resultEls.passengers.textContent = `${res.delivered}`;
    this.resultEls.money.textContent = formatMoney(res.money);
    this.resultEls.condition.textContent = `${res.condition}%`;
    this.resultEls.time.textContent = formatTime(res.runTime);
    const stars = this.resultEls.stars.children;
    for (let i = 0; i < stars.length; i += 1) {
      (stars[i] as HTMLElement).classList.toggle('is-on', i < res.stars);
    }
    const missed = res.stopsMissed;
    this.resultEls.reason.textContent = res.win
      ? `${res.delivered} ${plural(res.delivered, ['пассажир', 'пассажира', 'пассажиров'])} из ${res.totalWaiting} · ${res.perfectStops} ${plural(res.perfectStops, ['идеальная остановка', 'идеальные остановки', 'идеальных остановок'])}${missed ? ` · ${missed} ${plural(missed, ['остановка', 'остановки', 'остановок'])} пропущено` : ''} · рейтинг ${res.score}`
      : `${res.reason ?? 'Рейс не завершён'} · ${res.delivered} ${plural(res.delivered, ['пассажир', 'пассажира', 'пассажиров'])} · рейтинг ${res.score}`;
    this.resultEls.stamp.classList.toggle('is-on', newRecord);
    if (newRecord) this.resultEls.stamp.textContent = 'ЛИЧНЫЙ РЕКОРД';
    this.resultEls.share.textContent = 'Поделиться';
    this.showScreen('result');
    this.audio.setMode('result');
    this.audio.setDistrict('city');
    this.audio.play(res.win ? 'star' : 'fail', { volume: 0.45 });
    window.setTimeout(() => {
      if (this.screen === 'result') el<HTMLButtonElement>('btn-again').focus();
    }, 450);
  }

  private async share(): Promise<void> {
    const res = this.model.getResult();
    const text = `«ОМСК 347» — ${res.win ? 'смена закрыта' : 'смена сорвана'}. ${res.delivered}/${res.totalWaiting} пассажиров, ${res.stars}★, ${res.score} очков. #GameJam2026 #Омск\nhttps://vnrbchnk-lang.github.io/GameJam-Hoopers/`;
    try {
      await navigator.clipboard.writeText(text);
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
  }

  private closeAllModals(): void {
    document.querySelectorAll('.modal').forEach((m) => m.classList.remove('is-open'));
  }

  private anyModalOpen(): boolean {
    return Boolean(document.querySelector('.modal.is-open'));
  }

  private checkOrientation(): void {
    const blocked = this.screen === 'game' && this.scene.view.isPortrait() && !this.rotateDismissed;
    this.orientationBlocked = blocked;
    this.rotateEl.classList.toggle('is-on', blocked);
    if (blocked) void this.audio.pause();
    else if (this.screen === 'game' && !this.paused) void this.audio.resume();
  }

  // Для тестов и скриншотов: не влияет на обычную игру.
  debug(): {
    model: GameModel;
    scene: Scene;
    app: App;
    readonly state: GameState;
    start: () => Promise<void>;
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
      result: () => this.showResult(),
    };
  }
}
