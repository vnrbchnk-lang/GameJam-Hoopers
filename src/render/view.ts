import { clamp } from '../utils/math';

/**
 * Полноэкранный Canvas в CSS-пикселях.
 * Мир рисуется сразу в экранных координатах: это нужно для перспективы
 * «из-за маршрутки», где дорога сходится к горизонту.
 */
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
    // На телефонах 1.5 хватает для чёткости; на слабых экранах можно опустить.
    const dpr = clamp(window.devicePixelRatio || 1, 1, 1.5);
    this.cssW = cssW;
    this.cssH = cssH;
    this.w = cssW;
    this.h = cssH;
    this.scale = 1;
    this.dpr = dpr;
    this.offsetX = 0;
    this.offsetY = 0;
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
  }

  isPortrait(): boolean {
    return this.cssW / Math.max(1, this.cssH) < 0.9;
  }

  destroy(): void {
    window.removeEventListener('resize', this.resize);
    window.visualViewport?.removeEventListener('resize', this.resize);
  }
}
