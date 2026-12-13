/* 极简补间动画 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var T = (XY.tween = {});
  var list = [];

  T.E = {
    linear: function (t) { return t; },
    outQuad: function (t) { return 1 - (1 - t) * (1 - t); },
    inQuad: function (t) { return t * t; },
    outCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    inCubic: function (t) { return t * t * t; },
    inOutCubic: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    outQuint: function (t) { return 1 - Math.pow(1 - t, 5); },
    outBack: function (t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    inBack: function (t) { var c1 = 1.70158, c3 = c1 + 1; return c3 * t * t * t - c1 * t * t; },
    outElastic: function (t) {
      if (t === 0 || t === 1) return t;
      var c4 = (2 * Math.PI) / 3;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
    }
  };

  function capture(h) {
    h.from = {};
    for (var k in h.props) {
      var v = h.props[k];
      if (typeof v === 'number') h.from[k] = typeof h.target[k] === 'number' ? h.target[k] : 0;
    }
    h.captured = true;
  }

  /**
   * T.to(target, {x:100,alpha:1}, 0.3, {ease:'outCubic', delay:0.1, onDone})
   */
  T.to = function (target, props, dur, opts) {
    opts = opts || {};
    var h = {
      target: target, props: props, dur: Math.max(0.0001, dur || 0.0001),
      t: 0, delay: opts.delay || 0, ease: T.E[opts.ease] || T.E.outCubic,
      onDone: opts.onDone, onUpdate: opts.onUpdate,
      loop: !!opts.loop, yoyo: !!opts.yoyo, dir: 1, dead: false, captured: false, tag: opts.tag
    };
    if (h.delay <= 0) capture(h);
    list.push(h);
    return h;
  };

  T.after = function (sec, cb) {
    var h = { delay: Math.max(0, sec), t: 0, dur: 0.0001, props: {}, target: {}, ease: T.E.linear, onDone: cb, dead: false, captured: true, from: {}, waitOnly: true };
    list.push(h);
    return h;
  };

  T.kill = function (h) { if (h) h.dead = true; };

  T.killTarget = function (target) {
    for (var i = 0; i < list.length; i++) if (list[i].target === target) list[i].dead = true;
  };

  T.clear = function () { for (var i = 0; i < list.length; i++) list[i].dead = true; list.length = 0; };

  T.count = function () { return list.length; };

  T.update = function (dt) {
    if (dt > 0.1) dt = 0.1;
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      if (h.dead) continue;
      if (h.delay > 0) { h.delay -= dt; if (h.delay > 0) continue; if (!h.captured) capture(h); }
      if (h.waitOnly) { h.dead = true; if (h.onDone) h.onDone(); continue; }
      h.t += dt;
      var p = h.t / h.dur;
      if (p > 1) p = 1;
      var e = h.ease(h.dir > 0 ? p : 1 - p);
      for (var k in h.props) {
        var to = h.props[k];
        if (typeof to === 'number') h.target[k] = h.from[k] + (to - h.from[k]) * e;
      }
      if (h.onUpdate) h.onUpdate(e, h.target);
      if (p >= 1) {
        if (h.yoyo) { h.dir *= -1; h.t = 0; }
        else if (h.loop) { h.t = 0; }
        else { h.dead = true; if (h.onDone) h.onDone(); }
      }
    }
    for (var j = list.length - 1; j >= 0; j--) if (list[j].dead) list.splice(j, 1);
  };
})();
