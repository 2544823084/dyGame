/* 法宝（Relic） */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var R = (XY.relics = { DB: {} });

  function def(id, o) { o.id = id; o.art = o.art || o.name.charAt(0); R.DB[id] = o; return o; }

  /* tier: starter | common | uncommon | rare | boss */
  def('rl_jingubang', {
    name: '金箍棒', tier: 'starter', art: '棒',
    desc: '每场战斗第一张攻击牌伤害 +4。',
    hooks: { firstAttackBonus: 4 }
  });
  def('rl_jiuchi', {
    name: '九齿钉耙', tier: 'starter', art: '耙',
    desc: '战斗开始时获得 6 点格挡。',
    hooks: { startBlock: 6 }
  });
  def('rl_liushazhu', {
    name: '琉璃盏', tier: 'starter', art: '盏',
    desc: '战斗开始时获得 1 层身法。',
    hooks: { startBuff: { dexterity: 1 } }
  });
  def('rl_jiaosha', {
    name: '锦襕袈裟', tier: 'starter', art: '裟',
    desc: '战斗开始时获得 1 层护法。',
    hooks: { startBuff: { protection: 1 } }
  });

  def('rl_ruyi', {
    name: '如意金箍', tier: 'common', art: '意',
    desc: '每回合第一次打出攻击牌时，抽 1 张牌。',
    hooks: { firstAttackDraw: 1 }
  });
  def('rl_baiyujing', {
    name: '白玉净瓶', tier: 'common', art: '瓶',
    desc: '每场战斗胜利后额外回复 4 点生命。',
    hooks: { healAfterFight: 4 }
  });
  def('rl_manao', {
    name: '玛瑙念珠', tier: 'common', art: '珠',
    desc: '每回合开始额外抽 1 张牌。',
    hooks: { extraDraw: 1 }
  });
  def('rl_zixia', {
    name: '紫霞云锦', tier: 'common', art: '锦',
    desc: '最大生命 +12。',
    hooks: { maxHp: 12 }
  });
  def('rl_huoyanjing', {
    name: '火眼金睛', tier: 'common', art: '眼',
    desc: '战斗开始时获得 1 层火眼。',
    hooks: { startBuff: { crit: 1 } }
  });
  def('rl_jinlan', {
    name: '金襕绦', tier: 'common', art: '绦',
    desc: '每回合第一次打出技能牌时，获得 4 点格挡。',
    hooks: { firstSkillBlock: 4 }
  });
  def('rl_xiangya', {
    name: '象牙佛珠', tier: 'common', art: '牙',
    desc: '每场战斗开始时，真气 +1（仅首回合）。',
    hooks: { firstTurnEnergy: 1 }
  });

  def('rl_zhaoyao', {
    name: '照妖镜', tier: 'uncommon', art: '照',
    desc: '战斗开始时使所有敌人易伤 2。',
    hooks: { startEnemyDebuff: { vulnerable: 2 } }
  });
  def('rl_dingshen', {
    name: '定风丹', tier: 'uncommon', art: '丹',
    desc: '战斗开始时使所有敌人虚弱 1。',
    hooks: { startEnemyDebuff: { weak: 1 } }
  });
  def('rl_huoshan', {
    name: '芭蕉扇', tier: 'uncommon', art: '扇',
    desc: '每回合开始时，对随机敌人造成 3 点伤害。',
    hooks: { turnDamage: 3 }
  });
  def('rl_jiuhuan', {
    name: '九环锡杖', tier: 'uncommon', art: '锡',
    desc: '获得时：移除 1 张初始牌，最大生命 +6。',
    hooks: { maxHp: 6, onPickRemove: 1 }
  });
  def('rl_yinyang', {
    name: '阴阳二气瓶', tier: 'uncommon', art: '阴',
    desc: '每场战斗第一回合真气 +2。',
    hooks: { firstTurnEnergy: 2 }
  });
  def('rl_lianhua', {
    name: '九品莲台', tier: 'uncommon', art: '莲',
    desc: '回合结束时若未受伤害，回复 3 点生命。',
    hooks: { noDamageHeal: 3 }
  });
  def('rl_tongpi', {
    name: '铜皮铁骨', tier: 'uncommon', art: '铜',
    desc: '战斗开始时获得 4 层反伤。',
    hooks: { startBuff: { thorns: 4 } }
  });
  def('rl_xingjun', {
    name: '星君玉印', tier: 'uncommon', art: '印',
    desc: '每打出 5 张牌，抽 1 张牌。',
    hooks: { everyNCardsDraw: 5 }
  });

  def('rl_taishang', {
    name: '太上老君炉', tier: 'rare', art: '炉',
    desc: '每回合开始额外获得 1 点真气（上限）。',
    hooks: { extraEnergy: 1 }
  });
  def('rl_ruyi2', {
    name: '如意宝珠', tier: 'rare', art: '宝',
    desc: '每回合打出的第一张牌费用为 0。',
    hooks: { firstCardFree: true }
  });
  def('rl_xitian', {
    name: '西天取经图', tier: 'rare', art: '图',
    desc: '每场战斗结束后，获得额外 15 铜钱。',
    hooks: { goldAfterFight: 15 }
  });
  def('rl_jiuzhuan', {
    name: '九转还魂丹', tier: 'rare', art: '还',
    desc: '死亡时以 30% 生命复活一次（每局一次）。',
    hooks: { revive: 0.3 }
  });
  def('rl_qiankun', {
    name: '乾坤袋', tier: 'rare', art: '乾',
    desc: '每场战斗开始时，将 1 张随机法宝牌加入手牌。',
    hooks: { startRandomCard: 1 }
  });

  def('rl_zhantan', {
    name: '旃檀功德佛印', tier: 'boss', art: '佛',
    desc: '最大生命 +25，每回合开始额外抽 1 张牌。',
    hooks: { maxHp: 25, extraDraw: 1 }
  });
  def('rl_douzhansheng', {
    name: '斗战胜佛印', tier: 'boss', art: '胜',
    desc: '力量 +3，暴击率 +20%。',
    hooks: { startBuff: { strength: 3, crit: 2 } }
  });
  def('rl_jingtan', {
    name: '净坛使者印', tier: 'boss', art: '净',
    desc: '获得时回复满血，最大生命 +18，每回合 +1 真气。',
    hooks: { maxHp: 18, extraEnergy: 1, fullHeal: true }
  });
  def('rl_baliu', {
    name: '八宝金身印', tier: 'boss', art: '八',
    desc: '战斗开始时获得 10 点格挡与 3 层罡气。',
    hooks: { startBlock: 10, startBuff: { gangQi: 3 } }
  });

  def('rl_xinmo', {
    name: '心魔缠身', tier: 'curse', art: '魔',
    desc: '最大生命 -8，但每回合额外获得 1 点真气。',
    hooks: { maxHp: -8, extraEnergy: 1 }
  });

  R.get = function (id) { return R.DB[id]; };

  R.pool = function (opts) {
    opts = opts || {};
    var out = [];
    for (var id in R.DB) {
      var d = R.DB[id];
      if (d.tier === 'starter' || d.tier === 'boss' || d.tier === 'curse') continue;
      if (opts.tier && d.tier !== opts.tier) continue;
      if (opts.exclude && opts.exclude.indexOf(id) >= 0) continue;
      out.push(id);
    }
    return out;
  };

  R.roll = function (rng, exclude, bias) {
    var pool = R.pool({ exclude: exclude });
    return rng.weighted(pool, function (id) {
      var t = R.DB[id].tier;
      return t === 'common' ? 60 : t === 'uncommon' ? 30 : 10;
    });
  };

  R.bossPool = function () { return ['rl_zhantan', 'rl_douzhansheng', 'rl_jingtan', 'rl_baliu']; };
})();
