/* 场景：战后奖励 / 商店 / 休整 / 奇遇 / 结算 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util, D = XY.draw, UI = XY.ui, C = XY.cards, T = XY.tween, P = XY.platform, KW = XY.keywords;
  var RUN = XY.run, R = XY.relics, EV = XY.events, CV = XY.cardview;

  XY.scenes = XY.scenes || {};

  /* ======================= 奖励 ======================= */
  XY.scenes.reward = {
    enter: function (p) {
      this.run = p.run;
      this.kind = p.kind;
      this.node = p.node;
      this.enc = p.enc;
      this.stats = p.stats || {};
      this.t = 0;
      this.step = 0;             // 0 金钱, 1 选卡, 2 完成
      this.gold = RUN.goldReward(this.run, this.kind, this.run.rng);
      this.run.gold += this.gold;
      this.heal = p.heal || 0;
      this.choices = RUN.cardChoices(this.run, this.run.rng, 3, this.kind === 'boss' ? 1.2 : this.kind === 'elite' ? 0.6 : 0);
      this.picked = -1;
      this.relicOffer = null;
      if (this.kind === 'boss' || this.kind === 'final') {
        this.relicOffer = this.run.rng.pick(R.bossPool());
      }
      this.skipped = false;
      XY.audio.sfx('coin');
    },
    update: function (dt) { this.t += dt; },
    render: function () {
      var t = this.t;
      var rbg = XY.assets && XY.assets.get('bg_map');
      if (rbg && D.imageCover(rbg, 0, 0, D.W, D.H)) {
        D.ctx.fillStyle = 'rgba(12,9,18,0.80)';
        D.ctx.fillRect(0, 0, D.W, D.H);
      } else {
        D.bgGradient('#1d1828', '#08060e');
      }
      var c = D.ctx;
      c.save();
      c.globalAlpha = 0.18 + Math.sin(t * 1.4) * 0.05;
      var g = c.createRadialGradient(D.W / 2, D.H * 0.28, 20, D.W / 2, D.H * 0.28, 380);
      g.addColorStop(0, '#e8c24a');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, D.W, D.H);
      c.restore();

      /* ---- 垂直居中整块内容 ---- */
      var hasRelic = !!this.relicOffer && this.kind !== 'final';
      var cw = 196, chh = 268, gap = 16;
      var showCards = this.kind !== 'final';
      var blockH = 100 + 100 + (hasRelic ? 120 : 0) + (showCards ? (72 + chh + 112) : 0);
      var startY = Math.max(D.L.safeTop + 12, (D.H - blockH) * 0.32);
      var titleY = startY + 44;

      D.text(this.kind === 'boss' ? '降 妖 成 功' : '战 斗 胜 利', D.W / 2, titleY, {
        size: 44, color: UI.C.goldLight, align: 'center', weight: 'bold', shadow: 'rgba(255,200,80,0.5)', shadowBlur: 18
      });
      D.text('第 ' + U.cn(Math.max(1, this.run.floor)) + ' 难', D.W / 2, titleY + 36, {
        size: 20, color: 'rgba(246,239,227,0.45)', align: 'center'
      });

      /* 战果摘要 */
      var sy = startY + 100;
      var items = [
        { text: '+' + this.gold + ' 铜钱', col: '#e8c24a' },
        { text: (this.stats.dmgDealt || 0) + ' 伤害', col: '#e8705c' },
        { text: (this.heal > 0 ? '+' + this.heal : '0') + ' 生命', col: '#68e08a' }
      ];
      var iw = (D.W - 60) / 3;
      for (var i = 0; i < items.length; i++) {
        var x = 30 + i * iw;
        D.panel(x + 6, sy, iw - 12, 76, {
          grad: ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0.02)'], stroke: 'rgba(255,255,255,0.10)', r: 14
        });
        D.text(items[i].text, x + iw / 2, sy + 46, { size: 21, color: items[i].col, align: 'center', weight: 'bold' });
      }
      sy += 100;

      /* 法宝 */
      if (hasRelic) {
        var rd = R.get(this.relicOffer);
        D.panel(30, sy, D.W - 60, 96, {
          grad: ['rgba(232,194,74,0.24)', 'rgba(120,80,20,0.10)'], stroke: 'rgba(232,194,74,0.55)', lw: 2.5, r: 16
        });
        D.circle(76, sy + 48, 27, 'rgba(232,194,74,0.20)', 'rgba(232,194,74,0.8)', 2);
        D.text(rd.art, 76, sy + 49, { size: 25, color: UI.C.gold, align: 'center', baseline: 'middle', weight: 'bold' });
        D.text(rd.name, 116, sy + 34, { size: 23, color: UI.C.goldLight, weight: 'bold' });
        D.text(rd.desc, 116, sy + 66, { size: 15, color: 'rgba(246,239,227,0.62)', maxWidth: D.W - 250 });
        if (!this.relicTaken) {
          UI.stable('rw_relic', {
            x: D.W - 146, y: sy + 24, w: 104, h: 48, label: '领取', style: 'gold', size: 21,
            onClick: function () {
              if (this.relicTaken) return;
              RUN.addRelic(this.run, this.relicOffer);
              this.relicTaken = true;
              XY.audio.sfx('levelup');
            }.bind(this)
          });
        } else {
          D.text('已领取', D.W - 94, sy + 54, { size: 19, color: '#8ef0a8', align: 'center', weight: 'bold' });
        }
        sy += 116;
      }

      if (this.kind === 'final') { this.renderFinal(); return; }

      /* 选牌 */
      D.text('选 取 一 张 卡 牌', D.W / 2, sy + 26, { size: 23, color: 'rgba(246,239,227,0.62)', align: 'center' });
      var totalW = 3 * cw + 2 * gap;
      var sx = (D.W - totalW) / 2;
      var top = sy + 46;
      for (var j = 0; j < this.choices.length; j++) {
        var x2 = sx + j * (cw + gap);
        var isPicked = this.picked === j;
        var dd = C.DB[this.choices[j]];
        var bob = Math.sin(t * 2 + j * 1.2) * 3;
        CV.draw({ id: this.choices[j], up: 0 }, x2, top + bob, cw, chh, {
          glow: isPicked ? 26 : (dd.rarity === 'rare' ? 14 : false),
          disabled: this.picked >= 0 && !isPicked,
          alpha: this.picked >= 0 && !isPicked ? 0.4 : 1
        });
        if (isPicked) {
          D.text('已选择', x2 + cw / 2, top + chh + 6, {
            size: 17, color: '#8ef0a8', align: 'center', weight: 'bold'
          });
        }
        if (this.picked < 0) {
          UI.hit(x2, top + bob, cw, chh, {
            onClick: (function (idx) { return function () { this.pickCard(idx); }; })(j).bind(this)
          });
        }
      }

      /* 底部按钮 */
      var btnY = top + chh + 40;
      if (this.picked < 0 && !this.skipped) {
        UI.stable('rw_skip', {
          x: D.W / 2 - 150, y: btnY, w: 300, h: 68, label: '跳过（+20 铜钱）', style: 'ghost', size: 23,
          onClick: function () { this.skip(); }.bind(this)
        });
      } else {
        UI.stable('rw_next', {
          x: D.W / 2 - 160, y: btnY, w: 320, h: 72, label: '继续西行', style: 'gold', size: 28,
          onClick: function () { this.next(); }.bind(this)
        });
      }
    },
    renderFinal: function () {
      UI.stable('rw_final', {
        x: D.W / 2 - 160, y: D.H - 130, w: 320, h: 76, label: '抵 达 灵 山', style: 'gold', size: 30,
        onClick: function () { this.next(); }.bind(this)
      });
    },
    pickCard: function (idx) {
      if (this.picked >= 0) return;
      this.picked = idx;
      RUN.addCard(this.run, this.choices[idx], 0);
      XY.audio.sfx('coin');
    },
    skip: function () {
      if (this.skipped) return;
      this.skipped = true;
      this.run.gold += 20;
      XY.audio.sfx('coin');
    },
    next: function () {
      var run = this.run;
      if (this.kind === 'final') {
        run.won = true;
        XY.engine.replace(XY.scenes.over, { run: run, stats: this.stats, won: true });
        return;
      }
      var wasBoss = this.kind === 'boss';
      RUN.finishNode(run);
      if (wasBoss) {
        /* 0 白虎岭 → 1 火云洞 → 2 火焰山 → 3 灵山（终局，3 层短章） */
        run.act++;
        RUN.genAct(run);
        XY.engine.replace(XY.scenes.map, { run: run, fresh: true, showAct: true });
        return;
      }
      XY.engine.replace(XY.scenes.map, { run: run });
    }
  };

  /* ======================= 商店 ======================= */
  XY.scenes.shop = {
    enter: function (p) {
      this.run = p.run;
      this.node = p.node;
      if (!this.node.shop) this.node.shop = RUN.genShop(this.run, this.run.rng);
      this.shop = this.node.shop;
      this.t = 0;
      this.msg = null;
      this.msgT = 0;
      this.tab = 0;
    },
    update: function (dt) {
      this.t += dt;
      if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.msg = null; }
    },
    toast: function (s) { this.msg = s; this.msgT = 1.6; },
    render: function () {
      var run = this.run;
      var sbg = XY.assets && XY.assets.get('bg_map');
      if (sbg && D.imageCover(sbg, 0, 0, D.W, D.H)) {
        D.ctx.fillStyle = 'rgba(14,10,20,0.82)';
        D.ctx.fillRect(0, 0, D.W, D.H);
      } else {
        D.bgGradient('#241c2e', '#0b0812');
      }
      var c = D.ctx;
      /* 顶部装饰：不放灯笼，避免和铜钱打架 */
      c.save();
      c.strokeStyle = 'rgba(232,194,74,0.22)';
      c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(0, D.L.safeTop + 4); c.lineTo(D.W, D.L.safeTop + 4); c.stroke();
      c.restore();

      D.text('八 卦 小 铺', D.W / 2, D.L.safeTop + 74, { size: 38, color: UI.C.goldLight, align: 'center', weight: 'bold' });
      D.text('货卖有缘人', D.W / 2, D.L.safeTop + 106, { size: 18, color: 'rgba(246,239,227,0.42)', align: 'center' });

      /* 铜钱（右上，右对齐避免压标题） */
      var goldTxt = String(run.gold);
      var gw = D.measure(goldTxt, 24, 'bold');
      D.text(goldTxt, D.W - 20, D.L.safeTop + 40, { size: 24, color: '#ffe9a8', align: 'right', weight: 'bold' });
      D.circle(D.W - 20 - gw - 18, D.L.safeTop + 32, 12, '#e8c24a');
      D.text('铜', D.W - 20 - gw - 18, D.L.safeTop + 33, { size: 14, color: '#2a1c08', align: 'center', baseline: 'middle', weight: 'bold' });

      var y = D.L.safeTop + 142;
      /* 卡牌 */
      D.text('卡牌', 36, y, { size: 20, color: 'rgba(246,239,227,0.50)' });
      y += 20;
      var cw = 158, chh = 216, gap = 12;
      var perRow = 3;
      var sx = (D.W - (perRow * cw + (perRow - 1) * gap)) / 2;
      var rowStep = chh + 70;
      for (var j = 0; j < this.shop.cards.length; j++) {
        var it = this.shop.cards[j];
        var col = j % perRow, row = Math.floor(j / perRow);
        var x = sx + col * (cw + gap);
        var yy = y + row * rowStep;
        var can = run.gold >= it.price && !it.bought;
        CV.draw({ id: it.id, up: 0 }, x, yy, cw, chh, { disabled: it.bought, alpha: it.bought ? 0.35 : 1 });
        if (it.bought) {
          D.text('已售', x + cw / 2, yy + chh / 2, {
            size: 22, color: 'rgba(255,255,255,0.55)', align: 'center', baseline: 'middle', weight: 'bold'
          });
        } else {
          this.priceTag(x + cw / 2, yy + chh + 12, it.price, can);
          UI.hit(x, yy, cw, chh + 50, {
            onClick: (function (idx) { return function () { this.buyCard(idx); }; }).call(this, j)
          });
        }
      }
      y += Math.ceil(this.shop.cards.length / perRow) * rowStep + 10;

      /* 法宝 */
      D.text('法宝', 36, y, { size: 20, color: 'rgba(246,239,227,0.50)' });
      y += 22;
      for (var k = 0; k < this.shop.relics.length; k++) {
        var rc = this.shop.relics[k];
        if (rc.bought) continue;
        var rd = R.get(rc.id);
        var ry = y + k * 96;
        D.panel(26, ry, D.W - 52, 86, {
          grad: ['rgba(60,44,80,0.9)', 'rgba(28,20,40,0.9)'], stroke: 'rgba(232,194,74,0.3)', r: 14
        });
        D.circle(68, ry + 43, 24, 'rgba(232,194,74,0.14)', 'rgba(232,194,74,0.55)', 2);
        D.text(rd.art, 68, ry + 44, { size: 22, color: UI.C.gold, align: 'center', baseline: 'middle', weight: 'bold' });
        D.text(rd.name, 102, ry + 32, { size: 21, color: UI.C.goldLight, weight: 'bold' });
        D.text(rd.desc, 102, ry + 60, { size: 15, color: 'rgba(246,239,227,0.6)', maxWidth: D.W - 236 });
        var canR = run.gold >= rc.price;
        this.priceTag(D.W - 78, ry + 26, rc.price, canR);
        UI.hit(26, ry, D.W - 52, 86, {
          onClick: (function (idx) { return function () { this.buyRelic(idx); }; }).call(this, k)
        });
      }
      y += this.shop.relics.length * 96 + 8;

      /* 移除牌 */
      if (!this.shop.removeUsed && y < D.H - 190) {
        var rp = this.shop.removePrice;
        var canRm = this.run.gold >= rp;
        UI.stable('shop_remove', {
          x: 40, y: y, w: D.W - 80, h: 76,
          label: '焚香净手 · 移除一张牌  (' + rp + ' 铜)',
          style: canRm ? 'jade' : 'ghost', size: 24, disabled: !canRm,
          onClick: function () { this.startRemove(); }.bind(this)
        });
      }

      /* 离开 */
      UI.stable('shop_leave', {
        x: D.W / 2 - 160, y: D.H - 96, w: 320, h: 70, label: '离开小铺', style: 'ghost', size: 28,
        onClick: function () { this.leave(); }.bind(this)
      });

      if (this.msg) {
        D.ctx.save();
        D.ctx.globalAlpha = Math.min(1, this.msgT * 2);
        D.panel(D.W / 2 - 160, D.H * 0.44, 320, 66, { fill: 'rgba(0,0,0,0.85)', stroke: 'rgba(255,255,255,0.2)' });
        D.text(this.msg, D.W / 2, D.H * 0.44 + 34, { size: 22, color: '#ffd166', align: 'center', baseline: 'middle', weight: 'bold' });
        D.ctx.restore();
      }

      if (this.removing) this.renderRemove();
    },
    priceTag: function (cx, y, price, can) {
      var w = 96, h = 34;
      D.panel(cx - w / 2, y, w, h, {
        fill: can ? 'rgba(232,194,74,0.18)' : 'rgba(120,40,40,0.35)',
        stroke: can ? 'rgba(232,194,74,0.6)' : 'rgba(200,80,80,0.5)', r: 17
      });
      D.text(price + ' 铜', cx, y + h / 2 + 1, {
        size: 19, color: can ? '#ffe9a8' : '#e08a8a', align: 'center', baseline: 'middle', weight: 'bold'
      });
    },
    buyCard: function (idx) {
      var it = this.shop.cards[idx];
      if (!it || it.bought) return;
      if (this.run.gold < it.price) { XY.audio.sfx('error'); this.toast('铜钱不够'); return; }
      this.run.gold -= it.price;
      it.bought = true;
      RUN.addCard(this.run, it.id, 0);
      XY.audio.sfx('coin');
      this.toast('得到「' + C.DB[it.id].name + '」');
    },
    buyRelic: function (idx) {
      var it = this.shop.relics[idx];
      if (!it || it.bought) return;
      if (this.run.gold < it.price) { XY.audio.sfx('error'); this.toast('铜钱不够'); return; }
      this.run.gold -= it.price;
      it.bought = true;
      RUN.addRelic(this.run, it.id);
      XY.audio.sfx('levelup');
      this.toast('得到法宝「' + R.get(it.id).name + '」');
    },
    startRemove: function () {
      if (this.run.gold < this.shop.removePrice) { this.toast('铜钱不够'); return; }
      this.removing = true;
    },
    renderRemove: function () {
      UI.scrim(0.94);
      var run = this.run;
      D.text('选择要移除的牌', D.W / 2, D.L.safeTop + 60, { size: 34, color: UI.C.goldLight, align: 'center', weight: 'bold' });
      var cw = 150, chh = 206, gap = 10, perRow = 4;
      var startX = (D.W - (perRow * cw + (perRow - 1) * gap)) / 2;
      var top = D.L.safeTop + 100;
      for (var j = 0; j < run.deck.length; j++) {
        var col = j % perRow, row = Math.floor(j / perRow);
        var x = startX + col * (cw + gap);
        var y = top + row * (chh + 14);
        if (y > D.H - 130) break;
        CV.draw(run.deck[j], x, y, cw, chh, {});
        UI.hit(x, y, cw, chh, {
          onClick: (function (card) { return function () { this.doRemove(card); }; })(run.deck[j]).bind(this)
        });
      }
      UI.stable('rm_cancel', {
        x: D.W / 2 - 100, y: D.H - 90, w: 200, h: 60, label: '取消', style: 'ghost', size: 26,
        onClick: function () { this.removing = false; }.bind(this)
      });
    },
    doRemove: function (card) {
      if (this.run.gold < this.shop.removePrice) { this.toast('铜钱不够'); return; }
      this.run.gold -= this.shop.removePrice;
      RUN.removeCard(this.run, card.uid);
      this.shop.removeUsed = true;
      this.removing = false;
      XY.audio.sfx('heal');
      this.toast('已移除一张牌');
    },
    leave: function () {
      RUN.finishNode(this.run);
      XY.engine.replace(XY.scenes.map, { run: this.run });
    }
  };

  /* ======================= 休整 ======================= */
  XY.scenes.rest = {
    enter: function (p) {
      this.run = p.run;
      this.node = p.node;
      this.t = 0;
      this.done = false;
      this.result = '';
      this.upgrading = false;
    },
    update: function (dt) { this.t += dt; },
    render: function () {
      var t = this.t;
      var restBg = XY.assets && XY.assets.get('bg_battle_ch1');
      if (restBg && D.imageCover(restBg, 0, 0, D.W, D.H)) {
        D.ctx.fillStyle = 'rgba(8,10,16,0.70)';
        D.ctx.fillRect(0, 0, D.W, D.H);
      } else {
        D.bgGradient('#1a2030', '#070910');
      }
      var c = D.ctx;
      /* 篝火 */
      var fx = D.W / 2, fy = D.H * 0.60;
      c.save();
      var fg = c.createRadialGradient(fx, fy, 10, fx, fy, 330);
      fg.addColorStop(0, 'rgba(255,160,60,0.34)');
      fg.addColorStop(1, 'rgba(255,120,40,0)');
      c.fillStyle = fg;
      c.fillRect(0, 0, D.W, D.H);
      c.restore();

      /* 远山 */
      D.ctx.save();
      D.ctx.globalAlpha = 0.4;
      D.mountains(fy - 60, 'rgba(0,0,0,0.5)', 70, 1.7, 4);
      D.ctx.restore();

      /* 地面 */
      c.save();
      c.globalAlpha = 0.5;
      c.fillStyle = '#0a0c12';
      c.beginPath();
      c.ellipse(fx, fy + 30, D.W * 0.62, 60, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();

      /* 火焰 */
      for (var i = 0; i < 9; i++) {
        var ht = (t * 1.5 + i * 0.24) % 1;
        var hx = fx + Math.sin(t * 3 + i * 2) * (16 - ht * 8);
        var hy = fy - ht * 150;
        var hs = (1 - ht) * 48;
        c.save();
        c.globalAlpha = (1 - ht) * 0.6;
        c.fillStyle = i % 2 ? '#ff9a3c' : '#ffd166';
        c.beginPath();
        c.ellipse(hx, hy, hs * 0.48, hs * 0.92, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      /* 柴堆 */
      c.save();
      c.strokeStyle = '#3a2a1e';
      c.lineWidth = 15;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(fx - 74, fy + 16); c.lineTo(fx + 74, fy - 8); c.stroke();
      c.beginPath(); c.moveTo(fx - 72, fy - 10); c.lineTo(fx + 76, fy + 18); c.stroke();
      c.restore();

      var feetY = fy + 56;
      D.character(this.run.char.art, D.W * 0.22, feetY, 224, { idle: true, t: t });
      D.character(this.run.char.art === 'bajie' ? 'wukong' : 'bajie', D.W * 0.78, feetY, 214, { idle: true, t: t, seed: 2.1 });

      D.text('歇 息', D.W / 2, D.L.safeTop + 88, { size: 46, color: UI.C.goldLight, align: 'center', weight: 'bold' });
      D.text('火光照着西行路', D.W / 2, D.L.safeTop + 124, { size: 20, color: 'rgba(246,239,227,0.42)', align: 'center' });

      /* 生命条 */
      var hbW = 300, hbX = (D.W - hbW) / 2, hbY = D.L.safeTop + 158;
      D.bar(hbX, hbY, hbW, 18, this.run.hp / this.run.maxHp, { grad: ['#e8705c', '#a8322a'] });
      D.text(this.run.hp + ' / ' + this.run.maxHp, D.W / 2, hbY + 9, {
        size: 13, color: '#fff', align: 'center', baseline: 'middle', weight: 'bold'
      });

      if (this.result) {
        D.text(this.result, D.W / 2, hbY + 52, { size: 22, color: '#8ef0a8', align: 'center', weight: 'bold' });
      }

      if (!this.done) {
        var bw = D.W - 140;
        UI.stable('rest_heal', {
          x: 70, y: D.H - 250, w: bw, h: 88, label: '打坐疗伤',
          sub: '回复 ' + Math.round(this.run.maxHp * 0.30) + ' 生命', style: 'jade', size: 30,
          disabled: this.run.hp >= this.run.maxHp,
          onClick: function () { this.heal(); }.bind(this)
        });
        UI.stable('rest_up', {
          x: 70, y: D.H - 146, w: bw, h: 88, label: '参悟经义',
          sub: '升级一张牌', style: 'gold', size: 30,
          disabled: RUN.upgradable(this.run).length === 0,
          onClick: function () { this.upgrading = true; }.bind(this)
        });
      } else {
        UI.stable('rest_go', {
          x: D.W / 2 - 160, y: D.H - 150, w: 320, h: 80, label: '继续赶路', style: 'gold', size: 30,
          onClick: function () { this.leave(); }.bind(this)
        });
      }

      if (this.upgrading) this.renderUpgrade();
    },
    heal: function () {
      var amt = RUN.restHeal(this.run);
      this.result = '回复了 ' + amt + ' 点生命';
      this.done = true;
      XY.audio.sfx('heal');
    },
    renderUpgrade: function () {
      UI.scrim(0.94);
      var run = this.run;
      D.text('选择要升级的牌', D.W / 2, D.L.safeTop + 60, { size: 34, color: UI.C.goldLight, align: 'center', weight: 'bold' });
      var list = RUN.upgradable(run);
      var cw = 150, chh = 206, gap = 10, perRow = 4;
      var startX = (D.W - (perRow * cw + (perRow - 1) * gap)) / 2;
      var top = D.L.safeTop + 100;
      for (var j = 0; j < list.length; j++) {
        var col = j % perRow, row = Math.floor(j / perRow);
        var x = startX + col * (cw + gap);
        var y = top + row * (chh + 14);
        if (y > D.H - 130) break;
        CV.draw(list[j], x, y, cw, chh, { glow: 8 });
        UI.hit(x, y, cw, chh, {
          onClick: (function (card) { return function () { this.doUpgrade(card); }; })(list[j]).bind(this)
        });
      }
      UI.stable('up_cancel', {
        x: D.W / 2 - 100, y: D.H - 90, w: 200, h: 60, label: '取消', style: 'ghost', size: 26,
        onClick: function () { this.upgrading = false; }.bind(this)
      });
    },
    doUpgrade: function (card) {
      RUN.upgradeCard(this.run, card.uid);
      this.upgrading = false;
      this.result = '「' + C.DB[card.id].name + '」已升级';
      this.done = true;
      XY.audio.sfx('levelup');
    },
    leave: function () {
      RUN.finishNode(this.run);
      XY.engine.replace(XY.scenes.map, { run: this.run });
    }
  };

  /* ======================= 奇遇 ======================= */
  XY.scenes.event = {
    enter: function (p) {
      this.run = p.run;
      this.node = p.node;
      this.ev = EV.get(p.eventId);
      this.t = 0;
      this.chosen = -1;
      this.log = null;
      this.done = false;
      this.run.seenEvents.push(p.eventId);
      if (this.run.seenEvents.length > 6) this.run.seenEvents.shift();
      this.removing = false;
      this.pendingRemove = false;
    },
    update: function (dt) { this.t += dt; },
    render: function () {
      var run = this.run, ev = this.ev, t = this.t;
      var ebg = XY.assets && XY.assets.get('bg_battle_ch1');
      if (ebg && D.imageCover(ebg, 0, 0, D.W, D.H)) {
        D.ctx.fillStyle = 'rgba(8,10,14,0.74)';
        D.ctx.fillRect(0, 0, D.W, D.H);
      } else {
        D.bgGradient('#20222c', '#08090f');
      }
      var c = D.ctx;
      c.save();
      c.globalAlpha = 0.22;
      var g = c.createRadialGradient(D.W / 2, D.H * 0.34, 30, D.W / 2, D.H * 0.34, 400);
      g.addColorStop(0, '#5c9f8a');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, D.W, D.H);
      c.restore();
      D.mountains(D.H * 0.72, 'rgba(0,0,0,0.45)', 70, 2.2, 4);

      D.text(ev.title, D.W / 2, D.L.safeTop + 76, { size: 42, color: UI.C.goldLight, align: 'center', weight: 'bold' });
      D.text('奇 遇', D.W / 2, D.L.safeTop + 38, { size: 18, color: 'rgba(92,159,138,0.9)', align: 'center', weight: 'bold' });

      /* 文本区高度按行数自适应 */
      var textLines = XY.cardview.wrapLines(ev.text, D.W - 128, 22, 'normal');
      var panelH = 34 + textLines.length * 34;
      var nOpt = this.done ? 0 : ev.choices.length;

      /* 角色 + 文本 + 选项 作为一组，在标题下方居中 */
      var groupTop = D.L.safeTop + 110;
      var groupH = 270 + 26 + panelH + 30 + (this.done ? 76 : nOpt * 100);
      var avail = D.H - groupTop - 40;
      if (groupH < avail) groupTop += (avail - groupH) * 0.42;

      /* 角色 */
      var artId = ev.art === 'wangmu' ? 'tangseng' : ev.art;
      var feet = groupTop + 270;
      D.shadow(D.W / 2, feet + 6, 110, 0.4);
      D.character(artId, D.W / 2, feet, 264, { idle: true, t: t });

      /* 文本 */
      var py = feet + 26;
      D.panel(36, py, D.W - 72, panelH, {
        grad: ['rgba(28,34,40,0.95)', 'rgba(14,18,22,0.95)'], stroke: 'rgba(92,159,138,0.35)', r: 18
      });
      D.wrap(ev.text, 64, py + 34, D.W - 128, {
        size: 22, color: 'rgba(246,239,227,0.88)', lineHeight: 34
      });

      if (this.log) this.renderResult(py + panelH + 44);

      /* 选项 */
      var optY = py + panelH + 30;
      if (!this.done) {
        for (var i = 0; i < ev.choices.length; i++) {
          var ch = ev.choices[i];
          var can = true;
          if (ch.req && ch.req.gold && run.gold < ch.req.gold) can = false;
          var y = optY + i * 100;
          D.panel(50, y, D.W - 100, 82, {
            grad: can ? ['rgba(46,62,58,0.9)', 'rgba(22,32,30,0.9)'] : ['rgba(40,36,40,0.7)', 'rgba(20,18,22,0.7)'],
            stroke: can ? 'rgba(92,200,160,0.45)' : 'rgba(120,120,120,0.2)'
          });
          D.text(ch.label, 76, y + 34, { size: 26, color: can ? '#e6f6ee' : 'rgba(255,255,255,0.3)', weight: 'bold' });
          D.text(ch.hint, 76, y + 64, { size: 17, color: can ? 'rgba(160,220,200,0.75)' : 'rgba(255,255,255,0.2)' });
          if (can) UI.hit(50, y, D.W - 100, 82, {
            onClick: (function (idx) { return function () { this.choose(idx); }; })(i).bind(this)
          });
        }
      } else {
        UI.stable('ev_go', {
          x: D.W / 2 - 160, y: optY, w: 320, h: 76, label: '继续西行', style: 'gold', size: 28,
          onClick: function () { this.leave(); }.bind(this)
        });
      }

      if (this.removing) this.renderRemove();
    },
    choose: function (idx) {
      var ev = this.ev, ch = ev.choices[idx];
      var run = this.run;
      if (ch.req && ch.req.gold && run.gold < ch.req.gold) { XY.audio.sfx('error'); return; }
      this.chosen = idx;
      XY.audio.sfx('tap');
      var log = RUN.applyEffects(run, ch.effects, run.rng);
      this.log = log;
      this.done = true;

      /* 需要后续交互的效果 */
      for (var i = 0; i < log.length; i++) {
        if (log[i].k === 'remove') { this.removing = true; this.done = true; }
        if (log[i].k === 'fight') {
          var kind = log[i].kind;
          var encs = XY.enemies.encountersFor(run.map.act + 1, kind === 'boss' ? 'boss' : kind === 'elite' ? 'elite' : 'normal');
          if (!encs.length) encs = XY.enemies.encountersFor(1, 'normal');
          var enc = RUN.rng ? null : null;
          var e = encs[0];
          var self = this;
          T.after(0.9, function () {
            XY.engine.replace(XY.scenes.battle, { run: run, enc: e, node: self.node, kind: kind });
          });
        }
      }
    },
    renderResult: function (y0) {
      var y = y0 || (D.H * 0.73);
      var items = [];
      for (var i = 0; i < this.log.length; i++) {
        var l = this.log[i];
        if (l.k === 'heal') items.push('回复 ' + l.n + ' 生命');
        if (l.k === 'hurt') items.push('失去 ' + l.n + ' 生命');
        if (l.k === 'maxhp') items.push('最大生命 ' + (l.n > 0 ? '+' : '') + l.n);
        if (l.k === 'gold') items.push('铜钱 ' + (l.n > 0 ? '+' : '') + l.n);
        if (l.k === 'card') items.push('得到「' + C.DB[l.id].name + '」');
        if (l.k === 'relic') items.push('得到法宝「' + R.get(l.id).name + '」');
        if (l.k === 'curse') items.push('得到心魔「' + C.DB[l.id].name + '」');
        if (l.k === 'healfight') items.push('战后回复 +' + l.n);
        if (l.k === 'fight') items.push('遭遇战斗！');
      }
      for (var j = 0; j < items.length; j++) {
        D.text(items[j], D.W / 2, y + j * 34, { size: 22, color: '#8ef0a8', align: 'center', weight: 'bold' });
      }
    },
    renderRemove: function () {
      UI.scrim(0.94);
      var run = this.run;
      D.text('选择要移除的牌', D.W / 2, D.L.safeTop + 60, { size: 34, color: UI.C.goldLight, align: 'center', weight: 'bold' });
      var cw = 150, chh = 206, gap = 10, perRow = 4;
      var startX = (D.W - (perRow * cw + (perRow - 1) * gap)) / 2;
      var top = D.L.safeTop + 100;
      for (var j = 0; j < run.deck.length; j++) {
        var col = j % perRow, row = Math.floor(j / perRow);
        var x = startX + col * (cw + gap);
        var y = top + row * (chh + 14);
        if (y > D.H - 130) break;
        CV.draw(run.deck[j], x, y, cw, chh, {});
        UI.hit(x, y, cw, chh, {
          onClick: (function (card) { return function () { RUN.removeCard(run, card.uid); this.removing = false; }.bind(this); })(run.deck[j]).bind(this)
        });
      }
      UI.stable('evrm_skip', {
        x: D.W / 2 - 100, y: D.H - 90, w: 200, h: 60, label: '不移除', style: 'ghost', size: 26,
        onClick: function () { this.removing = false; }.bind(this)
      });
    },
    leave: function () {
      if (this.removing) return;
      RUN.finishNode(this.run);
      XY.engine.replace(XY.scenes.map, { run: this.run });
    }
  };

  /* ======================= 复活确认弹层 ======================= */
  XY.scenes.renderReviveModal = function (scene) {
    var prompt = scene.revivePrompt;
    var b = scene.b;
    var G = XY.growth;
    if (!prompt || !prompt.open || !b) return;

    UI.scrim(0.84);
    /* 吞掉底层战场热区，防止误触手牌或按钮 */
    UI.hit(0, 0, D.W, D.H, { cursor: 'default' });

    var pw = D.W - 84;
    var hasMsg = !!prompt.msg;
    var ph = hasMsg ? 520 : 464;
    var px = (D.W - pw) / 2;
    var py = Math.max(D.L.safeTop + 80, (D.H - ph) * 0.44);

    D.panel(px, py, pw, ph, {
      grad: ['#2a1c28', '#140d18'],
      stroke: 'rgba(232,194,74,0.58)',
      lw: 2.5,
      r: 22
    });

    D.text('身 陨 西 行', D.W / 2, py + 62, {
      size: 42, color: UI.C.goldLight, align: 'center', weight: 'bold',
      shadow: 'rgba(232,194,74,0.35)', shadowBlur: 14
    });
    D.text('尚有一缕还魂生机，可继续本场战斗', D.W / 2, py + 104, {
      size: 20, color: 'rgba(246,239,227,0.68)', align: 'center'
    });

    var healHp = G ? G.reviveHp(b.player.maxHp) : Math.min(b.player.maxHp, Math.ceil(b.player.maxHp * 0.30));
    D.panel(px + 28, py + 132, pw - 56, 108, {
      fill: 'rgba(255,255,255,0.05)',
      stroke: 'rgba(232,194,74,0.22)',
      r: 14
    });
    D.text('回复 ' + healHp + ' 点生命（30%）· 真气回满', D.W / 2, py + 170, {
      size: 21, color: '#8ef0a8', align: 'center', weight: 'bold'
    });
    D.text('重抽 5 张手牌 · 格挡清零 · 敌方状态保留', D.W / 2, py + 208, {
      size: 18, color: 'rgba(246,239,227,0.72)', align: 'center'
    });

    var btnY = py + 266;
    if (hasMsg) {
      D.panel(px + 28, py + 254, pw - 56, 50, {
        fill: 'rgba(201,79,58,0.24)',
        stroke: 'rgba(232,112,92,0.58)',
        r: 10
      });
      D.text(prompt.msg, D.W / 2, py + 280, {
        size: 18, color: '#ffd166', align: 'center', baseline: 'middle', weight: 'bold', maxWidth: pw - 76
      });
      btnY = py + 322;
    }

    UI.stable('revive_watch', {
      x: px + 36, y: btnY, w: pw - 72, h: 86,
      label: prompt.busy ? '广告加载中…' : '看广告复活',
      sub: P.isDouyin ? '每局限 1 次 · 看完即复活' : '每局限 1 次 · 浏览器模拟广告',
      style: 'gold', size: 30, disabled: !!prompt.busy,
      onClick: function () { scene.tryRevive(); }
    });

    UI.stable('revive_giveup', {
      x: px + 36, y: btnY + 102, w: pw - 72, h: 66,
      label: '放弃并进入结算',
      style: 'ghost', size: 24, disabled: !!prompt.busy,
      onClick: function () { scene.giveUpRevive(); }
    });
  };

  /* ======================= 结算 ======================= */
  XY.scenes.over = {
    enter: function (p) {
      this.run = p.run;
      this.stats = p.stats || {};
      this.won = !!p.won;
      this.t = 0;
      this.shareable = true;
      this.toastMsg = '';
      this.toastT = 0;
      XY.scenes.__toast = '';
      if (XY.growth) {
        XY.growth.stopRunRecord();
        P.shareMenu(XY.growth.buildSharePayload({ run: this.run, won: this.won }));
      } else {
        P.shareMenu({ title: (this.won ? '我打通了西游·八十一难！' : '我卡在第 ' + U.cn(p.run.floor) + ' 难') });
      }
    },
    update: function (dt) {
      this.t += dt;
      if (this.toastT > 0) {
        this.toastT -= dt;
        if (this.toastT <= 0) {
          this.toastMsg = '';
          XY.scenes.__toast = '';
        }
      }
    },
    render: function () {
      var t = this.t, run = this.run;
      var obg = XY.assets && XY.assets.get(this.won ? 'bg_battle_ch3' : 'bg_title');
      if (obg && D.imageCover(obg, 0, 0, D.W, D.H)) {
        D.ctx.fillStyle = this.won ? 'rgba(18,14,8,0.76)' : 'rgba(18,8,12,0.82)';
        D.ctx.fillRect(0, 0, D.W, D.H);
      } else if (this.won) D.bgGradient('#2a2416', '#0c0a06');
      else D.bgGradient('#23141a', '#09060a');
      var c = D.ctx;
      c.save();
      c.globalAlpha = 0.20 + Math.sin(t * 1.2) * 0.05;
      var g = c.createRadialGradient(D.W / 2, D.H * 0.28, 20, D.W / 2, D.H * 0.28, 400);
      g.addColorStop(0, this.won ? '#ffe9a8' : '#c94f3a');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, D.W, D.H);
      c.restore();

      D.text(this.won ? '功 德 圆 满' : '西 行 中 断', D.W / 2, D.L.safeTop + 100, {
        size: 54, color: this.won ? UI.C.goldLight : '#e08a7a', align: 'center', weight: 'bold',
        shadow: 'rgba(0,0,0,0.7)', shadowBlur: 16
      });
      D.text(this.won ? '八十一难，终见灵山' : '你走到了第 ' + U.cn(run.floor) + ' 难', D.W / 2, D.L.safeTop + 146, {
        size: 22, color: 'rgba(246,239,227,0.55)', align: 'center'
      });

      D.character(run.char.art, D.W / 2, D.H * 0.50, 240, { idle: true, t: t, alpha: this.won ? 1 : 0.6, dead: !this.won && this.t > 0.6 });

      /* 统计 */
      var sy = D.H * 0.53;
      var rows = [
        ['行至', U.cn(Math.max(1, run.floor)) + ' 站 / 共 三十 站'],
        ['角色', run.char.name],
        ['牌组', run.deck.length + ' 张'],
        ['法宝', run.relics.length + ' 件'],
        ['造成伤害', (this.stats.dmgDealt || 0) + ''],
        ['剩余生命', run.hp + '/' + run.maxHp]
      ];
      for (var i = 0; i < rows.length; i++) {
        var y = sy + i * 44;
        D.text(rows[i][0], 80, y, { size: 22, color: 'rgba(255,255,255,0.42)' });
        D.text(rows[i][1], D.W - 80, y, { size: 22, color: UI.C.paper, align: 'right', weight: 'bold' });
        if (i < rows.length - 1) D.hline(80, D.W - 80, y + 16, 'rgba(255,255,255,0.06)');
      }

      UI.stable('over_again', {
        x: 70, y: D.H - 190, w: D.W - 140, h: 84, label: '再 来 一 次', style: 'gold', size: 32,
        onClick: function () {
          XY.engine.replace(XY.scenes.select);
        }
      });
      UI.stable('over_share', {
        x: 70, y: D.H - 96, w: D.W - 140, h: 68, label: '分享本局录像', style: 'ghost', size: 26,
        onClick: function () {
          var self = this;
          if (XY.growth) {
            XY.growth.shareRunVideo({ run: this.run, won: this.won }, function (res) {
              var msg = (res && res.message) || '';
              if (msg) {
                self.toastMsg = msg;
                self.toastT = 2.6;
                XY.scenes.__toast = msg;
              }
            });
          }
        }.bind(this)
      });
      var toast = this.toastMsg || XY.scenes.__toast;
      if (toast) {
        D.ctx.save();
        D.ctx.globalAlpha = 0.94;
        D.panel(40, D.H - 264, D.W - 80, 58, { fill: 'rgba(0,0,0,0.86)', stroke: 'rgba(232,194,74,0.38)', r: 12 });
        D.text(toast, D.W / 2, D.H - 235, { size: 19, color: '#ffd166', align: 'center', baseline: 'middle', maxWidth: D.W - 108 });
        D.ctx.restore();
      }
    }
  };
})();
