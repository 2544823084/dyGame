import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { isIce } from '../src/battlefield.js';
import { arenaProjection } from '../src/projection.js';
import { wrap } from '../src/world.js';
import { inSight, SIGHT_RADIUS } from '../src/vision.js';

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

test('零帧短按即投，落地手动召回后能立刻再蓄，满蓄和衰减临界帧一致', () => {
  const sounds = [];
  const g = practice(2, 0, { sound: (s) => sounds.push(s) });
  const p = g.players[0], w = g.ownW(p);
  g.primaryDown(p);
  g.primaryUp(p);
  assert.equal(w.state, 'out');
  assert.equal(w.maxDistance, 14);
  assert.equal(w.speed, 28);
  g.step(2);
  assert.equal(w.state, 'parked');
  g.primaryDown(p);
  g.step(.4);
  assert.ok(g.isArmed(p));
  g.primaryDown(p);
  g.step(46 * dt);
  assert.ok(!g.chargeInfo(p.charge.t).full);
  g.update(dt);
  assert.ok(g.chargeInfo(p.charge.t).full);
  g.step(64 * dt);
  assert.deepEqual(g.chargeInfo(p.charge.t), { full: true, speed: 46, range: 32 });
  g.step(36 * dt);
  close(g.chargeInfo(p.charge.t).range, 20);
  close(g.chargeInfo(p.charge.t).speed, 32);
  assert.deepEqual(
    sounds.filter((s) => s === 'charge'),
    ['charge'],
  );
});

test('持械、蓄力、空手移速在同一片平地实测，松手当帧停下', () => {
  const g = practice();
  const p = g.players[0];
  Object.assign(p, { x: 0, y: 0 });
  g.keys.d = true;
  g.step(.5);
  close(p.x, 11.2 * .5);
  g.primaryDown(p);
  const start = p.x;
  g.step(.5);
  close(p.x - start, 11.2 * .85 * .5);
  g.primaryUp(p);
  const release = p.x;
  g.step(.5);
  close(p.x - release, 12.5 * .5);
  g.keys.d = false;
  const stop = p.x;
  g.update(dt);
  close(p.x, stop);
});

test('从轻投到满蓄连续提升初速与射程，飞行距离、预览和停驻点一致', () => {
  for (const frames of [0, 12, 23, 35, 47]) {
    const g = practice();
    const p = g.players[0], w = g.ownW(p);
    Object.assign(p, { x: 0, y: 0, angle: 0 });
    g.primaryDown(p);
    g.step(frames * dt);
    const end = g.aimPath(p).at(-1);
    g.primaryUp(p);
    const fraction = Math.min(1, frames * dt / .78);
    const speed = 28 + 18 * fraction, range = 14 + 18 * fraction;
    close(w.speed, speed);
    close(end.x, range);
    g.step(.25);
    close(w.x, speed * .25);
    g.step(1);
    assert.equal(w.state, 'parked');
    close(w.x, range);
    g.primaryDown(p);
    g.step(.1);
    close(w.x, range - 42 * .1);
  }
});

test('瞄准预览与实际射程一致，含金面反弹、哪吒弧线与衰减', () => {
  for (const [char, y, angle, t, empower] of [
    [0, 10, -Math.PI / 2, 0.2, false],
    [0, 10, -Math.PI / 2, 1.5, false],
    [1, 10, -Math.PI / 2, 1.8, true],
    [2, 10, -Math.PI / 2, 2.8, false],
    [3, -11, 0, 1.5, true],
  ]) {
    const g = practice(4, char);
    const p = g.players[0];
    p.y = y;
    if (char === 3) p.x = 10;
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
    if (char === 3) {
      const wall = g.map.structures.find(o => o.x > 0 && o.y < 0 && o.h > o.w);
      close(path[1].x, wall.x - g.C.weaponR - 0.015);
    }
    if (char === 0) close(path.at(-1).y, y - g.chargeInfo(t).range);
    g.primaryUp(p);
    const w = g.ownW(p);
    for (let i = 0; i < 150 && w.state === 'out'; ++i) g.update(dt);
    assert.equal(w.state, 'parked');
    close(w.x, path.at(-1).x);
    close(w.y, path.at(-1).y);
    if (char === 3) assert.ok(w.bounces > 0);
  }
});

