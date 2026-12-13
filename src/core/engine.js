/* 引擎：场景栈 + 主循环 + 输入分发 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util, D = XY.draw, UI = XY.ui, P = XY.platform;

  var E = (XY.engine = {});
  var stack = [];
  var running = false;
  var lastT = 0;
  var raf = null;
  E.time = 0;
  E.fps = 60;
  E.showFps = false;
  E.paused = false;
  E._frames = 0;
  E._fpsT = 0;

  E.init = function () {
    D.init(P.canvas, P.info);
    bindInput();
    E.push(XY.scenes.boot);
  };

  E.push = function (scene, params) {
    if (stack.length) { var top = stack[stack.length - 1]; if (top.onPause) top.onPause(); }
    scene.__engine = E;
    stack.push(scene);
    if (scene.enter) scene.enter(params || {});
    if (scene.onResume) scene.onResume();
    UI.stableReset();
  };

  E.replace = function (scene, params) {
    while (stack.length) { var s = stack.pop(); if (s.exit) s.exit(); }
    UI.stableReset();
    E.push(scene, params);
  };

  E.pop = function (params) {
    var s = stack.pop();
    if (s && s.exit) s.exit();
    UI.stableReset();
    var top = stack[stack.length - 1];
    if (top && top.onResume) top.onResume(params || {});
    return top;
  };

  E.top = function () { return stack[stack.length - 1]; };
  E.depth = function () { return stack.length; };

  E.clearStack = function () {
    while (stack.length) { var s = stack.pop(); if (s.exit) s.exit(); }
    UI.stableReset();
  };

  /* ---------- 输入 ---------- */
  var pointerDown = false;
  var downRegion = null;
  var downPos = { x: 0, y: 0 };
  var dragRegion = null;
  var dragMoved = false;
  var DRAG_THRESHOLD = 12;

  /** 拖拽事件既支持注册在热区上，也支持实现为场景方法 */
  function fireDrag(name, x, y, reg) {
    if (reg && reg[name]) reg[name](x, y, reg);
    var scene = E.top();
    if (scene && scene[name]) scene[name](x, y, reg);
  }

  function bindInput() {
    P.onTouchStart(function (x, y) {
      XY.audio.resume();
      pointerDown = true;
      dragMoved = false;
      downPos = { x: x, y: y };
      var scene = E.top();
      var reg = UI.pick(x, y);
      downRegion = reg;
      /* 记录按下时的矩形：热区每帧重建，之后只能按矩形比对 */
      downRect = reg ? { x: reg.x, y: reg.y, w: reg.w, h: reg.h } : null;
      UI.pressed = downRect;
      if (reg && reg.onDown) reg.onDown(x, y, reg);
      if (scene && scene.onDown) scene.onDown(x, y, reg);
    });

    P.onTouchMove(function (x, y) {
      if (!pointerDown) return;
      if (!dragMoved && U.dist(x, y, downPos.x, downPos.y) > DRAG_THRESHOLD) {
        dragMoved = true;
        dragRegion = downRegion;
        UI.pressed = null;
        fireDrag('onDragStart', x, y, dragRegion);
      }
      var scene = E.top();
      if (dragMoved) fireDrag('onDrag', x, y, dragRegion);
      if (scene && scene.onMove) scene.onMove(x, y);
    });

    P.onTouchEnd(function (x, y) {
      if (!pointerDown) return;
      pointerDown = false;
      var scene = E.top();
      if (dragMoved) {
        fireDrag('onDragEnd', x, y, dragRegion);
      } else {
        var reg = UI.pick(x, y);
        /* 起止必须落在同一个热区上（按矩形比对，不能用对象身份） */
        var same = reg && downRect && UI.rectEq(reg, downRect);
        if (same && !reg.disabled && reg.onClick) {
          if (scene && scene.onTap) scene.onTap(x, y, reg);
          reg.onClick(x, y, reg);
        } else if (scene && scene.onTap) {
          scene.onTap(x, y, null);
        }
      }
      UI.pressed = null;
      downRegion = null;
      downRect = null;
      dragRegion = null;
      dragMoved = false;
    });

    P.onTouchCancel(function () {
      pointerDown = false;
      UI.pressed = null;
      downRegion = null;
      downRect = null;
      dragRegion = null;
      dragMoved = false;
    });

    if (P.onMouseMove) {
      P.onMouseMove(function (x, y) {
        var reg = UI.pick(x, y);
        if (!UI.rectEq(UI.hover, reg)) {
          UI.hover = reg ? { x: reg.x, y: reg.y, w: reg.w, h: reg.h } : null;
          E.setCursor(reg && reg.cursor ? reg.cursor : 'default');
        }
        var scene = E.top();
        if (scene && scene.onHover) scene.onHover(x, y);
      });
    }
  }

  E.setCursor = function (c) {
    if (P.setCursor) P.setCursor(c);
  };

  /* ---------- 主循环 ---------- */
  E.start = function () {
    if (running) return;
    running = true;
    lastT = U.now();
    raf = P.requestAnimationFrame || function (cb) { return setTimeout(function () { cb(U.now()); }, 16); };
    loop(lastT);
  };

  E.stop = function () { running = false; };

  function loop(now) {
    if (!running) return;
    var dt = (now - lastT) / 1000;
    lastT = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;

    E.time += dt;
    E._frames++;
    E._fpsT += dt;
    if (E._fpsT >= 0.5) { E.fps = Math.round(E._frames / E._fpsT); E._frames = 0; E._fpsT = 0; }

    var scene = E.top();
    if (!E.paused) {
      XY.tween.update(dt);
      if (scene && scene.update) scene.update(dt);
    }

    UI.begin();
    D.clear('#0b0913');
    if (scene && scene.render) scene.render(E.time, dt);
    UI.end();

    if (E.showFps) {
      D.text(E.fps + ' fps  t:' + Math.round(E.time * 10) / 10, 12, D.H - 14, { size: 20, color: '#7f7', alpha: 0.8 });
    }

    raf(loop);
  }

  /* ---------- 舞台缩放切换（场景转场） ---------- */
  E.fadeTo = function (scene, params, dur) {
    dur = dur || 0.28;
    var top = E.top();
    if (top) top.__fading = 1;
    XY.tween.to(top || {}, { __fade: 1 }, dur, {
      onDone: function () {
        if (top) top.__fading = 0;
        E.replace(scene, params);
      }
    });
  };
})();
