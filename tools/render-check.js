#!/usr/bin/env node
/*
 * 用本机 Chrome/Edge 无头模式 + CDP 做真实渲染验证：
 * 启动页面 -> 逐帧推进 -> 自动点击进入各场景 -> 截图
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'tools', 'shots');
const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].find(p => fs.existsSync(p));

if (!CHROME) { console.error('未找到 Chrome/Edge'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });

/* ---- 极简静态服务器 ---- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg'
};
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

/* ---- CDP over raw WebSocket（无依赖实现） ---- */
function connect(url) {
  return new Promise((resolve, reject) => {
    const m = url.match(/^ws:\/\/([^:/]+):(\d+)(\/.*)$/);
    if (!m) return reject(new Error('bad ws url ' + url));
    const net = require('net');
    const crypto = require('crypto');
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(parseInt(m[2], 10), m[1], () => {
      sock.write(
        'GET ' + m[3] + ' HTTP/1.1\r\n' +
        'Host: ' + m[1] + ':' + m[2] + '\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        'Sec-WebSocket-Key: ' + key + '\r\n' +
        'Sec-WebSocket-Version: 13\r\n\r\n'
      );
    });
    let buf = Buffer.alloc(0);
    let upgraded = false;
    const handlers = [];
    let msgHandlers = [];
    let idc = 0;
    const pending = {};

    function parseFrames() {
      while (true) {
        if (buf.length < 2) return;
        const b0 = buf[0], b1 = buf[1];
        const fin = (b0 & 0x80) !== 0;
        const op = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let len = b1 & 0x7f;
        let off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        let mask = null;
        if (masked) { if (buf.length < off + 4) return; mask = buf.slice(off, off + 4); off += 4; }
        if (buf.length < off + len) return;
        let payload = buf.slice(off, off + len);
        if (mask) { payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4]; }
        buf = buf.slice(off + len);
        if (op === 1) {
          const txt = payload.toString('utf8');
          msgHandlers.forEach(h => h(txt));
        } else if (op === 8) {
          sock.end();
          return;
        } else if (op === 9) {
          sendFrame(Buffer.alloc(0), 10);
        }
      }
    }

    function sendFrame(data, op) {
      const payload = Buffer.from(data);
      const len = payload.length;
      let header;
      const mask = crypto.randomBytes(4);
      if (len < 126) { header = Buffer.alloc(2); header[1] = 0x80 | len; }
      else if (len < 65536) { header = Buffer.alloc(4); header[1] = 0x80 | 126; header.writeUInt16BE(len, 2); }
      else { header = Buffer.alloc(10); header[1] = 0x80 | 127; header.writeBigUInt64BE(BigInt(len), 2); }
      header[0] = 0x80 | (op || 1);
      const masked = Buffer.from(payload);
      for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i % 4];
      sock.write(Buffer.concat([header, mask, masked]));
    }

    sock.on('data', d => {
      buf = Buffer.concat([buf, d]);
      if (!upgraded) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx < 0) return;
        buf = buf.slice(idx + 4);
        upgraded = true;
        resolve(api);
      }
      parseFrames();
    });
    sock.on('error', reject);

    const api = {
      send(method, params) {
        return new Promise((res, rej) => {
          const id = ++idc;
          pending[id] = { res, rej };
          sendFrame(JSON.stringify({ id, method, params: params || {} }));
        });
      },
      onMessage(fn) { msgHandlers.push(fn); },
      close() { try { sock.end(); } catch (e) {} }
    };
    msgHandlers.push(txt => {
      let msg;
      try { msg = JSON.parse(txt); } catch (e) { return; }
      if (msg.id && pending[msg.id]) {
        const p = pending[msg.id]; delete pending[msg.id];
        if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
      }
    });
  });
}

function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
function getJson(url) {
  return new Promise((res, rej) => {
    http.get(url, r => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } });
    }).on('error', rej);
  });
}

