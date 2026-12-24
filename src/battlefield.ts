import layout from './lagoon.json';
import type { Point, SafeZone, Wall } from './game-types.js';
import { wrap } from './world.js';

export type Mover = Wall & { homeX: number; travel: number; phase: number };
export type Portal = Point & { r: number; pair: 0 | 1; to: number };

// A moving wall takes this long to traverse its rail in one direction. Constant
// speed between reversals allows exact intercepts even in the aiming preview.
export const railTime = 3.2;
export function railX(wall: Mover, seconds: number) {
  const phase = (seconds / railTime + wall.phase) % 2;
  return wall.homeX + wall.travel * (1 - 2 * Math.abs(1 - phase));
}

export function portalOpen(map: { portals: Portal[] }, gate: Portal, zone: SafeZone | null) {
  const exit = map.portals[gate.to];
  return !zone?.shrinking || Math.hypot(exit.x, exit.y) <= zone.radius;
}

// Mirrors cover both long faces. The short, dark end caps stop a shot.
// Dimensions use the same unscaled coordinates as the lanes and pickups.
function landmarks(k: number) {
  const structures: Wall[] = [], movers: Mover[] = [], portals: Portal[] = [];
  const rect = (x: number, y: number, w: number, h: number) => ({
    gold: true, x: (x - w / 2) * k, y: (y - h / 2) * k, w: w * k, h: h * k,
  });
  const { innerWall: inner, outerWall: outer, crossbar, rail } = layout;
  for (const s of [-1, 1] as const) {
    const pair = s < 0 ? 0 : 1;
    const i = portals.length, r = 1.65 * k;
    portals.push(
      { pair, x: s * 10.5 * k, y: -s * 13 * k, r, to: i + 1 },
      { pair, x: -s * 40.8 * k, y: s * 15.8 * k, r, to: i },
    );
    // Leave the plaza open. At each inner bridge approach, the gap between
    // the upright and the crossbar admits a shot around the upright's end.
    structures.push(
      rect(s * inner.x, s * inner.y, inner.width, inner.length),
      rect(s * crossbar.x, s * crossbar.y, crossbar.width, crossbar.height),
      rect(s * outer.x, s * outer.y, outer.width, outer.length),
    );
    // The moving face guards the opposite outer approach. A half-cycle
    // offset keeps the two rails rotationally symmetric at every instant.
    const shape = rect(s * rail.x, s * rail.y, rail.width, rail.height);
    const wall = { ...shape, homeX: shape.x, travel: rail.travel * k, phase: s > 0 ? .25 : 1.25 };
    wall.x = railX(wall, 0);
    movers.push(wall);
  }
  return { structures, movers, portals };
}

// The board is larger than the local viewport. All five sizes share the same
// orthographic render, so collision bounds and landmarks scale together.
export function battlefield(count: number, round = 1) {
  const fieldHeight = [66, 72, 78, 84, 90][count - 2];
  const k = fieldHeight / layout.height;
  // The outer strip is dry land. Only the gaps between bridges are slippery.
  const width = layout.periodWidth * fieldHeight / layout.height;
  const height = layout.periodHeight * fieldHeight / layout.height;
  const half = layout.height * k / 2, shore = layout.width * k / 2;
  const wing = layout.wing * k;
  const flank = (wing + shore) / 2;
  const bridgeHalf = layout.bridgeHalf * k;
  const bridges = layout.lanes.map((y) => y * k);
  const lane = bridges[2];
  const gaps: Wall[] = [];
  const scenery: Wall[] = [];
  const pads = [];
  const itemSpawns = [];
  for (const side of [-1, 1] as const) {
    let start = -half;
    for (const end of [...bridges.map((y) => y - bridgeHalf), half]) {
      gaps.push({ x: side < 0 ? -wing : half, y: start, w: wing - half, h: end - start });
      start = end + 2 * bridgeHalf;
    }
    for (const sign of [-1, 1]) {
      for (const cover of layout.cover) {
        const w = cover.size * k;
        scenery.push({ x: side * cover.x * k - w / 2, y: sign * cover.y * k - w / 2, w, h: w });
      }
      for (const pad of layout.boosts) {
        if (pad.x === 0 && side < 0) continue;
        pads.push({ x: side * pad.x * k, y: sign * pad.y * k, r: pad.radius * k });
      }
      itemSpawns.push([side * flank, sign * lane]);
    }
    itemSpawns.push([side * flank, 0]);
    // Both open flanks also get mid-round pickups.
    itemSpawns.push([side * 17 * k, 26 * k], [side * 17 * k, -26 * k]);
  }
  // Rotate the opening lanes, not the players' slots. Each pair faces
  // a shared crossing 10 m away. The odd player enters from the side.
  const lanes = [0, -39 * k, 39 * k];
  const spawns = Array.from({ length: count }, (_, i) => {
    const lane = Math.floor(i / 2);
    if (i % 2 === 0 && i + 1 === count) {
      const first = lanes[(round - 1) % lanes.length];
      return [first + (first < 0 ? 20 : -20), 0];
    }
    return [lanes[(round - 1 + lane) % lanes.length], i % 2 ? -10 : 10];
  });
  const { structures, movers, portals } = landmarks(k);
  const fixedWalls = [...scenery, ...structures];
  return {
    width, height, scale: k, bank: half, shore, wing, bridges, bridgeHalf, gaps, pads, spawns, itemSpawns,
    scenery, structures, portals, movers, fixedWalls, walls: [...fixedWalls, ...movers],
  };
}

/** 按脚下中心点判定。岸线和桥边属于陆地，展开的渲染坐标也可直接使用。 */
export function isIce(map: ReturnType<typeof battlefield>, point: Point) {
  const x = wrap(point.x, map.width), y = wrap(point.y, map.height);
  const eps = 1e-9;
  return map.gaps.some(g =>
    x > g.x + eps && x < g.x + g.w - eps && y > g.y + eps && y < g.y + g.h - eps,
  );
}
