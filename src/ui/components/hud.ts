import type { DistrictDef, GameState, RouteDef } from '../../game/types';
import { districtAt } from '../../game/route';
import { STOP_RULES } from '../../game/model';
import { clamp, formatClock, formatMeters, formatTime } from '../../utils/math';
import { el, svgEl } from '../dom';

const EXIT_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h10v16H5z"/><path d="M15 12h5"/><path d="m18 9 3 3-3 3"/></svg>';

interface HudHooks {
  onDistrict: (district: DistrictDef) => void;
  isSalonOpen: () => boolean;
  renderSalon: () => void;
}

/** Верхняя панель рейса: остановка, таймер, спидометр, состояние, салон. */
export class Hud {
  private readonly hooks: HudHooks;
  private readonly stop = el('hud-stop');
  private readonly distance = el('hud-distance');
  private readonly exit = el('hud-exit');
  private readonly perfect = el('hud-perfect');
  private readonly time = el('hud-time');
  private readonly timerFill = el('hud-timer-fill');
  private readonly timerLabel = el('hud-timer-label');
  private readonly speedoValue = el('speedo-value');
  private readonly speedoFill = svgEl<SVGCircleElement>('speedo-fill');
  private readonly seats = el('hud-seats');
  private readonly condition = el('hud-condition');
  private readonly money = el('hud-money');
  private readonly reputation = el('hud-reputation');
  private readonly progress = el('hud-progress-fill');
  private readonly progressBus = el('hud-progress-bus');
  private readonly dots = el('hud-progress-dots');
  private readonly lightMarks = el('hud-lights');
  private readonly district = el('hud-district');
  private readonly salonButton = el('btn-salon');
  private readonly combo = el('combo');
  private readonly routeCard = el('hud-route');
  private readonly rightButton = document.getElementById('btn-right');
  private readonly brakeButton = document.getElementById('btn-brake');
  private lastDistrict = '';
  private lastSalonSignature = '';
  private lastExitCount = -1;

  constructor(hooks: HudHooks) {
    this.hooks = hooks;
    // Радио и обучение встают сразу под панелью, какой бы высоты она ни была.
    const hud = document.querySelector<HTMLElement>('.hud');
    if (hud && 'ResizeObserver' in window) {
      const sync = (): void => {
        document.documentElement.style.setProperty(
          '--hud-bottom',
          `${Math.round(hud.getBoundingClientRect().bottom)}px`,
        );
      };
      new ResizeObserver(sync).observe(hud);
      sync();
    }
  }

  buildDots(route: RouteDef): void {
    this.dots.innerHTML = '';
    for (const stop of route.stops) {
      const marker = document.createElement('span');
      marker.className = 'hud__stop';
      marker.title = stop.name;
      marker.style.left = `${Math.min(100, (stop.at / route.finalAt) * 100)}%`;
      const dot = document.createElement('i');
      const label = document.createElement('em');
      label.textContent = stop.short;
      marker.append(dot, label);
      this.dots.appendChild(marker);
    }
    this.lightMarks.innerHTML = '';
    for (const light of route.lights) {
      const mark = document.createElement('i');
      mark.className = 'hud__light';
      mark.title = 'светофор';
      mark.style.left = `${Math.min(100, (light.at / route.finalAt) * 100)}%`;
      this.lightMarks.appendChild(mark);
    }
  }

  reset(): void {
    this.lastDistrict = '';
    this.lastSalonSignature = '';
    this.lastExitCount = -1;
  }

