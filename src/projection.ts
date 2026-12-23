import type { Game, Point } from './game.js';
import type { Scene } from './render.js';

// Camera, input and overlays must agree, even on rotated displays and during hit shake.
export function arenaProjection(r: Scene, g: Game) {
  const side = r.touch ? 245 : 36;
  const top = r.top + 135, bottom = r.bottom - (r.touch ? 60 : 98);
  const z = Math.min(
    (r.right - r.left - 2 * side) / g.map.width,
    (bottom - top) / g.map.height,
  );
  const shake = g.reducedShake ? 0 : g.shake * 0.35;
  const ox = (r.left + r.right) / 2 + Math.sin(g.globalT * 112) * shake;
  const oy = (top + bottom) / 2 + Math.cos(g.globalT * 136) * shake;
  return {
    z, ox, oy, width: g.map.width * z, height: g.map.height * z,
    X: (x: number) => ox + x * z,
    Y: (y: number) => oy + y * z,
    world: (p: Point) => ({ x: (p.x - ox) / z, y: (p.y - oy) / z }),
  };
}
