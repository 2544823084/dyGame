import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { drawArena } from '../src/arena.js';
import { arenaProjection } from '../src/projection.js';

function match() {
  const g = createGame({ random: () => .5 });
  g.start(2, 'standard', 0);
  const [p, q] = g.players;
  q.aiThink = 100;
  g.step(3.3);
  Object.assign(p, { x: 0, y: 0 });
  Object.assign(q, { x: 5, y: 0 });
  const images = [];
  const r = {
    w: 1948, h: 900, left: 0, right: 1948, top: 0, bottom: 900, touch: true,
    textures: new Map(), paint() {}, rect() {}, text() {}, line() {},
    image: (...args) => images.push(args),
  };
  function draw() {
    images.length = 0;
    drawArena(r, g);
    return arenaProjection(r, g);
  }
  const all = key => images.filter(([id]) => id === key);
  return { g, p, q, draw, all };
}

test('实击才触发定向星芒，重击更强，冲击不偏移玩家中心', () => {
  const widths = [];
  for (const damage of [1, 3]) {
    const { g, p, q, draw, all } = match();
    g.damage(p.id, q.id, damage, '飞行直击', Math.atan2(-4, 3));
    draw();
    assert.equal(all('impact:star').length, 0);
    g.step(1 / 60);
    const v = draw();
    assert.equal(all('arena:player')[0][1], v.X(p.x));
    assert.equal(all('impact:star').length, 1);
    const [, x, y, width] = all('impact:star')[0];
    assert.ok(x < v.X(q.x) && y > v.Y(q.y));
    const rotation = all('impact:cut')[0][5].rotation;
    assert.ok(Math.abs(rotation - Math.atan2(-4 * v.zy, 3 * v.z)) < 1e-6);
    widths.push(width);
    g.step(.22);
    draw();
    assert.equal(all('impact:star').length + all('impact:cut').length, 0);
  }
  assert.ok(widths[1] > widths[0]);
});

test('分身、视野外受击、缩圈扣血及精简动效都不产生撞击斩线', () => {
  const { g, p, q, draw, all } = match();
  g.damage(p.id, q.id, 2, '飞行直击');
  g.damage(null, p.id, 1, '决战圈');
  g.step(1 / 60);
  q.clones.push({ x: -5, y: 0, angle: 0 });
  draw();
  assert.equal(all('impact:cut').length, 1);
  g.reducedShake = true;
  draw();
  assert.equal(all('impact:cut').length, 0);
  g.reducedShake = false;
  Object.assign(q, { x: 16, walkVX: 9 });
  draw();
  assert.equal(all('impact:cut').length + all('impact:step').length, 0);
});

test('快跑脚印与速度线沿投影后方向，松手或精简动效立即收起', () => {
  const { g, p, draw, all } = match();
  g.keys.d = g.keys.s = true;
  g.step(.1);
  const v = draw();
  assert.equal(all('impact:step').length, 2);
  const [, x, , , , opts] = all('impact:rush')[0];
  assert.ok(x < v.X(p.x));
  assert.ok(Math.abs(opts.rotation - Math.atan2(p.walkVY * v.zy, p.walkVX * v.z)) < 1e-6);
  g.reducedShake = true;
  draw();
  assert.equal(all('impact:rush').length + all('impact:step').length, 0);
  g.reducedShake = g.keys.d = g.keys.s = false;
  g.step(1 / 60);
  draw();
  assert.equal(all('impact:rush').length + all('impact:step').length, 0);
});

test('自己的武器停在视野以外仍标落点，精简动效保留静态指引，召回后清除', () => {
  const { g, p, q, draw, all } = match();
  q.y = 24;
  g.launch(p, 0, g.C.fullCharge);
  g.step(.85);
  const w = g.ownW(p);
  assert.equal(w.state, 'parked');
  assert.ok(w.x > 15);
  const v = draw();
  assert.deepEqual(all('impact:home')[0].slice(1, 3), [v.X(w.x), v.Y(w.y)]);
  assert.equal(all('arena:shock').length, 1);
  g.reducedShake = true;
  draw();
  const [marker] = all('impact:marker');
  const arrows = all('impact:recall');
  assert.ok(arrows.length > 2);
  assert.equal(marker[1], v.X(w.x));
  assert.ok(marker[2] < v.Y(w.y));
  assert.equal(all('arena:shock').length, 0);
  g.step(.25);
  draw();
  assert.deepEqual(all('impact:marker'), [marker]);
  assert.deepEqual(all('impact:recall'), arrows);
  g.reducedShake = false;
  draw();
  assert.equal(all('arena:shock').length, 0);
  g.startReturn(w, true);
  draw();
  assert.equal(all('impact:home').length + all('impact:marker').length, 0);
  assert.equal(all('impact:recall').length, 0);
});

test('跨缝只显示近处的对手武器，隐藏远处落点与持有者', () => {
  const { g, p, q, draw, all } = match();
  const edge = g.map.width / 2;
  p.x = edge - 1;
  q.x = -edge + 25;
  const w = g.ownW(q);
  Object.assign(w, { state: 'parked', x: -edge + 15, y: 0, stable: .05 });
  draw();
  assert.equal(all('impact:rest').length + all('arena:shock').length, 0);
  w.x -= 2;
  const v = draw();
  assert.equal(all('impact:rest')[0][1], v.X(w.x));
  assert.equal(all('impact:marker').length, 0);
  assert.equal(all('impact:recall').length, 0);
  assert.equal(all('hero:head' + q.char).length, 0);
});
