#!/usr/bin/env node
/*
 * 端到端流程测试：从标题一路打到通关/失败，验证场景切换与所有 UI 回调
 * 不依赖浏览器，用记录式 Canvas 哑渲染
 */
'use strict';
const path = require('path');
const fs = require('fs');
const { RecorderCtx } = require('./recorder-ctx.js');

const ROOT = path.join(__dirname, '..');
const W = 390, H = 844, DPR = 2;

/* ---------- 环境 ---------- */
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
let fakeT = 0;
globalThis.performance = { now: () => fakeT };
globalThis.requestAnimationFrame = () => 0;

for (const f of [
  'src/platform.js', 'src/core/util.js', 'src/core/tween.js', 'src/core/audio.js',
  'src/core/draw.js', 'src/core/ui.js', 'src/core/engine.js',
  'src/data/keywords.js', 'src/data/cards.js', 'src/data/characters.js',
  'src/data/relics.js', 'src/data/enemies.js', 'src/data/events.js',
  'src/battle.js', 'src/run.js', 'src/growth.js', 'src/view/cardview.js',
  'src/scenes/menu.js', 'src/scenes/map.js', 'src/scenes/battle.js', 'src/scenes/screens.js',
  'src/main.js'
]) require(path.join(ROOT, f));

const XY = globalThis.XY;
const E = XY.engine, UI = XY.ui, D = XY.draw;

let seed = 42;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
/* 固定时间，保证开局种子可复现；每局给不同偏移以覆盖多种地图 */
let nowVal = 1730000000000;
Date.now = () => nowVal;

E.init();

const errors = [];
function frame(dt) {
  dt = dt || 1 / 60;
  fakeT += dt * 1000;
  E.time += dt;
  try {
    XY.tween.update(dt);
    const s = E.top();
    if (s && s.update) s.update(dt);
    ops.length = 0;
    UI.begin();
    D.clear('#000');
    if (s && s.render) s.render(E.time, dt);
    UI.end();
  } catch (e) {
    errors.push('frame@' + (E.top() && E.top().__name || '?') + ': ' + e.message + ' | ' + (e.stack || '').split('\n')[1]);
  }
}
function runFrames(n, dt) { for (let i = 0; i < n; i++) frame(dt); }

/* 通过热区点击（模拟真实输入路径） */
function tap(x, y) {
  const reg = UI.pick(x, y);
  const s = E.top();
  if (reg && !reg.disabled && reg.onClick) {
    if (s.onTap) s.onTap(x, y, reg);
    reg.onClick(x, y, reg);
  } else if (s.onTap) {
    s.onTap(x, y, null);
  }
  return reg;
}
function tapBtnStable(key) {
  const reg = UI._stable && UI._stable[key];
  if (!reg) return false;
  if (reg.disabled) return false;
  const s = E.top();
  if (s.onTap) s.onTap(reg.x + reg.w / 2, reg.y + reg.h / 2, reg);
  reg.onClick(reg.x + reg.w / 2, reg.y + reg.h / 2, reg);
  return true;
}
function hasBtn(key) {
  const reg = UI._stable && UI._stable[key];
  return !!(reg && !reg.disabled);
}

