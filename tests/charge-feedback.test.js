import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { drawArena } from '../src/arena.js';
import { samplePlayer } from '../src/actors.js';

globalThis.wx = { createCanvas: () => ({}) };
const { hud } = await import('../src/hud.js');
const { controls } = await import('../src/input.js');
delete globalThis.wx;

function match() {
  const g = createGame({ random: () => .5 });
  g.start(2, 'standard', 0);
  const [p, enemy] = g.players;
  enemy.aiThink = 100;
  g.step(3.25);
  Object.assign(p, { x: 0, y: 0 });
  Object.assign(enemy, { char: 1, x: 9, y: 0 });
  const textures = new Set();
  let images, labels;
  const r = {
    textures,
    w: 1600, h: 900, left: 0, top: 0, right: 1600, actionsRight: 1600, bottom: 900, touch: true,
    paint(key) { textures.add(key); },
    image(key, x, y, w, h, options) { images.push({ key, x, y, w, h, options }); },
    text(value) { labels.push(value); },
    line() {}, rect() {},
  };
  function draw(reduced = false) {
    g.reducedShake = reduced;
    images = [];
    labels = [];
    drawArena(r, g);
    hud({ r, g, icon() {} });
    const frame = images;
    return {
      labels, textures: textures.size,
      all: key => frame.filter(i => i.key === key),
      last: key => frame.findLast(i => i.key === key),
    };
  }
  return { g, p, enemy, r, draw };
}

test('本机蓄力时手套和神兵同步增强颤动，镜头、瞄准、对手和原始骨骼保持不变', () => {
  const { g, p, enemy, draw } = match();
  g.primaryDown(p);
  g.primaryDown(enemy);
  enemy.charge.t = g.C.fullCharge;
  function displacement(t) {
    p.charge.t = t;
    const path = g.aimPath(p);
    const pose = samplePlayer(g, p).inspect();
    const normal = draw(), quiet = draw(true);
    assert.deepEqual(samplePlayer(g, p).inspect(), pose);
    assert.deepEqual(g.aimPath(p), path);
    for (const key of ['arena:player', 'hero:body0', 'hero:head0', 'hero:fist1', 'arena:weapon1'])
      assert.deepEqual(normal.last(key), quiet.last(key), key);
    const hand = normal.last('hero:fist0'), still = quiet.last('hero:fist0');
    const weapon = normal.last('arena:weapon0'), base = quiet.last('arena:weapon0');
    const reach = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    assert.ok(Math.abs(reach(hand, weapon) - reach(still, base)) < 1e-6);
    return reach(hand, still);
  }
  assert.equal(displacement(0), 0);
  const early = displacement(g.C.fullCharge / 4);
  assert.ok(early > 0 && displacement(g.C.fullCharge) > early * 5);
});

test('满蓄力只有一次脉冲，按键同步展示蓄力、满蓄力、衰减和取消，左右手共用纹理', () => {
  const { g, p, r, draw } = match();
  g.primaryDown(p);
  p.charge.t = g.C.fullCharge / 2;
  const early = draw();
  const button = controls(r, g).main;
  const tip = early.last('hud:charge-tip');
  assert.ok(Math.abs(tip.x - button.x) < .01 && tip.y > button.y);
  assert.ok(early.labels.includes('蓄力'));
  p.charge.t = g.C.fullCharge;
  const full = draw();
  assert.equal(full.all('arena:charged').length, 1);
  assert.ok(full.labels.includes('松手！'));
  const quiet = draw(true);
  assert.equal(quiet.all('arena:charged').length, 0);
  assert.ok(quiet.labels.includes('松手！'));
  assert.ok(quiet.last('hud:charge-tip').w < full.last('hud:charge-tip').w);
  p.charge.t = g.C.fullEnd;
  assert.equal(draw().all('arena:charged').length, 0);
  assert.ok(draw().labels.includes('松手！'));
  p.charge.t = g.C.decayEnd;
  g.leftHand = true;
  const late = draw();
  assert.equal(late.last('hud:charge-track').x, controls(r, g).main.x);
  assert.ok(late.labels.includes('衰减'));
  assert.equal(late.textures, full.textures);
  p.charge.t = g.C.fullCharge;
  p.charge.cancel = true;
  const cancel = draw();
  assert.ok(cancel.labels.includes('松开取消'));
  assert.equal(cancel.all('arena:charged').length, 0);
  g.primaryUp(p);
  assert.equal(draw().all('arena:release').length, 0);
});

test('投掷后手臂沿出手方向反推，即使转身也不反向，减震和动作结束后恢复', () => {
  const { g, p, draw } = match();
  const angle = Math.atan2(4, -3);
  g.launch(p, angle, g.C.fullCharge);
  g.step(.05);
  p.angle = 0;
  const normal = draw(), quiet = draw(true);
  const hand = normal.last('hero:fist0'), still = quiet.last('hero:fist0');
  const dx = hand.x - still.x, dy = hand.y - still.y;
  assert.ok(dx > 0 && dy < 0);
  assert.ok(Math.abs(dy / dx + .8 * 4 / 3) < 1e-6);
  assert.deepEqual(normal.last('arena:player'), quiet.last('arena:player'));
  assert.equal(normal.all('arena:release').length, 1);
  assert.equal(quiet.all('arena:release').length, 0);
  g.step(.16);
  assert.deepEqual(draw().last('hero:fist0'), draw(true).last('hero:fist0'));
  assert.equal(draw().all('arena:release').length, 0);
});

test('视野外的对手蓄力或投掷不会泄露蓄力脉冲、手套与后坐特效', () => {
  const { g, enemy, draw } = match();
  enemy.x = 16;
  g.primaryDown(enemy);
  enemy.charge.t = g.C.fullCharge;
  const full = draw();
  assert.equal(full.all('arena:charged').length, 0);
  assert.equal(full.all('hero:fist1').length, 0);
  g.primaryUp(enemy);
  assert.equal(draw().all('arena:release').length, 0);
});
