/* 场景：启动/标题/选角 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util, D = XY.draw, UI = XY.ui, C = XY.cards, CH = XY.characters, P = XY.platform, T = XY.tween;

  /* ---------------- Boot ---------------- */
  XY.scenes = XY.scenes || {};
  XY.scenes.boot = {
    enter: function () {
      var self = this;
      this.t = 0;
      this.done = false;
      T.after(0.05, function () {
        XY.engine.replace(XY.scenes.title);
      });
    },
    update: function (dt) { this.t += dt; },
    render: function () {
      D.bgGradient(UI.C.bgTop, UI.C.bgBot);
      D.text('西游', D.W / 2, D.H * 0.45, { size: 90, color: UI.C.gold, align: 'center', weight: 'bold' });
    }
  };

  /* ---------------- 标题 ---------------- */
  XY.scenes.title = {
    enter: function () {
      var self = this;
      this.t = 0;
      this.clouds = [];
      this.parts = [];
      for (var i = 0; i < 18; i++) {
        this.clouds.push({
          x: Math.random() * D.W, y: D.H * (0.15 + Math.random() * 0.75),
          s: 40 + Math.random() * 90, v: 4 + Math.random() * 12, a: 0.05 + Math.random() * 0.10
        });
      }
      for (var j = 0; j < 26; j++) {
        this.parts.push({
          x: Math.random() * D.W, y: Math.random() * D.H,
          r: 1 + Math.random() * 2.2, v: 8 + Math.random() * 26, a: 0.2 + Math.random() * 0.5
        });
      }
      this.showHelp = false;
      XY.scenes.__toast = '';
      if (XY.growth) P.shareMenu(XY.growth.buildSharePayload());
      else P.shareMenu({ title: '西游·八十一难 —— 你能过第几难？' });
    },
    update: function (dt) {
      this.t += dt;
      for (var i = 0; i < this.clouds.length; i++) {
        var c = this.clouds[i];
        c.x += c.v * dt;
        if (c.x - c.s > D.W) { c.x = -c.s; c.y = D.H * (0.1 + Math.random() * 0.8); }
      }
      for (var j = 0; j < this.parts.length; j++) {
        var p = this.parts[j];
        p.y -= p.v * dt;
        if (p.y < -10) { p.y = D.H + 10; p.x = Math.random() * D.W; }
      }
    },
    render: function () {
      var t = this.t;
      var bgImg = XY.assets && XY.assets.get('bg_title');
      if (bgImg && D.imageCover(bgImg, 0, 0, D.W, D.H)) {
        /* 柔暗上下压边：保证标题与底部按钮层次分明，绝不出现硬切矩形线 */
        var vg = D.ctx.createLinearGradient(0, 0, 0, D.H);
        vg.addColorStop(0, 'rgba(8,6,14,0.18)');
        vg.addColorStop(0.32, 'rgba(8,6,14,0.12)');
        vg.addColorStop(0.56, 'rgba(8,6,14,0.48)');
        vg.addColorStop(0.84, 'rgba(6,5,10,0.82)');
        vg.addColorStop(1, 'rgba(6,5,10,0.96)');
        D.ctx.fillStyle = vg;
        D.ctx.fillRect(0, 0, D.W, D.H);
      } else {
        /* 无图兜底 */
        var g = D.ctx.createLinearGradient(0, 0, 0, D.H);
        g.addColorStop(0, '#2a1d33');
        g.addColorStop(0.45, '#1a1424');
        g.addColorStop(1, '#0a0810');
        D.ctx.fillStyle = g;
        D.ctx.fillRect(0, 0, D.W, D.H);

        /* 满月 */
        var mx = D.W * 0.5, my = D.H * 0.25, mr = D.W * 0.19;
        var mg = D.ctx.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 2.6);
        mg.addColorStop(0, 'rgba(255,220,150,0.30)');
        mg.addColorStop(0.4, 'rgba(255,190,110,0.10)');
        mg.addColorStop(1, 'rgba(255,190,110,0)');
        D.ctx.fillStyle = mg;
        D.ctx.fillRect(0, 0, D.W, D.H);

        D.circle(mx, my, mr, '#f2d9a0');
        D.ctx.save();
        D.ctx.globalAlpha = 0.18;
        D.circle(mx - mr * 0.30, my - mr * 0.22, mr * 0.26, '#c9a874');
        D.circle(mx + mr * 0.38, my + mr * 0.30, mr * 0.18, '#c9a874');
        D.ctx.restore();

        /* 云 */
        for (var i = 0; i < this.clouds.length; i++) {
          var c = this.clouds[i];
          D.cloud(c.x, c.y, c.s, '#e8d8c0', c.a);
        }

        /* 远山 */
        D.mountains(D.H * 0.80, '#161020', 90, 1.2, 4);
        D.mountains(D.H * 0.88, '#0d0913', 60, 3.4, 5);
      }

      /* 飘浮金尘粒子 */
      for (var j = 0; j < this.parts.length; j++) {
        var p = this.parts[j];
        D.ctx.save();
        D.ctx.globalAlpha = p.a * (0.55 + 0.45 * Math.sin(t * 2 + p.x));
        D.circle(p.x, p.y, p.r, '#ffe9a8');
        D.ctx.restore();
      }

      /* 标题（置于月轮下方，全画幅柔和径向暗晕，绝不裁断） */
      var ty = D.H * 0.42;
      var tg = D.ctx.createRadialGradient(D.W / 2, ty + 30, 10, D.W / 2, ty + 30, 360);
      tg.addColorStop(0, 'rgba(6,5,12,0.72)');
      tg.addColorStop(0.55, 'rgba(6,5,12,0.34)');
      tg.addColorStop(1, 'rgba(6,5,12,0)');
      D.ctx.fillStyle = tg;
      D.ctx.fillRect(0, 0, D.W, D.H);
      D.ctx.save();
      D.ctx.shadowColor = 'rgba(255,180,64,0.72)';
      D.ctx.shadowBlur = 32;
      D.text('西 游', D.W / 2, ty, { size: 112, color: '#f9e6b8', align: 'center', weight: 'bold' });
      D.ctx.restore();
      D.text('八 十 一 难', D.W / 2, ty + 72, { size: 44, color: UI.C.gold, align: 'center', weight: 'bold', shadow: 'rgba(0,0,0,0.85)', shadowBlur: 10 });
      D.hline(D.W * 0.28, D.W * 0.72, ty + 102, 'rgba(232,194,74,0.48)', 1.5);
      D.text('卡牌 · 回合 · 一路向西', D.W / 2, ty + 134, { size: 22, color: 'rgba(246,239,227,0.72)', align: 'center', shadow: 'rgba(0,0,0,0.8)', shadowBlur: 6 });

      /* 师徒四人错落站位（背景柔和暖金背光） */
      var baseY = D.H * 0.81;
      D.ctx.save();
      var hg = D.ctx.createRadialGradient(D.W / 2, baseY - 120, 20, D.W / 2, baseY - 100, 340);
      hg.addColorStop(0, 'rgba(232,194,74,0.16)');
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      D.ctx.fillStyle = hg;
      D.ctx.fillRect(0, baseY - 380, D.W, 420);
      D.character('bajie', D.W * 0.19, baseY - 10, 208, { idle: true, t: t, seed: 1, spriteScale: 1.15 });
      D.character('shaseng', D.W * 0.81, baseY - 10, 212, { idle: true, t: t, seed: 4, spriteScale: 1.15 });
      D.character('tangseng', D.W * 0.62, baseY + 2, 214, { idle: true, t: t, seed: 3, spriteScale: 1.15 });
      D.character('wukong', D.W * 0.39, baseY + 10, 232, { idle: true, t: t, seed: 2, spriteScale: 1.18 });
      D.ctx.restore();

      /* 按钮 */
      var bw = 440, bh = 96, bx = (D.W - bw) / 2;
      var pulse = 1 + Math.sin(t * 2.2) * 0.012;
      D.ctx.save();
      D.ctx.translate(D.W / 2, D.H * 0.905);
      D.ctx.scale(pulse, pulse);
      D.ctx.translate(-D.W / 2, -D.H * 0.905);
      UI.stable('title_start', {
        x: bx, y: D.H * 0.905 - bh / 2, w: bw, h: bh, label: '开 始 取 经', style: 'gold', size: 40,
        onClick: function () { XY.audio.sfx('play'); XY.engine.replace(XY.scenes.select); }
      });
      D.ctx.restore();

      /* 底部小按钮 */
      UI.stable('title_help', {
        x: 40, y: D.H - 74, w: 150, h: 46, label: '玩法说明', style: 'ghost', size: 20,
        onClick: function () { this.showHelp = true; }.bind(this)
      });
      UI.stable('title_side', {
        x: D.W - 190, y: D.H - 74, w: 150, h: 46,
        label: P.isDouyin ? '侧边栏进入' : '分享游戏', style: 'ghost', size: 20,
        onClick: function () {
          if (P.isDouyin) P.goSidebar();
          else if (XY.growth) {
            XY.growth.shareGame({}, function (res) {
              XY.scenes.__toast = (res && res.message) || '';
            });
          }
        }
      });
      D.text('v0.1 原型', D.W - 20, D.H - 96, { size: 15, color: 'rgba(255,255,255,0.20)', align: 'right' });
      if (P.hasSidebarGift && P.hasSidebarGift()) {
        D.pill('侧边栏礼包：开局 +50 铜钱 + 随机卡', D.W / 2 - 150, D.H * 0.905 + 62, {
          size: 15, fill: 'rgba(232,194,74,0.18)', color: '#ffe9a8', stroke: 'rgba(232,194,74,0.5)'
        });
      }
      if (XY.scenes.__toast) {
        D.text(XY.scenes.__toast, D.W / 2, D.H - 120, { size: 18, color: '#ffd166', align: 'center' });
      }

      if (this.showHelp) this.renderHelp();
    },
    renderHelp: function () {
      UI.scrim(0.85);
      var x = 40, w = D.W - 80, y = D.L.safeTop + 20, h = D.H - y - 60;
      D.panel(x, y, w, h, { grad: ['#242035', '#151020'], stroke: 'rgba(232,194,74,0.4)' });
      D.text('如何游玩', D.W / 2, y + 54, { size: 36, color: UI.C.gold, align: 'center', weight: 'bold' });
      var lines = [
        '· 每回合 3 点真气，用手牌打敌人。',
        '· 打出的牌进弃牌堆，抽牌堆空了自动洗牌。',
        '· 敌人头顶显示它下回合要做什么，先算再打。',
        '· 格挡在回合开始时清零，别浪费。',
        '· 战斗胜利可三选一加牌，妖王掉落法宝。',
        '· 西行三章，最终灵山决战定全局。'
      ];
      for (var i = 0; i < lines.length; i++) {
        D.text(lines[i], x + 32, y + 112 + i * 38, { size: 20, color: 'rgba(246,239,227,0.82)' });
      }
      var ny = y + 112 + lines.length * 38 + 16;
      D.hline(x + 32, x + w - 32, ny, 'rgba(255,255,255,0.10)');
      D.text('奖励概率', x + 32, ny + 30, { size: 18, color: UI.C.gold });
      D.text('寻常 60% ／ 精良 30% ／ 珍稀 10%（章节越深越易出高稀有）', x + 32, ny + 56, {
        size: 15, color: 'rgba(246,239,227,0.55)'
      });
      D.text('本作不含付费抽卡，全部卡牌通过战斗与奇遇获得。', x + 32, ny + 80, {
        size: 15, color: 'rgba(246,239,227,0.40)'
      });
      UI.stable('help_close', {
        x: D.W / 2 - 110, y: y + h - 92, w: 220, h: 68, label: '知道了', style: 'ghost', size: 26,
        onClick: function () { this.showHelp = false; }.bind(this)
      });
    }
  };

  /* ---------------- 选角 ---------------- */
  XY.scenes.select = {
    enter: function () {
      this.t = 0;
      this.sel = 0;
      this.anim = 0;
    },
    update: function (dt) { this.t += dt; this.anim = U.lerp(this.anim, this.sel, Math.min(1, dt * 12)); },
    render: function () {
      var t = this.t;
      var run = this;
      var bgImg = XY.assets && XY.assets.get('bg_title');
      if (bgImg && D.imageCover(bgImg, 0, 0, D.W, D.H)) {
        D.ctx.fillStyle = 'rgba(10,8,16,0.78)';
        D.ctx.fillRect(0, 0, D.W, D.H);
      } else {
        var g = D.ctx.createLinearGradient(0, 0, 0, D.H);
        g.addColorStop(0, '#1c1830');
        g.addColorStop(1, '#0a0812');
        D.ctx.fillStyle = g;
        D.ctx.fillRect(0, 0, D.W, D.H);
      }

      D.text('选 择 取 经 人', D.W / 2, D.L.safeTop + 66, { size: 42, color: UI.C.goldLight, align: 'center', weight: 'bold', shadow: 'rgba(0,0,0,0.8)', shadowBlur: 10 });
      D.text('师徒四人，各有其道', D.W / 2, D.L.safeTop + 106, { size: 21, color: 'rgba(246,239,227,0.58)', align: 'center' });

      var n = CH.list.length;
      var cw = 172, gap = 10;
      var totalW = n * cw + (n - 1) * gap;
      var startX = (D.W - totalW) / 2;
      var cy = D.L.safeTop + 136;
      var chh = 198;

      for (var i = 0; i < n; i++) {
        var ch = CH.get(CH.list[i]);
        var x = startX + i * (cw + gap);
        var isSel = i === this.sel;
        var lifted = isSel ? -6 : 0;
        D.ctx.save();
        if (isSel) {
          D.ctx.shadowColor = ch.color;
          D.ctx.shadowBlur = 22;
        }
        D.panel(x, cy + lifted, cw, chh, {
          grad: isSel ? [ch.color + '55', 'rgba(18,14,24,0.92)'] : ['rgba(28,22,36,0.86)', 'rgba(14,11,20,0.92)'],
          stroke: isSel ? ch.color : 'rgba(232,194,74,0.22)',
          lw: isSel ? 3 : 1.5
        });
        D.ctx.restore();
        /* 裁切在角色格内，防止宽兵器越界 */
        D.ctx.save();
        D.roundRect(x + 3, cy + lifted + 3, cw - 6, chh - 42, 14);
        D.ctx.clip();
        D.character(ch.art, x + cw / 2, cy + chh - 42 + lifted, 146, { idle: true, t: t, seed: i * 2.3, spriteScale: 1.02, shadow: false });
        D.ctx.restore();
        D.text(ch.name, x + cw / 2, cy + chh - 18 + lifted, {
          size: 21, color: isSel ? '#ffe9a8' : 'rgba(246,239,227,0.72)', align: 'center', weight: 'bold'
        });
        UI.hit(x, cy, cw, chh, { onClick: (function (idx) { return function () { run.sel = idx; XY.audio.sfx('tap'); }; })(i) });
      }

      /* 详情 */
      var ch2 = CH.get(CH.list[this.sel]);
      var rel = XY.relics.get(ch2.startingRelic);
      var deckOrder = [], deckCount = {};
      for (var k = 0; k < ch2.starter.length; k++) {
        var cid = ch2.starter[k];
        if (!deckCount[cid]) { deckCount[cid] = 0; deckOrder.push(cid); }
        deckCount[cid]++;
      }
      /* 牌组标签行数 */
      var tagRows = 1, tagX = 0;
      var innerW = D.W - 112;
      for (var m = 0; m < deckOrder.length; m++) {
        var lbl = XY.cards.DB[deckOrder[m]].name + '×' + deckCount[deckOrder[m]];
        var lw = D.measure(lbl, 15, 'bold') + 20;
        if (tagX + lw > innerW && tagX > 0) { tagRows++; tagX = 0; }
        tagX += lw + 8;
      }
      var descLines = Math.max(1, Math.ceil(ch2.desc.length / 24));
      var dh = 124 + 110 + descLines * 32 + 92 + 30 + tagRows * 34 + 24;
      var dy = cy + chh + 22;
      D.panel(24, dy, D.W - 48, dh, {
        grad: ['rgba(32,25,46,0.96)', 'rgba(16,12,24,0.96)'],
        stroke: 'rgba(232,194,74,0.28)'
      });
      var ix = 52;
      D.text(ch2.name, ix, dy + 52, { size: 36, color: UI.C.goldLight, weight: 'bold' });
      D.pill(ch2.tag, ix + D.measure(ch2.name, 36, 'bold') + 12, dy + 24, {
        fill: ch2.color + '44', color: '#ffffff', stroke: ch2.color, size: 17
      });
      D.text(ch2.title, ix, dy + 82, { size: 18, color: 'rgba(255,255,255,0.42)' });

      /* 属性 */
      var statY = dy + 116;
      var stats = [
        { k: '生命', v: ch2.hp, c: '#e8705c' },
        { k: '真气', v: ch2.energy, c: '#e8c24a' },
        { k: '抽牌', v: ch2.draw, c: '#6fc0e8' }
      ];
      for (var s = 0; s < stats.length; s++) {
        var sx = ix + s * 160;
        D.text(stats[s].k, sx, statY, { size: 15, color: 'rgba(255,255,255,0.38)' });
        D.text(String(stats[s].v), sx, statY + 30, { size: 30, color: stats[s].c, weight: 'bold' });
      }

      var descY = statY + 62;
      D.wrap(ch2.desc, ix, descY, D.W - 112, { size: 20, color: 'rgba(246,239,227,0.74)', lineHeight: 32 });

      /* 起手法宝 */
      var relY = descY + descLines * 32 + 18;
      D.circle(ix + 22, relY + 20, 22, 'rgba(232,194,74,0.16)', 'rgba(232,194,74,0.6)', 2);
      D.text(rel.art, ix + 22, relY + 21, { size: 21, color: UI.C.gold, align: 'center', baseline: 'middle', weight: 'bold' });
      D.text('起手法宝 · ' + rel.name, ix + 54, relY + 14, { size: 19, color: UI.C.goldLight, weight: 'bold' });
      D.text(rel.desc, ix + 54, relY + 38, { size: 15, color: 'rgba(246,239,227,0.55)', maxWidth: D.W - 150 });

      /* 起始牌组 */
      var deckY = relY + 82;
      D.text('起始牌组', ix, deckY, { size: 15, color: 'rgba(255,255,255,0.38)' });
      var tx = ix, ty = deckY + 12;
      for (var m2 = 0; m2 < deckOrder.length; m2++) {
        var cd = XY.cards.DB[deckOrder[m2]];
        var label2 = cd.name + '×' + deckCount[deckOrder[m2]];
        var lw2 = D.measure(label2, 15, 'bold') + 20;
        if (tx + lw2 > D.W - 52 && tx > ix) { tx = ix; ty += 34; }
        D.pill(label2, tx, ty, {
          size: 15, fill: 'rgba(255,255,255,0.09)', color: 'rgba(246,239,227,0.8)',
          stroke: 'rgba(255,255,255,0.12)'
        });
        tx += lw2 + 8;
      }

      /* 开始 */
      var btnY = Math.min(D.H - 132, dy + dh + 22);
      UI.stable('sel_start', {
        x: 80, y: btnY, w: D.W - 160, h: 82, label: '踏 上 西 行', style: 'gold', size: 32,
        onClick: function () { run.start(); }
      });
      UI.stable('sel_back', {
        x: 20, y: D.L.safeTop + 8, w: 84, h: 50, label: '返回', style: 'ghost', size: 20,
        onClick: function () { XY.engine.replace(XY.scenes.title); }
      });
    },
    start: function () {
      XY.audio.sfx('play');
      var seed = (Date.now() & 0x7fffffff);
      var run = XY.run.create(CH.list[this.sel], seed);
      if (XY.growth) XY.growth.startRunRecord(run);
      XY.engine.replace(XY.scenes.map, { run: run, fresh: true });
    }
  };
})();
