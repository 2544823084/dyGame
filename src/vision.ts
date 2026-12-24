import type { Point } from './game-types.js';
import { wrap, type World } from './world.js';

/** Only the detection of other fighters depends on this ground distance. */
export const SIGHT_RADIUS = 15;

export function inSight(observer: Point, point: Point, map?: World) {
  const x = point.x - observer.x, y = point.y - observer.y;
  const dx = map ? wrap(x, map.width) : x, dy = map ? wrap(y, map.height) : y;
  return dx * dx + dy * dy <= SIGHT_RADIUS * SIGHT_RADIUS;
}
