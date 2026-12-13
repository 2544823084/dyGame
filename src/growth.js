/* 增长编排层：激励视频复活、录屏状态机与统一分享入口 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var G = (XY.growth = {});

  G.REVIVE_HP_RATIO = 0.30;
  G.REVIVE_HAND_SIZE = 5;
  G.REVIVE_MAX_PER_RUN = 1;
  G.RECORD_DURATION = 60;

  G.recordState = 'idle';   // 'idle' | 'recording' | 'stopped'
  G.lastVideoPath = null;
  G._adBusy = false;

  function platform() { return XY.platform; }
  function cn(n) { return XY.util && XY.util.cn ? XY.util.cn(n) : String(n); }

  /* ---------------- 复活计算与判定 ---------------- */
  G.reviveHp = function (maxHp) {
    var m = Math.max(1, Math.floor(maxHp || 1));
    return Math.min(m, Math.ceil(m * G.REVIVE_HP_RATIO));
  };

  G.canRevive = function (run) {
    if (!run) return false;
    if (run.revived) return false;
    return (run.reviveCount || 0) < G.REVIVE_MAX_PER_RUN;
  };

  G.getAdUnitId = function (slot) {
    var P = platform();
    if (!P || !P.AD_UNITS) return '';
    return P.AD_UNITS[slot || 'revive'] || '';
  };

  /**
   * 执行战斗复活：扣除本局唯一复活次数，恢复玩家生命/真气/手牌并清零格挡，保留敌人当前状态
   */
  G.applyRevive = function (battle) {
    if (!battle || !battle.run || !battle.player) {
      return { ok: false, reason: 'invalid_battle', hp: 0 };
    }
    if (!G.canRevive(battle.run)) {
      return { ok: false, reason: 'already_revived', hp: battle.player.hp };
    }
    var targetHp = G.reviveHp(battle.player.maxHp);
    var ok = XY.battle && XY.battle.revivePlayer
      ? XY.battle.revivePlayer(battle, targetHp, G.REVIVE_HAND_SIZE)
      : false;
    if (!ok) return { ok: false, reason: 'revive_failed', hp: battle.player.hp };

    battle.run.revived = true;
    battle.run.reviveCount = (battle.run.reviveCount || 0) + 1;
    battle.run.dead = false;
    return { ok: true, reason: 'revived', hp: battle.player.hp };
  };

  /**
   * 发起激励视频复活请求：
   * - 浏览器（无 tt）：走 platform 模拟广告，立即复活且无错误提示
   * - 抖音端：严格按 isEnded 判定；未配置/加载失败/中途关闭均不复活并回传可见提示
   */
  G.requestRevive = function (battle, cb) {
    cb = cb || function () {};
    if (G._adBusy) {
      cb({ ok: false, reason: 'busy', message: '正在加载广告，请稍候' });
      return;
    }
    if (!battle || !battle.run || !G.canRevive(battle.run)) {
      cb({ ok: false, reason: 'already_revived', message: '本局复活机会已用完' });
      return;
    }
    var P = platform();
    if (!P || !P.showRewardedAd) {
      cb({ ok: false, reason: 'unsupported', message: '当前环境不支持广告复活' });
      return;
    }

    G._adBusy = true;
    var adUnitId = G.getAdUnitId('revive');
    P.showRewardedAd(adUnitId, function (watched, info) {
      G._adBusy = false;
      info = info || {};
      if (watched) {
        var applied = G.applyRevive(battle);
        if (applied.ok) {
          cb({
            ok: true,
            simulated: !!info.simulated,
            hp: applied.hp,
            reason: info.simulated ? 'simulated' : 'completed',
            message: ''
          });
        } else {
          cb({
            ok: false,
            reason: applied.reason,
            message: '复活未能生效，请直接进入结算'
          });
        }
        return;
      }

      var reason = info.reason || 'ad_failed';
      var msg = info.message || '';
      if (!msg) {
        if (reason === 'unconfigured') msg = '广告位未配置，暂无法复活';
        else if (reason === 'closed_early') msg = '未完整观看广告，复活未生效';
        else if (reason === 'load_error') msg = '广告加载失败，复活未生效';
        else if (reason === 'unsupported') msg = '当前环境不支持广告，复活未生效';
        else msg = '广告未完成，复活未生效';
      }
      cb({ ok: false, reason: reason, message: msg });
    });
  };

  /* ---------------- 录屏状态机 ---------------- */
  G.startRunRecord = function (run) {
    G.lastVideoPath = null;
    var P = platform();
    if (!P || !P.startRecord) {
      G.recordState = 'idle';
      return { ok: false, reason: 'unsupported' };
    }
    var res = P.startRecord({ duration: G.RECORD_DURATION });
    G.recordState = (res && res.ok) ? 'recording' : 'idle';
    return res || { ok: false, reason: 'unsupported' };
  };

  G.stopRunRecord = function (cb) {
    cb = cb || function () {};
    var P = platform();
    if (!P || !P.stopRecord) {
      G.recordState = 'stopped';
      cb({ ok: false, reason: 'unsupported', videoPath: null });
      return false;
    }
    return P.stopRecord(function (res) {
      res = res || { ok: false, videoPath: null };
      G.recordState = 'stopped';
      if (res.videoPath) G.lastVideoPath = res.videoPath;
      cb(res);
    });
  };

  /* ---------------- 统一分享入口（不发放任何游戏内奖励） ---------------- */
  G.buildSharePayload = function (opt) {
    opt = opt || {};
    var title;
    var query = opt.query || 'from=share';
    if (opt.run) {
      var floor = Math.max(1, opt.run.floor || 1);
      if (opt.won) {
        title = '我打通了《西游·八十一难》！';
        query = 'from=share_win';
      } else {
        title = '我在《西游·八十一难》止步第 ' + cn(floor) + ' 难，你敢来试试？';
        query = 'from=share_lose';
      }
    } else {
      title = opt.title || '西游·八十一难 —— 你能过第几难？';
    }
    return {
      title: opt.title || title,
      desc: opt.desc || '师徒四人，一路向西',
      query: query,
      videoTopics: ['西游八十一难', '抖音小游戏']
    };
  };

  /** 标题页等非录屏分享统一入口（不改动局内状态） */
  G.shareGame = function (opt, cb) {
    var P = platform();
    var payload = G.buildSharePayload(opt);
    var ok = !!(P && P.share && P.share(payload));
    var res = {
      ok: ok,
      reason: ok ? 'shared' : (P && P.isDouyin ? 'unsupported' : 'browser_unsupported'),
      message: ok ? '' : (P && P.isDouyin ? '当前无法调起分享' : '浏览器环境不支持分享，请在抖音小游戏内体验')
    };
    if (cb) cb(res);
    return res;
  };

  /** 结算页录屏分享统一入口（不发放任何奖励，不改动 run 状态，浏览器端不抛异常） */
  G.shareRunVideo = function (opt, cb) {
    cb = cb || function () {};
    var P = platform();
    var payload = G.buildSharePayload(opt);
    if (!P || !P.shareVideo) {
      var fallback = { ok: false, reason: 'browser_unsupported', message: '浏览器环境不支持录屏分享，请在抖音小游戏内体验' };
      cb(fallback);
      return false;
    }
    if (G.lastVideoPath && !payload.videoPath) payload.videoPath = G.lastVideoPath;
    try {
      return P.shareVideo(payload, function (ok, info) {
        info = info || {};
        if (ok) {
          cb({
            ok: true,
            reason: info.reason || 'shared',
            channel: info.channel || 'video',
            videoPath: info.videoPath || null,
            message: info.channel === 'video' ? '已调起抖音录屏分享' : '已调起抖音分享'
          });
        } else {
          cb({
            ok: false,
            reason: info.reason || 'share_failed',
            message: info.message || '浏览器环境不支持录屏分享，请在抖音小游戏内体验'
          });
        }
      });
    } catch (e) {
      cb({ ok: false, reason: 'share_failed', message: '分享暂不可用' });
      return false;
    }
  };
})();
