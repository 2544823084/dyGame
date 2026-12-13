/* 关键词（状态）定义 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util;

  /* type: buff | debuff ；decay: 'turnEnd' 递减 | 'none' 常驻 */
  var KW = (XY.keywords = {
    strength: { name: '力量', icon: '力', color: '#ff5c5c', buff: true, decay: 'none', min: 0, desc: '每层使攻击伤害 +1。' },
    dexterity: { name: '身法', icon: '身', color: '#5ce0a0', buff: true, decay: 'none', min: 0, desc: '每层使获得的格挡 +1。' },
    gangQi: { name: '罡气', icon: '罡', color: '#8fb8ff', buff: true, decay: 'none', min: 0, desc: '每回合开始获得等量格挡。' },
    insight: { name: '神速', icon: '速', color: '#6fd0ff', buff: true, decay: 'none', min: 0, desc: '每回合开始时多抽等量牌。' },
    protection: { name: '护法', icon: '护', color: '#b8dcff', buff: true, decay: 'none', min: 0, desc: '受到的每次伤害减少等量（至少 1）。' },
    thorns: { name: '反伤', icon: '刺', color: '#ffa06b', buff: true, decay: 'none', min: 0, desc: '受到攻击时对攻击者造成等量伤害。' },
    crit: { name: '火眼', icon: '火', color: '#ffd166', buff: true, decay: 'none', min: 0, desc: '每层 +10% 暴击率，暴击伤害 ×1.6。' },
    regen: { name: '回春', icon: '愈', color: '#68e08a', buff: true, decay: 'turnEnd', min: 0, desc: '回合结束时回复等量生命，然后减少 1 层。' },
    charge: { name: '蓄力', icon: '蓄', color: '#ffb347', buff: true, decay: 'none', min: 0, desc: '下一张攻击牌伤害 ×(1 + 0.5×层数)，打出后清除。' },

    vulnerable: { name: '易伤', icon: '易', color: '#ff7a5c', buff: false, decay: 'turnEnd', min: 0, desc: '受到的伤害 +50%。' },
    weak: { name: '虚弱', icon: '弱', color: '#9b7bff', buff: false, decay: 'turnEnd', min: 0, desc: '造成的伤害 -25%。' },
    poison: { name: '中毒', icon: '毒', color: '#7ddc5a', buff: false, decay: 'poison', min: 0, desc: '回合开始受到等量伤害，然后减少 1 层。' },
    burn: { name: '燃烧', icon: '燃', color: '#ff9a3c', buff: false, decay: 'turnEnd', min: 0, desc: '回合结束时受到等量伤害，然后减少 1 层。' },
    armorBreak: { name: '破甲', icon: '破', color: '#c98a4b', buff: false, decay: 'turnEnd', min: 0, desc: '获得的格挡减少等量（至少 0）。' },
    stun: { name: '眩晕', icon: '晕', color: '#ffd166', buff: false, decay: 'none', min: 0, desc: '跳过下一次行动，然后清除。' },
    mark: { name: '妖气', icon: '妖', color: '#c56bff', buff: false, decay: 'none', min: 0, desc: '妖物积蓄的力量，层数越高越危险。' }
  });

  /* 允许的最大层数，防止数值爆炸 */
  KW.MAX = 999;

  KW.list = function (buffs, positive) {
    var out = [];
    for (var k in buffs) {
      if (!buffs[k]) continue;
      var d = KW[k];
      if (!d) continue;
      if (positive === true && !d.buff) continue;
      if (positive === false && d.buff) continue;
      out.push({ key: k, def: d, n: buffs[k] });
    }
    out.sort(function (a, b) {
      if (a.def.buff !== b.def.buff) return a.def.buff ? -1 : 1;
      return a.key < b.key ? -1 : 1;
    });
    return out;
  };
})();
