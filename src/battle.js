/* 战斗引擎：纯逻辑 + 步骤队列（便于逐帧演绎动画） */
var XY = (globalThis.XY = globalThis.XY || {});

(function () {
  var U = XY.util, C = XY.cards, KW = XY.keywords, E = XY.enemies, R = XY.relics;

  var B = (XY.battle = {});
  var HAND_MAX = 10;

  /* ---------------- 实体 ---------------- */
  function makePlayer(run) {
    var p = {
      isPlayer: true, name: run.char.name, art: run.char.art,
      hp: run.hp, maxHp: run.maxHp, block: 0, buffs: {}, alive: true, idx: -1
    };
    return p;
  }

  function makeEnemy(rng, mobId, idx, scale) {
    var d = E.get(mobId);
    var hp = E.rollHp(rng, mobId, scale);
    return {
      id: mobId, idx: idx, name: d.name, art: d.art, tint: d.tint, tier: d.tier,
      hp: hp, maxHp: hp, block: 0, buffs: {}, alive: true,
      acts: d.acts, actIdx: rng.int(0, d.acts.length - 1), boss: !!d.boss,
      isPlayer: false, shake: 0
    };
  }

  /* ---------------- 创建 ---------------- */
  B.create = function (run, enc, rng) {
    rng = rng || U.rng((Date.now() ^ (run.floor * 7919)) & 0x7fffffff);
    var b = {
      run: run, rng: rng, enc: enc,
      player: null, enemies: [],
      turn: 0, energy: 0, energyMax: run.char.energy,
      drawPile: [], hand: [], discard: [], exhaust: [],
      pending: [], phase: 'init', over: false, result: null,
      vfx: [], log: [], playedThisTurn: 0,
      flags: {}, stats: { dmgDealt: 0, dmgTaken: 0, cardsPlayed: 0, turns: 0 }
    };
    b.shuffle = function (arr) {
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(b.rng() * (i + 1));
        var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    };

    b.player = makePlayer(run);
    var scale = enc.scale || 1;
    for (var i = 0; i < enc.mobs.length; i++) b.enemies.push(makeEnemy(rng, enc.mobs[i], i, scale));

    /* 牌库 */
    for (var k = 0; k < run.deck.length; k++) b.drawPile.push(C.make(run.deck[k].id, run.deck[k].up));
    rng.shuffle(b.drawPile);

    /* 法宝：战斗开始 */
    var relics = run.relics || [];
    for (var r = 0; r < relics.length; r++) {
      var h = R.get(relics[r]);
      if (!h || !h.hooks) continue;
      if (h.hooks.maxHp) { /* 已在 run 阶段应用 */ }
      if (h.hooks.startBuff) for (var bk in h.hooks.startBuff) addBuff(b.player, bk, h.hooks.startBuff[bk], true);
      if (h.hooks.startBlock) addBlock(b.player, h.hooks.startBlock, true);
    }
    b.flags.startBlock = 0;
    for (var r2 = 0; r2 < relics.length; r2++) {
      var h2 = R.get(relics[r2]);
      if (h2 && h2.hooks && h2.hooks.startBlock) b.flags.startBlock += h2.hooks.startBlock;
    }
    /* 敌人初始被动 */
    for (var e = 0; e < b.enemies.length; e++) {
      var def = E.get(b.enemies[e].id);
      if (def.passives) for (var pk in def.passives) addBuff(b.enemies[e], pk, def.passives[pk], true);
    }
    /* 开局削弱敌人 */
    for (var r3 = 0; r3 < relics.length; r3++) {
      var h3 = R.get(relics[r3]);
      if (h3 && h3.hooks && h3.hooks.startEnemyDebuff) {
        for (var ei = 0; ei < b.enemies.length; ei++)
          for (var dk in h3.hooks.startEnemyDebuff) addBuff(b.enemies[ei], dk, h3.hooks.startEnemyDebuff[dk], true);
      }
    }

    B.refreshIntents(b);
    B.startPlayerTurn(b, true);
    return b;
  };

  /* ---------------- 工具 ---------------- */
  function addBuff(ent, key, n, silent) {
    if (!n) return;
    if (!KW[key]) return;
    ent.buffs[key] = U.clamp((ent.buffs[key] || 0) + n, KW[key].min === 0 ? 0 : -999, KW.MAX);
    if (ent.buffs[key] <= 0 && KW[key].min === 0) delete ent.buffs[key];
    if (!silent && XY.battle.__onLog) XY.battle.__onLog(ent, key, n);
  }
  B.addBuff = addBuff;

  function addBlock(ent, n, silent) {
    if (n <= 0) return 0;
    var ab = ent.buffs.armorBreak || 0;
    var gain = Math.max(0, n - ab);
    ent.block += gain;
    if (gain > 0) B.pushVfx({ t: 'block', who: B.who(ent) });
    return gain;
  }

  B.pushVfx = function (v) {
    var b = B.__current;
    if (b) b.vfx.push(v);
  };

  B.who = function (ent) {
    if (!ent) return 'p';
    return ent.isPlayer ? 'p' : 'e' + ent.idx;
  };

  B.find = function (b, who) {
    if (who === 'p') return b.player;
    var i = parseInt(who.slice(1), 10);
    return b.enemies[i];
  };

  function aliveEnemies(b) {
    var out = [];
    for (var i = 0; i < b.enemies.length; i++) if (b.enemies[i].alive) out.push(b.enemies[i]);
    return out;
  }
  B.aliveEnemies = aliveEnemies;

  /* ---------------- 伤害计算 ---------------- */
  function outDmg(base, src, opts) {
    opts = opts || {};
    var d = base + (src.buffs.strength || 0);
    if (src.buffs.weak) d *= 0.75;
    if (opts.chargeMult) d *= opts.chargeMult;
    return Math.max(0, Math.floor(d));
  }

  function inDmg(d, tgt, opts) {
    opts = opts || {};
    var v = d;
    if (tgt.buffs.vulnerable) v *= 1.5;
    if (opts.crit) v *= 1.6;
    v = Math.floor(v);
    var prot = tgt.buffs.protection || 0;
    if (prot > 0) v = Math.max(1, v - prot);
    return Math.max(0, v);
  }

  /** 对敌人造成伤害 */
  B.hitEnemy = function (b, ent, amount, opts) {
    opts = opts || {};
    if (!ent.alive) return 0;
    var dmg = inDmg(amount, ent, opts);
    if (opts.raw) {
      ent.hp -= dmg;
    } else {
      var absorbed = Math.min(ent.block, dmg);
      ent.block -= absorbed;
      ent.hp -= (dmg - absorbed);
    }
    b.stats.dmgDealt += dmg;
    ent.shake = 1;
    B.pushVfx({ t: 'float', who: B.who(ent), text: String(dmg), color: opts.crit ? '#ffd166' : '#ffe9e0', big: opts.crit || dmg > 18 });
    B.pushVfx({ t: 'shake', power: opts.crit ? 10 : 4 });
    if (ent.buffs.thorns && !opts.noThorns && opts.melee !== false) {
      var th = ent.buffs.thorns;
      if (th > 0) B.hitPlayer(b, th, { raw: true, noThorns: true, fromThorns: true });
    }
    if (ent.hp <= 0) { ent.hp = 0; killEnemy(b, ent); }
    return dmg;
  };

  /** 对玩家造成伤害 */
  B.hitPlayer = function (b, amount, opts) {
    opts = opts || {};
    var p = b.player;
    if (!p.alive) return 0;
    var dmg = inDmg(amount, p, opts);
    if (opts.raw) {
      p.hp -= dmg;
    } else {
      var absorbed = Math.min(p.block, dmg);
      p.block -= absorbed;
      p.hp -= (dmg - absorbed);
    }
    b.stats.dmgTaken += dmg;
    b.flags.tookDamage = true;
    B.pushVfx({ t: 'float', who: 'p', text: String(dmg), color: '#ff8a7a', big: dmg > 15 });
    B.pushVfx({ t: 'shake', power: Math.min(14, 4 + dmg * 0.3) });
    if (p.hp <= 0) { p.hp = 0; p.alive = false; }
    return dmg;
  };

  function killEnemy(b, ent) {
    ent.alive = false;
    B.pushVfx({ t: 'die', who: B.who(ent) });
    B.pushVfx({ t: 'shake', power: 12 });
    var alive = aliveEnemies(b);
    if (!alive.length) B.endBattle(b, true);
    else { ent.alive = false; B.refreshIntents(b); }
  }

  /* ---------------- 抽牌 / 弃牌 ---------------- */
  B.draw = function (b, n, opts) {
    for (var i = 0; i < n; i++) {
      if (b.hand.length >= HAND_MAX) break;
      if (!b.drawPile.length) {
        if (!b.discard.length) break;
        b.drawPile = b.shuffle(b.discard);
        b.discard = [];
        B.pushVfx({ t: 'shuffle' });
      }
      var card = b.drawPile.pop();
      b.hand.push(card);
      B.pushVfx({ t: 'draw' });
    }
  };

  B.discardHand = function (b) {
    while (b.hand.length) { b.discard.push(b.hand.pop()); }
  };

  /* ---------------- 回合 ---------------- */
  B.startPlayerTurn = function (b, first) {
    var p = b.player;
    if (!p.alive) return;
    b.turn++;
    b.stats.turns++;
    b.phase = 'player';
    b.playedThisTurn = 0;
    b.flags.tookDamage = false;
    b.flags.firstAttackUsed = false;
    b.flags.firstSkillUsed = false;
    b.flags.firstCardUsed = false;
    b.flags.cardCount = 0;

    B.pushVfx({ t: 'turnStart', turn: b.turn });

    /* 中毒 */
    if (p.buffs.poison) {
      var pois = p.buffs.poison;
      B.hitPlayer(b, pois, { raw: true });
      addBuff(p, 'poison', -1, true);
      if (!p.alive) { B.endBattle(b, false); return; }
    }
    /* 罡气 */
    if (p.buffs.gangQi) addBlock(p, p.buffs.gangQi, true);
    /* 上回合残留格挡清零（Cells 式：回合开始清空） */
    if (!first && p.block > 0) p.block = 0;
    if (first) p.block = 0;

    /* 真气 */
    var extraE = 0, extraD = 0, firstTurnE = 0, turnDmg = 0, startRandomCard = 0;
    for (var i = 0; i < (b.run.relics || []).length; i++) {
      var h = R.get(b.run.relics[i]);
      if (!h || !h.hooks) continue;
      if (h.hooks.extraEnergy) extraE += h.hooks.extraEnergy;
      if (h.hooks.extraDraw) extraD += h.hooks.extraDraw;
      if (h.hooks.firstTurnEnergy && b.turn === 1) firstTurnE += h.hooks.firstTurnEnergy;
      if (h.hooks.turnDamage) turnDmg += h.hooks.turnDamage;
      if (h.hooks.startRandomCard) startRandomCard += h.hooks.startRandomCard;
    }
    b.energyMax = b.run.char.energy + extraE;
    b.energy = b.energyMax + firstTurnE;

    /* 抽牌 */
    var drawN = b.run.char.draw + extraD + (p.buffs.insight || 0);
    B.draw(b, drawN);

    /* 法宝回合伤害 */
    if (turnDmg > 0) {
      var al = aliveEnemies(b);
      if (al.length) B.hitEnemy(b, b.rng.pick(al), turnDmg, { raw: false, melee: false });
    }
    /* 随机法宝牌 */
    for (var s = 0; s < startRandomCard; s++) {
      if (b.hand.length < HAND_MAX) {
        var pool = ['nt_pantao', 'nt_fengxi', 'nt_xiangmo', 'nt_yaohuo', 'nt_fangshen', 'nt_shengsheng'];
        b.hand.push(C.make(b.rng.pick(pool), 0));
      }
    }

    B.refreshIntents(b);
  };

  B.endPlayerTurn = function (b) {
    if (b.phase !== 'player' || b.over) return;
    b.phase = 'ending';
    B.step(b, function () { B.discardHand(b); }, 0.05);
    B.step(b, function () { playerTurnEnd(b); }, 0.12);
    B.step(b, function () { enemyPhase(b); }, 0.15);
  };

  function playerTurnEnd(b) {
    var p = b.player;
    /* 回春 */
    if (p.buffs.regen > 0) {
      B.healPlayer(b, p.buffs.regen);
      addBuff(p, 'regen', -1, true);
    }
    /* 燃烧 */
    if (p.buffs.burn > 0) {
      B.hitPlayer(b, p.buffs.burn, { raw: true });
      addBuff(p, 'burn', -1, true);
      if (!p.alive) { B.endBattle(b, false); return; }
    }
    /* 心魔：尘念 */
    var curseCount = 0;
    for (var i = 0; i < b.hand.length; i++) if (b.hand[i].id === 'curse_chennian') curseCount++;
    if (curseCount > 0) {
      B.hitPlayer(b, curseCount, { raw: true });
      if (!p.alive) { B.endBattle(b, false); return; }
    }
    /* 法宝：未受伤回复 */
    if (!b.flags.tookDamage) {
      for (var r = 0; r < (b.run.relics || []).length; r++) {
        var h = R.get(b.run.relics[r]);
        if (h && h.hooks && h.hooks.noDamageHeal) B.healPlayer(b, h.hooks.noDamageHeal);
      }
    }
    /* 玩家虚弱/易伤递减 */
    if (p.buffs.vulnerable > 0) addBuff(p, 'vulnerable', -1, true);
    if (p.buffs.weak > 0) addBuff(p, 'weak', -1, true);
    if (p.buffs.charge > 0) addBuff(p, 'charge', -1, true);
  }

  function enemyPhase(b) {
    var i = 0;
    function next() {
      while (i < b.enemies.length && !b.enemies[i].alive) i++;
      if (i >= b.enemies.length) {
        B.step(b, function () { B.startPlayerTurn(b); }, 0.15);
        return;
      }
      var e = b.enemies[i++];
      B.step(b, function () { enemyAct(b, e); }, e.actDelay || 0.30);
      B.step(b, next, 0.16);
    }
    b.phase = 'enemy';
    next();
  }

  function enemyAct(b, e) {
    if (!e.alive || b.over) return;
    if (e.buffs.stun > 0) {
      addBuff(e, 'stun', -1, true);
      B.pushVfx({ t: 'stunned', who: B.who(e) });
      return;
    }
    if (e.buffs.poison > 0) {
      B.hitEnemy(b, e, e.buffs.poison, { raw: true, noThorns: true });
      addBuff(e, 'poison', -1, true);
      if (!e.alive) return;
    }
    var act = e.acts[e.actIdx % e.acts.length];
    e.actIdx++;
    B.pushVfx({ t: 'enemyAct', who: B.who(e), name: act.name });

    if (act.i === 'attack' || act.i === 'attack_debuff' || act.i === 'attack_block') {
      var hits = act.hits || 1;
      for (var h = 0; h < hits; h++) {
        if (!e.alive || b.over) break;
        var raw = outDmg(act.dmg, e);
        var dealt = B.hitPlayer(b, raw);
        if (e.buffs.thorns && dealt > 0) B.hitEnemy(b, e, e.buffs.thorns, { raw: true, noThorns: true });
        if (!b.player.alive) { B.endBattle(b, false); return; }
      }
      if (act.debuff) for (var dk in act.debuff) addBuff(b.player, dk, act.debuff[dk]);
    }
    if (act.i === 'defend' || act.i === 'attack_block') {
      addBlock(e, act.blk || 0);
    }
    if (act.i === 'buff' && act.buff) {
      for (var bk in act.buff) addBuff(e, bk, act.buff[bk]);
    }
    if (act.i === 'debuff' && act.debuff) {
      for (var dk2 in act.debuff) addBuff(b.player, dk2, act.debuff[dk2]);
    }

    /* 敌人回合结束结算 */
    if (e.buffs.burn > 0) {
      B.hitEnemy(b, e, e.buffs.burn, { raw: true, noThorns: true });
      addBuff(e, 'burn', -1, true);
    }
    e.block = 0;
    if (e.buffs.vulnerable > 0) addBuff(e, 'vulnerable', -1, true);
    if (e.buffs.weak > 0) addBuff(e, 'weak', -1, true);
    B.refreshIntents(b);
  }

  /* ---------------- 意图 ---------------- */
  B.intentOf = function (b, e) {
    if (!e.alive) return null;
    if (e.buffs.stun > 0) return { type: 'stun' };
    var act = e.acts[e.actIdx % e.acts.length];
    var out = { type: act.i, name: act.name };
    if (act.dmg !== undefined) {
      var d = outDmg(act.dmg, e);
      var eff = inDmg(d, b.player, {});
      out.dmg = eff;
      out.hits = act.hits || 1;
    }
    if (act.blk) out.blk = act.blk + (e.buffs.dexterity || 0);
    if (act.debuff) out.debuff = act.debuff;
    if (act.buff) out.buff = act.buff;
    return out;
  };

  B.refreshIntents = function (b) {
    for (var i = 0; i < b.enemies.length; i++) b.enemies[i].intent = B.intentOf(b, b.enemies[i]);
  };

  /* ---------------- 打牌 ---------------- */
  B.canPlay = function (b, card, target) {
    if (b.phase !== 'player' || b.over) return false;
    var d = C.DB[card.id];
    if (!d || d.type === 'curse') return false;
    if (!card.free && b.energy < d.cost) return false;
    var hasTarget = false;
    var effs = C.effects(card);
    for (var i = 0; i < effs.length; i++) {
      if (effs[i].atk && !effs[i].aoe) hasTarget = true;
      if (effs[i].targetDebuff) hasTarget = true;
    }
    if (hasTarget && !target) return false;
    return true;
  };

  B.needsTarget = function (card) {
    var effs = C.effects(card);
    for (var i = 0; i < effs.length; i++) {
      if (effs[i].atk && !effs[i].aoe) return true;
      if (effs[i].targetDebuff) return true;
    }
    return false;
  };

  B.playCard = function (b, handIdx, target) {
    if (b.phase !== 'player' || b.over) return false;
    var card = b.hand[handIdx];
    if (!card) return false;
    var d = C.DB[card.id];
    if (!d) return false;
    if (d.type === 'curse') return false;

    /* 如意宝珠：首张免费 */
    var freeByRelic = false;
    if (!b.flags.firstCardUsed) {
      for (var r = 0; r < (b.run.relics || []).length; r++) {
        var h = R.get(b.run.relics[r]);
        if (h && h.hooks && h.hooks.firstCardFree) freeByRelic = true;
      }
    }
    if (!freeByRelic && b.energy < d.cost) return false;
    if (B.needsTarget(card) && !target) {
      var al = aliveEnemies(b);
      if (al.length === 1) target = al[0];
      else return false;
    }

    b.hand.splice(handIdx, 1);
    if (!freeByRelic) b.energy -= d.cost;
    b.flags.firstCardUsed = true;
    b.playedThisTurn++;
    b.flags.cardCount++;
    b.stats.cardsPlayed++;
    B.pushVfx({ t: 'card', id: card.id });

    var effs = C.effects(card);
    var exhaustSelf = false;
    var v = {};
    for (var key in (d.v || {})) v[key] = C.VAL(card, key);

    /* 蓄力 */
    var chargeMult = 1;
    if (d.type === 'attack' && b.player.buffs.charge) {
      chargeMult = 1 + 0.5 * b.player.buffs.charge;
      delete b.player.buffs.charge;
    }

    for (var i = 0; i < effs.length; i++) {
      var ef = effs[i];
      if (ef.atk) {
        var base = v[ef.atk] || 0;
        /* 格挡联动：沙僧的「以守代攻」核心 */
        if (ef.bonusIfBlock && b.player.block > 0) base += (typeof ef.bonusIfBlock === 'string' ? (v[ef.bonusIfBlock] || 0) : ef.bonusIfBlock);
        /* 格挡转伤害 */
        if (ef.atkFromBlock) base = Math.max(ef.min || 1, Math.floor(b.player.block * ef.atkFromBlock));
        var hits = ef.hits ? (v[ef.hits] || 1) : 1;
        var crit = false;
        var extraCrit = ef.critBonus || 0;
        var critChance = (b.player.buffs.crit || 0) * 0.1 + extraCrit;
        var targets = ef.aoe ? aliveEnemies(b) : (target ? [target] : aliveEnemies(b).slice(0, 1));
        for (var t2 = 0; t2 < targets.length; t2++) {
          for (var hh = 0; hh < hits; hh++) {
            var tgt = targets[t2];
            if (!tgt || !tgt.alive) continue;
            crit = b.rng() < critChance;
            var out = outDmg(base, b.player, { chargeMult: chargeMult });
            /* 法宝：首击加伤 */
            if (!b.flags.firstAttackUsed) {
              for (var rr = 0; rr < (b.run.relics || []).length; rr++) {
                var rh = R.get(b.run.relics[rr]);
                if (rh && rh.hooks && rh.hooks.firstAttackBonus) out += rh.hooks.firstAttackBonus;
              }
            }
            B.hitEnemy(b, tgt, out, { crit: crit });
            if (crit) B.pushVfx({ t: 'floatText', who: B.who(tgt), text: '暴击', color: '#ffd166' });
            if (ef.ifVulnDraw && tgt.buffs && tgt.buffs.vulnerable) B.draw(b, ef.ifVulnDraw);
            if (ef.deb) for (var dbk in ef.deb) {
              var dv = ef.deb[dbk];
              var amt = typeof dv === 'string' ? (v[dv] || 0) : dv;
              addBuff(tgt, dbk, amt);
            }
            if (!tgt.alive) break;
          }
        }
        if (!b.flags.firstAttackUsed) {
          b.flags.firstAttackUsed = true;
          var drawOnFirst = 0;
          for (var r4 = 0; r4 < (b.run.relics || []).length; r4++) {
            var rh4 = R.get(b.run.relics[r4]);
            if (rh4 && rh4.hooks && rh4.hooks.firstAttackDraw) drawOnFirst += rh4.hooks.firstAttackDraw;
          }
          if (drawOnFirst) B.draw(b, drawOnFirst);
        }
      }
      if (ef.blk) addBlock(b.player, v[ef.blk] || 0);
      if (ef.selfBuff) {
        var sb = ef.selfBuff;
        if (typeof sb === 'string') addBuff(b.player, sb, v[sb] || 0);
        else addBuff(b.player, sb[0], v[sb[1]] || 0);
      }
      if (ef.targetDebuff && target && target.alive) {
        addBuff(target, ef.targetDebuff, v[ef.targetDebuff] || 0);
      }
      if (ef.draw) B.draw(b, v[ef.draw] || 0);
      if (ef.heal) B.healPlayer(b, v[ef.heal] || 0);
      if (ef.maxhp) { b.run.maxHp += v[ef.maxhp] || 0; b.player.maxHp += v[ef.maxhp] || 0; }
      if (ef.loseHp) B.hitPlayer(b, ef.loseHp, { raw: true });
      if (ef.energy) b.energy += v[ef.energy] || 0;
      if (ef.thenDraw) B.draw(b, v[ef.thenDraw] || 0);
      if (ef.exhaust) exhaustSelf = true;
      if (ef.exhaustSelf) exhaustSelf = true;
    }

    /* 技能牌首张格挡 */
    if (d.type === 'skill' && !b.flags.firstSkillUsed) {
      b.flags.firstSkillUsed = true;
      for (var r5 = 0; r5 < (b.run.relics || []).length; r5++) {
        var rh5 = R.get(b.run.relics[r5]);
        if (rh5 && rh5.hooks && rh5.hooks.firstSkillBlock) addBlock(b.player, rh5.hooks.firstSkillBlock);
      }
    }
    /* 每 N 张抽 1 */
    for (var r6 = 0; r6 < (b.run.relics || []).length; r6++) {
      var rh6 = R.get(b.run.relics[r6]);
      if (rh6 && rh6.hooks && rh6.hooks.everyNCardsDraw) {
        if (b.flags.cardCount % rh6.hooks.everyNCardsDraw === 0) B.draw(b, 1);
      }
    }

    if (exhaustSelf || d.type === 'power') b.exhaust.push(card);
    else b.discard.push(card);

    if (!b.player.alive) { B.endBattle(b, false); return true; }
    if (!aliveEnemies(b).length) { B.endBattle(b, true); return true; }
    B.refreshIntents(b);
    return true;
  };

  B.healPlayer = function (b, n) {
    var p = b.player;
    var before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + n);
    if (p.hp > before) B.pushVfx({ t: 'float', who: 'p', text: '+' + (p.hp - before), color: '#8ef0a8' });
    return p.hp - before;
  };

  /* ---------------- 复活 ---------------- */
  B.revivePlayer = function (b, hp, handSize) {
    if (!b || !b.player) return false;
    B.__current = b;
    var p = b.player;
    var targetHp = Math.min(p.maxHp, Math.max(1, hp || Math.ceil(p.maxHp * 0.30)));
    var drawN = handSize === undefined ? 5 : handSize;

    p.hp = targetHp;
    p.alive = true;
    p.block = 0;
    if (b.run) b.run.hp = p.hp;

    b.over = false;
    b.result = null;
    b.pending.length = 0;
    b.phase = 'player';
    b.playedThisTurn = 0;
    b.flags.tookDamage = false;
    b.flags.firstAttackUsed = false;
    b.flags.firstSkillUsed = false;
    b.flags.firstCardUsed = false;
    b.flags.cardCount = 0;

    var extraE = 0;
    for (var i = 0; i < ((b.run && b.run.relics) || []).length; i++) {
      var h = R.get(b.run.relics[i]);
      if (h && h.hooks && h.hooks.extraEnergy) extraE += h.hooks.extraEnergy;
    }
    b.energyMax = b.run.char.energy + extraE;
    b.energy = b.energyMax;

    B.discardHand(b);
    B.draw(b, drawN);

    /* 保留敌人当前血量与状态，仅刷新意图展示 */
    B.refreshIntents(b);
    B.pushVfx({ t: 'revive', hp: p.hp });
    return true;
  };

  /* ---------------- 结束 ---------------- */
  B.endBattle = function (b, win) {
    if (b.over) return;
    b.over = true;
    b.phase = 'over';
    b.result = win ? 'win' : 'lose';
    B.pushVfx({ t: win ? 'win' : 'lose' });
  };

  /* ---------------- 步骤队列 ---------------- */
  B.step = function (b, fn, delay) {
    b.pending.push({ fn: fn, t: delay || 0 });
  };

  B.isBusy = function (b) { return b.pending.length > 0; };

  B.update = function (b, dt) {
    B.__current = b;
    if (b.pending.length) {
      var it = b.pending[0];
      it.t -= dt;
      if (it.t <= 0) {
        b.pending.shift();
        try { it.fn(); } catch (e) { if (globalThis.console) console.error('battle step error', e); }
      }
    }
    for (var i = 0; i < b.enemies.length; i++) {
      var e = b.enemies[i];
      if (e.shake > 0) e.shake = Math.max(0, e.shake - dt * 4);
    }
  };

  B.drainVfx = function (b) {
    if (!b.vfx.length) return null;
    return b.vfx.shift();
  };

})();
