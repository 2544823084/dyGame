import { test } from 'node:test';
import assert from 'node:assert/strict';
import { battlefield, railX, railTime } from '../src/battlefield.js';
import { createGame } from '../src/game.js';

const tick = 1 / 60;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

function match(t = 0, n = 4, random = () => .5) {
  const g = createGame({ random });
  g.start(n, 'standard', 0);
  for (const p of g.players) p.aiThink = 1000;
  while (g.state === 'countdown') g.update(tick);
  g.step(t);
  const [p, q] = g.players;
  const rail = g.map.movers.find(m => m.homeX > 0);
  return { g, p, q, rail, w: g.ownW(p) };
}

test('五种地图的反弹墙和轨道全程避开出生点、道具、风阵、桥面和门口', () => {
  for (let count = 2; count <= 6; count++) {
    const map = battlefield(count);
    assert.equal(map.structures.length, 6);
    assert.equal(map.movers.length, 2);
    assert.equal(map.scenery.length, 4);
    assert.equal(map.walls.length, 12);
    for (const o of [...map.structures, ...map.movers]) {
      assert.ok(Math.min(o.w, o.h) >= 1.85 * map.scale);
      assert.ok(o.gold && Math.max(o.w,o.h) >= 11 * map.scale);
    }
    const rails = map.movers.map(m => ({...m, x: m.homeX - m.travel, w: m.w + 2 * m.travel}));
    const places = [...map.pads, ...map.portals,
      ...[...map.spawns, ...map.itemSpawns].map(([x,y]) => ({x, y, r: .5}))];
    const obstacles = [...map.structures, ...rails, ...map.scenery];
    for (const o of obstacles) {
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      assert.ok(Math.hypot(Math.max(0, Math.abs(cx) - o.w / 2),
        Math.max(0, Math.abs(cy) - o.h / 2)) >= 12, '中央广场半径 12 米内保留空地');
      assert.ok(obstacles.some(m => Math.abs(m.x + o.x + o.w) < 1e-6 &&
        Math.abs(m.y + o.y + o.h) < 1e-6 && m.w === o.w && m.h === o.h),
        '墙体、轨道和树木关于原点旋转对称');
      for (const p of places) {
        const dx = Math.max(0, Math.abs(cx - p.x) - o.w / 2);
        const dy = Math.max(0, Math.abs(cy - p.y) - o.h / 2);
        assert.ok(Math.hypot(dx, dy) >= p.r, JSON.stringify({o, p}));
      }
      if (Math.abs(cx) + o.w / 2 <= map.bank || Math.abs(cx) - o.w / 2 >= map.wing) continue;
      for (const y of map.bridges) assert.ok(Math.abs(cy - y) >= o.h / 2 + map.bridgeHalf);
    }
    for (const t of [0, railTime / 2, railTime, railTime * 1.9]) {
      const [a, b] = map.movers;
      close(railX(a, t) + railX(b, t) + a.w, 0);
    }
  }
});

// The two half-courts are rotational copies. Shoot around the tip of
// each divider, with the receiver hidden from a straight throw.
function cross({g, p, q}, side = 1) {
  const k = g.map.scale;
  Object.assign(p, {x: side * 17.5 * k, y: -side * 11 * k});
  Object.assign(q, {x: side * 26.5 * k, y: -side * 11 * k});
  return Math.atan2(-side * (5 * k - g.C.weaponR), side * 4.5 * k);
}

function shoot({g, p}, angle, charge = 1.5) {
  p.angle = angle;
  g.primaryDown(p);
  p.charge.t = charge;
  const points = g.aimPath(p);
  g.primaryUp(p);
  return points;
}

function checkEnd({g, w}, path) {
  for (let i = 0; i < 145 && w.state === 'out'; i++) g.update(tick);
  assert.equal(w.state, 'parked');
  assert.equal(w.bounces, path.filter(p => p.bounce).length);
  close(g.dist(w, path.at(-1)), 0);
}

