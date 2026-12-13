/* 卡牌视觉 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util, D = XY.draw, UI = XY.ui, C = XY.cards;

  var V = (XY.cardview = {});

  V.COLOR = {
    attack: { top: '#63302a', bot: '#2a1310', border: '#d9663f', glow: 'rgba(217,102,63,0.45)', art: '#ffb59a' },
    skill: { top: '#24455f', bot: '#0f1e2b', border: '#4f9fd0', glow: 'rgba(79,159,208,0.45)', art: '#a8d8f0' },
    power: { top: '#422f63', bot: '#1c1430', border: '#b98ae0', glow: 'rgba(185,138,224,0.45)', art: '#d9c0f0' },
    curse: { top: '#2a1f30', bot: '#120d16', border: '#6a4f7a', glow: 'rgba(106,79,122,0.45)', art: '#9a7fae' }
  };
  V.RARITY = {
    basic: 'rgba(180,180,180,0.45)', common: '#9c9c9c', uncommon: '#6fc0e8',
    rare: '#e8c24a', special: '#c78af0', curse: '#6a4f7a'
  };

  /** 卡面内部分区比例，供外部做命中判定 */
  V.metrics = function (w, h) {
    var pad = Math.round(w * 0.055);
    var artTop = Math.round(h * 0.055);
    var artH = Math.round(h * 0.355);
    var nameTop = artTop + artH + Math.round(h * 0.012);
    var nameH = Math.round(h * 0.115);
    var descTop = nameTop + nameH + Math.round(h * 0.022);
    var descBottom = h - Math.round(h * 0.065);
    return { pad: pad, artTop: artTop, artH: artH, nameTop: nameTop, nameH: nameH, descTop: descTop, descBottom: descBottom };
  };

  /**
   * 绘制卡牌
   * opt: {selected, disabled, scale, alpha, glow(number|bool), costOverride, showCost}
   */
  V.draw = function (card, x, y, w, h, opt) {
    opt = opt || {};
    var d = C.DB[card.id];
    if (!d) return;
    var c = D.ctx;
    var col = V.COLOR[d.type] || V.COLOR.skill;
    var sc = opt.scale || 1;
    var alpha = opt.alpha === undefined ? 1 : opt.alpha;
    var M = V.metrics(w, h);
    var r = Math.max(8, Math.round(w * 0.075));

    c.save();
    c.globalAlpha = alpha;
    c.translate(x + w / 2, y + h / 2);
    c.scale(sc, sc);
    c.translate(-w / 2, -h / 2);

    /* 外发光 */
    if (opt.glow) {
      c.save();
      c.shadowColor = col.glow;
      c.shadowBlur = opt.glow === true ? 26 : opt.glow;
      D.roundRect(0, 0, w, h, r);
      c.fillStyle = col.border;
      c.globalAlpha = alpha * 0.30;
      c.fill();
      c.restore();
    }

    /* 卡面底 */
    D.roundRect(0, 0, w, h, r);
    var g = c.createLinearGradient(0, 0, w * 0.35, h);
    g.addColorStop(0, col.top);
    g.addColorStop(1, col.bot);
    c.fillStyle = g;
    c.fill();

    /* 艺术区 */
    var ax = M.pad, ay = M.artTop, aw = w - M.pad * 2, ah = M.artH;
    c.save();
    D.roundRect(ax, ay, aw, ah, Math.round(r * 0.55));
    c.clip();
    var ag = c.createLinearGradient(0, ay, 0, ay + ah);
    ag.addColorStop(0, 'rgba(255,255,255,0.13)');
    ag.addColorStop(1, 'rgba(0,0,0,0.18)');
    c.fillStyle = ag;
    c.fillRect(ax, ay, aw, ah);
    /* 斜纹理 */
    c.globalAlpha = alpha * 0.05;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    for (var i = -ah; i < aw + ah; i += 22) {
      c.beginPath();
      c.moveTo(ax + i, ay);
      c.lineTo(ax + i - ah, ay + ah);
      c.stroke();
    }
    c.globalAlpha = alpha;
    /* 主字 */
    c.save();
    c.shadowColor = col.glow;
    c.shadowBlur = 14;
    D.text(d.art || d.name.charAt(0), ax + aw / 2, ay + ah * 0.53, {
      size: Math.round(ah * 0.92), color: col.art, align: 'center', baseline: 'middle', weight: 'bold', alpha: 0.96
    });
    c.restore();
    c.restore();

    /* 名称条 */
    var nh = M.nameH;
    D.roundRect(M.pad * 0.6, M.nameTop, w - M.pad * 1.2, nh, Math.round(nh * 0.28));
    c.fillStyle = 'rgba(6,4,10,0.45)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.10)';
    c.lineWidth = 1;
    c.stroke();
    var nm = (card.up ? '★' : '') + d.name;
    D.text(nm, w / 2, M.nameTop + nh / 2 + 1, {
      size: Math.round(nh * 0.72), color: card.up ? '#ffe08a' : '#f7f1e6',
      align: 'center', baseline: 'middle', weight: 'bold', maxWidth: w - M.pad * 2.4
    });

    /* 描述 */
    var desc = C.desc(card);
    var availH = M.descBottom - M.descTop;
    var descSize = Math.round(Math.min(w * 0.115, availH / 3.6));
    descSize = U.clamp(descSize, 11, 19);
    var lineH = Math.round(descSize * 1.34);
    var maxLines = Math.max(1, Math.floor(availH / lineH));
    /* 逐级缩小字号直到放得下 */
    for (var attempt = 0; attempt < 5; attempt++) {
      var lines = V.wrapLines(desc, w - M.pad * 2, descSize, 'normal');
      if (lines.length <= maxLines) { desc = lines.join('\n'); break; }
      if (descSize <= 11) {
        var cut = lines.slice(0, maxLines);
        cut[maxLines - 1] = cut[maxLines - 1].slice(0, Math.max(1, cut[maxLines - 1].length - 1)) + '…';
        desc = cut.join('\n');
        break;
      }
      descSize -= 1;
      lineH = Math.round(descSize * 1.34);
      maxLines = Math.max(1, Math.floor(availH / lineH));
    }
    D.wrap(desc, w / 2, M.descTop + descSize * 0.92, w - M.pad * 2, {
      size: descSize, color: 'rgba(247,241,230,0.90)', align: 'center', lineHeight: lineH
    });

    /* 左下类型 */
    D.text(C.typeName[d.type] || '', M.pad + 2, h - Math.round(h * 0.028), {
      size: Math.round(h * 0.048), color: 'rgba(255,255,255,0.30)'
    });

    /* 费用 */
    var cost = opt.costOverride !== undefined ? opt.costOverride : d.cost;
    if (opt.showCost !== false && d.type !== 'curse') {
      var cx = Math.round(w * 0.135), cy = Math.round(w * 0.135), cr = Math.round(w * 0.115);
      c.save();
      var cg = c.createRadialGradient(cx - cr * 0.3, cy - cr * 0.35, cr * 0.15, cx, cy, cr);
      cg.addColorStop(0, '#fff3c4');
      cg.addColorStop(1, '#c9a227');
      c.beginPath(); c.arc(cx, cy, cr, 0, Math.PI * 2);
      c.fillStyle = cg; c.fill();
      c.strokeStyle = 'rgba(70,45,5,0.75)'; c.lineWidth = Math.max(1.5, w * 0.012); c.stroke();
      c.restore();
      D.text(String(cost), cx, cy + 1, {
        size: Math.round(cr * 1.30), color: '#2a1c08', align: 'center', baseline: 'middle', weight: 'bold'
      });
    }

    /* 稀有度条 */
    if (d.rarity && d.rarity !== 'basic') {
      c.save();
      D.roundRect(w / 2 - w * 0.14, h - Math.round(h * 0.028), w * 0.28, Math.max(2, h * 0.012), Math.max(1, h * 0.006));
      c.fillStyle = V.RARITY[d.rarity] || '#888';
      c.fill();
      c.restore();
    }

    /* 外框 */
    D.roundRect(0.5, 0.5, w - 1, h - 1, r);
    c.strokeStyle = opt.selected ? '#ffe9a8' : col.border;
    c.lineWidth = opt.selected ? Math.max(3, w * 0.022) : Math.max(1.6, w * 0.011);
    c.stroke();

    if (opt.disabled) {
      c.save();
      D.roundRect(0, 0, w, h, r);
      c.fillStyle = 'rgba(8,6,14,0.60)';
      c.fill();
      c.restore();
    }

    c.restore();
  };

  /** 按像素宽度断行（返回行数组，含避头尾） */
  V.wrapLines = function (str, maxW, size, weight) {
    var c = D.ctx;
    c.save();
    c.font = (weight || 'normal') + ' ' + size + 'px ' + D.FONT;
    var lines = [], cur = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      var test = cur + ch;
      if (c.measureText(test).width > maxW && cur.length) { lines.push(cur); cur = ch; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    c.restore();
    var PUNCT = '。，、；：！？）》」』%·…';
    for (var k = 1; k < lines.length; k++) {
      while (lines[k].length && PUNCT.indexOf(lines[k][0]) >= 0 && lines[k - 1].length < 40) {
        lines[k - 1] += lines[k][0];
        lines[k] = lines[k].slice(1);
      }
      if (!lines[k].length) { lines.splice(k, 1); k--; }
    }
    return lines;
  };
})();