/* ---------- 玩家 AI：把战斗打到结束 ---------- */
function playBattle(s) {
  const B = XY.battle, C = XY.cards;
  const b = s.b;
  let guard = 0;
  while (!b.over && guard++ < 4000) {
    if (b.phase === 'player' && !b.pending.length) {
      let acted = true;
      while (acted && !b.over) {
        acted = false;
        const alive = b.enemies.filter(e => e.alive);
        if (!alive.length) break;
        let threat = 0;
        for (const e of alive) if (e.intent && e.intent.dmg) threat += e.intent.dmg * (e.intent.hits || 1);
        let best = null;
        for (let i = 0; i < b.hand.length; i++) {
          const card = b.hand[i];
          const d = C.DB[card.id];
          if (d.type === 'curse' || b.energy < d.cost) continue;
          let score = 0;
          for (const ef of C.effects(card)) {
            if (ef.atk) score += C.VAL(card, ef.atk) * (ef.hits ? C.VAL(card, ef.hits) : 1) * (ef.aoe ? alive.length : 1);
            if (ef.blk) score += Math.min(C.VAL(card, ef.blk), threat) * 1.1;
            if (ef.draw) score += C.VAL(card, ef.draw) * 3;
            if (ef.selfBuff) score += 6;
            if (ef.targetDebuff) score += 4;
            if (ef.heal) score += C.VAL(card, ef.heal) * 0.6;
          }
          if (d.type === 'power') score += 5;
          score -= d.cost * 0.5;
          if (!best || score > best.score) best = { i, score };
        }
        if (best && best.score > 0) {
          s.tryPlay(best.i, 375, 400, alive[0]);
          acted = true;
        }
      }
      if (!b.over) s.endTurn();
    }
    runFrames(1);
    if (s !== E.top()) break;   // 场景已切换
  }
  /* 等待结算转场完成（AI 跑批时若弹出复活确认则选放弃进入结算） */
  for (let i = 0; i < 300 && E.top() === s; i++) {
    runFrames(1);
    if (s.revivePrompt && s.revivePrompt.open && hasBtn('revive_giveup')) {
      tapBtnStable('revive_giveup');
    }
  }
}

/* ---------- 跑一整局 ---------- */
function playRun(charIdx, label, seedOffset) {
  nowVal = 1730000000000 + (seedOffset || 0) * 86400 * 1000;
  seed = 1000 + charIdx * 77 + (seedOffset || 0) * 13;
  E.clearStack();
  UI.stableReset();
  XY.tween.clear();
  E.time = 0;

  E.replace(XY.scenes.title);
  runFrames(3);

  E.replace(XY.scenes.select);
  runFrames(3);
  E.top().sel = charIdx;
  runFrames(2);
  if (!tapBtnStable('sel_start')) { errors.push('找不到「踏上西行」按钮'); return null; }

  let steps = 0;
  let battles = 0;
  while (steps++ < 120) {
    const s = E.top();
    if (!s) { errors.push('场景栈为空'); break; }
    const name = s === XY.scenes.map ? 'map' : s === XY.scenes.battle ? 'battle' : 'other';

    if (s === XY.scenes.over) break;

    if (s === XY.scenes.map) {
      runFrames(2);
      const r = s.run;
      if (!r.available || !r.available.length) {
        const cur = r.nodeId ? XY.run.nodeById(r, r.nodeId) : null;
        errors.push('地图无可选节点 @step' + steps + ' act=' + r.act + ' floor=' + r.floor +
          ' nodeId=' + r.nodeId + ' row=' + (cur ? cur.row : '?') + ' type=' + (cur ? cur.type : '?') +
          ' rows=' + (r.map ? r.map.rows : '?') + ' nodes=' + (r.map ? r.map.nodes.length : '?'));
        break;
      }
      /* 用热区点击一个可用节点 */
      const n = XY.run.nodeById(r, r.available[0]);
      const p = s.nodePos(n);
      const reg = UI.pick(p.x, p.y);
      if (!reg) { errors.push('节点没有可点击热区'); break; }
      tap(p.x, p.y);
      runFrames(6);
    } else if (s === XY.scenes.battle) {
      battles++;
      runFrames(4);
      playBattle(s);
      runFrames(4);
    } else if (s === XY.scenes.reward) {
      runFrames(3);
      if (s.relicOffer && !s.relicTaken) tapBtnStable('rw_relic');
      if (s.choices.length) {
        const cw = 196, gap = 16;
        const totalW = 3 * cw + 2 * gap;
        const x0 = (D.W - totalW) / 2 + cw / 2;
        /* 直接点第一张卡的位置需要知道 y，改用内部方法 */
        s.pickCard(0);
        runFrames(2);
      }
      if (!tapBtnStable('rw_next')) { errors.push('奖励页找不到「继续西行」'); break; }
      runFrames(6);
    } else if (s === XY.scenes.shop) {
      runFrames(3);
      if (s.shop.cards.length) s.buyCard(0);
      if (s.shop.relics.length) s.buyRelic(0);
      if (!tapBtnStable('shop_leave')) { errors.push('商店找不到「离开」'); break; }
      runFrames(6);
    } else if (s === XY.scenes.rest) {
      runFrames(3);
      if (hasBtn('rest_heal')) tapBtnStable('rest_heal');
      else if (hasBtn('rest_up')) { tapBtnStable('rest_up'); runFrames(2); s.doUpgrade(XY.run.upgradable(s.run)[0]); }
      runFrames(2);
      if (!tapBtnStable('rest_go')) { errors.push('休整找不到「继续赶路」'); break; }
      runFrames(6);
    } else if (s === XY.scenes.event) {
      runFrames(3);
      s.choose(0);
      runFrames(10);
      if (E.top() === s) {
        if (s.removing) { s.removing = false; }
        if (!tapBtnStable('ev_go')) { errors.push('奇遇找不到「继续西行」'); break; }
      }
      runFrames(6);
    } else {
      errors.push('未知场景 @step' + steps);
      break;
    }
  }

  const end = E.top();
  const result = end === XY.scenes.over ? (end.won ? 'win' : 'lose') : 'stuck';
  console.log('  ' + label + ': ' + result + '  战斗 ' + battles + ' 场, floor ' + (end.run ? end.run.floor : '?'));
  return { result, battles, steps };
}