test('非金面碰撞后先停驻，手动召回不重复检测离开的墙面', () => {
  const g = practice(4);
  const p = g.players[0];
  const wall = g.map.structures.find(o => o.x > 0 && o.y < 0 && o.h > o.w);
  Object.assign(p, { x: wall.x + wall.w / 2, y: wall.y - 2 });
  g.launch(p, Math.PI / 2, 1.5);
  g.step(0.15);
  assert.equal(g.ownW(p).state, 'parked');
  g.primaryDown(p);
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
  g.step(.65);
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
  const incoming = g.ownW(q).speed;
  g.tryMelee(p);
  for (let i = 0; i < 6 && !p.stats.parries; i++) g.update(dt);
  assert.equal(p.events.deflect, g.roundT);
  assert.equal(p.events.hurt, -Infinity);
  const w = g.ownW(q);
  assert.equal(w.rally, 1);
  assert.equal(g.attacker(w), 0);
  assert.ok(w.dy < 0 && w.speed > incoming);
  close(w.speed, Math.min(incoming * 1.24, 60));
  assert.equal(g.hitPause, 0.075);
  assert.equal(p.stats.parries, 1);
  g.primaryDown(q);
  assert.equal(w.state, 'out');
});

test('二郎神的满蓄高速神兵被完美弹反后限速，单帧内擦过目标仍命中', () => {
  const g = practice();
  const [p, q] = g.players;
  Object.assign(q, { char: 2, y: 5 });
  g.launch(q, Math.PI / 2, g.C.fullCharge);
  const w = g.ownW(q);
  close(w.speed, 46 * 1.15);
  g.tryMelee(p);
  for (let i = 0; i < 6 && !w.rally; i++) g.update(dt);
  close(w.speed, 60);
  // The two endpoints both miss at 1 m per tick. Only the swept segment hits.
  const target = { x: w.x + .55, y: w.y - 3.5 };
  Object.assign(q, target);
  g.step(3 * dt);
  assert.ok(g.dist(w, target) > .65);
  assert.equal(q.hp, q.maxHp);
  g.update(dt);
  assert.ok(g.dist(w, target) > .65);
  assert.equal(q.hp, q.maxHp - 2);
  assert.equal(w.state, 'parked');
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
  assert.equal(g.ownW(q).state, 'parked');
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

test('敖丙近战不消耗冰封，龙牙戟满蓄力飞行 36 米，只定身第一个命中者', () => {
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
  close(w.maxDistance, 36);
  assert.ok(w.frost && !p.empowered);
  g.step(0.42);
  assert.ok(q.stun > 0 && q.stunImmune > 0);
  assert.equal(next.hp, 2);
  assert.equal(next.stun, 0);
  assert.equal(w.frost, false);
  g.step(0.65);
  assert.equal(q.stun, 0);
});

test('土行孙地行加速可瞬穿掩体，在冰上仍受限速，闪避冷却缩短', () => {
  for (const count of [2, 4, 6]) {
    const g = practice(count, 7);
    const p = g.players[0];
    const wall = g.map.structures.find(o => o.x > 0 && o.y < 0 && o.h > o.w);
    Object.assign(p, { x: wall.x - 1.5, y: wall.y + wall.h / 2 });
    g.keys.d = true;
    g.trySkill(p);
    g.update(dt);
    close(p.vx, 1.4 * g.C.moveSpeed);
    g.step(0.3);
    assert.ok(p.x > wall.x + wall.w && !g.blocked(p.x, p.y));
    Object.assign(p, { x: g.map.bank - 1, y: 6 });
    g.step(0.5);
    assert.ok(isIce(g.map, p));
    close(p.vx, 1.4 * g.C.moveSpeed * g.C.iceSpeed);
    Object.assign(p, { x: wall.x - 1, y: wall.y + wall.h / 2 });
    p.buff = dt;
    g.step(0.2);
    close(p.x, wall.x - 1 + .2 * g.C.moveSpeed);
    assert.ok(!g.blocked(p.x, p.y) && g.blocked(p.x, p.y, 0.2, true));
    g.tryDodge(p);
    close(p.dodgeCd, 1.15);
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
      close(p.vy, -1.5 * g.C.moveSpeed);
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

test('2–6 人开局全图在安全区内，镜头始终居中跟随当前观察者，边角坐标可逆', () => {
  for (let count = 2; count <= 6; count++) {
    const g = practice(count);
    const { width, height } = g.map;
    close(g.zone.radius, Math.hypot(width, height) / 2);
    for (const p of [...g.players, ...g.artifacts, ...g.map.pads]) {
      assert.ok(!g.blocked(p.x, p.y));
    }
    for (const view of [
      { w: 1260, h: 900, left: 0, right: 1260, top: 0, bottom: 900, touch: false },
      { w: 1920, h: 854, left: 96, right: 1852, top: 0, bottom: 854, touch: true },
      { w: 1260, h: 900, left: 48, right: 1212, top: 25, bottom: 875, touch: true },
    ]) {
      for (const p of g.players) {
        g.observerId = p.id;
        p.angle += Math.PI;
        p.x = width / 2 - 1;
        const { X, Y, world } = arenaProjection(view, g);
        close(X(p.x), view.w / 2);
        close(Y(p.y), view.h / 2);
        for (const x of [-width / 2, width / 2]) {
          for (const y of [-height / 2, height / 2]) {
            const hit = world({ x: X(x), y: Y(y) });
            close(wrap(hit.x - x, width), 0);
            close(wrap(hit.y - y, height), 0);
          }
        }
      }
    }
  }
});

test('扩建后各人数的可走面积、外圈法宝路线和宽水道掉落点', () => {
  // 扩建前各档扣除水道和掩体后的面积，单位为平方米。
  const previous = [3993.57, 4631.59, 5316.88, 6049.43, 7236.86];
  for (let count = 2; count <= 6; count++) {
    const g = practice(count);
    const { width, height, wing, walls, gaps, pads, itemSpawns } = g.map;
    assert.ok(width * height > 1.3 * previous[count - 2]);
    for (const p of g.players)
      for (const q of g.players) if (p !== q) assert.ok(g.dist(p, q) >= 20);
    assert.equal(pads.length, 6);
    assert.equal(g.artifacts.length, 4);
    assert.deepEqual(g.artifacts.map(a => a.type).sort(), ['葫芦', '葫芦', '照妖镜', '芭蕉扇'].sort());
    assert.ok(g.artifacts.every(a => g.players.every(p => g.dist(a, p) > g.C.interact)));
    for (const [x, y] of itemSpawns) assert.ok(!g.blocked(x, y, 0.5));
    const outer = itemSpawns.filter(([x]) => Math.abs(x) < wing);
    assert.equal(outer.length, 4);
    for (const [x, y] of outer) {
      assert.ok(Math.abs(y) > Math.max(...g.map.bridges));
      for (let i = 0; i <= 40; i++) assert.ok(!g.blocked(x * i / 40, y));
    }
    for (const gap of [...gaps, ...walls]) {
      const x = gap.x + gap.w / 2, y = gap.y + gap.h / 2;
      const point = g.safePoint(x, y);
      assert.ok(!g.blocked(point.x, point.y, 0.3));
      assert.deepEqual(point, { x, y });
    }
  }
});

test('视野为含边界的 15 米世界坐标圆，墙不挡视野但挡瞄准和命中', () => {
  const g = practice(6);
  const [p, q] = g.players;
  assert.equal(SIGHT_RADIUS, 15);
  assert.equal(g.visible(p, p), true);
  assert.equal(g.visible(p, q), false);
  assert.equal(g.nearestEnemy(p, 100), null);
  for (const [x, y] of [[0, 15], [9, 12], [-12, 9], [15, 0]]) {
    Object.assign(q, { x: p.x + x, y: p.y + y });
    assert.ok(inSight(p, q, g.map) && g.visible(p, q));
    q.x += x >= 0 ? 0.001 : -0.001;
    assert.equal(g.visible(p, q), false);
  }
  const wall = g.map.structures.find(o => o.x > 0 && o.y < 0 && o.h > o.w);
  Object.assign(p, { x: wall.x - 3, y: wall.y + wall.h / 2, angle: Math.PI });
  Object.assign(q, { x: wall.x + wall.w + 3, y: wall.y + wall.h / 2 });
  assert.ok(g.visible(p, q) && !g.clearLine(p.x, p.y, q.x, q.y));
  assert.equal(g.nearestEnemy(p), null);
  g.launch(p, 0, 1.5);
  g.step(0.3);
  assert.equal(g.ownW(p).bounces, 1);
  assert.equal(q.hp, q.maxHp);
  q.alive = false;
  assert.equal(g.visible(p, q), false);
});

test('出手告警按观察者独立生成，只记出手点；暂停冻结，召回与移动均不暴露实时位置', () => {
  const g = practice(4);
  const [p, far, near, other] = g.players;
  Object.assign(near, { x: 0, y: -5 });
  g.primaryDown(p);
  g.step(0.3);
  g.aimPath(p);
  assert.deepEqual(g.throwAlerts(far), []);
  g.primaryUp(p, true);
  assert.deepEqual(g.throwAlerts(far), []);
  g.launch(p, -Math.PI / 2, 1.5);
  assert.deepEqual(g.throwAlerts(p), []);
  assert.deepEqual(g.throwAlerts(near), []);
  const [alert] = g.throwAlerts(far);
  assert.ok(alert.life >= 1.5 && alert.life <= 2);
  assert.deepEqual(alert, {
    owner: p.id, x: p.x, y: p.y, dx: Math.cos(-Math.PI / 2), dy: -1, life: alert.life,
  });
  assert.deepEqual(g.throwAlerts(other), [alert]);
  assert.equal(g.visible(far, p), false);
  assert.equal(g.visible(p, far), false);
  g.observerId = far.id;
  assert.deepEqual(g.snapshot().players[p.id], { id: p.id, char: p.char });
  assert.deepEqual(g.snapshot().throwAlerts, [alert]);
  g.throwAlerts(far)[0].x = 999;
  p.x = 4;
  near.y = -15;
  g.step(0.25);
  assert.deepEqual(g.throwAlerts(near), []);
  const w = g.ownW(p);
  g.startReturn(w, true);
  assert.ok(w.dx > 0);
  assert.equal(g.throwAlerts(far)[0].dx, alert.dx);
  assert.equal(g.throwAlerts(far)[0].x, alert.x);
  close(g.throwAlerts(far)[0].life, alert.life - 0.25);
  g.pauseGame();
  const paused = g.throwAlerts(far);
  g.step(2);
  assert.deepEqual(g.throwAlerts(far), paused);
  g.resumeGame();
  g.step(alert.life);
  assert.deepEqual(g.throwAlerts(far), []);
  g.launch(p, 0, 1);
  assert.ok(g.throwAlerts(far).length);
  g.beginRound();
  assert.deepEqual(g.throwAlerts(g.players[1]), []);
});

test('视野外的弧线、反弹和弹反使用真实方向，反击按新出手者重新判定', () => {
  const g = practice(4, 1);
  const [p, far, rival] = g.players;
  g.trySkill(p);
  g.launch(p, -Math.PI / 2, 1.5);
  g.step(0.2);
  const w = g.ownW(p);
  assert.ok(w.dx < -0.1);
  close(g.throwAlerts(far)[0].dx, w.dx);
  close(g.throwAlerts(far)[0].dy, w.dy);
  const wall = g.map.structures.find(o => o.x > 0 && o.y < 0 && o.h > o.w);
  Object.assign(p, { x: wall.x - 2, y: wall.y + wall.h / 2 });
  Object.assign(far, { x: 0, y: -22 });
  g.launch(p, 0, 1.5);
  g.step(0.15);
  assert.equal(w.bounces, 1);
  close(g.throwAlerts(far)[0].dx, -1);
  Object.assign(rival, { x: 0, y: 8, angle: Math.PI / 2 });
  Object.assign(p, { x: 0, y: 10 });
  g.launch(p, -Math.PI / 2, 1.5);
  g.tryMelee(rival);
  for (let i = 0; i < 6 && !w.rally; i++) g.update(dt);
  assert.equal(g.attacker(w), rival.id);
  const [counter] = g.throwAlerts(far);
  assert.equal(counter.owner, rival.id);
  close(counter.y, 8);
  close(counter.dy, 1);
  assert.deepEqual(g.throwAlerts(rival), []);
});

test('AI 不按隐藏坐标追击；可朝出手点盲投，不会随视野外对手转向', () => {
  function search(x) {
    const g = practice(2, 0, { random: () => 0 });
    const [p, bot] = g.players;
    p.x = x;
    bot.aiThink = 0;
    g.step(0.2);
    assert.equal(bot.charge, null);
    assert.equal(bot.aiMemory, null);
    return [bot.moveX, bot.moveY];
  }
  assert.deepEqual(search(4), search(-4));
  const g = practice(2, 0, { random: () => 0 });
  const [p, bot] = g.players;
  bot.aiThink = 0;
  g.launch(p, Math.PI / 2, 1.5);
  g.update(dt);
  assert.ok(bot.charge);
  p.x = 6;
  g.step(g.C.fullCharge + .05);
  const w = g.ownW(bot);
  assert.equal(w.state, 'out');
  close(w.dx, 0);
  close(w.dy, 1);
  assert.equal(g.throwAlerts(p)[0].owner, bot.id);
  assert.equal(g.visible(p, bot), false);
});

test('天眼与照妖镜不扩大视野，远处的分身与武器拾取不泄露给观察者', () => {
  const sounds = [];
  const g = practice(2, 2, { sound: (name) => sounds.push(name) });
  const [p, q] = g.players;
  q.char = 0;
  g.trySkill(q);
  g.primaryDown(q);
  assert.deepEqual(sounds, []);
  g.trySkill(p);
  p.artifact = '照妖镜';
  g.tryArtifact(p);
  assert.equal(q.clones.length, 2);
  assert.equal(g.visible(p, q), false);
  assert.equal(g.nearestEnemy(p, 100), null);
  assert.deepEqual(g.aimPath(q), []);
  assert.deepEqual(g.snapshot().players[q.id], { id: q.id, char: q.char });
  assert.deepEqual(g.snapshot().weapons[q.id], { owner: q.id });
  g.cancelCharge(q);
  const w = g.ownW(q);
  Object.assign(w, { state: 'dropped', x: q.x, y: q.y });
  g.tryPickup(q);
  assert.equal(w.state, 'held');
  assert.ok(!g.feed.some((f) => f.s.includes('拾回神兵')));
  assert.ok(!sounds.includes('pick'));
});

test('盲投命中、护盾与弹反照常结算，只有弹反出手点可告警', () => {
  for (const defense of ['none', 'shield', 'parry']) {
    const sounds = [];
    const g = practice(4, 0, { sound: (name) => sounds.push(name) });
    const [p, q] = g.players;
    assert.equal(g.visible(p, q), false);
    if (defense === 'shield') {
      q.char = 4;
      g.trySkill(q);
    }
    g.launch(p, -Math.PI / 2, 1.5);
    g.step((g.dist(p, q) - 3) / g.ownW(p).speed);
    if (defense === 'parry') g.tryMelee(q);
    g.step(0.12);
    assert.equal(q.hp, q.maxHp - (defense === 'none' ? 3 : 0));
    if (defense === 'shield') assert.equal(q.buff, 0);
    assert.equal(g.ownW(p).rally, defense === 'parry' ? 1 : 0);
    assert.deepEqual(g.throwAlerts(p).map((a) => a.owner), defense === 'parry' ? [q.id] : []);
    assert.deepEqual(sounds, ['throw']);
    assert.equal(g.shake, 0);
    assert.equal(g.hitPause, 0);
    assert.equal(g.tutorialStep, 2);
    assert.equal(g.floaters.length, 0);
    assert.ok(!g.feed.some((f) => f.s.includes('弹反')));
  }
});

test('视野外的淘汰只更新存活数，视野内的命中和自己受伤仍有反馈', () => {
  const sounds = [];
  const g = practice(5, 0, { sound: (name) => sounds.push(name) });
  const [p, q, near, far] = g.players;
  g.damage(far.id, q.id, q.hp, '持械近战');
  g.update(dt);
  assert.equal(g.snapshot().alive, 4);
  assert.equal(g.feed.some((f) => f.s.includes('淘汰')), false);
  assert.equal(g.floaters.length, 0);
  assert.deepEqual(sounds, []);
  // 以受击瞬间的可见性为准，击退跨过边界也应正确结算。
  Object.assign(near, { x: p.x, y: p.y + SIGHT_RADIUS });
  g.damage(p.id, near.id, near.hp, '飞行直击', Math.PI / 2, 1);
  g.update(dt);
  assert.equal(g.snapshot().alive, 3);
  assert.ok(g.feed.some((f) => f.s.includes('03 号 淘汰')));
  assert.deepEqual(sounds, ['heavy']);
  assert.ok(g.hitPause > 0 && g.shake > 0);
  g.damage(far.id, p.id, 1, '回程命中');
  g.update(dt);
  assert.equal(p.hp, p.maxHp - 1);
  assert.deepEqual(sounds, ['heavy', 'hit']);
});

test('视野外的神兵碰撞和扣押保留自身状态，不播报对方动作与身份', () => {
  const sounds = [];
  const g = practice(4, 0, { sound: (name) => sounds.push(name) });
  const [p, q] = g.players;
  const w = g.ownW(p);
  g.launch(p, -Math.PI / 2, 1.5);
  g.step((g.dist(p, q) - 3) / w.speed);
  g.launch(q, Math.PI / 2, 1.5);
  g.step(0.1);
  assert.equal(w.state, 'knocked');
  assert.ok(g.feed.some((f) => f.s.includes('当前空手')));
  assert.ok(!g.feed.some((f) => f.s.includes('互撞')));
  assert.deepEqual(sounds, ['throw']);
  g.step(0.6);
  Object.assign(q, { x: w.x, y: w.y });
  g.ownW(q).state = 'held';
  assert.equal(g.visible(p, q), false);
  g.tryPickup(q);
  assert.equal(w.state, 'detained');
  assert.ok(g.feed[0].s.includes('被扣押'));
  assert.ok(!g.feed[0].s.includes('02 号'));
  assert.deepEqual(sounds, ['throw']);
});

test('角色与飞行神兵均可穿越冰面，滑过掉落点后可折返取回', () => {
  const g = practice();
  const [p, q] = g.players;
  const bank = g.map.bank;
  Object.assign(p, { x: bank - 1, y: 6 });
  Object.assign(q, { x: g.map.wing + 1, y: 6 });
  g.keys.d = true;
  g.launch(p, 0, 1.5);
  g.step(g.dist(p, q) / g.ownW(p).speed + 0.04);
  assert.ok(p.x > bank && p.x < g.map.wing);
  assert.equal(q.hp, q.maxHp - 3);
  const w = g.ownW(p);
  g.dropWeapon(w, (bank + g.map.wing) / 2, 6);
  g.keys.d = false;
  g.step(0.6);
  assert.equal(w.state, 'dropped');
  assert.ok(!g.blocked(w.x, w.y, 0.3));
  assert.ok(w.x > bank && w.x < g.map.wing);
  assert.ok(p.x > w.x + g.C.interact);
  g.keys.a = true;
  g.step(0.4);
  g.tryPickup(p);
  assert.equal(w.state, 'held');
});

test('仅内部水道结冰，桥及岸线、外圈和重复地图边界属于陆地', () => {
  for (let count = 2; count <= 6; count++) {
    const { map } = practice(count);
    const { width, height, bank, wing, bridges, bridgeHalf } = map;
    for (const gap of map.gaps) {
      const x = gap.x + gap.w / 2, y = gap.y + gap.h / 2;
      assert.ok(isIce(map, { x, y }));
      assert.ok(isIce(map, { x: x - width, y: y + height }));
      for (const edge of [bank, wing, wing + 0.1, width / 2])
        assert.ok(!isIce(map, { x: Math.sign(x) * edge, y }));
      for (const edge of [-height / 2, -bank - 0.1, -bank, bank, bank + 0.1, height / 2])
        assert.ok(!isIce(map, { x, y: edge }));
      for (const lane of bridges) {
        for (const edge of [-1, 1]) {
          assert.ok(!isIce(map, { x, y: lane + edge * bridgeHalf }));
          assert.ok(isIce(map, { x, y: lane + edge * (bridgeHalf + 0.01) }));
        }
      }
    }
  }
});

test('人和 AI 在冰上均缓慢起步、渐进反向，松手后滑行约 3.28 米再停稳', () => {
  const g = practice();
  const [p, q] = g.players;
  const x = (g.map.bank + g.map.wing) / 2;
  Object.assign(p, { x, y: 8 });
  Object.assign(q, { x: -x, y: 8, moveY: 1 });
  const run = (frames, speed) => {
    g.step(frames * dt);
    close(p.vy, speed);
    close(q.vy, speed);
    close(q.y, p.y);
  };
  g.keys.s = true;
  const top = g.C.moveSpeed * g.C.iceSpeed;
  run(10, top / 2);
  run(10, top);
  g.keys.s = false;
  g.keys.w = true;
  q.moveY = -1;
  run(10, top / 2);
  run(10, 0);
  run(20, -top);
  g.keys.w = false;
  q.moveY = 0;
  const y = p.y;
  run(20, -top / 2);
  run(21, 0);
  close(y - p.y, 3.276);
  run(60, 0);
  close(y - p.y, 3.276);
});

test('滑上两岸、桥面和外圈陆地后，立即恢复随按随停', () => {
  for (const [axis, edge, direction, key] of [
    ['x', 'bank', -1, 'a'], ['x', 'wing', 1, 'd'],
    ['y', 'bridgeHalf', -1, 'w'], ['y', 'bank', 1, 's'],
  ]) {
    const g = practice();
    const p = g.players[0];
    Object.assign(p, { x: (g.map.bank + g.map.wing) / 2, y: 8 });
    p[axis] = g.map[edge] - direction * 0.55;
    g.keys[key] = true;
    assert.ok(isIce(g.map, p));
    for (let i = 0; i < 30 && isIce(g.map, p); i++) g.update(dt);
    assert.ok(!isIce(g.map, p));
    const landing = p[axis];
    g.keys[key] = false;
    g.update(dt);
    close(p[axis], landing);
    g.keys[key] = true;
    g.update(dt);
    close(p['v' + axis], direction * g.C.moveSpeed);
  }
});

test('冰上转角和加速结束不会叠速，定身、闪避与击退不累积滑行动量', () => {
  const g = practice(2, 1);
  const p = g.players[0];
  Object.assign(p, { x: (g.map.bank + g.map.wing) / 2, y: 8, buff: 0.5 });
  g.keys.s = true;
  g.step(0.4);
  const top = g.C.moveSpeed * g.C.iceSpeed;
  close(p.vy, 1.5 * top);
  g.keys.s = false;
  g.keys.d = true;
  g.update(dt);
  assert.ok(p.vx > 0 && p.vy > p.vx);
  g.keys.w = true;
  for (let i = 0; i < 30; i++) {
    g.update(dt);
    assert.ok(Math.hypot(p.vx, p.vy) <= (p.buff > 0 ? 1.5 * top : top) + 1e-6);
  }
  p.stun = 0.2;
  g.keys.d = g.keys.w = false;
  const before = p.y;
  g.step(0.3);
  close(p.y, before);
  g.tryDodge(p, Math.PI / 2);
  g.step(0.3);
  assert.ok(isIce(g.map, p));
  close(p.vy, 0);
  const y = p.y;
  g.damage(1, 0, 1, '飞行直击', Math.PI / 2, 2);
  g.step(0.3);
  close(p.y, y + 2);
  close(p.vy, 0);
});

test('三路桥面均能通行，青阵加速离开后失效', () => {
  for (const side of [-1, 1]) {
    for (const lane of [-1, 0, 1]) {
      const g = practice();
      const p = g.players[0];
      p.x = side * (g.map.bank - 4);
      p.y = g.map.bridges[lane + 1];
      g.keys[side > 0 ? 'd' : 'a'] = true;
      g.update(dt);
      close(p.vx * side, g.C.moveSpeed * (lane ? 1.5 : 1));
      g.step(1.5);
      assert.ok(p.x * side > g.map.wing);
      close(p.vx * side, g.C.moveSpeed);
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
        const { width, height } = g.map;
        for (const obj of [...g.players, ...g.weapons, ...g.phantoms]) {
          assert.ok(obj.x >= -width / 2 && obj.x < width / 2);
          assert.ok(obj.y >= -height / 2 && obj.y < height / 2);
        }
      }
      assert.equal(g.state, 'matchover');
      assert.equal(Math.max(...g.scores), 2);
    }
  }
});
