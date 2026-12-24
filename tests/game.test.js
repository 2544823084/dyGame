import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { arenaProjection } from '../src/projection.js';

const dt = 1 / 60;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

// 保留对手的碰撞和受击判定，固定其决策，以便逐帧复现每种招式。
function practice(count = 2, char = 0, options = {}) {
  const g = createGame({ random: () => 0.5, ...options });
  g.start(count, 'standard', char);
  for (const p of g.players.slice(1)) p.aiThink = 1000;
  while (g.state === 'countdown') g.update(dt);
  return g;
}

test('配置存入宿主，坏值回退，存储不可用时仍可开战', () => {
  const data = new Map([
    ['fs_count', '7'],
    ['fs_char', 'NaN'],
  ]);
  const sounds = [];
  const hooks = {
    load: (key) => data.get(key),
    save: (key, value) => data.set(key, value),
    sound: (name) => sounds.push(name),
  };
  const g = createGame(hooks);
  assert.equal(g.playerCount, 4);
  assert.equal(g.selected, 0);
  g.playerCount = 6;
  g.selected = 3;
  g.gameMode = 'quick';
  g.muted = g.leftHand = g.reducedShake = true;
  const next = createGame(hooks);
  next.newMatch();
  assert.equal(next.players.length, 6);
  assert.equal(next.players[0].char, 3);
  assert.equal(new Set(next.players.map((p) => p.char)).size, 6);
  assert.ok(next.players.every((p) => p.maxHp === 3));
  assert.ok(next.leftHand && next.muted && next.reducedShake);
  next.sound('click');
  next.muted = false;
  next.sound('click');
  assert.deepEqual(sounds, ['click']);
  assert.equal(data.get('fs_mute'), '0');
  const fail = () => {
    throw new Error('Unavailable');
  };
  const fallback = createGame({ load: fail, save: fail });
  fallback.muted = true;
  fallback.newMatch();
  assert.equal(fallback.state, 'countdown');
});

test('暂停冻结倒计时、蓄力和移动，并释放所有按键与触点', () => {
  const g = createGame();
  g.newMatch();
  g.pauseGame();
  const t = g.roundEndT;
  g.step(5);
  assert.equal(g.roundEndT, t);
  g.resumeGame();
  g.step(3.2);
  const p = g.players[0];
  g.keys.w = true;
  g.joy = { id: 3, dx: 1, dy: 0 };
  g.chargePointer = { id: 4 };
  g.primaryDown(p);
  g.step(0.3);
  assert.ok(p.x > 0 && p.y < 10 && p.charge);
  g.pauseGame();
  const snapshot = g.snapshot();
  g.step(1);
  assert.deepEqual(g.snapshot(), snapshot);
  assert.equal(p.charge, null);
  assert.equal(g.chargePointer, null);
  assert.equal(g.joy.id, null);
  assert.equal(g.keys.w, false);
  g.resumeGame();
  assert.equal(g.state, 'playing');
  g.returnMenu();
  assert.equal(g.state, 'menu');
});

test('动画事件只在动作生效时记录回合时间，暂停冻结，换回合清空', () => {
  const g = practice();
  const [p, q] = g.players;
  const initial = { ...p.events };
  assert.ok(Object.values(initial).every((t) => t === -Infinity));
  g.trySkill(p);
  g.step(0.3);
  g.trySkill(p); // 冷却期间不能重播。
  assert.equal(p.events.skill, 0);
  g.primaryDown(p);
  g.step(0.3);
  g.primaryUp(p);
  assert.equal(p.events.throw, g.roundT);
  g.step(0.2);
  g.primaryDown(p);
  assert.equal(p.events.recall, g.roundT);
  g.damage(q.id, p.id, 1, '回程命中');
  g.update(dt);
  assert.equal(p.events.hurt, g.roundT);
  assert.deepEqual(q.events, initial);
  g.pauseGame();
  g.step(1);
  assert.equal(p.events.hurt, g.roundT);
  g.resumeGame();
  g.beginRound();
  assert.deepEqual(g.players[0].events, initial);
});

