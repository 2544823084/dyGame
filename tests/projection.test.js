import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawArena } from '../src/arena.js';
import { createGame } from '../src/game.js';
import { SIGHT_RADIUS } from '../src/vision.js';
import { arenaProjection, controlsBelow } from '../src/projection.js';
import { wrap } from '../src/world.js';

// Supply only the mini host's initial canvas. Drive the real input handlers
// in logical pixels, as they arrive after orientation and safe-area handling.
globalThis.wx = { createCanvas: () => ({}) };
const { platform } = await import('../src/platform.js');
const { controls, bind } = await import('../src/input.js');
const { hud } = await import('../src/hud.js');
const { Interface } = await import('../src/interface.js');
const { Scene } = await import('../src/render.js');
delete globalThis.wx;

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
const desktop = { w: 1600, h: 900, left: 0, right: 1600, top: 0, bottom: 900, touch: false };
const phone = { w: 1920, h: 900, left: 95, right: 1853, top: 0, bottom: 854, touch: true };
const tablet = { w: 1260, h: 900, left: 48, right: 1212, top: 25, bottom: 875, touch: true };

test('手机、平板和桌面分别缩放战斗镜头与角色，侦察范围仍为 15 米', () => {
  const g = createGame();
  g.start(2, 'standard', 0);
  const [p, q] = g.players;
  const fit = desktop.h / (2 * 15 * .8 + 7);
  for (const screen of [desktop, phone, tablet]) {
    const v = arenaProjection(screen, g);
    const zoom = screen.touch ? .60 : .82;
    close(v.z / fit, zoom);
    close(v.zy / fit, zoom * .8);
    close(v.spriteScale, fit * (screen.touch ? .54 : .67) / 26);
    Object.assign(q, { x: p.x + 15, y: p.y });
    assert.ok(g.visible(p, q));
    q.x += .01;
    assert.ok(v.X(q.x) < screen.right);
    assert.equal(g.visible(p, q), false);
  }
});

test('两到六人场景保持同一俯角和视距，观战切换与地图边角始终精确居中', () => {
  for (let n = 2; n <= 6; n++) {
    const g = createGame();
    g.start(n, 'standard', 0);
    const { width, height } = g.map;
    for (const r of [desktop, phone, tablet]) {
      for (const p of g.players) {
        g.observerId = p.id;
        for (const x of [-width / 2, width / 2]) {
          for (const y of [-height / 2, height / 2]) {
            Object.assign(p, { x, y });
            const v = arenaProjection(r, g);
            assert.equal(v.X(x), r.w / 2);
            assert.equal(v.Y(y), r.h / 2);
            assert.deepEqual(v.world({ x: r.w / 2, y: r.h / 2 }), { x, y });
            close(v.ox, r.w / 2 - x * v.z);
            close(v.oy, r.h / 2 - y * v.zy);
            close(wrap(v.X(0) - v.ox, v.width), 0);
            close(wrap(v.Y(0) - v.oy, v.height), 0);
            close(v.zy / v.z, 0.8);
            close(v.width, width * v.z);
            close(v.height, height * v.zy);
            assert.ok(v.X(x + SIGHT_RADIUS) < r.right);
            assert.ok(v.Y(y - SIGHT_RADIUS) > r.top);
            const hit = v.world({ x: v.X(-x), y: v.Y(-y) });
            close(hit.x, x);
            close(hit.y, y);
          }
        }
      }
    }
  }
});

