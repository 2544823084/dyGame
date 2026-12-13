#!/usr/bin/env node
/*
 * 美术资源批处理管线（依赖本机 Chrome/Edge 无头 Canvas，零第三方 npm 依赖）：
 *   1. 背景图 -> 750x1334 WebP (assets/bg/*.webp)
 *   2. 卡牌插画 -> 320x220 WebP (assets/cards/*.webp)
 *   3. 角色立绘 -> 边缘泛洪抠图 + 封闭纯白镂空清理 + 去白边抗锯齿 + 紧致脚底对齐裁切 -> 透明 WebP (assets/chars/*.webp)
 *
 * 用法：node tools/process-assets.js [--src <源目录>]
 */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.join(__dirname, '..');
const DEFAULT_SRC = path.join(
  process.env.USERPROFILE || process.env.HOME || '',
  '.cursor', 'projects', 'd-code-douyinGame', 'assets'
);
const srcArgIdx = process.argv.indexOf('--src');
const SRC_DIR = srcArgIdx >= 0 && process.argv[srcArgIdx + 1] ? path.resolve(process.argv[srcArgIdx + 1]) : DEFAULT_SRC;

const OUT_BG = path.join(ROOT, 'assets', 'bg');
const OUT_CHARS = path.join(ROOT, 'assets', 'chars');
const OUT_CARDS = path.join(ROOT, 'assets', 'cards');
fs.mkdirSync(OUT_BG, { recursive: true });
fs.mkdirSync(OUT_CHARS, { recursive: true });
fs.mkdirSync(OUT_CARDS, { recursive: true });

const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].find(p => fs.existsSync(p));
if (!CHROME) { console.error('未找到 Chrome/Edge'); process.exit(1); }

const JOBS = [
  /* 背景 */
  { src: 'bg_title.jpg', out: path.join(OUT_BG, 'title.webp'), kind: 'cover', w: 750, h: 1334, q: 0.80 },
  { src: 'bg_map.jpg', out: path.join(OUT_BG, 'map.webp'), kind: 'cover', w: 750, h: 1334, q: 0.78 },
  { src: 'bg_battle_ch1.jpg', out: path.join(OUT_BG, 'battle_ch1.webp'), kind: 'cover', w: 750, h: 1334, q: 0.80 },
  { src: 'bg_battle_ch2.jpg', out: path.join(OUT_BG, 'battle_ch2.webp'), kind: 'cover', w: 750, h: 1334, q: 0.80 },
  { src: 'bg_battle_ch3.jpg', out: path.join(OUT_BG, 'battle_ch3.webp'), kind: 'cover', w: 750, h: 1334, q: 0.80 },

  /* 主角与 NPC */
  { src: 'char_wukong.jpg', out: path.join(OUT_CHARS, 'wukong.webp'), kind: 'sprite', w: 420, h: 520, q: 0.86 },
  { src: 'char_bajie.jpg', out: path.join(OUT_CHARS, 'bajie.webp'), kind: 'sprite', w: 420, h: 520, q: 0.86 },
  { src: 'char_shaseng.jpg', out: path.join(OUT_CHARS, 'shaseng.webp'), kind: 'sprite', w: 420, h: 520, q: 0.86 },
  { src: 'char_tangseng.jpg', out: path.join(OUT_CHARS, 'tangseng.webp'), kind: 'sprite', w: 420, h: 520, q: 0.86 },
  { src: 'char_guanyin.jpg', out: path.join(OUT_CHARS, 'guanyin.webp'), kind: 'sprite', w: 420, h: 520, q: 0.86, keepInnerWhite: true },

  /* 敌人 */
  { src: 'char_xiaoyao.jpg', out: path.join(OUT_CHARS, 'xiaoyao.webp'), kind: 'sprite', w: 420, h: 520, q: 0.86 },
  { src: 'char_loubo.jpg', out: path.join(OUT_CHARS, 'loubo.webp'), kind: 'sprite', w: 420, h: 520, q: 0.86 },
  { src: 'char_baigujing.jpg', out: path.join(OUT_CHARS, 'baigujing.webp'), kind: 'sprite', w: 420, h: 520, q: 0.86 },
  { src: 'char_xiongpi.jpg', out: path.join(OUT_CHARS, 'xiongpi.webp'), kind: 'sprite', w: 420, h: 520, q: 0.86 },
  { src: 'char_honghaier.jpg', out: path.join(OUT_CHARS, 'honghaier.webp'), kind: 'sprite', w: 420, h: 520, q: 0.86 },
  { src: 'char_niumowang.jpg', out: path.join(OUT_CHARS, 'niumowang.webp'), kind: 'sprite', w: 440, h: 540, q: 0.86 },

  /* 卡牌插画 */
  { src: 'card_staff.jpg', out: path.join(OUT_CARDS, 'staff.webp'), kind: 'cover', w: 320, h: 220, q: 0.82 },
  { src: 'card_rake.jpg', out: path.join(OUT_CARDS, 'rake.webp'), kind: 'cover', w: 320, h: 220, q: 0.82 },
  { src: 'card_blade.jpg', out: path.join(OUT_CARDS, 'blade.webp'), kind: 'cover', w: 320, h: 220, q: 0.82 },
  { src: 'card_cloud.jpg', out: path.join(OUT_CARDS, 'cloud.webp'), kind: 'cover', w: 320, h: 220, q: 0.82 },
  { src: 'card_shield.jpg', out: path.join(OUT_CARDS, 'shield.webp'), kind: 'cover', w: 320, h: 220, q: 0.82 },
  { src: 'card_fire.jpg', out: path.join(OUT_CARDS, 'fire.webp'), kind: 'cover', w: 320, h: 220, q: 0.82 },
  { src: 'card_buddha.jpg', out: path.join(OUT_CARDS, 'buddha.webp'), kind: 'cover', w: 320, h: 220, q: 0.82 },
  { src: 'card_curse.jpg', out: path.join(OUT_CARDS, 'curse.webp'), kind: 'cover', w: 320, h: 220, q: 0.82 }
];

