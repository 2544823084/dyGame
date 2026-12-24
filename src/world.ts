import type { Point } from './game-types.js';

export interface World {
  width: number;
  height: number;
}

// A coordinate and the shortest displacement both live in [-span/2, span/2).
// The floor form also handles negative coordinates and whole laps.
export function wrap(value: number, span: number) {
  return value - Math.floor(value / span + .5) * span;
}

export function offset(from: Point, to: Point, map: World): Point {
  return { x: wrap(to.x - from.x, map.width), y: wrap(to.y - from.y, map.height) };
}

export function wrapPoint(p: Point, map: World): Point {
  return { x: wrap(p.x, map.width), y: wrap(p.y, map.height) };
}
