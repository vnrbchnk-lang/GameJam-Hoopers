import type { Palette } from './theme';
import { rgba } from './theme';
import { makeRng } from '../utils/math';

export interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
  color: string;
  size: number;
  vy: number;
}

export class Effects {
  texts: FloatText[] = [];
  shards: { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }[] = [];
  private rng = makeRng(4242);

  text(x: number, y: number, text: string, color = '#f5c451', size = 18): void {
    this.texts.push({ x, y, text, life: 1.2, max: 1.2, color, size, vy: -38 });
  }

  burst(x: number, y: number, color: string, count = 14): void {
    for (let i = 0; i < count; i += 1) {
      const a = this.rng() * Math.PI * 2;
      const v = 40 + this.rng() * 220;
      this.shards.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 50,
        life: 0.3 + this.rng() * 0.5,
        color,
        size: 1 + this.rng() * 3,
      });
    }
  }

  update(dt: number): void {
    for (const t of this.texts) {
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 0.96;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const s of this.shards) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 420 * dt;
      s.vx *= 0.99;
    }
    this.shards = this.shards.filter((s) => s.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const t of this.texts) {
      const k = t.life / t.max;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.fillStyle = t.color;
      ctx.font = `900 ${t.size}px Unbounded, sans-serif`;
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 8;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
    for (const s of this.shards) {
      ctx.globalAlpha = Math.max(0, s.life * 2);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }
}

export function drawSpeedLines(
  ctx: CanvasRenderingContext2D,
  w: number,
  speed: number,
  time: number,
  pal: Palette,
): void {
  const k = Math.max(0, (speed - 58) / 30);
  if (k <= 0) return;
  ctx.save();
  ctx.globalAlpha = k * 0.22;
  ctx.strokeStyle = rgba(pal.snow, 0.8);
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i += 1) {
    const y = 200 + ((time * 500 + i * 97) % 480);
    const x = (time * 900 + i * 233) % (w + 200) - 100;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 40 + k * 60, y);
    ctx.stroke();
  }
  ctx.restore();
}
