import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { portalOpen } from '../src/battlefield.js';
import { arenaProjection, betweenTicks } from '../src/projection.js';

const tick = 1 / 60;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

function match(count = 2, hooks = {}) {
  const g = createGame({ random: () => .5, ...hooks });
  g.start(count, 'standard', 0);
  for (const p of g.players.slice(1)) p.aiThink = 1000;
  while (g.state === 'countdown') g.update(tick);
  const [p, q] = g.players;
  return { g, p, q, w: g.ownW(p), gates: g.map.portals };
}

// 两帧走过门槛，第一帧仍在门外。使用实际输入，保证传送点与触发半径对齐。
function approach(p, gate) {
  // 0.25 m takes two ticks even at the unarmed speed, or while charging.
  p.x = gate.x - gate.r - .25;
  p.y = gate.y;
}
function cross(g) {
  g.keys.d = true;
  g.update(tick);
  assert.equal(g.players[0].portalCd, 0);
  g.frame(tick * 1.5);
  g.keys.d = false;
}

test('月门和星门均可双向步入，玩家、手中神兵与插值镜头同帧抵达出口', () => {
  const view = { w: 1600, h: 900, touch: true };
  for (const count of [2, 4, 6]) {
    for (let i = 0; i < 4; i++) {
      const { g, p, w, gates } = match(count);
      const gate = gates[i], exit = gates[gate.to];
      assert.equal(exit.to, i);
      assert.equal(exit.pair, gate.pair);
      approach(p, gate);
      cross(g);
      close(g.dist(p, exit), 0);
      close(g.dist(w, exit), 0);
      close(Math.hypot(p.vx, p.vy), 0);
      assert.equal(p.portalLock, gate.to);
      assert.equal(p.portalPair, gate.pair);
      close(g.clock.lag, .5);
      const focus = betweenTicks(g, p, p.px, p.py);
      const v = arenaProjection(view, g, focus);
      close(v.X(exit.x), view.w / 2);
      close(v.Y(exit.y), view.h / 2);
    }
  }
});

test('冷却整三秒，冷却内折返或停在出口等待都不连传，离开再进才激活', () => {
  const { g, p, gates } = match();
  const gate = gates[0], exit = gates[gate.to];
  approach(p, gate);
  cross(g);
  close(p.portalCd, 3);
  close(p.portalFlash, .4);
  g.keys.s = true;
  g.step(.5);
  assert.equal(p.portalLock, null);
  assert.equal(p.portalFlash, 0);
  g.keys.s = false;
  g.keys.w = true;
  g.step(.5);
  g.keys.w = false;
  close(g.dist(p, exit), 0);
  for (let i = 0; i < 119; i++) g.update(tick);
  close(p.portalCd, tick);
  g.update(tick);
  assert.equal(p.portalCd, 0);
  g.step(4);
  close(g.dist(p, exit), 0);
  g.keys.s = true;
  g.step(.5);
  g.keys.s = false;
  g.keys.w = true;
  for (let i = 0; i < 30 && !p.portalCd; i++) g.update(tick);
  close(g.dist(p, gate), 0);
  close(p.portalCd, 3);
});

test('同一对门可供不同神将独立使用，暂停冻结冷却与闪光，新回合清空门锁', () => {
  const { g, p, q, gates } = match();
  approach(p, gates[2]);
  cross(g);
  approach(q, gates[3]);
  q.moveX = 1;
  g.step(2 * tick);
  close(g.dist(q, gates[2]), 0);
  close(q.portalCd, 3);
  close(p.portalCd, 3 - 2 * tick);
  g.pauseGame();
  g.step(5);
  close(q.portalCd, 3);
  close(p.portalFlash, .4 - 2 * tick);
  g.resumeGame();
  g.update(tick);
  close(q.portalCd, 3 - tick);
  g.beginRound();
  for (const player of g.players) {
    assert.equal(player.portalLock, null);
    assert.equal(player.portalCd, 0);
    assert.equal(player.portalFlash, 0);
  }
});

test('跨门后视野立即切到出口，原地对手隐藏，十五米外的对手仍不可见', () => {
  const { g, p, q, gates } = match(3);
  const gate = gates[0], exit = gates[gate.to], other = g.players[2];
  approach(p, gate);
  Object.assign(q, { x: gate.x, y: gate.y + 4 });
  Object.assign(other, { x: exit.x + 14.99, y: exit.y });
  assert.ok(g.visible(p, q) && !g.visible(p, other));
  cross(g);
  assert.ok(!g.visible(p, q) && g.visible(p, other));
  const snapshot = g.snapshot();
  assert.equal(snapshot.players[q.id].x, undefined);
  close(snapshot.players[other.id].x, other.x);
  other.x += .02;
  assert.equal(g.snapshot().players[other.id].x, undefined);
});

