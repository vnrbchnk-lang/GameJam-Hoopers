/** Полноэкранный режим. Только по жесту: iOS Safari и часть WebView не дают иначе. */
export function isTouch(): boolean {
  return window.matchMedia?.('(pointer: coarse)').matches ?? false;
}

export function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

export function isStandalone(): boolean {
  const media = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const ios = Boolean((navigator as unknown as { standalone?: boolean }).standalone);
  return media || ios;
}

export async function enterFullscreen(force = false): Promise<void> {
  if (!force && !isTouch()) return;
  if (typeof document === 'undefined') return;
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
  syncFullscreenLabel();
}

export async function toggleFullscreen(): Promise<void> {
  if (document.fullscreenElement) {
    try {
      await document.exitFullscreen();
    } catch {
      /* ignore */
    }
    return;
  }
  await enterFullscreen(true);
}

export function syncFullscreenLabel(): void {
  const on = Boolean(document.fullscreenElement);
  const label = document.getElementById('fullscreen-label');
  if (label) label.textContent = on ? 'Выйти из полного экрана' : 'На весь экран';
}
