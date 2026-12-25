import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, THUNDER_RANGE } from '../src/game.js';
import { offset, wrap, wrapPoint } from '../src/world.js';

const dt = 1 / 60;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

function duel(char = 0, count = 2) {
  const g = createGame({ random: () => 0.5 });
  g.start(count, 'standard', char);
  for (const p of g.players.slice(1)) p.aiThink = 1000;
  while (g.state === 'countdown') g.update(dt);
  const [p, q, r] = g.players;
  return { g, p, q, r, w: g.ownW(p), X: g.map.width / 2, Y: g.map.height / 2 };
}

test('任意方向跨过外圈陆地接缝后移速不跳变，角落可连续穿越多周', () => {
  for (const [key, axis, sign] of [['a', 'x', -1], ['d', 'x', 1], ['w', 'y', -1], ['s', 'y', 1]]) {
    const { g, p, X, Y } = duel();
    const half = axis === 'x' ? X : Y;
    p[axis] = sign * (half - 0.01);
    g.keys[key] = true;
    g.update(dt);
    close(p[axis], sign * (-half - 0.01 + g.C.moveSpeed * dt));
    close(p['v' + axis], sign * g.C.moveSpeed);
  }
  const { g, p, X, Y } = duel();
  Object.assign(p, { x: X - 1, y: Y - 1 });
  const start = { x: p.x, y: p.y };
  g.tryDodge(p, Math.PI / 4);
  g.step(0.2);
  assert.ok(p.x < 0 && p.y < 0);
  close(g.dist(p, start), 3.6);
  assert.deepEqual(g.safePoint(9 * X, -7 * Y), { x: -X, y: -Y });
  assert.equal(wrap(X, 2 * X), -X);
  close(g.dist(p, { x: p.x + 8 * X, y: p.y - 6 * Y }), 0);
});

test('跨缝视野、投掷警报和 AI 使用最近的对手副本，不向相反方向追击', () => {
  const { g, p, q, r, X, Y } = duel(0, 3);
  Object.assign(p, { x: X - 3, y: Y - 4 });
  Object.assign(q, { x: -X + 6, y: -Y + 8 });
  Object.assign(r, { x: -X + 6.01, y: -Y + 8 });
  close(g.dist(p, q), 15);
  assert.equal(g.nearestEnemy(p), q);
  assert.ok(!g.visible(p, r));
  assert.equal(g.snapshot().players[r.id].x, undefined);
  g.launch(p, 0, 1.5);
  assert.deepEqual(g.throwAlerts(q), []);
  assert.equal(g.throwAlerts(r)[0].x, p.x);
  Object.assign(q, { x: -X + 3, y: p.y, aiThink: 0 });
  Object.assign(r, { x: 0, y: 0 });
  g.update(dt);
  assert.ok(q.moveX < 0 && q.vx < 0);
  assert.ok(offset(q, q.aiMemory, g.map).x < 0);
});

test('贴身挤开、近战和击退可跨缝，隔着半张地图不会误伤', () => {
  const { g, p, q, r, X } = duel(0, 3);
  Object.assign(p, { x: X - 0.1, y: 0, angle: 0 });
  Object.assign(q, { x: -X + 0.1, y: 0, char: 1 });
  Object.assign(r, { x: 0, y: 0 });
  g.update(dt);
  close(g.dist(p, q), 0.8);
  g.tryMelee(p);
  g.step(0.3);
  assert.equal(q.hp, q.maxHp - 3);
  assert.equal(r.hp, r.maxHp);
  close(g.dist(p, q), 2.8);
  q.x = X - 1;
  g.damage(p.id, q.id, 1, '飞行直击', 0, 2);
  g.update(dt);
  assert.ok(q.x < -X + 2);
});

test('斜跨四角的瞄准线保持连续，真实神兵只命中近端目标并按原路回收', () => {
  const { g, p, q, r, w, X, Y } = duel(0, 3);
  // The opposite diagonal now passes through the northwestern moving wall.
  Object.assign(p, { x: X - 3, y: -Y + 3, angle: -Math.PI / 4 });
  Object.assign(q, { x: -X + 3, y: Y - 3 });
  Object.assign(r, { x: 0, y: 0 });
  g.primaryDown(p);
  p.charge.t = 1.5;
  const [start, end] = g.aimPath(p);
  assert.ok(end.x > X && end.y < -Y);
  close(Math.hypot(end.x - start.x, end.y - start.y), g.C.fullThrowRange);
  g.primaryUp(p);
  for (let i = 0; i < 100 && w.state === 'out'; i++) g.update(dt);
  assert.equal(w.state, 'parked');
  close(g.dist(w, wrapPoint(end, g.map)), 0);
  assert.ok(w.x < 0 && w.y > 0);
  assert.equal(q.hp, q.maxHp - 3);
  g.primaryDown(p);
  assert.equal(w.state, 'return');
  g.step(1.4);
  assert.equal(w.state, 'held');
  assert.equal(q.hp, q.maxHp - 4);
  assert.equal(r.hp, r.maxHp);
});

test('两把对飞的神兵在接缝互撞，地图中央的飞兵不会被牵连', () => {
  const { g, p, q, r, X } = duel(0, 3);
  Object.assign(p, { x: X - 2, y: 0 });
  Object.assign(q, { x: -X + 2, y: 0 });
  Object.assign(r, { x: -2, y: 0 });
  g.launch(p, 0, 1.5);
  g.launch(q, Math.PI, 1.5);
  g.launch(r, 0, 1.5);
  g.step(0.14);
  assert.equal(g.ownW(p).state, 'knocked');
  assert.equal(g.ownW(q).state, 'knocked');
  assert.equal(g.ownW(r).state, 'out');
});

