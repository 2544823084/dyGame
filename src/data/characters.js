/* 可选角色（师徒四人） */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var CH = (XY.characters = {});

  CH.list = ['wukong', 'bajie', 'shaseng', 'tangseng'];

  CH.DB = {
    wukong: {
      id: 'wukong', name: '孙悟空', title: '齐天大圣', art: 'wukong',
      hp: 72, energy: 3, draw: 5, gold: 99,
      tag: '爆发', color: '#e8703c',
      desc: '进攻至上。伤害牌多、暴击与连击成长快，代价是血薄。',
      play: '适合喜欢高爆发、快节奏的玩家',
      starter: ['wk_strike', 'wk_strike', 'wk_strike', 'wk_strike', 'wk_defend', 'wk_defend', 'wk_defend', 'wk_defend', 'wk_dingshen', 'wk_jindou'],
      startingRelic: 'rl_jingubang',
      unlock: null
    },
    bajie: {
      id: 'bajie', name: '猪八戒', title: '天蓬元帅', art: 'bajie',
      hp: 90, energy: 3, draw: 5, gold: 99,
      tag: '坚韧', color: '#5b8fd6',
      desc: '血厚耐揍，靠回复与蛮力打长线，越拖越强。',
      play: '适合稳健推进、容错率高的玩家',
      starter: ['bj_strike', 'bj_strike', 'bj_strike', 'bj_strike', 'bj_defend', 'bj_defend', 'bj_defend', 'bj_defend', 'bj_chibao', 'bj_manli'],
      startingRelic: 'rl_jiuchi',
      unlock: null
    },
    shaseng: {
      id: 'shaseng', name: '沙悟净', title: '卷帘大将', art: 'shaseng',
      hp: 82, energy: 3, draw: 5, gold: 99,
      tag: '守御', color: '#4fb08a',
      desc: '以守代攻，格挡与反伤构筑，把伤害原样还回去。',
      play: '适合喜欢运营、算账的玩家',
      starter: ['ss_strike', 'ss_strike', 'ss_strike', 'ss_strike', 'ss_strike', 'ss_defend', 'ss_defend', 'ss_defend', 'ss_defend', 'ss_fanji'],
      startingRelic: 'rl_liushazhu',
      unlock: null
    },
    tangseng: {
      id: 'tangseng', name: '唐三藏', title: '取经人', art: 'tangseng',
      hp: 64, energy: 3, draw: 5, gold: 99,
      tag: '辅助', color: '#c9a227',
      desc: '自身脆弱，但削弱与增益极强，靠佛光续命。高难度首选。',
      play: '适合熟悉系统、追求上限的玩家',
      starter: ['ts_strike', 'ts_strike', 'ts_strike', 'ts_strike', 'ts_defend', 'ts_defend', 'ts_defend', 'ts_defend', 'ts_jingu', 'ts_daci'],
      startingRelic: 'rl_jiaosha',
      unlock: null
    }
  };

  CH.get = function (id) { return CH.DB[id]; };
})();