  update(state: GameState, route: RouteDef, runDuration: number): void {
    const stop = route.stops[clamp(state.nextStop, 0, route.stops.length - 1)] ?? route.stops[0];
    const dist = Math.max(0, stop.at - state.z);
    this.stop.textContent = stop.name;
    this.distance.textContent = formatMeters(dist);
    const exits = state.onboardList.filter((p) => p.to === state.nextStop).length;
    if (exits !== this.lastExitCount) {
      this.lastExitCount = exits;
      this.exit.innerHTML = exits > 0 ? `${exits}${EXIT_ICON}` : '';
    }
    this.exit.classList.toggle('is-on', exits > 0);
    this.time.textContent = formatClock(state.clock);
    this.timerLabel.textContent = formatTime(state.timeLeft);
    const kmh = Math.round(state.speed);
    this.speedoValue.textContent = String(kmh);
    this.speedoValue.style.color =
      state.speed <= STOP_RULES.perfectSpeed
        ? '#7fd6a8'
        : state.speed <= STOP_RULES.boardSpeed
          ? 'var(--teal)'
          : 'var(--paper)';
    this.speedoFill.style.strokeDasharray = `${clamp(kmh / 90, 0, 1) * 75} 100`;
    this.timerFill.style.width = `${clamp((state.timeLeft / runDuration) * 100, 0, 100)}%`;
    this.timerFill.style.background = state.timeLeft < 60 ? 'var(--red)' : 'var(--yellow)';
    this.seats.textContent = `${state.onboard}/${route.capacity}`;
    const salonSig = `${state.onboard}:${state.nextStop}:${state.onboardList.map((p) => p.id).join(',')}`;
    if (salonSig !== this.lastSalonSignature) {
      this.lastSalonSignature = salonSig;
      if (this.hooks.isSalonOpen()) this.hooks.renderSalon();
    }
    this.condition.textContent = String(Math.round(state.condition));
    this.condition.style.color = state.condition < 35 ? 'var(--red-2)' : '';
    this.money.textContent = Math.round(state.money).toLocaleString('ru-RU');
    this.reputation.textContent = String(Math.round(state.reputation));
    this.reputation.style.color = state.reputation < 40 ? 'var(--red-2)' : '';
    const perfectReady =
      state.speed <= STOP_RULES.perfectSpeed && state.laneFloat > STOP_RULES.perfectLane;
    this.perfect.textContent = perfectReady ? 'идеально' : '';
    this.perfect.classList.toggle('is-on', perfectReady);
    const progressPct = clamp((state.z / route.finalAt) * 100, 0, 100);
    this.progress.style.width = `${progressPct}%`;
    this.progressBus.style.left = `${progressPct}%`;
    this.district.textContent = districtAt(state.z, route).name;
    if (state.combo > 1) {
      this.combo.classList.add('is-on');
      const b = this.combo.querySelector('b');
      if (b) b.textContent = String(state.combo);
    } else {
      this.combo.classList.remove('is-on');
    }
    const dots = this.dots.children;
    for (let i = 0; i < dots.length; i += 1) {
      const dot = dots[i] as HTMLElement;
      dot.className = 'hud__stop';
      if (state.served[i]) dot.classList.add('is-passed');
      else if (state.missed[i]) dot.classList.add('is-missed');
      else if (i === state.nextStop) dot.classList.add('is-next');
    }
    const lightMarks = this.lightMarks.children;
    for (let i = 0; i < lightMarks.length; i += 1) {
      const mark = lightMarks[i] as HTMLElement;
      const light = state.trafficLights[i];
      if (!light) continue;
      mark.dataset.phase = light.phase;
      mark.classList.toggle('is-passed', light.playerPassed);
    }
    // Подсказка телом: к остановке — вниз, у остановки — тормоз.
    const laneReady = state.laneFloat > 1.55;
    const approaching = dist > 0 && dist < 5000;
    const braking = dist > 0 && dist < 1800 && state.speed > 30;
    this.routeCard.classList.toggle('is-near', approaching);
    this.routeCard.classList.toggle('is-close', braking);
    this.routeCard.classList.toggle('is-lane-ready', laneReady);
    this.rightButton?.classList.toggle('is-cue', approaching && !laneReady);
    this.brakeButton?.classList.toggle('is-cue', braking && laneReady);
    const d = districtAt(state.z, route);
    if (d.id !== this.lastDistrict) {
      this.lastDistrict = d.id;
      if (state.runTime > 1) this.hooks.onDistrict(d);
    }
  }
}
