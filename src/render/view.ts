import { clamp } from '../utils/math';

export class CanvasView {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  cssW = 0;
  cssH = 0;
  w = 1600;
  h = 900;
  scale = 1;
  offsetX = 0;
  offsetY = 0;
  dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D недоступен');
    this.ctx = ctx;
    this.resize();
    window.addEventListener('resize', this.resize);
    window.visualViewport?.addEventListener('resize', this.resize);
  }

  resize = (): void => {
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    const dpr = clamp(window.devicePixelRatio || 1, 1, 1.25);
    const aspect = cssW / Math.max(1, cssH);
    const h = 900;
    // На широких экранах показываем больше города, на узких — фиксированные 16:9.
    const w = aspect >= 1.25 ? clamp(900 * aspect, 1200, 2300) : 1600;
    const scale = aspect >= 0.85 ? Math.min(cssW / w, cssH / h) : Math.min(cssW / 1600, cssH / 900);
    const rw = aspect >= 0.85 ? w : 1600;
    const rh = h;
    this.cssW = cssW;
    this.cssH = cssH;
    this.w = rw;
    this.h = rh;
    this.scale = scale;
    this.dpr = dpr;
    this.offsetX = (cssW - rw * scale) / 2;
    this.offsetY = (cssH - rh * scale) / 2;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
  };

  begin(): void {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#080e16';
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    ctx.setTransform(
      this.dpr * this.scale,
      0,
      0,
      this.dpr * this.scale,
      this.dpr * this.offsetX,
      this.dpr * this.offsetY,
    );
  }

  isPortrait(): boolean {
    return this.cssW / Math.max(1, this.cssH) < 0.9;
  }

  destroy(): void {
    window.removeEventListener('resize', this.resize);
    window.visualViewport?.removeEventListener('resize', this.resize);
  }
}
