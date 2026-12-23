import type { Wall } from './game-types.js';

// 云海·双阙。中央方台、两座侧台和六座桥共用这套几何，单位为米。
export function battlefield(count: number) {
  const [width, height] = [[66, 36], [70, 38], [74, 40], [80, 44], [90, 50]][count - 2];
  const half = height / 2;
  const span = Math.round(height * 0.15);
  const wing = half + span;
  const flank = (wing + width / 2) / 2;
  const lane = Math.round(height * 0.35);
  const bridgeHalf = 2.5;
  const bridges = [-lane, 0, lane];
  const gaps: Wall[] = [];
  const walls: Wall[] = [];
  const pads = [];
  const itemSpawns = [];
  for (const side of [-1, 1] as const) {
    // 玩家只能过桥，飞行中的神兵可以横穿云隙。
    let start = -half;
    for (const end of [...bridges.map((y) => y - bridgeHalf), half]) {
      gaps.push({ x: side < 0 ? -wing : half, y: start, w: span, h: end - start });
      start = end + 2 * bridgeHalf;
    }
    // 内墙朝中场反弹，外墙朝侧路反弹，两道墙交错留出斜穿通道。
    walls.push({ x: side < 0 ? -7.95 : 7.65, y: -3, w: 0.3, h: 6, gold: side < 0 ? 1 : -1 });
    for (const sign of [-1, 1]) {
      const y = sign * lane / 2;
      walls.push({ x: side * 12.4 - 0.35, y: y - 2.5, w: 0.7, h: 5, gold: side });
      walls.push({ x: flank * side - 1.6, y: y - 1.6, w: 3.2, h: 3.2 });
      pads.push({ x: side * (half - 4), y: sign * lane, r: 2.15 });
      itemSpawns.push([side * flank, sign * lane]);
    }
    itemSpawns.push([side * flank, 0]);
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
