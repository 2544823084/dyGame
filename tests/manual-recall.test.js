import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame } from '../src/game.js';

function practice(count = 2, char = 0) {
  const pulses = [];
  const g = createGame({ random: () => .5, haptic: s => pulses.push(s) });
  g.start(count, 'standard', char);
  const [p, q] = g.players;
  for (const other of g.players.slice(1)) other.aiThink = 1000;
  while (g.state === 'countdown') g.update(1 / 60);
  const w = g.ownW(p);
  return { g, p, q, w, pulses };
}

test('停驻没有超时，走过、拾取和恢复游戏都不能自动接回，再按一次才回手', () => {
  const { g, p, q, w } = practice();
  g.launch(p, 0, 0);
  g.step(1);
  assert.equal(w.state, 'parked');
  const point = { x: w.x, y: w.y };
  Object.assign(q, point);
  g.step(1);
  assert.equal(q.hp, q.maxHp);
  g.tryPickup(q);
  assert.equal(q.detain, null);
  q.y = -20;
  g.keys.d = true;
  g.step(1.5);
  g.keys.d = false;
  assert.ok(p.x > w.x);
  Object.assign(p, point);
  g.tryPickup(p);
  g.startReturn(w, false);
  g.step(9);
  assert.ok(w.stable >= 11);
  assert.deepEqual([w.state, w.x, w.y, w.speed, p.events.recall], ['parked', point.x, point.y, 0, -Infinity]);
  g.pauseGame();
  g.startReturn(w, true);
  g.resumeGame();
  assert.equal(w.state, 'parked');
  g.primaryDown(p);
  assert.equal(w.state, 'return');
  g.step(.1);
  assert.equal(w.state, 'held');
  g.primaryDown(p);
  g.primaryUp(p);
  assert.equal(w.state, 'out');
});

test('故意投偏后横移，预览随站位变化，回程命中且不泄露路径给对手', () => {
  const { g, p, q, w, pulses } = practice();
  Object.assign(p, { x: -12, y: -3 });
  Object.assign(q, { x: .5, y: 4.62 });
  g.launch(p, 0, g.C.fullCharge);
  g.step(1.1);
  assert.equal(q.hp, q.maxHp);
  assert.equal(w.state, 'parked');
  const first = g.recallPath(w);
  assert.ok(Math.abs(w.x - (p.x + g.C.fullThrowRange)) < 1e-6);
  assert.deepEqual(first, [{ x: w.x, y: -3 }, { x: -12, y: -3 }]);
  g.keys.s = true;
  g.step(1);
  g.keys.s = false;
  const path = g.recallPath(w);
  assert.equal(path[0].y, first[0].y);
  assert.equal(path.at(-1).y, p.y);
  assert.ok(Math.abs(p.y - (-3 + g.C.unarmedSpeed)) < 1e-6);
  g.observerId = q.id;
  assert.deepEqual(g.recallPath(w), []);
  assert.deepEqual(g.snapshot().weapons[p.id], { owner: p.id });
  g.observerId = p.id;
  g.primaryDown(p);
  g.step(1);
  assert.equal(q.hp, q.maxHp - 1);
  assert.equal(q.deathCause, '回程命中');
  assert.equal(w.state, 'held');
  assert.deepEqual(pulses, ['medium', 'light', 'light', 'light']);
});

test('预览使用与回程相同的绕墙拐点，不改变地面武器状态', () => {
  const { g, p, w } = practice(4);
  const k = g.map.scale;
  Object.assign(p, { x: 17.5 * k, y: -11 * k });
  g.launch(p, Math.atan2(-5 * k + g.C.weaponR, 4.5 * k), g.C.fullCharge);
  g.step(1.3);
  assert.equal(w.state, 'parked');
  const before = structuredClone(w);
  const route = g.recallPath(w);
  assert.deepEqual(w, before);
  assert.ok(route.length >= 3);
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i];
    assert.ok(g.clearLine(a.x, a.y, b.x, b.y));
  }
  g.primaryDown(p);
  g.update(1 / 60);
  assert.deepEqual(w.path, route.slice(1, -1));
  g.step(2);
  assert.equal(w.state, 'held');
});

test('弹反命中后停驻，武器主人必须主动召回', () => {
  const { g, p, q, pulses } = practice();
  q.y = 6;
  g.launch(q, Math.PI / 2, 1);
  g.tryMelee(p);
  const w = g.ownW(q);
  g.step(.5);
  assert.equal(w.state, 'parked');
  assert.equal(q.hp, q.maxHp - 2);
  assert.equal(q.deathCause, '弹反命中');
  assert.equal(pulses.at(-1), 'medium');
  assert.equal(q.events.recall, -Infinity);
  g.primaryDown(q);
  assert.equal(w.state, 'return');
  g.step(.25);
  assert.ok(g.isArmed(q));
});

test('电脑对手可以主动召回，冻结其决策时武器仍留在场内', () => {
  const { g, q } = practice();
  g.launch(q, 0, 0);
  const w = g.ownW(q);
  g.step(3);
  assert.equal(w.state, 'parked');
  assert.equal(q.events.recall, -Infinity);
  q.aiThink = 0;
  g.update(1 / 60);
  assert.equal(w.state, 'return');
  assert.equal(q.events.recall, g.roundT);
  g.step(.6);
  assert.equal(w.state, 'held');
});

test('普通、借墙和满蓄力命中的停顿与震感分级，精简模式跳过停顿', () => {
  for (const [amount, duration, strength] of [[1,.032,'light'], [2,.05,'medium'], [3,.068,'heavy']]) {
    const { g, p, q, pulses } = practice();
    q.y = 4;
    g.damage(p.id, q.id, amount, '借墙命中', Math.PI / 3);
    g.frame(1 / 60);
    assert.equal(q.hitPower, amount);
    assert.equal(q.hitAngle, Math.PI / 3);
    assert.equal(g.hitPause, duration);
    assert.deepEqual(pulses, [strength]);
    g.reducedShake = true;
    g.damage(p.id, q.id, 1, '回程命中');
    g.frame(1 / 60);
    assert.equal(g.hitPause, 0);
  }
});

test('前 3 回合轮换三岛，2–6 人每个开局都能相向接战，法宝远离出生点', () => {
  for (let n = 2; n <= 6; n++) {
    const { g } = practice(n);
    const openings = new Set();
    for (let round = 1; round <= 3; round++) {
      if (round > 1) {
        g.beginRound();
        while (g.state === 'countdown') g.update(1 / 60);
      }
      const [p, q] = g.players;
      openings.add(Math.sign(p.x));
      assert.equal(g.dist(p, q), 20);
      assert.equal(g.visible(p, q), false);
      for (const a of g.players) {
        assert.ok(!g.blocked(a.x, a.y, .5, true));
        assert.ok(g.artifacts.every(b => g.dist(a, b) > g.C.interact));
        assert.ok(g.players.every(b => a === b || g.dist(a, b) >= 20));
      }
      q.aiThink = 0;
      g.step(.75);
      assert.ok(g.visible(p, q), '无输入时，开局仍有同岛对手接近');
    }
    assert.equal(openings.size, 3);
  }
});
