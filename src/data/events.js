/* 奇遇事件数据 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var EV = (XY.events = { DB: {} });

  function def(id, o) { o.id = id; EV.DB[id] = o; return o; }

  /*
    { id, title, art, text, choices:[ {label, hint, effects:[...], req:{gold:50}|null} ] }
    effects 与卡牌效果同构，但作用于 run（非战斗状态）
      { heal:n } { maxhp:n } { gold:n } { card:{id,up}|'random'} { removeCard:true }
      { relic:'random'|id } { curse:id } { fight:{enc:'boss', mobs:[]} }
  */

  def('ev_putao', {
    title: '葡萄仙翁', art: 'bailong',
    text: '“大圣，老朽此处有葡萄数枚，只是……需借你身上一缕精气。”',
    choices: [
      { label: '受其馈赠', hint: '回复 12 生命，获得 1 张随机卡牌', effects: [{ heal: 12 }, { card: 'random' }] },
      { label: '婉言谢绝', hint: '获得 40 铜钱', effects: [{ gold: 40 }] }
    ]
  });

  def('ev_renshendao', {
    title: '地仙之祖', art: 'wangmu',
    text: '五庄观前，人参果三千年一熟。童子捧果而来，仙气扑鼻。',
    choices: [
      { label: '食之', hint: '最大生命 +8，回复 10 生命', effects: [{ maxhp: 8 }, { heal: 10 }] },
      { label: '供奉师门', hint: '获得 1 件随机法宝', effects: [{ relic: 'random' }] }
    ]
  });

  def('ev_guanyin', {
    title: '观音点化', art: 'tangseng',
    text: '菩萨现于云间：“取经人，可愿以一心为众，弃一己之利？”',
    choices: [
      { label: '愿', hint: '最大生命 +6，每场战斗后多回 2 血', effects: [{ maxhp: 6 }, { healfight: 2 }] },
      { label: '谢过菩萨', hint: '获得 60 铜钱', effects: [{ gold: 60 }] }
    ]
  });

  def('ev_yaohuo', {
    title: '野火祭坛', art: 'honghaier',
    text: '荒山野庙，供桌上摆着一枚火红的舍利，吞下它或可增力，也或焚心。',
    choices: [
      { label: '吞火舍利', hint: '获得 1 张随机稀有卡，失去 6 生命', effects: [{ card: 'rare' }, { hurt: 6 }] },
      { label: '取走供银', hint: '获得 35 铜钱', effects: [{ gold: 35 }] },
      { label: '倒头便拜', hint: '回复 8 生命', effects: [{ heal: 8 }] }
    ]
  });

  def('ev_duzhu', {
    title: '毒瘴林', art: 'zhizhu',
    text: '林中雾气泛紫，走一步便多一分昏沉。前面有条极短的近路。',
    choices: [
      { label: '穿林而过', hint: '获得 80 铜钱，最大生命 -6', effects: [{ gold: 80 }, { maxhp: -6 }] },
      { label: '绕道而行', hint: '回复 6 生命', effects: [{ heal: 6 }] }
    ]
  });

  def('ev_jiushu', {
    title: '被打劫的书生', art: 'tangseng',
    text: '一介书生被山匪围住，哭着喊“师父救命”。',
    choices: [
      { label: '出手相救', hint: '立刻遭遇一场精英战，胜利后获得法宝', effects: [{ fight: 'elite' }] },
      { label: '当作未闻', hint: '获得 1 张心魔牌，铜钱 +20', effects: [{ curse: 'curse_xinmo' }, { gold: 20 }] }
    ]
  });

  def('ev_guizu', {
    title: '老龟渡河', art: 'bailong',
    text: '通天河畔，老龟道：“载你过河，只求一事——替我问问佛祖，我几时得脱本壳。”',
    choices: [
      { label: '应诺渡河', hint: '获得 1 件随机法宝', effects: [{ relic: 'random' }] },
      { label: '弃诺自渡', hint: '获得 1 张心魔牌，铜钱 +70', effects: [{ curse: 'curse_xinmo' }, { gold: 70 }] }
    ]
  });

  def('ev_shanmen', {
    title: '破败山门', art: 'shaseng',
    text: '残破的山门后是间旧禅房，佛前长明灯还未熄灭。',
    choices: [
      { label: '添油续灯', hint: '花费 40 铜钱，获得 1 件随机法宝', req: { gold: 40 }, effects: [{ gold: -40 }, { relic: 'random' }] },
      { label: '在蒲团上打坐', hint: '回复 14 生命', effects: [{ heal: 14 }] },
      { label: '搜走功德箱', hint: '获得 30 铜钱，获得 1 张心魔牌', effects: [{ gold: 30 }, { curse: 'curse_xinmo' }] }
    ]
  });

  def('ev_guhun', {
    title: '路旁孤魂', art: 'baigujing',
    text: '一位妇人拦路要饭，眼中没有倒影。',
    choices: [
      { label: '布施干粮', hint: '失去 20 铜钱，最大生命 +5', req: { gold: 20 }, effects: [{ gold: -20 }, { maxhp: 5 }] },
      { label: '以法治之', hint: '立刻遭遇一场普通战，胜利后移除 1 张牌', effects: [{ fight: 'normal' }] },
      { label: '绕开', hint: '无事发生', effects: [] }
    ]
  });

  def('ev_wukong', {
    title: '真假之问', art: 'wukong',
    text: '另一个你站在路上，笑得一模一样：“凭什么你是真的？”',
    choices: [
      { label: '一棒打过去', hint: '失去 8 生命，获得 1 张随机珍稀卡', effects: [{ hurt: 8 }, { card: 'rare' }] },
      { label: '以心照之', hint: '移除 1 张牌，最大生命 +4', effects: [{ removeCard: true }, { maxhp: 4 }] }
    ]
  });

  def('ev_baoguo', {
    title: '树上的果子', art: 'bajie',
    text: '树上的果子红得流汁，八戒已经在擦口水了。',
    choices: [
      { label: '摘来分食', hint: '全员回复 10 生命', effects: [{ heal: 10 }] },
      { label: '留着上路', hint: '获得 1 张蟠桃（回复 10）', effects: [{ card: { id: 'nt_pantao' } }] }
    ]
  });

  def('ev_jinchan', {
    title: '金蝉脱壳', art: 'tangseng',
    text: '草丛里有一只蝉蜕，触之温润，似有佛音。',
    choices: [
      { label: '贴身收好', hint: '最大生命 +10，获得 1 张心魔牌', effects: [{ maxhp: 10 }, { curse: 'curse_chennian' }] },
      { label: '化而服之', hint: '回复满血', effects: [{ heal: 9999 }] }
    ]
  });

  EV.get = function (id) { return EV.DB[id]; };

  EV.roll = function (rng, ch, seen) {
    var pool = [];
    for (var id in EV.DB) {
      if (seen && seen.indexOf(id) >= 0) continue;
      pool.push(id);
    }
    if (!pool.length) for (var id2 in EV.DB) pool.push(id2);
    return rng.pick(pool);
  };
})();
