import { isTouch } from './fullscreen';

/** Короткая вибрация. Уважает настройку «меньше тряски» и десктоп. */
export function buzz(pattern: number | number[], calm: boolean): void {
  if (calm || !isTouch()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* не поддерживается */
  }
}
