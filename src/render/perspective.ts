import { clamp } from '../utils/math';

/**
 * Перспектива «сверху-сзади»: камера поднята над маршруткой и смотрит
 * вниз на дорогу. Горизонт выше, ближний план растянут, дальний сжат —
 * так видно полосы и трафик поверх крыши, а не только заднее стекло.
 */
export interface Camera3D {
  w: number;
  h: number;
  portrait: boolean;
  horizon: number;
  playerY: number;
  roadWidth: number;
  viewDistance: number;
  playerZ: number;
}

export interface Projected {
  x: number;
  y: number;
  scale: number;
  depth: number;
}

export function makeCamera(
  w: number,
  h: number,
  playerZ: number,
  viewDistance = 10_000,
): Camera3D {
  const portrait = h > w * 1.12;
  return {
    w,
    h,
    portrait,
    horizon: h * (portrait ? 0.27 : 0.32),
    playerY: h * (portrait ? 0.85 : 0.87),
    roadWidth: clamp(w * (portrait ? 0.92 : 0.86), 300, 1080),
    viewDistance,
    playerZ,
  };
}

export function projectZ(cam: Camera3D, z: number): Projected | null {
  const d = z - cam.playerZ;
  if (d < -500 || d > cam.viewDistance) return null;
  const t = clamp(1 - Math.max(0, d) / cam.viewDistance, 0, 1);
  // Показатель выше 1.4 даёт сжатие дальнего плана: эффект высокой камеры.
  const scale = Math.pow(t, 1.75);
  return {
    x: cam.w / 2,
    y: cam.horizon + (cam.playerY - cam.horizon) * scale,
    scale,
    depth: d,
  };
}

export function laneX(cam: Camera3D, lane: number, scale: number): number {
  return cam.w / 2 + (lane - 1) * (cam.roadWidth / 3) * scale;
}

export function laneWidth(cam: Camera3D, scale: number): number {
  return (cam.roadWidth / 3) * scale;
}

export function roadEdge(cam: Camera3D, scale: number): { left: number; right: number } {
  const half = (cam.roadWidth / 2) * scale;
  return { left: cam.w / 2 - half, right: cam.w / 2 + half };
}

/** Ближняя часть дороги ниже маршрутки: полотно продолжается до низа экрана. */
export function roadNearScale(cam: Camera3D, y: number): number {
  if (y <= cam.playerY) return 1;
  return 1 + ((y - cam.playerY) / Math.max(1, cam.h - cam.playerY)) * 0.18;
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