test('桥头直投被挡，两翼均可绕过竖墙，五种人数下均能命中并手动接回', () => {
  for (let n = 2; n <= 6; n++) {
    for (const sign of [0, -1, 1]) {
      const m = match(0, n);
      const angle = cross(m, sign || 1);
      const {g, p, q, w} = m;
      assert.equal(g.clearLine(p.x, p.y, q.x, q.y), false);
      const path = shoot(m, sign ? angle : 0);
      assert.ok(path[1].bounce && !path[1].moving);
      checkEnd(m, path);
      assert.equal(q.hp, sign ? 2 : 5);
      if (sign) {
        assert.equal(q.deathCause, '借墙命中');
        assert.ok(g.floaters.some(f => f.text === '借墙 −3'));
      }
      g.primaryDown(p);
      assert.equal(w.state, 'return');
      g.step(2);
      assert.equal(w.state, 'held');
    }
  }
});

test('普通蓄力借墙命中扣 2 点，满蓄扣 3 点，单次去程不重复伤害同一人', () => {
  for (const [charge, damage] of [[.65, 2], [.78, 3]]) {
    const m = match();
    const path = shoot(m, cross(m), charge);
    checkEnd(m, path);
    assert.equal(m.p.stats.damage, damage);
    assert.equal(m.p.stats.hits, 1);
    assert.equal(m.q.hp, 5 - damage);
  }
});

test('横竖墙两侧都反弹，深色短端截停，角色可越过', () => {
  for (const vertical of [false, true]) for (const side of [-1, 1]) {
    for (const cap of [false, true]) {
      const m = match();
      const {p, g, w} = m;
      const wall = g.map.structures.find(o => o.x > 0 && o.x < g.map.bank && (o.h > o.w) === vertical);
      const dx = vertical !== cap ? side : 0, dy = dx ? 0 : side;
      p.x = wall.x + wall.w / 2 + dx * (wall.w / 2 + .85);
      p.y = wall.y + wall.h / 2 + dy * (wall.h / 2 + .85);
      const path = shoot(m, Math.atan2(-dy, -dx));
      g.step(.05);
      assert.equal(w.bounces, cap ? 0 : 1);
      assert.equal(w.state, cap ? 'parked' : 'out');
      assert.equal(!!path[1].bounce, !cap);
      if (cap) continue;
      assert.ok(w.dx * dx + w.dy * dy > .99);
      g.keys[dx ? (dx > 0 ? 'a' : 'd') : (dy > 0 ? 'w' : 's')] = true;
      g.step(.9);
      assert.ok((p.x - wall.x - wall.w / 2) * dx + (p.y - wall.y - wall.h / 2) * dy < 0);
    }
  }
});

test('广场横纵方向和三条桥路保留直线射界，宽阔地带可以不借墙交战', () => {
  for (let n = 2; n <= 6; n++) {
    const {g} = match(0, n);
    for (const wall of g.map.walls) {
      const travel = wall.travel ?? 0;
      const x = 'homeX' in wall ? wall.homeX : wall.x;
      assert.ok(x - travel > 3 || x + wall.w + travel < -3);
      for (const y of g.map.bridges) {
        assert.ok(wall.y + wall.h < y - g.C.weaponR || wall.y > y + g.C.weaponR);
      }
    }
    assert.ok(g.clearLine(0, -12, 0, 12));
    assert.ok(g.clearLine(-12, 0, 12, 0));
  }
});

test('同一斜投，移动墙未到位时飞出空隙，到位后与固定墙配合连续反弹命中', () => {
  for (const time of [2.4, 5.6]) {
    const m = match(time);
    const k = m.g.map.scale;
    Object.assign(m.p, {x: 47.25 * k, y: 22 * k});
    Object.assign(m.q, {x: 49.4 * k, y: 12.2 * k});
    const path = shoot(m, Math.atan2(4.5 * k - m.g.C.weaponR, .95 * k));
    if (time === 2.4) {
      assert.equal(path.length, 4);
      assert.ok(path[1].moving && path[2].bounce && !path[2].moving);
      m.g.step(.7);
      close(m.w.speed, m.g.C.fullThrowSpeed * m.g.C.reflectionSpeed ** 2);
    } else assert.equal(path.length, 2);
    checkEnd(m, path);
    assert.equal(m.q.hp, time === 2.4 ? 2 : 5);
    assert.equal(m.p.stats.hits, time === 2.4 ? 1 : 0);
  }
});