console.log('[端到端流程]');
const results = [];
const RUNS = 12;
for (let r = 0; r < RUNS; r++) {
  const ci = r % 4;
  results.push(playRun(ci, ['悟空', '八戒', '沙僧', '唐僧'][ci] + '#' + r, r));
}

if (errors.length) {
  console.log('\n✗ 发现 ' + errors.length + ' 个问题:');
  errors.slice(0, 12).forEach(e => console.log('   ' + e));
  process.exit(1);
}

const stuck = results.filter(r => r && r.result === 'stuck').length;
const played = results.filter(Boolean).length;
console.log('\n完成 ' + played + '/' + RUNS + ' 局，卡死 ' + stuck + ' 局');
if (played < RUNS) { console.log('✗ 有对局未能完成'); process.exit(1); }
if (stuck > 0) { console.log('✗ 有对局卡在流程里'); process.exit(1); }
console.log('✓ 端到端流程全部通过');

/* ---------- 激励视频复活与录屏分享端到端 UI 流程 ---------- */
console.log('\n[复活与录屏分享端到端流程]');
const gErrors = [];
function assertFlow(cond, msg) {
  if (!cond) gErrors.push(msg);
  else console.log('  ✓ ' + msg);
}

(function testReviveAndShareFlow() {
  const P = XY.platform, G = XY.growth, B = XY.battle;
  E.clearStack();
  UI.stableReset();
  XY.tween.clear();

  /* 1. 首次阵亡 -> 复活弹层 -> 浏览器模拟广告复活 -> 继续战斗 */
  const run = XY.run.create('wukong', 8181);
  run.floor = 4;
  E.replace(XY.scenes.battle, { run: run, enc: XY.enemies.encounterById('e1a'), node: { id: 'n1', type: 'battle' }, kind: 'battle' });
  runFrames(4);
  const s = E.top();
  const e0 = s.b.enemies[0];
  e0.hp = Math.max(1, e0.hp - 6);
  B.addBuff(e0, 'strength', 2, true);
  B.addBuff(e0, 'vulnerable', 2, true);
  const eSnap = { hp: e0.hp, str: e0.buffs.strength, vuln: e0.buffs.vulnerable };

  s.b.player.block = 7;
  s.b.energy = 0;
  s.b.player.hp = 0;
  s.b.player.alive = false;
  B.endBattle(s.b, false);
  /* 推进超过 0.9s，触发 finish() */
  runFrames(70);
  assertFlow(E.top() === XY.scenes.battle && s.revivePrompt && s.revivePrompt.open, '首次阵亡弹出复活确认弹层（未直接跳结算）');
  assertFlow(hasBtn('revive_watch') && hasBtn('revive_giveup'), '弹层同时提供「看广告复活」与「放弃并进入结算」按钮');

  assertFlow(tapBtnStable('revive_watch') === true, '点击「看广告复活」按钮');
  runFrames(3);
  const wantHp = Math.min(s.b.player.maxHp, Math.ceil(s.b.player.maxHp * 0.30));
  assertFlow(!s.revivePrompt && s.b.player.alive && !s.b.over, '浏览器无 tt 环境下模拟广告立即复活并关闭弹层');
  assertFlow(!XY.scenes.__toast, '浏览器模拟复活不出现错误提示');
  assertFlow(s.b.player.hp === wantHp && run.hp === wantHp, '复活生命正确 (' + s.b.player.hp + '/' + s.b.player.maxHp + ')');
  assertFlow(s.b.energy === s.b.energyMax && s.b.hand.length === 5 && s.b.player.block === 0, '复活后真气回满、手牌 5 张、格挡为 0');
  assertFlow(e0.hp === eSnap.hp && e0.buffs.strength === eSnap.str && e0.buffs.vulnerable === eSnap.vuln, '敌人血量与状态（力量/易伤）完整保留');
  assertFlow(s.b.phase === 'player', '复活后回到玩家回合');

  /* 复活后出牌 + 结束回合 */
  const playable = s.b.hand.findIndex(c => XY.cards.DB[c.id] && XY.cards.DB[c.id].type !== 'curse' && XY.cards.DB[c.id].cost <= s.b.energy);
  assertFlow(playable >= 0 && B.playCard(s.b, playable, e0) === true, '复活后可正常出牌');
  assertFlow(tapBtnStable('end_turn') === true, '复活后可正常结束回合');
  runFrames(6);

  /* 2. 同一局内第二次阵亡 -> 直接进入结算页，不再弹出复活 */
  s.b.player.hp = 0;
  s.b.player.alive = false;
  B.endBattle(s.b, false);
  runFrames(70);
  assertFlow(E.top() === XY.scenes.over && E.top().won === false, '同一局第二次阵亡直接进入失败结算页（无复活入口）');

  /* 3. 失败结算页分享（浏览器端不抛异常、给明确提示、不发奖励） */
  runFrames(3);
  assertFlow(hasBtn('over_share'), '失败结算页存在「分享本局录像」按钮');
  const loseSnap1 = JSON.stringify({ hp: run.hp, gold: run.gold, deck: run.deck.length, relics: run.relics.slice() });
  assertFlow(tapBtnStable('over_share') === true, '点击失败结算页「分享本局录像」');
  runFrames(2);
  assertFlow(!!E.top().toastMsg, '浏览器端点击分享给出明确提示: ' + E.top().toastMsg);
  const loseSnap2 = JSON.stringify({ hp: run.hp, gold: run.gold, deck: run.deck.length, relics: run.relics.slice() });
  assertFlow(loseSnap1 === loseSnap2, '失败结算页分享前后生命/铜钱/牌组/法宝无变化');

  /* 4. 通关结算页分享（同样显示入口、不发奖励） */
  const winRun = XY.run.create('bajie', 9090);
  winRun.floor = 30; winRun.won = true;
  E.replace(XY.scenes.over, { run: winRun, stats: { dmgDealt: 999 }, won: true });
  runFrames(3);
  assertFlow(hasBtn('over_share'), '通关结算页存在「分享本局录像」按钮');
  const winSnap1 = JSON.stringify({ hp: winRun.hp, gold: winRun.gold, deck: winRun.deck.length, relics: winRun.relics.slice() });
  assertFlow(tapBtnStable('over_share') === true, '点击通关结算页「分享本局录像」');
  runFrames(2);
  assertFlow(!!E.top().toastMsg, '通关结算页浏览器分享给出明确提示');
  const winSnap2 = JSON.stringify({ hp: winRun.hp, gold: winRun.gold, deck: winRun.deck.length, relics: winRun.relics.slice() });
  assertFlow(winSnap1 === winSnap2, '通关结算页分享前后生命/铜钱/牌组/法宝无变化');

  /* 5. 抖音端广告失败不复活但仍可进结算 + 抖音端录屏分享 */
  const origIsDouyin = P.isDouyin, origIsBrowser = P.isBrowser, origAd = P.AD_UNITS.revive, origTT = globalThis.tt;
  try {
    P.isDouyin = true; P.isBrowser = false; P.AD_UNITS.revive = '';
    P.resetAdInstance();
    let recOnStop = null, dyShared = null;
    globalThis.tt = {
      getGameRecorderManager: function () {
        return {
          onStart: function () {},
          onStop: function (fn) { recOnStop = fn; },
          onError: function () {},
          start: function () {},
          stop: function () { if (recOnStop) recOnStop({ videoPath: 'ttfile://temp/flow.mp4' }); }
        };
      },
      shareAppMessage: function (opt) { dyShared = opt; if (opt.success) opt.success(); }
    };
    P.resetRecorder();

    const dyRun = XY.run.create('shaseng', 5151);
    G.startRunRecord(dyRun);
    E.replace(XY.scenes.battle, { run: dyRun, enc: XY.enemies.encounterById('e1a'), node: { id: 'n2', type: 'battle' }, kind: 'battle' });
    runFrames(4);
    const bs = E.top();
    bs.b.player.hp = 0; bs.b.player.alive = false; B.endBattle(bs.b, false);
    runFrames(70);
    assertFlow(bs.revivePrompt && bs.revivePrompt.open, '抖音端阵亡弹出复活确认弹层');
    tapBtnStable('revive_watch');
    runFrames(2);
    assertFlow(bs.b.player.alive === false && !!bs.revivePrompt.msg, '抖音端广告位未配置时不复活并显示提示: ' + bs.revivePrompt.msg);
    assertFlow(tapBtnStable('revive_giveup') === true, '广告失败后仍可点击「放弃并进入结算」');
    runFrames(3);
    assertFlow(E.top() === XY.scenes.over, '放弃后正常进入结算页');

    const dyBefore = JSON.stringify({ hp: dyRun.hp, gold: dyRun.gold, deck: dyRun.deck.length, relics: dyRun.relics.slice() });
    tapBtnStable('over_share');
    runFrames(2);
    assertFlow(dyShared && dyShared.channel === 'video' && dyShared.extra && dyShared.extra.videoPath === 'ttfile://temp/flow.mp4', '抖音端结算页点击「分享本局录像」触发录屏分享');
    const dyAfter = JSON.stringify({ hp: dyRun.hp, gold: dyRun.gold, deck: dyRun.deck.length, relics: dyRun.relics.slice() });
    assertFlow(dyBefore === dyAfter, '抖音端分享不发奖励');
  } finally {
    P.isDouyin = origIsDouyin; P.isBrowser = origIsBrowser; P.AD_UNITS.revive = origAd; globalThis.tt = origTT;
    P.resetAdInstance(); P.resetRecorder();
  }
})();

if (gErrors.length || errors.length) {
  console.log('\n✗ 复活/分享端到端发现问题:');
  gErrors.concat(errors).forEach(e => console.log('   ' + e));
  process.exit(1);
}
console.log('✓ 复活与录屏分享端到端流程全部通过');
