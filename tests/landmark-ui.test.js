import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCanvas } from '@napi-rs/canvas';
import { createGame } from '../src/game.js';
import { signals } from '../src/signals.js';

globalThis.wx = { createCanvas: () => ({}) };
const { Interface } = await import('../src/interface.js');
const { controls } = await import('../src/input.js');
delete globalThis.wx;

function setup(count = 2) {
  const g = createGame({ random: () => .5 });
  g.start(count, 'standard', 0);
  for (const ai of g.players.slice(1)) ai.aiThink = 100;
  g.step(3.25);
  const p = g.players[0];
  const textures = new Map(), images = [], labels = [], lines = [];
  const r = {
    touch: true, w: 1920, h: 900, left: 97, right: 1880, top: 11, bottom: 850,
    rect() {},
    paint(key, width, height, draw) {
      if (textures.has(key)) return;
      const image = createCanvas(width, height);
      draw(image.getContext('2d'), width, height);
      textures.set(key, image);
    },
    image: (...args) => images.push(args),
    text: (...args) => labels.push(args),
    line: (...args) => lines.push(args),
  };
  function draw() {
    images.length = labels.length = lines.length = 0;
    signals(r, g, g.players[g.observerId], controls(r, g));
  }
  const byKey = key => images.filter(([id]) => id === key);
  const at = (key, gate) => {
    const [, cx, cy, width, height] = byKey('isle:tile')[0];
    const x = cx + gate.x * width / g.map.width, y = cy + gate.y * height / g.map.height;
    return byKey(key).find(([, u, v]) => Math.hypot(u - x, v - y) < 1e-6);
  };
  return { g, p, r, draw, textures, images, labels, lines, byKey, at };
}

test('小地图月门、星门各两座，双方靠近时只点亮同色出口，离开后熄灭', () => {
  for (const n of [2, 6]) {
    const { g, p, draw, textures, byKey, at, lines } = setup(n);
    draw();
    for (const key of ['signal:moon', 'signal:star']) assert.equal(byKey(key).length, 2);
    assert.notEqual(textures.get('signal:moon').toDataURL(), textures.get('signal:star').toDataURL());
    const size = textures.size;
    for (const gate of g.map.portals) {
      const key = gate.pair === 0 ? 'signal:moon' : 'signal:star';
      const exit = g.map.portals[gate.to];
      p.y = gate.y;
      p.x = gate.x + 5.9 * g.map.scale;
      draw();
      assert.ok(at(key, gate));
      assert.ok(at(key, exit));
      assert.equal(byKey('signal:exit').length, 1);
      assert.ok(at('signal:exit', exit));
      assert.ok(lines.length > 1);
      p.x = gate.x + 6.1 * g.map.scale;
      draw();
      assert.equal(byKey('signal:exit').length, 0);
      assert.equal(lines.length, 0);
      assert.equal(textures.size, size);
    }
  }
});

test('缩圈后禁止向外传送，反向仍能从圈外找到安全出口', () => {
  const { g, p, draw, labels, byKey, at } = setup();
  const [inside, outside] = g.map.portals;
  Object.assign(g.zone, { shrinking: true, radius: 25 });
  Object.assign(p, { x: inside.x + 3, y: inside.y });
  draw();
  assert.ok(at('signal:closed', inside));
  assert.ok(!at('signal:closed', outside));
  assert.equal(byKey('signal:exit').length, 0);
  assert.match(labels[0][0], /圈外/);
  Object.assign(p, { x: outside.x + 3, y: outside.y });
  draw();
  assert.ok(at('signal:exit', inside));
  assert.ok(!at('signal:closed', inside));
});

test('传送后自己的位置盖在门上，冷却结束仍须出圈才重新提示路线', () => {
  const { g, p, draw, images, labels, byKey, at } = setup();
  const [entry, exit] = g.map.portals;
  Object.assign(p, { x: entry.x, y: entry.y });
  g.step(1 / 60);
  draw();
  assert.ok(at('signal:self', exit));
  assert.equal(images.at(-1)[0], 'signal:self');
  assert.match(labels[0][0], /冷却 3 秒/);
  assert.equal(byKey('signal:exit').length, 0);
  g.step(3);
  draw();
  assert.match(labels[0][0], /离开门圈/);
  assert.equal(byKey('signal:exit').length, 0);
  p.x += 3;
  g.step(1 / 60);
  draw();
  assert.ok(at('signal:exit', entry));
});