test('手机横竖屏、窄平板和超宽屏的四个边角均属于战斗视口，完整画布中心跟随玩家', (t) => {
  const g = createGame();
  g.start(2, 'standard', 0);
  const p = g.players[0];
  const r = Object.assign(Object.create(Scene.prototype), {
    touch: true, labels: new Map(), frame: 1,
    stage: { scale: { set() {} }, position: { set() {} } },
    rect() { assert.fail('战斗视口不能被留边色块遮挡'); },
  });
  const size = { dpr: 2, top: 0, right: 0, left: 0, bottom: 0, capsule: null };
  t.mock.method(platform, 'size', () => size);
  for (const [width, height] of [[844, 390], [390, 844], [1024, 900], [1024, 1024], [2560, 720]]) {
    Object.assign(size, { width, height });
    r.resize();
    const v = arenaProjection(r, g);
    close(v.viewportWidth, Math.max(width, height) / r.scale);
    close(v.viewportHeight, Math.min(width, height) / r.scale);
    assert.ok(v.viewportWidth < v.width && v.viewportHeight < v.height);
    if (Math.max(width, height) === 844) {
      const metresWide = v.viewportWidth / v.z, metresHigh = v.viewportHeight / v.zy;
      assert.ok(metresWide > 111 && metresWide < 112);
      assert.ok(metresHigh > 64 && metresHigh < 65);
      const L = controls(r, g);
      assert.ok(2 * L.joy.r * r.scale >= 90);
      assert.ok(2 * L.main.r * r.scale >= 70);
    }
    const center = r.logical({ x: width / 2, y: height / 2 });
    close(v.X(p.x), center.x);
    close(v.Y(p.y), center.y);
    for (const x of [0, width]) for (const y of [0, height]) {
      const point = r.logical({ x, y });
      close(Math.abs(point.x - center.x), v.viewportWidth / 2);
      close(Math.abs(point.y - center.y), v.viewportHeight / 2);
      const target = v.world(point);
      close(v.X(target.x), point.x);
      close(v.Y(target.y), point.y);
    }
    r.end();
  }
});

test('四个接缝处投影选最近的副本，反投影保留鼠标所在的一侧', () => {
  const g = createGame();
  g.start(2, 'standard', 0);
  const { width, height } = g.map;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = sx * (width / 2 - 1), y = sy * (height / 2 - 1);
    Object.assign(g.players[0], { x, y });
    for (const r of [desktop, phone, tablet]) {
      const v = arenaProjection(r, g);
      close(v.X(-x), r.w / 2 + sx * 2 * v.z);
      close(v.Y(-y), r.h / 2 + sy * 2 * v.zy);
      const point = v.world({ x: v.X(-x), y: v.Y(-y) });
      close(point.x, x + sx * 2);
      close(point.y, y + sy * 2);
      close(v.X(point.x), v.X(-x));
      close(v.Y(point.y), v.Y(-y));
    }
  }
});

