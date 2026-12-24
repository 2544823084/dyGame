import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import model from '../src/lagoon.json' with { type: 'json' };
import { isIce } from '../src/battlefield.js';
import { createGame } from '../src/game.js';
import { drawArena } from '../src/arena.js';
import { initMascots } from '../src/mascots.js';
import { arenaProjection } from '../src/projection.js';

// Rasterize the same paths used on the mini hosts. Fail on unpainted sprites,
// which the real-time renderer intentionally skips without throwing.
function artScene() {
  const textures = new Map();
  const images = [];
  return {
    textures, images,
    w: 1600, h: 900, left: 0, top: 0, right: 1600, bottom: 900, touch: false,
    paint(key, w, h, draw) {
      if (textures.has(key)) return;
      const canvas = createCanvas(w, h);
      draw(canvas.getContext('2d'), w, h);
      textures.set(key, canvas);
      return canvas;
    },
    image(key, x, y, w, h, options) {
      assert.ok(textures.has(key), '缺少贴图 ' + key);
      assert.ok([x, y, w, h].every(Number.isFinite), key);
      images.push({ key, x, y, w, h, options });
    },
    line() {},
    rect() {},
    text() {},
  };
}

test('八位神将都有独立的头像和立绘，游戏内不依赖旧的角色图集', () => {
  const scene = artScene();
  initMascots(scene);
  for (const prefix of ['face', 'mascot', 'cheer']) {
    const portraits = new Set();
    for (let i = 0; i < 8; i++) {
      const canvas = scene.textures.get(prefix + i);
      const { width, height } = canvas;
      const ctx = canvas.getContext('2d');
      assert.equal(ctx.getImageData(0, 0, 1, 1).data[3], 0);
      assert.equal(ctx.getImageData(width / 2, height / 2, 1, 1).data[3], 255);
      portraits.add(canvas.toDataURL());
    }
    assert.equal(portraits.size, 8);
  }
});

test('八名神将选中时都有独立庆祝动作，双脚落在选将台上', () => {
  const scene = artScene();
  initMascots(scene);
  for (let i = 0; i < 8; i++) {
    const portrait = scene.textures.get('mascot' + i);
    const cheer = scene.textures.get('cheer' + i);
    assert.notEqual(cheer.toDataURL(), portrait.toDataURL());
    for (const image of [portrait, cheer]) {
      const { width: w, height: h } = image;
      const start = Math.round(.36 * w), width = Math.round(.28 * w);
      const rgba = image.getContext('2d').getImageData(start, 0, width, h).data;
      let ground = 0;
      for (let j = 3; j < rgba.length; j += 4) {
        if (rgba[j] >= 64) ground = Math.floor(j / (4 * width)) + 1;
      }
      assert.ok(Math.abs(ground / h - .92) < .035, '立绘未对齐选将台 ' + i);
    }
  }
});

test('手绘立绘和活动部件均未裁断', () => {
  const scene = artScene();
  initMascots(scene);
  for (const [key, part] of scene.textures) {
    if (!/^(mascot|cheer|face|hero:)/.test(key)) continue;
    const { width: w, height: h } = part;
    const rgba = part.getContext('2d').getImageData(0, 0, w, h).data;
    let visible = false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (rgba[(y * w + x) * 4 + 3] < 16) continue;
        visible = true;
        if (x === 0 || x === w - 1 || y === 0 || y === h - 1)
          assert.fail(`${key} 在 (${x}, ${y}) 接触裁切边缘`);
      }
    }
    assert.ok(visible, key + ' 贴图为空');
  }
});

test('四位新神将的手持、神技和飞行贴图齐全，武器各不相同', () => {
  const scene = artScene();
  initMascots(scene);
  const effects = ['bagua', 'foxfire', 'snow', 'dust'];
  const unique = new Set();
  for (const [index, effect] of effects.entries()) {
    const id = index + 4;
    const g = createGame({ random: () => 0 });
    g.start(2, 'standard', id);
    g.players[1].aiThink = 10;
    g.step(3.2);
    const p = g.players[0];
    g.trySkill(p);
    g.keys.d = true;
    g.step(0.1);
    scene.images.length = 0;
    drawArena(scene, g);
    const key = 'arena:weapon' + id;
    assert.equal(scene.images.filter(i => i.key === key).length, 1);
    assert.ok(scene.images.some(i => i.key === 'arena:' + effect), effect);
    unique.add(scene.textures.get(key).toDataURL());
    g.launch(p, 0, 1.5);
    g.step(0.1);
    scene.images.length = 0;
    drawArena(scene, g);
    assert.ok(scene.images.some(i => i.key === key));
    if (id === 6) assert.ok(scene.images.some(i => i.key === 'arena:snow'));
  }
  assert.equal(unique.size, 4);
});

