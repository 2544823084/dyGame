/* 妖物图鉴 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var E = (XY.enemies = { DB: {} });

  function def(id, o) { o.id = id; E.DB[id] = o; return o; }

  /*
    acts: 循环行动表
      { i:'attack', dmg, hits, name }
      { i:'defend', blk, name }
      { i:'buff', buff:{strength:2}, name }
      { i:'debuff', debuff:{weak:2}, name }
      { i:'attack_debuff', dmg, debuff:{}, name }
      { i:'attack_block', dmg, blk, name }
    passives: { thorns:2, strength:1, ... } 初始状态
  */

  /* ---------- 第一章：白虎岭 → 黄风岭 ---------- */
  def('yao_xiaoyao', {
    name: '小妖', art: 'xiaoyao', hp: [22, 26], tier: 'normal',
    acts: [{ i: 'attack', dmg: 6, name: '乱棍' }, { i: 'defend', blk: 5, name: '缩身' }]
  });
  def('yao_loubo', {
    name: '喽啰', art: 'loubo', hp: [18, 22], tier: 'normal',
    acts: [{ i: 'attack', dmg: 4, hits: 2, name: '双刀' }, { i: 'buff', buff: { strength: 2 }, name: '嘶吼' }]
  });
  def('yao_xiongpi', {
    name: '熊罴怪', art: 'xiongpi', hp: [56, 64], tier: 'elite',
    acts: [{ i: 'attack', dmg: 14, name: '巨掌' }, { i: 'defend', blk: 10, name: '熊抱' }, { i: 'attack_debuff', dmg: 8, debuff: { weak: 2 }, name: '咆哮' }]
  });
  def('yao_baigu', {
    name: '白骨精', art: 'baigujing', hp: [58, 64], tier: 'boss',
    acts: [
      { i: 'attack', dmg: 9, hits: 2, name: '骨爪' },
      { i: 'debuff', debuff: { vulnerable: 2, weak: 1 }, name: '幻形' },
      { i: 'attack_debuff', dmg: 14, debuff: { poison: 3 }, name: '噬骨' }
    ]
  });
  def('yao_huangfeng', {
    name: '黄风怪', art: 'huangfeng', hp: [90, 98], tier: 'boss',
    acts: [
      { i: 'attack', dmg: 10, name: '三昧神风' },
      { i: 'buff', buff: { strength: 2 }, name: '聚风' },
      { i: 'attack_debuff', dmg: 7, hits: 2, debuff: { weak: 2 }, name: '风卷' }
    ]
  });

  /* ---------- 第二章：火云洞 → 流沙河 ---------- */
  def('yao_huoya', {
    name: '火鸦', art: 'xiaoyao', hp: [26, 32], tier: 'normal', tint: '#c94f3a',
    acts: [{ i: 'attack', dmg: 7, name: '啄' }, { i: 'debuff', debuff: { burn: 3 }, name: '火羽' }]
  });
  def('yao_huocha', {
    name: '火叉兵', art: 'loubo', hp: [30, 36], tier: 'normal', tint: '#e8703c',
    acts: [{ i: 'attack', dmg: 9, name: '火叉' }, { i: 'attack_block', dmg: 5, blk: 6, name: '架叉' }]
  });
  def('yao_honghaier', {
    name: '红孩儿', art: 'honghaier', hp: [84, 92], tier: 'elite',
    acts: [
      { i: 'attack', dmg: 10, hits: 2, name: '三昧真火' },
      { i: 'buff', buff: { strength: 2, thorns: 3 }, name: '烈焰护体' },
      { i: 'attack_debuff', dmg: 12, debuff: { burn: 3 }, name: '火尖枪' }
    ]
  });
  def('yao_zhizhu', {
    name: '蜘蛛精', art: 'zhizhu', hp: [70, 78], tier: 'elite',
    acts: [
      { i: 'attack', dmg: 8, hits: 3, name: '千丝' },
      { i: 'debuff', debuff: { poison: 5, weak: 1 }, name: '毒丝' },
      { i: 'defend', blk: 12, name: '结网' }
    ]
  });
  def('yao_heixiong', {
    name: '黑熊精', art: 'xiongpi', hp: [110, 120], tier: 'boss', tint: '#3a3a48',
    acts: [
      { i: 'attack', dmg: 14, name: '黑缨枪' },
      { i: 'defend', blk: 14, name: '铁背' },
      { i: 'attack_debuff', dmg: 9, hits: 2, debuff: { armorBreak: 3 }, name: '破军' }
    ]
  });
  def('yao_jinjiao', {
    name: '金角大王', art: 'jinjiao', hp: [124, 134], tier: 'boss',
    acts: [
      { i: 'attack', dmg: 12, hits: 2, name: '紫金葫芦' },
      { i: 'buff', buff: { strength: 2, crit: 2 }, name: '炼宝' },
      { i: 'attack_debuff', dmg: 10, debuff: { vulnerable: 2 }, name: '叫名字' }
    ]
  });

  /* ---------- 第三章：火焰山 → 灵山 ---------- */
  def('yao_niumo', {
    name: '牛魔王', art: 'niumowang', hp: [150, 165], tier: 'boss', boss: true,
    acts: [
      { i: 'attack', dmg: 16, name: '混铁棍' },
      { i: 'attack_block', dmg: 10, blk: 10, name: '力敌' },
      { i: 'buff', buff: { strength: 4 }, name: '牛魔怒' },
      { i: 'attack', dmg: 8, hits: 3, name: '蛮牛冲撞' }
    ]
  });
  def('yao_erlang', {
    name: '二郎神', art: 'erlang', hp: [170, 185], tier: 'boss', boss: true,
    acts: [
      { i: 'attack', dmg: 13, hits: 2, name: '三尖两刃刀' },
      { i: 'debuff', debuff: { weak: 2, vulnerable: 2 }, name: '天眼' },
      { i: 'buff', buff: { strength: 3, dexterity: 2 }, name: '八九玄功' },
      { i: 'attack', dmg: 22, name: '劈山' }
    ]
  });
  def('yao_liuer', {
    name: '六耳猕猴', art: 'liuer', hp: [190, 205], tier: 'boss', boss: true,
    acts: [
      { i: 'attack', dmg: 7, hits: 4, name: '真假猴王' },
      { i: 'buff', buff: { strength: 3, crit: 3 }, name: '同源' },
      { i: 'attack_debuff', dmg: 18, debuff: { armorBreak: 4 }, name: '一棒' }
    ]
  });
  def('yao_rulai', {
    name: '大雷音·如来', art: 'rulai', hp: [220, 240], tier: 'final', boss: true,
    acts: [
      { i: 'attack', dmg: 12, hits: 3, name: '掌中佛国' },
      { i: 'buff', buff: { strength: 5 }, name: '金身' },
      { i: 'debuff', debuff: { weak: 3, vulnerable: 3 }, name: '业障' },
      { i: 'attack', dmg: 30, name: '五指山' }
    ]
  });

  /* ---------- 劫难（遭遇组合） ----------
     pool 字段：按章节分层
  */
  E.encounters = [
    /* 第一章 */
    { id: 'e1a', ch: 1, kind: 'normal', mobs: ['yao_xiaoyao', 'yao_loubo'] },
    { id: 'e1b', ch: 1, kind: 'normal', mobs: ['yao_xiaoyao', 'yao_xiaoyao'] },
    { id: 'e1c', ch: 1, kind: 'normal', mobs: ['yao_loubo'] },
    { id: 'e1d', ch: 1, kind: 'normal', mobs: ['yao_xiaoyao', 'yao_loubo', 'yao_xiaoyao'] },
    { id: 'e1e', ch: 1, kind: 'elite', mobs: ['yao_xiongpi'] },
    { id: 'e1f', ch: 1, kind: 'elite', mobs: ['yao_xiongpi', 'yao_xiaoyao'] },
    { id: 'b1a', ch: 1, kind: 'boss', mobs: ['yao_baigu'] },
    { id: 'b1b', ch: 1, kind: 'boss', mobs: ['yao_huangfeng'] },

    /* 第二章 */
    { id: 'e2a', ch: 2, kind: 'normal', mobs: ['yao_huoya', 'yao_huocha'] },
    { id: 'e2b', ch: 2, kind: 'normal', mobs: ['yao_huocha', 'yao_huocha'] },
    { id: 'e2c', ch: 2, kind: 'normal', mobs: ['yao_huoya', 'yao_huoya', 'yao_huocha'] },
    { id: 'e2d', ch: 2, kind: 'normal', mobs: ['yao_loubo', 'yao_huoya'] },
    { id: 'e2e', ch: 2, kind: 'elite', mobs: ['yao_honghaier'] },
    { id: 'e2f', ch: 2, kind: 'elite', mobs: ['yao_zhizhu'] },
    { id: 'b2a', ch: 2, kind: 'boss', mobs: ['yao_heixiong'] },
    { id: 'b2b', ch: 2, kind: 'boss', mobs: ['yao_jinjiao'] },

    /* 第三章 */
    { id: 'e3a', ch: 3, kind: 'normal', mobs: ['yao_huocha', 'yao_huocha', 'yao_huocha'] },
    { id: 'e3b', ch: 3, kind: 'normal', mobs: ['yao_huoya', 'yao_zhizhu'] },
    { id: 'e3c', ch: 3, kind: 'normal', mobs: ['yao_xiongpi', 'yao_huocha'] },
    { id: 'e3e', ch: 3, kind: 'elite', mobs: ['yao_honghaier', 'yao_huocha'] },
    { id: 'b3a', ch: 3, kind: 'boss', mobs: ['yao_niumo'] },
    { id: 'b3b', ch: 3, kind: 'boss', mobs: ['yao_erlang'] },
    { id: 'b3c', ch: 3, kind: 'boss', mobs: ['yao_liuer'] },
    { id: 'bfin', ch: 3, kind: 'final', mobs: ['yao_rulai'] }
  ];

  E.get = function (id) { return E.DB[id]; };

  E.rollHp = function (rng, id, scale) {
    var d = E.DB[id];
    var lo = d.hp[0], hi = d.hp[1];
    var v = rng.int(lo, hi);
    if (scale) v = Math.round(v * scale);
    return v;
  };

  E.encounterById = function (id) {
    for (var i = 0; i < E.encounters.length; i++) if (E.encounters[i].id === id) return E.encounters[i];
    return null;
  };

  E.encountersFor = function (ch, kind) {
    var out = [];
    for (var i = 0; i < E.encounters.length; i++) {
      var e = E.encounters[i];
      if (e.ch === ch && e.kind === kind) out.push(e);
    }
    return out;
  };
})();
