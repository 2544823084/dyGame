import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';

// Run through the same fixed-step clock as the host, including impact holds.
function practice(count = 3, settings = new Map(), char = 0) {
  const pulses = [];
  const g = createGame({
    random: () => .5,
    haptic: strength => pulses.push(strength),
    load: key => settings.get(key),
    save: (key, value) => settings.set(key, value),
  });
  const frames = (n = 1) => {
    for (let i = 0; i < n; i++) g.frame(1 / 60);
  };
  g.start(count, 'standard', char);
  for (const ai of g.players.slice(1)) ai.aiThink = 100;
  frames(192);
  assert.equal(g.state, 'playing');
  const [p, enemy] = g.players;
  Object.assign(p, { x: 0, y: 0 });
  Object.assign(enemy, { x: 0, y: 4 });
  return { g, p, enemy, frames, pulses };
}

// The centre lane is unobstructed on both sides of the sight boundary.
function throwForKill({ g, p, enemy, frames }) {
  enemy.hp = 1;
  g.launch(p, Math.PI / 2, 1.5);
  for (let i = 0; i < 60 && enemy.alive; i++) frames();
  assert.equal(enemy.alive, false);
  assert.equal(p.stats.kills, 1);
}

function normalSpeed(g) {
  assert.equal(g.clock.finish, null);
  assert.equal(g.clock.hitPause, 0);
  assert.equal(g.clock.speed, 1);
}

test('蓄力五次震感逐渐加密，满蓄不循环，松手只追加一次出手反馈', () => {
  const { g, p, frames, pulses } = practice();
  g.primaryDown(p);
  const times = [];
  for (let i = 1; i <= 110; i++) {
    const before = pulses.length;
    frames();
    if (pulses.length > before) times.push(i);
  }
  assert.deepEqual(times, [6, 20, 32, 41, 47]);
  assert.deepEqual(pulses, ['light', 'light', 'medium', 'medium', 'heavy']);
  g.primaryUp(p);
  assert.equal(g.ownW(p).state, 'out');
  assert.equal(pulses.length, 6);
  assert.equal(pulses.at(-1), 'medium');
});

test('拖入取消区后不再震动，松开、手动取消和暂停均结束蓄力', () => {
  const { g, p, frames, pulses } = practice();
  for (const end of [() => g.primaryUp(p), () => g.cancelCharge(p), () => g.pauseGame()]) {
    pulses.length = 0;
    g.primaryDown(p);
    frames(15);
    p.charge.cancel = true;
    frames(80);
    assert.deepEqual(pulses, ['light']);
    end();
    assert.equal(p.charge, null);
    assert.equal(g.ownW(p).state, 'held');
    frames(30);
    assert.deepEqual(pulses, ['light', 'stop']);
  }
});

test('视野内 AI 的取消、满蓄和投掷不会触发本机震感', () => {
  const { g, p, enemy, frames, pulses } = practice();
  assert.ok(g.visible(p, enemy));
  g.primaryDown(enemy);
  g.cancelCharge(enemy);
  enemy.aiCharge = g.C.fullCharge;
  g.primaryDown(enemy);
  frames(47);
  assert.equal(g.ownW(enemy).state, 'out');
  assert.deepEqual(pulses, []);
});

test('震感和精简动效独立保存，关闭任一项不影响另一项', () => {
  const settings = new Map();
  const a = practice(3, settings);
  a.g.primaryDown(a.p);
  a.frames(12);
  a.g.vibration = false;
  a.frames(90);
  a.g.primaryUp(a.p);
  assert.deepEqual(a.pulses, ['light', 'stop']);
  const b = practice(3, settings);
  assert.equal(b.g.vibration, false);
  assert.equal(b.g.reducedShake, false);
  throwForKill(b);
  assert.ok(b.g.clock.finish);
  assert.deepEqual(b.pulses, []);
  b.g.reducedShake = true;
  normalSpeed(b.g);
  b.g.vibration = true;
  const c = practice(3, settings);
  assert.equal(c.g.vibration, true);
  assert.equal(c.g.reducedShake, true);
  throwForKill(c);
  normalSpeed(c.g);
  assert.deepEqual(c.pulses, ['medium', 'heavy']);
});

test('闪避、近战、技能在冷却恰剩 100 毫秒时可预按，第六帧执行', () => {
  for (const [button, cd] of [
    ['tryDodge', 'dodgeCd'], ['tryMelee', 'meleeCd'], ['trySkill', 'skillCd'],
  ]) {
    const { g, p, frames } = practice();
    p[cd] = .1;
    g[button](p);
    frames(5);
    assert.ok(p[cd] > 0 && p[cd] < .1, button);
    frames();
    assert.ok(p[cd] > .1, button);
  }
});

