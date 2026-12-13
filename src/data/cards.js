/* 卡牌库 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util;
  var C = (XY.cards = { DB: {} });

  function def(id, o) {
    o.id = id;
    o.art = o.art || o.name.charAt(0);
    C.DB[id] = o;
    return o;
  }
  C.def = def;

  C.VAL = function (card, key) {
    var d = C.DB[card.id || card];
    if (!d) return 0;
    var up = typeof card === 'object' ? card.up : 0;
    var v = d.v || {};
    if (up && d.u && d.u[key] !== undefined) return d.u[key];
    return v[key] !== undefined ? v[key] : 0;
  };

  C.effects = function (card) {
    var d = C.DB[card.id || card];
    if (typeof card === 'object' && card.up && d.upEff) return d.upEff;
    return d.eff;
  };

  C.desc = function (card) {
    var d = C.DB[card.id || card];
    var up = typeof card === 'object' ? card.up : 0;
    var v = {};
    for (var k in (d.v || {})) v[k] = C.VAL(card, k);
    if (d.descFn) return d.descFn(v, up, card);
    var s = up && d.upDesc ? d.upDesc : d.desc;
    return s.replace(/\{(\w+)\}/g, function (m, key) { return v[key] !== undefined ? v[key] : m; });
  };

  C.name = function (card) {
    var d = C.DB[card.id || card];
    return (typeof card === 'object' && card.up ? '+' : '') + d.name;
  };

  C.make = function (id, up) { return { id: id, up: up ? 1 : 0, uid: U.uid() }; };

  C.rarityWeight = { basic: 0, common: 60, uncommon: 30, rare: 10, special: 0, curse: 0 };
  C.rarityName = { basic: '初始', common: '寻常', uncommon: '精良', rare: '珍稀', special: '法宝', curse: '心魔' };
  C.typeName = { attack: '攻击', skill: '技能', power: '神通', curse: '心魔' };
  C.charName = { wukong: '悟空', bajie: '八戒', shaseng: '沙僧', tangseng: '唐僧', neutral: '通用', curse: '心魔' };

  /* =========================================================
     悟空 —— 爆发 · 连击 · 暴击
     ========================================================= */
  def('wk_strike', {
    name: '如意棒影', char: 'wukong', type: 'attack', cost: 1, rarity: 'basic', art: '棒',
    v: { dmg: 6 }, u: { dmg: 9 },
    eff: [{ atk: 'dmg' }], desc: '造成 {dmg} 点伤害。'
  });
  def('wk_defend', {
    name: '筋斗云', char: 'wukong', type: 'skill', cost: 1, rarity: 'basic', art: '云',
    v: { blk: 5 }, u: { blk: 8 },
    eff: [{ blk: 'blk' }], desc: '获得 {blk} 点格挡。'
  });
  def('wk_huoyan', {
    name: '火眼金睛', char: 'wukong', type: 'power', cost: 1, rarity: 'uncommon', art: '火',
    v: { crit: 1 }, u: { crit: 2 },
    eff: [{ selfBuff: 'crit' }], desc: '获得 {crit} 层火眼（暴击率 +{crit}0%）。'
  });
  def('wk_jindou', {
    name: '七十二变', char: 'wukong', type: 'skill', cost: 1, rarity: 'common', art: '变',
    v: { draw: 2 }, u: { draw: 3 },
    eff: [{ draw: 'draw' }], desc: '抽 {draw} 张牌。'
  });
  def('wk_fenshen', {
    name: '分身术', char: 'wukong', type: 'power', cost: 1, rarity: 'rare', art: '身',
    v: { insight: 1 }, u: { insight: 2 },
    eff: [{ selfBuff: 'insight' }], desc: '获得 {insight} 层神速（每回合多抽 {insight} 张）。'
  });
  def('wk_dingshen', {
    name: '定身法', char: 'wukong', type: 'skill', cost: 1, rarity: 'common', art: '定',
    v: { weak: 2 }, u: { weak: 3 },
    eff: [{ targetDebuff: 'weak' }], desc: '使目标虚弱 {weak} 回合。'
  });
  def('wk_bianhua', {
    name: '如意变化', char: 'wukong', type: 'attack', cost: 1, rarity: 'common', art: '如',
    v: { dmg: 8 }, u: { dmg: 11 },
    eff: [{ atk: 'dmg', ifVulnDraw: 1 }], desc: '造成 {dmg} 点伤害。若目标处于易伤，抽 1 张牌。'
  });
  def('wk_haomao', {
    name: '猴毛变化', char: 'wukong', type: 'attack', cost: 2, rarity: 'uncommon', art: '毛',
    v: { dmg: 4, hits: 3 }, u: { dmg: 5, hits: 3 },
    eff: [{ atk: 'dmg', hits: 'hits' }], desc: '造成 {hits} 次 {dmg} 点伤害。'
  });
  def('wk_danaotian', {
    name: '大闹天宫', char: 'wukong', type: 'attack', cost: 3, rarity: 'rare', art: '闹',
    v: { dmg: 13 }, u: { dmg: 18 },
    eff: [{ atk: 'dmg', aoe: true }], desc: '对所有敌人造成 {dmg} 点伤害。'
  });
  def('wk_qitian', {
    name: '齐天大圣', char: 'wukong', type: 'power', cost: 2, rarity: 'rare', art: '齐',
    v: { str: 3 }, u: { str: 4 },
    eff: [{ selfBuff: ['strength', 'str'] }], desc: '获得 {str} 点力量。'
  });
  def('wk_jingu', {
    name: '金箍棒', char: 'wukong', type: 'attack', cost: 2, rarity: 'uncommon', art: '金',
    v: { dmg: 13, ab: 1 }, u: { dmg: 17, ab: 2 },
    eff: [{ atk: 'dmg', deb: { armorBreak: 1 } }], desc: '造成 {dmg} 点伤害，破甲 {ab}。'
  });
  def('wk_huosheng', {
    name: '火眼·金睛', char: 'wukong', type: 'attack', cost: 1, rarity: 'uncommon', art: '睛',
    v: { dmg: 7 }, u: { dmg: 10 },
    eff: [{ atk: 'dmg', critBonus: 0.25 }], desc: '造成 {dmg} 点伤害，此牌暴击率 +25%。'
  });
  def('wk_tongtian', {
    name: '通天彻地', char: 'wukong', type: 'skill', cost: 2, rarity: 'rare', art: '通',
    v: { str: 2, draw: 1 }, u: { str: 3, draw: 2 },
    eff: [{ selfBuff: ['strength', 'str'], thenDraw: 'draw' }], desc: '获得 {str} 点力量，抽 {draw} 张牌。'
  });

  /* =========================================================
     八戒 —— 厚血 · 回复 · 蛮力
     ========================================================= */
  def('bj_strike', {
    name: '钉耙横扫', char: 'bajie', type: 'attack', cost: 1, rarity: 'basic', art: '耙',
    v: { dmg: 7 }, u: { dmg: 10 },
    eff: [{ atk: 'dmg' }], desc: '造成 {dmg} 点伤害。'
  });
  def('bj_defend', {
    name: '猪皮厚实', char: 'bajie', type: 'skill', cost: 1, rarity: 'basic', art: '皮',
    v: { blk: 6 }, u: { blk: 9 },
    eff: [{ blk: 'blk' }], desc: '获得 {blk} 点格挡。'
  });
  def('bj_chibao', {
    name: '吃饱了', char: 'bajie', type: 'skill', cost: 1, rarity: 'common', art: '饱',
    v: { heal: 7 }, u: { heal: 10 },
    eff: [{ heal: 'heal', exhaust: true }], desc: '回复 {heal} 点生命。消耗。'
  });
  def('bj_manli', {
    name: '力大无穷', char: 'bajie', type: 'power', cost: 1, rarity: 'common', art: '力',
    v: { str: 2 }, u: { str: 3 },
    eff: [{ selfBuff: ['strength', 'str'] }], desc: '获得 {str} 点力量。'
  });
  def('bj_zhutu', {
    name: '猪突猛进', char: 'bajie', type: 'attack', cost: 2, rarity: 'common', art: '突',
    v: { dmg: 9, blk: 5 }, u: { dmg: 12, blk: 7 },
    eff: [{ atk: 'dmg' }, { blk: 'blk' }], desc: '造成 {dmg} 点伤害，获得 {blk} 点格挡。'
  });
  def('bj_gongdi', {
    name: '拱地', char: 'bajie', type: 'attack', cost: 1, rarity: 'common', art: '拱',
    v: { dmg: 5, ab: 2 }, u: { dmg: 7, ab: 3 },
    eff: [{ atk: 'dmg', deb: { armorBreak: 2 } }], desc: '造成 {dmg} 点伤害，破甲 {ab}。'
  });
  def('bj_tianpeng', {
    name: '天蓬元帅', char: 'bajie', type: 'power', cost: 2, rarity: 'rare', art: '蓬',
    v: { str: 1, dex: 1 }, u: { str: 2, dex: 2 },
    eff: [{ selfBuff: ['strength', 'str'] }, { selfBuff: ['dexterity', 'dex'] }, { draw: 1 }],
    desc: '获得 {str} 点力量、{dex} 点身法，抽 1 张牌。'
  });
  def('bj_jiudang', {
    name: '九齿钉耙', char: 'bajie', type: 'attack', cost: 2, rarity: 'uncommon', art: '九',
    v: { dmg: 6, hits: 2, heal: 2 }, u: { dmg: 8, hits: 2, heal: 3 },
    eff: [{ atk: 'dmg', hits: 'hits' }, { heal: 'heal' }], desc: '造成 {hits} 次 {dmg} 点伤害，回复 {heal} 点生命。'
  });
  def('bj_kuangchi', {
    name: '酣战', char: 'bajie', type: 'attack', cost: 0, rarity: 'common', art: '酣',
    v: { dmg: 4 }, u: { dmg: 6 },
    eff: [{ atk: 'dmg' }], desc: '造成 {dmg} 点伤害。'
  });
  def('bj_zhuang', {
    name: '一撞山河', char: 'bajie', type: 'attack', cost: 3, rarity: 'rare', art: '撞',
    v: { dmg: 18 }, u: { dmg: 24 },
    eff: [{ atk: 'dmg', deb: { stun: 1 } }], desc: '造成 {dmg} 点伤害，使目标眩晕 1 回合。'
  });
  def('bj_rongyu', {
    name: '能吃是福', char: 'bajie', type: 'skill', cost: 1, rarity: 'uncommon', art: '福',
    v: { blk: 6, heal: 3 }, u: { blk: 9, heal: 4 },
    eff: [{ blk: 'blk' }, { heal: 'heal' }], desc: '获得 {blk} 点格挡，回复 {heal} 点生命。'
  });

  /* =========================================================
     沙僧 —— 格挡 · 反击 · 稳固
     ========================================================= */
  def('ss_strike', {
    name: '降妖宝杖', char: 'shaseng', type: 'attack', cost: 1, rarity: 'basic', art: '杖',
    v: { dmg: 6, bonus: 3 }, u: { dmg: 8, bonus: 4 },
    eff: [{ atk: 'dmg', bonusIfBlock: 'bonus' }], desc: '造成 {dmg} 点伤害；若你有格挡，额外造成 {bonus} 点。'
  });
  def('ss_defend', {
    name: '流沙护体', char: 'shaseng', type: 'skill', cost: 1, rarity: 'basic', art: '沙',
    v: { blk: 6 }, u: { blk: 9 },
    eff: [{ blk: 'blk' }], desc: '获得 {blk} 点格挡。'
  });
  def('ss_tiebi', {
    name: '铁壁', char: 'shaseng', type: 'skill', cost: 2, rarity: 'common', art: '铁',
    v: { blk: 13 }, u: { blk: 18 },
    eff: [{ blk: 'blk' }], desc: '获得 {blk} 点格挡。'
  });
  def('ss_juanlian', {
    name: '卷帘大将', char: 'shaseng', type: 'skill', cost: 1, rarity: 'uncommon', art: '卷',
    v: { blk: 8, dex: 1 }, u: { blk: 11, dex: 1 },
    eff: [{ blk: 'blk' }, { selfBuff: ['dexterity', 'dex'] }], desc: '获得 {blk} 点格挡与 {dex} 点身法。'
  });
  def('ss_luohan', {
    name: '罗汉伏魔', char: 'shaseng', type: 'attack', cost: 2, rarity: 'uncommon', art: '罗',
    v: { dmg: 10, vul: 2 }, u: { dmg: 14, vul: 3 },
    eff: [{ atk: 'dmg', deb: { vulnerable: 2 } }], desc: '造成 {dmg} 点伤害，易伤 {vul}。'
  });
  def('ss_liusha', {
    name: '流沙河', char: 'shaseng', type: 'power', cost: 2, rarity: 'rare', art: '河',
    v: { gq: 3 }, u: { gq: 5 },
    eff: [{ selfBuff: ['gangQi', 'gq'] }], desc: '获得 {gq} 层罡气。'
  });
  def('ss_chenwen', {
    name: '沉稳', char: 'shaseng', type: 'skill', cost: 1, rarity: 'common', art: '稳',
    v: { draw: 2 }, u: { draw: 3 },
    eff: [{ draw: 'draw', exhaust: true }], desc: '抽 {draw} 张牌。消耗。'
  });
  def('ss_fanji', {
    name: '以静制动', char: 'shaseng', type: 'skill', cost: 1, rarity: 'common', art: '静',
    v: { th: 3 }, u: { th: 5 },
    eff: [{ selfBuff: ['thorns', 'th'] }], desc: '获得 {th} 点反伤。'
  });
  def('ss_zhenshou', {
    name: '镇守山门', char: 'shaseng', type: 'skill', cost: 2, rarity: 'rare', art: '镇',
    v: { blk: 10, gq: 2 }, u: { blk: 14, gq: 3 },
    eff: [{ blk: 'blk' }, { selfBuff: ['gangQi', 'gq'] }], desc: '获得 {blk} 点格挡与 {gq} 层罡气。'
  });
  def('ss_jiangmo', {
    name: '降妖', char: 'shaseng', type: 'attack', cost: 1, rarity: 'common', art: '降',
    v: { dmg: 6, blk: 4 }, u: { dmg: 9, blk: 6 },
    eff: [{ atk: 'dmg' }, { blk: 'blk' }], desc: '造成 {dmg} 点伤害，获得 {blk} 点格挡。'
  });
  def('ss_chensha', {
    name: '沉沙', char: 'shaseng', type: 'attack', cost: 1, rarity: 'uncommon', art: '沉',
    v: { blk: 6 }, u: { blk: 10 },
    eff: [{ atkFromBlock: 0.5, min: 5 }, { blk: 'blk' }],
    desc: '造成等于你当前格挡一半的伤害（至少 5 点），再获得 {blk} 点格挡。'
  });

  /* =========================================================
     唐僧 —— 回复 · 增益 · 削弱
     ========================================================= */
  def('ts_strike', {
    name: '梵音', char: 'tangseng', type: 'attack', cost: 1, rarity: 'basic', art: '梵',
    v: { dmg: 5, weak: 1 }, u: { dmg: 7, weak: 2 },
    eff: [{ atk: 'dmg', deb: { weak: 1 } }], desc: '造成 {dmg} 点伤害，使目标虚弱 {weak}。'
  });
  def('ts_defend', {
    name: '诵经', char: 'tangseng', type: 'skill', cost: 1, rarity: 'basic', art: '经',
    v: { blk: 5 }, u: { blk: 8 },
    eff: [{ blk: 'blk' }], desc: '获得 {blk} 点格挡。'
  });
  def('ts_jingu', {
    name: '紧箍咒', char: 'tangseng', type: 'skill', cost: 1, rarity: 'common', art: '箍',
    v: { vul: 2 }, u: { vul: 3 },
    eff: [{ targetDebuff: 'vulnerable' }], desc: '使目标易伤 {vul}。'
  });
  def('ts_daci', {
    name: '大慈大悲', char: 'tangseng', type: 'skill', cost: 1, rarity: 'common', art: '悲',
    v: { heal: 8 }, u: { heal: 12 },
    eff: [{ heal: 'heal', exhaust: false }], desc: '回复 {heal} 点生命。'
  });
  def('ts_puti', {
    name: '菩提心', char: 'tangseng', type: 'power', cost: 2, rarity: 'uncommon', art: '菩',
    v: { prot: 2 }, u: { prot: 3 },
    eff: [{ selfBuff: ['protection', 'prot'] }], desc: '获得 {prot} 层护法。'
  });
  def('ts_foguang', {
    name: '佛光普照', char: 'tangseng', type: 'skill', cost: 2, rarity: 'rare', art: '光',
    v: { blk: 10, heal: 4 }, u: { blk: 14, heal: 6 },
    eff: [{ blk: 'blk' }, { heal: 'heal' }], desc: '获得 {blk} 点格挡，回复 {heal} 点生命。'
  });
  def('ts_liuzi', {
    name: '六字真言', char: 'tangseng', type: 'attack', cost: 2, rarity: 'common', art: '言',
    v: { dmg: 5, hits: 2 }, u: { dmg: 7, hits: 2 },
    eff: [{ atk: 'dmg', hits: 'hits', deb: { weak: 1 } }], desc: '造成 {hits} 次 {dmg} 点伤害，虚弱 1。'
  });
  def('ts_duhua', {
    name: '度化', char: 'tangseng', type: 'skill', cost: 1, rarity: 'uncommon', art: '度',
    v: { energy: 1 }, u: { energy: 2 },
    eff: [{ energy: 'energy', exhaust: true }], desc: '获得 {energy} 点真气。消耗。'
  });
  def('ts_zhenxin', {
    name: '禅心', char: 'tangseng', type: 'power', cost: 1, rarity: 'rare', art: '禅',
    v: { reg: 2 }, u: { reg: 3 },
    eff: [{ selfBuff: ['regen', 'reg'] }], desc: '获得 {reg} 层回春。'
  });
  def('ts_huzhu', {
    name: '护法金刚', char: 'tangseng', type: 'skill', cost: 2, rarity: 'uncommon', art: '护',
    v: { blk: 8, prot: 1 }, u: { blk: 12, prot: 1 },
    eff: [{ blk: 'blk' }, { selfBuff: ['protection', 'prot'] }], desc: '获得 {blk} 点格挡与 {prot} 层护法。'
  });

  /* =========================================================
     通用 / 法宝
     ========================================================= */
  def('nt_pantao', {
    name: '蟠桃', char: 'neutral', type: 'skill', cost: 0, rarity: 'special', art: '桃',
    v: { heal: 10 }, u: { heal: 16 },
    eff: [{ heal: 'heal', exhaust: true }], desc: '回复 {heal} 点生命。消耗。'
  });
  def('nt_renshen', {
    name: '人参果', char: 'neutral', type: 'skill', cost: 0, rarity: 'special', art: '果',
    v: { heal: 8, maxhp: 4 }, u: { heal: 12, maxhp: 6 },
    eff: [{ maxhp: 'maxhp' }, { heal: 'heal', exhaust: true }], desc: '最大生命 +{maxhp}，回复 {heal} 点生命。消耗。'
  });
  def('nt_jindan', {
    name: '九转金丹', char: 'neutral', type: 'power', cost: 2, rarity: 'special', art: '丹',
    v: { str: 2, dex: 2 }, u: { str: 3, dex: 3 },
    eff: [{ selfBuff: ['strength', 'str'] }, { selfBuff: ['dexterity', 'dex'] }, { exhaustSelf: true }],
    desc: '获得 {str} 点力量与 {dex} 点身法。消耗。'
  });
  def('nt_dinghai', {
    name: '定海神针', char: 'neutral', type: 'attack', cost: 3, rarity: 'special', art: '针',
    v: { dmg: 26 }, u: { dmg: 36 },
    eff: [{ atk: 'dmg', exhaust: true }], desc: '造成 {dmg} 点伤害。消耗。'
  });
  def('nt_xiangmo', {
    name: '降魔杵', char: 'neutral', type: 'attack', cost: 2, rarity: 'special', art: '杵',
    v: { dmg: 11, ab: 3 }, u: { dmg: 15, ab: 4 },
    eff: [{ atk: 'dmg', deb: { armorBreak: 3 } }], desc: '造成 {dmg} 点伤害，破甲 {ab}。'
  });
  def('nt_fengxi', {
    name: '定风珠', char: 'neutral', type: 'skill', cost: 1, rarity: 'special', art: '珠',
    v: { draw: 2, blk: 4 }, u: { draw: 2, blk: 8 },
    eff: [{ draw: 'draw' }, { blk: 'blk' }], desc: '抽 {draw} 张牌，获得 {blk} 点格挡。'
  });
  def('nt_fanshi', {
    name: '荆棘甲', char: 'neutral', type: 'skill', cost: 1, rarity: 'special', art: '荆',
    v: { th: 4 }, u: { th: 6 },
    eff: [{ selfBuff: ['thorns', 'th'] }], desc: '获得 {th} 点反伤。'
  });
  def('nt_yaohuo', {
    name: '妖火', char: 'neutral', type: 'attack', cost: 1, rarity: 'special', art: '焰',
    v: { dmg: 8, burn: 2 }, u: { dmg: 11, burn: 3 },
    eff: [{ atk: 'dmg', deb: { burn: 2 } }], desc: '造成 {dmg} 点伤害，燃烧 {burn}。'
  });
  def('nt_duzhang', {
    name: '毒瘴', char: 'neutral', type: 'skill', cost: 1, rarity: 'special', art: '瘴',
    v: { poison: 4 }, u: { poison: 6 },
    eff: [{ targetDebuff: 'poison' }], desc: '使目标中毒 {poison}。'
  });
  def('nt_shengsheng', {
    name: '生生造化', char: 'neutral', type: 'skill', cost: 1, rarity: 'special', art: '生',
    v: { energy: 1, draw: 1 }, u: { energy: 2, draw: 2 },
    eff: [{ energy: 'energy' }, { draw: 'draw', exhaust: true }], desc: '获得 {energy} 点真气，抽 {draw} 张牌。消耗。'
  });

  /* =========================================================
     心魔（诅咒）
     ========================================================= */
  def('curse_xinmo', {
    name: '心魔', char: 'curse', type: 'curse', cost: 99, rarity: 'curse', art: '魔',
    v: {}, eff: [], desc: '无法打出。占据手牌。'
  });
  def('curse_wangnian', {
    name: '妄念', char: 'curse', type: 'curse', cost: 1, rarity: 'curse', art: '妄',
    v: { lose: 3 }, eff: [{ loseHp: 3, exhaust: true }], desc: '失去 {lose} 点生命。消耗。'
  });
  def('curse_chennian', {
    name: '尘念', char: 'curse', type: 'curse', cost: 99, rarity: 'curse', art: '尘',
    v: {}, eff: [], desc: '无法打出。回合结束时失去 1 点生命。'
  });

  /* ---------------- 查询 ---------------- */
  C.get = function (id) { return C.DB[id]; };

  C.pool = function (char, opts) {
    opts = opts || {};
    var out = [];
    for (var id in C.DB) {
      var d = C.DB[id];
      if (d.rarity === 'basic' || d.rarity === 'curse') continue;
      if (d.rarity === 'special' && !opts.includeSpecial) continue;
      if (char && d.char !== char && d.char !== 'neutral') continue;
      if (opts.exclude && opts.exclude.indexOf(id) >= 0) continue;
      out.push(id);
    }
    return out;
  };

  /** 按稀有度加权随机抽 n 张不重复卡 */
  C.roll = function (rng, char, n, opts) {
    opts = opts || {};
    var pool = C.pool(char, opts);
    var picked = [];
    var guard = 0;
    while (picked.length < n && guard++ < 400) {
      var id = rng.weighted(pool, function (cid) {
        var d = C.DB[cid];
        var w = C.rarityWeight[d.rarity] || 0;
        if (opts.luck) w *= (d.rarity === 'rare' ? opts.luck : d.rarity === 'uncommon' ? Math.sqrt(opts.luck) : 1);
        return w;
      });
      if (picked.indexOf(id) < 0) picked.push(id);
      if (pool.length <= n) break;
    }
    return picked;
  };
})();