test('移动墙驶入、折返后的预判与真实弹道一致', () => {
  for (const [time, contactX, tangent] of [[0, 49.12, .62], [5.55, 47, 1.35]]) {
    const m = match(time);
    const {g, p, rail} = m;
    const k = g.map.scale;
    Object.assign(p, {x: (contactX - tangent) * k, y: 22 * k});
    const dy = rail.y - g.C.weaponR - p.y;
    if (!time) assert.ok(g.clearLine(p.x, p.y, contactX * k, rail.y - g.C.weaponR));
    else assert.ok(railX(rail, time) > railX(rail, (2 - rail.phase) * railTime));
    const path = shoot(m, Math.atan2(dy, tangent * k));
    close(path[1].x, contactX * k);
    close(path[1].y, rail.y - g.C.weaponR - .015);
    assert.ok(path[1].moving && path[2].bounce);
    checkEnd(m, path);
  }
});

test('满蓄力绕过掩体后手动召回，去程 3 点和回程 1 点分开计伤', () => {
  // On the larger map the return path takes the same side of the divider.
  const m = match(4, 6);
  checkEnd(m, shoot(m, cross(m)));
  assert.equal(m.q.hp, 2);
  m.g.primaryDown(m.p);
  m.g.step(2);
  assert.equal(m.w.state, 'held');
  assert.equal(m.q.hp, 1);
  assert.equal(m.q.deathCause, '回程命中');
});

test('AI 只对可见的墙后对手借墙投掷，出手前若对手离开视野则放弃跟踪', () => {
  for (const leave of [false, true]) {
    const m = match(0, 4, () => 0);
    const {g, p, q} = m;
    cross(m);
    q.aiThink = 0;
    q.char = 0;
    g.update(tick);
    assert.ok(q.charge && Math.abs(Math.sin(q.charge.angle)) > .5);
    const before = q.charge.angle;
    if (leave) {
      const seen = {x: p.x, y: p.y};
      p.x = -30;
      p.y = 20;
      g.update(tick);
      close(q.aiMemory.x, seen.x);
      close(q.aiMemory.y, seen.y);
      close(q.charge.angle, Math.PI);
    } else close(q.charge.angle, before);
    // Check the first throw before the faster bot closes in for melee.
    g.step(1.6);
    assert.equal(p.hp, leave ? 5 : 2);
    assert.equal(q.stats.throws, leave ? 0 : 1);
  }
});

test('回收时移动墙追上神兵，神兵沿墙绕过，暂停期间机关冻结', () => {
  const {g, p, w} = match(0, 2);
  const wall = g.map.movers[0];
  Object.assign(p, {x: wall.x + .35, y: wall.y + wall.h / 2});
  g.launch(p, 0, 1.5);
  g.keys.a = true;
  g.step(40 * tick);
  g.keys.a = false;
  assert.ok(w.x > wall.x + wall.w && p.x < wall.x);
  g.startReturn(w, true);
  const start = wall.x;
  g.pauseGame();
  g.frame(.25);
  close(wall.x, start);
  g.resumeGame();
  for (let i = 0; i < 120 && w.state === 'return'; i++) {
    g.update(tick);
    assert.ok(w.x < wall.x || w.x > wall.x + wall.w || w.y < wall.y || w.y > wall.y + wall.h);
  }
  assert.notEqual(wall.x, start);
  assert.equal(w.state, 'held');
});

test('从移动墙边沿向外投出，墙先离开再折返，仍可用端头截住神兵', () => {
  const m = match(143 * tick, 2);
  const wall = m.rail;
  Object.assign(m.p, {x: wall.x - .18, y: wall.y + wall.h / 2});
  const path = shoot(m, Math.PI / 2);
  checkEnd(m, path);
  assert.equal(m.w.bounces, 0);
  assert.ok(m.w.distance < wall.h / 2 + m.g.C.weaponR);
});
