import type { Game, Point } from './game.js';
import type { Scene } from './render.js';
import layout from './lagoon.json';
import { SIGHT_RADIUS } from './vision.js';
import { wrap } from './world.js';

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

// Fit the sight ellipse with extra space for the top bar and thumb controls.
// Keep the control layout independent of camera distance and player count.
function sightZoom(r: Scene) {
  return Math.min(r.w / (2 * SIGHT_RADIUS + 13), r.h / (2 * SIGHT_RADIUS * depth + 7));
}

export function controlsBelow(r: Scene) {
  if (!r.touch) return false;
  // Allow for the entire fan of touch controls, including pickup.
  const gutter = 564;
  const room = Math.min(r.w / 2 - r.left, r.right - r.w / 2);
  return room < SIGHT_RADIUS * sightZoom(r) * .60 + gutter;
}

// Render intermediate frames along the shortest wrapped path. Ignore teleports
// and knockback snaps. Collision, vision and aiming always use the live state.
export function betweenTicks(g: Game, p: Point, prevX: number, prevY: number): Point {
  const lag = g.clock.lag;
  if (!lag || g.state !== 'playing') return p;
  const dx = wrap(prevX - p.x, g.map.width), dy = wrap(prevY - p.y, g.map.height);
  // Include one tick at maximum parry speed plus the small wall separation.
  // Actors still snap to the contact frame on strong knockback.
  const limit = 'speed' in p ? g.C.parrySpeedCap / 60 + .02 : .65;
  return dx * dx + dy * dy < limit ** 2 ? { x: p.x + dx * lag, y: p.y + dy * lag } : p;
}

export function arenaProjection(
  r: Scene, g: Game, focus: Point = g.players[g.observerId] ?? g.players[0],
) {
  // Snapshot the observer for this frame. Only the HUD uses safe-area insets.
  const fx = focus?.x ?? 0, fy = focus?.y ?? 0;
  const cx = r.w / 2, cy = r.h / 2;
  const viewportWidth = r.viewportWidth ?? r.w, viewportHeight = r.viewportHeight ?? r.h;
  const { width, height } = g.map;
  const fit = sightZoom(r);
  // On very wide or square screens keep opposite map seams a pixel outside
  // each edge when possible, without clipping the sight ellipse.
  const target = fit * (r.touch ? .60 : .82);
  const singleMap = Math.max((viewportWidth + 2) / width, (viewportHeight + 2) / (height * depth));
  const z = Math.min(fit, Math.max(target, singleMap));
  const zy = z * depth;
  // The terrain tiles share one origin. Entities use whichever copy is
  // closest to the observer, even when both axes cross a seam at once.
  const ox = cx - fx * z, oy = cy - fy * zy;
  return {
    // Keep the character size stable when the camera adjusts for map size.
    spriteScale: fit * (r.touch ? .54 : .67) / 26,
    z, zy, ox, oy, width: width * z, height: height * zy,
    viewportWidth, viewportHeight,
    X: (x: number) => cx + wrap(x - fx, width) * z,
    Y: (y: number) => cy + wrap(y - fy, height) * zy,
    // Keep the point on the same copy as the cursor for aiming past an edge.
    world: (p: Point) => ({ x: fx + (p.x - cx) / z, y: fy + (p.y - cy) / zy }),
  };
}
