/* 绘图基础：画布适配、排版、面板、文字、图标、程序化角色 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util;
  var D = (XY.draw = {});

  D.canvas = null;
  D.ctx = null;
  D.W = 750;
  D.H = 1334;
  D.dpr = 1;
  D.scale = 1;
  D.logicalW = 750;
  D.logicalH = 1334;
  D.L = {};          // 布局
  D.FONT = '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", "SimSun", Georgia, serif';

  /* ---------------- 画布 ---------------- */
  D.init = function (canvas, info) {
    D.canvas = canvas;
    D.ctx = canvas.getContext('2d');
    D.info = info || {};
    D.dpr = Math.min(info && info.pixelRatio ? info.pixelRatio : 1, 2.5) || 1;
    D.resize(info && info.windowWidth, info && info.windowHeight);
  };

  D.resize = function (w, h) {
    var winW = w || (D.info && D.info.windowWidth) || 375;
    var winH = h || (D.info && D.info.windowHeight) || 667;
    D.dpr = Math.min((D.info && D.info.pixelRatio) || D.dpr || 1, 2.5) || 1;

    D.canvas.width = Math.floor(winW * D.dpr);
    D.canvas.height = Math.floor(winH * D.dpr);
    if (D.canvas.style) { D.canvas.style.width = winW + 'px'; D.canvas.style.height = winH + 'px'; }

    D.scale = (winW * D.dpr) / 750;
    D.W = 750;
    D.H = D.dpr * winH / D.scale;
    D.logicalW = D.W;
    D.logicalH = D.H;
    buildLayout();
  };

  /* 屏幕坐标 -> 逻辑坐标 */
  D.toLogical = function (cx, cy) { return { x: cx / D.scale, y: cy / D.scale }; };

  function buildLayout() {
    /* 逻辑坐标 = 设备像素 * 750 / windowWidth */
    var info = D.info || {};
    var winW = info.windowWidth || 375;
    var px2logical = D.W / winW;
    var safeTop = 20;

    try {
      var si = info.safeArea;
      if (si && typeof si.top === 'number') safeTop = si.top * px2logical;
    } catch (e) {}

    /* 抖音胶囊按钮在右上角，正文必须让开 */
    try {
      var mb = (XY.platform && XY.platform.menuButton) || null;
      if (mb && typeof mb.bottom === 'number' && mb.bottom > 0) {
        safeTop = Math.max(safeTop, mb.bottom * px2logical + 8);
      }
    } catch (e) {}

    /* 兜底：至少留出状态栏高度 */
    if (!isFinite(safeTop) || safeTop <= 0) safeTop = 20 * px2logical;
    safeTop = U.clamp(safeTop, 16, 160);

    D.L.safeTop = safeTop;
    D.L.margin = 28;
    D.L.hudH = 62;
    D.L.cardW = 190;
    D.L.cardH = 262;
    D.L.cardGap = 16;
    D.L.handY = D.H - 300;
    D.L.enemyY = safeTop + 110;
    D.L.heroY = D.H * 0.50;
    D.L.bottomBtnH = 84;
  }

  /* ---------------- 基础图形 ---------------- */
  D.clear = function (color) {
    var c = D.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, D.canvas.width, D.canvas.height);
    if (color) { c.fillStyle = color; c.fillRect(0, 0, D.canvas.width, D.canvas.height); }
    c.setTransform(D.scale, 0, 0, D.scale, 0, 0);
  };

  D.roundRect = function (x, y, w, h, r) {
    var c = D.ctx;
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  };

  /** 带渐变的面板 */
  D.panel = function (x, y, w, h, opt) {
    opt = opt || {};
    var c = D.ctx, r = opt.r === undefined ? 18 : opt.r;
    c.save();
    D.roundRect(x, y, w, h, r);
    if (opt.grad) {
      var g = c.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, opt.grad[0]); g.addColorStop(1, opt.grad[1]);
      c.fillStyle = g;
    } else c.fillStyle = opt.fill || 'rgba(20,16,28,0.82)';
    c.fill();
    if (opt.stroke !== null) {
      c.lineWidth = opt.lw || 2;
      c.strokeStyle = opt.stroke || 'rgba(255,214,140,0.35)';
      c.stroke();
    }
    if (opt.inner) {
      D.roundRect(x + 3, y + 3, w - 6, h - 6, Math.max(2, r - 3));
      c.lineWidth = 1; c.strokeStyle = opt.inner; c.stroke();
    }
    c.restore();
  };

  D.hline = function (x1, x2, y, color, lw) {
    var c = D.ctx;
    c.save(); c.beginPath(); c.moveTo(x1, y); c.lineTo(x2, y);
    c.strokeStyle = color || 'rgba(255,255,255,0.12)'; c.lineWidth = lw || 1; c.stroke(); c.restore();
  };

  D.circle = function (x, y, r, fill, stroke, lw) {
    var c = D.ctx;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 2; c.stroke(); }
  };

  D.ellipse = function (x, y, rx, ry, fill, rot) {
    var c = D.ctx;
    c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
  };

  /** 等比铺满绘制（背景 / 插画裁剪区） */
  D.imageCover = function (img, x, y, w, h, alpha) {
    if (!img) return false;
    var iw = img.naturalWidth || img.width || 0;
    var ih = img.naturalHeight || img.height || 0;
    if (!iw || !ih) return false;
    var c = D.ctx;
    var sc = Math.max(w / iw, h / ih);
    var dw = iw * sc, dh = ih * sc;
    c.save();
    if (alpha !== undefined && alpha < 1) c.globalAlpha = alpha;
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    c.restore();
    return true;
  };

  /* ---------------- 文字 ---------------- */
  D.text = function (str, x, y, opt) {
    opt = opt || {};
    var c = D.ctx;
    c.save();
    var size = opt.size || 26;
    var weight = opt.weight || 'normal';
    c.font = weight + ' ' + size + 'px ' + (opt.font || D.FONT);
    c.fillStyle = opt.color || '#f6efe3';
    c.textAlign = opt.align || 'left';
    c.textBaseline = opt.baseline || 'alphabetic';
    if (opt.alpha !== undefined) c.globalAlpha = opt.alpha;
    if (opt.shadow) { c.shadowColor = opt.shadow; c.shadowBlur = opt.shadowBlur || 8; c.shadowOffsetY = opt.shadowY || 0; }
    if (opt.rotate) { c.translate(x, y); c.rotate(opt.rotate); x = 0; y = 0; }
    if (opt.maxWidth) c.fillText(str, x, y, opt.maxWidth); else c.fillText(str, x, y);
    c.restore();
    return c.measureText ? 0 : 0;
  };

  D.measure = function (str, size, weight) {
    var c = D.ctx;
    c.save();
    c.font = (weight || 'normal') + ' ' + (size || 26) + 'px ' + D.FONT;
    var w = c.measureText(str).width;
    c.restore();
    return w;
  };

  /** 自动换行文本，返回占用高度（含中文避头尾处理） */
  D.wrap = function (str, x, y, maxW, opt) {
    opt = opt || {};
    var size = opt.size || 24, lh = opt.lineHeight || size * 1.45;
    var c = D.ctx;
    c.save();
    c.font = (opt.weight || 'normal') + ' ' + size + 'px ' + D.FONT;
    var lines = [], cur = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      var test = cur + ch;
      if (c.measureText(test).width > maxW && cur.length) { lines.push(cur); cur = ch; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    c.restore();
    /* 避头尾：标点不落在行首 */
    var PUNCT = '。，、；：！？）》」』%·…';
    for (var k = 1; k < lines.length; k++) {
      while (lines[k].length && PUNCT.indexOf(lines[k][0]) >= 0 && lines[k - 1].length < 60) {
        lines[k - 1] += lines[k][0];
        lines[k] = lines[k].slice(1);
      }
      if (!lines[k].length) { lines.splice(k, 1); k--; }
    }
    for (var m = 0; m < lines.length; m++) {
      D.text(lines[m], x, y + m * lh, opt);
    }
    return lines.length * lh;
  };

  /** 药丸标签 */
  D.pill = function (text, x, y, opt) {
    opt = opt || {};
    var size = opt.size || 20;
    var padX = opt.padX === undefined ? 12 : opt.padX;
    var h = opt.h || size + 14;
    var w = D.measure(text, size, opt.weight || 'bold') + padX * 2;
    var r = h / 2;
    var c = D.ctx;
    c.save();
    D.roundRect(x, y, w, h, r);
    c.fillStyle = opt.fill || 'rgba(255,255,255,0.10)';
    c.fill();
    if (opt.stroke) { c.strokeStyle = opt.stroke; c.lineWidth = 1.5; c.stroke(); }
    c.restore();
    D.text(text, x + w / 2, y + h / 2 + 1, { size: size, color: opt.color || '#f6efe3', align: 'center', baseline: 'middle', weight: opt.weight || 'bold' });
    return w;
  };

  /* ---------------- 进度条 ---------------- */
  D.bar = function (x, y, w, h, ratio, opt) {
    opt = opt || {};
    var c = D.ctx;
    ratio = U.clamp(ratio, 0, 1);
    var r = Math.min(h / 2, opt.r === undefined ? h / 2 : opt.r);
    c.save();
    D.roundRect(x, y, w, h, r);
    c.fillStyle = opt.bg || 'rgba(0,0,0,0.55)';
    c.fill();
    if (ratio > 0.001) {
      c.save();
      D.roundRect(x, y, Math.max(h * 0.9, w * ratio), h, r);
      c.clip();
      if (opt.grad) {
        var g = c.createLinearGradient(x, y, x, y + h);
        g.addColorStop(0, opt.grad[0]); g.addColorStop(1, opt.grad[1]);
        c.fillStyle = g;
      } else c.fillStyle = opt.fill || '#e0533f';
      c.fillRect(x, y, w * ratio, h);
      c.restore();
    }
    if (opt.stroke !== null) {
      D.roundRect(x, y, w, h, r);
      c.strokeStyle = opt.stroke || 'rgba(0,0,0,0.5)';
      c.lineWidth = opt.lw || 1.5;
      c.stroke();
    }
    c.restore();
  };

  D.shadow = function (x, y, rx, alpha) {
    var c = D.ctx;
    var g = c.createRadialGradient(x, y, 1, x, y, rx);
    g.addColorStop(0, 'rgba(0,0,0,' + (alpha || 0.45) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.save(); c.fillStyle = g;
    c.beginPath(); c.ellipse(x, y, rx, rx * 0.32, 0, 0, Math.PI * 2); c.fill(); c.restore();
  };

  /* ---------------- 关键词图标 ---------------- */
  var KW = {
    yi_shang: { c: '#ff7a5c', t: '易' },
    xu_ruo: { c: '#9b7bff', t: '弱' },
    po_jia: { c: '#c98a4b', t: '破' },
    du: { c: '#7ddc5a', t: '毒' },
    ran_shao: { c: '#ff9a3c', t: '燃' },
    li_liang: { c: '#ff5c5c', t: '力' },
    min_jie: { c: '#5ce0a0', t: '敏' },
    bao_ji: { c: '#ffd166', t: '暴' },
    hu_jia: { c: '#8fb8ff', t: '甲' },
    ge_dang: { c: '#b8dcff', t: '格' },
    chou_pai: { c: '#6fd0ff', t: '抽' },
    qi_li: { c: '#ffb347', t: '气' },
    hui_fu: { c: '#68e08a', t: '愈' },
    fa_bao: { c: '#ffcf6b', t: '宝' },
    yao_qi: { c: '#c56bff', t: '妖' }
  };
  D.KW = KW;

  /** 关键词徽标（含层数）。以 XY.keywords 为唯一数据源，D.KW 仅作兜底 */
  D.keywordIcon = function (key, x, y, size, stacks) {
    var kw = XY.keywords && XY.keywords[key];
    var info = kw ? { c: kw.color, t: kw.icon } : (KW[key] || { c: '#888', t: '?' });
    var c = D.ctx;
    var r = size / 2;
    c.save();
    c.beginPath();
    var sides = 8;
    for (var i = 0; i < sides; i++) {
      var a = (Math.PI * 2 * i) / sides - Math.PI / 8;
      var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.fillStyle = info.c;
    c.globalAlpha = 0.92;
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = '#1a1208';
    c.font = 'bold ' + Math.round(size * 0.55) + 'px ' + D.FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(info.t, x, y + 1);
    if (stacks !== undefined && stacks !== null) {
      c.font = 'bold ' + Math.round(size * 0.4) + 'px ' + D.FONT;
      c.fillStyle = '#fff';
      c.strokeStyle = 'rgba(0,0,0,0.8)'; c.lineWidth = 3;
      c.textAlign = 'right'; c.textBaseline = 'bottom';
      var sx = x + r * 0.95, sy = y + r * 1.05;
      c.strokeText(stacks, sx, sy);
      c.fillText(stacks, sx, sy);
    }
    c.restore();
  };

  /* ---------------- 程序化角色 ---------------- */
  /* spec: {type, skin, robe, trim, hair, accent, weapon, ears, horns, halo, scarf, crown, big} */

  var CHARS = {
    /* ---- 我方 ---- */
    wukong: { type: 'monkey', skin: '#d8a878', robe: '#d9483b', trim: '#f0c04a', hair: '#5a3a22', accent: '#f0c04a', weapon: 'staff', scarf: '#ffd166', crown: 'band' },
    bajie: { type: 'pig', skin: '#f2b3b8', robe: '#3f6f8f', trim: '#e8d9b0', hair: '#2f2a2a', accent: '#e8d9b0', weapon: 'rake', ears: 'pig' },
    shaseng: { type: 'monk', skin: '#8a9bb0', robe: '#4f5f7f', trim: '#c8d4e6', hair: '#1f2430', accent: '#c8d4e6', weapon: 'staff2', beard: true },
    tangseng: { type: 'monk', skin: '#f2d2b8', robe: '#f3ede0', trim: '#c9a227', hair: '#2b2b2b', accent: '#c9a227', weapon: 'khakkhara', crown: 'monk' },
    guanyin: { type: 'woman', skin: '#f4e8dc', robe: '#e8eee6', trim: '#d8b85c', hair: '#1d1c22', accent: '#8ad0b0', weapon: 'none', halo: true },
    bailong: { type: 'horse', skin: '#f2f2f4', robe: '#cfe3f5', trim: '#8fd0ff', hair: '#dfe9f2', accent: '#8fd0ff' },

    /* ---- 妖 ---- */
    xiaoyao: { type: 'monster', skin: '#7fa86a', robe: '#4a3b32', trim: '#9a7b4f', hair: '#2b3a24', accent: '#c04a3a', weapon: 'club', ears: 'pointy' },
    loubo: { type: 'monster', skin: '#a8895e', robe: '#4a2a2a', trim: '#c08a50', hair: '#2a1a16', accent: '#d06040', weapon: 'knife', ears: 'pointy', band: '#c94f3a' },
    xiongpi: { type: 'monster', skin: '#6b4a33', robe: '#3b2a20', trim: '#a87c4f', hair: '#2a1d16', accent: '#c0562f', weapon: 'axe', ears: 'bear' },
    baigujing: { type: 'woman', skin: '#efe6e0', robe: '#e8e2ea', trim: '#b9a6c9', hair: '#2a2430', accent: '#c9b6d8', weapon: 'none' },
    huangfeng: { type: 'monster', skin: '#c9a24a', robe: '#7a5c26', trim: '#e0c070', hair: '#8a6a20', accent: '#e8d090', weapon: 'fan', ears: 'pointy' },
    honghaier: { type: 'child', skin: '#f2b9a0', robe: '#c0392b', trim: '#f0c04a', hair: '#2a1d16', accent: '#ff7a3c', weapon: 'spear', crown: 'topknot', fire: true },
    zhizhu: { type: 'woman', skin: '#d8b8c8', robe: '#5a2f5f', trim: '#c76bb0', hair: '#241826', accent: '#e08ac0', weapon: 'none', spider: true },
    jinjiao: { type: 'monster', skin: '#c98a4b', robe: '#8a5a1f', trim: '#f0d060', hair: '#3a2a16', accent: '#f0d060', weapon: 'gourd', horns: 'gold' },
    niumowang: { type: 'boss', skin: '#6a4a3a', robe: '#2b2028', trim: '#c94f3a', hair: '#1a1418', accent: '#c94f3a', weapon: 'axe', horns: 'bull', big: true },
    erlang: { type: 'boss', skin: '#eeddc8', robe: '#3b4a6a', trim: '#cfd8e8', hair: '#1a1a22', accent: '#9fd0ff', weapon: 'spear', crown: 'third_eye', big: true },
    liuer: { type: 'monkey', skin: '#c09468', robe: '#2b2b33', trim: '#8a8a99', hair: '#3a2a20', accent: '#8a8a99', weapon: 'staff', crown: 'band6', big: true },
    rulai: { type: 'buddha', skin: '#f2d79a', robe: '#e8c45c', trim: '#fff2c0', hair: '#2a2a33', accent: '#fff2c0', weapon: 'none', halo: true, big: true }
  };
  D.CHARS = CHARS;

  D.charSpec = function (id) { return CHARS[id] || CHARS.xiaoyao; };

  /**
   * 绘制角色。x,y = 脚下中心点；h = 总身高
   */
  D.character = function (id, x, y, h, opt) {
    opt = opt || {};
    var s = D.charSpec(id);
    var c = D.ctx;
    var t = opt.t || 0;          // 动画时间
    var breathe = opt.idle === false ? 0 : Math.sin(t * 2.2 + (opt.seed || 0)) * h * 0.008;
    var flash = opt.flash || 0;  // 受击白闪
    var dead = opt.dead;
    var alpha = opt.alpha === undefined ? 1 : opt.alpha;
    var squash = opt.squash || 1;

    /* 路线 A：优先渲染已就绪的真美术透明立绘；无头/未加载时无缝回退至程序化绘制 */
    var spKey = XY.assets && XY.assets.charKey ? XY.assets.charKey(id) : null;
    var spImg = spKey ? XY.assets.get(spKey) : null;
    if (spImg) {
      var iw = spImg.naturalWidth || spImg.width;
      var ih = spImg.naturalHeight || spImg.height;
      var scaleMul = opt.spriteScale || 1.18;
      var dh = h * scaleMul;
      var dw = dh * (iw / ih);
      var bScale = opt.idle === false ? 1 : 1 + Math.sin(t * 2.2 + (opt.seed || 0)) * 0.012;
      c.save();
      if (alpha < 1) c.globalAlpha = alpha;
      c.translate(x, y);

      /* 脚底环境接触阴影 */
      if (opt.shadow !== false) {
        var sg = c.createRadialGradient(0, 0, 2, 0, 0, dw * 0.36);
        sg.addColorStop(0, 'rgba(0,0,0,0.58)');
        sg.addColorStop(0.65, 'rgba(0,0,0,0.22)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = sg;
        c.beginPath();
        c.ellipse(0, 0, dw * 0.38, Math.max(8, h * 0.075), 0, 0, Math.PI * 2);
        c.fill();
      }

      /* 呼吸微动 + 攻击前倾 */
      c.translate(0, breathe * 0.65);
      if (opt.flipX) c.scale(-1, 1);
      if (opt.attack) c.rotate(0.045 * Math.sin(t * 14));
      c.scale((1 / squash) * (2 - bScale), squash * bScale);

      c.drawImage(spImg, -dw / 2, -dh + Math.round(h * 0.03), dw, dh);

      /* 受击白闪：用 lighter 仅提亮立绘不透明区域，不污染背景 */
      if (flash > 0.01) {
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = Math.min(1, alpha * flash * 0.9);
        c.drawImage(spImg, -dw / 2, -dh + Math.round(h * 0.03), dw, dh);
        if (flash > 0.45) {
          c.globalAlpha = Math.min(1, alpha * (flash - 0.35) * 0.9);
          c.drawImage(spImg, -dw / 2, -dh + Math.round(h * 0.03), dw, dh);
        }
        c.globalCompositeOperation = 'source-over';
      }
      c.restore();
      return;
    }

    c.save();
    if (alpha < 1) c.globalAlpha = alpha;
    c.translate(x, y + breathe);
    if (dead) { c.globalAlpha *= Math.max(0, alpha - 0.0); }
    if (squash !== 1) c.scale(1 / squash, squash);

    var H = h, W = h * (s.type === 'woman' ? 0.335 : 0.40);
    var headR = h * 0.168;
    var headY = -h * 0.795;
    var bodyTop = -h * 0.66, bodyBot = -h * 0.09;

    /* 地面阴影 */
    var cg = c.createRadialGradient(0, 0, 1, 0, 0, W * 0.9);
    cg.addColorStop(0, 'rgba(0,0,0,0.40)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    c.save(); c.fillStyle = cg;
    c.beginPath(); c.ellipse(0, 0, W * 0.9, W * 0.3, 0, 0, Math.PI * 2); c.fill(); c.restore();

    /* 光环 */
    if (s.halo) {
      var hg = c.createRadialGradient(0, headY - headR * 0.6, headR * 0.4, 0, headY - headR * 0.6, headR * 2.6);
      hg.addColorStop(0, 'rgba(255,226,140,0.55)');
      hg.addColorStop(0.6, 'rgba(255,200,80,0.20)');
      hg.addColorStop(1, 'rgba(255,200,80,0)');
      c.fillStyle = hg;
      c.beginPath(); c.arc(0, headY - headR * 0.6, headR * 2.6, 0, Math.PI * 2); c.fill();
    }

    /* 披风 / 袈裟后摆 */
    c.fillStyle = shade(s.robe, -0.18);
    c.beginPath();
    c.moveTo(-W * 0.62, bodyTop);
    c.quadraticCurveTo(-W * 1.10, -h * 0.34, -W * 0.86, -h * 0.05);
    c.lineTo(W * 0.86, -h * 0.05);
    c.quadraticCurveTo(W * 1.10, -h * 0.34, W * 0.62, bodyTop);
    c.closePath();
    c.fill();

    /* 身体（袈裟） */
    var bg = c.createLinearGradient(-W / 2, bodyBot, W / 2, bodyTop);
    bg.addColorStop(0, shade(s.robe, -0.28));
    bg.addColorStop(0.45, s.robe);
    bg.addColorStop(1, shade(s.robe, 0.14));
    c.fillStyle = bg;
    c.beginPath();
    c.moveTo(-W * 0.40, bodyTop);
    c.quadraticCurveTo(-W * 0.54, bodyTop + h * 0.06, -W * 0.52, bodyBot - h * 0.05);
    c.quadraticCurveTo(-W * 0.50, bodyBot, 0, bodyBot);
    c.quadraticCurveTo(W * 0.50, bodyBot, W * 0.52, bodyBot - h * 0.05);
    c.quadraticCurveTo(W * 0.54, bodyTop + h * 0.06, W * 0.40, bodyTop);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.22)';
    c.lineWidth = Math.max(1.4, h * 0.010);
    c.stroke();

    /* 衣襟 */
    c.strokeStyle = s.trim;
    c.lineWidth = Math.max(2, h * 0.016);
    c.beginPath();
    c.moveTo(-W * 0.16, bodyTop + h * 0.005);
    c.quadraticCurveTo(W * 0.02, bodyTop + h * 0.16, -W * 0.02, bodyBot);
    c.stroke();
    c.beginPath();
    c.moveTo(W * 0.16, bodyTop + h * 0.005);
    c.quadraticCurveTo(-W * 0.02, bodyTop + h * 0.16, W * 0.02, bodyBot);
    c.stroke();

    /* 腰带 */
    c.fillStyle = s.trim;
    c.fillRect(-W * 0.46, bodyTop + h * 0.20, W * 0.92, h * 0.042);
    c.fillStyle = 'rgba(0,0,0,0.20)';
    c.fillRect(-W * 0.46, bodyTop + h * 0.242, W * 0.92, h * 0.010);

    /* 衣摆阴影 */
    c.fillStyle = 'rgba(0,0,0,0.16)';
    c.beginPath();
    c.ellipse(0, bodyBot - h * 0.012, W * 0.50, h * 0.022, 0, 0, Math.PI * 2);
    c.fill();

    /* 手臂 */
    c.strokeStyle = shade(s.robe, -0.14);
    c.lineWidth = h * 0.078;
    c.lineCap = 'round';
    var armSwing = opt.attack ? Math.sin(t * 14) * 0.25 : Math.sin(t * 2.2 + (opt.seed || 0)) * 0.05;
    c.beginPath();
    c.moveTo(-W * 0.34, bodyTop + h * 0.05);
    c.quadraticCurveTo(-W * 1.15, bodyTop + h * 0.19 + armSwing * h, -W * 1.00, bodyTop + h * 0.33);
    c.stroke();
    c.beginPath();
    c.moveTo(W * 0.34, bodyTop + h * 0.05);
    c.quadraticCurveTo(W * 1.15, bodyTop + h * 0.19 - armSwing * h, W * 1.00, bodyTop + h * 0.33);
    c.stroke();

    /* 手 */
    c.fillStyle = s.skin;
    c.beginPath(); c.arc(-W * 1.00, bodyTop + h * 0.35, h * 0.040, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(W * 1.00, bodyTop + h * 0.35, h * 0.040, 0, Math.PI * 2); c.fill();

    /* 脖子 */
    c.fillStyle = shade(s.skin, -0.08);
    c.fillRect(-headR * 0.3, headY + headR * 0.6, headR * 0.6, h * 0.10);

    /* 头 */
    drawHead(c, s, headR, headY, h, opt, t);

    /* 武器 */
    drawWeapon(c, s, W, H, h, opt, t);

    /* 受击白闪 */
    if (flash > 0) {
      c.globalCompositeOperation = 'source-atop';
      c.globalAlpha = flash * 0.85;
      c.fillStyle = '#fff';
      c.fillRect(-W * 2, -h * 1.2, W * 4, h * 1.4);
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();
  };

  function drawHead(c, s, r, y, h, opt, t) {
    c.save();
    c.translate(0, y);

    /* 长发（女妖）—— 先画在脑后 */
    if (s.type === 'woman') {
      c.fillStyle = s.hair;
      c.beginPath();
      c.moveTo(-r * 1.02, -r * 0.45);
      c.quadraticCurveTo(-r * 1.38, r * 0.85, -r * 0.88, r * 1.62);
      c.quadraticCurveTo(0, r * 1.92, r * 0.88, r * 1.62);
      c.quadraticCurveTo(r * 1.38, r * 0.85, r * 1.02, -r * 0.45);
      c.closePath();
      c.fill();
    }

    /* 耳朵（猪/妖/熊） */
    if (s.ears === 'pig') {
      c.fillStyle = shade(s.skin, -0.05);
      c.beginPath(); c.ellipse(-r * 0.95, -r * 0.25, r * 0.42, r * 0.30, -0.5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(r * 0.95, -r * 0.25, r * 0.42, r * 0.30, 0.5, 0, Math.PI * 2); c.fill();
    } else if (s.ears === 'pointy') {
      c.fillStyle = shade(s.skin, -0.08);
      c.beginPath(); c.moveTo(-r * 0.85, -r * 0.5); c.lineTo(-r * 1.5, -r * 1.15); c.lineTo(-r * 0.6, -r * 1.0); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(r * 0.85, -r * 0.5); c.lineTo(r * 1.5, -r * 1.15); c.lineTo(r * 0.6, -r * 1.0); c.closePath(); c.fill();
    } else if (s.ears === 'bear') {
      c.fillStyle = shade(s.skin, -0.1);
      c.beginPath(); c.arc(-r * 0.85, -r * 0.85, r * 0.42, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(r * 0.85, -r * 0.85, r * 0.42, 0, Math.PI * 2); c.fill();
    } else if (s.type === 'monkey') {
      c.fillStyle = shade(s.skin, -0.05);
      c.beginPath(); c.arc(-r * 0.95, 0, r * 0.30, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(r * 0.95, 0, r * 0.30, 0, Math.PI * 2); c.fill();
    }

    /* 头发/头巾 */
    c.fillStyle = s.hair;
    c.beginPath();
    c.arc(0, 0, r * 1.04, Math.PI * 1.02, Math.PI * 1.98);
    c.closePath(); c.fill();

    /* 脸 */
    var fg = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r * 1.15);
    fg.addColorStop(0, shade(s.skin, 0.12));
    fg.addColorStop(1, shade(s.skin, -0.08));
    c.fillStyle = fg;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.20)';
    c.lineWidth = Math.max(1.2, r * 0.06);
    c.stroke();

    /* 猴脸桃心 */
    if (s.type === 'monkey') {
      c.fillStyle = shade(s.skin, 0.18);
      c.beginPath();
      c.moveTo(-r * 0.62, -r * 0.35);
      c.quadraticCurveTo(0, -r * 0.75, r * 0.62, -r * 0.35);
      c.quadraticCurveTo(r * 0.72, r * 0.55, 0, r * 0.86);
      c.quadraticCurveTo(-r * 0.72, r * 0.55, -r * 0.62, -r * 0.35);
      c.closePath(); c.fill();
    }

    /* 猪鼻 */
    if (s.ears === 'pig') {
      c.fillStyle = shade(s.skin, -0.12);
      c.beginPath(); c.ellipse(0, r * 0.28, r * 0.34, r * 0.26, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(60,30,35,0.85)';
      c.beginPath(); c.ellipse(-r * 0.13, r * 0.28, r * 0.055, r * 0.08, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(r * 0.13, r * 0.28, r * 0.055, r * 0.08, 0, 0, Math.PI * 2); c.fill();
    }

    /* 眼睛 */
    var blink = (Math.sin(t * 1.7 + (opt.seed || 0) * 3) > 0.985) ? 0.12 : 1;
    c.fillStyle = '#1a1418';
    c.save(); c.scale(1, blink);
    c.beginPath(); c.ellipse(-r * 0.34, -r * 0.02, r * 0.15, r * 0.19, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(r * 0.34, -r * 0.02, r * 0.15, r * 0.19, 0, 0, Math.PI * 2); c.fill();
    c.restore();
    if (blink > 0.5) {
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.beginPath(); c.arc(-r * 0.30, -r * 0.09, r * 0.05, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(r * 0.38, -r * 0.09, r * 0.05, 0, Math.PI * 2); c.fill();
    }

    /* 怒眉 */
    c.strokeStyle = shade(s.hair, 0.1);
    c.lineWidth = Math.max(1.5, r * 0.11);
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(-r * 0.55, -r * 0.30); c.lineTo(-r * 0.16, -r * 0.40); c.stroke();
    c.beginPath(); c.moveTo(r * 0.55, -r * 0.30); c.lineTo(r * 0.16, -r * 0.40); c.stroke();

    /* 嘴 */
    if (s.type === 'monster' || s.type === 'boss') {
      c.fillStyle = '#3a1418';
      c.beginPath(); c.ellipse(0, r * 0.5, r * 0.28, r * 0.15, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.moveTo(-r * 0.16, r * 0.42); c.lineTo(-r * 0.07, r * 0.42); c.lineTo(-r * 0.115, r * 0.56); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(r * 0.16, r * 0.42); c.lineTo(r * 0.07, r * 0.42); c.lineTo(r * 0.115, r * 0.56); c.closePath(); c.fill();
    } else if (s.beard) {
      c.fillStyle = s.hair;
      c.beginPath();
      c.moveTo(-r * 0.35, r * 0.45);
      c.quadraticCurveTo(0, r * 1.5, r * 0.35, r * 0.45);
      c.quadraticCurveTo(0, r * 0.75, -r * 0.35, r * 0.45);
      c.fill();
    } else {
      c.strokeStyle = 'rgba(60,30,30,0.75)';
      c.lineWidth = Math.max(1.2, r * 0.07);
      c.beginPath(); c.arc(0, r * 0.30, r * 0.30, 0.25, Math.PI - 0.25); c.stroke();
    }

    /* 头冠 / 金箍 / 角 */
    if (s.crown === 'band' || s.crown === 'band6') {
      c.strokeStyle = s.accent;
      c.lineWidth = Math.max(2, r * 0.13);
      c.beginPath(); c.arc(0, 0, r * 0.98, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
      /* 紧箍中央纹 */
      c.fillStyle = '#ffe9a8';
      c.beginPath(); c.arc(0, -r * 0.92, r * 0.12, 0, Math.PI * 2); c.fill();
      if (s.crown === 'band6') {
        c.fillStyle = shade(s.skin, -0.15);
        for (var i = 0; i < 6; i++) {
          var ang = -Math.PI * 0.92 + i * (Math.PI * 0.84 / 5);
          c.beginPath(); c.arc(Math.cos(ang) * r * 1.05, Math.sin(ang) * r * 1.05, r * 0.11, 0, Math.PI * 2); c.fill();
        }
      }
    } else if (s.crown === 'monk') {
      /* 毗卢帽 */
      c.fillStyle = s.trim;
      c.beginPath();
      c.moveTo(-r * 1.02, -r * 0.72);
      c.quadraticCurveTo(0, -r * 2.05, r * 1.02, -r * 0.72);
      c.quadraticCurveTo(0, -r * 0.95, -r * 1.02, -r * 0.72);
      c.closePath(); c.fill();
      c.fillStyle = '#b8912a';
      c.beginPath(); c.arc(0, -r * 1.32, r * 0.16, 0, Math.PI * 2); c.fill();
    } else if (s.crown === 'topknot') {
      c.fillStyle = s.hair;
      c.beginPath(); c.arc(0, -r * 1.15, r * 0.30, 0, Math.PI * 2); c.fill();
    } else if (s.crown === 'third_eye') {
      c.fillStyle = s.accent;
      c.beginPath(); c.ellipse(0, -r * 0.34, r * 0.12, r * 0.20, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1a2233';
      c.beginPath(); c.ellipse(0, -r * 0.34, r * 0.055, r * 0.13, 0, 0, Math.PI * 2); c.fill();
      /* 三尖两刃刀冠 */
      c.fillStyle = s.trim;
      c.beginPath(); c.moveTo(0, -r * 1.05); c.lineTo(-r * 0.22, -r * 1.55); c.lineTo(r * 0.22, -r * 1.55); c.closePath(); c.fill();
    }

    /* 头带（小妖喽啰） */
    if (s.band) {
      c.fillStyle = s.band;
      c.beginPath();
      c.moveTo(-r * 0.98, -r * 0.42);
      c.quadraticCurveTo(0, -r * 0.78, r * 0.98, -r * 0.42);
      c.quadraticCurveTo(0, -r * 0.62, -r * 0.98, -r * 0.42);
      c.closePath(); c.fill();
      c.beginPath();
      c.moveTo(r * 0.9, -r * 0.45);
      c.quadraticCurveTo(r * 1.5, -r * 0.2 + Math.sin(t * 4) * r * 0.1, r * 1.35, r * 0.5);
      c.lineWidth = r * 0.16;
      c.strokeStyle = s.band;
      c.lineCap = 'round';
      c.stroke();
    }

    if (s.horns === 'bull') {
      c.fillStyle = '#efe6d0';
      c.beginPath();
      c.moveTo(-r * 0.75, -r * 0.75);
      c.quadraticCurveTo(-r * 1.75, -r * 1.15, -r * 1.45, -r * 1.85);
      c.quadraticCurveTo(-r * 1.25, -r * 1.1, -r * 0.55, -r * 0.95);
      c.closePath(); c.fill();
      c.beginPath();
      c.moveTo(r * 0.75, -r * 0.75);
      c.quadraticCurveTo(r * 1.75, -r * 1.15, r * 1.45, -r * 1.85);
      c.quadraticCurveTo(r * 1.25, -r * 1.1, r * 0.55, -r * 0.95);
      c.closePath(); c.fill();
    } else if (s.horns === 'gold') {
      c.fillStyle = s.accent;
      c.beginPath(); c.moveTo(-r * 0.55, -r * 0.95); c.quadraticCurveTo(-r * 1.1, -r * 1.9, -r * 0.25, -r * 1.75); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(r * 0.55, -r * 0.95); c.quadraticCurveTo(r * 1.1, -r * 1.9, r * 0.25, -r * 1.75); c.closePath(); c.fill();
    }

    /* 围巾 */
    if (s.scarf) {
      c.strokeStyle = s.scarf;
      c.lineWidth = Math.max(2, r * 0.22);
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(-r * 0.85, r * 0.85); c.quadraticCurveTo(0, r * 1.25, r * 0.85, r * 0.85); c.stroke();
      c.beginPath(); c.moveTo(r * 0.7, r * 1.05);
      c.quadraticCurveTo(r * 1.5, r * 1.3 + Math.sin(t * 3) * r * 0.15, r * 1.35, r * 1.85);
      c.stroke();
    }

    /* 蜘蛛腿 */
    if (s.spider) {
      c.strokeStyle = shade(s.accent, -0.2);
      c.lineWidth = Math.max(1.5, r * 0.11);
      for (var k = 0; k < 8; k++) {
        var side = k < 4 ? -1 : 1;
        var idx = k % 4;
        var a0 = Math.PI * (0.15 + idx * 0.22) * side;
        var bx = Math.cos(a0) * r * 1.0 * side, by = Math.sin(a0) * r * 0.55 + r * 0.2;
        c.beginPath();
        c.moveTo(side * r * 0.7, r * 0.1);
        c.quadraticCurveTo(side * r * 1.9, by - r * 0.5, side * r * 2.3, by + r * 0.6 + Math.sin(t * 3 + k) * r * 0.1);
        c.stroke();
      }
    }

    /* 火焰（红孩儿） */
    if (s.fire) {
      for (var f = 0; f < 3; f++) {
        var fy = -r * (1.4 + f * 0.42) + Math.sin(t * 6 + f) * r * 0.08;
        c.fillStyle = f === 0 ? 'rgba(255,190,60,0.92)' : 'rgba(255,110,40,0.55)';
        c.beginPath();
        c.moveTo(-r * 0.34, fy + r * 0.5);
        c.quadraticCurveTo(0, fy - r * 0.55, r * 0.34, fy + r * 0.5);
        c.quadraticCurveTo(0, fy + r * 0.85, -r * 0.34, fy + r * 0.5);
        c.fill();
      }
    }

    c.restore();
  }

  function drawWeapon(c, s, W, H, h, opt, t) {
    var w = s.weapon;
    if (!w || w === 'none') return;
    var swing = opt.attack ? Math.sin(t * 14) * 0.35 : 0;
    c.save();
    c.translate(W * 1.02, -h * 0.44);
    c.rotate(-0.28 + swing);

    if (w === 'staff') {
      c.strokeStyle = '#b8342a';
      c.lineWidth = h * 0.035;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, -h * 0.30); c.lineTo(0, h * 0.36); c.stroke();
      c.fillStyle = '#e8c24a';
      c.fillRect(-h * 0.028, -h * 0.34, h * 0.056, h * 0.05);
      c.fillRect(-h * 0.028, h * 0.33, h * 0.056, h * 0.05);
    } else if (w === 'staff2') {
      c.strokeStyle = '#8a6a3a';
      c.lineWidth = h * 0.03;
      c.beginPath(); c.moveTo(0, -h * 0.28); c.lineTo(0, h * 0.34); c.stroke();
      c.fillStyle = '#c8d4e6';
      c.beginPath(); c.arc(0, -h * 0.30, h * 0.035, 0, Math.PI * 2); c.fill();
    } else if (w === 'rake') {
      c.strokeStyle = '#5a4632';
      c.lineWidth = h * 0.032;
      c.beginPath(); c.moveTo(0, h * 0.32); c.lineTo(0, -h * 0.24); c.stroke();
      c.fillStyle = '#c9c3b6';
      c.fillRect(-h * 0.075, -h * 0.30, h * 0.15, h * 0.05);
      for (var i = 0; i < 4; i++) c.fillRect(-h * 0.075 + i * h * 0.042, -h * 0.38, h * 0.018, h * 0.09);
    } else if (w === 'axe') {
      c.strokeStyle = '#4a3a2a';
      c.lineWidth = h * 0.034;
      c.beginPath(); c.moveTo(0, h * 0.34); c.lineTo(0, -h * 0.26); c.stroke();
      c.fillStyle = '#aeb6c2';
      c.beginPath();
      c.moveTo(0, -h * 0.26); c.quadraticCurveTo(h * 0.16, -h * 0.16, h * 0.10, -h * 0.02);
      c.quadraticCurveTo(h * 0.02, -h * 0.08, 0, -h * 0.02);
      c.closePath(); c.fill();
    } else if (w === 'spear') {
      c.strokeStyle = s.accent;
      c.lineWidth = h * 0.026;
      c.beginPath(); c.moveTo(0, h * 0.36); c.lineTo(0, -h * 0.34); c.stroke();
      c.fillStyle = '#dfe8f5';
      c.beginPath(); c.moveTo(0, -h * 0.42); c.lineTo(-h * 0.035, -h * 0.30); c.lineTo(h * 0.035, -h * 0.30); c.closePath(); c.fill();
      c.fillStyle = '#c94f3a';
      c.beginPath(); c.arc(0, -h * 0.30, h * 0.03, 0, Math.PI * 2); c.fill();
    } else if (w === 'fan') {
      c.fillStyle = s.accent;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, h * 0.16, -2.3, -0.6); c.closePath(); c.fill();
      c.strokeStyle = '#6a4a20'; c.lineWidth = h * 0.012;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(h * 0.14, -h * 0.12); c.stroke();
    } else if (w === 'club') {
      c.strokeStyle = '#5a4030';
      c.lineWidth = h * 0.034;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, h * 0.28); c.lineTo(0, -h * 0.20); c.stroke();
      c.fillStyle = '#6a5040';
      c.beginPath(); c.arc(0, -h * 0.24, h * 0.055, 0, Math.PI * 2); c.fill();
    } else if (w === 'knife') {
      c.fillStyle = '#3a2a20';
      c.fillRect(-h * 0.014, -h * 0.02, h * 0.028, h * 0.16);
      c.fillStyle = '#c8ccd4';
      c.beginPath();
      c.moveTo(0, -h * 0.02);
      c.quadraticCurveTo(h * 0.055, -h * 0.14, h * 0.012, -h * 0.24);
      c.quadraticCurveTo(-h * 0.02, -h * 0.14, 0, -h * 0.02);
      c.closePath(); c.fill();
      c.fillStyle = s.trim;
      c.fillRect(-h * 0.03, -h * 0.03, h * 0.06, h * 0.012);
    } else if (w === 'gourd') {
      c.fillStyle = '#d8a24a';
      c.beginPath(); c.arc(0, h * 0.02, h * 0.05, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(0, h * 0.12, h * 0.065, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#8a5a20';
      c.fillRect(-h * 0.012, -h * 0.06, h * 0.024, h * 0.06);
    } else if (w === 'khakkhara') {
      c.strokeStyle = '#b8912a';
      c.lineWidth = h * 0.022;
      c.beginPath(); c.moveTo(0, h * 0.38); c.lineTo(0, -h * 0.30); c.stroke();
      c.strokeStyle = '#e8c45c';
      c.lineWidth = h * 0.016;
      c.beginPath(); c.arc(0, -h * 0.34, h * 0.05, 0, Math.PI * 2); c.stroke();
      for (var r2 = 0; r2 < 4; r2++) {
        var ang = -0.6 + r2 * 0.4;
        c.beginPath();
        c.moveTo(Math.cos(ang) * h * 0.05, -h * 0.34 + Math.sin(ang) * h * 0.05);
        c.lineTo(Math.cos(ang) * h * 0.085, -h * 0.34 + Math.sin(ang) * h * 0.085);
        c.stroke();
        c.fillStyle = '#ffd166';
        c.beginPath(); c.arc(Math.cos(ang) * h * 0.095, -h * 0.34 + Math.sin(ang) * h * 0.095, h * 0.012, 0, Math.PI * 2); c.fill();
      }
    }
    c.restore();
  }

  /* 颜色明暗调整 */
  function shade(hex, amt) {
    if (!hex || hex[0] !== '#') return hex;
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (amt > 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
    else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
    return 'rgb(' + Math.round(U.clamp(r, 0, 255)) + ',' + Math.round(U.clamp(g, 0, 255)) + ',' + Math.round(U.clamp(b, 0, 255)) + ')';
  }
  D.shade = shade;

  /* ---------------- 背景 ---------------- */
  D.bgGradient = function (top, bottom) {
    var c = D.ctx;
    var g = c.createLinearGradient(0, 0, 0, D.H);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    c.fillStyle = g;
    c.fillRect(0, 0, D.W, D.H);
  };

  /** 远山剪影 */
  D.mountains = function (y, color, amp, seed, count) {
    var c = D.ctx;
    c.save();
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, D.H);
    c.lineTo(0, y);
    var step = D.W / (count || 5);
    for (var i = 0; i <= (count || 5); i++) {
      var hx = i * step;
      var hy = y - Math.abs(Math.sin(i * 1.7 + seed) * amp);
      c.quadraticCurveTo(hx - step * 0.5, hy - amp * 0.2, hx, hy);
    }
    c.lineTo(D.W, D.H);
    c.closePath();
    c.fill();
    c.restore();
  };

  /** 云纹装饰（每个圆弧独立成路径，避免连线破洞） */
  D.cloud = function (x, y, s, color, alpha) {
    var c = D.ctx;
    c.save();
    c.globalAlpha = alpha === undefined ? 0.5 : alpha;
    c.fillStyle = color || '#f6efe3';
    var puffs = [
      [0, 0, 0.50],
      [0.52, -0.10, 0.38],
      [-0.52, -0.05, 0.35],
      [0.18, 0.16, 0.30]
    ];
    for (var i = 0; i < puffs.length; i++) {
      c.beginPath();
      c.arc(x + puffs[i][0] * s, y + puffs[i][1] * s, puffs[i][2] * s, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  };
})();