test('敌人靠近传送门不泄露位置，出口处的投掷预警保持原位且在门标记上层', () => {
  const { g, p, draw, images, labels, lines, at } = setup();
  const q = g.players[1], [entry, exit] = g.map.portals;
  Object.assign(p, { x: entry.x + 3, y: entry.y });
  draw();
  const before = structuredClone({ images, labels, lines });
  Object.assign(q, { x: exit.x, y: exit.y });
  assert.equal(g.visible(p, q), false);
  draw();
  assert.deepEqual({ images, labels, lines }, before);
  g.launch(q, .7, 1.5);
  draw();
  assert.ok(at('signal:vector', exit));
  const marker = at('signal:moon', exit);
  assert.ok(marker && images.indexOf(at('signal:pin', exit)) > images.indexOf(marker));
});

test('小地图标出六面定墙、两面青色移动墙和公开法宝点，墙随轨道移动', () => {
  for (let count = 2; count <= 6; count++) {
    const { g, draw, textures, images, byKey, at } = setup(count);
    const center = w => ({ x: w.x + w.w / 2, y: w.y + w.h / 2 });
    const rail = g.map.movers[0];
    const check = () => {
      draw();
      assert.equal(byKey('signal:wall').length, 6);
      assert.equal(byKey('signal:rail').length, 2);
      const firstGate = images.indexOf(byKey('signal:moon')[0]);
      for (const [key, walls] of [['signal:rail', g.map.movers], ['signal:wall', g.map.structures]]) {
        for (const w of walls) {
          const mark = at(key, center(w));
          assert.ok(mark && images.indexOf(mark) < firstGate);
          assert.equal(mark[5].rotation, w.h > w.w ? Math.PI / 2 : 0);
        }
      }
      for (const [x, y] of g.map.itemSpawns) {
        const mark = at('signal:relic', { x, y });
        assert.ok(mark && images.indexOf(mark) < firstGate);
      }
    };
    check();
    assert.notEqual(textures.get('signal:rail').toDataURL(), textures.get('signal:wall').toDataURL());
    const markers = structuredClone(byKey('signal:relic'));
    const before = center(rail);
    g.artifacts.length = 0;
    g.step(.5);
    check();
    assert.ok(!at('signal:rail', before));
    assert.deepEqual(byKey('signal:relic'), markers);
  }
});

test('两种指南都说明满蓄、手动召回、被击落与法宝点，正文在标题与确认键之间', () => {
  const { r, g, labels } = setup();
  for (const touch of [true, false]) {
    labels.length = 0;
    r.touch = touch;
    const ui = new Interface(r, g);
    ui.open('guide');
    ui.drawSheet();
    const rows = labels.filter(([, , , , , opt]) => opt?.align === 'left');
    const body = rows.map(([text]) => text).join('');
    assert.match(body, touch ? /摇杆/ : /WASD/);
    assert.match(body, touch ? /轻点即投.*拖动瞄准/ : /轻点左键或 K 即投/);
    assert.match(body, /0\.78～1\.85 秒满蓄.*衰减/);
    assert.match(body, touch ? /飞行中或停驻.*召回.*不会自动回手/ : /飞行中或停驻.*左键、右键或 K 手动召回/);
    assert.match(body, /被击落须靠近.*拾取/);
    assert.match(body, /金菱.*法宝刷新点.*两翼/);
    assert.match(body, /同色门.*双向.*走入.*圈外.*关闭/);
    assert.match(body, /每人冷却 3 秒.*离开门圈/);
    assert.match(body, /青纹墙会移动.*人可穿墙.*长边反弹.*短端截停.*紫线/);
    const done = ui.buttons.find(b => b.id === 'done');
    assert.ok(rows[0][2] > labels[0][2] + 60);
    assert.ok(rows.at(-1)[2] < done.y - done.h / 2 - 60);
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i][2] - rows[i - 1][2] >= 36);
    done.fn();
    assert.equal(ui.sheet, '');
  }
});