test('六人同屏时地形对齐投影，桥头相遇的神将不会被血条遮住', () => {
  const scene = artScene();
  initMascots(scene);
  const g = createGame({ random: () => 0.5 });
  g.start(6, 'standard', 0);
  // Players 3 and 5 converge at the west end of the middle bridge.
  const offsets = [[-6, 1], [-8, -6], [0, 0], [-12, 4], [0, -4.5], [5, 1]];
  g.players.forEach((p, i) => {
    p.x = -g.map.wing - .5 + offsets[i][0];
    p.y = offsets[i][1];
  });
  for (const touch of [false, true]) {
    scene.touch = touch;
    scene.images.length = 0;
    drawArena(scene, g);
    const { X, Y } = arenaProjection(scene, g);
    const byKey = (name) => scene.images.filter(({ key }) => key.startsWith(name));
    const boards = byKey('isle:tile');
    assert.ok(boards.length);
    const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-6);
    const { width, height } = scene.textures.get('isle:tile');
    close(width / height, model.periodWidth / (model.periodHeight * model.depthScale));
    // Project all six bridge centres onto the same tile as the local fighter.
    for (const side of [-1, 1]) {
      const x = side * (g.map.wing + g.map.bank) / 2;
      const modelX = side * (model.wing + model.height / 2) / 2;
      const board = boards.find(b => Math.abs(X(x) - b.x) <= b.w / 2);
      close(X(x), board.x + modelX * board.w / model.periodWidth);
      model.lanes.forEach((y, index) => {
        close(Y(g.map.bridges[index]), board.y + y * board.h / model.periodHeight);
      });
    }
    assert.equal(byKey('isle:ripple').length, 6);
    assert.equal(byKey('arena:base').length, g.map.pads.length);
    assert.equal(byKey('arena:you').length, 1);
    assert.equal(byKey('arena:foe').length, 5);
    const heads = byKey('hero:head');
    assert.equal(heads.length, 6);
    for (const tag of [...byKey('arena:you'), ...byKey('arena:foe')]) {
      for (const head of heads) {
        assert.ok(Math.abs(tag.x - head.x) >= (tag.w + head.w) / 2 ||
          Math.abs(tag.y - head.y) >= (tag.h + head.h) / 2, JSON.stringify({ tag, head }));
      }
    }
  }
});

test('15 米外隐藏人物和关联提示，地形、场地法宝与飞出的神兵保持可见', () => {
  const scene = artScene();
  initMascots(scene);
  const text = [];
  scene.text = t => text.push(t);
  const g = createGame({ random: () => .5 });
  g.start(2, 'standard', 0);
  const [p, rival] = g.players;
  rival.aiThink = 100;
  g.step(3.25);
  const outside = { x: p.x + 15.01, y: p.y };
  Object.assign(rival, outside);
  rival.clones.push({ ...outside, angle: 0, life: 1 });
  g.thunders.push({ ...outside, r: 5, t: .2 });
  g.artifacts.push({ ...outside, type: '照妖镜' });
  g.floaters.push({ ...outside, t: 1, text: '隐藏', color: '#ffffff' });
  const has = key => scene.images.some(i => i.key.startsWith(key));
  const draw = () => {
    scene.images.length = 0;
    drawArena(scene, g);
    assert.ok(has('isle:tile'));
    assert.ok(!has('fog:veil'));
  };
  draw();
  assert.ok(!has('arena:foe') && !has('hero:head' + rival.char));
  assert.ok(!has('hero:body' + rival.char) && !has('arena:weapon' + rival.char));
  assert.ok(has('arena:target') && has('arena:relic'));
  assert.ok(!text.includes('隐藏'));
  g.launch(rival, Math.PI, g.C.fullCharge);
  draw();
  assert.ok(has('arena:weapon' + rival.char) && !has('arena:foe'));
  g.startReturn(g.ownW(rival), true);
  assert.equal(g.ownW(rival).state, 'return');
  draw();
  assert.equal(has('arena:weapon' + rival.char), false, '不能通过回程追踪视野外的持有人');
  rival.x = p.x + 14;
  draw();
  assert.ok(has('arena:foe'));
});

