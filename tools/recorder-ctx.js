/* CanvasRenderingContext2D 记录器：把所有绘制调用转成可光栅化的图元列表 */
'use strict';

function mat() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; }
function mul(m, n) {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f
  };
}
function apply(m, x, y) { return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]; }

function parseColor(s) {
  if (typeof s !== 'string') return null;
  s = s.trim();
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (h.length === 8) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), parseInt(h.slice(6, 8), 16) / 255];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  let m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(',').map(v => parseFloat(v.trim()));
    return [p[0] | 0, p[1] | 0, p[2] | 0, p[3] === undefined ? 1 : p[3]];
  }
  if (s === 'transparent' || s === 'none') return [0, 0, 0, 0];
  /* 常见命名色 */
  const NAMED = { white: [255, 255, 255, 1], black: [0, 0, 0, 1], red: [255, 0, 0, 1], transparent: [0, 0, 0, 0] };
  return NAMED[s] || [128, 128, 128, 1];
}

function Gradient(kind, args, m) {
  this.kind = kind;
  this.stops = [];
  if (kind === 'linear') {
    this.x0 = args[0]; this.y0 = args[1]; this.x1 = args[2]; this.y1 = args[3];
  } else {
    this.x0 = args[0]; this.y0 = args[1]; this.r0 = args[2];
    this.x1 = args[3]; this.y1 = args[4]; this.r1 = args[5];
  }
  this.m = m;
}
Gradient.prototype.addColorStop = function (o, c) {
  this.stops.push([o, parseColor(c)]);
  return this;
};

function RecorderCtx(w, h, ops) {
  this.canvas = { width: w, height: h };
  this.ops = ops;
  this.m = mat();
  this.stack = [];
  this.path = [];        // 子路径数组，每项为设备坐标点数组 + closed 标记
  this.cur = null;
  this.globalAlpha = 1;
  this.fillStyle = '#000';
  this.strokeStyle = '#000';
  this.lineWidth = 1;
  this.lineCap = 'butt';
  this.lineJoin = 'miter';
  this._dash = null;
  this.font = '10px sans-serif';
  this.textAlign = 'start';
  this.textBaseline = 'alphabetic';
  this.globalCompositeOperation = 'source-over';
  this.shadowColor = 'rgba(0,0,0,0)';
  this.shadowBlur = 0;
  this.shadowOffsetX = 0;
  this.shadowOffsetY = 0;
  this._warn = [];
}

RecorderCtx.prototype.save = function () {
  this.ops.push({ t: 'save' });
  this.stack.push({
    m: this.m, globalAlpha: this.globalAlpha, fillStyle: this.fillStyle,
    strokeStyle: this.strokeStyle, lineWidth: this.lineWidth, font: this.font,
    textAlign: this.textAlign, textBaseline: this.textBaseline,
    globalCompositeOperation: this.globalCompositeOperation, _dash: this._dash
  });
};
RecorderCtx.prototype.restore = function () {
  const s = this.stack.pop();
  if (!s) return;
  this.ops.push({ t: 'restore' });
  Object.assign(this, {
    m: s.m, globalAlpha: s.globalAlpha, fillStyle: s.fillStyle, strokeStyle: s.strokeStyle,
    lineWidth: s.lineWidth, font: s.font, textAlign: s.textAlign,
    textBaseline: s.textBaseline, globalCompositeOperation: s.globalCompositeOperation, _dash: s._dash
  });
};
RecorderCtx.prototype.translate = function (x, y) { this.m = mul(this.m, { a: 1, b: 0, c: 0, d: 1, e: x, f: y }); };
RecorderCtx.prototype.scale = function (x, y) { this.m = mul(this.m, { a: x, b: 0, c: 0, d: y, e: 0, f: 0 }); };
RecorderCtx.prototype.rotate = function (a) {
  const c = Math.cos(a), s = Math.sin(a);
  this.m = mul(this.m, { a: c, b: s, c: -s, d: c, e: 0, f: 0 });
};
RecorderCtx.prototype.transform = function (a, b, c, d, e, f) { this.m = mul(this.m, { a, b, c, d, e, f }); };
RecorderCtx.prototype.setTransform = function (a, b, c, d, e, f) { this.m = { a, b, c, d, e, f }; };
RecorderCtx.prototype.setLineDash = function (d) { this._dash = d && d.length ? d.slice() : null; };
RecorderCtx.prototype.getLineDash = function () { return this._dash || []; };