test('短按、最低蓄力、满蓄力与衰减的临界帧', () => {
  const sounds = [];
  const g = practice(2, 0, { sound: (s) => sounds.push(s) });
  const p = g.players[0];
  g.primaryDown(p);
  g.step(11 / 60);
  g.primaryUp(p);
  assert.ok(g.isArmed(p));
  g.primaryDown(p);
  g.step(0.2);
  g.primaryUp(p);
  assert.equal(g.ownW(p).maxDistance, 8);
  g.step(2);
  assert.ok(g.isArmed(p));
  g.primaryDown(p);
  g.step(1.5);
  assert.ok(g.chargeInfo(p.charge.t).full);
  g.step(0.8);
  assert.ok(g.chargeInfo(p.charge.t).full);
  g.step(0.5);
  close(g.chargeInfo(p.charge.t).range, 16);
  assert.deepEqual(
    sounds.filter((s) => s === 'charge'),
    ['charge'],
  );
});

test('瞄准预览与实际射程一致，含金面反弹、哪吒弧线与衰减', () => {
  for (const [char, y, angle, t, empower] of [
    [0, 10, -Math.PI / 2, 0.2, false],
    [0, 10, -Math.PI / 2, 1.5, false],
    [1, 10, -Math.PI / 2, 1.8, true],
    [2, 10, -Math.PI / 2, 2.8, false],
    [3, 0, 0, 1.5, true],
  ]) {
    const g = practice(4, char);
    const p = g.players[0];
    p.y = y;
    if (empower) g.trySkill(p);
    g.primaryDown(p);
    p.charge.angle = angle;
    p.charge.t = t;
    const before = g.snapshot();
    const path = g.aimPath(p);
    assert.deepEqual(g.snapshot(), before);
    assert.equal(g.zones.length, 0);
    assert.deepEqual(path[0], { x: p.x, y: p.y });
    if (char === 1) assert.ok(path.length > 3);
    if (char === 3) close(path[1].x, 7.65 - 0.2 - 0.015);
    if (char === 0) close(path.at(-1).y, y - g.chargeInfo(t).range);
    g.primaryUp(p);
    const w = g.ownW(p);
    for (let i = 0; i < 150 && w.state === 'out'; ++i) g.update(dt);
    assert.equal(w.state, 'return');
    close(w.x, path.at(-1).x);
    close(w.y, path.at(-1).y);
    if (char === 3) assert.ok(w.bounces > 0);
  }
});

test('非金面碰撞后正常返回，不重复检测离开的墙面', () => {
  const g = practice(4);
  const p = g.players[0];
  const wall = g.map.walls.find((w) => w.gold === -1 && w.x > 0);
  Object.assign(p, { x: wall.x + wall.w + 2, y: 0 });
  g.launch(p, Math.PI, 1.5);
  g.step(0.15);
  assert.equal(g.ownW(p).state, 'return');
  g.step(0.3);
  assert.ok(g.isArmed(p));
});

test('去程直击与手动召回分别结算，回程淘汰写入战报', () => {
  const g = practice();
  const [p, q] = g.players;
  q.y = 4;
  q.hp = 4;
  g.launch(p, -Math.PI / 2, 1.6);
  g.step(0.65);
  assert.equal(q.hp, 1);
  g.primaryDown(p);
  assert.equal(g.ownW(p).state, 'return');
  g.step(0.45);
  assert.equal(g.roundWinner, 0);
  assert.equal(g.state, 'roundover');
  assert.equal(g.deathReason(q), '被孙悟空的金箍棒回程命中');
  assert.equal(g.matchTitle(), '回马一枪');
  assert.equal(p.stats.damage, 4);
  assert.equal(p.stats.hits, 2);
  assert.equal(p.stats.kills, 1);
});

test('完美弹反改变伤害归属，弹反期间原主不能提前召回', () => {
  const g = practice();
  const [p, q] = g.players;
  q.y = 8;
  g.launch(q, Math.PI / 2, 1.5);
  g.tryMelee(p);
  for (let i = 0; i < 6 && !p.stats.parries; i++) g.update(dt);
  assert.equal(p.events.deflect, g.roundT);
  assert.equal(p.events.hurt, -Infinity);
  const w = g.ownW(q);
  assert.equal(w.rally, 1);
  assert.equal(g.attacker(w), 0);
  assert.ok(w.dy < 0 && w.speed > 18 && w.speed <= 27);
  assert.equal(g.hitPause, 0.075);
  assert.equal(p.stats.parries, 1);
  g.primaryDown(q);
  assert.equal(w.state, 'out');
});

