#!/usr/bin/env node
/*
 * 场景渲染抓帧：用 RecorderCtx 记录 Canvas 调用，输出 JSON 供 Python 光栅化
 * 用法: node tools/scene-render.js [sceneName ...]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { RecorderCtx } = require('./recorder-ctx.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'tools', 'frames');
fs.mkdirSync(OUT, { recursive: true });

/* ---------------- 环境 mock ---------------- */
const W = 390, H = 844, DPR = 2;   // iPhone 12/13 逻辑尺寸

function makeCanvas(w, h) {
  const ops = [];
  const rec = new RecorderCtx(w, h, ops);
  const cv = {
    width: w, height: h, style: {},
    _ops: ops, _ctx: rec,
    getContext: () => rec,
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  return cv;
}

const canvas = makeCanvas(W * DPR, H * DPR);

globalThis.document = {
  getElementById: () => canvas,
  createElement: () => ({ style: {}, addEventListener() {}, appendChild() {} }),
  body: { style: {}, appendChild() {} },
  addEventListener: () => {}
};
globalThis.innerWidth = W;
globalThis.innerHeight = H;
globalThis.devicePixelRatio = DPR;
globalThis.addEventListener = () => {};
try { Object.defineProperty(globalThis, 'navigator', { value: { vibrate: () => {} }, configurable: true }); } catch (e) {}
globalThis.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] === undefined ? null : this._d[k]; },
  setItem(k, v) { this._d[k] = v; }
};
let fakeTime = 0;
globalThis.performance = { now: () => fakeTime };
globalThis.requestAnimationFrame = () => 0;

/* ---------------- 加载游戏 ---------------- */
const FILES = [
  'src/platform.js',
  'src/core/util.js', 'src/core/tween.js', 'src/core/audio.js', 'src/core/assets.js',
  'src/core/draw.js', 'src/core/ui.js', 'src/core/engine.js',
  'src/data/keywords.js', 'src/data/cards.js', 'src/data/characters.js',
  'src/data/relics.js', 'src/data/enemies.js', 'src/data/events.js',
  'src/battle.js', 'src/run.js',
  'src/view/cardview.js',
  'src/scenes/menu.js', 'src/scenes/map.js', 'src/scenes/battle.js', 'src/scenes/screens.js',
  'src/main.js'
];
for (const f of FILES) require(path.join(ROOT, f));

const XY = globalThis.XY;
const D = XY.draw, UI = XY.ui, E = XY.engine;

/* 固定随机，保证可复现 */
let seed = 20251212;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
Math.random = rnd;

E.init();

/* 手动帧推进（复制 engine.loop 的核心逻辑，不启动 RAF） */
function frame(dt) {
  dt = dt || 1 / 60;
  fakeTime += dt * 1000;
  E.time += dt;
  XY.tween.update(dt);
  const scene = E.top();
  if (scene && scene.update) scene.update(dt);
  canvas._ops.length = 0;
  UI.begin();
  D.clear('#0b0913');
  if (scene && scene.render) scene.render(E.time, dt);
  UI.end();
}

function run(frames, dt) {
  for (let i = 0; i < frames; i++) frame(dt || 1 / 60);
}

function dump(name) {
  const scene = E.top();
  const data = {
    name, w: canvas.width, h: canvas.height,
    scale: D.scale, logicalW: D.W, logicalH: D.H,
    ops: canvas._ops
  };
  fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(data), 'utf8');
  return canvas._ops.length;
}

/* ---------------- 各场景 ---------------- */
const scenes = [];
function scene(name, setup, frames) {
  scenes.push({ name, setup, frames });
}

