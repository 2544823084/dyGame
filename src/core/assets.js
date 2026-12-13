/* 美术资源加载管线：浏览器 / 抖音小游戏(tt.createImage) 双端兼容，无头环境静默降级 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var A = (XY.assets = {
    basePath: 'assets/',
    images: {},
    status: {},      // 'loading' | 'ok' | 'err'
    subLoaded: {}
  });

  /* 资源清单（后续扩充 58 张独立卡画或按章分包，仅需追加路径） */
  A.MANIFEST = {
    /* 背景（750×1334 WebP） */
    bg_title: 'bg/title.webp',
    bg_map: 'bg/map.webp',
    bg_battle_ch1: 'bg/battle_ch1.webp',
    bg_battle_ch2: 'bg/battle_ch2.webp',
    bg_battle_ch3: 'bg/battle_ch3.webp',

    /* 主角与 NPC 立绘（透明 WebP，脚底居中对齐） */
    char_wukong: 'chars/wukong.webp',
    char_bajie: 'chars/bajie.webp',
    char_shaseng: 'chars/shaseng.webp',
    char_tangseng: 'chars/tangseng.webp',
    char_guanyin: 'chars/guanyin.webp',

    /* 核心妖物立绘（透明 WebP） */
    char_xiaoyao: 'chars/xiaoyao.webp',
    char_loubo: 'chars/loubo.webp',
    char_baigujing: 'chars/baigujing.webp',
    char_xiongpi: 'chars/xiongpi.webp',
    char_honghaier: 'chars/honghaier.webp',
    char_niumowang: 'chars/niumowang.webp',

    /* 卡面插画（320×220 WebP） */
    card_staff: 'cards/staff.webp',
    card_rake: 'cards/rake.webp',
    card_blade: 'cards/blade.webp',
    card_cloud: 'cards/cloud.webp',
    card_shield: 'cards/shield.webp',
    card_fire: 'cards/fire.webp',
    card_buddha: 'cards/buddha.webp',
    card_curse: 'cards/curse.webp'
  };

  function createNativeImage() {
    var P = XY.platform;
    var tt = globalThis.tt;
    try {
      if (P && P.isDouyin && tt && typeof tt.createImage === 'function') {
        return tt.createImage();
      }
      if (typeof Image === 'function') {
        return new Image();
      }
    } catch (e) {}
    return null;
  }

  /** 触发单张图片加载 */
  A.load = function (key, cb) {
    var rel = A.MANIFEST[key];
    if (!rel) {
      if (cb) cb(null);
      return null;
    }
    if (A.status[key] === 'ok' && A.images[key]) {
      if (cb) cb(A.images[key]);
      return A.images[key];
    }
    if (A.status[key] === 'loading') {
      if (cb) {
        A._waiters = A._waiters || {};
        A._waiters[key] = A._waiters[key] || [];
        A._waiters[key].push(cb);
      }
      return null;
    }
    if (A.status[key] === 'err') {
      if (cb) cb(null);
      return null;
    }

    var img = createNativeImage();
    if (!img) {
      A.status[key] = 'err';
      if (cb) cb(null);
      return null;
    }

    A.status[key] = 'loading';
    A._waiters = A._waiters || {};
    A._waiters[key] = A._waiters[key] || [];
    if (cb) A._waiters[key].push(cb);

    function finish(ok) {
      A.status[key] = ok ? 'ok' : 'err';
      if (ok) A.images[key] = img;
      var list = (A._waiters && A._waiters[key]) || [];
      if (A._waiters) A._waiters[key] = [];
      for (var i = 0; i < list.length; i++) {
        try { list[i](ok ? img : null); } catch (e) {}
      }
    }

    img.onload = function () { finish(true); };
    img.onerror = function () { finish(false); };
    img.src = A.basePath + rel;
    return null;
  };

  /** 同步获取已就绪的图片；未开始加载时自动触发懒加载，未就绪返回 null 供程序化兜底 */
  A.get = function (key) {
    if (!key || !A.MANIFEST[key]) return null;
    if (A.status[key] === 'ok') {
      var img = A.images[key];
      if (img && (img.width > 0 || img.naturalWidth > 0)) return img;
      return null;
    }
    if (!A.status[key]) A.load(key);
    return null;
  };

  /** 批量预加载 */
  A.preload = function (keys, onDone) {
    keys = keys || [];
    if (!keys.length) { if (onDone) onDone(); return; }
    var left = keys.length;
    var done = false;
    function tick() {
      left--;
      if (left <= 0 && !done) {
        done = true;
        if (onDone) onDone();
      }
    }
    for (var i = 0; i < keys.length; i++) {
      A.load(keys[i], tick);
    }
  };

  /** 启动时预加载全部核心主包资源 */
  A.preloadCore = function (onDone) {
    var keys = Object.keys(A.MANIFEST);
    A.preload(keys, onDone);
  };

  /** 抖音小游戏分包预留接口（后续扩充章节资源包时按章静默加载） */
  A.loadSubpackage = function (name, cb) {
    if (A.subLoaded[name]) { if (cb) cb(true); return; }
    var P = XY.platform;
    var tt = globalThis.tt;
    if (P && P.isDouyin && tt && typeof tt.loadSubpackage === 'function') {
      try {
        tt.loadSubpackage({
          name: name,
          success: function () { A.subLoaded[name] = true; if (cb) cb(true); },
          fail: function () { if (cb) cb(false); }
        });
        return;
      } catch (e) {}
    }
    A.subLoaded[name] = true;
    if (cb) cb(true);
  };

  /** 角色/怪物 art id -> 资源 key */
  A.charKey = function (artId) {
    if (!artId) return null;
    var k = 'char_' + artId;
    return A.MANIFEST[k] ? k : null;
  };

  /** 章节索引 (0/1/2/3) -> 战斗背景 key */
  A.battleBgKey = function (actIndex) {
    if (actIndex === 1) return 'bg_battle_ch2';
    if (actIndex >= 2) return 'bg_battle_ch3';
    return 'bg_battle_ch1';
  };

  /**
   * 卡牌定义 -> 插画 key（支持 cardDef.img 单独覆写为专属插画）
   */
  A.cardArtKey = function (d) {
    if (!d) return null;
    if (d.img && A.MANIFEST[d.img]) return d.img;
    if (d.id && A.MANIFEST['card_' + d.id]) return 'card_' + d.id;

    if (d.type === 'curse') return 'card_curse';

    var id = d.id || '';
    var name = d.name || '';
    var eff = d.eff || [];
    var hasFire = /huo|yan|burn|fire|sanmei|lieyan/i.test(id) || /火|炎|焰|焚|烧|暴/.test(name);
    var hasCloud = /yun|jindou|cloud|shan|bian/i.test(id) || /云|风|变|遁|身/.test(name);
    var hasHeal = /heal|chi|pantao|ci|fo|chan|nian|jing/i.test(id) || /愈|回|佛|禅|慈|莲|桃|经|饱/.test(name);
    var hasDebuff = /du|curse|po|xu|dingshen|jingu|suo/i.test(id) || /毒|咒|定|箍|弱|缚/.test(name);
    var hasBlk = false, hasAtk = false, hasDraw = false;
    for (var i = 0; i < eff.length; i++) {
      var e = eff[i];
      if (e.atk) hasAtk = true;
      if (e.blk) hasBlk = true;
      if (e.draw || e.thenDraw) hasDraw = true;
      if (e.heal) hasHeal = true;
      if (e.deb && (e.deb.burn || e.deb.poison)) hasFire = hasFire || !!e.deb.burn;
      if (e.selfBuff === 'crit' || (Array.isArray(e.selfBuff) && e.selfBuff[0] === 'crit')) hasFire = true;
    }

    if (hasFire) return 'card_fire';
    if (d.type === 'power') {
      if (d.char === 'wukong') return 'card_fire';
      return 'card_buddha';
    }
    if (d.type === 'attack') {
      if (d.char === 'wukong') return 'card_staff';
      if (d.char === 'bajie') return 'card_rake';
      if (d.char === 'shaseng') return 'card_blade';
      if (d.char === 'tangseng') return 'card_buddha';
      return hasBlk ? 'card_rake' : 'card_blade';
    }
    /* skill */
    if (hasCloud) return 'card_cloud';
    if (hasHeal || d.char === 'tangseng') return 'card_buddha';
    if (hasDebuff && !hasBlk) return 'card_curse';
    if (hasBlk) return 'card_shield';
    if (hasDraw) return 'card_cloud';
    return 'card_shield';
  };
})();
