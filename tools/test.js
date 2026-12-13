#!/usr/bin/env node
/* 逻辑冒烟测试 + 数值模拟 */
const path = require('path');
const XY = require('./headless.js');

let fails = 0;
function ok(cond, msg) {
  if (!cond) { fails++; console.log('  ✗ ' + msg); }
  else console.log('  ✓ ' + msg);
}

/* ============ 1. 数据完整性 ============ */
console.log('\n[1] 数据完整性');
const C = XY.cards, R = XY.relics, E = XY.enemies, CH = XY.characters, EV = XY.events;
let cardCount = 0, badMeta = [];
for (const id in C.DB) {
  const d = C.DB[id];
  cardCount++;
  if (d.cost === undefined || d.cost === null) badMeta.push(id + ':no cost');
  if (!d.type) badMeta.push(id + ':no type');
  if (!d.rarity) badMeta.push(id + ':no rarity');
  if (!d.char) badMeta.push(id + ':no char');
  if (d.eff === undefined) badMeta.push(id + ':no eff');
  if (d.desc) {
    const used = (d.desc.match(/\{(\w+)\}/g) || []);
    for (const u of used) {
      const k = u.slice(1, -1);
      if (d.v[k] === undefined) badMeta.push(id + ':desc key ' + k);
    }
  }
  if (d.upDesc) {
    const used = (d.upDesc.match(/\{(\w+)\}/g) || []);
    for (const u of used) {
      const k = u.slice(1, -1);
      if (d.u[k] === undefined) badMeta.push(id + ':upDesc key ' + k);
    }
  }
}
ok(cardCount > 40, '卡牌数量 ' + cardCount + ' > 40');
ok(badMeta.length === 0, '卡牌元数据完整 ' + (badMeta.length ? JSON.stringify(badMeta) : ''));

/* 每张卡都能渲染描述（不抛错） */
let descErr = null;
for (const id in C.DB) {
  try { C.desc({ id, up: 0 }); C.desc({ id, up: 1 }); } catch (e) { descErr = id + ':' + e.message; }
}
ok(!descErr, '所有卡牌描述可生成 ' + (descErr || ''));

/* 按角色检查卡池 */
for (const cid of CH.list) {
  const pool = C.pool(cid, {});
  ok(pool.length >= 8, cid + ' 卡池 ' + pool.length + ' 张');
}

/* 所有起始卡都存在 */
for (const cid of CH.list) {
  const ch = CH.get(cid);
  const missing = ch.starter.filter(s => !C.DB[s]);
  ok(missing.length === 0, cid + ' 起始卡存在 ' + missing.join(','));
  ok(!!R.get(ch.startingRelic), cid + ' 起始法宝存在');
}

/* 敌人 */
let badEnc = [];
for (const e of E.encounters) for (const m of e.mobs) if (!E.DB[m]) badEnc.push(e.id + ':' + m);
ok(badEnc.length === 0, '遭遇引用的妖物都存在 ' + badEnc.join(','));

/* 敌人行动表合法 */
let badAct = [];
for (const id in E.DB) {
  const d = E.DB[id];
  if (!d.acts || !d.acts.length) badAct.push(id + ':no acts');
  for (const a of d.acts) if (!a.i) badAct.push(id + ':no intent');
}
ok(badAct.length === 0, '妖物行动表合法 ' + badAct.join(','));

/* 事件 */
for (const id in EV.DB) {
  const ev = EV.DB[id];
  if (!ev.choices || !ev.choices.length) fails++, console.log('  ✗ 事件无选项 ' + id);
}

/* ============ 2. 随机自动战斗 ============ */
console.log('\n[2] 自动战斗（启发式出牌 AI）');