test('神兵互撞、拾回、扣押及五秒释放，在六人局按角色显示兵器', () => {
  const g = practice(6, 2);
  const [p, q] = g.players;
  q.y = 4;
  g.launch(p, -Math.PI / 2, 1.5);
  g.launch(q, Math.PI / 2, 1.5);
  g.step(0.3);
  assert.equal(g.ownW(p).state, 'knocked');
  assert.equal(g.ownW(q).state, 'knocked');
  assert.ok(g.feed.some((f) => f.s.includes('三尖两刃刀掉落')));
  assert.equal(g.feed.filter((f) => f.s.includes('神兵互撞')).length, 1);
  g.step(0.6);
  const w = g.ownW(p);
  p.x = w.x;
  p.y = w.y;
  g.tryPickup(p);
  assert.ok(g.isArmed(p));
  g.step(0.25);
  const other = g.weapons[5];
  Object.assign(other, { state: 'dropped', x: p.x, y: p.y });
  g.tryPickup(p);
  assert.equal(p.detain, 5);
  assert.equal(other.state, 'detained');
  g.step(5.1);
  assert.equal(p.detain, null);
  const released = g.CHARS[g.players[5].char].weapon;
  assert.ok(g.feed.some((f) => f.s.includes(released + '已释放')));
  g.step(0.5);
  assert.equal(other.state, 'dropped');
  assert.ok(other.protect > 0);
  assert.notEqual(g.getPickup(p)?.w, other);
});

test('AI 根据实际去程与回程方向闪避，不对远离自己的神兵闪避', () => {
  for (const mode of ['out', 'return', 'away']) {
    const g = practice(2, 0, { random: () => 0 });
    const [p, q] = g.players;
    q.y = 6;
    q.aiThink = 0;
    g.launch(p, mode === 'away' ? Math.PI / 2 : -Math.PI / 2, 1.5);
    const w = g.ownW(p);
    if (mode === 'return') {
      w.y = 2;
      g.startReturn(w, true);
    }
    g.update(dt);
    assert.equal(q.action?.type === 'dodge', mode !== 'away');
  }
});

test('真失兵后 2.5 秒内空手命中两次击落对手神兵，超时重新计数', () => {
  for (const delay of [0.7, 2.7]) {
    const g = practice();
    const [p, q] = g.players;
    q.y = 9.2;
    g.dropWeapon(g.ownW(p), 8, 10);
    g.tryMelee(p);
    g.step(delay);
    assert.equal(q.hp, 4);
    g.tryMelee(p);
    g.step(0.2);
    assert.equal(q.hp, 3);
    assert.equal(g.ownW(q).state, delay < 2.5 ? 'knocked' : 'held');
  }
});

test('八位神将均可保存和参战，六人局不重复，冷却中不能再次施法', () => {
  const storage = new Map();
  const options = { load: k => storage.get(k), save: (k, v) => storage.set(k, v) };
  const menu = createGame(options);
  assert.deepEqual(menu.CHARS.map(c => c.name),
    ['孙悟空', '哪吒', '二郎神', '雷震子', '姜子牙', '苏妲己', '敖丙', '土行孙']);
  assert.equal(new Set(menu.CHARS.map(c => c.weapon)).size, 8);
  for (let i = 0; i < 8; i++) {
    menu.selected = i;
    const g = createGame(options);
    g.playerCount = 6;
    g.newMatch();
    assert.equal(g.players[0].char, i);
    assert.equal(new Set(g.players.map(p => p.char)).size, 6);
    g.step(3.2);
    const p = g.players[0];
    g.trySkill(p);
    assert.equal(p.skillCd, g.CHARS[i].cd);
    const cast = p.events.skill;
    g.step(0.1);
    g.trySkill(p);
    assert.equal(p.events.skill, cast);
    assert.equal(g.thunders.length, i === 3 ? 1 : 0);
    const roster = g.players.map(p => p.char);
    g.beginRound();
    assert.deepEqual(g.players.map(p => p.char), roster);
  }
});

test('姜子牙护盾挡下一次攻击和附带冰封，不挡圈外扣血，受击少退四成', () => {
  const g = practice(3, 4);
  const [p, , dragon] = g.players;
  Object.assign(dragon, { char: 6, x: 0, y: 6 });
  g.trySkill(p);
  g.damage(null, p.id, 1, '决战区外');
  g.update(dt);
  assert.equal(p.hp, 4);
  assert.ok(p.buff > 0);
  g.trySkill(dragon);
  g.launch(dragon, Math.PI / 2, 1.5);
  g.step(0.25);
  assert.equal(p.hp, 4);
  assert.equal(p.stun, 0);
  assert.equal(p.buff, 0);
  assert.equal(dragon.stats.hits, 0);
  g.damage(dragon.id, p.id, 1, '空手近战', 0, 2);
  g.update(dt);
  assert.equal(p.hp, 3);
  close(p.x, 1.2);
});