/* 1 标题 */
scene('01-title', () => { E.replace(XY.scenes.title); run(60); }, 0);
/* 2 选角 */
scene('02-select', () => {
  E.replace(XY.scenes.select);
  run(40);
}, 0);
/* 3 选角-猪八戒 */
scene('03-select-bajie', () => {
  E.replace(XY.scenes.select);
  const s = E.top(); s.sel = 1; run(40);
}, 0);
/* 4 地图 */
scene('04-map', () => {
  const r = XY.run.create('wukong', 777);
  E.replace(XY.scenes.map, { run: r, fresh: true });
  run(90);
}, 0);
/* 5 地图-中期 */
scene('05-map-mid', () => {
  const r = XY.run.create('bajie', 888);
  /* 走几步 */
  for (let i = 0; i < 5; i++) {
    if (!r.available.length) break;
    XY.run.enterNode(r, r.available[0]);
    XY.run.finishNode(r);
  }
  r.act = 1; XY.run.genAct(r);
  E.replace(XY.scenes.map, { run: r, fresh: false, showAct: true });
  run(120);
}, 0);
/* 6 战斗-普通 */
scene('06-battle', () => {
  const r = XY.run.create('wukong', 1234);
  const enc = XY.enemies.encounterById('e1a');
  E.replace(XY.scenes.battle, { run: r, enc, node: { id: 'x', type: 'battle' }, kind: 'battle' });
  run(100);
}, 0);
/* 7 战斗-BOSS */
scene('07-battle-boss', () => {
  const r = XY.run.create('tangseng', 4321);
  const enc = XY.enemies.encounterById('b1a');
  E.replace(XY.scenes.battle, { run: r, enc, node: { id: 'b', type: 'boss' }, kind: 'boss' });
  run(100);
}, 0);
/* 8 战斗-出牌后 */
scene('08-battle-play', () => {
  const r = XY.run.create('shaseng', 555);
  const enc = XY.enemies.encounterById('e1d');
  E.replace(XY.scenes.battle, { run: r, enc, node: { id: 'x', type: 'battle' }, kind: 'battle' });
  run(40);
  const s = E.top();
  /* 抽出可打的攻击牌 */
  for (let i = 0; i < s.b.hand.length; i++) {
    const d = XY.cards.DB[s.b.hand[i].id];
    if (d.type === 'attack') { s.tryPlay(i, 375, 400); break; }
  }
  run(30);
}, 0);
/* 9 战斗-拖动卡牌 */
scene('09-battle-drag', () => {
  const r = XY.run.create('bajie', 666);
  const enc = XY.enemies.encounterById('e1b');
  E.replace(XY.scenes.battle, { run: r, enc, node: { id: 'x', type: 'battle' }, kind: 'battle' });
  run(40);
  const s = E.top();
  const lay = s.handLayout();
  s.drag = { idx: 0, x: 300, y: 430, ox: lay[0].x, oy: lay[0].y };
  s.selected = 0;
  run(10);
}, 0);
/* 10 奖励 */
scene('10-reward', () => {
  const r = XY.run.create('wukong', 999);
  r.floor = 5;
  E.replace(XY.scenes.reward, { run: r, kind: 'battle', heal: 3, stats: { dmgDealt: 128 } });
  run(40);
}, 0);
/* 11 奖励-BOSS */
scene('11-reward-boss', () => {
  const r = XY.run.create('bajie', 1111);
  r.floor = 9;
  E.replace(XY.scenes.reward, { run: r, kind: 'boss', heal: 0, stats: { dmgDealt: 340 } });
  run(40);
}, 0);
/* 12 商店 */
scene('12-shop', () => {
  const r = XY.run.create('shaseng', 2222);
  r.gold = 260;
  E.replace(XY.scenes.shop, { run: r, node: { id: 's', type: 'shop' } });
  run(40);
}, 0);
/* 13 休整 */
scene('13-rest', () => {
  const r = XY.run.create('tangseng', 3333);
  r.hp = Math.round(r.maxHp * 0.5);
  E.replace(XY.scenes.rest, { run: r, node: { id: 'r', type: 'rest' } });
  run(40);
}, 0);
/* 14 奇遇 */
scene('14-event', () => {
  const r = XY.run.create('wukong', 4444);
  E.replace(XY.scenes.event, { run: r, eventId: 'ev_guanyin', node: { id: 'e', type: 'event' } });
  run(40);
}, 0);
/* 15 奇遇-三选项 */
scene('15-event-3', () => {
  const r = XY.run.create('bajie', 4545);
  E.replace(XY.scenes.event, { run: r, eventId: 'ev_yaohuo', node: { id: 'e', type: 'event' } });
  run(40);
}, 0);
/* 16 结算-胜利 */
scene('16-over-win', () => {
  const r = XY.run.create('wukong', 5151);
  r.floor = 81; r.won = true; r.hp = 30;
  E.replace(XY.scenes.over, { run: r, stats: { dmgDealt: 8421 }, won: true });
  run(60);
}, 0);
/* 17 结算-失败 */
scene('17-over-lose', () => {
  const r = XY.run.create('bajie', 6161);
  r.floor = 23; r.hp = 0;
  E.replace(XY.scenes.over, { run: r, stats: { dmgDealt: 2100 }, won: false });
  run(60);
}, 0);
/* 18 地图-牌库 */
scene('18-deck', () => {
  const r = XY.run.create('wukong', 7171);
  E.replace(XY.scenes.map, { run: r, fresh: false, showAct: false });
  run(20);
  E.top().showDeck = true;
  run(10);
}, 0);
/* 19 战斗-牌堆 */
scene('19-pile', () => {
  const r = XY.run.create('tangseng', 8181);
  E.replace(XY.scenes.battle, { run: r, enc: XY.enemies.encounterById('e2e'), node: { id: 'x', type: 'elite' }, kind: 'elite' });
  run(40);
  E.top().showPile = 'draw';
  run(10);
}, 0);
/* 20 地图-法宝 */
scene('20-relics', () => {
  const r = XY.run.create('bajie', 9191);
  XY.run.addRelic(r, 'rl_zhaoyao');
  XY.run.addRelic(r, 'rl_taishang');
  E.replace(XY.scenes.map, { run: r, fresh: false, showAct: false });
  run(20);
  E.top().showRelic = true;
  run(10);
}, 0);

/* ---------------- 执行 ---------------- */
const only = process.argv.slice(2);
let total = 0;
for (const s of scenes) {
  if (only.length && only.indexOf(s.name) < 0) continue;
  try {
    seed = 20251212;
    E.clearStack();
    UI.stableReset();
    XY.tween.clear();
    E.time = 0;
    s.setup();
    const n = dump(s.name);
    total += n;
    console.log('✓ ' + s.name + '  (' + n + ' ops)');
  } catch (e) {
    console.error('✗ ' + s.name + '  ' + e.message);
    console.error('   ' + (e.stack || '').split('\n').slice(1, 4).join('\n   '));
    process.exitCode = 1;
  }
}
console.log('\n共 ' + total + ' 个绘制调用 -> tools/frames/');
