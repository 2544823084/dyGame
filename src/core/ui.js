/* 立即模式 UI：绘制即注册热区 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util, D = XY.draw;
  var UI = (XY.ui = { regions: [], hover: null, pressed: null, drag: null });

  /* 主题色 */
  UI.C = {
    gold: '#e8c24a',
    goldDim: '#b8912a',
    goldLight: '#ffe9a8',
    ink: '#141020',
    ink2: '#211a30',
    paper: '#f6efe3',
    paperDim: '#cfc3b0',
    red: '#c94f3a',
    redLight: '#e8705c',
    jade: '#4fb08a',
    purple: '#8a6bbf',
    blue: '#5b8fd6',
    bgTop: '#171326',
    bgBot: '#0b0913'
  };

  var btnId = 0;

  UI.begin = function () { UI.regions.length = 0; };

  /* 热区每帧重建，因此跨帧状态（hover/pressed）必须按矩形比对，不能比对象身份 */
  UI.rectEq = function (a, b) {
    return !!a && !!b &&
      Math.abs(a.x - b.x) < 0.8 && Math.abs(a.y - b.y) < 0.8 &&
      Math.abs(a.w - b.w) < 0.8 && Math.abs(a.h - b.h) < 0.8;
  };
  UI.isHover = function (x, y, w, h) { return UI.rectEq(UI.hover, { x: x, y: y, w: w, h: h }); };
  UI.isPressed = function (x, y, w, h) { return UI.rectEq(UI.pressed, { x: x, y: y, w: w, h: h }); };

  UI.end = function () {
    if (UI.hover) {
      var alive = false;
      for (var i = 0; i < UI.regions.length; i++) {
        if (UI.rectEq(UI.regions[i], UI.hover)) { alive = true; break; }
      }
      if (!alive) UI.hover = null;
    }
  };

  /** 注册热区，返回 id */
  UI.hit = function (x, y, w, h, handlers, opt) {
    var reg = {
      id: ++btnId, x: x, y: y, w: w, h: h,
      onDown: handlers && handlers.onDown, onClick: handlers && handlers.onClick,
      onDrag: handlers && handlers.onDrag, onDragEnd: handlers && handlers.onDragEnd,
      onDragStart: handlers && handlers.onDragStart,
      disabled: !!(handlers && handlers.disabled),
      cursor: (handlers && handlers.cursor) || 'pointer',
      data: handlers && handlers.data,
      z: (opt && opt.z) || 0
    };
    UI.regions.push(reg);
    return reg;
  };

  UI.pick = function (x, y) {
    var best = null;
    for (var i = 0; i < UI.regions.length; i++) {
      var r = UI.regions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        if (!best || r.z >= best.z) best = r;
      }
    }
    return best;
  };

  /* ---------- 按钮 ---------- */
  /**
   * opt: {x,y,w,h,label,sub,style:'primary'|'ghost'|'gold'|'danger',size,onClick,disabled,icon,r}
   */
  UI.btn = function (opt) {
    var x = opt.x, y = opt.y, w = opt.w, h = opt.h, r = opt.r === undefined ? 14 : opt.r;
    var reg = opt.__reg;
    var isHover = UI.isHover(x, y, w, h);
    var isPress = UI.isPressed(x, y, w, h);
    var disabled = !!opt.disabled;
    var offset = isPress ? 2 : 0;

    if (!reg || !reg.__drawn) {
      /* 首次绘制时注册 */
    }

    var style = opt.style || 'primary';
    var bg1, bg2, fg, stroke;
    if (style === 'ghost') {
      bg1 = 'rgba(255,255,255,' + (isHover ? 0.16 : 0.07) + ')';
      bg2 = 'rgba(255,255,255,' + (isHover ? 0.10 : 0.03) + ')';
      fg = UI.C.paper; stroke = 'rgba(255,255,255,0.25)';
    } else if (style === 'gold') {
      bg1 = isHover ? '#ffdf7a' : '#f3d066';
      bg2 = isHover ? '#d9a93a' : '#bf8f2a';
      fg = '#2a1c08'; stroke = 'rgba(255,240,190,0.85)';
    } else if (style === 'danger') {
      bg1 = isHover ? '#e0604a' : '#c94f3a';
      bg2 = isHover ? '#a83a28' : '#8e2f20';
      fg = '#fff3ea'; stroke = 'rgba(255,180,150,0.5)';
    } else if (style === 'jade') {
      bg1 = isHover ? '#5cc79e' : '#4fb08a';
      bg2 = isHover ? '#3d8a6b' : '#2f6d54';
      fg = '#06251a'; stroke = 'rgba(180,255,220,0.5)';
    } else {
      bg1 = isHover ? '#453a63' : '#332a4d';
      bg2 = isHover ? '#2a2340' : '#1d1830';
      fg = UI.C.paper; stroke = 'rgba(232,194,74,0.45)';
    }
    if (disabled) { bg1 = 'rgba(255,255,255,0.06)'; bg2 = 'rgba(255,255,255,0.03)'; fg = 'rgba(246,239,227,0.30)'; stroke = 'rgba(255,255,255,0.12)'; }

    var c = D.ctx;
    c.save();
    /* 外发光 */
    if (style === 'gold' && !disabled) {
      c.shadowColor = 'rgba(255,210,90,0.45)';
      c.shadowBlur = isHover ? 22 : 12;
    }
    D.roundRect(x, y + offset, w, h, r);
    var g = c.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, bg1); g.addColorStop(1, bg2);
    c.fillStyle = g;
    c.fill();
    c.shadowBlur = 0;
    c.lineWidth = 2;
    c.strokeStyle = stroke;
    c.stroke();
    /* 顶部高光 */
    c.save();
    D.roundRect(x + 2, y + offset + 2, w - 4, h * 0.42, r - 2);
    c.clip();
    c.fillStyle = 'rgba(255,255,255,' + (style === 'ghost' ? 0.05 : 0.13) + ')';
    c.fillRect(x, y + offset, w, h * 0.42);
    c.restore();

    var labelSize = opt.size || Math.min(34, h * 0.40);
    var cy = y + offset + h / 2;
    if (opt.sub) {
      /* 主副标题：主标题上移并缩小，副标题下移，避免打架 */
      var mainSize = Math.min(labelSize * 0.82, h * 0.30);
      var subSize = Math.min(labelSize * 0.46, h * 0.20);
      D.text(opt.label, x + w / 2, cy - h * 0.14, {
        size: mainSize, color: fg, align: 'center', baseline: 'middle', weight: 'bold'
      });
      D.text(opt.sub, x + w / 2, cy + h * 0.21, {
        size: subSize, color: fg, align: 'center', baseline: 'middle', alpha: 0.72
      });
    } else {
      D.text(opt.label, x + w / 2, cy + 1, {
        size: labelSize, color: fg, align: 'center', baseline: 'middle', weight: 'bold'
      });
    }
    c.restore();

    if (reg) { UI.hit(x, y, w, h, { onClick: opt.onClick, disabled: disabled }); }
    return reg;
  };

  /**
   * 固定按钮：同一 key 复用热区，保证 hover/press 状态稳定
   */
  UI.stable = function (key, opt) {
    if (!UI._stable) UI._stable = {};
    var reg = UI._stable[key];
    if (!reg || reg.disabled !== !!opt.disabled) {
      reg = UI.hit(opt.x, opt.y, opt.w, opt.h, { onClick: opt.onClick, disabled: !!opt.disabled });
      reg.key = key;
      UI._stable[key] = reg;
    } else {
      reg.x = opt.x; reg.y = opt.y; reg.w = opt.w; reg.h = opt.h;
      reg.onClick = opt.onClick;
      reg.disabled = !!opt.disabled;
    }
    opt.__reg = reg;
    return UI.btn(opt);
  };

  /** 圆形图标按钮 */
  UI.circleBtn = function (opt) {
    var x = opt.x, y = opt.y, r = opt.r || 30;
    var isHover = false;
    var c = D.ctx;
    c.save();
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = opt.fill || 'rgba(255,255,255,0.08)';
    c.fill();
    c.strokeStyle = opt.stroke || 'rgba(255,255,255,0.22)';
    c.lineWidth = 2; c.stroke();
    D.text(opt.label, x, y + 1, { size: opt.size || r * 0.9, color: opt.color || UI.C.paper, align: 'center', baseline: 'middle', weight: 'bold' });
    c.restore();
    UI.hit(x - r, y - r, r * 2, r * 2, { onClick: opt.onClick });
  };

  UI.stableReset = function () { UI._stable = {}; };

  /* ---------- 遮罩 / 弹层 ---------- */
  UI.scrim = function (alpha) {
    var c = D.ctx;
    c.save(); c.fillStyle = 'rgba(5,4,10,' + (alpha === undefined ? 0.72 : alpha) + ')';
    c.fillRect(0, 0, D.W, D.H); c.restore();
  };

  /* ---------- 标题栏 ---------- */
  UI.title = function (text, y, opt) {
    opt = opt || {};
    D.text(text, D.W / 2, y, { size: opt.size || 46, color: opt.color || UI.C.goldLight, align: 'center', weight: 'bold', shadow: 'rgba(0,0,0,0.6)', shadowBlur: 10 });
  };

  /* ---------- 资源条（局内 HUD） ---------- */
  UI.resBar = function () {};
})();
