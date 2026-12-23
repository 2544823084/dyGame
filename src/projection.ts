import type { Game, Point } from './game.js';
import type { Scene } from './render.js';
import layout from './lagoon.json';

// An orthographic camera pitched 53.13° above the ground foreshortens depth
// by sin(53.13°). Keep game distances and movement speed in world metres.
const depth = layout.depthScale;

export function worldAngle(dx: number, dy: number) {
  return Math.atan2(dy / depth, dx);
}

export function worldMovement(dx: number, dy: number): Point {
  if (!dx || !dy) return { x: dx, y: dy };
  const y = dy / depth;
  const scale = Math.hypot(dx, dy) / Math.hypot(dx, y);
  return { x: dx * scale, y: y * scale };
}

const touchGutter = 245;
const touchFooter = 270;
const header = 130;

// On tablets the map fits better above the controls than between them.
// The camera stays fixed when buttons appear, disappear or change sides.
export function controlsBelow(r: Scene, g: Game) {
  if (!r.touch) return false;
  const roomAbove = r.bottom - r.top - header - touchFooter;
  const roomBetween = r.right - r.left - 2 * touchGutter;
  return roomAbove * g.map.width > roomBetween * g.map.height * depth;
}

export function arenaProjection(r: Scene, g: Game) {
  const below = controlsBelow(r, g);
  const side = r.touch && !below ? touchGutter : 36;
  const top = r.top + header;
  const bottom = r.bottom - (below ? touchFooter : r.touch ? 98 : 110);
  const z = Math.min(
    (r.right - r.left - 2 * side) / g.map.width,
    (bottom - top) / (g.map.height * depth),
  );
  const zy = z * depth;
  const shake = g.reducedShake ? 0 : g.shake * 0.35;
  const ox = (r.left + r.right) / 2 + Math.sin(g.globalT * 112) * shake;
  const oy = (top + bottom) / 2 + Math.cos(g.globalT * 136) * shake;
  return {
    z, zy, ox, oy, width: g.map.width * z, height: g.map.height * zy,
    X: (x: number) => ox + x * z,
    Y: (y: number) => oy + y * zy,
    world: (p: Point) => ({ x: (p.x - ox) / z, y: (p.y - oy) / zy }),
  };
}
