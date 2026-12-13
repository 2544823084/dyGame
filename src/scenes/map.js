/* 场景：取经路线图 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util, D = XY.draw, UI = XY.ui, T = XY.tween, P = XY.platform;
  var RUN = XY.run;

  var NODE_STYLE = {
    battle: { icon: '战', color: '#c2573f', label: '妖' },
    elite: { icon: '精', color: '#e08a3c', label: '精' },
    boss: { icon: '王', color: '#d94f7a', label: '王' },
    final: { icon: '佛', color: '#e8c24a', label: '佛' },
    event: { icon: '奇', color: '#5c9f8a', label: '奇' },
    shop: { icon: '铺', color: '#8a6bbf', label: '铺' },
    rest: { icon: '歇', color: '#4f8fd6', label: '歇' },
    treasure: { icon: '宝', color: '#e8c24a', label: '宝' }
  };

  XY.scenes = XY.scenes || {};
  XY.scenes.map = {
    enter: function (p) {
      this.t = 0;
      this.run = p.run;
      this.fresh = p.fresh;
      this.scroll = 0;
      this.scrollTarget = 0;
      this.dragY = null;
      this.msg = null;
      this.showDeck = false;
      this.hoverNode = null;
      this.actBanner = p.showAct !== false ? 1 : 0;
      this.camShake = 0;
      if (p.fresh) { XY.audio.sfx('levelup'); }
      this.refresh();
      if (this.run.sidebarGift) {
        this.msg = '侧边栏礼包：+50 铜钱，并获得「' + XY.cards.DB[this.run.sidebarGift.card].name + '」';
        this.msgT = 3.2;
        this.run.sidebarGift = null;
      }
      P.shareMenu({ title: this.run.char.name + '卡在第 ' + (this.run.floor + 1) + ' 难，你能过去吗？' });
    },
    refresh: function () {
      var run = this.run;
      this.nodes = run.map.nodes;
      this.rows = run.map.rows;
      this.available = run.available || [];

      /* 兜底自愈：若当前节点已无后继（例如打完妖王但奖励流程没推进章节），
         直接推进到下一章，避免玩家在地图页无路可走而卡死 */
      if (!this.available.length) {
        var cur = run.nodeId ? RUN.nodeById(run, run.nodeId) : null;
        if (!cur || !cur.next.length) {
          if (run.act < 3) {
            run.act++;
            RUN.genAct(run);
            this.nodes = run.map.nodes;
            this.rows = run.map.rows;
            this.available = run.available || [];
          } else {
            /* 灵山已到尽头：直接结算通关，绝不留死界面 */
            run.won = true;
            XY.engine.replace(XY.scenes.over, { run: run, stats: {}, won: true });
            return;
          }
        }
      }

      /* 竖向铺满：第 0 行在底部，妖王在顶部 */
      this.topY = D.L.safeTop + 104;
      this.bottomY = D.H - 168;
      this.rowStep = this.rows > 1 ? (this.bottomY - this.topY) / (this.rows - 1) : 0;
      this.scroll = 0;
      this.scrollTarget = 0;
    },
    nodePos: function (n) {
      var slotX = [D.W * 0.22, D.W * 0.5, D.W * 0.78];
      return {
        x: slotX[n.slot] !== undefined ? slotX[n.slot] : D.W * 0.5,
        y: this.bottomY - n.row * this.rowStep
      };
    },
    update: function (dt) {
      this.t += dt;
      if (this.actBanner > 0) this.actBanner = Math.max(0, this.actBanner - dt * 0.7);
      if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 3);
      if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.msg = null; }
    },
    render: function () {
      var run = this.run, t = this.t;
      var act = RUN.ACTS[run.map.act] || RUN.FINAL;

      /* 背景：优先渲染古宣纸水墨舆图，并叠加章节氛围晕染 */
      var mapImg = XY.assets && XY.assets.get('bg_map');
      if (mapImg && D.imageCover(mapImg, 0, 0, D.W, D.H)) {
        var tint = D.ctx.createLinearGradient(0, 0, 0, D.H);
        tint.addColorStop(0, 'rgba(12,10,8,0.45)');
        tint.addColorStop(0.5, 'rgba(14,11,8,0.34)');
        tint.addColorStop(1, 'rgba(8,6,6,0.62)');
        D.ctx.fillStyle = tint;
        D.ctx.fillRect(0, 0, D.W, D.H);
        D.ctx.save();
        D.ctx.globalAlpha = 0.14;
        var ag = D.ctx.createRadialGradient(D.W / 2, D.H * 0.18, 20, D.W / 2, D.H * 0.18, 420);
        ag.addColorStop(0, act.color);
        ag.addColorStop(1, 'rgba(0,0,0,0)');
        D.ctx.fillStyle = ag;
        D.ctx.fillRect(0, 0, D.W, D.H);
        D.ctx.restore();
      } else {
        var g = D.ctx.createLinearGradient(0, 0, 0, D.H);
        g.addColorStop(0, act.bg[0]);
        g.addColorStop(1, act.bg[1]);
        D.ctx.fillStyle = g;
        D.ctx.fillRect(0, 0, D.W, D.H);

        D.ctx.save();
        D.ctx.globalAlpha = 0.5;
        D.mountains(D.H * 0.55, 'rgba(0,0,0,0.35)', 70, run.map.act * 2.1, 4);
        D.mountains(D.H * 0.72, 'rgba(0,0,0,0.45)', 50, run.map.act * 1.3 + 1, 5);
        D.ctx.restore();
      }

      /* 路径 */
      this.renderPaths();
      /* 节点 */
      this.renderNodes();

      /* 顶部条 */
      this.renderHud();

      /* 底部 */
      this.renderBottom();

      /* 章节横幅 */
      if (this.actBanner > 0) {
        var a = Math.min(1, this.actBanner * 2.2);
        D.ctx.save();
        D.ctx.globalAlpha = a;
        var by = D.H * 0.34;
        D.ctx.fillStyle = 'rgba(0,0,0,0.55)';
        D.ctx.fillRect(0, by - 70, D.W, 150);
        D.text(act.name, D.W / 2, by + 6, { size: 64, color: UI.C.goldLight, align: 'center', weight: 'bold' });
        D.text(act.sub, D.W / 2, by + 48, { size: 22, color: 'rgba(246,239,227,0.6)', align: 'center' });
        D.ctx.restore();
      }

      if (this.showDeck) this.renderDeck();

      if (this.msg) {
        var ma = Math.min(1, this.msgT);
        D.ctx.save();
        D.ctx.globalAlpha = ma;
        var mw = Math.min(D.W - 60, D.measure(this.msg, 18, 'bold') + 40);
        D.panel(D.W / 2 - mw / 2, D.L.safeTop + 108, mw, 52, {
          fill: 'rgba(10,8,16,0.92)', stroke: 'rgba(232,194,74,0.55)', r: 26
        });
        D.text(this.msg, D.W / 2, D.L.safeTop + 134, {
          size: 18, color: '#ffe9a8', align: 'center', baseline: 'middle', weight: 'bold', maxWidth: mw - 30
        });
        D.ctx.restore();
      }
    },

    renderPaths: function () {
      var c = D.ctx, self = this;
      var byId = {};
      for (var i = 0; i < this.nodes.length; i++) byId[this.nodes[i].id] = this.nodes[i];
      c.save();
      for (var j = 0; j < this.nodes.length; j++) {
        var n = this.nodes[j];
        var a = this.nodePos(n);
        for (var k = 0; k < n.next.length; k++) {
          var m = byId[n.next[k]];
          if (!m) continue;
          var b = this.nodePos(m);
          var isActive = this.run.available.indexOf(m.id) >= 0 && this.run.nodeId === n.id;
          var passed = this.run.visited.indexOf(n.id) >= 0 && this.run.visited.indexOf(m.id) >= 0;
          /* 虚线路径 */
          c.beginPath();
          var mx = (a.x + b.x) / 2;
          c.moveTo(a.x, a.y);
          c.quadraticCurveTo(mx + (b.x - a.x) * 0.1, (a.y + b.y) / 2, b.x, b.y);
          c.setLineDash([7, 9]);
          c.lineDashOffset = -this.t * 22;
          c.lineWidth = passed ? 3.5 : 2.5;
          c.strokeStyle = passed ? 'rgba(232,194,74,0.55)' : isActive ? 'rgba(255,233,168,0.55)' : 'rgba(255,255,255,0.12)';
          c.stroke();
        }
      }
      c.restore();
    },

    renderNodes: function () {
      var run = this.run, t = this.t, self = this;
      for (var i = 0; i < this.nodes.length; i++) {
        var n = this.nodes[i];
        var p = this.nodePos(n);
        if (p.y < -80 || p.y > D.H + 80) continue;
        var st = NODE_STYLE[n.type] || NODE_STYLE.battle;
        var isAvail = run.available.indexOf(n.id) >= 0;
        var isVisited = run.visited.indexOf(n.id) >= 0;
        var isCurrent = run.nodeId === n.id;
        var r = isAvail ? 36 : 30;

        var c = D.ctx;
        c.save();
        if (isAvail) {
          var pulse = 0.5 + 0.5 * Math.sin(t * 3 + i);
          c.beginPath();
          c.arc(p.x, p.y, r + 10 + pulse * 6, 0, Math.PI * 2);
          c.fillStyle = 'rgba(255,233,168,' + (0.06 + pulse * 0.07) + ')';
          c.fill();
        }

        /* 古铜/朱砂印章底圆 */
        var g = c.createRadialGradient(p.x - r * 0.25, p.y - r * 0.35, r * 0.15, p.x, p.y, r);
        if (isVisited && !isCurrent) {
          g.addColorStop(0, 'rgba(80,76,84,0.85)');
          g.addColorStop(1, 'rgba(34,30,38,0.92)');
        } else {
          g.addColorStop(0, D.shade(st.color, 0.15));
          g.addColorStop(1, D.shade(st.color, -0.50));
        }
        c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2);
        c.fillStyle = g; c.fill();
        c.lineWidth = isAvail ? 3.5 : 2;
        c.strokeStyle = isAvail ? '#ffe9a8' : isCurrent ? '#fff' : 'rgba(232,194,74,0.38)';
        c.stroke();
        /* 内圈金线印章感 */
        c.beginPath(); c.arc(p.x, p.y, r - 4, 0, Math.PI * 2);
        c.lineWidth = 1;
        c.strokeStyle = isAvail ? 'rgba(255,233,168,0.55)' : 'rgba(255,232,180,0.18)';
        c.stroke();

        /* 图标字 */
        c.globalAlpha = isVisited && !isCurrent ? 0.45 : 1;
        D.text(st.icon, p.x, p.y + 1, { size: r * 0.95, color: '#fff', align: 'center', baseline: 'middle', weight: 'bold' });
        c.globalAlpha = 1;

        /* 当前标记 */
        if (isCurrent) {
          D.ctx.save();
          D.ctx.globalAlpha = 0.9;
          D.circle(p.x, p.y - r - 18, 7, '#ffe9a8');
          D.ctx.restore();
        }
        /* 通关标记 */
        if (isVisited && !isCurrent) {
          D.text('✓', p.x + r * 0.75, p.y - r * 0.7, { size: 22, color: '#8ef0a8', align: 'center', weight: 'bold' });
        }
        c.restore();

        if (isAvail) {
          UI.hit(p.x - r - 8, p.y - r - 8, (r + 8) * 2, (r + 8) * 2, {
            onClick: (function (node) { return function () { self.enterNode(node); }; })(n)
          });
        }
      }
    },

    renderHud: function () {
      var run = this.run;
      var y = D.L.safeTop;
      var c = D.ctx;
      c.save();
      var g = c.createLinearGradient(0, 0, 0, y + 110);
      g.addColorStop(0, 'rgba(8,6,14,0.96)');
      g.addColorStop(1, 'rgba(8,6,14,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, D.W, y + 110);
      c.restore();

      /* 头像（裁剪成正圆，展示清晰头肩） */
      var ar = 30, ax = 20 + ar, ay = y + 10 + ar;
      c.save();
      c.beginPath(); c.arc(ax, ay, ar, 0, Math.PI * 2);
      c.fillStyle = '#1a1424'; c.fill();
      c.clip();
      var hasSp = !!(XY.assets && XY.assets.get(XY.assets.charKey(run.char.art)));
      var chH = hasSp ? ar * 4.2 : ar * 3.5;
      D.character(run.char.art, ax, ay + (hasSp ? chH * 0.72 : chH * 0.78), chH, { idle: true, t: this.t, spriteScale: 1.0, shadow: false });
      c.restore();
      c.beginPath(); c.arc(ax, ay, ar, 0, Math.PI * 2);
      c.strokeStyle = run.char.color; c.lineWidth = 2.5; c.stroke();

      /* 血量 */
      var hpX = ax + ar + 14, hpW = 196;
      D.text(run.char.name, hpX, y + 22, { size: 18, color: UI.C.goldLight, weight: 'bold' });
      D.bar(hpX, y + 30, hpW, 16, run.hp / run.maxHp, { grad: ['#e8705c', '#a8322a'], bg: 'rgba(0,0,0,0.62)' });
      D.text(run.hp + '/' + run.maxHp, hpX + hpW / 2, y + 39, { size: 13, color: '#fff', align: 'center', baseline: 'middle', weight: 'bold' });

      /* 铜钱 */
      var gx = D.W - 24;
      var goldTxt = D.measure(String(run.gold), 24, 'bold');
      D.text(String(run.gold), gx, y + 34, { size: 24, color: '#ffe9a8', align: 'right', weight: 'bold' });
      D.circle(gx - goldTxt - 20, y + 26, 12, '#e8c24a');
      D.text('铜', gx - goldTxt - 20, y + 27, { size: 14, color: '#2a1c08', align: 'center', baseline: 'middle', weight: 'bold' });

      /* 层数 */
      D.text('第 ' + U.cn(Math.max(1, run.floor)) + ' 难 · ' + (RUN.ACTS[run.map.act] || RUN.FINAL).name,
        hpX, y + 74, { size: 17, color: 'rgba(255,255,255,0.42)' });

      /* 牌库 / 法宝按钮 */
      UI.stable('map_deck', {
        x: D.W - 172, y: y + 58, w: 74, h: 38, label: '牌库', style: 'ghost', size: 18,
        onClick: function () { this.showDeck = true; }.bind(this)
      });
      UI.stable('map_relic', {
        x: D.W - 92, y: y + 58, w: 74, h: 38, label: '法宝', style: 'ghost', size: 18,
        onClick: function () { this.showRelic = true; }.bind(this)
      });
      if (this.showRelic) this.renderRelicList();
    },

    renderBottom: function () {
      var y = D.H - 148;
      D.ctx.save();
      var g = D.ctx.createLinearGradient(0, y, 0, D.H);
      g.addColorStop(0, 'rgba(8,6,14,0)');
      g.addColorStop(0.4, 'rgba(8,6,14,0.92)');
      g.addColorStop(1, 'rgba(8,6,14,0.98)');
      D.ctx.fillStyle = g;
      D.ctx.fillRect(0, y, D.W, 160);
      D.ctx.restore();

      var availCount = this.run.available.length;
      D.text(availCount ? '点击发亮的路径继续西行' : '西行暂歇',
        D.W / 2, D.H - 44, { size: 20, color: 'rgba(246,239,227,0.45)', align: 'center' });

      UI.stable('map_quit', {
        x: 20, y: D.H - 86, w: 92, h: 40, label: '放弃', style: 'ghost', size: 17,
        onClick: function () { this.confirmQuit = true; }.bind(this)
      });

      if (this.confirmQuit) {
        UI.scrim(0.8);
        var bw = D.W - 120;
        D.panel(60, D.H * 0.36, bw, 300, { grad: ['#241d34', '#140f20'], stroke: 'rgba(232,194,74,0.4)' });
        D.text('放弃这一世？', D.W / 2, D.H * 0.36 + 66, { size: 34, color: UI.C.goldLight, align: 'center', weight: 'bold' });
        D.text('本轮进度将全部失去', D.W / 2, D.H * 0.36 + 108, { size: 20, color: 'rgba(246,239,227,0.5)', align: 'center' });
        UI.stable('quit_yes', {
          x: 90, y: D.H * 0.36 + 150, w: 240, h: 68, label: '放弃', style: 'danger', size: 26,
          onClick: function () {
            this.confirmQuit = false;
            XY.engine.replace(XY.scenes.select);
          }.bind(this)
        });
        UI.stable('quit_no', {
          x: D.W - 330, y: D.H * 0.36 + 150, w: 240, h: 68, label: '继续', style: 'ghost', size: 26,
          onClick: function () { this.confirmQuit = false; }.bind(this)
        });
      }
    },

    renderDeck: function () {
      UI.scrim(0.92);
      var run = this.run;
      D.text('牌 库  (' + run.deck.length + ')', D.W / 2, D.L.safeTop + 60, { size: 38, color: UI.C.goldLight, align: 'center', weight: 'bold' });

      /* 按名称分组 */
      var counts = {};
      var order = [];
      for (var i = 0; i < run.deck.length; i++) {
        var key = run.deck[i].id + (run.deck[i].up ? '+' : '');
        if (!counts[key]) { counts[key] = { card: run.deck[i], n: 0 }; order.push(key); }
        counts[key].n++;
      }
      var cw = 168, chh = 230, gap = 12;
      var perRow = 4;
      var startX = (D.W - (perRow * cw + (perRow - 1) * gap)) / 2;
      var top = D.L.safeTop + 100;
      for (var j = 0; j < order.length; j++) {
        var it = counts[order[j]];
        var col = j % perRow, row = Math.floor(j / perRow);
        var x = startX + col * (cw + gap);
        var y = top + row * (chh + 20);
        if (y > D.H - 120) break;
        XY.cardview.draw(it.card, x, y, cw, chh, { showCost: true });
        if (it.n > 1) {
          D.circle(x + cw - 12, y + 12, 16, 'rgba(0,0,0,0.8)', 'rgba(255,255,255,0.4)', 1.5);
          D.text('x' + it.n, x + cw - 12, y + 13, { size: 15, color: '#fff', align: 'center', baseline: 'middle', weight: 'bold' });
        }
      }
      UI.stable('deck_close', {
        x: D.W / 2 - 110, y: D.H - 100, w: 220, h: 68, label: '关闭', style: 'ghost', size: 28,
        onClick: function () { this.showDeck = false; }.bind(this)
      });
    },

    renderRelicList: function () {
      UI.scrim(0.92);
      var run = this.run;
      D.text('法 宝  (' + run.relics.length + ')', D.W / 2, D.L.safeTop + 60, { size: 38, color: UI.C.goldLight, align: 'center', weight: 'bold' });
      var top = D.L.safeTop + 100;
      for (var i = 0; i < run.relics.length; i++) {
        var d = XY.relics.get(run.relics[i]);
        var y = top + i * 108;
        if (y > D.H - 140) break;
        D.panel(28, y, D.W - 56, 96, { grad: ['rgba(40,32,54,0.95)', 'rgba(22,16,32,0.95)'], stroke: 'rgba(232,194,74,0.3)' });
        D.circle(76, y + 48, 28, 'rgba(232,194,74,0.15)', 'rgba(232,194,74,0.6)', 2);
        D.text(d.art, 76, y + 49, { size: 26, color: UI.C.gold, align: 'center', baseline: 'middle', weight: 'bold' });
        D.text(d.name, 120, y + 36, { size: 24, color: UI.C.goldLight, weight: 'bold' });
        D.text(d.desc, 120, y + 66, { size: 17, color: 'rgba(246,239,227,0.65)', maxWidth: D.W - 180 });
      }
      UI.stable('relic_close', {
        x: D.W / 2 - 110, y: D.H - 100, w: 220, h: 68, label: '关闭', style: 'ghost', size: 28,
        onClick: function () { this.showRelic = false; }.bind(this)
      });
    },

    onTap: function (x, y, reg) {
      if (reg) return;
      if (this.showDeck) { this.showDeck = false; return; }
      if (this.showRelic) { this.showRelic = false; return; }
      if (this.confirmQuit) { this.confirmQuit = false; return; }
    },

    onDown: function (x, y, reg) {},
    onMove: function (x, y) {},

    enterNode: function (n) {
      var run = this.run;
      XY.audio.sfx('tap');
      var entered = RUN.enterNode(run, n.id);
      if (!entered) return;
      var self = this;
      if (n.type === 'battle' || n.type === 'elite' || n.type === 'boss' || n.type === 'final') {
        var enc = XY.enemies.encounterById(n.enc);
        XY.engine.replace(XY.scenes.battle, {
          run: run, enc: enc, node: n,
          kind: n.type, back: 'map'
        });
      } else if (n.type === 'event') {
        XY.engine.replace(XY.scenes.event, { run: run, eventId: n.event, node: n });
      } else if (n.type === 'shop') {
        XY.engine.replace(XY.scenes.shop, { run: run, node: n });
      } else if (n.type === 'rest') {
        XY.engine.replace(XY.scenes.rest, { run: run, node: n });
      }
    }
  };
})();