test('苏妲己跃进留影，狐影挡住去程神兵，照妖镜可破影，灵狐扇加速回程', () => {
  const g = practice(2, 5);
  const [p, q] = g.players;
  Object.assign(p, { x: 0, y: 0, angle: 0 });
  Object.assign(q, { x: -5, y: 0.85 });
  g.trySkill(p);
  close(p.x, 3.6);
  assert.equal(p.clones.length, 2);
  g.launch(q, 0, 1.5);
  g.step(0.27);
  assert.equal(p.clones.length, 1);
  assert.equal(g.ownW(q).state, 'return');
  assert.equal(p.hp, 5);
  q.artifact = '照妖镜';
  g.tryArtifact(q);
  assert.equal(p.clones.length, 0);
  assert.equal(p.buff, 0);
  const fan = g.ownW(p);
  g.launch(p, Math.PI / 2, 1.5);
  g.step(0.2);
  g.startReturn(fan, true);
  const y = fan.y;
  g.update(dt);
  close(y - fan.y, g.C.returnSpeed * 1.2 * dt);
});

test('敖丙近战不消耗冰封，龙牙戟满蓄力飞行 27 米，只定身第一个命中者', () => {
  const g = practice(3, 6);
  const [p, q, next] = g.players;
  Object.assign(q, { x: 0, y: 6 });
  Object.assign(next, { x: 0, y: 3 });
  g.trySkill(p);
  g.tryMelee(p);
  g.step(0.32);
  assert.ok(p.empowered);
  g.launch(p, -Math.PI / 2, 1.5);
  const w = g.ownW(p);
  close(w.maxDistance, 27);
  assert.ok(w.frost && !p.empowered);
  g.step(0.42);
  assert.ok(q.stun > 0 && q.stunImmune > 0);
  assert.equal(next.hp, 2);
  assert.equal(next.stun, 0);
  assert.equal(w.frost, false);
  g.step(0.65);
  assert.equal(q.stun, 0);
});

test('土行孙地行加速可穿墙，不能穿海或停在掩体内，闪避冷却缩短', () => {
  for (const count of [2, 4, 6]) {
    const g = practice(count, 7);
    const p = g.players[0];
    const wall = g.map.walls.find(w => w.gold === -1 && w.x > 0);
    Object.assign(p, { x: wall.x - 1.5, y: 0 });
    g.keys.d = true;
    g.trySkill(p);
    g.update(dt);
    close(p.vx, 7);
    g.step(0.3);
    assert.ok(p.x > wall.x + wall.w && !g.blocked(p.x, p.y));
    Object.assign(p, { x: g.map.height / 2 - 1, y: 6 });
    g.step(0.6);
    assert.ok(p.x < g.map.height / 2 && !g.blocked(p.x, p.y));
    Object.assign(p, { x: wall.x - 1, y: 0 });
    p.buff = dt;
    g.step(0.3);
    assert.ok(p.x < wall.x && !g.blocked(p.x, p.y));
    g.tryDodge(p);
    close(p.dodgeCd, 2);
  }
});

test('首批四位神将的近战和投掷强化各自生效', () => {
  for (let char = 0; char < 4; ++char) {
    const g = practice(2, char);
    const [p, q] = g.players;
    q.y = 4;
    g.trySkill(p, q);
    g.trySkill(p, q);
    assert.equal(p.skillCd, g.CHARS[char].cd);
    assert.ok(p.empowered);
    if (char === 0) {
      assert.equal(p.clones.length, 2);
      g.launch(p, 0, 1);
      assert.equal(g.phantoms.length, 2);
      g.startReturn(g.ownW(p), true);
      assert.equal(g.phantoms.length, 0);
    } else if (char === 1) {
      g.keys.w = true;
      g.update(dt);
      close(p.vy, -7.5);
      g.launch(p, -Math.PI / 2, 1);
      assert.equal(g.ownW(p).route, 'curve');
    } else if (char === 2) {
      g.tryMelee(p);
      assert.ok(g.canParry(p, q.id));
      assert.equal(g.damage(q.id, p.id, 3, '持械近战'), false);
      g.update(dt);
      assert.equal(p.hp, 5);
    } else {
      assert.equal(g.thunders.length, 1);
      g.step(0.85);
      assert.equal(g.thunders.length, 0);
      assert.ok(q.slowT > 0);
      assert.equal(p.slowT, 0);
    }
  }
});

