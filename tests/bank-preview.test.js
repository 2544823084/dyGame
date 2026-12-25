import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { drawArena } from '../src/arena.js';
import { arenaProjection } from '../src/projection.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
function match(char = 0) {
  const g = createGame({ random: () => .5 });
  g.start(2, 'standard', char);
  const [p, q] = g.players;
  q.aiThink = 100;
  g.step(3.3);
  Object.assign(p, { x: 0, y: 0, angle: .32 });
  const images = [], lines = [];
  const r = {
    w: 1948, h: 900, touch: true, textures: new Map(),
    paint() {}, rect() {}, text() {},
    image: (...args) => images.push(args),
    line: (...args) => lines.push(args),
  };
  function draw() {
    images.length = lines.length = 0;
    drawArena(r, g);
    return arenaProjection(r, g);
  }
  const all = key => images.filter(([id]) => id === key);
  return { g, p, q, draw, all, lines };
}

// From the open east lane, reflect off the upright divider first and then
// the long crossbar. Both outgoing segments are long enough for arrows.
function aimTwoBanks(g, shooter) {
  const wall = g.map.structures.find(w => w.x > 0 && w.x < g.map.bank && w.h > w.w);
  Object.assign(shooter, {
    x: wall.x - 3 * g.map.scale,
    y: wall.y + wall.h / 2 - 1.5 * g.map.scale,
    angle: -Math.PI / 4,
  });
  g.primaryDown(shooter);
  shooter.charge.t = g.C.fullCharge;
}

test('多次反弹逐点标出金墙碰撞位置，折线箭头按投影后的方向指向下一段', () => {
  const { g, p, draw, all } = match();
  aimTwoBanks(g, p);
  const path = g.aimPath(p);
  assert.equal(path.filter(a => a.bounce).length, 2);
  const before = g.snapshot();
  const v = draw();
  assert.deepEqual(g.snapshot(), before);
  const marks = all('arena:bank'), arrows = all('arena:bank-arrow');
  assert.equal(marks.length, 2);
  for (let i = 0; i < marks.length; i++) {
    const a = path[i + 1], b = path[i + 2];
    close(marks[i][1], v.X(a.x));
    close(marks[i][2], v.Y(a.y));
    const angle = Math.atan2((b.y - a.y) * v.zy, (b.x - a.x) * v.z);
    assert.ok(arrows.some(arrow => Math.abs(arrow[5].rotation - angle) < 1e-6));
  }
  p.charge.cancel = true;
  draw();
  assert.equal(all('arena:bank').length + all('arena:bank-arrow').length, 0);
});

test('移动墙使用预测接触点，纵向越界后金墙仍在正确一侧', () => {
  const { g, p, draw, all } = match();
  const { movers, structures, height, wing, scale } = g.map;
  const rail = movers.find(m => m.homeX > 0);
  const outer = structures.find(s => s.x > wing);
  // Approach the long face from outside the rail after crossing the top edge.
  const sx = outer.x + outer.w + 3 * scale, sy = -height / 2 + .1;
  const across = Math.atan2(outer.y + outer.h - 3 * scale - height - sy, outer.x + outer.w - sx);
  for (const [x, y, angle, moving] of [
    [rail.x + rail.w + g.C.weaponR + .1, rail.y - 8, Math.PI / 2, true],
    [sx, sy, across, false],
  ]) {
    Object.assign(p, { x, y, angle });
    g.primaryDown(p);
    p.charge.t = g.C.fullCharge;
    const [hit] = g.aimPath(p).filter(a => a.bounce);
    assert.equal(!!hit.moving, moving);
    if (moving) assert.ok(hit.x > rail.x + rail.w + g.C.weaponR);
    else assert.ok(hit.y < -height / 2);
    const v = draw();
    const [, sx, sy] = all(moving ? 'arena:bank-moving' : 'arena:bank')[0];
    close(sx, v.X(hit.x));
    close(sy, v.Y(hit.y));
    g.cancelCharge(p);
  }
});

test('哪吒弧线不误标拐点，精简动效保持静止的方向指引', () => {
  const { g, p, draw, all } = match(1);
  g.reducedShake = true;
  g.trySkill(p);
  g.primaryDown(p);
  Object.assign(p.charge, { angle: Math.PI / 2, t: .2 });
  const path = g.aimPath(p);
  assert.ok(path.length > 3 && path.at(-1).x > 0 && !path.some(point => point.bounce));
  draw();
  assert.equal(all('arena:bank').length + all('arena:bank-arrow').length, 0);
  Object.assign(p, { x: 14 * g.map.scale, y: -8 * g.map.scale });
  Object.assign(p.charge, { angle: .45, t: g.C.fullCharge });
  draw();
  assert.equal(all('arena:bank').length, 1);
  const arrows = all('arena:bank-arrow');
  assert.ok(arrows.length);
  g.step(.08);
  draw();
  assert.deepEqual(all('arena:bank-arrow'), arrows);
});

test('视野外对手蓄力时，即使开着天眼也不显示反弹指引', () => {
  const { g, p, q, draw, all } = match(2);
  aimTwoBanks(g, q);
  Object.assign(p, { x: q.x - 16, y: q.y });
  g.trySkill(p);
  draw();
  assert.equal(all('arena:bank').length + all('arena:bank-arrow').length, 0);
  g.observerId = q.id;
  draw();
  assert.equal(all('arena:bank').length, 2);
});

test('满蓄力反弹保留强力尾迹，颜色区别于直击和召回', () => {
  const { g, p, draw, lines } = match();
  const w = g.ownW(p);
  function trail(width) {
    const v = draw();
    return lines.findLast(line => Math.abs(line[4] - width * v.spriteScale) < 1e-6)[5];
  }
  const wall = g.map.structures.find(w => w.x > 0 && w.x < g.map.bank && w.h > w.w);
  Object.assign(p, { x: wall.x - 10, y: wall.y + wall.h / 2 });
  g.launch(p, 0, g.C.fullCharge);
  g.step(.15);
  const direct = trail(24);
  g.step(.15);
  assert.equal(w.bounces, 1);
  const bank = trail(24);
  g.startReturn(w, true);
  g.step(.05);
  assert.equal(w.state, 'return');
  assert.equal(new Set([direct, bank, trail(16)]).size, 3);
});
