/* 平台适配层：抖音小游戏(tt) / 浏览器 双端 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var P = (XY.platform = { isDouyin: false, canvas: null, info: {}, events: {} });
  var tt = globalThis.tt;

  function getTT() { return globalThis.tt; }

  P.isDouyin = !!(tt && tt.createCanvas);
  P.isBrowser = !P.isDouyin;

  /* 广告位配置：上线前替换为抖音开放平台申请的真实广告位 ID */
  P.AD_UNITS = {
    revive: ''
  };

  P.isValidAdUnitId = function (id) {
    if (typeof id !== 'string') return false;
    var s = id.trim();
    if (!s) return false;
    if (s.indexOf('YOUR_') === 0 || s.indexOf('PLACEHOLDER') === 0 || s === 'REPLACE_ME') return false;
    return true;
  };

  P.info = (function () {
    if (P.isDouyin) {
      try { return tt.getSystemInfoSync(); } catch (e) {}
    }
    var w = globalThis.innerWidth || 375;
    var h = globalThis.innerHeight || 667;
    return {
      windowWidth: w,
      windowHeight: h,
      pixelRatio: globalThis.devicePixelRatio || 1,
      safeArea: { top: 0, bottom: h, left: 0, right: w, width: w, height: h },
      platform: 'browser'
    };
  })();

  /** 抖音胶囊菜单位置（用于顶部安全区）+ 帧率设置 */
  P.menuButton = null;
  if (P.isDouyin) {
    try {
      if (tt.getCustomButtonBoundingClientRect) {
        P.menuButton = tt.getCustomButtonBoundingClientRect();
      } else if (tt.getMenuButtonBoundingClientRect) {
        P.menuButton = tt.getMenuButtonBoundingClientRect();
      }
    } catch (e) {}
    try { if (tt.setPreferredFramesPerSecond) tt.setPreferredFramesPerSecond(60); } catch (e) {}
  }

  /* ---------------- 画布 ---------------- */
  if (P.isDouyin) {
    P.canvas = tt.createCanvas();
  } else if (typeof document !== 'undefined') {
    var cv = document.getElementById('game') || document.createElement('canvas');
    cv.id = 'game';
    if (!cv.parentNode && document.body) document.body.appendChild(cv);
    P.canvas = cv;
    if (document.body && document.body.style) {
      document.body.style.margin = '0';
      document.body.style.overflow = 'hidden';
      document.body.style.background = '#0b0913';
    }
    if (cv.style) {
      cv.style.display = 'block';
      cv.style.touchAction = 'none';
      cv.style.userSelect = 'none';
      cv.style.webkitUserSelect = 'none';
      cv.style.outline = 'none';
    }
    /* 禁止长按菜单/选中 */
    if (cv.addEventListener) cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ---------------- 事件注册 ---------------- */
  var conv = function (cx, cy) {
    var d = XY.draw;
    return { x: cx * d.dpr / d.scale, y: cy * d.dpr / d.scale };
  };

  P.onTouchStart = function (fn) { P.events.start = fn; };
  P.onTouchMove = function (fn) { P.events.move = fn; };
  P.onTouchEnd = function (fn) { P.events.end = fn; };
  P.onTouchCancel = function (fn) { P.events.cancel = fn; };
  P.onMouseMove = function (fn) { P.events.mousemove = fn; };

  function fire(name, cx, cy) {
    var fn = P.events[name];
    if (!fn) return;
    var p = conv(cx, cy);
    fn(p.x, p.y);
  }

  /* 触摸坐标：官方字段表为 screenX/screenY，教程示例用 clientX/clientY，两者都兼容 */
  function tx(t) {
    if (!t) return 0;
    return t.clientX !== undefined ? t.clientX : (t.screenX !== undefined ? t.screenX : t.pageX);
  }
  function ty(t) {
    if (!t) return 0;
    return t.clientY !== undefined ? t.clientY : (t.screenY !== undefined ? t.screenY : t.pageY);
  }

  if (P.isDouyin) {
    tt.onTouchStart(function (e) { var t = e.touches && e.touches[0]; if (t) fire('start', tx(t), ty(t)); });
    tt.onTouchMove(function (e) { var t = e.touches && e.touches[0]; if (t) fire('move', tx(t), ty(t)); });
    tt.onTouchEnd(function (e) {
      var t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
      if (t) fire('end', tx(t), ty(t)); else fire('cancel', 0, 0);
    });
    tt.onTouchCancel(function () { if (P.events.cancel) P.events.cancel(); });
    P.onResize = function (fn) {
      if (tt.onWindowResize) tt.onWindowResize(function (res) {
        if (res && res.windowWidth) {
          P.info.windowWidth = res.windowWidth;
          P.info.windowHeight = res.windowHeight;
          if (XY.draw.canvas) XY.draw.resize(res.windowWidth, res.windowHeight);
        }
        if (fn) fn();
      });
    };
  } else if (P.canvas && P.canvas.addEventListener) {
    var down = false;
    P.canvas.addEventListener('mousedown', function (e) { down = true; fire('start', e.clientX, e.clientY); });
    P.canvas.addEventListener('mousemove', function (e) {
      fire('mousemove', e.clientX, e.clientY);
      if (down) fire('move', e.clientX, e.clientY);
    });
    if (typeof globalThis.addEventListener === 'function') {
      globalThis.addEventListener('mouseup', function (e) { if (down) { down = false; fire('end', e.clientX, e.clientY); } });
    }
    P.canvas.addEventListener('mouseleave', function () { if (down) { down = false; if (P.events.cancel) P.events.cancel(); } });

    P.canvas.addEventListener('touchstart', function (e) {
      e.preventDefault();
      var t = e.changedTouches[0]; fire('start', t.clientX, t.clientY);
    }, { passive: false });
    P.canvas.addEventListener('touchmove', function (e) {
      e.preventDefault();
      var t = e.changedTouches[0]; fire('move', t.clientX, t.clientY);
    }, { passive: false });
    P.canvas.addEventListener('touchend', function (e) {
      e.preventDefault();
      var t = e.changedTouches[0]; fire('end', t.clientX, t.clientY);
    }, { passive: false });
    P.canvas.addEventListener('touchcancel', function (e) {
      e.preventDefault();
      if (P.events.cancel) P.events.cancel();
    }, { passive: false });

    P.onResize = function (fn) {
      if (typeof globalThis.addEventListener === 'function') {
        globalThis.addEventListener('resize', function () {
          P.info.windowWidth = globalThis.innerWidth;
          P.info.windowHeight = globalThis.innerHeight;
          P.info.pixelRatio = globalThis.devicePixelRatio || 1;
          XY.draw.resize(P.info.windowWidth, P.info.windowHeight);
          if (fn) fn();
        });
      }
    };
  }
  P.onResize = P.onResize || function () {};

  /* ---------------- 帧循环 ---------------- */
  if (P.isDouyin) {
    var rafFn = globalThis.requestAnimationFrame;
    if (!rafFn && tt.getSystemInfoSync) {
      /* 旧版基础库回退 */
      P.requestAnimationFrame = function (cb) {
        return setTimeout(function () { cb(Date.now()); }, 16);
      };
    } else {
      P.requestAnimationFrame = function (cb) { return rafFn(cb); };
    }
  } else {
    P.requestAnimationFrame = function (cb) {
      return globalThis.requestAnimationFrame ? globalThis.requestAnimationFrame(cb) : setTimeout(function () { cb(Date.now()); }, 16);
    };
  }

  /* ---------------- 存储 ---------------- */
  P.getStorage = function (key, def) {
    var api = getTT();
    try {
      if (P.isDouyin && api && api.getStorageSync) { var v = api.getStorageSync(key); return v === '' || v === undefined || v === null ? def : v; }
      if (!globalThis.localStorage) return def;
      var raw = globalThis.localStorage.getItem(key);
      return raw === null ? def : JSON.parse(raw);
    } catch (e) { return def; }
  };
  P.setStorage = function (key, val) {
    var api = getTT();
    try {
      if (P.isDouyin && api && api.setStorageSync) { api.setStorageSync(key, val); return; }
      if (globalThis.localStorage) globalThis.localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  };

  /* ---------------- 光标 ---------------- */
  P.setCursor = function (c) {
    if (!P.isDouyin && P.canvas && P.canvas.style) P.canvas.style.cursor = c;
  };

  /* ---------------- 震动 ---------------- */
  P.vibrate = function (type) {
    var api = getTT();
    try {
      if (P.isDouyin && api && api.vibrateShort) api.vibrateShort({ type: type || 'light' });
      else if (!P.isDouyin && globalThis.navigator && navigator.vibrate) navigator.vibrate(type === 'heavy' ? 24 : 10);
    } catch (e) {}
  };

  /* ---------------- 分享 ---------------- */
  P.share = function (opt) {
    opt = opt || {};
    var api = getTT();
    try {
      if (P.isDouyin && api && api.shareAppMessage) {
        api.shareAppMessage({
          title: opt.title || '我在西行路上卡在第几难？',
          desc: opt.desc || '师徒四人，一路向西',
          imageUrl: opt.imageUrl || '',
          query: opt.query || '',
          success: opt.success, fail: opt.fail
        });
        return true;
      }
      return false;
    } catch (e) { return false; }
  };
  P.shareMenu = function (opt) {
    opt = opt || {};
    var api = getTT();
    try {
      if (P.isDouyin && api && api.showShareMenu) api.showShareMenu({ withShareTicket: true, success: function () {}, fail: function () {} });
      if (P.isDouyin && api && api.onShareAppMessage) {
        api.onShareAppMessage(function () { return { title: opt.title || '西游·八十一难', query: opt.query || '' }; });
      }
    } catch (e) {}
  };

  /* ---------------- 广告（激励视频） ---------------- */
  var adInstance = null;
  var adInstanceUnitId = null;
  var adInstanceApi = null;
  var activeAdSettle = null;

  P.resetAdInstance = function () {
    adInstance = null;
    adInstanceUnitId = null;
    adInstanceApi = null;
    activeAdSettle = null;
  };

  /**
   * 展示激励视频广告
   * @param {string} adUnitId 广告位 ID（留空时读取 P.AD_UNITS.revive）
   * @param {function(boolean, object)} cb 回调：(ok, info)
   *   info.reason: 'simulated' | 'completed' | 'unconfigured' | 'unsupported' | 'load_error' | 'closed_early'
   */
  P.showRewardedAd = function (adUnitId, cb) {
    cb = cb || function () {};
    /* 浏览器调试环境（无 tt）：模拟广告看完并立即放行，不依赖播放期计时器 */
    if (!P.isDouyin) {
      cb(true, { ok: true, reason: 'simulated', simulated: true, message: '' });
      return;
    }

    var id = adUnitId !== undefined ? adUnitId : (P.AD_UNITS && P.AD_UNITS.revive);
    if (!P.isValidAdUnitId(id)) {
      cb(false, { ok: false, reason: 'unconfigured', message: '广告位未配置，暂无法复活' });
      return;
    }

    var api = getTT();
    if (!api || !api.createRewardedVideoAd) {
      cb(false, { ok: false, reason: 'unsupported', message: '当前环境不支持激励视频广告' });
      return;
    }

    var settled = false;
    function settle(ok, info) {
      if (settled) return;
      settled = true;
      if (activeAdSettle === settle) activeAdSettle = null;
      cb(ok, info);
    }

    try {
      if (!adInstance || adInstanceUnitId !== id || adInstanceApi !== api) {
        adInstance = api.createRewardedVideoAd({ adUnitId: id });
        adInstanceUnitId = id;
        adInstanceApi = api;
        if (adInstance.onError) {
          adInstance.onError(function (err) {
            if (activeAdSettle) activeAdSettle(false, { ok: false, reason: 'load_error', error: err, message: '广告加载失败，请稍后再试' });
          });
        }
        if (adInstance.onClose) {
          adInstance.onClose(function (res) {
            if (!activeAdSettle) return;
            var ended = !!(res && res.isEnded);
            if (ended) activeAdSettle(true, { ok: true, reason: 'completed', message: '' });
            else activeAdSettle(false, { ok: false, reason: 'closed_early', message: '未完整观看广告，未能复活' });
          });
        }
      }

      activeAdSettle = settle;
      var p = adInstance.show();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          try {
            var lp = adInstance.load();
            if (lp && typeof lp.then === 'function') {
              lp.then(function () {
                return adInstance.show();
              }).catch(function (err) {
                settle(false, { ok: false, reason: 'load_error', error: err, message: '广告加载失败，请稍后再试' });
              });
            } else {
              settle(false, { ok: false, reason: 'load_error', message: '广告加载失败，请稍后再试' });
            }
          } catch (e2) {
            settle(false, { ok: false, reason: 'load_error', error: e2, message: '广告加载失败，请稍后再试' });
          }
        });
      }
    } catch (e) {
      settle(false, { ok: false, reason: 'load_error', error: e, message: '广告加载失败，请稍后再试' });
    }
  };

  P.hasAd = function (adUnitId) {
    if (!P.isDouyin) return true;
    var api = getTT();
    var id = adUnitId !== undefined ? adUnitId : (P.AD_UNITS && P.AD_UNITS.revive);
    return P.isValidAdUnitId(id) && !!(api && api.createRewardedVideoAd);
  };

  /* ---------------- 录屏（抖音传播利器） ---------------- */
  P._rec = null;
  P._recApi = null;
  P._recording = false;
  P._lastVideoPath = null;
  var pendingStopCbs = [];

  function flushStopCbs(res) {
    var list = pendingStopCbs.splice(0, pendingStopCbs.length);
    for (var i = 0; i < list.length; i++) {
      try { list[i](res); } catch (e) {}
    }
  }

  function ensureRecorder() {
    var api = getTT();
    if (!P.isDouyin || !api || !api.getGameRecorderManager) return null;
    if (!P._rec || P._recApi !== api) {
      P._rec = api.getGameRecorderManager();
      P._recApi = api;
      P._recording = false;
      P._lastVideoPath = null;
      if (P._rec.onStart) {
        P._rec.onStart(function () {
          P._recording = true;
        });
      }
      if (P._rec.onStop) {
        P._rec.onStop(function (res) {
          P._recording = false;
          P._lastVideoPath = (res && res.videoPath) || null;
          flushStopCbs({ ok: !!P._lastVideoPath, reason: P._lastVideoPath ? 'stopped' : 'empty_video', videoPath: P._lastVideoPath });
        });
      }
      if (P._rec.onError) {
        P._rec.onError(function (err) {
          P._recording = false;
          flushStopCbs({ ok: false, reason: 'record_error', error: err, videoPath: null });
        });
      }
    }
    return P._rec;
  }

  P.resetRecorder = function () {
    P._rec = null;
    P._recApi = null;
    P._recording = false;
    P._lastVideoPath = null;
    pendingStopCbs.length = 0;
  };

  P.startRecord = function (opt) {
    opt = opt || {};
    var dur = opt.duration || 60;
    try {
      var rec = ensureRecorder();
      if (rec) {
        P._lastVideoPath = null;
        P._recording = true;
        rec.start({ duration: dur });
        return { ok: true, reason: 'started' };
      }
    } catch (e) {
      P._recording = false;
      return { ok: false, reason: 'record_error', error: e };
    }
    return { ok: false, reason: P.isDouyin ? 'unsupported' : 'browser_unsupported' };
  };

  P.stopRecord = function (cb) {
    cb = cb || function () {};
    if (!P.isDouyin) {
      cb({ ok: false, reason: 'browser_unsupported', videoPath: null });
      return false;
    }
    try {
      if (P._rec && P._recording) {
        pendingStopCbs.push(cb);
        P._rec.stop();
        return true;
      }
      if (P._lastVideoPath) {
        cb({ ok: true, reason: 'already_stopped', videoPath: P._lastVideoPath });
        return true;
      }
    } catch (e) {
      P._recording = false;
      cb({ ok: false, reason: 'record_error', error: e, videoPath: null });
      return false;
    }
    cb({ ok: false, reason: 'no_recording', videoPath: null });
    return false;
  };

  P.shareVideo = function (opt, cb) {
    opt = opt || {};
    cb = cb || function () {};
    if (!P.isDouyin) {
      cb(false, { ok: false, reason: 'browser_unsupported', message: '浏览器环境不支持录屏分享，请在抖音小游戏内体验' });
      return false;
    }
    var api = getTT();
    if (!api || !api.shareAppMessage) {
      cb(false, { ok: false, reason: 'unsupported', message: '当前环境不支持分享' });
      return false;
    }

    function dispatchShare(videoPath) {
      try {
        var payload = {
          title: opt.title || '西游·八十一难',
          desc: opt.desc || '师徒四人，一路向西',
          query: opt.query || 'from=video_share',
          success: function () {
            cb(true, { ok: true, reason: 'shared', channel: videoPath ? 'video' : 'app', videoPath: videoPath || null, message: '已调起抖音分享' });
          },
          fail: function (err) {
            cb(false, { ok: false, reason: 'share_failed', error: err, message: '分享未完成' });
          }
        };
        if (videoPath) {
          payload.channel = 'video';
          payload.extra = {
            videoPath: videoPath,
            videoTopics: opt.videoTopics || ['西游八十一难', '抖音小游戏']
          };
        }
        api.shareAppMessage(payload);
      } catch (e) {
        cb(false, { ok: false, reason: 'share_failed', error: e, message: '分享调起失败' });
      }
    }

    if (opt.videoPath) {
      dispatchShare(opt.videoPath);
      return true;
    }
    if (P._recording && P._rec) {
      P.stopRecord(function (res) {
        dispatchShare(res && res.videoPath ? res.videoPath : P._lastVideoPath);
      });
      return true;
    }
    dispatchShare(P._lastVideoPath);
    return true;
  };

  P.stopRecordAndShare = function (title, cb) {
    var opt = typeof title === 'string' ? { title: title } : (title || {});
    return P.shareVideo(opt, cb);
  };

  /* ---------------- 侧边栏复访（抖音强制要求，未接入会被拦截上传） ---------------- */

  /* 必须在 game.js 运行时机同步监听 onShow，晚收不到回调；用最新返回值判断冷/热启动 */
  P.launchOptions = null;
  P.fromSidebar = false;

  P.isSidebarOption = function (op) {
    if (!op) return false;
    var SIDEBAR_SCENES = ['021036', '101036', '181036', '261036'];
    if (SIDEBAR_SCENES.indexOf(String(op.scene)) >= 0) return true;
    return op.launch_from === 'homepage' && op.location === 'sidebar_card';
  };

  if (P.isDouyin) {
    try {
      tt.onShow(function (op) {
        if (!op) return;
        P.launchOptions = op;
        P.fromSidebar = P.isSidebarOption(op);
      });
    } catch (e) {}
    try {
      var lo = tt.getLaunchOptionsSync ? tt.getLaunchOptionsSync() : null;
      if (lo) { P.launchOptions = lo; P.fromSidebar = P.isSidebarOption(lo); }
    } catch (e) {}
  }

  /** 侧边栏礼包：每天一次，从侧边栏进入才可领 */
  P.giftKey = 'xy_sidebar_gift';
  P.sidebarGiftToday = function () {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  };
  P.hasSidebarGift = function () {
    if (!P.isDouyin) return false;
    if (!P.fromSidebar) return false;
    return P.getStorage(P.giftKey, '') !== P.sidebarGiftToday();
  };
  P.claimSidebarGift = function () {
    if (!P.hasSidebarGift()) return false;
    P.setStorage(P.giftKey, P.sidebarGiftToday());
    return true;
  };

  P.checkSidebar = function (cb) {
    var api = getTT();
    try {
      if (P.isDouyin && api && api.checkScene) {
        api.checkScene({
          scene: 'sidebar',
          success: function (res) { cb(!!(res && res.isExist)); },
          fail: function () { cb(false); }
        });
        return;
      }
    } catch (e) {}
    cb(false);
  };

  /** 引导用户进入侧边栏（复访入口） */
  P.goSidebar = function (cb) {
    var api = getTT();
    try {
      if (P.isDouyin && api && api.navigateToScene) {
        api.navigateToScene({
          scene: 'sidebar',
          success: function () { if (cb) cb(true); },
          fail: function () { if (cb) cb(false); }
        });
        return true;
      }
    } catch (e) {}
    if (cb) cb(false);
    return false;
  };

  /** 抖音「添加到桌面」快捷入口（可选增强） */
  P.addShortcut = function (cb) {
    var api = getTT();
    try {
      if (P.isDouyin && api && api.addShortcut) {
        api.addShortcut({
          success: function () { if (cb) cb(true); },
          fail: function () { if (cb) cb(false); }
        });
        return true;
      }
    } catch (e) {}
    if (cb) cb(false);
    return false;
  };

  /* ---------------- 系统信息补充 ---------------- */
  P.navBarHeight = function () {
    var st = XY.draw.L ? XY.draw.L.safeTop : 44;
    return st;
  };
})();
