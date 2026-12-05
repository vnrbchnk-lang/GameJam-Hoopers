import { isIos, isStandalone } from './fullscreen';

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallCallbacks {
  /** Показать/спрятать кнопку «Установить». */
  onChange: (available: boolean) => void;
  /** Приложение установлено. */
  onInstalled: () => void;
}

/**
 * Установка PWA: браузерное событие beforeinstallprompt плюс ручная
 * инструкция для iOS, где события нет.
 */
export class InstallManager {
  private prompt: InstallPromptEvent | null = null;
  private readonly callbacks: InstallCallbacks;

  constructor(callbacks: InstallCallbacks) {
    this.callbacks = callbacks;
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.prompt = event as InstallPromptEvent;
      this.refresh();
    });
    window.addEventListener('appinstalled', () => {
      this.prompt = null;
      this.callbacks.onInstalled();
      this.refresh();
    });
    window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', () => {
      this.refresh();
    });
  }

  get available(): boolean {
    return !isStandalone() && (Boolean(this.prompt) || isIos());
  }

  /** Уже установлено. */
  get installed(): boolean {
    return isStandalone();
  }

  /** Можно показать системный диалог, а не ручную инструкцию. */
  get canPrompt(): boolean {
    return Boolean(this.prompt);
  }

  refresh(): void {
    this.callbacks.onChange(this.available);
  }

  async ask(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (isStandalone()) return 'unavailable';
    const prompt = this.prompt;
    if (!prompt) return 'unavailable';
    this.prompt = null;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      this.refresh();
      return choice.outcome;
    } catch {
      this.refresh();
      return 'dismissed';
    }
  }
}