test('法宝可定身、击退，照妖镜破除幻影并提供三秒弹道预警', () => {
  for (const type of ['葫芦', '芭蕉扇', '照妖镜']) {
    const g = practice();
    const [p, q] = g.players;
    q.y = 7;
    const initial = [...g.artifacts];
    g.artifacts.push({ type, name: type, x: p.x, y: p.y });
    g.tryPickup(p);
    assert.equal(p.artifact, type);
    assert.deepEqual(g.artifacts, initial);
    if (type === '照妖镜') {
      p.angle = Math.PI / 2;
      assert.equal(g.visible(p, q), true);
      q.char = 0;
      g.trySkill(q);
      g.launch(q, Math.PI / 2, 1);
      assert.equal(q.clones.length, 2);
      assert.equal(g.phantoms.length, 2);
    }
    g.tryArtifact(p);
    assert.equal(p.artifact, null);
    if (type === '葫芦') assert.ok(q.stun > 0);
    if (type === '芭蕉扇') close(q.y, 4);
    if (type === '照妖镜') {
      assert.equal(q.clones.length, 0);
      assert.equal(g.phantoms.length, 0);
      assert.equal(g.ownW(q).state, 'out');
      close(p.revealUntil - g.roundT, 3);
    }
  }
});

test('2–6 人全图始终落在安全区内，换人观战、移动和转向不改变投影', () => {
  for (let count = 2; count <= 6; count++) {
    const g = practice(count);
    const { width, height } = g.map;
    close(g.zone.radius, Math.hypot(width, height) / 2);
    for (const p of [...g.players, ...g.artifacts, ...g.map.pads]) {
      assert.ok(!g.blocked(p.x, p.y));
    }
    for (const view of [
      { left: 0, right: 1260, top: 0, bottom: 900, touch: false },
      { left: 96, right: 1852, top: 0, bottom: 854, touch: true },
      { left: 48, right: 1212, top: 25, bottom: 875, touch: true },
    ]) {
      const { X, Y } = arenaProjection(view, g);
      for (const p of g.players) {
        g.observerId = p.id;
        p.angle += Math.PI;
        p.x = width / 2 - 1;
        const projection = arenaProjection(view, g);
        for (const x of [-width / 2, width / 2]) {
          for (const y of [-height / 2, height / 2]) {
            assert.ok(X(x) > view.left && X(x) < view.right);
            assert.ok(Y(y) > view.top && Y(y) < view.bottom);
            const hit = projection.world({ x: X(x), y: Y(y) });
            close(hit.x, x);
            close(hit.y, y);
          }
        }
      }
    }
  }
});

test('扩建后各人数的可走面积、外圈法宝路线和宽水道掉落点', () => {
  // 上一版各档扣除水道和掩体后的面积，单位为平方米。
  const previous = [2107.44, 2325.44, 2601.44, 3055.44, 3881.44];
  for (let count = 2; count <= 6; count++) {
    const g = practice(count);
    const { width, height, wing, walls, gaps, pads, itemSpawns } = g.map;
    const occupied = [...walls, ...gaps].reduce((area, o) => area + o.w * o.h, 0);
    assert.ok(width * height - occupied > 1.8 * previous[count - 2]);
    assert.equal(pads.length, 6);
    assert.equal(g.artifacts.length, 2);
    for (const [x, y] of itemSpawns) assert.ok(!g.blocked(x, y, 0.5));
    const outer = itemSpawns.filter(([x]) => Math.abs(x) < wing);
    assert.equal(outer.length, 4);
    for (const [x, y] of outer) {
      assert.ok(Math.abs(y) > Math.max(...g.map.bridges));
      for (let i = 0; i <= 40; i++) assert.ok(!g.blocked(x * i / 40, y));
    }
    for (const gap of gaps) {
      const x = gap.x + gap.w / 2, y = gap.y + gap.h / 2;
      const point = g.safePoint(x, y);
      assert.ok(!g.blocked(point.x, point.y, 0.3));
      assert.ok(Math.hypot(point.x - x, point.y - y) <= gap.w / 2 + 1);
    }
  }
});

test('背后、远处和墙后均可见，投掷仍受墙体阻挡', () => {
  const g = practice(6);
  for (const p of g.players)
    for (const q of g.players) assert.ok(g.visible(p, q));
  const [p, q] = g.players;
  Object.assign(p, { x: 6, y: 0, angle: Math.PI });
  Object.assign(q, { x: 12, y: 0 });
  assert.ok(g.visible(p, q) && !g.clearLine(p.x, p.y, q.x, q.y));
  g.launch(p, 0, 1.5);
  g.step(0.3);
  assert.equal(g.ownW(p).bounces, 1);
  assert.equal(q.hp, q.maxHp);
  q.alive = false;
  assert.equal(g.visible(p, q), false);
});