function autoBattle(run, enc, seed) {
  const B = XY.battle;
  const rng = XY.util.rng(seed);
  const b = B.create(run, enc, rng);
  let guard = 0;
  while (!b.over && guard++ < 20000) {
    if (b.phase === 'player' && !b.pending.length) {
      let played = true;
      while (played && !b.over) {
        played = false;
        const alive = b.enemies.filter(e => e.alive);
        if (!alive.length) break;
        /* 威胁评估：本回合敌人总伤害 */
        let threat = 0;
        for (const e of alive) {
          const it = e.intent;
          if (it && it.dmg) threat += it.dmg * (it.hits || 1);
        }
        const opts = [];
        for (let i = 0; i < b.hand.length; i++) {
          const c = b.hand[i];
          const d = C.DB[c.id];
          if (d.type === 'curse' || b.energy < d.cost) continue;
          const effs = C.effects(c);
          let blk = 0, dmg = 0, util = 0;
          for (const ef of effs) {
            if (ef.blk) blk += C.VAL(c, ef.blk);
            if (ef.atk && ef.aoe) dmg += C.VAL(c, ef.atk) * alive.length;
            else if (ef.atk) dmg += C.VAL(c, ef.atk) * (ef.hits ? C.VAL(c, ef.hits) : 1);
            if (ef.draw) util += C.VAL(c, ef.draw) * 3;
            if (ef.selfBuff) util += 6;
            if (ef.targetDebuff) util += 4;
            if (ef.heal) util += C.VAL(c, ef.heal) * 0.6;
          }
          let score = dmg * 1.0 + Math.min(blk, threat) * 1.15 + util - d.cost * 0.5;
          if (d.type === 'power') score += 5;
          opts.push({ i, score, tgt: alive[0] });
        }
        if (!opts.length) break;
        opts.sort((a, b2) => b2.score - a.score);
        const best = opts[0];
        if (best.score <= 0) break;
        if (B.playCard(b, best.i, best.tgt)) played = true;
        guard++;
      }
      if (!b.over) B.endPlayerTurn(b);
    }
    B.update(b, 1 / 60);
    guard++;
  }
  return b;
}

const testRun = XY.run.create('wukong', 12345);
ok(testRun.deck.length === 10, '初始牌组 10 张');
ok(testRun.map.nodes.length > 10, '地图节点 ' + testRun.map.nodes.length);

let wins = 0, losses = 0, errors = 0;
for (let i = 0; i < 300; i++) {
  try {
    const r = XY.run.create(['wukong', 'bajie', 'shaseng', 'tangseng'][i % 4], 1000 + i);
    const encs = E.encountersFor(1, 'normal');
    const enc = encs[i % encs.length];
    const b = autoBattle(r, enc, 500 + i);
    if (b.result === 'win') wins++; else if (b.result === 'lose') losses++;
    else errors++;
  } catch (e) {
    errors++;
    if (errors < 3) console.log('    异常: ' + e.message + '\n' + (e.stack || '').split('\n')[1]);
  }
}
ok(errors === 0, '300 场战斗无异常 (异常 ' + errors + ')');
console.log('    胜 ' + wins + ' / 负 ' + losses + '  胜率 ' + (wins / 300 * 100).toFixed(0) + '%');
ok(wins === 300, '第一章普通战对合格玩家应为稳定胜（胜率 ' + (wins / 300 * 100).toFixed(0) + '%）');

/* ---------- 2b. 难度梯度：按真实到达状态（65% 血 + 5 张后加牌）评估 ---------- */
console.log('\n[2b] 难度梯度（每档 80 场，跨角色；模拟 65% 血 + 已加 5 张牌）');
function rateRealistic(enc, charPool, n, seedBase) {
  let w = 0;
  for (let i = 0; i < n; i++) {
    const cid = charPool[i % charPool.length];
    const r = XY.run.create(cid, seedBase + i);
    r.hp = Math.max(10, Math.round(r.maxHp * 0.65));
    const pool = C.pool(cid, {});
    for (let k = 0; k < 5; k++) r.deck.push(C.make(pool[Math.floor(r.rng() * pool.length)], 0));
    if (i % 2 === 0) XY.run.addRelic(r, 'rl_ruyi');
    const b = autoBattle(r, enc, seedBase + 50000 + i);
    if (b.result === 'win') w++;
  }
  return w / n;
}
const allChars = ['wukong', 'bajie', 'shaseng', 'tangseng'];
const normalRate = rateRealistic(E.encounterById('e1a'), allChars, 80, 3000);
const eliteRate = rateRealistic(E.encounterById('e1e'), allChars, 80, 4000);
const elite2Rate = rateRealistic(E.encounterById('e2f'), allChars, 80, 4500);
const bossRate = rateRealistic(E.encounterById('b1a'), allChars, 80, 5000);
const boss2Rate = rateRealistic(E.encounterById('b1b'), allChars, 80, 6000);
const act2Rate = rateRealistic(E.encounterById('b2a'), allChars, 80, 7000);
console.log('    普通 ' + (normalRate * 100).toFixed(0) + '%  精英 ' + (eliteRate * 100).toFixed(0) +
  '%  精英2 ' + (elite2Rate * 100).toFixed(0) + '%  妖王(白骨) ' + (bossRate * 100).toFixed(0) +
  '%  妖王(黄风) ' + (boss2Rate * 100).toFixed(0) + '%  妖王(黑熊) ' + (act2Rate * 100).toFixed(0) + '%');
