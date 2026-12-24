import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatClock } from '../src/combat-clock.js';
import { createGame } from '../src/game.js';
import { drawArena } from '../src/arena.js';
import { arenaProjection, betweenTicks } from '../src/projection.js';
import { wrap } from '../src/world.js';

const tick = 1 / 60;
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);

test('命中停顿在当前帧生效，跨帧只消耗剩余的真实毫秒，长卡顿最多追六步', () => {
  const clock = new CombatClock();
  let ticks = 0;
  function simulate(dt) {
    assert.equal(dt, tick);
    if (++ticks === 1) clock.hold(.044);
  }
  clock.advance(2 * tick, simulate);
  assert.equal(ticks, 1);
  near(clock.hitPause, .044 - tick);
  assert.equal(clock.lag, 0);
  clock.advance(.043, simulate);
  assert.equal(ticks, 1);
  clock.advance(.001, simulate);
  assert.equal(ticks, 2);
  clock.advance(3, simulate);
  assert.equal(ticks, 8);
});

test('击杀曲线在不同帧率下消耗相同的战斗时间，正常恢复后无补帧', () => {
  for (const final of [false, true]) {
    let reference;
    for (const hz of [30, 60, 75, 90, 120, 144, 165, 240]) {
      const clock = new CombatClock();
      clock.knockout([{ x: 0, y: 0, char: 1, angle: 0, dir: 1, recall: false }], final);
      let ticks = 0;
      const second = () => {
        for (let i = 0; i < hz; i++) clock.advance(1 / hz, () => ticks++);
      };
      second();
      assert.equal(clock.finish, null);
      assert.equal(clock.speed, 1);
      assert.equal(ticks, final ? 38 : 48);
      reference ??= ticks - clock.lag;
      near(ticks - clock.lag, reference);
      second();
      near(ticks - clock.lag, reference + 60);
    }
  }
});

function practice(count) {
  const g = createGame({ random: () => .5 });
  g.start(count, 'standard', 0);
  for (const p of g.players) p.aiThink = 100;
  g.step(3.25);
  const images = [];
  const r = {
    w: 1600, h: 900, top: 0, left: 0, right: 1600, bottom: 900, textures: new Map(),
    image: (id, x, y, w, h, opt) => images.push({ id, x, y, w, h, opt }),
    paint() {}, rect() {}, line() {}, text() {},
  };
  function draw() {
    images.length = 0;
    drawArena(r, g);
    return [...images];
  }
  return { g, r, draw, p: g.players[0], q: g.players[1] };
}

test('120 Hz 的中间帧平滑通过地图接缝，人物居中，瞬移不用跨图插值', () => {
  const { g, r, p, draw } = practice(2);
  Object.assign(p, { x: g.map.width / 2 - .02, y: 0 });
  g.keys.d = true;
  g.frame(tick);
  assert.ok(p.x < 0);
  const snapshot = g.snapshot();
  g.frame(tick / 2);
  near(g.clock.lag, .5);
  const center = betweenTicks(g, p, p.px, p.py);
  near(wrap(p.x - center.x, g.map.width), g.C.moveSpeed / 120);
  const pos = arenaProjection(r, g, center);
  near(pos.X(center.x), r.w / 2);
  const ring = draw().find(i => i.id === 'arena:player');
  near(ring.x, r.w / 2);
  assert.equal(betweenTicks(g, p, p.x - 3.6, p.py), p);
  assert.deepEqual(g.snapshot(), snapshot);
});

test('高刷屏能看见两个逻辑帧之间的神兵，不改变真实碰撞坐标', () => {
  const { g, r, p, draw } = practice(2);
  Object.assign(p, { x: 0, y: 0 });
  g.launch(p, 0, 1.5);
  const w = g.ownW(p), { X } = arenaProjection(r, g);
  g.frame(tick);
  const state = w.x;
  const tip = () => draw().find(i => i.id === 'arena:weapon0').x;
  near(tip(), X(w.prevX));
  g.frame(tick / 2);
  near(tip(), X((w.prevX + w.x) / 2));
  near(w.x, state);
  g.frame(tick / 2);
  near(tip(), X(state));
});

test('击飞只取可见命中位置，重复致命伤仅播一次，战报倒计时等待慢放结束', () => {
  const { g, p, q, draw } = practice(2);
  Object.assign(p, { x: 0, y: 0 });
  Object.assign(q, { x: 6, y: 0, char: 2 });
  g.damage(0, 1, 5, '回程命中', 0, 1);
  g.damage(0, 1, 5, '飞行直击', 0, 1);
  g.frame(tick);
  assert.equal(g.roundWinner, 0);
  assert.equal(g.clock.finish.targets.length, 1);
  assert.equal(p.stats.kills, 1);
  near(g.clock.finish.targets[0].x, 6);
  const first = draw();
  assert.equal(first.filter(i => i.id === 'finish:回马一枪！').length, 1);
  const hit = first.find(i => i.id === 'mascot2');
  q.x = -30;
  for (let i = 0; i < 19; i++) g.frame(tick);
  const later = draw().find(i => i.id === 'mascot2');
  assert.ok(later.x > hit.x && later.y < hit.y);
  assert.equal(g.roundEndT, 4);
  for (let i = 0; i < 23; i++) g.frame(tick);
  assert.ok(g.roundEndT > 3.95);
  assert.equal(g.clock.finish, null);
  assert.ok(!draw().some(i => i.id === 'mascot2'));
});

test('金墙墙角、恰好到达射程端点和擦角时，分段预览与实战弹道一致', () => {
  for (const n of [2, 3, 6]) {
    const { g, p } = practice(n);
    const wall = g.map.structures.find(o => o.x > 0 && o.y < 0 && o.h > o.w);
    const t = n === 2 ? .779 : n === 3 ? 2.8 : 1.5;
    const angle = n === 3 ? 0 : -Math.PI / 4;
    const left = wall.x - g.C.weaponR, top = wall.y - g.C.weaponR;
    // 擦过左上角、恰在射程末端到达左壁、命中左上角。
    const x = left - (n === 3 ? g.chargeInfo(t).range * 1.125 : 6);
    const y = n === 3 ? wall.y + wall.h / 2 : top + 6 - (n === 2 ? .001 : 0);
    Object.assign(p, { char: 6, x, y, angle });
    g.primaryDown(p);
    p.charge.t = t;
    const path = g.aimPath(p);
    g.primaryUp(p);
    const w = g.ownW(p);
    for (let i = 0; i < 150 && w.state === 'out'; ++i) g.update(tick);
    assert.equal(w.state, 'parked');
    assert.equal(w.bounces, path.length - 2);
    near(path.at(-1).x, w.x);
    near(path.at(-1).y, w.y);
  }
});
