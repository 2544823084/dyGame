import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/game.js';
import { joints, parents } from '../src/rig-format.js';
import { compileSheet, interpolate } from '../src/skeleton.js';
import { animations } from '../src/motions.js';
import { Actor, combatCue, motionNames } from '../src/pose.js';
import { models, initCharacters, previewPose, rigStats, samplePlayer } from '../src/actors.js';

const sheet = JSON.parse(readFileSync(new URL('../rig/characters.json', import.meta.url), 'utf8'));
const close = (actual, expected, epsilon = 1e-8) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} ≠ ${expected}`);
const pose = (actor) => actor.world.flatMap(({ x, y, angle }) => [x, y, angle]);
const sample = (id, name, time) => new Actor(models[id], id).play({ name, time }, 0);

test('图集注册 44 个独立部件，静止姿势的挂点和贴图中心还原源图', () => {
  const textures = new Map([['heroes', { w: sheet.width, h: sheet.height }]]);
  const regions = new Map();
  initCharacters({ textures, region: (key, ...values) => regions.set(key, values) });
  assert.equal(regions.size, 44);
  for (const [id, { pins, layers }] of sheet.characters.entries()) {
    const actor = new Actor(models[id], id);
    const half = sheet.size / 2;
    for (const [i, key] of joints.entries()) {
      close(actor.world[i].x, pins[key].x - half);
      close(actor.world[i].y, pins[key].y - half);
    }
    const pieces = [];
    actor.draw({ image: (...args) => pieces.push(args) }, half, half, sheet.size, 1);
    assert.equal(pieces.length, layers.length);
    for (const [i, { name, left, top, w, h, cx, cy }] of layers.entries()) {
      const key = models[id].id + '/' + name;
      assert.deepEqual(regions.get(key), ['heroes', left, top, w, h]);
      assert.deepEqual(pieces[i].slice(0, 5), [key, cx, cy, w, h]);
    }
  }
  assert.throws(() => initCharacters({ textures: new Map() }), /尺寸/);
  textures.get('heroes').h++;
  assert.throws(() => initCharacters({ textures }), /尺寸/);
});

test('拒绝无效尺寸、重复角色、缺失关节、越界或重复的贴图', () => {
  for (const mutate of [
    (s) => s.version++,
    (s) => (s.width = 0),
    (s) => (s.characters[1].id = s.characters[0].id),
    (s) => delete s.characters[0].pins.arm,
    (s) => (s.characters[0].pins.grip.x = NaN),
    (s) => s.characters[0].layers.pop(),
    (s) => (s.characters[0].layers[1].name = s.characters[0].layers[0].name),
    (s) => (s.characters[0].layers[0].name = 'unknown'),
    (s) => (s.characters[0].layers[0].top = s.height),
    (s) => (s.characters[0].layers[0].w = -2),
    (s) => (s.characters[0].layers[0].cy = Infinity),
  ]) {
    const bad = structuredClone(sheet);
    mutate(bad);
    assert.throws(() => compileSheet(bad), /无效|不完整/);
  }
  const actor = new Actor(models[0], 0);
  assert.throws(() => actor.play({ name: 'idle', time: NaN }, 0), /时钟/);
  assert.throws(() => actor.play({ name: 'idle', time: 0 }, Infinity), /时钟/);
});

test('4 套基础骨架 × 10 种动作全程保持骨长和单位方向，循环衔接或停止在末帧', () => {
  assert.deepEqual(
    models.map((m) => m.id),
    ['wukong', 'nezha', 'erlang', 'leizhenzi'],
  );
  assert.equal(Object.keys(animations).length, 10);
  assert.deepEqual(Object.keys(animations).sort(), Object.keys(motionNames).sort());
  for (const [id, model] of models.entries()) {
    const { pins } = sheet.characters[id];
    for (const [name, clip] of Object.entries(animations)) {
      const actor = new Actor(model, id);
      const start = pose(actor.play({ name, time: 0 }, 0));
      const speeds = [];
      for (let tick = 1; tick <= 32; tick++) {
        const dt = clip.duration / 32;
        const { x, y } = actor.grip;
        actor.play({ name, time: tick * dt }, tick * dt);
        speeds.push(Math.hypot(actor.grip.x - x, actor.grip.y - y) / dt);
        for (const [i, key] of joints.entries()) {
          const bone = actor.world[i],
            parent = parents[key];
          close(bone.sin ** 2 + bone.cos ** 2, 1);
          if (!parent) continue;
          const origin = actor.world[joints.indexOf(parent)];
          close(
            Math.hypot(bone.x - origin.x, bone.y - origin.y),
            Math.hypot(pins[key].x - pins[parent].x, pins[key].y - pins[parent].y),
          );
        }
      }
      assert.ok(speeds.every(Number.isFinite) && Math.max(...speeds) > 1, model.id + '/' + name);
      const end = pose(actor);
      if (clip.loop) end.forEach((v, i) => close(v, start[i]));
      const later = pose(actor.play({ name, time: clip.duration * 2.25 }, 10));
      const expected = clip.loop ? pose(sample(id, name, clip.duration * 0.25)) : end;
      later.forEach((v, i) => close(v, expected[i]));
    }
  }
});

test('插值保持线性位移，旋转跨越 ±π 时取短弧', () => {
  const rad = Math.PI / 180;
  close(interpolate(0, 10, -10, 0.25), 5);
  close(interpolate(2, 170 * rad, -170 * rad, 0.5), Math.PI);
  close(interpolate(3, -170 * rad, 170 * rad, 0.5), -Math.PI);
  const halfway = sample(0, 'run', 0.0475);
  close(halfway.world[0].x, 0.5);
  close(halfway.world[0].y, -1);
  close(halfway.world[joints.indexOf('chest')].angle, 5.5 * rad);
  assert.deepEqual(pose(sample(0, 'throw', -1)), pose(sample(0, 'throw', 0)));
});

test('悟空神技 240 ms 关键帧，肩到手的向量按胸、臂两级旋转后得到武器挂点', () => {
  // 源图胸点 (111,129)，肩点 (144,100)，手点 (166,103)。发力时身体上移 14 像素。
  const actor = sample(0, 'skill', 0.24);
  const rad = Math.PI / 180;
  const chest = -5 * rad,
    arm = -66 * rad;
  const x = 15 + 33 * Math.cos(chest) + 29 * Math.sin(chest) + 22 * Math.cos(arm) - 3 * Math.sin(arm);
  const y = 19 + 33 * Math.sin(chest) - 29 * Math.cos(chest) + 22 * Math.sin(arm) + 3 * Math.cos(arm);
  close(actor.grip.x, x);
  close(actor.grip.y, y);
  close(actor.grip.angle, -74 * rad);
  const weapon = actor.mount(200, 180, 112, 1);
  close(weapon.rotation, -74 * rad - 0.22);
  close(weapon.x, 200 + (x * 112) / 192 + 17 * Math.cos(weapon.rotation));
  close(weapon.y, 180 + (y * 112) / 192 + 17 * Math.sin(weapon.rotation));
  close(weapon.width, 64);
});

test('左右镜像同步作用于全部图层和武器，挥击方向按屏幕角度计算', () => {
  for (const id of models.keys()) {
    const actor = sample(id, 'melee', 0.14);
    const render = (dir) => {
      const layers = [];
      actor.draw({ image: (...args) => layers.push(args) }, 200, 160, 224, dir, 0.6, 0x123456, true);
      return layers;
    };
    const right = render(1),
      left = render(-1);
    for (const [i, [key, x, y, w, h, opts]] of right.entries()) {
      const [other, mx, my, mw, mh, mopts] = left[i];
      assert.deepEqual([other, my, mw, mh], [key, y, w, h]);
      close(x + mx, 400);
      close(opts.rotation, -mopts.rotation);
      assert.deepEqual(mopts, {
        flipX: true,
        rotation: mopts.rotation,
        alpha: 0.6,
        tint: 0x123456,
        add: true,
      });
      assert.equal(opts.flipX, false);
    }
    const a = actor.mount(200, 160, 224, 1),
      b = actor.mount(200, 160, 224, -1);
    close(a.x + b.x, 400);
    close(a.y, b.y);
    close(a.rotation + b.rotation, Math.PI);
    const sweep = actor.mount(200, 160, 224, -1, Math.PI / 2);
    close(sweep.x, 200 - (actor.grip.x * 224) / 192);
    close(sweep.y, 160 + (actor.grip.y * 224) / 192 + 24);
    close(sweep.width, 194);
  }
});

test('打断从已显示姿势过渡，重复采样不推进，倒退时钟消除历史混合', () => {
  const actor = new Actor(models[0], 0);
  actor.play({ name: 'idle', time: 0 }, 1);
  actor.play({ name: 'throw', time: 0.085 }, 1.016);
  close(actor.world[0].x, 5);
  const before = pose(actor);
  actor.play({ name: 'hit', time: 0.058 }, 1.016);
  assert.deepEqual(pose(actor), before);
  actor.play({ name: 'hit', time: 0.058 }, 1.032);
  close(actor.world[0].x, -2);
  const frozen = pose(actor);
  actor.play({ name: 'hit', time: 0.058 }, 1.032);
  assert.deepEqual(pose(actor), frozen);
  actor.play({ name: 'run', time: 0.19 }, 0);
  assert.deepEqual(pose(actor), pose(sample(0, 'run', 0.19)));
});

test('移动速度决定待机和奔跑，共用骨架的角色、图鉴与新回合的动作互不影响', () => {
  const g = createGame();
  g.start(6, 'standard', 2);
  const first = g.players[0],
    second = g.players[2];
  second.char = 4;
  assert.notEqual(first.char, second.char);
  assert.equal(g.CHARS[first.char].rig, g.CHARS[second.char].rig);
  first.vx = 0.8;
  assert.equal(combatCue(g, first).name, 'idle');
  first.vy = -0.1;
  assert.equal(combatCue(g, first).name, 'run');
  const a = samplePlayer(g, first),
    b = samplePlayer(g, second);
  assert.notEqual(a, b);
  assert.notEqual(a.grip, b.grip);
  assert.equal(samplePlayer(g, first), a);
  assert.equal(previewPose(g, 0).name, 'run');
  assert.notEqual(previewPose(g, 0).actor, a);
  assert.equal(rigStats(g).players[2], null);
  second.x = first.x + 4;
  second.y = first.y;
  const stats = rigStats(g);
  assert.equal(stats.regions, 44);
  assert.equal(stats.players[2].name, 'idle');
  close(stats.players[2].time, g.globalT + 0.176 * 2);
  g.beginRound();
  assert.notEqual(samplePlayer(g, g.players[0]), a);
});

test('实战动作读取相应时钟，暂停冻结，恢复后按事件优先级切换', () => {
  const g = createGame();
  g.start(2);
  const [p, q] = g.players;
  q.aiThink = 100;
  g.step(3.2);
  g.keys.w = true;
  g.step(0.1);
  assert.deepEqual(combatCue(g, p), { name: 'run', time: g.globalT });
  g.primaryDown(p);
  g.step(0.3);
  assert.deepEqual(combatCue(g, p), { name: 'charge', time: p.charge.t });
  g.primaryUp(p);
  assert.deepEqual(combatCue(g, p), { name: 'throw', time: 0 });
  g.step(0.1);
  g.startReturn(g.ownW(p), true);
  assert.deepEqual(combatCue(g, p), { name: 'recall', time: 0 });
  g.step(0.1);
  g.trySkill(p);
  assert.deepEqual(combatCue(g, p), { name: 'skill', time: 0 });
  g.tryDodge(p);
  g.step(0.05);
  const cue = combatCue(g, p);
  assert.equal(cue.name, 'dodge');
  close(cue.time, 0.05);
  const frozen = pose(samplePlayer(g, p));
  g.pauseGame();
  g.step(1);
  assert.deepEqual(pose(samplePlayer(g, p)), frozen);
  g.resumeGame();
  p.events.deflect = g.roundT;
  assert.equal(combatCue(g, p).name, 'parry');
  g.damage(q.id, p.id, 1, '飞行直击');
  g.update(1 / 60);
  assert.deepEqual(combatCue(g, p), { name: 'hit', time: 0 });
  g.step(0.3);
  assert.equal(combatCue(g, p).name, 'skill');
  g.step(0.4);
  assert.equal(combatCue(g, p).name, 'idle'); // 暂停会清除持续按下的移动键。
  g.keys.w = true;
  g.update(1 / 60);
  assert.equal(combatCue(g, p).name, 'run');
});