ok(normalRate >= 0.90, '普通战 ≥90%（不能靠普通战劝退）');
ok(eliteRate >= 0.60, '第一章精英 ≥60%（首批精英不给硬墙）');
ok(elite2Rate >= 0.40 && elite2Rate <= 0.95, '第二章精英 40%–95%（跨章压力）');
ok(bossRate >= 0.55 && bossRate <= 0.95, '第一章妖王 55%–95%');
ok(boss2Rate >= 0.40 && boss2Rate <= 0.92, '第一章另一妖王 40%–92%');
ok(act2Rate >= 0.25 && act2Rate <= 0.80, '第二章妖王 25%–80%（用一章牌组打时应偏难）');

/* ============ 3. 各角色对同一遭遇的胜率 ============ */
console.log('\n[3] 角色平衡（普通战 e1a 100 场）');
for (const cid of CH.list) {
  let w = 0, l = 0;
  for (let i = 0; i < 100; i++) {
    const r = XY.run.create(cid, 7000 + i);
    const b = autoBattle(r, E.encounterById('e1a'), 9000 + i);
    if (b.result === 'win') w++; else l++;
  }
  console.log('    ' + CH.get(cid).name + ': 胜率 ' + w + '%  平均剩余血 ' + Math.round(XY.run.create(cid, 1).hp));
}

