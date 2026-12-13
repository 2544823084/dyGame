/* 场景：战斗 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util, D = XY.draw, UI = XY.ui, C = XY.cards, KW = XY.keywords, T = XY.tween, P = XY.platform;
  var B = XY.battle, RUN = XY.run, CV = XY.cardview;
  var R = XY.relics;

  var CARD_W = 154, CARD_H = 228;
  var BOTTOM_H = 96;

  XY.scenes = XY.scenes || {};
  XY.scenes.battle = {
    enter: function (p) {
      this.run = p.run;
      this.enc = p.enc;
      this.node = p.node;
      this.kind = p.kind || 'battle';
      this.t = 0;
      this.fx = [];
      this.selected = -1;
      this.drag = null;
      this.shake = 0;
      this.hoverCard = -1;
      this.playedCard = null;
      this.endPending = false;
      this.revivePrompt = null;
      this.showPile = null;
      this.overlay = 0;
      this.banner = { text: '你的回合', t: 1.6 };
      this.targeting = false;
      this.motes = [];
      for (var mi = 0; mi < 26; mi++) {
        this.motes.push({
          x: Math.random() * D.W,
          y: D.H * 0.3 + Math.random() * D.H * 0.45,
          r: 0.8 + Math.random() * 2.2,
          vx: (Math.random() - 0.5) * 12,
          vy: -8 - Math.random() * 18,
          a: 0.15 + Math.random() * 0.35,
          ph: Math.random() * 6.28
        });
      }

      var rng = U.rng((Date.now() ^ (this.run.floor * 104729)) & 0x7fffffff);
      this.b = B.create(this.run, this.enc, rng);
      B.__onLog = null;
      XY.audio.sfx('turn');
      this.layout();
    },

    layout: function () {
      var H = D.H;
      this.hudH = D.L.safeTop + 92;
      this.handTop = H - BOTTOM_H - CARD_H - 34;
      this.playLine = H * 0.56;
      this.energyPos = { x: 54, y: H - BOTTOM_H / 2 };
      this.endBtn = { x: D.W - 172, y: H - BOTTOM_H + 8, w: 152, h: 80 };

      /* 战场可用竖向空间：HUD 底 ~ 手牌顶 */
      var bandTop = this.hudH + 6;
      var bandBot = this.handTop - 10;
      var bandH = Math.max(300, bandBot - bandTop);
      var n = Math.max(1, this.b ? this.b.enemies.length : 2);

      /* 敌人：按空间与宽度双重约束定尺寸，避免 3 个敌人互相盖住 */
      var eH = U.clamp(bandH * 0.29, 140, 286);
      eH = Math.min(eH, D.W / n * 1.02);
      this.enemyAvatar = eH;
      this.enemyFeet = bandTop + 62 + eH;      // 留足顶部意图气泡与立绘头饰间距

      /* 玩家：贴底，尺寸按剩余空间收缩，保证头顶不被敌人压住 */
      var maxPlayerH = Math.min(bandH * 0.28, 290);
      var minHeadY = this.enemyFeet + 34;
      var availForPlayer = Math.max(120, bandBot - minHeadY - 34);
      this.playerAvatar = U.clamp(Math.min(maxPlayerH, availForPlayer), 120, 290);
      this.playerFeet = bandBot;

      /* 中缝（放回合横幅 / 特效） */
      var playerHead = this.playerFeet - this.playerAvatar;
      this.midY = this.enemyFeet + Math.max(40, (playerHead - this.enemyFeet) / 2);
    },

    /* ---------- 位置计算 ---------- */
    enemyPos: function (e) {
      var total = this.b.enemies.length;
      var slot = e.idx;
      var xs = total === 1 ? [0.5] : total === 2 ? [0.31, 0.69] : [0.19, 0.5, 0.81];
      var x = D.W * (xs[slot] !== undefined ? xs[slot] : 0.5);
      var base = this.enemyAvatar;
      var h = e.boss ? base * 1.14 : e.tier === 'elite' ? base * 1.06 : base;
      return { x: x, y: this.enemyFeet, h: h };
    },

    playerPos: function () {
      return { x: D.W * 0.21, y: this.playerFeet, h: this.playerAvatar };
    },

    handLayout: function () {
      var hand = this.b.hand;
      var n = hand.length;
      var out = [];
      if (!n) return out;
      var margin = 8;
      var spacing = n > 1 ? Math.min(CARD_W + 8, (D.W - margin * 2 - CARD_W) / (n - 1)) : 0;
      var totalW = spacing * (n - 1) + CARD_W;
      var startX = (D.W - totalW) / 2;
      for (var i = 0; i < n; i++) {
        var off = i - (n - 1) / 2;
        out.push({
          x: startX + i * spacing,
          y: this.handTop + Math.abs(off) * Math.abs(off) * 2.2,
          rot: off * 0.022,
          scale: 1
        });
      }
      return out;
    },

    /* ---------- 更新 ---------- */
    update: function (dt) {
      this.t += dt;
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 220);
      if (this.banner && this.banner.t > 0) this.banner.t -= dt;

      /* 浮尘 */
      for (var mi = 0; mi < this.motes.length; mi++) {
        var mo = this.motes[mi];
        mo.x += (mo.vx + Math.sin(this.t * 0.7 + mo.ph) * 10) * dt;
        mo.y += mo.vy * dt;
        if (mo.y < this.hudH) { mo.y = D.H * 0.78; mo.x = Math.random() * D.W; }
        if (mo.x < -10) mo.x = D.W + 10;
        if (mo.x > D.W + 10) mo.x = -10;
      }

      /* 敌人 lunge 与受击闪白衰减 */
      if (this.b.player && this.b.player.__flash > 0) this.b.player.__flash = Math.max(0, this.b.player.__flash - dt * 4.5);
      for (var fi = 0; fi < this.b.enemies.length; fi++) {
        var fen = this.b.enemies[fi];
        if (fen.__lunge > 0) fen.__lunge = Math.max(0, fen.__lunge - dt * 3.0);
        if (fen.__flash > 0) fen.__flash = Math.max(0, fen.__flash - dt * 4.5);
      }

      B.update(this.b, dt);
      this.consumeVfx();

      /* fx 更新 */
      for (var i = this.fx.length - 1; i >= 0; i--) {
        var f = this.fx[i];
        f.t += dt;
        if (f.t >= f.dur) this.fx.splice(i, 1);
      }

      /* 战斗结束判定 */
      if (this.b.over && this.overlay <= 0 && !this.endPending && !(this.revivePrompt && this.revivePrompt.open)) {
        this.endPending = true;
        var self = this;
        T.after(0.9, function () { self.finish(); });
      }
      if (this.overlay > 0) this.overlay = Math.min(1, this.overlay + dt * 3);
    },

    consumeVfx: function () {
      var v;
      var guard = 0;
      while ((v = B.drainVfx(this.b)) && guard++ < 40) {
        if (v.t === 'float') {
          var pos = v.who === 'p' ? this.playerPos() : this.enemyPosById(v.who);
          var h = pos.h;
          if (v.text && String(v.text).charAt(0) === '-') {
            if (v.who === 'p' && this.b.player) this.b.player.__flash = 1;
            else {
              var hitE = this.enemyById(v.who);
              if (hitE) hitE.__flash = 1;
            }
          }
          this.fx.push({
            kind: 'dmg', x: pos.x + (Math.random() - 0.5) * 30, y: pos.y - h * 0.55,
            vy: -70, text: v.text, color: v.color, size: v.big ? 54 : 40, t: 0, dur: 0.95
          });
        } else if (v.t === 'floatText') {
          var pos2 = this.enemyPosById(v.who);
          this.fx.push({ kind: 'dmg', x: pos2.x, y: pos2.y - pos2.h * 0.8, vy: -50, text: v.text, color: v.color, size: 30, t: 0, dur: 1.0 });
        } else if (v.t === 'shake') {
          this.shake = Math.min(24, this.shake + v.power);
          if (v.power > 8) P.vibrate('heavy');
        } else if (v.t === 'block') {
          var pos3 = v.who === 'p' ? this.playerPos() : this.enemyPosById(v.who);
          this.fx.push({ kind: 'ring', x: pos3.x, y: pos3.y - 60, color: '#8fb8ff', t: 0, dur: 0.45, r0: 20, r1: 70 });
        } else if (v.t === 'die') {
          var pos4 = this.enemyPosById(v.who);
          this.fx.push({ kind: 'puff', x: pos4.x, y: pos4.y - pos4.h * 0.45, color: '#c9a0ff', t: 0, dur: 0.7 });
        } else if (v.t === 'card') {
          this.fx.push({ kind: 'slash', t: 0, dur: 0.3 });
          XY.audio.sfx('play');
        } else if (v.t === 'turnStart') {
          this.banner = { text: '第 ' + v.turn + ' 回合', t: 1.1 };
          XY.audio.sfx('turn');
        } else if (v.t === 'shuffle') {
          this.fx.push({ kind: 'toast', text: '洗牌', t: 0, dur: 0.9 });
        } else if (v.t === 'draw') {
          XY.audio.sfx('draw');
        } else if (v.t === 'win') {
          XY.audio.sfx('win');
        } else if (v.t === 'lose') {
          XY.audio.sfx('lose');
        } else if (v.t === 'revive') {
          var posR = this.playerPos();
          this.fx.push({
            kind: 'dmg', x: posR.x, y: posR.y - posR.h * 0.65,
            vy: -60, text: '+' + (v.hp || ''), color: '#8ef0a8', size: 46, t: 0, dur: 1.0
          });
        } else if (v.t === 'stunned') {
          var pos5 = this.enemyPosById(v.who);
          this.fx.push({ kind: 'toast', x: pos5.x, y: pos5.y - pos5.h - 20, text: '眩晕', t: 0, dur: 0.9 });
        } else if (v.t === 'enemyAct') {
          var pos6 = this.enemyPosById(v.who);
          var e = this.enemyById(v.who);
          if (e) { e.__lunge = 1; }
          this.fx.push({ kind: 'toast', x: pos6.x, y: pos6.y - pos6.h - 44, text: v.name || '', t: 0, dur: 0.8, small: true });
        }
      }
      /* 敌人 lunge 衰减 */
      for (var i = 0; i < this.b.enemies.length; i++) {
        var en = this.b.enemies[i];
        if (en.__lunge > 0) en.__lunge = Math.max(0, en.__lunge - 0.05);
      }
    },

    enemyById: function (who) {
      var i = parseInt(who.slice(1), 10);
      return this.b.enemies[i];
    },

    enemyPosById: function (who) {
      var e = this.enemyById(who);
      if (!e) return { x: D.W / 2, y: this.enemyFeet, h: 200 };
      return this.enemyPos(e);
    },

    /* ---------- 输入 ---------- */
    onDown: function (x, y, reg) {
      this.downX = x; this.downY = y;
    },

    onDragStart: function (x, y, reg) {
      if (this.b.phase !== 'player' || this.b.over || B.isBusy(this.b) || (this.revivePrompt && this.revivePrompt.open)) return;
      if (!reg || reg.cardIdx === undefined) return;
      var idx = reg.cardIdx;
      if (idx < 0 || idx >= this.b.hand.length) return;
      var card = this.b.hand[idx];
      if (C.DB[card.id].type === 'curse') return;
      this.drag = { idx: idx, x: x, y: y, ox: reg.x + CARD_W / 2, oy: reg.y + CARD_H / 2 };
      this.selected = idx;
      XY.audio.sfx('draw');
    },

    onMove: function (x, y) {
      if (this.drag) { this.drag.x = x; this.drag.y = y; }
    },

    onDragEnd: function (x, y) {
      if (!this.drag) return;
      var idx = this.drag.idx;
      var d = this.drag;
      this.drag = null;
      if (y < this.playLine) {
        this.tryPlay(idx, x, y);
      } else {
        this.selected = -1;
      }
    },

    onTap: function (x, y, reg) {
      if (this.overlay > 0 || (this.revivePrompt && this.revivePrompt.open)) return;
      if (reg) return;
      /* 点敌人：对选中卡指定目标 */
      var tgt = this.enemyAt(x, y);
      if (tgt && this.selected >= 0) {
        this.tryPlay(this.selected, x, y, tgt);
        return;
      }
      /* 点手牌：选中/打出 */
      var ci = this.cardAt(x, y);
      if (ci >= 0) {
        if (this.selected === ci && !B.needsTarget(this.b.hand[ci])) this.tryPlay(ci, x, y);
        else { this.selected = ci; XY.audio.sfx('tap'); }
        return;
      }
      this.selected = -1;
    },

    cardAt: function (x, y) {
      var lay = this.handLayout();
      for (var i = lay.length - 1; i >= 0; i--) {
        var L = lay[i];
        if (x >= L.x && x <= L.x + CARD_W && y >= L.y && y <= L.y + CARD_H) return i;
      }
      return -1;
    },

    enemyAt: function (x, y) {
      for (var i = 0; i < this.b.enemies.length; i++) {
        var e = this.b.enemies[i];
        if (!e.alive) continue;
        var p = this.enemyPos(e);
        var w = p.h * 0.9;
        if (x >= p.x - w / 2 && x <= p.x + w / 2 && y >= p.y - p.h && y <= p.y + 20) return e;
      }
      return null;
    },

    tryPlay: function (idx, x, y, forced) {
      var b = this.b;
      if (b.phase !== 'player' || b.over || B.isBusy(b)) return;
      var card = b.hand[idx];
      if (!card) return;
      var d = C.DB[card.id];
      if (d.type === 'curse') { XY.audio.sfx('error'); return; }
      if (b.energy < d.cost) { XY.audio.sfx('error'); this.shake = Math.max(this.shake, 4); return; }

      var target = forced || this.enemyAt(x, y);
      if (B.needsTarget(card)) {
        var alive = b.enemies.filter(function (e) { return e.alive; });
        if (!target) {
          if (alive.length === 1) target = alive[0];
          else { XY.audio.sfx('error'); this.targeting = true; return; }
        }
      }
      var ok = B.playCard(b, idx, target);
      if (ok) {
        this.selected = -1;
        this.targeting = false;
        var pp = this.playerPos();
        this.fx.push({ kind: 'ring', x: pp.x + 30, y: pp.y - pp.h * 0.5, color: '#ffe9a8', t: 0, dur: 0.4, r0: 10, r1: 110 });
      } else XY.audio.sfx('error');
    },

    endTurn: function () {
      var b = this.b;
      if (b.phase !== 'player' || b.over || B.isBusy(b)) return;
      this.selected = -1;
      this.banner = { text: '敌方回合', t: 1.0 };
      B.endPlayerTurn(b);
    },

    /* ---------- 结束 ---------- */
    finish: function () {
      var b = this.b;
      var run = this.run;
      run.hp = b.player.hp;
      if (b.result === 'win') {
        var heal = 0;
        for (var i = 0; i < run.relics.length; i++) {
          var h = R.get(run.relics[i]);
          if (h && h.hooks && h.hooks.healAfterFight) heal += h.hooks.healAfterFight;
        }
        heal += run.healfight || 0;
        if (heal > 0) run.hp = Math.min(run.maxHp, run.hp + heal);
        RUN.finishNode(run);
        XY.engine.replace(XY.scenes.reward, {
          run: run, kind: this.kind, enc: this.enc, node: this.node,
          heal: heal, stats: b.stats
        });
      } else {
        if (XY.growth && XY.growth.canRevive(run)) {
          this.revivePrompt = { open: true, busy: false, msg: '' };
          return;
        }
        this.goOver();
      }
    },

    tryRevive: function () {
      if (!this.revivePrompt || !this.revivePrompt.open || this.revivePrompt.busy) return;
      this.revivePrompt.busy = true;
      this.revivePrompt.msg = '';
      var self = this;
      XY.growth.requestRevive(this.b, function (res) {
        if (!self.revivePrompt) return;
        self.revivePrompt.busy = false;
        if (res && res.ok) {
          self.revivePrompt = null;
          self.endPending = false;
          self.overlay = 0;
          self.selected = -1;
          self.drag = null;
          self.banner = { text: '死而复生', t: 1.4 };
          XY.audio.sfx('heal');
          var pp = self.playerPos();
          self.fx.push({ kind: 'ring', x: pp.x, y: pp.y - pp.h * 0.5, color: '#8ef0a8', t: 0, dur: 0.6, r0: 15, r1: 140 });
        } else {
          self.revivePrompt.msg = (res && res.message) || '广告未完成，复活未生效';
          XY.audio.sfx('error');
        }
      });
    },

    giveUpRevive: function () {
      this.revivePrompt = null;
      this.goOver();
    },

    goOver: function () {
      var run = this.run;
      run.hp = this.b.player.hp;
      run.dead = true;
      XY.engine.replace(XY.scenes.over, { run: run, stats: this.b.stats, kind: this.kind, won: false });
    },

    /* ---------- 渲染 ---------- */
    render: function (time, dt) {
      var b = this.b, t = this.t;
      var c = D.ctx;
      var act = RUN.ACTS[this.run.map.act] || RUN.FINAL;

      c.save();
      if (this.shake > 0.2) {
        c.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      }

      /* 背景：优先渲染章节厚涂战场原画 */
      var bgKey = XY.assets && XY.assets.battleBgKey ? XY.assets.battleBgKey(this.run.map.act) : null;
      var bgImg = bgKey ? XY.assets.get(bgKey) : null;
      if (bgImg && D.imageCover(bgImg, -30, -30, D.W + 60, D.H + 60)) {
        /* 柔暗压底与上下可读性暗角 */
        var ov = c.createLinearGradient(0, 0, 0, D.H);
        ov.addColorStop(0, 'rgba(6,5,10,0.46)');
        ov.addColorStop(0.22, 'rgba(6,5,10,0.12)');
        ov.addColorStop(0.62, 'rgba(6,5,10,0.18)');
        ov.addColorStop(0.84, 'rgba(5,4,9,0.72)');
        ov.addColorStop(1, 'rgba(5,4,9,0.92)');
        c.fillStyle = ov;
        c.fillRect(-30, -30, D.W + 60, D.H + 60);
      } else {
        var g = c.createLinearGradient(0, 0, 0, D.H);
        g.addColorStop(0, act.bg[0]);
        g.addColorStop(0.55, D.mix ? D.mix(act.bg[0], act.bg[1], 0.5) : act.bg[1]);
        g.addColorStop(1, act.bg[1]);
        c.fillStyle = g;
        c.fillRect(-30, -30, D.W + 60, D.H + 60);

        /* 雾气/光效 */
        c.save();
        c.globalAlpha = 0.10 + Math.sin(t * 0.7) * 0.03;
        var rg = c.createRadialGradient(D.W * 0.5, this.enemyFeet - 120, 40, D.W * 0.5, this.enemyFeet - 120, 420);
        rg.addColorStop(0, act.color);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = rg;
        c.fillRect(0, 0, D.W, D.H);
        c.restore();

        /* 地面 */
        c.save();
        c.globalAlpha = 0.5;
        D.mountains(this.enemyFeet - 140, 'rgba(0,0,0,0.45)', 60, this.run.map.act * 3 + 1, 4);
        c.restore();

        /* 敌阵石台 */
        c.save();
        var pg = c.createRadialGradient(D.W * 0.5, this.enemyFeet + 10, 10, D.W * 0.5, this.enemyFeet + 10, D.W * 0.55);
        pg.addColorStop(0, 'rgba(120,110,90,0.16)');
        pg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = pg;
        c.beginPath();
        c.ellipse(D.W * 0.5, this.enemyFeet + 10, D.W * 0.52, 70, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      /* 中景雾带 */
      c.save();
      c.globalAlpha = 0.09 + Math.sin(t * 0.5) * 0.02;
      for (var mz = 0; mz < 3; mz++) {
        var mzY = this.enemyFeet + 130 + mz * 110;
        var mg2 = c.createLinearGradient(0, mzY - 50, 0, mzY + 50);
        mg2.addColorStop(0, 'rgba(255,255,255,0)');
        mg2.addColorStop(0.5, 'rgba(220,230,255,0.5)');
        mg2.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = mg2;
        c.fillRect(-20 + Math.sin(t * 0.3 + mz) * 30, mzY - 50, D.W + 60, 100);
      }
      c.restore();

      /* 浮尘 */
      for (var mj = 0; mj < this.motes.length; mj++) {
        var mo2 = this.motes[mj];
        c.save();
        c.globalAlpha = mo2.a * (0.55 + 0.45 * Math.sin(t * 2 + mo2.ph));
        c.fillStyle = '#ffe9b0';
        c.beginPath();
        c.arc(mo2.x, mo2.y, mo2.r, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      c.save();
      var fg = c.createLinearGradient(0, this.playerFeet - 40, 0, D.H);
      fg.addColorStop(0, 'rgba(0,0,0,0)');
      fg.addColorStop(1, 'rgba(0,0,0,0.55)');
      c.fillStyle = fg;
      c.fillRect(0, this.playerFeet - 40, D.W, D.H);
      c.restore();

      /* 敌人 */
      for (var i = 0; i < b.enemies.length; i++) this.renderEnemy(b.enemies[i], t);
      /* 玩家 */
      this.renderPlayer(t);

      /* 特效 */
      this.renderFx();

      /* 手牌 */
      this.renderHand();

      c.restore();

      /* HUD 不抖动 */
      this.renderHud();
      this.renderBottom();

      /* 拖拽中的卡 */
      if (this.drag) this.renderDragCard();

      /* 回合横幅 */
      if (this.banner && this.banner.t > 0) {
        var a = Math.min(1, this.banner.t * 2);
        D.ctx.save();
        D.ctx.globalAlpha = a * 0.9;
        var by = this.midY;
        D.text(this.banner.text, D.W / 2, by, { size: 52, color: UI.C.goldLight, align: 'center', weight: 'bold', shadow: 'rgba(0,0,0,0.8)', shadowBlur: 14 });
        D.ctx.restore();
      }

      if (this.showPile) this.renderPile();
      if (B.isBusy(this.b) && this.b.phase === 'enemy') {
        D.text('敌方行动中…', D.W / 2, D.H - BOTTOM_H - 18, { size: 18, color: 'rgba(255,255,255,0.35)', align: 'center' });
      }
      if (this.revivePrompt && this.revivePrompt.open && XY.scenes.renderReviveModal) {
        XY.scenes.renderReviveModal(this);
      }
    },

    renderPlayer: function (t) {
      var pos = this.playerPos();
      var p = this.b.player;
      var lunge = 0;
      if (this.fx.some(function (f) { return f.kind === 'ring'; })) lunge = 0;
      D.character(p.art, pos.x, pos.y, pos.h, {
        idle: true, t: t, attack: this.drag !== null,
        alpha: p.alive ? 1 : 0.25,
        flash: p.__flash || 0
      });
      /* 粒子光环 */
      D.ctx.save();
      D.ctx.globalAlpha = 0.25;
      var g = D.ctx.createRadialGradient(pos.x, pos.y - 20, 4, pos.x, pos.y - 20, 110);
      g.addColorStop(0, 'rgba(255,220,150,0.30)');
      g.addColorStop(1, 'rgba(255,220,150,0)');
      D.ctx.fillStyle = g;
      D.ctx.fillRect(pos.x - 120, pos.y - 130, 240, 240);
      D.ctx.restore();

      this.renderStatus(p, pos.x, pos.y - pos.h - 12, 'p');
    },

    renderEnemy: function (e, t) {
      var pos = this.enemyPos(e);
      var lungeX = 0;
      if (e.__lunge > 0) lungeX = -Math.sin(e.__lunge * Math.PI) * 40;
      var alive = e.alive;
      D.character(e.art, pos.x + lungeX, pos.y, pos.h, {
        idle: alive, t: t, seed: e.idx * 2.1,
        alpha: alive ? 1 : 0.0,
        flash: e.__flash || 0
      });
      if (!alive) return;

      /* 名字 */
      D.text(e.name, pos.x, pos.y + 26, { size: 20, color: 'rgba(246,239,227,0.75)', align: 'center', weight: 'bold' });

      /* 血条 */
      var bw = pos.h * 0.66, bx = pos.x - bw / 2, by = pos.y + 36;
      D.bar(bx, by, bw, 12, e.hp / e.maxHp, { grad: ['#e0604a', '#8e2f20'], bg: 'rgba(0,0,0,0.65)' });
      D.text(e.hp + '/' + e.maxHp, pos.x, by + 7, { size: 12, color: '#fff', align: 'center', baseline: 'middle', weight: 'bold' });

      /* 格挡 */
      if (e.block > 0) {
        D.circle(pos.x - bw / 2 - 18, by + 6, 17, 'rgba(90,130,200,0.9)', 'rgba(180,210,255,0.8)', 2);
        D.text(String(e.block), pos.x - bw / 2 - 18, by + 7, { size: 17, color: '#fff', align: 'center', baseline: 'middle', weight: 'bold' });
      }

      /* 状态 */
      this.renderStatus(e, pos.x, by + 40, 'e' + e.idx, true);

      /* 意图 */
      this.renderIntent(e, pos.x, pos.y - pos.h * 1.14 - 28);
    },

    renderStatus: function (ent, x, y, who, compact) {
      var list = KW.list(ent.buffs, null);
      if (!list.length) return;
      var size = compact ? 20 : 22;
      var gap = size + 8;
      var startX = x - (list.length - 1) * gap / 2;
      for (var i = 0; i < list.length; i++) {
        D.keywordIcon(list[i].key, startX + i * gap, y - size / 2, size, list[i].n);
      }
    },

    renderIntent: function (e, x, y) {
      var it = e.intent;
      if (!it) return;
      var c = D.ctx;
      var glyph = '', num = '', sub = '', col = '#ff8a6a';

      if (it.type === 'attack' || it.type === 'attack_debuff') {
        glyph = '攻'; num = String(it.dmg); col = '#ff6b52';
        if (it.hits > 1) sub = '×' + it.hits;
      } else if (it.type === 'attack_block') {
        glyph = '攻'; num = String(it.dmg); col = '#ff9a5c';
        sub = '盾' + (it.blk || 0);
      } else if (it.type === 'defend') {
        glyph = '守'; num = String(it.blk || 0); col = '#7fb0ff';
      } else if (it.type === 'buff') {
        glyph = '增'; col = '#ffd166';
      } else if (it.type === 'debuff') {
        glyph = '减'; col = '#c56bff';
      } else if (it.type === 'stun') {
        glyph = '晕'; col = '#9b9b9b';
      }

      var pad = 9;
      var gs = 17;
      var ns = 23;
      var wGlyph = gs + 4;
      var wNum = num ? D.measure(num, ns, 'bold') : 0;
      var wSub = sub ? D.measure(sub, 13, 'bold') : 0;
      var innerW = wGlyph + (num ? wNum + 5 : 0);
      var pw = Math.max(52, innerW + pad * 2);
      var ph = 40;
      var px = x - pw / 2, py = y - ph / 2;

      c.save();
      /* 气泡 */
      D.roundRect(px, py, pw, ph, ph / 2);
      c.fillStyle = 'rgba(10,7,16,0.82)';
      c.fill();
      c.strokeStyle = col;
      c.globalAlpha = 0.75;
      c.lineWidth = 2;
      c.stroke();
      c.globalAlpha = 1;
      /* 小三角指示 */
      c.beginPath();
      c.moveTo(x - 5, py + ph - 1);
      c.lineTo(x + 5, py + ph - 1);
      c.lineTo(x, py + ph + 7);
      c.closePath();
      c.fillStyle = 'rgba(10,7,16,0.82)';
      c.fill();

      /* 图标字 */
      var ix = px + pad + wGlyph / 2;
      D.text(glyph, ix, py + ph / 2 + 1, {
        size: gs, color: col, align: 'center', baseline: 'middle', weight: 'bold'
      });
      if (num) {
        D.text(num, px + pad + wGlyph + 5 + wNum / 2, py + ph / 2 + (sub ? -5 : 1), {
          size: ns, color: '#f6efe3', align: 'center', baseline: 'middle', weight: 'bold'
        });
      }
      if (sub) {
        D.text(sub, px + pw / 2 + 4, py + ph + 12, {
          size: 13, color: col, align: 'center', baseline: 'middle', weight: 'bold'
        });
      }
      c.restore();
    },

    drawShield: function (x, y, s, color) {
      var c = D.ctx;
      c.save();
      c.beginPath();
      c.moveTo(x, y - s);
      c.lineTo(x + s * 0.82, y - s * 0.5);
      c.lineTo(x + s * 0.82, y + s * 0.2);
      c.quadraticCurveTo(x, y + s * 1.15, x - s * 0.82, y + s * 0.2);
      c.lineTo(x - s * 0.82, y - s * 0.5);
      c.closePath();
      c.fillStyle = color;
      c.globalAlpha = 0.9;
      c.fill();
      c.restore();
    },

    drawArrow: function (x, y, s, color, up) {
      var c = D.ctx;
      c.save();
      c.translate(x, y);
      if (!up) c.scale(1, -1);
      c.beginPath();
      c.moveTo(0, -s);
      c.lineTo(s * 0.7, -s * 0.1);
      c.lineTo(s * 0.28, -s * 0.1);
      c.lineTo(s * 0.28, s);
      c.lineTo(-s * 0.28, s);
      c.lineTo(-s * 0.28, -s * 0.1);
      c.lineTo(-s * 0.7, -s * 0.1);
      c.closePath();
      c.fillStyle = color;
      c.fill();
      c.restore();
    },

    renderHand: function () {
      var b = this.b;
      var lay = this.handLayout();
      var dragIdx = this.drag ? this.drag.idx : -1;
      var order = [];
      for (var oi = 0; oi < lay.length; oi++) {
        if (oi === dragIdx || oi === this.selected) continue;
        order.push(oi);
      }
      if (this.selected >= 0 && this.selected < lay.length && this.selected !== dragIdx) {
        order.push(this.selected);
      }
      for (var k = 0; k < order.length; k++) {
        var i = order[k];
        var L = lay[i];
        var card = b.hand[i];
        var d = C.DB[card.id];
        var sel = (i === this.selected);
        var playable = b.phase === 'player' && !b.over && !B.isBusy(b) && d.type !== 'curse' && (b.energy >= d.cost);
        var yOff = sel ? -58 : 0;
        var sc = sel ? 1.16 : 1;

        var c = D.ctx;
        c.save();
        c.translate(L.x + CARD_W / 2, L.y + CARD_H / 2 + yOff);
        c.rotate(L.rot * (sel ? 0.2 : 1));
        c.translate(-(L.x + CARD_W / 2), -(L.y + CARD_H / 2 + yOff));
        CV.draw(card, L.x, L.y + yOff, CARD_W, CARD_H, {
          scale: sc, disabled: !playable && d.type !== 'curse', glow: sel ? true : (playable ? 6 : false),
          selected: sel
        });
        c.restore();

        UI.hit(L.x, L.y + yOff - (sel ? 40 : 0), CARD_W, CARD_H + 40, {
          onClick: null,
          data: i
        }, { z: sel ? 10 : i }).cardIdx = i;
      }
    },

    renderDragCard: function () {
      var b = this.b;
      var card = b.hand[this.drag.idx];
      if (!card) return;
      var d = C.DB[card.id];
      var above = this.drag.y < this.playLine;
      var tgt = this.enemyAt(this.drag.x, this.drag.y);
      var ok = above && (b.energy >= d.cost);

      /* 目标高亮 */
      if (tgt && ok) {
        var p = this.enemyPos(tgt);
        D.ctx.save();
        D.ctx.globalAlpha = 0.35 + Math.sin(this.t * 10) * 0.1;
        D.ctx.beginPath();
        D.ctx.arc(p.x, p.y - 30, p.h * 0.62, 0, Math.PI * 2);
        D.ctx.fillStyle = 'rgba(255,90,60,0.30)';
        D.ctx.fill();
        D.ctx.strokeStyle = '#ff6b52';
        D.ctx.lineWidth = 4;
        D.ctx.stroke();
        D.ctx.restore();
      }
      /* 出牌线 */
      D.ctx.save();
      D.ctx.globalAlpha = above ? 0.5 : 0.2;
      D.ctx.setLineDash([10, 10]);
      D.ctx.beginPath();
      D.ctx.moveTo(20, this.playLine); D.ctx.lineTo(D.W - 20, this.playLine);
      D.ctx.strokeStyle = ok ? '#ffe9a8' : '#ff6b52';
      D.ctx.lineWidth = 2;
      D.ctx.stroke();
      D.ctx.restore();

      CV.draw(card, this.drag.x - CARD_W * 0.6, this.drag.y - CARD_H * 0.75, CARD_W * 1.2, CARD_H * 1.2, {
        glow: ok ? 30 : false, selected: true
      });
    },

    renderFx: function () {
      var c = D.ctx;
      for (var i = 0; i < this.fx.length; i++) {
        var f = this.fx[i];
        var k = f.t / f.dur;
        c.save();
        if (f.kind === 'dmg') {
          var a = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4);
          var pop = k < 0.2 ? 0.7 + (k / 0.2) * 0.5 : 1.2 - Math.min(0.2, (k - 0.2) * 0.5);
          c.globalAlpha = U.clamp(a, 0, 1);
          c.translate(f.x, f.y + f.vy * f.t);
          c.scale(pop, pop);
          c.strokeStyle = 'rgba(0,0,0,0.85)';
          c.lineWidth = 6;
          c.font = 'bold ' + f.size + 'px ' + D.FONT;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.strokeText(f.text, 0, 0);
          c.fillStyle = f.color;
          c.fillText(f.text, 0, 0);
        } else if (f.kind === 'ring') {
          var r = U.lerp(f.r0, f.r1, T.E.outCubic(k));
          c.globalAlpha = (1 - k) * 0.8;
          c.beginPath();
          c.arc(f.x, f.y, r, 0, Math.PI * 2);
          c.strokeStyle = f.color;
          c.lineWidth = 4 * (1 - k) + 1;
          c.stroke();
        } else if (f.kind === 'puff') {
          c.globalAlpha = (1 - k) * 0.7;
          for (var p = 0; p < 7; p++) {
            var ang = (Math.PI * 2 * p) / 7;
            var dist = k * 90;
            c.beginPath();
            c.arc(f.x + Math.cos(ang) * dist, f.y + Math.sin(ang) * dist - k * 40, 18 * (1 - k) + 3, 0, Math.PI * 2);
            c.fillStyle = f.color;
            c.fill();
          }
        } else if (f.kind === 'slash') {
          c.globalAlpha = (1 - k) * 0.88;
          c.shadowColor = '#ff7a3c';
          c.shadowBlur = 18;
          c.strokeStyle = '#ffe9a8';
          c.lineWidth = Math.max(2, (1 - k) * 10);
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(D.W * 0.22, D.H * 0.56);
          c.quadraticCurveTo(D.W * 0.48, D.H * 0.32 - k * 24, D.W * 0.78, D.H * 0.26);
          c.stroke();
          c.strokeStyle = '#ff6b3a';
          c.lineWidth = Math.max(1, (1 - k) * 4);
          c.beginPath();
          c.moveTo(D.W * 0.26, D.H * 0.59);
          c.quadraticCurveTo(D.W * 0.52, D.H * 0.36 - k * 18, D.W * 0.74, D.H * 0.30);
          c.stroke();
        } else if (f.kind === 'toast') {
          c.globalAlpha = k < 0.2 ? k / 0.2 : 1 - Math.max(0, (k - 0.6) / 0.4);
          var tx = f.x === undefined ? D.W / 2 : f.x;
          var ty = f.y === undefined ? D.H * 0.42 - k * 30 : f.y - k * 20;
          D.text(f.text, tx, ty, {
            size: f.small ? 18 : 22, color: '#ffe9a8', align: 'center', weight: 'bold',
            shadow: 'rgba(0,0,0,0.8)', shadowBlur: 8
          });
        }
        c.restore();
      }
    },

    renderHud: function () {
      var b = this.b, run = this.run;
      var y = D.L.safeTop;
      var c = D.ctx;
      c.save();
      var g = c.createLinearGradient(0, 0, 0, y + 110);
      g.addColorStop(0, 'rgba(6,5,12,0.94)');
      g.addColorStop(1, 'rgba(6,5,12,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, D.W, y + 110);
      c.restore();

      /* 玩家血 */
      var hx = 24, hw = 250;
      D.text(run.char.name, hx, y + 26, { size: 22, color: UI.C.goldLight, weight: 'bold' });
      D.bar(hx, y + 36, hw, 18, b.player.hp / b.player.maxHp, { grad: ['#e8705c', '#a8322a'] });
      D.text(b.player.hp + '/' + b.player.maxHp, hx + hw / 2, y + 46, { size: 13, color: '#fff', align: 'center', baseline: 'middle', weight: 'bold' });
      if (b.player.block > 0) {
        D.circle(hx + hw + 24, y + 45, 18, 'rgba(90,130,200,0.92)', 'rgba(180,210,255,0.9)', 2);
        D.text(String(b.player.block), hx + hw + 24, y + 46, { size: 18, color: '#fff', align: 'center', baseline: 'middle', weight: 'bold' });
      }

      /* 抽牌堆 / 弃牌堆 */
      var py = y + 64;
      UI.stable('pile_draw', {
        x: D.W - 190, y: py - 20, w: 84, h: 40, label: '抽 ' + b.drawPile.length, style: 'ghost', size: 18,
        onClick: function () { this.showPile = 'draw'; }.bind(this)
      });
      UI.stable('pile_disc', {
        x: D.W - 98, y: py - 20, w: 84, h: 40, label: '弃 ' + b.discard.length, style: 'ghost', size: 18,
        onClick: function () { this.showPile = 'discard'; }.bind(this)
      });

      /* 章节/难数 */
      D.text('第' + U.cn(Math.max(1, run.floor)) + '难 · ' + (this.enc.kind === 'boss' ? '妖王' : this.enc.kind === 'elite' ? '精怪' : '小妖'),
        D.W / 2, y + 26, { size: 18, color: 'rgba(255,255,255,0.42)', align: 'center' });
    },

    renderBottom: function () {
      var b = this.b;
      var y = D.H - BOTTOM_H;
      var c = D.ctx;
      c.save();
      var g = c.createLinearGradient(0, y, 0, D.H);
      g.addColorStop(0, 'rgba(6,5,12,0)');
      g.addColorStop(0.35, 'rgba(6,5,12,0.94)');
      g.addColorStop(1, 'rgba(6,5,12,1)');
      c.fillStyle = g;
      c.fillRect(0, y, D.W, D.H - y);
      c.restore();

      /* 真气球 */
      var ex = this.energyPos.x, ey = this.energyPos.y;
      var full = b.energy > 0;
      c.save();
      var eg = c.createRadialGradient(ex - 8, ey - 8, 4, ex, ey, 40);
      eg.addColorStop(0, full ? '#ffe9a8' : '#4a4a52');
      eg.addColorStop(1, full ? '#c98a1a' : '#22222a');
      c.beginPath(); c.arc(ex, ey, 38, 0, Math.PI * 2);
      c.fillStyle = eg; c.fill();
      c.strokeStyle = full ? 'rgba(255,240,190,0.9)' : 'rgba(255,255,255,0.2)';
      c.lineWidth = 3; c.stroke();
      c.restore();
      D.text(b.energy + '/' + b.energyMax, ex, ey + 1, {
        size: 26, color: full ? '#2a1c08' : '#8a8a96', align: 'center', baseline: 'middle', weight: 'bold'
      });

      /* 回合结束按钮 */
      var eb = this.endBtn;
      var canEnd = b.phase === 'player' && !b.over && !B.isBusy(b);
      UI.stable('end_turn', {
        x: eb.x, y: eb.y, w: eb.w, h: eb.h,
        label: canEnd ? '结束回合' : '…',
        style: canEnd ? 'gold' : 'ghost', size: 28,
        disabled: !canEnd,
        onClick: function () { this.endTurn(); }.bind(this)
      });
    },

    renderPile: function () {
      UI.scrim(0.92);
      var isDraw = this.showPile === 'draw';
      var pile = isDraw ? this.b.drawPile : this.b.discard;
      D.text((isDraw ? '抽牌堆' : '弃牌堆') + ' (' + pile.length + ')', D.W / 2, D.L.safeTop + 60, {
        size: 38, color: UI.C.goldLight, align: 'center', weight: 'bold'
      });
      var sorted = pile.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; });
      var cw = 168, chh = 230, gap = 12, perRow = 4;
      var startX = (D.W - (perRow * cw + (perRow - 1) * gap)) / 2;
      var top = D.L.safeTop + 100;
      for (var j = 0; j < sorted.length; j++) {
        var col = j % perRow, row = Math.floor(j / perRow);
        var x = startX + col * (cw + gap);
        var y = top + row * (chh + 16);
        if (y > D.H - 120) break;
        CV.draw(sorted[j], x, y, cw, chh, { showCost: true });
      }
      UI.stable('pile_close', {
        x: D.W / 2 - 110, y: D.H - 100, w: 220, h: 68, label: '关闭', style: 'ghost', size: 28,
        onClick: function () { this.showPile = null; }.bind(this)
      });
    }
  };
})();
