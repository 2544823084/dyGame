import type { Game, Player, Weapon } from './game.js';
import type { Scene } from './render.js';
import type { Interface } from './interface.js';
import type { Layout, Control } from './input.js';
import type { Glyph, BadgeStyle } from './ornament.js';
import { badge, glyph, gold, ivory, jade, panel } from './ornament.js';
import { controls } from './input.js';
import { arenaProjection } from './projection.js';
const dark = '#04131b';
const outline = { stroke: dark, weight: 'bold' } as const;
const left = { align: 'left', weight: 'bold' } as const;
function guidance(r: Scene, g: Game, p: Player) {
  const { z, X, Y } = arenaProjection(r, g);
  if (p.charge) {
    const path = g.aimPath(p),
      q = g.chargeInfo(p.charge.t);
    const color = p.charge.cancel
      ? '#ff7662'
      : q.full
        ? '#fff26c'
        : p.charge.t < 0.2
          ? '#adbec3'
          : '#fff5cd';
    let remaining = 9 - ((g.globalT * 63) % 18);
    for (let j = 1; j < path.length; j++) {
      const a = path[j - 1],
        b = path[j],
        dx = X(b.x) - X(a.x),
        dy = Y(b.y) - Y(a.y);
      const d = Math.hypot(dx, dy);
      for (; remaining < d; remaining += 18) {
        const start = Math.max(remaining, 0),
          end = Math.min(remaining + 11, d);
        if (end <= start) continue;
        r.line(
          X(a.x) + (dx * start) / d,
          Y(a.y) + (dy * start) / d,
          X(a.x) + (dx * end) / d,
          Y(a.y) + (dy * end) / d,
          3,
          color,
          0.9,
        );
      }
      remaining -= d;
      if (remaining > 7) remaining -= 18;
    }
    const end = path[path.length - 1],
      near = path[path.length - 2];
    glyph(r, 'arrow', X(end.x), Y(end.y), 32, { rotation: Math.atan2(end.y - near.y, end.x - near.x) });
    if (q.full) r.image('halo', X(end.x), Y(end.y), 70, 70, { add: true });
  }
  const mark = g.skillPointer?.target;
  if (p.char === 3 && mark) {
    const diameter = 6 * z;
    r.image('arena:sigil', X(mark.x), Y(mark.y), diameter, diameter, {
      rotation: g.globalT,
      add: true,
      tint: 0xe09bff,
    });
  }
  for (const w of g.weapons) {
    if (!['out', 'return'].includes(w.state) || g.attacker(w) === p.id) continue;
    const s = w.speed * (p.char === 2 ? 0.55 : 0.35);
    if (
      g.dist(p, w) < s &&
      g.clearLine(w.x, w.y, p.x, p.y) &&
      g.segmentPoint(w.x, w.y, w.x + w.dx * s, w.y + w.dy * s, p.x, p.y).d < 1
    ) {
      const a = Math.atan2(w.y - p.y, w.x - p.x);
      const x = X(p.x) + 65 * Math.cos(a),
        y = Y(p.y) + 65 * Math.sin(a);
      glyph(r, 'arrow', x, y, 34, { rotation: a, tint: 0xff6633 });
      r.text('来袭', x, y + 21, 20, '#ff876c', outline);
    }
  }
}
function weaponStatus(p: Player, w: Weapon) {
  if (p.charge)
    return p.charge.cancel
      ? '松开取消'
      : p.charge.t > 2.3
        ? '蓄力衰减'
        : p.charge.t >= 1.5
          ? '满蓄力 · 松开投出'
          : '蓄力中';
  if (w.rally && w.state === 'out') return '弹反中';
  if (w.state === 'detained') return '被扣押 ' + Math.max(0, w.detainT).toFixed(1) + ' 秒';
  return (
    {
      held: '在手',
      out: '已投出',
      return: '回程',
      knocked: '击落',
      dropped: '落地',
      destroyed: '消散',
      melee: '挥击',
    }[w.state] || '在手'
  );
}
function bar(r: Scene, g: Game, p: Player) {
  const w = g.ownW(p),
    ch = g.CHARS[p.char];
  const x = r.left + 18,
    y = r.top + 9;
  panel(r, x + 163, y + 51, 326, 102, 'dark', 0.92);
  r.image('portrait' + p.char + '0', x + 48, y + 51, 72, 91);
  r.text(ch.name, x + 100, y + 24, 24, ivory, left);
  r.text('胜 ' + g.scores[p.id], x + 304, y + 24, 20, gold, { align: 'right' });
  const step = 206 / p.maxHp;
  for (let i = 0; i < p.maxHp; i++) {
    const filled = i < p.hp;
    r.rect(x + 100 + i * step, y + 47, step - 4, 13, filled ? '#4ad3a3' : '#425453');
    if (filled) r.rect(x + 100 + i * step, y + 47, step - 4, 3, '#cdffdf');
  }
  r.text(ch.weapon + ' · ' + weaponStatus(p, w), x + 100, y + 82, 20, gold, {
    align: 'left',
    maxWidth: 216,
  });
  const cx = (r.left + r.right) / 2,
    zone = g.zone;
  if (!zone) return;
  const delta = Math.ceil(zone.shrinkAt - g.roundT);
  r.image('strip', cx, y + 51, 568, 102);
  r.image('hairline', cx, y + 57, 464, 2);
  r.text('第 ' + g.round + ' 回合', cx - 134, y + 29, 24, ivory, { serif: true, weight: 'bold' });
  r.text(g.fmt(g.roundT), cx, y + 28, 34, gold, outline);
  r.text('存活 ' + g.aliveCount() + '/' + g.playerCount, cx + 134, y + 29, 24, ivory, {
    serif: true,
    weight: 'bold',
  });
  // Keep messages in the header instead of covering the edges of the arena.
  const message = g.feed[0];
  const ty = y + 79;
  const shrinking = zone.shrinking || delta <= 10;
  if (shrinking) {
    const alert = zone.shrinking
      ? '决战圈 ' + Math.ceil(zone.radius) + ' 米'
      : delta + ' 秒后缩圈';
    r.text(alert, message ? cx - 155 : cx, ty, 22, '#ffc389', outline);
  }
  if (message) {
    r.text(message.s, shrinking ? cx + 70 : cx, ty, 22, message.color, {
      ...outline,
      maxWidth: shrinking ? 290 : 450,
    });
  }
  if (message || shrinking) return;
  if (g.players[0].alive && g.state === 'playing' && g.roundT < 14 && g.tutorialStep < 3) {
    const tips = r.touch
      ? ['摇杆移动，拖动空白处转向', '按住投掷，拖动瞄准，松开出手', '侧移后点召回，回程也能伤敌']
      : ['WASD 移动，鼠标瞄准', '按住鼠标左键蓄力，松开投掷', '侧移后再点左键，召回也能伤敌'];
    r.text(tips[g.tutorialStep], cx, ty, 22, ivory, outline);
  } else {
    r.text('云海 · 双阙', cx, ty, 23, jade, { ...outline, serif: true });
  }
}
function touchHud(r: Scene, g: Game, p: Player, L: Layout) {
  const w = g.ownW(p);
  function roundBtn(
    b: Control,
    icon: Glyph | '',
    label: string,
    cd = 0,
    style: BadgeStyle = 'nav',
    diam = b.r * 2,
  ) {
    badge(r, b.x, b.y, diam, style, false, cd > 0 ? 0.64 : 0.84);
    if (icon && cd <= 0) glyph(r, icon, b.x, b.y - diam * 0.095, diam * 0.45);
    if (cd > 0) r.text(cd.toFixed(1), b.x, b.y - 16, 32, gold, outline);
    r.text(label, b.x, b.y + (icon ? diam * 0.177 : 0), diam > 150 ? 31 : 23, ivory, {
      ...outline,
      maxWidth: diam * 0.78,
    });
  }
  const j = L.joy;
  badge(r, j.x, j.y, j.r * 2, 'nav', false, 0.46);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    glyph(r, 'arrow', j.x + Math.cos(a) * 75, j.y + Math.sin(a) * 75, 35, { rotation: a, alpha: 0.65 });
  }
  badge(r, j.x + g.joy.dx * 60, j.y + g.joy.dy * 60, 90, 'aqua', false, 0.86);
  const out = w.state === 'out';
  roundBtn(
    L.main,
    out ? 'return' : 'throw',
    out ? '召回' : p.charge ? '蓄力' : w.state === 'held' ? '投掷' : weaponStatus(p, w),
    0,
    out ? 'aqua' : 'red',
  );
  roundBtn(L.melee, 'melee', g.isArmed(p) ? '挥击' : '拳击', p.meleeCd);
  roundBtn(L.skill, 'skill', '神技', p.skillCd, p.empowered ? 'red' : 'aqua');
  roundBtn(L.dodge, 'dodge', '闪避', p.dodgeCd);
  if (!p.charge && g.getPickup(p)) roundBtn(L.pick, '', '拾取', 0, 'aqua');
  if (p.artifact) roundBtn(L.artifact, '', p.artifact, 0, 'aqua');
  if (p.charge) roundBtn(L.cancel, 'close', '取消', 0, p.charge.cancel ? 'red' : 'nav');
}
function keysHud(r: Scene, g: Game, p: Player) {
  const w = g.ownW(p);
  const list: [string, string, number?][] = [
    ['WASD', '移动'],
    ['左键 / K', w.state === 'out' ? '召回' : '蓄力投掷'],
    ['J', '挥击弹反', p.meleeCd],
    ['空格', '闪避', p.dodgeCd],
    ['Q', g.CHARS[p.char].skill, p.skillCd],
    ['E', '拾取'],
    ['R', p.artifact || '法宝'],
  ];
  const widths = [151, 206, 158, 144, 171, 111, 119];
  const y = r.bottom - 49;
  const half = widths.reduce((a, b) => a + b) * 0.5;
  let x = r.w / 2 - half;
  r.image('strip', r.w / 2, y, half * 2 + 460, 81, { alpha: 0.98 });
  r.image('hairline', r.w / 2, y - 40, half * 2 + 160, 2, { alpha: 0.71 });
  list.forEach(([key, label, cd = 0], i) => {
    const w = [77, 91, 41, 63, 41, 41, 41][i];
    const active = cd > 0 || (i === 5 && !g.getPickup(p)) || (i === 6 && !p.artifact);
    panel(r, x + w / 2, y, w, 41, 'dark', active ? 0.6 : 1);
    r.text(key, x + w / 2, y, 19, gold, outline);
    r.text(cd > 0 ? cd.toFixed(1) + ' 秒' : label, x + w + 10, y, 20, active ? '#9aa8a7' : ivory, {
      align: 'left',
      stroke: dark,
    });
    x += widths[i];
  });
}
export function hud(ui: Interface) {
  const { r, g } = ui,
    h = g.players[0],
    p = g.players[g.observerId] || h;
  const mid = (r.left + r.right) / 2,
    L = controls(r, g),
    touch = r.touch;
  if (g.state === 'playing') guidance(r, g, p);
  bar(r, g, p);
  const d = touch ? 76 : 60,
    right = r.actionsRight - 24 - d / 2,
    y = r.top + 23 + d / 2;
  ui.icon('pause', 'pause', right, y, d, () => g.pauseGame());
  ui.icon('mute', g.muted ? 'mute' : 'sound', right - d - 15, y, d, () => ui.mute());
  const footer = r.bottom - (touch ? 27 : 45);
  if (g.state === 'countdown') {
    const n = Math.max(1, Math.min(3, Math.ceil(g.roundEndT)));
    const u = g.roundEndT % 1,
      y = arenaProjection(r, g).oy;
    r.image('strip', mid, y, 156, 76, { alpha: 0.62 });
    r.image('halo', mid, y, 172, 135, { alpha: 0.54, add: true });
    r.image('arena:sigil', mid, y, 107, 107, { alpha: 0.66, rotation: g.globalT * 0.8, add: true });
    r.text(n, mid, y - 3, 58 + Math.round(u * 5), ivory, { ...outline, serif: true });
    r.image('strip', mid, footer, 890, 50);
    r.text('青阵加速', mid - 226, footer, 24, jade, outline);
    r.text('金墙反弹', mid - 80, footer, 24, gold, outline);
    r.text('人走桥上，神兵可飞越云隙', mid + 154, footer, 24, ivory, outline);
  } else if (!h.alive) {
    r.image('strip', mid, footer, 1240, 54);
    r.text(g.deathReason() + '  ·  观战 ' + g.CHARS[p.char].name, mid - 190, footer, 23, ivory, {
      ...outline,
      maxWidth: 510,
    });
    ui.button('observer', '切换观战', mid + 170, footer, 168, () => ui.spectator(), false, 52);
    ui.button('restart', '重新挑战', mid + 350, footer, 168, () => ui.start(), true, 52);
  }
  if (h.alive && g.state === 'playing') {
    if (touch) touchHud(r, g, h, L);
    else keysHud(r, g, h);
    if (h.detain !== null) {
      const b = L.drop;
      badge(r, b.x, b.y, 2 * b.r, 'nav', !!g.dropPointer, 0.9);
      r.text('长按放下', b.x, b.y - 13, 19, gold, outline);
      r.text(g.weapons[h.detain].detainT.toFixed(1) + ' 秒', b.x, b.y + 16, 20, ivory, outline);
    }
  }
}
