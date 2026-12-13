/* 卡牌视觉 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util, D = XY.draw, UI = XY.ui, C = XY.cards;

  var V = (XY.cardview = {});

  V.COLOR = {
    attack: { top: '#4a201b', bot: '#1b0b09', border: '#d97646', glow: 'rgba(225,112,62,0.50)', art: '#ffb59a', seal: '#b83c28', sealChar: '攻' },
    skill: { top: '#1d364a', bot: '#0c1620', border: '#5ba4cc', glow: 'rgba(91,164,204,0.48)', art: '#a8d8f0', seal: '#2d6d8f', sealChar: '技' },
    power: { top: '#392352', bot: '#160d24', border: '#c9934a', glow: 'rgba(218,165,86,0.52)', art: '#ffe2a0', seal: '#7a44a8', sealChar: '神' },
    curse: { top: '#241a2b', bot: '#0e0a12', border: '#7a5990', glow: 'rgba(122,89,144,0.45)', art: '#a88abf', seal: '#4b2d5e', sealChar: '魔' }
  };
  V.RARITY = {
    basic: 'rgba(180,170,155,0.45)', common: '#a8a298', uncommon: '#6fc0e8',
    rare: '#f2c852', special: '#d590f8', curse: '#7a5990'
  };

  /** 卡面内部分区比例，供外部做命中判定 */
  V.metrics = function (w, h) {
    var pad = Math.round(w * 0.055);
    var artTop = Math.round(h * 0.048);
    var artH = Math.round(h * 0.415);
    var nameTop = artTop + artH + Math.round(h * 0.012);
    var nameH = Math.round(h * 0.118);
    var descTop = nameTop + nameH + Math.round(h * 0.022);
    var descBottom = h - Math.round(h * 0.070);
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

    /* 艺术区（优先渲染真美术厚涂插画，未加载/无头时回退至符箓大字） */
    var ax = M.pad, ay = M.artTop, aw = w - M.pad * 2, ah = M.artH;
    var artKey = XY.assets && XY.assets.cardArtKey ? XY.assets.cardArtKey(d) : null;
    var artImg = artKey ? XY.assets.get(artKey) : null;
    var artR = Math.max(4, Math.round(r * 0.50));
    c.save();
    D.roundRect(ax, ay, aw, ah, artR);
    c.clip();
    if (artImg && D.imageCover(artImg, ax, ay, aw, ah)) {
      /* 底部柔暗晕影，使插画自然衔接名称条 */
      var vg = c.createLinearGradient(0, ay + ah * 0.55, 0, ay + ah);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(8,5,12,0.58)');
      c.fillStyle = vg;
      c.fillRect(ax, ay + ah * 0.55, aw, ah * 0.45);
    } else {
      var ag = c.createLinearGradient(0, ay, 0, ay + ah);
      ag.addColorStop(0, 'rgba(255,255,255,0.13)');
      ag.addColorStop(1, 'rgba(0,0,0,0.22)');
      c.fillStyle = ag;
      c.fillRect(ax, ay, aw, ah);
      c.save();
      c.shadowColor = col.glow;
      c.shadowBlur = 14;
      D.text(d.art || d.name.charAt(0), ax + aw / 2, ay + ah * 0.54, {
        size: Math.round(ah * 0.78), color: col.art, align: 'center', baseline: 'middle', weight: 'bold', alpha: 0.94
      });
      c.restore();
    }
    c.restore();
    /* 插画框内描金边 */
    D.roundRect(ax + 0.5, ay + 0.5, aw - 1, ah - 1, artR);
    c.strokeStyle = 'rgba(245,212,138,0.42)';
    c.lineWidth = 1.2;
    c.stroke();

    /* 右上角古风类型印章 */
    var sealS = Math.max(16, Math.round(w * 0.13));
    var sealX = ax + aw - sealS - 4, sealY = ay + 4;
    c.save();
    D.roundRect(sealX, sealY, sealS, sealS, 4);
    c.fillStyle = col.seal || 'rgba(180,60,40,0.88)';
    c.globalAlpha = alpha * 0.90;
    c.fill();
    c.strokeStyle = 'rgba(255,232,175,0.75)';
    c.lineWidth = 1;
    c.stroke();
    D.text(col.sealChar || '', sealX + sealS / 2, sealY + sealS / 2 + 0.5, {
      size: Math.round(sealS * 0.62), color: '#fff3d6', align: 'center', baseline: 'middle', weight: 'bold'
    });
    c.restore();

    /* 名称条 */
    var nh = M.nameH;
    D.roundRect(M.pad * 0.65, M.nameTop, w - M.pad * 1.3, nh, Math.round(nh * 0.24));
    var ng = c.createLinearGradient(0, M.nameTop, 0, M.nameTop + nh);
    ng.addColorStop(0, 'rgba(14,10,18,0.86)');
    ng.addColorStop(1, 'rgba(6,4,10,0.92)');
    c.fillStyle = ng;
    c.fill();
    c.strokeStyle = 'rgba(232,194,74,0.34)';
    c.lineWidth = 1;
    c.stroke();
    var nm = (card.up ? '★' : '') + d.name;
    D.text(nm, w / 2, M.nameTop + nh / 2 + 1, {
      size: Math.round(nh * 0.68), color: card.up ? '#ffe08a' : '#f7efe0',
      align: 'center', baseline: 'middle', weight: 'bold', maxWidth: w - M.pad * 2.2
    });

    /* 描述 */
    var desc = C.desc(card);
    var availH = M.descBottom - M.descTop;
    var descSize = Math.round(Math.min(w * 0.105, availH / 3.4));
    descSize = U.clamp(descSize, 11, 18);
    var lineH = Math.round(descSize * 1.34);
    var maxLines = Math.max(1, Math.floor(availH / lineH));
    /* 逐级缩小字号直到放得下 */
    for (var attempt = 0; attempt < 5; attempt++) {
      var lines = V.wrapLines(desc, w - M.pad * 2.2, descSize, 'normal');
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
    D.wrap(desc, w / 2, M.descTop + descSize * 0.92, w - M.pad * 2.2, {
      size: descSize, color: 'rgba(247,239,224,0.92)', align: 'center', lineHeight: lineH
    });

    /* 左下类型 */
    D.text(C.typeName[d.type] || '', M.pad + 2, h - Math.round(h * 0.026), {
      size: Math.round(h * 0.044), color: 'rgba(232,194,74,0.42)'
    });

    /* 费用（鎏金真气珠） */
    var cost = opt.costOverride !== undefined ? opt.costOverride : d.cost;
    if (opt.showCost !== false && d.type !== 'curse') {
      var cx = Math.round(w * 0.135), cy = Math.round(w * 0.135), cr = Math.round(w * 0.115);
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.65)';
      c.shadowBlur = 6;
      var cg = c.createRadialGradient(cx - cr * 0.3, cy - cr * 0.35, cr * 0.15, cx, cy, cr);
      cg.addColorStop(0, '#fff7d4');
      cg.addColorStop(0.65, '#e2b644');
      cg.addColorStop(1, '#9c6e16');
      c.beginPath(); c.arc(cx, cy, cr, 0, Math.PI * 2);
      c.fillStyle = cg; c.fill();
      c.shadowBlur = 0;
      c.strokeStyle = '#fff0bc'; c.lineWidth = Math.max(1.4, w * 0.011); c.stroke();
      c.beginPath(); c.arc(cx, cy, cr * 0.78, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(85,50,6,0.40)'; c.lineWidth = 1; c.stroke();
      c.restore();
      D.text(String(cost), cx, cy + 1, {
        size: Math.round(cr * 1.28), color: '#221304', align: 'center', baseline: 'middle', weight: 'bold'
      });
    }

    /* 底部稀有度菱晶 */
    if (d.rarity && d.rarity !== 'basic') {
      var rx2 = w / 2, ry2 = h - Math.round(h * 0.032), ds = Math.max(4, Math.round(h * 0.022));
      c.save();
      c.fillStyle = V.RARITY[d.rarity] || '#888';
      c.beginPath();
      c.moveTo(rx2, ry2 - ds);
      c.lineTo(rx2 + ds * 1.6, ry2);
      c.lineTo(rx2, ry2 + ds);
      c.lineTo(rx2 - ds * 1.6, ry2);
      c.closePath();
      c.fill();
      c.restore();
    }

    /* 外框 + 内细金线 */
    D.roundRect(0.5, 0.5, w - 1, h - 1, r);
    c.strokeStyle = opt.selected ? '#ffe9a8' : col.border;
    c.lineWidth = opt.selected ? Math.max(3, w * 0.022) : Math.max(1.8, w * 0.012);
    c.stroke();
    D.roundRect(3.5, 3.5, w - 7, h - 7, Math.max(3, r - 3));
    c.strokeStyle = opt.selected ? 'rgba(255,233,168,0.45)' : 'rgba(255,232,175,0.14)';
    c.lineWidth = 1;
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