test('穿越纵向接缝后仍按金墙真实法线反弹，预览拐点与实战吻合', () => {
  const { g, p, w, Y } = duel();
  const wall = g.map.walls.find(o => o.gold && o.h > o.w && o.x > 15 && o.y < 0);
  const x = wall.x + wall.w + g.C.weaponR, y = wall.y + 0.8;
  Object.assign(p, { x: x + 4, y: Y - 0.3 });
  p.angle = Math.atan2(y + g.map.height - p.y, x - p.x);
  g.primaryDown(p);
  p.charge.t = 1.5;
  const path = g.aimPath(p);
  assert.equal(path.length, 3);
  assert.ok(path[1].y > Y && path[2].x > path[1].x);
  g.primaryUp(p);
  g.step(1.5);
  assert.equal(w.bounces, 1);
  assert.ok(w.lastBounce.y < 0);
  close(g.dist(w.lastBounce, path[1]), 0);
  assert.equal(w.state, 'parked');
  g.primaryDown(p);
  assert.equal(w.state, 'return');
  g.step(1.5);
  assert.equal(w.state, 'held');
});

test('站在掩体内部可以正常发射、接回，移动到背面则绕墙回收', () => {
  const { g, p, w } = duel();
  const wall = g.map.structures.find(o => o.x > 0 && o.y < 0 && o.h > o.w);
  Object.assign(p, { x: wall.x + wall.w / 2, y: wall.y + wall.h / 2 });
  g.launch(p, 0, 1.5);
  g.step(0.3);
  assert.ok(w.x > wall.x + wall.w && w.state === 'out');
  g.startReturn(w, true);
  g.step(0.4);
  assert.equal(w.state, 'held');
  g.launch(p, Math.PI, 1.5);
  g.step(0.3);
  p.x = wall.x + wall.w + 2;
  g.startReturn(w, true);
  g.update(dt);
  assert.ok(w.path.length > 0);
  for (let i = 0; i < 120 && w.state === 'return'; i++) {
    assert.ok(!g.blocked(w.x, w.y, g.C.weaponR, true));
    g.update(dt);
  }
  assert.equal(w.state, 'held');
});

test('收兵人刚好贴住掩体边缘时，浮点误差不应让神兵卡墙', () => {
  const { g, p, w } = duel();
  const [rock] = g.map.walls.filter(o => !o.gold && o.x < 0).sort((a, b) => a.w - b.w);
  Object.assign(p, { x: rock.x, y: rock.y + rock.h / 2 });
  g.launch(p, Math.PI, 1.5);
  g.step(0.4);
  p.x += rock.w + g.C.weaponR;
  g.startReturn(w, true);
  g.step(1);
  assert.equal(w.state, 'held');
});

test('收缩后穿越接缝不会清空圈外累计时间', () => {
  const { g, p, X } = duel();
  Object.assign(g.zone, { radius: 5, duel: true, shrinking: true });
  Object.assign(p, { x: X - 2.5, y: 0 });
  g.keys.d = true;
  g.step(1.1);
  assert.ok(p.x < 0);
  assert.equal(p.hp, p.maxHp - 1);
  close(p.outside, 0.1);
});

test('跨缝投放落雷、雷印，在外圈拾取法宝及本命神兵', () => {
  const { g, p, q, w, X, Y } = duel(3);
  Object.assign(p, { x: X - 2, y: Y - 0.5, angle: 0 });
  Object.assign(q, { x: -X + 1, y: -Y + 0.5 });
  const target = g.thunderTarget(p, { x: -X + 13, y: p.y });
  close(target.x, -X - 2 + THUNDER_RANGE);
  g.trySkill(p, { x: X - 0.5, y: p.y });
  g.addZone(p.id, X + 1, p.y);
  g.step(0.4);
  close(q.slow, 0.25);
  g.step(0.5);
  close(q.slow, 0.4);
  g.artifacts.push({ x: p.x, y: -Y + 0.2, type: '芭蕉扇', name: '芭蕉扇' });
  g.tryPickup(p);
  assert.equal(p.artifact, '芭蕉扇');
  const d = g.dist(p, q);
  g.tryArtifact(p);
  close(g.dist(p, q), d + 3);
  g.dropWeapon(w, p.x, -Y + 0.2);
  w.dx = w.dy = 0;
  g.step(0.6);
  g.tryPickup(p);
  assert.equal(w.state, 'held');
});

test('分身、狐影和幻兵均能跨缝，照妖镜按环绕距离判定', () => {
  const { g, p, q, X, Y } = duel();
  Object.assign(p, { x: X - 0.5, y: Y - 0.2, angle: 0 });
  Object.assign(q, { x: -X + 4, y: -Y + 1, char: 5, angle: 0 });
  g.trySkill(p);
  g.trySkill(q);
  assert.ok(p.clones.some(c => c.y < 0));
  g.launch(p, 0, 1.5);
  // Sample after crossing the seam and before hitting the fox decoy.
  g.step(3 / g.ownW(p).speed);
  assert.ok(g.phantoms.length === 2 && g.phantoms.every(s => s.x < 0));
  q.artifact = '照妖镜';
  g.tryArtifact(q);
  assert.equal(g.phantoms.length, 0);
  assert.equal(p.clones.length, 0);
  g.step(0.22);
  assert.equal(q.clones.length, 1);
  assert.equal(g.ownW(p).state, 'parked');
  g.primaryDown(p);
  assert.equal(g.ownW(p).state, 'return');
});