test('不对称安全区、左右手切换和震屏均不改变镜头中心', () => {
  const g = createGame();
  g.start(4, 'standard', 0);
  const p = g.players[0];
  assert.equal(controlsBelow(phone), false);
  assert.equal(controlsBelow(tablet), true);
  for (const r of [phone, tablet]) {
    for (const left of [true, false]) {
      g.leftHand = left;
      const v = arenaProjection(r, { ...g, shake: 40, reducedShake: false, globalT: 0.56 });
      assert.equal(v.X(p.x), r.w / 2);
      assert.equal(v.Y(p.y), r.h / 2);
      for (const b of Object.values(controls(r, g))) {
        assert.ok(b.x - b.r >= r.left && b.x + b.r <= r.right);
        assert.ok(b.y - b.r >= r.top && b.y + b.r <= r.bottom);
        if (!controlsBelow(r)) assert.ok(Math.abs(b.x - r.w / 2) > SIGHT_RADIUS * v.z + b.r);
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
    ...screen, textures: new Map(), rect() {}, actionsRight: screen.right, logical: (p) => p,
    image: (...args) => images.push(args), line() {}, paint() {}, text() {},
  };
  const ui = { g, r, hit: () => null, icon() {}, spectator: Interface.prototype.spectator };
  bind(ui, () => {});
  const pointer = (type, id, point, dx = 0, dy = 0) =>
    events.pointer(type, { id, x: point.x + dx, y: point.y + dy, mouse: !r.touch, button: 0 });
  return { g, ui, images, pointer, events, key: events.key, p: g.players[0], L: controls(r, g) };
}

test('超宽屏为避开地图接缝适度收近镜头，人物、血条和触控尺寸保持稳定', (t) => {
  for (const screen of [phone, desktop]) {
    const { g, p, ui, images } = setup(t, screen);
    const r = ui.r;
    const draw = () => {
      images.length = 0;
      drawArena(r, g);
      const size = key => images.find(([id]) => id === key).slice(3, 5);
      return {
        view: arenaProjection(r, g), head: size('hero:head' + p.char),
        health: size('arena:you'), buttons: controls(r, g),
      };
    };
    const normal = draw();
    r.viewportWidth = 3200;
    const wide = draw();
    assert.ok(wide.view.z > normal.view.z);
    close(wide.view.width, r.viewportWidth + 2);
    close(wide.view.spriteScale, normal.view.spriteScale);
    assert.deepEqual(wide.head, normal.head);
    assert.deepEqual(wide.health, [82, 28]);
    assert.deepEqual(wide.buttons, normal.buttons);
  }
});

test('极宽触屏超出地图周期仍只显示一份角色，跨缝瞄准保留触点方向', (t) => {
  const wide = { ...phone, w: 2300, right: 2300, viewportWidth: 4500 };
  const { g, p, ui, images, pointer, L } = setup(t, wide);
  const q = g.players[1];
  Object.assign(p, { x: g.map.width / 2 - 1, y: g.map.height / 2 - 1 });
  Object.assign(q, { x: -p.x, y: -p.y });
  const v = arenaProjection(wide, g);
  assert.ok(v.viewportWidth > v.width);
  assert.ok(v.Y(p.y + SIGHT_RADIUS) < wide.bottom);
  drawArena(ui.r, g);
  for (const hero of [p, q])
    assert.equal(images.filter(([key]) => key === 'hero:head' + hero.char).length, 1);
  const finger = { x: wide.w / 2 + v.viewportWidth / 2 - 5, y: wide.h / 2 + 200 };
  pointer('down', 1, L.skill);
  pointer('up', 1, finger);
  const [cast] = g.thunders;
  close(g.dist(p, cast), 10);
  const angle = (x, y) => Math.atan2(y - wide.h / 2, x - wide.w / 2);
  close(angle(v.X(cast.x), v.Y(cast.y)), angle(finger.x, finger.y));
});

test('阵亡后按 Tab 跳过已淘汰玩家，镜头立即移至下一个观战目标', (t) => {
  const { g, key } = setup(t, desktop);
  g.start(4, 'standard', 0);
  g.step(3.25);
  g.players[0].alive = g.players[2].alive = false;
  g.observerId = 1;
  for (const id of [3, 1]) {
    key('down', 'tab');
    assert.equal(g.observerId, id);
    const v = arenaProjection(desktop, g);
    assert.equal(v.X(g.players[id].x), desktop.w / 2);
    assert.equal(v.Y(g.players[id].y), desktop.h / 2);
  }
});

test('WASD 斜移、方向键瞄准和鼠标选点与压缩后的画面一致', (t) => {
  const { g, p, key, pointer } = setup(t, desktop);
  const { X, Y } = arenaProjection(desktop, g);
  const start = { x: X(p.x), y: Y(p.y) };
  for (const k of ['w', 'd', 'arrowleft', 'arrowdown']) key('down', k);
  g.step(0.2);
  close(X(p.x) - start.x, start.y - Y(p.y));
  close(Math.atan2(0.8 * Math.sin(p.angle), Math.cos(p.angle)), Math.PI * 0.75);
  for (const k of ['w', 'd', 'arrowleft', 'arrowdown']) key('up', k);
  const after = arenaProjection(desktop, g);
  assert.equal(after.X(p.x), start.x);
  assert.equal(after.Y(p.y), start.y);
  const point = { x: after.X(p.x + 3), y: after.Y(p.y - 6) };
  pointer('move', 1, point);
  key('down', 'q');
  close(after.X(g.thunders[0].x), point.x);
  close(after.Y(g.thunders[0].y), point.y);
  pointer('down', 1, point);
  key('down', 'd');
  g.step(0.3);
  close(p.charge.angle, Math.atan2(-6, 3));
  pointer('up', 1, point);
  const w = g.ownW(p);
  close(0.8 * w.dy / w.dx, (point.y - start.y) / (point.x - start.x));
});

test('鼠标跨越地图两条接缝施放落雷，角色穿过拐角仍保持蓄力方向', (t) => {
  const { g, p, pointer, key } = setup(t, desktop);
  Object.assign(p, { x: g.map.width / 2 - .1, y: g.map.height / 2 - .1 });
  const v = arenaProjection(desktop, g);
  const cursor = { x: desktop.w / 2 + 3 * v.z, y: desktop.h / 2 + 4 * v.zy };
  pointer('move', 1, cursor);
  key('down', 'q');
  close(v.X(g.thunders[0].x), cursor.x);
  close(v.Y(g.thunders[0].y), cursor.y);
  pointer('down', 1, cursor);
  key('down', 'd');
  key('down', 's');
  g.step(.3);
  assert.ok(p.x < 0 && p.y < 0);
  close(p.charge.angle, Math.atan2(4, 3));
  pointer('up', 1, cursor);
  const w = g.ownW(p);
  close(Math.atan2(w.dy, w.dx), Math.atan2(4, 3));
});

test('超宽屏边缘点击超过半张地图时，落雷遵循光标方向与技能射程', (t) => {
  const wide = { ...desktop, w: 2300, right: 2300, viewportWidth: 4500 };
  const { g, p, pointer, key } = setup(t, wide);
  const v = arenaProjection(wide, g);
  const cursor = { x: wide.w / 2 + wide.viewportWidth / 2 - 5, y: wide.h / 2 + 100 };
  assert.ok(v.world(cursor).x - p.x > g.map.width / 2);
  pointer('move', 1, cursor);
  key('down', 'q');
  const [cast] = g.thunders;
  close(g.dist(p, cast), 10);
  const angle = (x, y) => Math.atan2(y - wide.h / 2, x - wide.w / 2);
  close(angle(v.X(cast.x), v.Y(cast.y)), angle(cursor.x, cursor.y));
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
  const after = arenaProjection(phone, g);
  assert.equal(after.X(p.x), start.x);
  assert.equal(after.Y(p.y), start.y);
  close((Y(p.y) - start.y) / (X(p.x) - start.x), -2);
  close(Math.hypot(p.moveX, p.moveY), Math.hypot(g.joy.dx, g.joy.dy));
  pointer('up', 2, L.main, -90, -60);
  const w = g.ownW(p);
  assert.ok(w.dx < 0);
  close(0.8 * w.dy / w.dx, 60 / 90);
});

test('摇杆越过死区后连续加速，斜推后同帧闪避不会沿用旧方向', (t) => {
  const { g, p, pointer, L } = setup(t, phone);
  pointer('down', 0, L.joy);
  const speed = () => Math.hypot(p.moveX, p.moveY);
  for (const d of [0, 3, 5]) {
    pointer('move', 0, L.joy, d, 0);
    close(speed(), 0);
  }
  pointer('move', 0, L.joy, 5.1, 0);
  assert.ok(speed() > 0 && speed() < .005);
  pointer('move', 0, L.joy, 15, 0);
  assert.ok(speed() > .3 && speed() < .4);
  pointer('move', 0, L.joy, 30, 0);
  assert.ok(speed() > .65 && speed() < .75);
  pointer('move', 0, L.joy, 52, 0);
  close(speed(), 1);
  pointer('move', 0, L.joy, -80, 60);
  close(speed(), 1);
  close(.8 * p.moveY / p.moveX, -60 / 80);
  pointer('down', 2, L.dodge);
  close(p.action.angle, Math.atan2(60 / .8, -80));
  pointer('up', 0, L.joy);
  close(speed(), 0);
});

test('跟随摇杆在移动侧空白区落点起步，长滑后短距离反向，抬指归位', (t) => {
  const { g, p, pointer, ui, images } = setup(t, phone);
  assert.equal(g.joystickMode, 'follow');
  for (const left of [false, true]) {
    g.leftHand = left;
    const home = controls(phone, g).joy;
    const start = { x: left ? phone.right - 380 : phone.left + 380, y: phone.bottom - 224 };
    const dir = left ? -1 : 1;
    pointer('down', 0, start);
    assert.equal(g.joy.id, 0);
    assert.equal(g.lookPointer, null);
    close(p.moveX, 0);
    close(controls(phone, g).joy.x, start.x);
    pointer('move', 0, start, 200 * dir);
    close(p.moveX, dir);
    const moved = controls(phone, g).joy;
    assert.ok((moved.x - start.x) * dir > 130);
    images.length = 0;
    hud(ui);
    const [, x, y] = images.find(([id]) => id === 'hud:stick-base');
    close(x, moved.x);
    close(y, moved.y);
    pointer('move', 0, start, 90 * dir);
    close(p.moveX, -dir);
    pointer('up', 0, start);
    close(p.moveX, 0);
    assert.deepEqual(controls(phone, g).joy, home);
  }
});

test('跟随摇杆贴边起手不漂移，法宝和放下优先响应，切后台清除触点', t => {
  const { g, p, L, events, pointer } = setup(t, tablet);
  p.artifact = '照妖镜';
  pointer('down', 1, L.artifact, 0, 40);
  assert.equal(g.joy.id, null);
  assert.ok(!p.artifact);
  p.detain = 1;
  pointer('down', 2, L.drop, 0, 40);
  assert.equal(g.dropPointer.id, 2);
  pointer('up', 2, L.drop, 0, 40);
  const edge = { x: tablet.left + 3, y: tablet.bottom - 4 };
  pointer('down', 3, edge);
  close(Math.hypot(p.moveX, p.moveY), 0);
  pointer('move', 3, edge, 0, -90);
  close(p.moveY, -1);
  const { joy } = controls(tablet, g);
  assert.ok(joy.x - joy.r >= tablet.left && joy.y + joy.r <= tablet.bottom);
  events.hide();
  assert.equal(g.joy.id, null);
  assert.equal(g.joy.origin, null);
  assert.deepEqual(controls(tablet, g).joy, L.joy);
});

test('固定摇杆按外圈直接跑动，越界拖动不改变中心，空白区保留转向', t => {
  const { g, p, L, pointer } = setup(t, phone);
  g.joystickMode = 'fixed';
  pointer('down', 1, L.joy, 200);
  assert.equal(g.lookPointer.id, 1);
  pointer('up', 1, L.joy, 200);
  pointer('down', 2, L.joy, -92);
  close(p.moveX, -1);
  pointer('move', 2, L.joy, 300);
  close(p.moveX, 1);
  assert.deepEqual(controls(phone, g).joy, L.joy);
  pointer('cancel', 2, L.joy);
  close(p.moveX, 0);
});

test('左右手的触屏按键连同外延热区都有间隔，窄屏和手机都能就近投掷', () => {
  const g = createGame();
  for (const screen of [phone, tablet, { ...phone, w: 1600, right: 1505 }]) {
    for (const left of [false, true]) {
      g.leftHand = left;
      const L = controls(screen, g);
      assert.ok(L.main.r >= 96 && L.joy.r >= 120);
      // Pickup and cancel never appear together.
      const { cancel, ...other } = L;
      assert.deepEqual(L.pick, cancel);
      const buttons = Object.values(other);
      for (const [i, a] of buttons.entries()) {
        assert.ok(a.r >= 60);
        for (const b of buttons.slice(i + 1))
          assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r + 16);
      }
    }
  }
});

test('即点即投和蓄力后松手都采用抬指位置，即使没有收到拖动帧', (t) => {
  const { g, p, pointer, L } = setup(t, tablet);
  const w = g.ownW(p);
  pointer('down', 1, L.main);
  pointer('up', 1, L.main, -90, 42);
  assert.equal(w.state, 'out');
  close(w.maxDistance, g.chargeInfo(0).range);
  close(Math.atan2(w.dy, w.dx), Math.atan2(42 / .8, -90));
  g.step(.1);
  pointer('down', 3, L.main);
  pointer('up', 3, L.main);
  g.step(.8);
  assert.equal(w.state, 'held');
  pointer('down', 2, L.main);
  g.step(.3);
  pointer('up', 2, L.main, -90, 42);
  assert.equal(w.state, 'out');
  assert.ok(w.maxDistance > g.chargeInfo(0).range);
  close(Math.atan2(w.dy, w.dx), Math.atan2(42 / .8, -90));
});

test('蓄力轻微抖动不改朝向，收回手指时保持最近瞄准', (t) => {
  const { g, p, pointer, L } = setup(t, phone);
  p.angle = .41;
  pointer('down', 1, L.main);
  pointer('move', 1, L.main, 5, -8);
  close(p.charge.angle, .41);
  pointer('move', 1, L.main, -60, -42);
  g.step(.25);
  pointer('up', 1, L.main, 8, 9);
  const w = g.ownW(p);
  close(Math.atan2(w.dy, w.dx), Math.atan2(-42 / .8, -60));
});

test('投掷的取消区按实际抬指位置判定，可从取消区直接划出投掷', (t) => {
  const { g, p, pointer, L } = setup(t, phone);
  const w = g.ownW(p);
  pointer('down', 1, L.main);
  pointer('move', 1, L.main, 77, 10);
  g.step(.25);
  pointer('up', 1, L.cancel);
  assert.equal(w.state, 'held');
  assert.equal(g.chargePointer, null);
  pointer('down', 2, L.main);
  g.step(.25);
  pointer('move', 2, L.cancel);
  assert.equal(p.charge.cancel, true);
  pointer('up', 2, L.main, -53, -79);
  assert.equal(w.state, 'out');
  close(Math.atan2(w.dy, w.dx), Math.atan2(-79 / .8, -53));
});

test('双指独立取消，重复上报已按下的手指不抢占控制，切后台不残留蓄力', (t) => {
  const { g, p, pointer, events, L } = setup(t, phone);
  pointer('down', 1, L.joy, 70, 0);
  pointer('down', 1, L.main);
  assert.equal(p.charge, null);
  pointer('down', 2, L.main);
  pointer('down', 3, L.joy);
  assert.equal(g.lookPointer, null);
  g.step(.25);
  pointer('cancel', 2, L.main);
  assert.equal(g.ownW(p).state, 'held');
  assert.equal(g.joy.id, 1);
  pointer('down', 4, L.main);
  pointer('cancel', 1, L.joy);
  assert.equal(g.chargePointer.id, 4);
  assert.equal(g.joy.id, null);
  pointer('down', 5, L.cancel);
  assert.equal(p.charge, null);
  pointer('down', 6, L.main);
  pointer('up', 4, L.main);
  assert.equal(g.chargePointer.id, 6);
  g.step(.25);
  events.hide();
  assert.equal(g.state, 'paused');
  g.resumeGame();
  pointer('up', 6, L.main);
  assert.equal(g.chargePointer, null);
  assert.equal(g.ownW(p).state, 'held');
});

test('方向键立刻瞄准，键鼠共用投掷时只有发起蓄力的按键能松手', (t) => {
  const { g, p, key, pointer } = setup(t, desktop);
  const cursor = { x: 975, y: 600 };
  pointer('down', 1, cursor);
  g.step(.25);
  key('down', 'k');
  key('up', 'k');
  assert.ok(p.charge);
  key('down', 'arrowleft');
  key('down', 'arrowup');
  pointer('move', 1, cursor, 3, 6);
  const expected = Math.atan2(-1 / .8, -1);
  close(p.charge.angle, expected);
  pointer('up', 1, cursor);
  const w = g.ownW(p);
  close(Math.atan2(w.dy, w.dx), expected);
});

test('按住 K 时鼠标抬起不提前出手，松开方向键后按最后瞄准角投掷', (t) => {
  const { g, p, key, pointer } = setup(t, desktop);
  key('down', 'k');
  g.step(.25);
  const cursor = { x: 820, y: 660 };
  pointer('down', 1, cursor);
  pointer('up', 1, cursor);
  assert.ok(p.charge);
  key('down', 'arrowright');
  key('up', 'arrowright');
  key('up', 'k');
  close(g.ownW(p).dx, 1);
  close(g.ownW(p).dy, 0);
});

test('按住左键时右键取消蓄力，松手不投掷，单按右键仍可召回', (t) => {
  const { g, p, pointer, events } = setup(t, desktop);
  const cursor = { x: 945, y: 500 };
  const secondary = { ...cursor, id: 1, mouse: true, button: 2 };
  pointer('down', 1, cursor);
  g.step(.25);
  events.pointer('move', secondary);
  assert.equal(p.charge, null);
  assert.equal(g.chargePointer, null);
  pointer('up', 1, cursor);
  assert.equal(g.ownW(p).state, 'held');
  pointer('down', 1, cursor);
  g.step(.25);
  pointer('up', 1, cursor);
  assert.equal(g.ownW(p).state, 'out');
  events.pointer('down', secondary);
  assert.equal(g.ownW(p).state, 'return');
});

test('同帧按下移动与挥击时用最新朝向，重复键不重复施放', (t) => {
  const { p, key } = setup(t, desktop);
  key('down', 'a');
  key('down', 's');
  key('down', 'j', true);
  assert.equal(p.action, null);
  key('down', 'j');
  close(p.action.angle, Math.atan2(1 / .8, -1));
  key('up', 's');
  close(p.moveY, 0);
  close(p.moveX, -1);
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
  drawArena(ui.r, g);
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
  pointer('down', 2, L.joy);
  pointer('move', 2, L.joy, 75, 0);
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

test('按住落雷指示点走过接缝时，近距离点击保持在手指下方', (t) => {
  const { g, p, ui, images, pointer, L } = setup(t, tablet);
  g.joystickMode = 'fixed';
  Object.assign(p, { x: g.map.width / 2 - .1, y: -g.map.height / 2 + .1 });
  const finger = { x: tablet.w / 2 - 80, y: tablet.h / 2 + 52 };
  pointer('down', 1, L.skill);
  pointer('move', 1, finger);
  pointer('down', 2, L.joy, 62, -42);
  g.step(0.35);
  assert.ok(p.x < 0 && p.y > 0);
  hud(ui);
  const [, x, y] = images.find(([id]) => id === 'arena:target');
  close(x, finger.x);
  close(y, finger.y);
  pointer('up', 1, finger);
  const v = arenaProjection(tablet, g);
  close(v.X(g.thunders[0].x), finger.x);
  close(v.Y(g.thunders[0].y), finger.y);
});

test('视野外的敌人不会吸附鼠标弹道或雷震子落点', (t) => {
  const { g, p, pointer, key } = setup(t, desktop);
  const enemy = g.players[1];
  Object.assign(enemy, { x: p.x + 4, y: p.y - 16 });
  assert.equal(g.visible(p, enemy), false);
  const v = arenaProjection(desktop, g);
  const cursor = { x: v.X(p.x + 2), y: v.Y(p.y - 16) };
  pointer('move', 1, cursor);
  key('down', 'q');
  const cast = g.thunders[0];
  close(g.dist(p, cast), 10);
  close((cast.x - p.x) / (cast.y - p.y), -2 / 16);
  pointer('down', 1, cursor);
  const preview = g.aimPath(p);
  enemy.x -= 9;
  assert.equal(g.visible(p, enemy), false);
  assert.deepEqual(g.aimPath(p), preview);
  close(p.charge.angle, Math.atan2(-16, 2));
});

test('触控施法采用释放事件的最新位置，取消拖动不会施法', (t) => {
  const { g, pointer, L } = setup(t, tablet);
  const center = { x: tablet.w / 2, y: tablet.h / 2 };
  pointer('down', 1, L.skill);
  pointer('move', 1, center, 60, 15);
  pointer('cancel', 1, center);
  assert.equal(g.thunders.length, 0);
  pointer('down', 2, L.skill);
  pointer('move', 2, center, 60, 15);
  pointer('up', 2, center, 105, 30);
  const v = arenaProjection(tablet, g);
  close(v.X(g.thunders[0].x), center.x + 105);
  close(v.Y(g.thunders[0].y), center.y + 30);
});

test('落雷按钮上的微小抖动视为原地点按，第二根手指不能接管技能', (t) => {
  const { g, p, pointer, L } = setup(t, phone);
  pointer('down', 1, L.skill);
  pointer('move', 1, L.skill, -3, 6);
  assert.equal(g.skillPointer.target, null);
  pointer('down', 2, L.skill);
  pointer('cancel', 2, L.skill);
  assert.equal(g.skillPointer.id, 1);
  pointer('up', 1, L.skill, 5, 4);
  close(g.dist(p, g.thunders[0]), 0);
});

test('落雷快速划出后直接抬指，跨两条接缝仍以落点为准', (t) => {
  const { g, p, pointer, L } = setup(t, tablet);
  Object.assign(p, { x: g.map.width / 2 - .1, y: g.map.height / 2 - .1 });
  const v = arenaProjection(tablet, g);
  const target = { x: v.X(p.x + 4), y: v.Y(p.y + 3) };
  pointer('down', 1, L.skill);
  pointer('up', 1, target);
  const mark = g.thunders[0];
  close(v.X(mark.x), target.x);
  close(v.Y(mark.y), target.y);
});

test('视野外投掷标记保留出手点，箭头沿武器方向，切到投掷者不会反向显示', (t) => {
  const { g, p, ui, images } = setup(t, desktop);
  const q = g.players[1];
  Object.assign(q, { x: p.x - 19, y: p.y + 1 });
  const point = { x: q.x, y: q.y };
  g.launch(q, -Math.PI / 4, 1.5);
  q.x += 1;
  hud(ui);
  const vectors = () => images.filter(([k]) => k === 'signal:vector');
  const v = arenaProjection(desktop, g);
  const [map, arrow] = vectors();
  close(map[5].rotation, -Math.PI / 4);
  close(arrow[1], v.X(point.x));
  close(arrow[2], v.Y(point.y));
  close(arrow[5].rotation, Math.atan2(-.8, 1));
  images.length = 0;
  g.observerId = q.id;
  hud(ui);
  assert.equal(vectors().length, 0);
  g.observerId = p.id;
  g.step(1.81);
  hud(ui);
  assert.equal(vectors().length, 0);
});

test('视野外多人同时投掷时，手机上的方位提示避开战斗按钮', (t) => {
  const { g, ui, images } = setup(t, tablet);
  g.start(6, 'standard', 0);
  g.players.forEach(p => { p.aiThink = 100; });
  g.step(3.3);
  const points = [[0, -24], [-36, -18], [-23, -18], [34, 26], [-44, 0]];
  points.forEach(([x,y], i) => {
    Object.assign(g.players[i + 1], { x, y });
    g.launch(g.players[i + 1], .57 * i, 1.5);
  });
  const L = controls(tablet, g);
  hud(ui);
  const pins = images.filter(([key,,,w]) => key === 'signal:pin' && w > 30);
  assert.equal(pins.length, 5);
  for (const [, x, y] of pins) {
    assert.ok(x > tablet.left && x < tablet.right && y > tablet.top && y < tablet.bottom);
    for (const b of [L.main, L.joy, L.skill, L.melee, L.dodge])
      assert.ok(Math.hypot(x - b.x, y - b.y) > b.r + 40);
  }
});

test('自身蓄力指引穿越接缝后仍显示全长，15 米以外的敌人和其瞄准路线保持隐藏', (t) => {
  const { g, p, pointer, ui, images } = setup(t, desktop);
  const q = g.players[1];
  Object.assign(p, { x: g.map.width / 2 - 3, y: 0 });
  Object.assign(q, { x: -g.map.width / 2 + 13, y: 0, charge: { angle: 0, t: 1 } });
  assert.equal(g.visible(p, q), false);
  assert.deepEqual(g.aimPath(q), []);
  const v = arenaProjection(desktop, g);
  pointer('down', 1, { x: desktop.w / 2 + 4 * v.z, y: desktop.h / 2 });
  p.charge.t = 1.5;
  const end = g.aimPath(p).at(-1);
  assert.ok(v.X(end.x) > desktop.w / 2 + SIGHT_RADIUS * v.z);
  drawArena(ui.r, g);
  hud(ui);
  const arrows = images.filter(([key,,,,,opt]) => key === 'icon:arrow' && !opt.tint);
  assert.equal(arrows.length, 1);
  close(arrows[0][1], v.X(end.x));
  close(arrows[0][2], v.Y(end.y));
});

test('踏上海图外沿时，决战圈即使在屏外也能找到，回圈后撤下方向提示', (t) => {
  const { g, p, ui, images } = setup(t, phone);
  Object.assign(p, { x: g.map.width / 2 - .2, y: -g.map.height / 2 + .3 });
  Object.assign(g.zone, { shrinking: true, radius: 9 });
  const ring = [];
  ui.r.line = (...args) => { if (args[5] === '#fc384d') ring.push(args); };
  hud(ui);
  assert.ok(ring.length >= 16);
  const direction = () => images.find(([key,,,,,opt]) => key === 'icon:arrow' && opt?.tint === 0xffcb51);
  close(direction()[5].rotation, Math.atan2(-p.y * .8, -p.x));
  Object.assign(p, { x: 0, y: -2 });
  images.length = 0;
  hud(ui);
  assert.equal(direction(), undefined);
});

test('冰上靠近出手点时警报避开进入侦察范围的投掷者，小地图仍标出原位', (t) => {
  const { g, p, ui, images } = setup(t, phone);
  const q = g.players[1];
  Object.assign(p, { x: 31, y: -9 });
  Object.assign(q, { x: 48, y: -11 });
  g.launch(q, Math.PI, 1.5);
  hud(ui);
  const mapPin = () => images.find(([id,,,w]) => id === 'signal:pin' && w === 11);
  const original = mapPin().slice(1, 3);
  images.length = 0;
  p.x = 34;
  q.x = 47;
  assert.ok(g.visible(p, q));
  hud(ui);
  const [,x,y] = images.find(([id,,,w]) => id === 'signal:pin' && w === 43);
  const v = arenaProjection(phone, g);
  assert.ok(Math.hypot(v.X(q.x) - x, v.Y(q.y) - y) > 120);
  assert.deepEqual(mapPin().slice(1, 3), original);
});