/* ---- 路径 ---- */
RecorderCtx.prototype.beginPath = function () { this.path = []; this.cur = null; };
RecorderCtx.prototype.moveTo = function (x, y) {
  this.cur = { pts: [apply(this.m, x, y)], closed: false };
  this.path.push(this.cur);
};
RecorderCtx.prototype.lineTo = function (x, y) {
  if (!this.cur) return this.moveTo(x, y);
  this.cur.pts.push(apply(this.m, x, y));
};
RecorderCtx.prototype.closePath = function () {
  if (this.cur) this.cur.closed = true;
};
RecorderCtx.prototype.quadraticCurveTo = function (cx, cy, x, y) {
  if (!this.cur) this.moveTo(cx, cy);
  const p0 = this.cur.pts[this.cur.pts.length - 1];
  const c = apply(this.m, cx, cy), p1 = apply(this.m, x, y);
  const N = 14;
  for (let i = 1; i <= N; i++) {
    const t = i / N, u = 1 - t;
    this.cur.pts.push([
      u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0],
      u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]
    ]);
  }
};
RecorderCtx.prototype.bezierCurveTo = function (c1x, c1y, c2x, c2y, x, y) {
  if (!this.cur) this.moveTo(c1x, c1y);
  const p0 = this.cur.pts[this.cur.pts.length - 1];
  const a = apply(this.m, c1x, c1y), b = apply(this.m, c2x, c2y), p1 = apply(this.m, x, y);
  const N = 18;
  for (let i = 1; i <= N; i++) {
    const t = i / N, u = 1 - t;
    this.cur.pts.push([
      u * u * u * p0[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * p1[0],
      u * u * u * p0[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * p1[1]
    ]);
  }
};
RecorderCtx.prototype.arc = function (cx, cy, r, a0, a1, ccw) {
  const N = Math.max(8, Math.round(Math.abs(a1 - a0) * r / 3));
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const a = a0 + (a1 - a0) * (i / N);
    pts.push(apply(this.m, cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  if (!this.cur) { this.cur = { pts, closed: false }; this.path.push(this.cur); }
  else this.cur.pts = this.cur.pts.concat(pts);
};
RecorderCtx.prototype.ellipse = function (cx, cy, rx, ry, rot, a0, a1, ccw) {
  const N = 40;
  const pts = [];
  const cr = Math.cos(rot || 0), sr = Math.sin(rot || 0);
  for (let i = 0; i <= N; i++) {
    const a = a0 + (a1 - a0) * (i / N);
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    pts.push(apply(this.m, cx + x * cr - y * sr, cy + x * sr + y * cr));
  }
  if (!this.cur) { this.cur = { pts, closed: false }; this.path.push(this.cur); }
  else this.cur.pts = this.cur.pts.concat(pts);
};
RecorderCtx.prototype.rect = function (x, y, w, h) {
  this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath();
};
RecorderCtx.prototype.arcTo = function () {};

function styleOf(ctx, v) {
  if (v instanceof Gradient) {
    return {
      kind: v.kind, stops: v.stops.map(s => [s[0], s[1]]),
      x0: v.x0, y0: v.y0, x1: v.x1, y1: v.y1, r0: v.r0, r1: v.r1, m: v.m
    };
  }
  return parseColor(v);
}

RecorderCtx.prototype.fill = function () {
  const sub = this.path.filter(p => p.pts.length > 2);
  if (!sub.length) return;
  const st = styleOf(this, this.fillStyle);
  if (Array.isArray(st) && st[3] === 0) return;
  this.ops.push({
    t: 'poly', fill: st, stroke: null,
    sub: sub.map(p => ({ pts: p.pts, closed: true })),
    alpha: this.globalAlpha, blend: this.globalCompositeOperation
  });
};
RecorderCtx.prototype.stroke = function () {
  const sub = this.path.filter(p => p.pts.length > 1);
  if (!sub.length) return;
  const st = styleOf(this, this.strokeStyle);
  this.ops.push({
    t: 'poly', fill: null, stroke: st, lw: this.lineWidth * Math.sqrt(Math.abs(this.m.a * this.m.d - this.m.b * this.m.c)) || this.lineWidth,
    dash: this._dash, cap: this.lineCap, join: this.lineJoin,
    sub: sub.map(p => ({ pts: p.pts, closed: p.closed })),
    alpha: this.globalAlpha, blend: this.globalCompositeOperation
  });
};
RecorderCtx.prototype.clip = function () {
  const sub = this.path.filter(p => p.pts.length > 2);
  this.ops.push({ t: 'clip', sub: sub.map(p => ({ pts: p.pts, closed: true })), alpha: 1 });
};
RecorderCtx.prototype.fillRect = function (x, y, w, h) {
  const p = [apply(this.m, x, y), apply(this.m, x + w, y), apply(this.m, x + w, y + h), apply(this.m, x, y + h)];
  const st = styleOf(this, this.fillStyle);
  if (Array.isArray(st) && st[3] === 0) return;
  this.ops.push({ t: 'poly', fill: st, stroke: null, sub: [{ pts: p, closed: true }], alpha: this.globalAlpha, blend: this.globalCompositeOperation });
};
RecorderCtx.prototype.clearRect = function () {
  this.ops.push({ t: 'clear' });
};
RecorderCtx.prototype.strokeRect = function (x, y, w, h) {
  const p = [apply(this.m, x, y), apply(this.m, x + w, y), apply(this.m, x + w, y + h), apply(this.m, x, y + h), apply(this.m, x, y)];
  const st = styleOf(this, this.strokeStyle);
  this.ops.push({
    t: 'poly', fill: null, stroke: st, lw: this.lineWidth,
    sub: [{ pts: p, closed: false }], alpha: this.globalAlpha, blend: this.globalCompositeOperation
  });
};

/* ---- 测量与文字 ---- */
function charW(ch, size) {
  const c = ch.charCodeAt(0);
  if (c > 0x2e80) return size;               // CJK
  if (c >= 0x3000 && c <= 0x303f) return size;
  if (ch === ' ') return size * 0.28;
  if (ch >= 'A' && ch <= 'Z') return size * 0.62;
  if (ch >= '0' && ch <= '9') return size * 0.56;
  if ('ilj.,;:\'!|'.indexOf(ch) >= 0) return size * 0.26;
  if ('mwMW'.indexOf(ch) >= 0) return size * 0.85;
  return size * 0.53;
}
function measureText(str, font) {
  const m = /(\d+(?:\.\d+)?)px/.exec(font || '10px sans-serif');
  const size = m ? parseFloat(m[1]) : 10;
  let w = 0;
  for (const ch of String(str)) w += charW(ch, size);
  return w;
}
RecorderCtx.prototype.measureText = function (str) {
  return { width: measureText(str, this.font) };
};
RecorderCtx.prototype.fillText = function (str, x, y, maxWidth) {
  const st = styleOf(this, this.fillStyle);
  if (Array.isArray(st) && st[3] === 0) return;
  let s = String(str);
  if (maxWidth) {
    const w = measureText(s, this.font);
    if (w > maxWidth) {
      /* 截断 */
      let out = '';
      let acc = 0;
      for (const ch of s) {
        const cw = charW(ch, this.fontSize());
        if (acc + cw > maxWidth) { out += '…'; break; }
        acc += cw; out += ch;
      }
      s = out;
    }
  }
  this.ops.push({
    t: 'text', s, x, y, font: this.font, size: this.fontSize(),
    weight: /bold/.test(this.font) ? 'bold' : 'normal',
    color: st, align: this.textAlign, baseline: this.textBaseline,
    m: this.m, alpha: this.globalAlpha, blend: this.globalCompositeOperation
  });
};
RecorderCtx.prototype.strokeText = function (str, x, y) {
  const st = styleOf(this, this.strokeStyle);
  this.ops.push({
    t: 'text', s: String(str), x, y, font: this.font, size: this.fontSize(),
    weight: /bold/.test(this.font) ? 'bold' : 'normal',
    color: st, align: this.textAlign, baseline: this.textBaseline,
    m: this.m, alpha: this.globalAlpha, strokeOnly: true, lw: this.lineWidth
  });
};
RecorderCtx.prototype.fontSize = function () {
  const m = /(\d+(?:\.\d+)?)px/.exec(this.font || '');
  return m ? parseFloat(m[1]) : 10;
};
RecorderCtx.prototype.createLinearGradient = function (x0, y0, x1, y1) {
  return new Gradient('linear', [x0, y0, x1, y1], this.m);
};
RecorderCtx.prototype.createRadialGradient = function (x0, y0, r0, x1, y1, r1) {
  return new Gradient('radial', [x0, y0, r0, x1, y1, r1], this.m);
};
RecorderCtx.prototype.createPattern = function () { return null; };
RecorderCtx.prototype.measureTextWidth = function (s) { return measureText(s, this.font); };

module.exports = { RecorderCtx, Gradient, parseColor, measureText };