(async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const url = 'http://127.0.0.1:' + port + '/index.html';
  console.log('server', url);

  const userDir = path.join(require('os').tmpdir(), 'xy-chrome-' + Date.now());
  const devPort = 9000 + Math.floor(Math.random() * 900);
  const proc = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=' + devPort,
    '--user-data-dir=' + userDir,
    '--window-size=750,1334',
    '--force-device-scale-factor=1',
    url
  ], { stdio: 'ignore' });

  const base = 'http://127.0.0.1:' + devPort;
  let wsUrl = null;
  const t0 = Date.now();
  while (!wsUrl && Date.now() - t0 < 25000) {
    try {
      const v = await getJson(base + '/json/version');
      if (v && v.webSocketDebuggerUrl) wsUrl = v.webSocketDebuggerUrl;
    } catch (e) {}
    if (!wsUrl) await wait(200);
  }
  if (!wsUrl) { console.error('无法连接调试端口'); proc.kill(); process.exit(1); }

  let pageWs = null;
  for (let i = 0; i < 40 && !pageWs; i++) {
    try {
      const list = await getJson(base + '/json/list');
      const page = list.find(t => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) pageWs = page.webSocketDebuggerUrl;
    } catch (e) {}
    if (!pageWs) await wait(150);
  }
  if (!pageWs) { console.error('找不到页面 target'); proc.kill(); process.exit(1); }

  const c = await connect(pageWs);
  const errors = [];
  c.onMessage(t => {
    const msg = JSON.parse(t);
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push((d.exception && d.exception.description) || d.text);
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(msg.params.args.map(a => a.value || a.description || '').join(' '));
    }
  });
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  await c.send('Log.enable');

  await wait(1200);

  async function evalJs(expr) {
    const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: false });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description));
    return r.result.value;
  }

  async function shot(name) {
    const r = await c.send('Page.captureScreenshot', { format: 'png' });
    const f = path.join(OUT, name + '.png');
    fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
    console.log('  截图 ' + path.basename(f));
  }

  async function click(x, y) {
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await wait(40);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await wait(120);
  }
  async function drag(x1, y1, x2, y2) {
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', clickCount: 1 });
    for (let i = 1; i <= 8; i++) {
      await c.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved', x: x1 + (x2 - x1) * i / 8, y: y1 + (y2 - y1) * i / 8, button: 'left', buttons: 1
      });
      await wait(20);
    }
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', clickCount: 1 });
    await wait(250);
  }

  const shots = [];

  /* 用页面里真实的 UI 热区来点，避免硬编码坐标随分辨率失效 */
  async function clickStable(key) {
    const raw = await evalJs(`(()=>{
      const r = XY.ui._stable && XY.ui._stable['${key}'];
      return r ? JSON.stringify({x:r.x+r.w/2, y:r.y+r.h/2, dis:!!r.disabled}) : null;
    })()`);
    if (!raw) { console.log('  ! 找不到按钮 ' + key); return false; }
    const p = JSON.parse(raw);
    if (p.dis) { console.log('  ! 按钮不可用 ' + key); return false; }
    await click(...toScreen(p.x, p.y));
    return true;
  }

  async function dragCard(index) {
    const raw = await evalJs(`(()=>{
      const s = XY.engine.top();
      const lay = s.handLayout();
      if (!lay.length) return null;
      const i = Math.min(${index}, lay.length-1);
      return JSON.stringify({x: lay[i].x + 88, y: lay[i].y + 100});
    })()`);
    if (!raw) return false;
    const p = JSON.parse(raw);
    /* 拖到出牌线以上 */
    const targetY = (await evalJs('XY.engine.top().playLine || XY.draw.H * 0.5')) * 0.92;
    await drag(...toScreen(p.x, p.y), ...toScreen(p.x, targetY));
    return true;
  }

  shots.push('01-title');
  await shot('01-title');

  /* 点击开始 */
  const info = await evalJs('JSON.stringify({W:XY.draw.W,H:XY.draw.H,scale:XY.draw.scale,fps:XY.engine.fps,scene:Object.keys(XY.scenes).length})');
  console.log('  画布信息', info);
  const { W, H, scale } = JSON.parse(info);
  const toScreen = (lx, ly) => [lx * scale, ly * scale];

  await clickStable('title_start');
  await wait(700);
  console.log('  UI 稳定按钮:', await evalJs('Object.keys(XY.ui._stable).join("|")'), '场景:', await evalJs('XY.engine.top() === XY.scenes.select ? "select" : (XY.engine.top() === XY.scenes.title ? "title" : "other")'));
  await shot('02-select');

  /* 选角页：点第二个角色再开始 */
  await evalJs('(()=>{ XY.engine.top().sel = 1; return 1 })()');
  await wait(400);
  await shot('03-select-bajie');

  await clickStable('sel_start');
  await wait(1000);
  await shot('04-map');

  /* 直接进入一场普通战 */
  await evalJs(`(()=>{
    const run = XY.engine.top().run;
    const enc = XY.enemies.encounterById('e1a');
    XY.engine.replace(XY.scenes.battle, {run:run, enc:enc, node:{id:'x',type:'battle'}, kind:'battle'});
    return 1;
  })()`);
  await wait(1200);
  await shot('05-battle');

  /* 拖拽出牌（验证真实拖拽链路：按下 → 越过出牌线 → 释放即打出） */
  const dragOk = await dragCard(0);
  await wait(900);
  console.log('  拖拽出牌:', dragOk, await evalJs(`(()=>{
    const s = XY.engine.top();
    if (!s.b) return 'no-battle';
    return JSON.stringify({hand:s.b.hand.length, discard:s.b.discard.length, energy:s.b.energy});
  })()`));
  await shot('06-battle-after-play');

  /* 结束回合 */
  await clickStable('end_turn');
  await wait(2600);
  await shot('07-enemy-turn');

  /* 强制胜利进入奖励 */
  await evalJs(`(()=>{
    const s = XY.engine.top();
    const b = s.b;
    b.enemies.forEach(e=>{ e.hp = 0; e.alive = false; });
    XY.battle.endBattle(b, true);
    return 1;
  })()`);
  await wait(2200);
  await shot('08-reward');

  /* 各个界面 */
  await evalJs(`(()=>{
    const run = XY.engine.top().run;
    XY.engine.replace(XY.scenes.shop, {run:run, node:{id:'sp',type:'shop'}});
    return 1;
  })()`);
  await wait(700);
  await shot('09-shop');

  await evalJs(`(()=>{
    const run = XY.engine.top().run;
    XY.engine.replace(XY.scenes.rest, {run:run, node:{id:'rs',type:'rest'}});
    return 1;
  })()`);
  await wait(700);
  await shot('10-rest');

  await evalJs(`(()=>{
    const run = XY.engine.top().run;
    XY.engine.replace(XY.scenes.event, {run:run, eventId:'ev_guanyin', node:{id:'ev',type:'event'}});
    return 1;
  })()`);
  await wait(700);
  await shot('11-event');

  await evalJs(`(()=>{
    const run = XY.engine.top().run;
    run.floor = 37; run.won = true;
    XY.engine.replace(XY.scenes.over, {run:run, stats:{dmgDealt:1234}, won:true});
    return 1;
  })()`);
  await wait(1500);
  const winHasShare = await evalJs('!!(XY.ui._stable && XY.ui._stable.over_share)');
  if (!winHasShare) throw new Error('通关结算页缺少 over_share 按钮');
  await shot('12-over');

  /* ---- 真实浏览器验证：激励视频复活（模拟广告）+ 二次阵亡直接结算 + 结算录屏分享 ---- */
  console.log('  --- 浏览器验证：激励视频复活与录屏分享 ---');
  await evalJs(`(()=>{
    const run = XY.run.create('wukong', 2026);
    run.floor = 6;
    XY.engine.replace(XY.scenes.battle, {run:run, enc:XY.enemies.encounterById('e1a'), node:{id:'rv',type:'battle'}, kind:'battle'});
    const s = XY.engine.top();
    const e0 = s.b.enemies[0];
    e0.hp = Math.max(1, e0.hp - 5);
    XY.battle.addBuff(e0, 'strength', 2, true);
    XY.battle.addBuff(e0, 'vulnerable', 2, true);
    window.__reviveSnap = { enemyHp: e0.hp, enemyStr: e0.buffs.strength, enemyVuln: e0.buffs.vulnerable };
    s.b.player.block = 8;
    s.b.energy = 0;
    s.b.player.hp = 0;
    s.b.player.alive = false;
    XY.battle.endBattle(s.b, false);
    return 1;
  })()`);
  await wait(1300);
  const modalState = JSON.parse(await evalJs(`JSON.stringify({
    inBattle: XY.engine.top() === XY.scenes.battle,
    open: !!(XY.engine.top().revivePrompt && XY.engine.top().revivePrompt.open),
    hasWatch: !!(XY.ui._stable && XY.ui._stable.revive_watch),
    hasGiveup: !!(XY.ui._stable && XY.ui._stable.revive_giveup)
  })`));
  if (!modalState.inBattle || !modalState.open || !modalState.hasWatch || !modalState.hasGiveup) {
    throw new Error('阵亡后未弹出复活确认弹层: ' + JSON.stringify(modalState));
  }
  await shot('15-revive-modal');

  /* 真实点击「看广告复活」（浏览器走模拟广告立即复活） */
  const watchClicked = await clickStable('revive_watch');
  if (!watchClicked) throw new Error('未能点击 revive_watch 按钮');
  await wait(500);
  const afterRevive = JSON.parse(await evalJs(`(()=>{
    const s = XY.engine.top();
    const b = s.b;
    const e0 = b.enemies[0];
    return JSON.stringify({
      promptClosed: !s.revivePrompt,
      alive: b.player.alive,
      over: b.over,
      phase: b.phase,
      hp: b.player.hp,
      maxHp: b.player.maxHp,
      expectedHp: Math.min(b.player.maxHp, Math.ceil(b.player.maxHp * 0.30)),
      energy: b.energy,
      energyMax: b.energyMax,
      hand: b.hand.length,
      block: b.player.block,
      enemyHpOk: e0.hp === window.__reviveSnap.enemyHp,
      enemyStrOk: e0.buffs.strength === window.__reviveSnap.enemyStr,
      enemyVulnOk: e0.buffs.vulnerable === window.__reviveSnap.enemyVuln,
      revivedFlag: !!s.run.revived,
      toast: XY.scenes.__toast || ''
    });
  })()`));
  console.log('  复活状态断言:', JSON.stringify(afterRevive));
  if (!afterRevive.promptClosed || !afterRevive.alive || afterRevive.over || afterRevive.phase !== 'player' ||
      afterRevive.hp !== afterRevive.expectedHp || afterRevive.energy !== afterRevive.energyMax ||
      afterRevive.hand !== 5 || afterRevive.block !== 0 ||
      !afterRevive.enemyHpOk || !afterRevive.enemyStrOk || !afterRevive.enemyVulnOk ||
      !afterRevive.revivedFlag || afterRevive.toast !== '') {
    throw new Error('复活后状态不符合预期: ' + JSON.stringify(afterRevive));
  }
  await shot('16-after-revive');

  /* 复活后拖拽出牌并结束回合，验证战斗可正常继续 */
  const dragAfterRevive = await dragCard(0);
  await wait(400);
  const endAfterRevive = await clickStable('end_turn');
  if (!dragAfterRevive || !endAfterRevive) throw new Error('复活后无法正常出牌或结束回合');
  await wait(1200);

  /* 同局第二次阵亡 -> 不再弹出复活，直接进入失败结算页 */
  await evalJs(`(()=>{
    const s = XY.engine.top();
    s.b.player.hp = 0; s.b.player.alive = false;
    XY.battle.endBattle(s.b, false);
    return 1;
  })()`);
  await wait(1300);
  const secondDeath = JSON.parse(await evalJs(`JSON.stringify({
    isOver: XY.engine.top() === XY.scenes.over,
    won: !!XY.engine.top().won,
    hasShare: !!(XY.ui._stable && XY.ui._stable.over_share)
  })`));
  if (!secondDeath.isOver || secondDeath.won || !secondDeath.hasShare) {
    throw new Error('二次阵亡未直接进入失败结算或缺少分享按钮: ' + JSON.stringify(secondDeath));
  }

  /* 点击失败结算页「分享本局录像」：浏览器给出提示且不改变任何局内资源 */
  const shareBefore = await evalJs(`(()=>{
    const r = XY.engine.top().run;
    return JSON.stringify({ hp: r.hp, gold: r.gold, deck: r.deck.length, relics: r.relics.slice() });
  })()`);
  const shareClicked = await clickStable('over_share');
  if (!shareClicked) throw new Error('未能点击失败结算页 over_share 按钮');
  await wait(400);
  const shareAfter = await evalJs(`(()=>{
    const s = XY.engine.top();
    const r = s.run;
    return JSON.stringify({
      hp: r.hp, gold: r.gold, deck: r.deck.length, relics: r.relics.slice(),
      toast: s.toastMsg || XY.scenes.__toast || ''
    });
  })()`);
  const parsedAfter = JSON.parse(shareAfter);
  const parsedBefore = JSON.parse(shareBefore);
  if (!parsedAfter.toast) throw new Error('浏览器点击分享未显示提示');
  if (parsedAfter.hp !== parsedBefore.hp || parsedAfter.gold !== parsedBefore.gold ||
      parsedAfter.deck !== parsedBefore.deck || JSON.stringify(parsedAfter.relics) !== JSON.stringify(parsedBefore.relics)) {
    throw new Error('点击分享后局内资源发生变化');
  }
  console.log('  分享断言通过:', parsedAfter.toast);
  await shot('17-over-lose-share');

  /* 牌库 / 法宝 / 战斗卡片放大 */
  await evalJs(`(()=>{
    const run = XY.run.create('wukong', 99);
    XY.engine.replace(XY.scenes.map, {run:run, fresh:false, showAct:false});
    return 1;
  })()`);
  await wait(900);
  await shot('13-map-fresh');

  await evalJs('(()=>{XY.engine.top().showDeck=true; return 1})()');
  await wait(400);
  await shot('14-deck');

  const perf = await evalJs('JSON.stringify({fps:XY.engine.fps,t:XY.engine.time,tweens:XY.tween.count(),regions:XY.ui.regions.length})');
  console.log('  性能', perf);

  /* ---- 第二种屏幕比例（19.5:9 真机）复检关键界面 ---- */
  try {
    await c.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 2, mobile: true
    });
    await wait(300);
    await evalJs('XY.draw.resize(390,844)');
    await wait(200);
    console.log('  --- 390x844 复检 ---');
    await evalJs(`(()=>{ XY.engine.replace(XY.scenes.title); return 1; })()`);
    await wait(700);
    await shot('tall-01-title');
    await evalJs(`(()=>{
      const run = XY.run.create('shaseng', 31337);
      XY.engine.replace(XY.scenes.battle, {run:run, enc:XY.enemies.encounterById('e1d'), node:{id:'x',type:'battle'}, kind:'battle'});
      return 1;
    })()`);
    await wait(900);
    await shot('tall-02-battle-3mobs');
    await evalJs(`(()=>{
      const run = XY.run.create('wukong', 4242);
      XY.engine.replace(XY.scenes.battle, {run:run, enc:XY.enemies.encounterById('b1a'), node:{id:'b',type:'boss'}, kind:'boss'});
      return 1;
    })()`);
    await wait(900);
    await shot('tall-03-boss');
    await evalJs(`(()=>{
      const run = XY.run.create('bajie', 99);
      XY.engine.replace(XY.scenes.map, {run:run, fresh:true});
      return 1;
    })()`);
    await wait(900);
    await shot('tall-04-map');
    await evalJs(`(()=>{
      const run = XY.run.create('tangseng', 777);
      run.floor = 5;
      XY.engine.replace(XY.scenes.reward, {run:run, kind:'battle', heal:3, stats:{dmgDealt:120}});
      return 1;
    })()`);
    await wait(700);
    await shot('tall-05-reward');
  } catch (e) {
    console.log('  (设备模拟复检跳过: ' + e.message + ')');
  }

  console.log('\n控制台错误: ' + (errors.length ? '\n  ' + errors.join('\n  ') : '无'));

  c.close();
  proc.kill();
  server.close();
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) { /* headless 退出后目录可能被占用，忽略 */ }

  if (errors.length) process.exit(1);
  console.log('\n全部场景渲染完成 ✓');
})().catch(e => { console.error(e); process.exit(1); });
