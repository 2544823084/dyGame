import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { battlefield, railTime, railX } from '../src/battlefield.js';
import { arenaProjection } from '../src/projection.js';
import { drawStructures } from '../src/structures.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

function scene() {
  const textures = new Map(), images = [];
  return {
    w: 1600, h: 900, touch: true, textures, images,
    paint(key, w, h, draw) {
      assert.ok(!textures.has(key), '重复绘制 ' + key);
      const tile = createCanvas(w, h);
      draw(tile.getContext('2d'));
      textures.set(key, tile);
    },
    image(key, x, y, w, h) {
      assert.ok(textures.has(key), key);
      images.push({ key, x, y, w, h });
    },
  };
}

function render(r, map, focus, time = 0, lag = 0, state = 'playing') {
  r.images.length = 0;
  const g = { map, roundT: time, clock: { lag }, state };
  const v = arenaProjection(r, g, focus);
  drawStructures(r, g, v);
  return v;
}

test('横竖反弹墙、移动墙与脚下范围一致，人数和镜头缩放不会重复生成贴图', () => {
  const r = scene();
  let count;
  for (let n = 2; n <= 6; n++) {
    const map = battlefield(n);
    for (const touch of [true, false]) {
      r.touch = touch;
      for (const s of [...map.structures, ...map.movers]) {
        const focus = { x: s.x + s.w / 2, y: s.y + s.h / 2 };
        const v = render(r, map, focus);
        const hit = r.images.find(i => i.x === r.w / 2 && i.y === r.h / 2 && i.key !== 'wall:rail');
        assert.ok(hit?.key.startsWith('travel' in s ? 'wall:moving:' : 'wall:gold:'));
        close(hit.w, s.w * v.z);
        close(hit.h, s.h * v.zy);
        close(hit.x - hit.w / 2, v.X(s.x));
        close(hit.y + hit.h / 2, v.Y(s.y + s.h));
      }
      count ??= r.textures.size;
      assert.equal(r.textures.size, count);
    }
  }
  for (const [key, tile] of r.textures) {
    if (!/^wall:(gold|moving):/.test(key)) continue;
    const h = tile.height, w = tile.width;
    function sample(x, y) {
      return tile.getContext('2d').getImageData(x, y, 1, 1).data;
    }
    const pixel = (along, across) => w > h ? sample(along * w, across * h)
      : sample(across * w, (1 - along) * h);
    for (const side of [.12, .86]) {
      const [red, green, blue, alpha] = pixel(.35, side);
      assert.ok(alpha > 250 && red > 220 && green > 180 && blue < 190, '双面金边 ' + key);
    }
    for (const end of [.01, .99]) {
      const [red, green, blue, alpha] = pixel(end, .5);
      assert.ok(alpha > 250 && red < 130 && blue > green, '深色端头 ' + key);
    }
    const [red, , blue] = pixel(.35, .5);
    assert.equal(blue > red, key.startsWith('wall:moving:'), '青色饰带只属于移动墙');
  }
});

test('移动墙在折返帧与渲染时钟同步，暂停不外推，细轨覆盖全程', () => {
  const r = scene();
  const map = battlefield(4);
  const m = map.movers[0];
  const focus = { x: m.homeX + m.w / 2, y: m.y + m.h / 2 };
  const time = (2 - m.phase) * railTime + 1 / 240;
  m.x = railX(m, time);
  map.movers = [m];
  map.structures = [];
  for (const state of ['playing', 'paused']) {
    const v = render(r, map, focus, time, .75, state);
    const x = state === 'playing' ? railX(m, time - .75 / 60) : m.x;
    const body = r.images.find(i => i.key.startsWith('wall:moving:'));
    const track = r.images.find(i => i.key === 'wall:rail');
    close(body.x, v.X(x + m.w / 2));
    close(body.y, track.y);
    close(track.x - track.w / 2, v.X(m.homeX - m.travel));
    close(track.x + track.w / 2, v.X(m.homeX + m.travel + m.w));
    assert.ok(track.h < body.h);
  }
});

test('广场视角中央留空，东南与西北两条外圈轨道对应各自桥头', () => {
  const r = scene();
  for (const count of [2, 4, 6]) {
    const map = battlefield(count);
    const v = render(r, map, { x: 0, y: 0 });
    const walls = r.images.filter(i => i.key.startsWith('wall:gold:'));
    assert.ok(walls.some(i => i.h > i.w) && walls.some(i => i.w > i.h));
    for (const i of r.images) {
      const dx = Math.max(0, Math.abs(i.x - r.w / 2) - i.w / 2) / v.z;
      const dy = Math.max(0, Math.abs(i.y - r.h / 2) - i.h / 2) / v.zy;
      assert.ok(Math.hypot(dx, dy) >= 12, i.key + ' 侵入广场');
    }
    for (const side of [-1, 1]) {
      const y = side * Math.max(...map.bridges);
      const view = render(r, map, { x: side * map.wing, y });
      // The opposite rail can also be visible through the corner seam.
      const m = map.movers.find(m => Math.sign(m.homeX) === side);
      const trackY = view.Y(m.y + m.h / 2);
      const tracks = r.images.filter(i => i.key === 'wall:rail' && i.y === trackY);
      assert.equal(tracks.length, 1);
      assert.ok(side * (tracks[0].y - view.Y(y)) > map.bridgeHalf * view.zy);
      const moving = r.images.find(i => i.key.startsWith('wall:moving:') && i.y === trackY);
      close(moving.x, view.X(m.x + m.w / 2));
      assert.ok(Math.abs(moving.x - tracks[0].x) + moving.w / 2 <= tracks[0].w / 2);
    }
  }
});

test('超宽屏两条接缝交会时只画相交副本，离屏后全部裁掉', () => {
  const r = scene();
  const wall = { x: 55, y: 35.3, w: 12, h: 1.4, gold: true };
  const map = { width: 120, height: 72, structures: [wall], movers: [] };
  const focus = { x: 0, y: 0 };
  render(r, map, focus);
  assert.equal(r.images.length, 0);
  r.touch = false;
  const initial = render(r, map, focus);
  r.viewportWidth = initial.width;
  r.viewportHeight = initial.height;
  // The shorter screen dimension determines zoom. Both seams now lie
  // outside the screen, but the wall still straddles both axes.
  const view = render(r, map, focus);
  close(view.height, r.viewportHeight + 2);
  assert.ok(view.width >= r.viewportWidth + 2 - 1e-6);
  const hits = r.images.filter(i => i.key.startsWith('wall:gold:'));
  assert.equal(hits.length, 4);
  for (const i of hits) {
    close(Math.abs(i.x - r.w / 2 - view.z), view.width / 2);
    close(Math.abs(i.y - r.h / 2), view.height / 2);
  }
});