const HTML = `<!doctype html><html><body><script>
async function loadImg(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = e => rej(new Error('load fail: ' + url));
    img.src = url;
  });
}

function processCover(img, tw, th, q) {
  const cv = document.createElement('canvas');
  cv.width = tw; cv.height = th;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const scale = Math.max(tw / img.width, th / img.height);
  const sw = img.width * scale, sh = img.height * scale;
  ctx.drawImage(img, (tw - sw) / 2, (th - sh) / 2, sw, sh);
  return cv.toDataURL('image/webp', q);
}

function processSprite(img, tw, th, q, keepInnerWhite) {
  const w = img.width, h = img.height;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  const n = w * h;

  /* 1. 从四条外边缘做 BFS 泛洪抠除白底 */
  const bg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0, tail = 0;

  function isOuterWhite(i) {
    const o = i * 4;
    const r = d[o], g = d[o + 1], b = d[o + 2];
    const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
    return min >= 224 && (max - min) <= 28;
  }

  for (let x = 0; x < w; x++) {
    const top = x, bot = (h - 1) * w + x;
    if (!bg[top] && isOuterWhite(top)) { bg[top] = 1; queue[tail++] = top; }
    if (!bg[bot] && isOuterWhite(bot)) { bg[bot] = 1; queue[tail++] = bot; }
  }
  for (let y = 1; y < h - 1; y++) {
    const left = y * w, right = y * w + (w - 1);
    if (!bg[left] && isOuterWhite(left)) { bg[left] = 1; queue[tail++] = left; }
    if (!bg[right] && isOuterWhite(right)) { bg[right] = 1; queue[tail++] = right; }
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w, y = (idx - x) / w;
    if (x > 0) { const ni = idx - 1; if (!bg[ni] && isOuterWhite(ni)) { bg[ni] = 1; queue[tail++] = ni; } }
    if (x < w - 1) { const ni = idx + 1; if (!bg[ni] && isOuterWhite(ni)) { bg[ni] = 1; queue[tail++] = ni; } }
    if (y > 0) { const ni = idx - w; if (!bg[ni] && isOuterWhite(ni)) { bg[ni] = 1; queue[tail++] = ni; } }
    if (y < h - 1) { const ni = idx + w; if (!bg[ni] && isOuterWhite(ni)) { bg[ni] = 1; queue[tail++] = ni; } }
  }

  /* 2. 清理角色肢体/武器之间封闭的纯白镂空（如腿间、手臂与兵器间），保留高光小点与浅色衣袍 */
  if (!keepInnerWhite) {
    const seen = new Uint8Array(n);
    const comp = new Int32Array(n);
    function isPureHoleWhite(i) {
      const o = i * 4;
      const r = d[o], g = d[o + 1], b = d[o + 2];
      return r >= 247 && g >= 247 && b >= 247;
    }
    for (let i = 0; i < n; i++) {
      if (bg[i] || seen[i] || !isPureHoleWhite(i)) continue;
      let ch = 0, ct = 0;
      seen[i] = 1; comp[ct++] = i;
      while (ch < ct) {
        const idx = comp[ch++];
        const x = idx % w, y = (idx - x) / w;
        if (x > 0) { const ni = idx - 1; if (!bg[ni] && !seen[ni] && isPureHoleWhite(ni)) { seen[ni] = 1; comp[ct++] = ni; } }
        if (x < w - 1) { const ni = idx + 1; if (!bg[ni] && !seen[ni] && isPureHoleWhite(ni)) { seen[ni] = 1; comp[ct++] = ni; } }
        if (y > 0) { const ni = idx - w; if (!bg[ni] && !seen[ni] && isPureHoleWhite(ni)) { seen[ni] = 1; comp[ct++] = ni; } }
        if (y < h - 1) { const ni = idx + w; if (!bg[ni] && !seen[ni] && isPureHoleWhite(ni)) { seen[ni] = 1; comp[ct++] = ni; } }
      }
      if (ct >= 140) {
        for (let k = 0; k < ct; k++) bg[comp[k]] = 1;
      }
    }
  }

  /* 先把背景像素 alpha 置 0 */
  for (let i = 0; i < n; i++) {
    if (bg[i]) d[i * 4 + 3] = 0;
  }

  /* 3. 两轮边缘去白边（un-premultiply 白底混合并平滑 alpha） */
  for (let pass = 0; pass < 2; pass++) {
    const edge = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const a = d[i * 4 + 3];
        if (a === 0) continue;
        if (d[(i - 1) * 4 + 3] < 40 || d[(i + 1) * 4 + 3] < 40 || d[(i - w) * 4 + 3] < 40 || d[(i + w) * 4 + 3] < 40) {
          edge.push(i);
        }
      }
    }
    for (let k = 0; k < edge.length; k++) {
      const i = edge[k];
      const o = i * 4;
      const r = d[o], g = d[o + 1], b = d[o + 2];
      const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = max - min;
      if (lum > 150 && sat < 45) {
        const na = Math.max(0, Math.min(1, (242 - lum) / 96));
        if (na < 0.08) {
          d[o + 3] = 0;
        } else {
          /* 反解与纯白混合前的深墨前景色 */
          d[o] = Math.max(0, Math.min(255, Math.round((r - (1 - na) * 255) / na)));
          d[o + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - na) * 255) / na)));
          d[o + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - na) * 255) / na)));
          d[o + 3] = Math.round(d[o + 3] * na);
        }
      }
    }
  }

  ctx.putImageData(im, 0, 0);

  /* 4. 紧致裁剪并脚底居中对齐输出到目标尺寸 */
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const cw = Math.max(1, maxX - minX + 1);
  const ch = Math.max(1, maxY - minY + 1);
  const padX = 10, padTop = 10, padBot = 6;
  const scale = Math.min((tw - padX * 2) / cw, (th - padTop - padBot) / ch);
  const dw = Math.round(cw * scale);
  const dh = Math.round(ch * scale);
  const dx = Math.round((tw - dw) / 2);
  const dy = th - padBot - dh;

  const out = document.createElement('canvas');
  out.width = tw; out.height = th;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(cv, minX, minY, cw, ch, dx, dy, dw, dh);
  return out.toDataURL('image/webp', q);
}

window.runJob = async function (job) {
  const img = await loadImg('/src/' + encodeURIComponent(job.src));
  if (job.kind === 'cover') return processCover(img, job.w, job.h, job.q);
  return processSprite(img, job.w, job.h, job.q, !!job.keepInnerWhite);
};
</script></body></html>`;

