/* 西游·八十一难 — 通用工具 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = (XY.util = {});

  U.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.round = function (v) { return Math.round(v); };
  U.sum = function (arr) { var s = 0; for (var i = 0; i < arr.length; i++) s += arr[i]; return s; };
  U.now = function () { return (globalThis.performance && performance.now) ? performance.now() : Date.now(); };

  /** 可复现随机数（mulberry32） */
  U.rng = function (seed) {
    var a = (seed >>> 0) || 1;
    var f = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = function (a2, b2) { return a2 + Math.floor(f() * (b2 - a2 + 1)); };
    f.pick = function (arr) { return arr[Math.floor(f() * arr.length)]; };
    f.shuffle = function (arr) {
      for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(f() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
      return arr;
    };
    f.chance = function (p) { return f() < p; };
    f.weighted = function (list, wf) {
      var total = 0, i, ws = [];
      for (i = 0; i < list.length; i++) { var w = Math.max(0, wf(list[i], i)); ws.push(w); total += w; }
      if (total <= 0) return list[0];
      var r = f() * total;
      for (i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; }
      return list[list.length - 1];
    };
    return f;
  };

  U.copy = function (o) { return JSON.parse(JSON.stringify(o)); };
  U.uid = (function () { var n = 0; return function () { return 'u' + (++n); }; })();

  U.dist = function (x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1; return Math.sqrt(dx * dx + dy * dy); };
  U.inRect = function (x, y, rx, ry, rw, rh) { return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh; };

  /** 数字动画友好格式 */
  U.pct = function (v) { return Math.round(v * 100) + '%'; };

  /** 简易中文数字（用于“第一难”等显示，1-99 够用） */
  U.cn = function (n) {
    var d = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    if (n <= 10) return n === 10 ? '十' : d[n];
    if (n < 20) return '十' + d[n % 10];
    if (n < 100) return d[Math.floor(n / 10)] + '十' + (n % 10 ? d[n % 10] : '');
    return String(n);
  };

  U.roman = function (n) { return ['', 'I', 'II', 'III', 'IV', 'V', 'VI'][n] || String(n); };

  /** 从数组删除某元素 */
  U.remove = function (arr, item) { var i = arr.indexOf(item); if (i >= 0) arr.splice(i, 1); return arr; };

  /** 数组尾插并返回元素 */
  U.push = function (arr, item) { arr.push(item); return item; };

  /** 按 id 统计数量 {id:count} */
  U.count = function (ids) { var m = {}; for (var i = 0; i < ids.length; i++) m[ids[i]] = (m[ids[i]] || 0) + 1; return m; };
})();
