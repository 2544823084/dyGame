import layout from './lagoon.json';
import type { Wall } from './game-types.js';

// The model is built at four-player scale. All five sizes share the same
// orthographic render, so collision bounds and landmarks scale together.
export function battlefield(count: number) {
  const height = [52, 56, 60, 64, 70][count - 2];
  const k = height / layout.height;
  const width = layout.width * height / layout.height, half = height / 2;
  const wing = layout.wing * k;
  const flank = (wing + width / 2) / 2;
  const bridgeHalf = layout.bridgeHalf * k;
  const bridges = layout.lanes.map((y) => y * k);
  const lane = bridges[2];
  const gaps: Wall[] = [];
  const walls: Wall[] = [];
  const pads = [];
  const itemSpawns = [];
  const inner = layout.innerWall, outer = layout.outerWall;
  for (const side of [-1, 1] as const) {
    let start = -half;
    for (const end of [...bridges.map((y) => y - bridgeHalf), half]) {
      gaps.push({ x: side < 0 ? -wing : half, y: start, w: wing - half, h: end - start });
      start = end + 2 * bridgeHalf;
    }
    walls.push({
      x: (side * inner.x - inner.width / 2) * k, y: -inner.length / 2 * k,
      w: inner.width * k, h: inner.length * k, gold: side < 0 ? 1 : -1,
    });
    for (const sign of [-1, 1]) {
      walls.push({
        x: (side * outer.x - outer.width / 2) * k, y: (sign * outer.y - outer.length / 2) * k,
        w: outer.width * k, h: outer.length * k, gold: side,
      });
      for (const cover of layout.cover) {
        const w = cover.size * k;
        walls.push({ x: side * cover.x * k - w / 2, y: sign * cover.y * k - w / 2, w, h: w });
      }
      for (const pad of layout.boosts) {
        if (pad.x === 0 && side < 0) continue;
        pads.push({ x: side * pad.x * k, y: sign * pad.y * k, r: pad.radius * k });
      }
      itemSpawns.push([side * flank, sign * lane]);
    }
    itemSpawns.push([side * flank, 0]);
    // The long routes behind the palm trees also get mid-round pickups.
    itemSpawns.push([side * 17 * k, 26 * k], [side * 17 * k, -26 * k]);
  }
  const spawns = [
    [0, 10], [0, -10], [-flank, 0], [flank, 0], [-flank, -lane], [flank, lane],
  ];
  if (count === 3) {
    spawns[1] = [-half + 2, -lane + 3];
    spawns[2] = [half - 2, -lane + 3];
  }
  return { width, height, wing, bridges, bridgeHalf, gaps, walls, pads, spawns, itemSpawns };
}