/* 复用极简 CDP WebSocket */
function connect(url) {
  return new Promise((resolve, reject) => {
    const m = url.match(/^ws:\/\/([^:/]+):(\d+)(\/.*)$/);
    if (!m) return reject(new Error('bad ws url ' + url));
    const net = require('net');
    const crypto = require('crypto');
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(parseInt(m[2], 10), m[1], () => {
      sock.write(
        'GET ' + m[3] + ' HTTP/1.1\r\nHost: ' + m[1] + ':' + m[2] +
        '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ' + key +
        '\r\nSec-WebSocket-Version: 13\r\n\r\n'
      );
    });
    let buf = Buffer.alloc(0), upgraded = false, idc = 0;
    const pending = {};
    function sendFrame(data, op) {
      const payload = Buffer.from(data), len = payload.length, mask = crypto.randomBytes(4);
      let header;
      if (len < 126) { header = Buffer.alloc(2); header[1] = 0x80 | len; }
      else if (len < 65536) { header = Buffer.alloc(4); header[1] = 0x80 | 126; header.writeUInt16BE(len, 2); }
      else { header = Buffer.alloc(10); header[1] = 0x80 | 127; header.writeBigUInt64BE(BigInt(len), 2); }
      header[0] = 0x80 | (op || 1);
      const masked = Buffer.from(payload);
      for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i % 4];
      sock.write(Buffer.concat([header, mask, masked]));
    }
    let fragBuf = [];
    function parseFrames() {
      while (true) {
        if (buf.length < 2) return;
        const b0 = buf[0], b1 = buf[1], fin = (b0 & 0x80) !== 0, op = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
        let len = b1 & 0x7f, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        let mask = null;
        if (masked) { if (buf.length < off + 4) return; mask = buf.slice(off, off + 4); off += 4; }
        if (buf.length < off + len) return;
        let payload = buf.slice(off, off + len);
        if (mask) { payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4]; }
        buf = buf.slice(off + len);
        if (op === 1 || op === 0) {
          fragBuf.push(payload);
          if (fin) {
            const txt = Buffer.concat(fragBuf).toString('utf8');
            fragBuf = [];
            try {
              const msg = JSON.parse(txt);
              if (msg.id && pending[msg.id]) {
                const p = pending[msg.id]; delete pending[msg.id];
                if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
              }
            } catch (e) {}
          }
        } else if (op === 8) { sock.end(); return; }
        else if (op === 9) { sendFrame(Buffer.alloc(0), 10); }
      }
    }
    sock.on('data', d => {
      buf = Buffer.concat([buf, d]);
      if (!upgraded) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx < 0) return;
        buf = buf.slice(idx + 4);
        upgraded = true;
        resolve({
          send(method, params) {
            return new Promise((res, rej) => {
              const id = ++idc;
              pending[id] = { res, rej };
              sendFrame(JSON.stringify({ id, method, params: params || {} }));
            });
          },
          close() { try { sock.end(); } catch (e) {} }
        });
      }
      parseFrames();
    });
    sock.on('error', reject);
  });
}

