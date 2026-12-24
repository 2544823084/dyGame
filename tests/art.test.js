import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFile } from 'node:fs/promises';
import { createGame } from '../src/game.js';
import { drawArena } from '../src/arena.js';
import { initMascots } from '../src/mascots.js';
import { arenaProjection } from '../src/projection.js';

// Rasterize the same paths used on the mini hosts. Fail on unpainted sprites,
// which the real-time renderer intentionally skips without throwing.
async function artScene() {
  const atlas = await loadImage('assets/heroes.png');
  const legends = await loadImage('assets/legends.png');
  const board = await loadImage('assets/lagoon.jpg');
  const textures = new Map([
    ['dolls', { w: atlas.width, h: atlas.height, source: atlas }],
    ['legends', { w: legends.width, h: legends.height, source: legends }],
    ['lagoon', board],
  ]);
  const images = [];
  return {
    textures, images,
    w: 1600, h: 900, left: 0, top: 0, right: 1600, bottom: 900, touch: false,
    region(key, page, x, y, w, h) {
      const base = textures.get(page);
      assert.ok(x >= 0 && y >= 0 && x + w <= base.w && y + h <= base.h, key);
      const canvas = createCanvas(w, h);
      canvas.getContext('2d').drawImage(base.source, x, y, w, h, 0, 0, w, h);
      textures.set(key, canvas);
    },
    paint(key, w, h, draw) {
      if (textures.has(key)) return;
      const canvas = createCanvas(w, h);
      draw(canvas.getContext('2d'), w, h);
      textures.set(key, canvas);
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

test('八位神将都有独立的头像和立绘，游戏内不依赖旧的角色图集', async () => {
  const scene = await artScene();
  initMascots(scene);
  for (const prefix of ['face', 'mascot', 'cheer', 'attack']) {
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

test('四位新神将的手持、神技和飞行贴图齐全，武器各不相同', async () => {
  const scene = await artScene();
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

test('六人同屏时地形对齐投影，桥头相遇的神将不会被血条遮住', async () => {
  const scene = await artScene();
  initMascots(scene);
  const model = JSON.parse(await readFile('src/lagoon.json', 'utf8'));
  const g = createGame({ random: () => 0.5 });
  g.start(6, 'standard', 0);
  // Players 3 and 5 converge at the west end of the middle bridge.
  g.players[2].x = g.players[4].x = -g.map.wing - 0.5;
  g.players[4].y = -4.5;
  for (const touch of [false, true]) {
    scene.touch = touch;
    scene.images.length = 0;
    drawArena(scene, g);
    const { X, Y } = arenaProjection(scene, g);
    const byKey = (name) => scene.images.filter(({ key }) => key.startsWith(name));
    const [board] = byKey('lagoon');
    const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-6);
    const { width, height } = scene.textures.get('lagoon');
    close(width / height, model.cameraWidth / model.cameraHeight);
    // Compare all six bridge centres on the Blender plate with the actual
    // projected crossings. Include vertical foreshortening exactly once.
    for (const side of [-1, 1]) {
      const x = side * (g.map.wing + g.map.height / 2) / 2;
      const modelX = side * (model.wing + model.height / 2) / 2;
      close(X(x), board.x + modelX * board.w / model.cameraWidth);
      model.lanes.forEach((y, index) => {
        close(Y(g.map.bridges[index]), board.y + y * model.depthScale * board.h / model.cameraHeight);
      });
    }
    assert.equal(byKey('isle:ripple').length, 6);
    assert.equal(byKey('arena:base').length, g.map.pads.length);
    assert.equal(byKey('arena:you').length, 1);
    assert.equal(byKey('arena:foe').length, 5);
    const heads = byKey('face');
    assert.equal(heads.length, 6);
    for (const tag of [...byKey('arena:you'), ...byKey('arena:foe')]) {
      for (const head of heads) {
        assert.ok(Math.abs(tag.x - head.x) >= (tag.w + head.w) / 2 ||
          Math.abs(tag.y - head.y) >= (tag.h + head.h) / 2, JSON.stringify({ tag, head }));
      }
    }
  }
});
