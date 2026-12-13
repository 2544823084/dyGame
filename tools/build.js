#!/usr/bin/env node
/*
 * 打包：把 src 下的脚本按依赖顺序拼成单个 game.js（抖音小游戏用）
 * 用法：node tools/build.js [--out dist]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, process.argv.includes('--out')
  ? process.argv[process.argv.indexOf('--out') + 1]
  : 'dist');

/* 单一来源：直接从 index.html 读取脚本顺序，避免两份清单不同步 */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const ORDER = [];
const re = /<script\s+src="([^"]+)"><\/script>/g;
let m;
while ((m = re.exec(html))) ORDER.push(m[1]);
if (!ORDER.length) { console.error('index.html 里没有找到任何 <script src>'); process.exit(1); }

let out = '/* 西游·八十一难 — 打包产物，请勿直接修改；源文件见 src/ */\n';
for (const f of ORDER) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) { console.error('缺少文件: ' + f); process.exit(1); }
  const src = fs.readFileSync(p, 'utf8');
  out += '\n/* ===================== ' + f + ' ===================== */\n';
  /* 去掉 BOM */
  out += src.replace(/^\uFEFF/, '');
}
out += '\n/* ===================== 启动 ===================== */\n';
out += 'XY.main();\n';

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'game.js'), out, 'utf8');

/* 同步复制美术资源 assets/ -> dist/assets/ */
function copyDir(src, dst) {
  if (!fs.existsSync(src)) return 0;
  fs.mkdirSync(dst, { recursive: true });
  let bytes = 0;
  for (const name of fs.readdirSync(src)) {
    const sp = path.join(src, name);
    const dp = path.join(dst, name);
    const st = fs.statSync(sp);
    if (st.isDirectory()) bytes += copyDir(sp, dp);
    else { fs.copyFileSync(sp, dp); bytes += st.size; }
  }
  return bytes;
}
const assetDst = path.join(OUT_DIR, 'assets');
if (fs.existsSync(assetDst)) fs.rmSync(assetDst, { recursive: true, force: true });
const assetBytes = copyDir(path.join(ROOT, 'assets'), assetDst);

/* 同步写 game.json / project.config.json */
const gameJson = {
  deviceOrientation: 'portrait',
  showStatusBar: false,
  networkTimeout: { request: 10000, connectSocket: 10000, uploadFile: 10000, downloadFile: 10000 },
  subpackages: []
};
fs.writeFileSync(path.join(OUT_DIR, 'game.json'), JSON.stringify(gameJson, null, 2), 'utf8');

const projectConfig = {
  miniprogramRoot: './',
  projectname: 'xiyou81',
  description: '西游·八十一难 — 卡牌 Roguelike',
  appid: 'tt0000000000000000',
  setting: { urlCheck: false, es6: true, minified: true, postcss: true }
};
fs.writeFileSync(path.join(OUT_DIR, 'project.config.json'), JSON.stringify(projectConfig, null, 2), 'utf8');

const jsBytes = Buffer.byteLength(out, 'utf8');
const totalKB = ((jsBytes + assetBytes) / 1024).toFixed(1);
console.log('✓ 打包完成: ' + path.join(OUT_DIR, 'game.js') +
  '  (JS ' + (jsBytes / 1024).toFixed(1) + ' KB + 美术 ' + (assetBytes / 1024).toFixed(1) + ' KB = 总计 ' + totalKB + ' KB)');
if (parseFloat(totalKB) > 3600) console.log('  ! 接近 4MB 主包上限，建议拆分章节分包 subpackages');