test('闪避结束同帧执行预按的落雷，保留施法位置且只执行一次', () => {
  const { g, p, frames } = practice(3, new Map(), 3);
  g.tryDodge(p, 0);
  frames(6);
  g.trySkill(p, { x: 4, y: -3 });
  frames(5);
  assert.equal(g.thunders.length, 0);
  frames();
  assert.equal(p.action, null);
  assert.equal(g.thunders.length, 1);
  assert.equal(g.thunders[0].x, 4);
  assert.equal(g.thunders[0].y, -3);
  frames(10);
  assert.equal(g.thunders.length, 1);
});

test('提前超过 100 毫秒或等待期间冷却延长到窗口外，旧指令不补发', () => {
  for (const initial of [.101, .05]) {
    const { g, p, frames } = practice();
    p.dodgeCd = initial;
    g.tryDodge(p);
    if (initial < .1) p.dodgeCd = .11;
    frames(9);
    assert.equal(p.dodgeCd, 0);
    assert.equal(p.action, null);
  }
});

test('后按的动作替换旧指令，蓄力、受控与暂停会丢弃尚未执行的动作', () => {
  const { g, p, frames } = practice();
  p.meleeCd = p.dodgeCd = .05;
  g.tryMelee(p);
  g.tryDodge(p);
  frames(4);
  assert.equal(p.action.type, 'dodge');
  frames(15);
  assert.equal(p.action, null);
  assert.equal(p.meleeCd, 0);
  for (const interrupt of [
    () => { g.primaryDown(p); g.cancelCharge(p); },
    () => { p.stun = .04; },
    () => { g.pauseGame(); g.resumeGame(); },
  ]) {
    p.meleeCd = .08;
    g.tryMelee(p);
    interrupt();
    frames(6);
    assert.equal(p.action, null);
    assert.equal(p.meleeCd, 0);
  }
});

test('视野外真实击杀仍计分，震感、慢放和受击提示不泄露命中', () => {
  const match = practice();
  const { g, enemy, pulses } = match;
  enemy.y = 16;
  throwForKill(match);
  normalSpeed(g);
  assert.deepEqual(pulses, ['medium']);
  assert.equal(g.floaters.length, 0);
  assert.equal(g.shake, 0);
});

test('可见击杀先定格再慢放，最后一击更慢更长，下一回合立即恢复', () => {
  const mid = practice(), last = practice(2);
  for (const match of [mid, last]) {
    const { g, frames, pulses, enemy } = match;
    throwForKill(match);
    assert.equal(g.clock.speed, 0);
    assert.deepEqual(pulses, ['medium', 'heavy']);
    assert.equal(g.clock.finish.targets.length, 1);
    assert.equal(g.clock.finish.targets[0].char, enemy.char);
    frames(5);
    assert.ok(g.clock.speed > 0 && g.clock.speed < 1);
  }
  assert.equal(mid.g.state, 'playing');
  assert.equal(mid.g.clock.finish.final, false);
  assert.equal(last.g.state, 'roundover');
  assert.equal(last.g.clock.finish.final, true);
  assert.ok(last.g.clock.speed < mid.g.clock.speed);
  assert.ok(last.g.clock.finish.duration > mid.g.clock.finish.duration);
  last.g.nextRound();
  assert.equal(last.g.state, 'countdown');
  normalSpeed(last.g);
  mid.frames(30);
  normalSpeed(mid.g);
});

test('主动召回或闪避立即打断局中慢放，动作当帧生效', () => {
  for (const recall of [true, false]) {
    const match = practice();
    const { g, p, frames } = match;
    throwForKill(match);
    if (recall) {
      g.primaryDown(p);
      assert.equal(g.ownW(p).state, 'return');
    } else {
      frames(5);
      assert.ok(g.clock.speed < 1);
      g.tryDodge(p);
      assert.equal(p.action.type, 'dodge');
    }
    normalSpeed(g);
  }
});

test('暂停、回到大厅与重开清空击杀特写，不带入下一场', () => {
  for (const reset of ['pauseGame', 'returnMenu', 'newMatch']) {
    const match = practice();
    const { g, frames } = match;
    throwForKill(match);
    assert.ok(g.clock.finish);
    g[reset]();
    normalSpeed(g);
    if (reset === 'pauseGame') g.resumeGame();
    frames(2);
    normalSpeed(g);
  }
});
