import type { Palette } from './theme';
import { rgba } from './theme';
import { makeRng } from '../utils/math';

interface Flake {
  x: number;
  y: number;
  z: number;
  size: number;
  vy: number;
  phase: number;
}

export class Snow {
  private flakes: Flake[] = [];
  private splashes: { x: number; y: number; t: number; size: number }[] = [];
  private t = 0;

  constructor(private count = 260) {
    const rng = makeRng(2026);
    for (let i = 0; i < count; i += 1) {
      this.flakes.push({
        x: rng(),
        y: rng(),
        z: 0.3 + rng() * 1.7,
        size: 0.8 + rng() * 2.2,
        vy: 14 + rng() * 38,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  update(dt: number, speed: number, windMul = 1): void {
    this.t += dt;
    const wind = (12 + speed * 0.18) * windMul;
    for (const f of this.flakes) {
      f.y += ((f.vy + speed * 0.22 * f.z) * dt) / 900;
      f.x += (Math.sin(this.t * 0.7 + f.phase) * 0.012 + wind * 0.00003 * f.z) * dt;
      if (f.y > 1.05) {
        this.splashes.push({ x: f.x, y: 0.82 + Math.random() * 0.12, t: 0, size: f.size });
        f.y = -0.05;
        f.x = Math.random();
      }
      if (f.x > 1.05) f.x -= 1.1;
    }
    for (const s of this.splashes) s.t += dt;
    this.splashes = this.splashes.filter((s) => s.t < 0.5);
  }

  draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    pal: Palette,
    menu = false,
    intensity = 1,
  ): void {
    const visible = Math.max(
      40,
      Math.min(this.flakes.length, Math.round((this.flakes.length * intensity) / 1.8)),
    );
    for (let index = 0; index < visible; index += 1) {
      const f = this.flakes[index];
      const px = f.x * w;
      const py = f.y * h;
      const alpha = 0.18 + f.z * 0.22;
      ctx.fillStyle = `rgba(242,246,250,${alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, f.size * f.z * (menu ? 1.2 : 1), 0, Math.PI * 2);
      ctx.fill();
      if (f.size > 2.4) {
        ctx.strokeStyle = `rgba(242,246,250,${alpha * 0.35})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(px - 2, py);
        ctx.lineTo(px + 2, py);
        ctx.stroke();
      }
    }
    // Брызги у земли.
    for (const s of this.splashes) {
      const a = 0.18 * (1 - s.t / 0.5);
      ctx.strokeStyle = `rgba(240,246,250,${a})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, 2 + s.t * 12 * s.size, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    void pal;
  }

  reset(): void {
    this.splashes.length = 0;
  }
}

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

export function drawSnowBurst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  speed: number,
): void {
  if (speed < 15) return;
  for (let i = 0; i < 7; i += 1) {
    const t = (time * 1.6 + i * 0.17) % 1;
    ctx.fillStyle = `rgba(235,242,246,${0.14 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(x + 70 + t * 160, y + 48 - t * 24, 2 + t * 6, 0, Math.PI * 2);
    ctx.fill();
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
