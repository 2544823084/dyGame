#!/usr/bin/env node
/* 校验打包产物 dist/game.js 能否在无 DOM 环境下完整加载并渲染一帧 */
'use strict';
const fs = require('fs');
const path = require('path');
const { RecorderCtx } = require('./recorder-ctx.js');

const ROOT = path.join(__dirname, '..');
const BUNDLE = path.join(ROOT, 'dist', 'game.js');
if (!fs.existsSync(BUNDLE)) { console.error('缺少 dist/game.js，先跑 node tools/build.js'); process.exit(1); }

const W = 390, H = 844, DPR = 2;
const ops = [];
const rec = new RecorderCtx(W * DPR, H * DPR, ops);
const canvas = {
  width: W * DPR, height: H * DPR, style: {},
  getContext: () => rec,
  addEventListener: () => {}, removeEventListener: () => {}
};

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
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] === undefined ? null : this._d[k]; }, setItem(k, v) { this._d[k] = v; } };
let t = 0;
globalThis.performance = { now: () => t };
let frames = 0;
globalThis.requestAnimationFrame = function (cb) { frames++; return frames; };

try {
  require(BUNDLE);
} catch (e) {
  console.error('✗ 打包含有加载错误: ' + e.message);
  console.error((e.stack || '').split('\n').slice(1, 5).join('\n'));
  process.exit(1);
}

const XY = globalThis.XY;
if (!XY || !XY.engine) { console.error('✗ 打包后未导出 XY'); process.exit(1); }

const top = XY.engine.top();
if (!top) { console.error('✗ 没有场景被推入'); process.exit(1); }

/* 再补跑几帧 */
for (let i = 0; i < 8; i++) {
  t += 16;
  XY.engine.time += 1 / 60;
  XY.tween.update(1 / 60);
  const s = XY.engine.top();
  if (s.update) s.update(1 / 60);
  XY.ui.begin();
  XY.draw.clear('#000');
  if (s.render) s.render(XY.engine.time, 1 / 60);
  XY.ui.end();
}

function dirBytes(p) {
  if (!fs.existsSync(p)) return 0;
  let total = 0;
  for (const name of fs.readdirSync(p)) {
    const fp = path.join(p, name);
    const st = fs.statSync(fp);
    total += st.isDirectory() ? dirBytes(fp) : st.size;
  }
  return total;
}

const sizeKB = (fs.statSync(BUNDLE).size / 1024).toFixed(1);
const totalKB = (dirBytes(path.join(ROOT, 'dist')) / 1024).toFixed(1);
console.log('✓ dist/game.js 可加载，单文件 ' + sizeKB + ' KB（主包总计含美术 ' + totalKB + ' KB / 4096 KB 上限）');
console.log('  当前场景: ' + (XY.engine.top().constructor === Object ? 'title?' : 'ok') + ' / 绘制调用 ' + ops.length);
console.log('  模块: 卡牌 ' + Object.keys(XY.cards.DB).length +
  ' / 妖物 ' + Object.keys(XY.enemies.DB).length +
  ' / 法宝 ' + Object.keys(XY.relics.DB).length +
  ' / 事件 ' + Object.keys(XY.events.DB).length);

/* 主包 4MB 检查 */
if (parseFloat(totalKB) > 4096) {
  console.error('✗ 超过抖音小游戏主包 4MB 限制');
  process.exit(1);
}