/* ============ 4. 全流程模拟 ============ */
console.log('\n[4] 全流程推进（不自动战斗，只验证地图/奖励/商店流程）');
try {
  const r = XY.run.create('bajie', 4242);
  let steps = 0;
  while (steps++ < 60) {
    if (!r.available || !r.available.length) break;
    const nid = r.available[0];
    const n = XY.run.enterNode(r, nid);
    if (!n) break;
    if (n.type === 'shop') { RUN_test_shop(r, n); }
    else if (n.type === 'rest') { XY.run.restHeal(r); }
    else if (n.type === 'event') { XY.run.applyEffects(r, XY.events.get(n.event).choices[0].effects, r.rng); }
    XY.run.addCard(r, XY.cards.roll(r.rng, r.charId, 1)[0], 0);
    if (n.type === 'boss') {
      XY.run.finishNode(r);
      r.act++;
      if (r.act <= 2) XY.run.genAct(r);
      else break;
      continue;
    }
    XY.run.finishNode(r);
  }
  ok(true, '地图流程走通 ' + r.floor + ' 步，章节 ' + (r.act + 1) + '，牌组 ' + r.deck.length + ' 张');
  ok(r.hp > 0 && r.hp <= r.maxHp, '生命值合法 ' + r.hp + '/' + r.maxHp);
} catch (e) {
  ok(false, '全流程异常: ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]);
}

function RUN_test_shop(r, n) {
  if (!n.shop) n.shop = XY.run.genShop(r, r.rng);
  const s = n.shop;
  ok(s.cards.length === 5, '商店 5 张卡');
}

/* ============ 4b. 终局可达性（灵山必须能打到） ============ */
console.log('\n[4b] 终局可达性');
try {
  const r = XY.run.create('wukong', 2024);
  r.act = 3;
  XY.run.genAct(r);
  ok(r.map.final === true, '第三章之后生成「灵山」终局章');
  ok(r.map.rows === 3, '终局章 3 层');
  let guard = 0;
  while (r.available.length && guard++ < 10) {
    const n = XY.run.enterNode(r, r.available[0]);
    if (!n) break;
    if (n.type === 'final') {
      ok(n.enc === 'bfin', '终局节点是「大雷音·如来」');
      ok(XY.enemies.encounterById(n.enc).mobs[0] === 'yao_rulai', '终局遭遇指向如来');
    }
    XY.run.finishNode(r);
    if (r.available.length === 0) break;
  }
  ok(r.available.length === 0, '终局章可以走到尽头（不会无限再生）');
} catch (e) {
  ok(false, '终局流程异常: ' + e.message);
}

/* ============ 5. 序列化 ============ */
console.log('\n[5] 存档');
try {
  const r = XY.run.create('shaseng', 888);
  r.revived = true;
  r.reviveCount = 1;
  const data = XY.run.serialize(r);
  const r2 = XY.run.deserialize(JSON.parse(JSON.stringify(data)));
  ok(r2.deck.length === r.deck.length, '存档往返牌组一致');
  ok(r2.relics.length === r.relics.length, '存档往返法宝一致');
  ok(r2.map.nodes.length === r.map.nodes.length, '存档往返地图一致');
  ok(r2.revived === true && r2.reviveCount === 1, '存档往返保留已复活状态');
} catch (e) {
  ok(false, '存档异常 ' + e.message);
}

/* ============ 6. 激励视频复活与录屏分享（growth） ============ */
console.log('\n[6] 激励视频复活与录屏分享');
try {
  const G = XY.growth, P = XY.platform, B = XY.battle;
  ok(!!G, 'XY.growth 已加载');

  /* A2: 复活血量公式 min(maxHp, ceil(maxHp * 0.30)) */
  ok(G.reviveHp(64) === 20, 'maxHp=64 复活血量 ceil(19.2)=20');
  ok(G.reviveHp(72) === 22, 'maxHp=72 复活血量 ceil(21.6)=22');
  ok(G.reviveHp(82) === 25, 'maxHp=82 复活血量 ceil(24.6)=25');
  ok(G.reviveHp(90) === 27, 'maxHp=90 复活血量 ceil(27)=27');
  ok(G.reviveHp(1) === 1, 'maxHp=1 复活血量不超过最大生命 (=1)');

  /* A1 + A2 + A3 + A4 + A5: 浏览器模拟广告复活完整链路 */
  const runB = XY.run.create('wukong', 7777);
  const encB = E.encounterById('e1a');
  const bat = B.create(runB, encB, XY.util.rng(101));
  ok(G.canRevive(runB) === true, '新局初始允许复活');

  /* 给敌人加状态并削减血量，验证复活后敌人状态完全保留 */
  const e0 = bat.enemies[0];
  e0.hp = Math.max(1, e0.hp - 7);
  B.addBuff(e0, 'strength', 3, true);
  B.addBuff(e0, 'vulnerable', 2, true);
  const snapEnemyHp = e0.hp;
  const snapEnemyStr = e0.buffs.strength;
  const snapEnemyVuln = e0.buffs.vulnerable;

  /* 玩家格挡残留 + 阵亡 */
  bat.player.block = 9;
  bat.energy = 0;
  bat.player.hp = 0;
  bat.player.alive = false;
  B.endBattle(bat, false);
  ok(bat.over === true && bat.result === 'lose', '阵亡后战斗进入失败状态');

  let simRes = null;
  G.requestRevive(bat, function (res) { simRes = res; });
  ok(simRes && simRes.ok === true && simRes.simulated === true && simRes.message === '', '浏览器无 tt 环境模拟广告立即复活且无错误提示');
  const expectedHp = Math.min(bat.player.maxHp, Math.ceil(bat.player.maxHp * 0.30));
  ok(bat.player.hp === expectedHp && runB.hp === expectedHp, '复活生命等于 min(maxHp, ceil(maxHp * 0.30)) = ' + expectedHp);
  ok(bat.energy === bat.energyMax, '复活后真气回满 (' + bat.energy + '/' + bat.energyMax + ')');
  ok(bat.hand.length === 5, '复活后手牌重抽至 5 张 (实际 ' + bat.hand.length + ')');
  ok(bat.player.block === 0, '复活后格挡清零');
  ok(bat.over === false && bat.phase === 'player' && bat.player.alive === true, '复活后回到玩家回合且战斗继续');
  ok(e0.hp === snapEnemyHp && e0.buffs.strength === snapEnemyStr && e0.buffs.vulnerable === snapEnemyVuln, '复活后敌人血量与状态（力量/易伤）完整保留');

  /* A3: 复活后可正常出牌并结束回合 */
  const playableIdx = bat.hand.findIndex(c => C.DB[c.id] && C.DB[c.id].type !== 'curse' && C.DB[c.id].cost <= bat.energy);
  ok(playableIdx >= 0, '复活后手牌中存在可打出的牌');
  ok(B.playCard(bat, playableIdx, e0) === true, '复活后可正常出牌');
  B.endPlayerTurn(bat);
  ok(bat.phase === 'ending', '复活后可正常结束回合');

  /* A4: 每局仅一次，第二次阵亡不可再复活 */
  ok(G.canRevive(runB) === false, '已复活一次后本局不再允许复活');
  bat.player.hp = 0; bat.player.alive = false; B.endBattle(bat, false);
  let secondRes = null;
  G.requestRevive(bat, function (res) { secondRes = res; });
  ok(secondRes && secondRes.ok === false && secondRes.reason === 'already_revived', '第二次申请复活被拒绝');

  /* A6: 抖音端广告位未配置 / 加载失败 / 中途关闭 均不复活且给可见提示 */
  const origIsDouyin = P.isDouyin;
  const origIsBrowser = P.isBrowser;
  const origAdUnit = P.AD_UNITS.revive;
  const origTT = globalThis.tt;
  try {
    P.isDouyin = true; P.isBrowser = false;

    /* 6.1 广告位未配置 */
    P.AD_UNITS.revive = '';
    P.resetAdInstance();
    const runD1 = XY.run.create('bajie', 301);
    const batD1 = B.create(runD1, E.encounterById('e1a'), XY.util.rng(301));
    batD1.player.hp = 0; batD1.player.alive = false; B.endBattle(batD1, false);
    let rUnconf = null;
    G.requestRevive(batD1, function (res) { rUnconf = res; });
    ok(rUnconf && !rUnconf.ok && rUnconf.reason === 'unconfigured' && !!rUnconf.message, '抖音端广告位未配置不复活并给出可见提示');
    ok(batD1.player.alive === false && runD1.revived === false, '广告位未配置时玩家保持阵亡且未消耗复活次数');

    /* 6.2 广告加载失败 */
    P.AD_UNITS.revive = 'adunit-test-001';
    let mockOnClose = null, mockOnError = null;
    globalThis.tt = {
      createRewardedVideoAd: function () {
        return {
          onClose: function (fn) { mockOnClose = fn; },
          onError: function (fn) { mockOnError = fn; },
          show: function () { if (mockOnError) mockOnError({ errCode: 1004 }); return { catch: function () {} }; },
          load: function () { return { then: function () { return { catch: function () {} }; } }; }
        };
      }
    };
    P.resetAdInstance();
    let rLoadErr = null;
    G.requestRevive(batD1, function (res) { rLoadErr = res; });
    ok(rLoadErr && !rLoadErr.ok && rLoadErr.reason === 'load_error' && !!rLoadErr.message, '抖音端广告加载失败不复活并给出可见提示');
    ok(batD1.player.alive === false && runD1.revived === false, '广告加载失败时玩家保持阵亡');

    /* 6.3 用户中途关闭（isEnded: false） */
    globalThis.tt = {
      createRewardedVideoAd: function () {
        return {
          onClose: function (fn) { mockOnClose = fn; },
          onError: function (fn) { mockOnError = fn; },
          show: function () { if (mockOnClose) mockOnClose({ isEnded: false }); return { catch: function () {} }; },
          load: function () { return { then: function () { return { catch: function () {} }; } }; }
        };
      }
    };
    P.resetAdInstance();
    let rClosed = null;
    G.requestRevive(batD1, function (res) { rClosed = res; });
    ok(rClosed && !rClosed.ok && rClosed.reason === 'closed_early' && !!rClosed.message, '抖音端中途关闭广告（isEnded=false）不复活并给出提示');
    ok(batD1.player.alive === false && runD1.revived === false, '中途关闭时玩家保持阵亡');

    /* 6.4 完整观看（isEnded: true）成功复活 */
    globalThis.tt = {
      createRewardedVideoAd: function () {
        return {
          onClose: function (fn) { mockOnClose = fn; },
          onError: function (fn) { mockOnError = fn; },
          show: function () { if (mockOnClose) mockOnClose({ isEnded: true }); return { catch: function () {} }; },
          load: function () { return { then: function () { return { catch: function () {} }; } }; }
        };
      }
    };
    P.resetAdInstance();
    let rEnded = null;
    G.requestRevive(batD1, function (res) { rEnded = res; });
    ok(rEnded && rEnded.ok === true && batD1.player.alive === true && runD1.revived === true, '抖音端完整观看广告（isEnded=true）成功复活');

    /* A7 + A8: 抖音端录屏启停与视频分享 + 不发放游戏内奖励 */
    let recOnStop = null, recStartedDur = 0, sharedPayload = null;
    globalThis.tt = {
      getGameRecorderManager: function () {
        return {
          onStart: function () {},
          onStop: function (fn) { recOnStop = fn; },
          onError: function () {},
          start: function (o) { recStartedDur = o && o.duration; },
          stop: function () { if (recOnStop) recOnStop({ videoPath: 'ttfile://temp/run.mp4' }); }
        };
      },
      shareAppMessage: function (opt) { sharedPayload = opt; if (opt.success) opt.success(); }
    };
    P.resetRecorder();
    const runShare = XY.run.create('tangseng', 555);
    runShare.floor = 12;
    const beforeSnap = JSON.stringify({ hp: runShare.hp, gold: runShare.gold, deck: runShare.deck.length, relics: runShare.relics.slice() });
    const startRes = G.startRunRecord(runShare);
    ok(startRes.ok === true && recStartedDur === 60 && G.recordState === 'recording', '抖音端开局启动 60s 录屏');
    G.stopRunRecord();
    ok(G.recordState === 'stopped' && G.lastVideoPath === 'ttfile://temp/run.mp4', '结算停止录屏并保存 videoPath');
    let dyShareRes = null;
    G.shareRunVideo({ run: runShare, won: false }, function (res) { dyShareRes = res; });
    ok(dyShareRes && dyShareRes.ok === true && sharedPayload && sharedPayload.channel === 'video' && sharedPayload.extra.videoPath === 'ttfile://temp/run.mp4', '抖音端触发 channel=video 录屏分享');
    const afterDySnap = JSON.stringify({ hp: runShare.hp, gold: runShare.gold, deck: runShare.deck.length, relics: runShare.relics.slice() });
    ok(beforeSnap === afterDySnap, '抖音端分享不发放任何奖励（生命/铜钱/牌组/法宝无变化）');
  } finally {
    P.isDouyin = origIsDouyin;
    P.isBrowser = origIsBrowser;
    P.AD_UNITS.revive = origAdUnit;
    globalThis.tt = origTT;
    P.resetAdInstance();
    P.resetRecorder();
  }

  /* A7 + A8: 浏览器端分享提示且不抛异常、不发奖励 */
  const runBr = XY.run.create('shaseng', 666);
  const brSnapBefore = JSON.stringify({ hp: runBr.hp, gold: runBr.gold, deck: runBr.deck.length, relics: runBr.relics.slice() });
  let brShareRes = null;
  G.shareRunVideo({ run: runBr, won: true }, function (res) { brShareRes = res; });
  ok(brShareRes && brShareRes.ok === false && !!brShareRes.message, '浏览器端录屏分享不抛异常并给出明确提示');
  const brSnapAfter = JSON.stringify({ hp: runBr.hp, gold: runBr.gold, deck: runBr.deck.length, relics: runBr.relics.slice() });
  ok(brSnapBefore === brSnapAfter, '浏览器端分享不发放任何奖励（生命/铜钱/牌组/法宝无变化）');
} catch (e) {
  ok(false, '增长模块测试异常: ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]);
}

console.log('\n' + (fails === 0 ? '全部通过 ✓' : fails + ' 项失败 ✗'));
process.exit(fails === 0 ? 0 : 1);
