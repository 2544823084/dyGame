/* 局内进程：地图生成、节点推进、奖励、商店、休整 */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util, C = XY.cards, R = XY.relics, EV = XY.events, CH = XY.characters, EN = XY.enemies;

  var RUN = (XY.run = {});

  RUN.ACTS = [
    { id: 1, name: '白虎岭', sub: '第一至三十难', color: '#7a9e5a', bg: ['#20301f', '#0d1410'], mobsCh: 1 },
    { id: 2, name: '火云洞', sub: '第三十一至六十难', color: '#b8503a', bg: ['#331a17', '#120a09'], mobsCh: 2 },
    { id: 3, name: '火焰山', sub: '第六十一至八十难', color: '#a8792f', bg: ['#2f2418', '#100c08'], mobsCh: 3 }
  ];
  RUN.FINAL = { id: 4, name: '灵山', sub: '第八十一难', color: '#c9a227', bg: ['#2a2418', '#0e0b06'] };

  RUN.ROWS = 9;
  RUN.SLOTS = 3;

  RUN.create = function (charId, seed) {
    var ch = CH.get(charId);
    var rng = U.rng(seed);
    var run = {
      seed: seed,
      charId: charId,
      char: ch,
      rngState: seed,
      hp: ch.hp, maxHp: ch.hp,
      gold: ch.gold,
      deck: [],
      relics: [ch.startingRelic],
      act: 0,
      map: null,
      nodeId: null,
      visited: [],
      seenEvents: [],
      floor: 0,
      hard: 0,
      healfight: 0,
      bossKilled: [],
      totalDmg: 0,
      dead: false,
      won: false,
      revived: false,
      reviveCount: 0,
      startedAt: Date.now()
    };
    for (var i = 0; i < ch.starter.length; i++) run.deck.push(C.make(ch.starter[i], 0));
    /* 起始法宝的 maxHp 加成 */
    RUN.applyRelic(run, ch.startingRelic, true);
    /* 侧边栏复访礼包（每天一次） */
    if (XY.platform && XY.platform.hasSidebarGift && XY.platform.hasSidebarGift()) {
      if (XY.platform.claimSidebarGift()) {
        run.gold += 50;
        var giftId = C.roll(rng, charId, 1, { luck: 1.6 })[0];
        run.deck.push(C.make(giftId, 0));
        run.sidebarGift = { gold: 50, card: giftId };
      }
    }
    RUN.genAct(run);
    return run;
  };

  /* ---------------- 地图 ---------------- */
  RUN.genAct = function (run) {
    run.rng = run.rng || U.rng(run.seed || 1);
    var rng = run.rng;
    var isFinal = false;
    var actDef = RUN.ACTS[run.act] || RUN.FINAL;
    if (run.act >= 3) isFinal = true;

    var nodes = [];
    var grid = [];
    var rows = isFinal ? 3 : RUN.ROWS;

    for (var r = 0; r < rows; r++) {
      grid[r] = [];
      for (var s = 0; s < RUN.SLOTS; s++) grid[r][s] = null;
    }

    function typeFor(r, s) {
      if (r === 0) return 'battle';
      if (r === rows - 1 && !isFinal) return 'boss';
      if (isFinal) return r === rows - 1 ? 'final' : (r === 0 ? 'battle' : 'elite');

      var roll = rng();
      var canElite = r >= 3;
      var canRest = r >= 5;
      var canShop = r >= 3;
      if (roll < 0.46) return 'battle';
      if (roll < 0.60) return 'event';
      if (canElite && roll < 0.74) return 'elite';
      if (canRest && roll < 0.86) return 'rest';
      if (canShop && roll < 0.94) return 'shop';
      return 'event';
    }

    for (var r2 = 0; r2 < rows; r2++) {
      var count;
      if (r2 === 0) count = 2;
      else if (r2 === rows - 1) count = 1;
      else count = rng.int(1, 3);
      var slots = [];
      if (count >= 3) slots = [0, 1, 2];
      else if (count === 2) slots = rng() < 0.5 ? [0, 1] : [1, 2];
      else slots = [rng.int(0, 2)];

      for (var si = 0; si < slots.length; si++) {
        var s2 = slots[si];
        var t = typeFor(r2, s2);
        var n = {
          id: 'n' + r2 + '_' + s2,
          row: r2, slot: s2, type: t,
          next: [], prev: [], done: false,
          jitter: 0
        };
        grid[r2][s2] = n;
        nodes.push(n);
      }
    }

    /* 连边 */
    for (var r3 = 0; r3 < rows - 1; r3++) {
      var cur = grid[r3].filter(Boolean);
      var nxt = grid[r3 + 1].filter(Boolean);
      for (var ci = 0; ci < cur.length; ci++) {
        var c0 = cur[ci];
        var cands = nxt.filter(function (n) { return Math.abs(n.slot - c0.slot) <= 1; });
        if (!cands.length) cands = nxt.slice();
        var pick = cands.length <= 2 ? cands.slice() : cands.slice(0, 2);
        if (cands.length > 2) { pick = [cands[rng.int(0, cands.length - 1)]]; }
        for (var p = 0; p < pick.length; p++) {
          c0.next.push(pick[p].id);
          pick[p].prev.push(c0.id);
        }
      }
      /* 保证每个 next 节点至少有一条入边 */
      for (var ni = 0; ni < nxt.length; ni++) {
        if (!nxt[ni].prev.length) {
          var near = cur.slice().sort(function (a, b) { return Math.abs(a.slot - nxt[ni].slot) - Math.abs(b.slot - nxt[ni].slot); });
          var src = near[0];
          src.next.push(nxt[ni].id);
          nxt[ni].prev.push(src.id);
        }
      }
    }

    /* 分配内容 */
    var usedEnc = {};
    for (var i2 = 0; i2 < nodes.length; i2++) {
      var nd = nodes[i2];
      if (nd.type === 'battle') {
        var pool = EN.encountersFor(actDef.mobsCh || 3, 'normal').filter(function (e) { return !usedEnc[e.id]; });
        if (!pool.length) pool = EN.encountersFor(actDef.mobsCh || 3, 'normal');
        var e2 = rng.pick(pool);
        usedEnc[e2.id] = 1;
        nd.enc = e2.id;
      } else if (nd.type === 'elite') {
        var poolE = EN.encountersFor(actDef.mobsCh || 3, 'elite');
        nd.enc = rng.pick(poolE).id;
      } else if (nd.type === 'boss') {
        var poolB = EN.encountersFor(actDef.mobsCh || 3, 'boss');
        nd.enc = rng.pick(poolB).id;
      } else if (nd.type === 'final') {
        nd.enc = 'bfin';
      } else if (nd.type === 'event') {
        nd.event = EV.roll(rng, run.charId, run.seenEvents);
      } else if (nd.type === 'shop') {
        nd.shop = RUN.genShop(run, rng);
      } else if (nd.type === 'rest') {
        nd.rest = true;
      } else if (nd.type === 'treasure') {
        nd.treasure = { relic: R.roll(rng, run.relics) };
      }
    }

    run.map = { act: run.act, name: actDef.name, sub: actDef.sub, rows: rows, nodes: nodes, grid: grid, final: isFinal };
    run.nodeId = null;
    run.available = null;
    RUN.recomputeAvailable(run);
  };

  RUN.nodeById = function (run, id) {
    if (!run.map) return null;
    for (var i = 0; i < run.map.nodes.length; i++) if (run.map.nodes[i].id === id) return run.map.nodes[i];
    return null;
  };

  RUN.recomputeAvailable = function (run) {
    var avail = [];
    if (!run.nodeId) {
      /* 起点：第一排 */
      for (var i = 0; i < run.map.nodes.length; i++) if (run.map.nodes[i].row === 0) avail.push(run.map.nodes[i].id);
    } else {
      var cur = RUN.nodeById(run, run.nodeId);
      if (cur) avail = cur.next.slice();
    }
    run.available = avail;
  };

  RUN.enterNode = function (run, id) {
    var n = RUN.nodeById(run, id);
    if (!n) return null;
    run.nodeId = id;
    run.floor++;
    if (run.visited.indexOf(id) < 0) run.visited.push(id);
    return n;
  };

  RUN.finishNode = function (run) {
    RUN.recomputeAvailable(run);
  };

  RUN.nextAct = function (run) {
    run.act++;
    RUN.genAct(run);
    return run.act < 3;
  };

  RUN.actOfNode = function (run, node) {
    return RUN.ACTS[run.map.act] || RUN.FINAL;
  };

  /* ---------------- 卡牌操作 ---------------- */
  RUN.addCard = function (run, id, up) {
    run.deck.push(C.make(id, up ? 1 : 0));
  };
  RUN.removeCard = function (run, uid) {
    for (var i = 0; i < run.deck.length; i++) {
      if (run.deck[i].uid === uid) { run.deck.splice(i, 1); return true; }
    }
    return false;
  };
  RUN.upgradeCard = function (run, uid) {
    for (var i = 0; i < run.deck.length; i++) {
      if (run.deck[i].uid === uid && !run.deck[i].up) { run.deck[i].up = 1; return true; }
    }
    return false;
  };
  RUN.upgradable = function (run) {
    var out = [];
    for (var i = 0; i < run.deck.length; i++) if (!run.deck[i].up && C.DB[run.deck[i].id] && C.DB[run.deck[i].id].u) out.push(run.deck[i]);
    return out;
  };
  RUN.hasCard = function (run, id) {
    for (var i = 0; i < run.deck.length; i++) if (run.deck[i].id === id) return true;
    return false;
  };

  /* ---------------- 法宝 ---------------- */
  RUN.applyRelic = function (run, id, silent) {
    var d = R.get(id);
    if (!d || !d.hooks) return;
    var h = d.hooks;
    if (h.maxHp) { run.maxHp += h.maxHp; run.hp = Math.min(run.hp + Math.max(0, h.maxHp), run.maxHp); }
    if (h.fullHeal) run.hp = run.maxHp;
  };

  RUN.addRelic = function (run, id) {
    if (run.relics.indexOf(id) >= 0) return false;
    run.relics.push(id);
    RUN.applyRelic(run, id);
    return true;
  };
  RUN.removeRelic = function (run, id) {
    var i = run.relics.indexOf(id);
    if (i >= 0) { run.relics.splice(i, 1); return true; }
    return false;
  };

  /* ---------------- 奖励 ---------------- */
  RUN.goldReward = function (run, kind, rng) {
    rng = rng || run.rng;
    if (kind === 'boss') return rng.int(60, 80);
    if (kind === 'final') return 0;
    if (kind === 'elite') return rng.int(25, 38);
    return rng.int(10, 20);
  };

  RUN.cardChoices = function (run, rng, n, rarityBias) {
    rng = rng || run.rng;
    var luck = 1 + (run.act * 0.35) + (rarityBias || 0);
    return C.roll(rng, run.charId, n || 3, { luck: luck });
  };

  /* ---------------- 商店 ---------------- */
  RUN.genShop = function (run, rng) {
    rng = rng || run.rng;
    var cards = [];
    var luck = 1 + run.act * 0.3;
    var ids = C.roll(rng, run.charId, 5, { luck: luck });
    for (var i = 0; i < ids.length; i++) {
      var d = C.DB[ids[i]];
      var price = d.cost * 22 + rng.int(10, 30) + (d.rarity === 'rare' ? 40 : d.rarity === 'uncommon' ? 18 : 0);
      cards.push({ id: ids[i], price: Math.round(price / 5) * 5, bought: false });
    }
    var relics = [];
    var rid = R.roll(rng, run.relics);
    var rid2 = R.roll(rng, run.relics.concat([rid]));
    relics.push({ id: rid, price: 140 + rng.int(0, 40), bought: false });
    relics.push({ id: rid2, price: 160 + rng.int(0, 40), bought: false });
    return {
      cards: cards, relics: relics,
      removePrice: 60 + run.act * 15,
      removeUsed: false
    };
  };

  /* ---------------- 休整 ---------------- */
  RUN.restHeal = function (run) {
    var amt = Math.round(run.maxHp * 0.30);
    run.hp = Math.min(run.maxHp, run.hp + amt);
    return amt;
  };

  /* ---------------- 事件结算 ---------------- */
  RUN.applyEffects = function (run, effects, rng) {
    var log = [];
    rng = rng || run.rng;
    for (var i = 0; i < effects.length; i++) {
      var e = effects[i];
      if (e.heal) { var b = run.hp; run.hp = Math.min(run.maxHp, run.hp + e.heal); log.push({ k: 'heal', n: run.hp - b }); }
      if (e.hurt) { run.hp = Math.max(1, run.hp - e.hurt); log.push({ k: 'hurt', n: e.hurt }); }
      if (e.maxhp) { run.maxHp = Math.max(10, run.maxHp + e.maxhp); if (e.maxhp > 0) run.hp += 0; log.push({ k: 'maxhp', n: e.maxhp }); }
      if (e.gold) { run.gold = Math.max(0, run.gold + e.gold); log.push({ k: 'gold', n: e.gold }); }
      if (e.healfight) { run.healfight += e.healfight; log.push({ k: 'healfight', n: e.healfight }); }
      if (e.card === 'random') {
        var id = C.roll(rng, run.charId, 1, { luck: 1.4 })[0];
        RUN.addCard(run, id); log.push({ k: 'card', id: id });
      } else if (e.card === 'rare') {
        var pool = C.pool(run.charId, {}).filter(function (c) { return C.DB[c].rarity === 'rare'; });
        var id2 = rng.pick(pool);
        RUN.addCard(run, id2); log.push({ k: 'card', id: id2 });
      } else if (e.card && e.card.id) {
        RUN.addCard(run, e.card.id); log.push({ k: 'card', id: e.card.id });
      }
      if (e.relic === 'random') {
        var rid = R.roll(rng, run.relics);
        RUN.addRelic(run, rid); log.push({ k: 'relic', id: rid });
      } else if (e.relic) { RUN.addRelic(run, e.relic); log.push({ k: 'relic', id: e.relic }); }
      if (e.curse) { RUN.addCard(run, e.curse); log.push({ k: 'curse', id: e.curse }); }
      if (e.removeCard) log.push({ k: 'remove', flag: true });
      if (e.fight) log.push({ k: 'fight', kind: e.fight });
    }
    run.hp = Math.min(run.hp, run.maxHp);
    return log;
  };

  /* ---------------- 存档 ---------------- */
  RUN.serialize = function (run) {
    return {
      v: 1, seed: run.seed, charId: run.charId, hp: run.hp, maxHp: run.maxHp,
      gold: run.gold, deck: run.deck.map(function (c) { return { id: c.id, up: c.up, uid: c.uid }; }),
      relics: run.relics.slice(), act: run.act, nodeId: run.nodeId, visited: run.visited.slice(),
      seenEvents: run.seenEvents.slice(), floor: run.floor, healfight: run.healfight,
      map: run.map, available: run.available, rngState: run.rng.__state || 0,
      startedAt: run.startedAt, bossKilled: run.bossKilled,
      revived: !!run.revived, reviveCount: run.reviveCount || 0
    };
  };

  RUN.deserialize = function (data) {
    var run = U.copy(data);
    run.char = CH.get(run.charId);
    run.rng = U.rng((data.seed || 1) + data.floor * 977 + (data.nodeId ? data.nodeId.length * 31 : 0));
    run.map = data.map;
    run.available = data.available;
    run.dead = false;
    run.won = false;
    run.revived = !!data.revived;
    run.reviveCount = data.reviveCount || 0;
    return run;
  };
})();