test('敌方在视野外传送不泄露位置、门状态、提示音或振动', () => {
  const feedback = [];
  const { g, p, q, gates } = match(2, {
    sound: id => feedback.push(id),
    haptic: strength => feedback.push(strength),
  });
  Object.assign(p, { x: 0, y: -20 });
  approach(q, gates[0]);
  q.moveX = 1;
  assert.ok(!g.visible(p, q));
  const feed = g.feed.map(f => f.s);
  feedback.length = 0;
  g.step(2 * tick);
  assert.ok(q.portalFlash > 0 && !g.visible(p, q));
  assert.deepEqual(g.snapshot().players[q.id], { id: q.id, char: q.char });
  assert.deepEqual(g.throwAlerts(p), []);
  assert.deepEqual(g.feed.map(f => f.s), feed);
  assert.deepEqual(feedback, []);
  assert.equal(p.portalCd, 0);
});

test('进门保持蓄力与瞄准方向，出手位置、预览和视野外告警均以出口为准', () => {
  const { g, p, q, w, gates } = match();
  const gate = gates[0], exit = gates[gate.to];
  approach(p, gate);
  Object.assign(q, { x: gate.x, y: gate.y + 4 });
  p.angle = -.7;
  g.primaryDown(p);
  g.step(.5);
  cross(g);
  close(p.charge.t, .5 + 2 * tick);
  close(p.charge.angle, -.7);
  close(g.dist(g.aimPath(p)[0], exit), 0);
  assert.deepEqual(g.throwAlerts(q), []);
  g.primaryUp(p);
  assert.equal(w.state, 'out');
  close(g.dist(w, exit), 0);
  close(Math.atan2(w.dy, w.dx), -.7);
  close(g.dist(g.throwAlerts(q)[0], exit), 0);
});

test('去程和回程神兵均留在原弹道上，跨门后可重新寻路接回', () => {
  for (const count of [2, 6]) for (const returning of [false, true]) {
    for (let i = 0; i < 4; i++) {
      const { g, p, w, gates } = match(count);
      approach(p, gates[i]);
      g.launch(p, 0, 1.5);
      if (returning) {
        g.step(.2);
        g.startReturn(w, true);
      }
      const before = { x: w.x, y: w.y };
      cross(g);
      assert.equal(w.state, returning ? 'return' : 'out');
      assert.ok(g.dist(before, w) <= 2 * tick * w.speed + 1e-6);
      assert.ok(g.dist(w, p) > 15);
      if (!returning) g.startReturn(w, true);
      for (let n = 0; n < 420 && w.state === 'return'; n++) g.update(tick);
      assert.equal(w.state, 'held');
      close(g.dist(w, p), 0);
    }
  }
});

test('缩圈按出口判定开放方向，不能传到圈外，仍可从圈外撤回圈内', () => {
  const { g, p, gates } = match();
  const inside = gates[0], outside = gates[inside.to];
  const radius = (Math.hypot(inside.x, inside.y) + Math.hypot(outside.x, outside.y)) / 2;
  Object.assign(g.zone, { radius, shrinkFrom: radius, shrinkStart: g.roundT, shrinking: true });
  assert.ok(!portalOpen(g.map, inside, g.zone) && portalOpen(g.map, outside, g.zone));
  approach(p, inside);
  cross(g);
  assert.ok(g.dist(p, inside) < inside.r);
  assert.equal(p.portalCd, 0);
  assert.equal(p.portalFlash, 0);
  approach(p, outside);
  cross(g);
  close(g.dist(p, inside), 0);
  close(p.portalCd, 3);
});

test('AI 在外圈寻路时会主动靠近捷径，传送后重新判断目标', () => {
  const { g, p, q, gates } = match();
  const gate = gates[1], exit = gates[gate.to];
  g.artifacts.length = 0;
  Object.assign(p, { x: 0, y: 30 });
  Object.assign(q, { x: gate.x - gate.r - 1, y: gate.y, aiThink: 0 });
  assert.ok(!g.visible(q, p));
  g.update(tick);
  assert.ok(q.moveX > 0, '入口在右，巡逻目的地在左');
  for (let i = 0; i < 60 && !q.portalCd; i++) g.update(tick);
  close(g.dist(q, exit), 0);
  assert.equal(q.aiMemory, null);
  g.update(tick);
  assert.ok(q.moveX > 0 && q.moveY < 0);
});
