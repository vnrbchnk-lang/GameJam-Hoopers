import type { GameState, RouteDef } from '../../game/types';

/**
 * Контекстное обучение в первые секунды рейса. Четыре шага, пропуск,
 * автозавершение после открытия салона.
 */
export class Tutorial {
  private readonly root: HTMLElement;
  private readonly route: RouteDef;
  private lastKey = '';
  private salonTimer = 0;

  constructor(root: HTMLElement, route: RouteDef) {
    this.root = root;
    this.route = route;
  }

  private setVisible(visible: boolean): void {
    this.root.classList.toggle('is-on', visible);
    document.body.classList.toggle('is-tutorial', visible);
  }

  reset(): void {
    this.lastKey = '';
    this.salonTimer = 0;
    this.hide();
  }

  hide(): void {
    this.setVisible(false);
    this.root.innerHTML = '';
    this.lastKey = 'off';
  }

  /** Открыли салон: четвёртый шаг пройден. */
  salonOpened(state: GameState): void {
    state.tutorial = 4;
    state.tutorialDone = true;
    this.salonTimer = 0;
  }

  updateTimers(dt: number, state: GameState): void {
    if (this.salonTimer <= 0) return;
    this.salonTimer -= dt;
    if (this.salonTimer <= 0) {
      state.tutorial = 4;
      state.tutorialDone = true;
      this.hide();
    }
  }

  update(state: GameState): void {
    if (state.tutorialDone || state.phase === 'arrived' || state.phase === 'failed' || state.phase === 'event') {
      this.hide();
      return;
    }
    if (state.tutorial === 0 && state.runTime > 7) state.tutorial = 1;
    if (state.tutorial === 1 && state.runTime > 14) state.tutorial = 2;
    if (state.tutorial >= 4) {
      state.tutorialDone = true;
      this.hide();
      return;
    }
    if (state.tutorial === 3 && this.salonTimer <= 0) this.salonTimer = 8;
    const firstStop = this.route.stops[0];
    const past = firstStop.at - state.z;
    const step = state.tutorial === 3
      ? 3
      : state.tutorial === 2 && past < 9500
        ? 2
        : Math.min(1, state.tutorial);
    const visible = step === 3 ? true : step === 2 ? past < 9500 && past > -900 : true;
    const key = visible ? `t${step}` : 'off';
    if (key === this.lastKey) {
      this.setVisible(visible);
      return;
    }
    this.lastKey = key;
    if (!visible) {
      this.setVisible(false);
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
    this.root.innerHTML = `
      <div class="tutorial__card">
        <div class="tutorial__num">${data.n}</div>
        <div class="tutorial__copy"><strong>${data.t}</strong><p>${data.p}</p></div>
        <button class="tutorial__skip" type="button">Пропустить</button>
      </div>`;
    this.setVisible(true);
    this.root.querySelector('.tutorial__skip')?.addEventListener('click', () => {
      state.tutorialDone = true;
      state.tutorial = 4;
      this.hide();
    });
  }
}