test('全屏地图在接缝和四角无空白或外海，跨边缘的人物按最近距离显示', () => {
  const scene = artScene();
  initMascots(scene);
  const g = createGame();
  g.start(4, 'standard', 0);
  const [p, near, far, other] = g.players;
  const { width, height } = g.map;
  Object.assign(other, { x: 1, y: 2 });
  for (const [w,h] of [[1948,900], [1260,990], [2550,900]]) {
    Object.assign(scene, { viewportWidth: w, viewportHeight: h, w: Math.min(w,2300), right: Math.min(w,2300) });
    for (const side of [-1,1]) for (const sign of [-1,1]) {
      Object.assign(p, { x: side * (width / 2 - .1), y: sign * (height / 2 - .1) });
      Object.assign(near, { x: -p.x, y: -p.y });
      Object.assign(far, { x: p.x - side * 17, y: p.y });
      scene.images.length = 0;
      drawArena(scene, g);
      const boards = scene.images.filter(i => i.key === 'isle:tile');
      assert.equal(boards.length, 4);
      for (const a of [-.5,0,.5]) for (const b of [-.5,0,.5]) {
        const x = scene.w / 2 + w * a, y = scene.h / 2 + h * b;
        assert.ok(boards.some(i => Math.abs(i.x - x) <= i.w / 2 && Math.abs(i.y - y) <= i.h / 2));
      }
      const foes = scene.images.filter(i => i.key === 'arena:foe');
      assert.equal(foes.length, 1);
      assert.ok(!scene.images.some(i => i.key === 'arena:skid'));
      assert.ok(!isIce(g.map, p) && !isIce(g.map, near));
      assert.ok(scene.images.some(i => i.key === 'hero:head' + near.char && Math.abs(i.x - scene.w / 2) < 24));
      assert.ok(!scene.images.some(i => i.key === 'hero:head' + far.char));
    }
  }
});

test('滑痕仅跟随侦察范围内冰面上的人物，走到桥面或外侧道路后立即消失', () => {
  const scene = artScene();
  initMascots(scene);
  const g = createGame();
  g.start(2, 'standard', 0);
  const [p, foe] = g.players;
  const x = (g.map.bank + g.map.wing) / 2;
  Object.assign(p, { x, y: 7, vx: 4.5 });
  Object.assign(foe, { x, y: -10, vx: 4.5 });
  const labels = [];
  scene.text = value => labels.push(value);
  for (const [px, py, expected] of [[x, 7, 1], [x, 4, 2], [x, 0, 1], [g.map.shore + 3, 13, 0]]) {
    Object.assign(p, { x: px, y: py });
    scene.images.length = labels.length = 0;
    drawArena(scene, g);
    assert.equal(scene.images.filter(i => i.key === 'arena:skid').length, expected);
    assert.equal(labels.filter(v => v === '冰面').length, expected);
  }
});

test('实际地图四周由绿色草地和黄路铺满，蓝冰纹只出现在内河，桥上仍是木板', () => {
  const scene = artScene();
  initMascots(scene);
  const g = createGame();
  g.start(4, 'standard', 0);
  drawArena(scene, g);
  const tile = scene.textures.get('isle:tile');
  const { width: w, height: h } = tile;
  const pixels = tile.getContext('2d').getImageData(0, 0, w, h).data;
  let border = 0, blue = 0;
  for (let y = 0; y < h; y += 5) for (let x = 0; x < w; x += 5) {
    if (x >= w * .04 && x < w * .96 && y >= h * .06 && y < h * .94) continue;
    const i = 4 * (y * w + x);
    assert.equal(pixels[i + 3], 255);
    border++;
    if (pixels[i + 2] - pixels[i] > 65) blue++;
  }
  assert.ok(blue < border * .01);
  const color = (x, y) => {
    const u = Math.floor(w * (.5 + x / g.map.width));
    const v = Math.floor(h * (.5 + y / g.map.height));
    const i = 4 * (v * w + u);
    return pixels[i + 2] - pixels[i];
  };
  for (const gap of g.map.gaps) assert.ok(color(gap.x + .3 * gap.w, gap.y + .4 * gap.h) > 35);
  for (const s of [-1, 1]) for (const y of g.map.bridges)
    assert.ok(color(s * (g.map.bank + g.map.wing) / 2, y) < -35);
});
