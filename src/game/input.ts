/**
 * Ввод: клавиатура + экранные кнопки. Полосы — события, тормоз — состояние.
 * События полос складываются в очередь, чтобы быстрые нажатия не терялись.
 */
export class Input {
  private laneQueue: number[] = [];
  private keys = new Set<string>();
  private brakePointers = 0;
  private enabled = true;
  brake = false;
  onPause: (() => void) | null = null;
  onAnyAction: (() => void) | null = null;

  constructor(private target: Window = window) {
    target.addEventListener('keydown', this.onKeyDown, { passive: false });
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    const k = e.key.toLowerCase();
    if (
      ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 's', 'a', 'd'].includes(k)
    ) {
      e.preventDefault();
    }
    if (e.repeat) return;
    this.keys.add(k);
    if (k === 'escape') {
      e.preventDefault();
      this.onPause?.();
      return;
    }
    if (k === 'arrowup' || k === 'arrowleft' || k === 'w' || k === 'a') this.pushLane(-1);
    if (k === 'arrowdown' || k === 'arrowright' || k === 's' || k === 'd') this.pushLane(1);
    if (k === ' ' || k === 'shift') this.brake = true;
    this.onAnyAction?.();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    this.keys.delete(k);
    if (k === ' ' || k === 'shift') this.brake = false;
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.brake = false;
    this.brakePointers = 0;
  };

  private pushLane(delta: number): void {
    if (this.laneQueue.length < 4) this.laneQueue.push(delta);
  }

  consumeLane(): number {
    return this.laneQueue.shift() ?? 0;
  }

  clear(): void {
    this.laneQueue.length = 0;
    this.keys.clear();
    this.brake = false;
    this.brakePointers = 0;
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    if (!v) this.clear();
  }

  /** Экранные кнопки: вызывается из UI. */
  lane(delta: number): void {
    if (!this.enabled) return;
    this.pushLane(delta);
    this.onAnyAction?.();
  }

  setBrakePointer(down: boolean): void {
    if (!this.enabled) return;
    this.brakePointers = Math.max(0, this.brakePointers + (down ? 1 : -1));
    this.brake = this.brakePointers > 0;
    if (down) this.onAnyAction?.();
  }

  destroy(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
  }
}
