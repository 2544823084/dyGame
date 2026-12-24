import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame } from '../src/game.js';

globalThis.wx = { createCanvas: () => ({}) };
const { platform } = await import('../src/platform.js');
const { bind, controls } = await import('../src/input.js');
const { hud } = await import('../src/hud.js');
delete globalThis.wx;

function setup(t, touch = false, leftHand = false) {
  const g = createGame({ random: () => .5 });
  g.start(2, 'standard', 0);
  g.players[1].aiThink = 100;
  g.leftHand = leftHand;
  g.step(3.25);
  const p = g.players[0], w = g.ownW(p);
  p.angle = 0;
  let events;
  t.mock.method(platform, 'listen', listeners => { events = listeners; });
  const labels = [], images = [];
  const r = {
    touch, w: 1600, h: 900, left: 0, right: 1600, top: 0, bottom: 900, actionsRight: 1600,
    logical: p => p, paint() {}, line() {}, rect() {},
    text: value => labels.push(value), image: (...args) => images.push(args),
  };
  const ui = { g, r, hit: () => null, icon() {}, button() {} };
  bind(ui, () => {});
  const buttons = controls(r, g);
  function press(type, key = 'left', id = 1) {
    if (key === 'k' || key === 'e') return events.key(type, key, false);
    const target = touch ? buttons[key] : { x: 1150, y: 450 };
    events.pointer(type, { ...target, id, button: key === 'right' ? 2 : 0, mouse: !touch });
  }
  const tap = key => {
    press('down', key);
    press('up', key);
  };
  const draw = () => {
    images.length = labels.length = 0;
    hud(ui);
    return labels;
  };
  return { g, p, w, press, tap, draw, images };
}

for (const [action, name] of [
  ['left', '左键'], ['right', '右键'], ['k', 'K 键'], ['main', '触屏'], ['main', '左手触屏'],
]) {
  test(name + '可在飞行或停驻时按下召回，松开和重报不重复投掷', t => {
    const touch = action === 'main';
    const { g, p, w, press, tap, draw } = setup(t, touch, name === '左手触屏');
    for (const parked of [false, true]) {
      tap(action === 'right' ? 'left' : action);
      assert.equal(w.state, 'out');
      assert.equal(w.maxDistance, g.chargeInfo(0).range);
      g.step(parked ? 4 : .15);
      assert.equal(w.state, parked ? 'parked' : 'out');
      const labels = draw();
      assert.ok(labels.includes('召回'));
      if (!touch) assert.ok(labels.includes('左键/右键/K'));
      p.angle = 1.8;
      press('down', action);
      assert.equal(w.state, 'return');
      assert.equal(g.chargePointer, null);
      assert.equal(p.angle, 1.8);
      assert.ok(draw().includes('回程中'));
      g.step(.85);
      assert.equal(w.state, 'held');
      if (touch || action === 'k') press('down', action);
      assert.equal(p.charge, null);
      press('up', action);
      assert.equal(w.state, 'held');
    }
  });
}

test('右键取消键盘蓄力，弹反期间所有按键都不能强制召回', t => {
  const { g, p, w, press, tap, draw } = setup(t);
  press('down', 'k');
  g.step(.9);
  assert.ok(p.charge);
  tap('right');
  press('up', 'k');
  assert.equal(w.state, 'held');
  assert.equal(p.charge, null);
  tap('left');
  w.rally = 1;
  assert.ok(draw().includes('弹反中'));
  assert.ok(!draw().includes('召回'));
  for (const key of ['left', 'right', 'k']) {
    tap(key);
    assert.equal(w.state, 'out');
    assert.equal(w.rally, 1);
  }
});

for (const touch of [false, true]) {
  test((touch ? '触屏' : '键鼠') + '被击落不能召回，落地后须主动拾取', t => {
    const { p, w, tap, draw } = setup(t, touch);
    for (const state of ['knocked', 'dropped']) {
      Object.assign(w, { x: p.x + .5, y: p.y, state });
      for (const key of touch ? ['main'] : ['left', 'right', 'k']) {
        tap(key);
        assert.equal(w.state, state);
        assert.equal(p.charge, null);
      }
      const labels = draw();
      assert.ok(!labels.includes('召回'));
      assert.ok(labels.includes(state === 'knocked' ? '被击落' : '需拾取'));
    }
    tap(touch ? 'pick' : 'e');
    assert.equal(w.state, 'held');
  });
}

test('屏幕外停驻指向自己的最近落点，敌方、被扣押与观战都不显示指向', t => {
  const { g, p, w, draw, images } = setup(t);
  const q = g.players[1];
  const arrow = () => images.find(([key, , , , , opt]) => key === 'icon:arrow' && opt?.tint === 0x58ffdc);
  p.x = g.map.width / 2 - 1;
  Object.assign(w, { state: 'parked', x: p.x + 42 - g.map.width, y: p.y });
  assert.ok(draw().includes('待召回 · 42 米'));
  assert.equal(arrow()[5].rotation, 0);
  Object.assign(g.ownW(q), { state: 'parked', x: q.x + 42, y: q.y });
  for (const state of ['detained', 'knocked', 'dropped', 'held']) {
    w.state = state;
    draw();
    assert.ok(!arrow());
  }
  p.alive = false;
  g.observerId = q.id;
  draw();
  assert.ok(!arrow());
});