test('海面拦住角色但允许飞行神兵越过，落地时回到可拾取处', () => {
  const g = practice();
  const [p, q] = g.players;
  const bank = g.map.height / 2;
  Object.assign(p, { x: bank - 1, y: 6 });
  Object.assign(q, { x: g.map.wing + 1, y: 6 });
  g.keys.d = true;
  g.launch(p, 0, 1.5);
  g.step(0.5);
  assert.ok(p.x < bank && p.x > bank - 1);
  assert.equal(q.hp, q.maxHp - 3);
  const w = g.ownW(p);
  g.dropWeapon(w, (bank + g.map.wing) / 2, 6);
  g.step(0.6);
  assert.equal(w.state, 'dropped');
  assert.ok(!g.blocked(w.x, w.y, 0.3));
  assert.ok(Math.abs(w.y - 6) < 4 && w.x > 0);
});

test('三路桥面均能通行，青阵加速离开后失效', () => {
  for (const side of [-1, 1]) {
    for (const lane of [-1, 0, 1]) {
      const g = practice();
      const p = g.players[0];
      p.x = side * (g.map.height / 2 - 4);
      p.y = g.map.bridges[lane + 1];
      g.keys[side > 0 ? 'd' : 'a'] = true;
      g.update(dt);
      close(p.vx * side, lane ? 7.5 : 5);
      g.step((g.map.wing - Math.abs(p.x) + 1) / 5);
      assert.ok(p.x * side > g.map.wing);
      close(p.vx * side, 5);
    }
  }
});

test('提前只剩两人时决战只安排一次，十秒后安全区收缩', () => {
  const g = practice(4);
  for (const id of [2, 3]) g.damage(0, id, 5, '飞行直击');
  g.step(0.1);
  const due = g.zone.shrinkAt;
  assert.ok(due > 10 && due < 10.1);
  assert.ok(g.zone.warned && g.zone.duelScheduled);
  g.step(6);
  assert.equal(g.zone.shrinkAt, due);
  assert.equal(g.feed.filter((f) => f.s.includes('决战预警')).length, 0);
  g.step(4.2);
  assert.ok(g.zone.shrinking);
  assert.ok(g.zone.radius < g.zone.startRadius);
});

test('同归于尽不记分。先胜两回合只累计一次冠军，重赛清空战绩', () => {
  const saved = {};
  const g = practice(2, 0, { save: (key, value) => (saved[key] = value) });
  g.damage(0, 1, 5, '飞行直击');
  g.damage(1, 0, 5, '持械近战');
  g.update(dt);
  assert.equal(g.roundWinner, null);
  assert.deepEqual(g.scores, [0, 0]);
  for (let round = 2; round <= 3; ++round) {
    g.nextRound();
    assert.equal(g.round, round);
    g.step(3.2);
    g.damage(0, 1, 5, '飞行直击');
    g.update(dt);
    assert.equal(g.state, 'roundover');
  }
  g.step(4.1);
  g.nextRound();
  assert.equal(g.state, 'matchover');
  assert.deepEqual(g.scores, [2, 0]);
  assert.equal(g.matchStats[0].rounds, 2);
  assert.equal(g.wins, 1);
  assert.equal(saved.fs_wins, '1');
  g.newMatch();
  assert.equal(g.round, 1);
  assert.deepEqual(g.scores, [0, 0]);
  assert.equal(g.matchStats[0].damage, 0);
});

test('2–6 人标准及快速对局整场跑通，角色及武器坐标始终有效', () => {
  for (const mode of ['standard', 'quick']) {
    for (let count = 2; count <= 6; ++count) {
      let seed = count;
      const g = createGame({
        random: () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
      });
      g.start(count, mode, mode === 'quick' ? (count + 4) % g.CHARS.length : count);
      for (let second = 0; second < 800 && g.state !== 'matchover'; ++second) {
        g.step(1);
        for (const obj of [...g.players, ...g.weapons])
          assert.ok(Number.isFinite(obj.x) && Number.isFinite(obj.y));
      }
      assert.equal(g.state, 'matchover');
      assert.equal(Math.max(...g.scores), 2);
    }
  }
});
