import type { battlefield } from './battlefield.js';
import type { Point } from './game-types.js';
import { wrap } from './world.js';

/** 对已发现的目标，选取经实战弹道验证的最短一次反弹路线。 */
export function bankShot(
  map: ReturnType<typeof battlefield>,
  from: Point,
  to: Point,
  radius: number,
  range: number,
  valid: (angle: number, distance: number) => boolean,
): number | null {
  // 最大射程小于任一地图的半周期，只需考察出手点附近的目标与墙体副本。
  const dx = wrap(to.x - from.x, map.width), dy = wrap(to.y - from.y, map.height);
  const direct2 = dx * dx + dy * dy;
  const limit2 = (range + 1e-9) ** 2;
  if (range <= 0 || direct2 === 0 || direct2 >= limit2) return null;
  let best2 = Infinity, best: number | null = null;

  for (const wall of map.structures) {
    const vertical = wall.h > wall.w;
    const halfLength = (vertical ? wall.h : wall.w) / 2;
    if (wall.w === wall.h || halfLength <= radius) continue;
    const center = vertical
      ? wrap(wall.x + wall.w / 2 - from.x, map.width)
      : wrap(wall.y + wall.h / 2 - from.y, map.height);
    const sign = center < 0 ? -1 : 1;
    // 两人须在同一长边外。将武器中心的反射平面沿法线向外移一个半径。
    const first = Math.abs(center) - (vertical ? wall.w : wall.h) / 2 - radius;
    const second = first - sign * (vertical ? dx : dy);
    if (first <= 0 || second <= 0) continue;

    // 镜像展开后的法向距离为两段之和，切向位移不变。
    const normal = first + second, along = vertical ? dy : dx;
    const length2 = normal * normal + along * along;
    if (length2 > limit2 || length2 >= best2) continue;
    const hit = along * first / normal;
    const offCenter = vertical
      ? wrap(from.y + hit - wall.y - halfLength, map.height)
      : wrap(from.x + hit - wall.x - halfLength, map.width);
    if (Math.abs(offCenter) > halfLength - radius) continue;

    const angle = vertical ? Math.atan2(along, sign * normal) : Math.atan2(sign * normal, along);
    if (valid(angle, Math.sqrt(length2))) {
      best2 = length2;
      best = angle;
    }
  }
  return best;
}
