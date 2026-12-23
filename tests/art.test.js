import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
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

test('四位神将都有独立的头像和立绘，游戏内不依赖旧的角色图集', () => {
  const scene = artScene();
  initMascots(scene);
  for (const prefix of ['face', 'mascot', 'cheer']) {
    const portraits = new Set();
    for (let i = 0; i < 4; i++) {
      const canvas = scene.textures.get(prefix + i);
      const { width, height } = canvas;
      const ctx = canvas.getContext('2d');
      assert.equal(ctx.getImageData(0, 0, 1, 1).data[3], 0);
      assert.equal(ctx.getImageData(width / 2, height / 2, 1, 1).data[3], 255);
      portraits.add(canvas.toDataURL());
    }
    assert.equal(portraits.size, 4);
  }
});

test('六人同屏时地形对齐投影，桥头相遇的神将不会被血条遮住', () => {
  const scene = artScene();
  initMascots(scene);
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
    const bridges = byKey('isle:deck');
    assert.equal(bridges.length, g.map.bridges.length * 2);
    for (const side of [-1, 1]) {
      const x = X(side * (g.map.wing + g.map.height / 2) / 2);
      for (const y of g.map.bridges) {
        assert.ok(bridges.some((b) => b.x === x && b.y === Y(y)));
      }
    }
    assert.equal(byKey('isle:boost').length, g.map.pads.length);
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
