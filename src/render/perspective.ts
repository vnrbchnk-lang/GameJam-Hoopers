import { clamp } from '../utils/math';

/**
 * Перспектива «из-за маршрутки»: дорога уходит к горизонту,
 * полосы сходятся, объекты уменьшаются с расстоянием.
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
  viewDistance = 11_000,
): Camera3D {
  const portrait = h > w * 1.12;
  return {
    w,
    h,
    portrait,
    horizon: h * (portrait ? 0.31 : 0.38),
    playerY: h * (portrait ? 0.8 : 0.84),
    roadWidth: clamp(w * (portrait ? 0.9 : 0.84), 300, 1040),
    viewDistance,
    playerZ,
  };
}

export function projectZ(cam: Camera3D, z: number): Projected | null {
  const d = z - cam.playerZ;
  if (d < -500 || d > cam.viewDistance) return null;
  const t = clamp(1 - Math.max(0, d) / cam.viewDistance, 0, 1);
  const scale = Math.pow(t, 1.4);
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