function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
function getJson(url) {
  return new Promise((res, rej) => {
    http.get(url, r => {
      let d = ''; r.on('data', c => d += c);
      r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } });
    }).on('error', rej);
  });
}

(async function main() {
  const server = http.createServer((req, res) => {
    if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(HTML); return; }
    if (req.url.startsWith('/src/')) {
      const name = decodeURIComponent(req.url.slice(5));
      const f = path.join(SRC_DIR, name);
      if (!fs.existsSync(f)) { res.writeHead(404); res.end('missing ' + name); return; }
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      fs.createReadStream(f).pipe(res);
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  const userDir = path.join(require('os').tmpdir(), 'xy-assets-' + Date.now());
  const devPort = 9100 + Math.floor(Math.random() * 800);
  const proc = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + devPort, '--user-data-dir=' + userDir,
    'http://127.0.0.1:' + port + '/'
  ], { stdio: 'ignore' });

  const base = 'http://127.0.0.1:' + devPort;
  let pageWs = null;
  const t0 = Date.now();
  while (!pageWs && Date.now() - t0 < 25000) {
    try {
      const list = await getJson(base + '/json/list');
      const page = list.find(t => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) pageWs = page.webSocketDebuggerUrl;
    } catch (e) {}
    if (!pageWs) await wait(200);
  }
  if (!pageWs) { console.error('无法连接 Chrome CDP'); proc.kill(); process.exit(1); }

  const c = await connect(pageWs);
  await c.send('Runtime.enable');
  await wait(500);

  let totalBytes = 0;
  for (const job of JOBS) {
    const srcFile = path.join(SRC_DIR, job.src);
    if (!fs.existsSync(srcFile)) {
      console.log('  ! 跳过缺失源文件: ' + job.src);
      continue;
    }
    const r = await c.send('Runtime.evaluate', {
      expression: 'window.runJob(' + JSON.stringify(job) + ')',
      awaitPromise: true,
      returnByValue: true
    });
    if (r.exceptionDetails) throw new Error(job.src + ': ' + JSON.stringify(r.exceptionDetails));
    const dataUrl = r.result.value;
    const b64 = dataUrl.split(',')[1];
    const buf = Buffer.from(b64, 'base64');
    fs.writeFileSync(job.out, buf);
    totalBytes += buf.length;
    console.log('  ✓ ' + path.relative(ROOT, job.out).padEnd(30) + ' ' + (buf.length / 1024).toFixed(1) + ' KB');
  }

  console.log('\n全部资源处理完成，总计 ' + (totalBytes / 1024).toFixed(1) + ' KB');
  c.close();
  proc.kill();
  server.close();
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {}
})().catch(e => { console.error(e); process.exit(1); });
