import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame } from '../src/game.js';
import { arenaProjection, controlsBelow } from '../src/projection.js';

// Supply only the mini host's initial canvas. Drive the real input handlers
// in logical pixels, as they arrive after orientation and safe-area handling.
globalThis.wx = { createCanvas: () => ({}) };
const { platform } = await import('../src/platform.js');
const { controls, bind } = await import('../src/input.js');
const { hud } = await import('../src/hud.js');
delete globalThis.wx;

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
const desktop = { left: 0, right: 1600, top: 0, bottom: 900, touch: false };
const phone = { left: 95, right: 1853, top: 0, bottom: 854, touch: true };
const tablet = { left: 48, right: 1212, top: 25, bottom: 875, touch: true };

test('两到六人使用同一正交俯角，触屏两种布局均避开整个战场', () => {
  for (let n = 2; n <= 6; n++) {
    const g = createGame();
    g.start(n, 'standard', 0);
    const v = arenaProjection(desktop, g);
    close(v.zy / v.z, 0.8);
    close(v.width / v.height, 1.7 / 0.8);
    assert.ok(v.width >= 1400 && v.oy - v.height / 2 >= 126);
    assert.ok(v.oy + v.height / 2 <= 794);
    assert.equal(controlsBelow(phone, g), false);
    assert.equal(controlsBelow(tablet, g), true);
    for (const r of [phone, tablet]) {
      const { ox, oy, width, height } = arenaProjection(r, g);
      for (const left of [true, false]) {
        g.leftHand = left;
        for (const b of Object.values(controls(r, g))) {
          assert.ok(b.x - b.r >= r.left && b.x + b.r <= r.right);
          assert.ok(b.y - b.r >= r.top && b.y + b.r <= r.bottom);
          assert.ok(Math.abs(b.x - ox) > width / 2 + b.r || b.y > oy + height / 2 + b.r);
        }
      }
    }
  }
});

function setup(t, screen) {
  const g = createGame({ random: () => 0.5 });
  g.start(2, 'standard', 3);
  g.players[1].aiThink = 100;
  g.step(3.25);
  let events;
  t.mock.method(platform, 'listen', (listeners) => { events = listeners; });
  const images = [];
  const r = {
    ...screen, actionsRight: screen.right, logical: (p) => p,
    image: (...args) => images.push(args), line() {}, paint() {}, text() {},
  };
  const ui = { g, r, hit: () => null, icon() {} };
  bind(ui, () => {});
  const pointer = (type, id, point, dx = 0, dy = 0) =>
    events.pointer(type, { id, x: point.x + dx, y: point.y + dy, mouse: !r.touch, button: 0 });
  return { g, ui, images, pointer, key: events.key, p: g.players[0], L: controls(r, g) };
}

test('WASD 斜移、方向键瞄准和鼠标选点与压缩后的画面一致', (t) => {
  const { g, p, key, pointer } = setup(t, desktop);
  const { X, Y } = arenaProjection(desktop, g);
  const start = { x: X(p.x), y: Y(p.y) };
  for (const k of ['w', 'd', 'arrowleft', 'arrowdown']) key('down', k);
  g.step(0.2);
  close(X(p.x) - start.x, start.y - Y(p.y));
  close(Math.atan2(0.8 * Math.sin(p.angle), Math.cos(p.angle)), Math.PI * 0.75);
  for (const k of ['w', 'd', 'arrowleft', 'arrowdown']) key('up', k);
  const point = { x: X(p.x + 3), y: Y(p.y - 6) };
  pointer('move', 1, point);
  key('down', 'q');
  close(X(g.thunders[0].x), point.x);
  close(Y(g.thunders[0].y), point.y);
  pointer('down', 1, point);
  key('down', 'd');
  g.step(0.3);
  pointer('up', 1, point);
  const w = g.ownW(p);
  close(0.8 * w.dy / w.dx, (point.y - Y(p.y)) / (point.x - X(p.x)));
});

test('双指斜推摇杆同时蓄力，画面移动和投射方向分别跟随手指', (t) => {
  const { g, p, pointer, L } = setup(t, phone);
  const { X, Y } = arenaProjection(phone, g);
  const start = { x: X(p.x), y: Y(p.y) };
  pointer('down', 1, L.joy);
  pointer('down', 2, L.main);
  pointer('move', 1, L.joy, 20, -40);
  pointer('move', 2, L.main, -90, -60);
  g.step(0.3);
  close((Y(p.y) - start.y) / (X(p.x) - start.x), -2);
  close(Math.hypot(p.moveX, p.moveY), Math.hypot(g.joy.dx, g.joy.dy));
  pointer('up', 2, L.main, -90, -60);
  const w = g.ownW(p);
  assert.ok(w.dx < 0);
  close(0.8 * w.dy / w.dx, 60 / 90);
});

test('抛掷箭头和来袭预警按各自的屏幕方向旋转', (t) => {
  const { g, p, ui, images, pointer } = setup(t, desktop);
  const { X, Y } = arenaProjection(desktop, g);
  pointer('down', 1, { x: X(p.x + 2), y: Y(p.y - 7) });
  const [a, b] = g.aimPath(p).slice(-2);
  const w = g.ownW(g.players[1]);
  Object.assign(w, {
    state: 'out', x: p.x + 3, y: p.y - 4, speed: 20, dx: -0.6, dy: 0.8,
  });
  hud(ui);
  const arrows = images.filter(([id]) => id === 'icon:arrow');
  const prediction = arrows.find((image) => !image[5].tint);
  const alert = arrows.find((image) => image[5].tint);
  close(prediction[5].rotation, Math.atan2(Y(b.y) - Y(a.y), X(b.x) - X(a.x)));
  close(alert[5].rotation, Math.atan2(Y(w.y) - Y(p.y), X(w.x) - X(p.x)));
});

test('移动中瞄准远处的落雷，椭圆预览与实际施法的中心、范围一致', (t) => {
  const { g, p, ui, images, pointer, L } = setup(t, tablet);
  const { X, Y } = arenaProjection(tablet, g);
  const point = { x: X(p.x + 16), y: Y(p.y - 12) };
  pointer('down', 1, L.skill);
  pointer('move', 1, point);
  pointer('down', 2, L.joy, 75, 0);
  g.step(0.4);
  hud(ui);
  const [, x, y, width, height] = images.find(([id]) => id === 'arena:target');
  pointer('up', 1, point);
  const cast = g.thunders[0];
  const v = arenaProjection(tablet, g);
  close(x, v.X(cast.x));
  close(y, v.Y(cast.y));
  close(width, 2 * cast.r * v.z * 1.06);
  close(height / width, 0.8);
  close(g.dist(p, cast), 10);
  close((y - v.Y(p.y)) / (x - v.X(p.x)), (point.y - v.Y(p.y)) / (point.x - v.X(p.x)));
});
