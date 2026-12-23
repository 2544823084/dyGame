import type { Game, Player, Point, Weapon } from './game.js';
import type { Scene } from './render.js';
import type { Interface } from './interface.js';
import type { Layout, Control } from './input.js';
import type { Glyph, BadgeStyle } from './ornament.js';
import { platform } from './platform.js';
import { badge, glyph, gold, ivory, jade, panel } from './ornament.js';
import { controls } from './input.js';
import { zoom } from './arena.js';
const dark = '#04131b';
const outline = { stroke: dark, weight: 'bold' } as const;
const left = { align: 'left', weight: 'bold' } as const;
function guidance(r: Scene, g: Game, p: Player) {
  const z = zoom(),
    X = (x: number) => r.w / 2 + (x - g.camera.x) * z,
    Y = (y: number) => 468 + (y - g.camera.y) * z;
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
    glyph(r, 'arrow', X(end.x), Y(end.y), 44, { rotation: Math.atan2(end.y - near.y, end.x - near.x) });
    if (q.full) r.image('halo', X(end.x), Y(end.y), 105, 105, { add: true });
  }
  const mark = g.skillPointer?.target;
  if (p.char === 3 && mark) {
    r.image('arena:sigil', X(mark.x), Y(mark.y), 294, 294, {
      rotation: g.globalT,
      add: true,
      tint: 0xe09bff,
    });
  }
  function warn(o: Point, label: string, urgent = false) {
    const a = Math.atan2(o.y - p.y, o.x - p.x),
      dx = Math.cos(a),
      dy = Math.sin(a);
    const d = urgent ? 163 : Math.min((r.w / 2 - 145) / Math.abs(dx), 265 / Math.abs(dy));
    const x = X(p.x) + d * dx,
      y = Y(p.y) + d * dy;
    const tint = urgent ? 0xff6633 : 0xffdf71;
    r.image('strip', x, y, 137, 54);
    glyph(r, 'arrow', x + dx * 45, y + dy * 32, 43, { rotation: a, tint });
    r.text(label, x, y, 22, urgent ? '#ff876c' : gold, outline);
  }
  const own = g.ownW(p);
  if (
    ['dropped', 'knocked', 'out'].includes(own.state) &&
    (X(own.x) < 60 || X(own.x) > r.w - 60 || Y(own.y) < 125 || Y(own.y) > 796)
  )
    warn(own, own.state === 'out' ? '召回' : '拾回');
  for (const w of g.weapons) {
    if (!['out', 'return'].includes(w.state) || g.attacker(w) === p.id) continue;
    const s = w.speed * (p.char === 2 ? 0.55 : 0.35);
    if (
      g.dist(p, w) < s &&
      g.clearLine(w.x, w.y, p.x, p.y) &&
      g.segmentPoint(w.x, w.y, w.x + w.dx * s, w.y + w.dy * s, p.x, p.y).d < 1
    )
      warn(w, '来袭', true);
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
  const x = r.left + 27,
    y = r.top + 20;
  panel(r, x + 163, y + 55, 326, 110, 'dark', 0.92);
  r.image('portrait' + p.char + '0', x + 48, y + 55, 78, 99);
  r.text(ch.name, x + 100, y + 26, 24, ivory, left);
  r.text('胜 ' + g.scores[p.id], x + 304, y + 26, 20, gold, { align: 'right' });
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
  const cx = r.w / 2,
    zone = g.zone;
  if (!zone) return;
  const delta = Math.ceil(zone.shrinkAt - g.roundT);
  r.image('strip', cx, y + 32, 576, 77);
  r.image('hairline', cx, y + 68, 464, 2);
  r.text('第 ' + g.round + ' 回合', cx - 134, y + 31, 24, ivory, { serif: true, weight: 'bold' });
  r.text(g.fmt(g.roundT), cx, y + 30, 34, gold, outline);
  r.text('存活 ' + g.aliveCount() + '/' + g.playerCount, cx + 134, y + 31, 24, ivory, {
    serif: true,
    weight: 'bold',
  });
  if (zone.shrinking || delta <= 10) {
    r.image('strip', cx, y + 102, 410, 54);
    r.text(
      zone.shrinking
        ? '决战收缩 · 半径 ' + Math.floor(zone.radius) + ' 米'
        : '决战收缩倒计时 ' + delta + ' 秒',
      cx,
      y + 102,
      24,
      '#ffc389',
      outline,
    );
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
    r.text(label, b.x, b.y + (icon ? diam * 0.177 : 0), diam > 180 ? 34 : 25, ivory, {
      ...outline,
      maxWidth: diam * 0.78,
    });
  }
  const j = L.joy;
  badge(r, j.x, j.y, j.r * 2, 'nav', false, 0.46);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    glyph(r, 'arrow', j.x + Math.cos(a) * 96, j.y + Math.sin(a) * 96, 38, { rotation: a, alpha: 0.56 });
  }
  badge(r, j.x + g.joy.dx * 79, j.y + g.joy.dy * 79, 105, 'aqua', false, 0.86);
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
  if (g.getPickup(p)) roundBtn(L.pick, '', '拾取', 0, 'aqua');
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
  const mid = r.w / 2,
    L = controls(r, g),
    touch = platform.touch;
  if (g.state === 'playing') guidance(r, g, p);
  bar(r, g, p);
  const d = touch ? 76 : 60,
    right = r.actionsRight - 24 - d / 2,
    y = r.top + 23 + d / 2;
  ui.icon('pause', 'pause', right, y, d, () => g.pauseGame());
  ui.icon('mute', g.muted ? 'mute' : 'sound', right - d - 15, y, d, () => ui.mute());
  if (g.state === 'countdown') {
    const n = Math.max(1, Math.min(3, Math.ceil(g.roundEndT)));
    const u = g.roundEndT % 1,
      y = g.reducedShake ? 233 : 237 + 192 * g.clamp((g.roundEndT - 0.65) / 1.18, 0, 1);
    r.image('strip', mid, y, 224, 101, { alpha: 0.58 });
    r.image('halo', mid, y, 320, 202, { alpha: 0.54, add: true });
    r.image('arena:sigil', mid, y, 139, 139, { alpha: 0.66, rotation: g.globalT * 0.8, add: true });
    r.text(n, mid, y - 4, 77 + Math.round(u * 5), ivory, { ...outline, serif: true });
    r.image('strip', mid, 738, 692, 68);
    r.text('先赢两回合夺冠  ·  回程也能命中', mid, 738, 27, gold, {
      ...outline,
      serif: true,
      maxWidth: touch ? r.w - 840 : 600,
    });
  } else if (!h.alive) {
    r.image('strip', mid, 210, 765, 151);
    r.text(g.deathReason() + '  ·  观战 ' + g.CHARS[p.char].name, mid, 169, 24, ivory, outline);
    ui.button('observer', '切换观战', mid - 119, 237, 216, () => ui.spectator());
    ui.button('restart', '重新挑战', mid + 119, 237, 216, () => ui.start(), true);
  }
  if (h.alive && g.state === 'playing') {
    if (touch) touchHud(r, g, h, L);
    else keysHud(r, g, h);
    if (h.detain !== null) {
      const b = L.drop;
      badge(r, b.x, b.y, 138, 'nav', !!g.dropPointer, 0.9);
      r.text('长按放下', b.x, b.y - 13, 21, gold, outline);
      r.text(g.weapons[h.detain].detainT.toFixed(1) + ' 秒', b.x, b.y + 16, 20, ivory, outline);
    }
    if (g.state === 'playing' && g.roundT < 14 && g.tutorialStep < 3) {
      const tips = touch
        ? ['摇杆移动，拖动空白处转向', '按住投掷，拖动瞄准，松开出手', '侧移后点召回，回程也能伤敌']
        : ['WASD 移动，鼠标瞄准', '按住鼠标左键蓄力，松开投掷', '侧移后再点左键，召回也能伤敌'];
      const ty = r.bottom - (touch ? 53 : 131);
      r.image('strip', mid, ty, 630, 57);
      r.text(tips[g.tutorialStep], mid, ty, 24, ivory, {
        ...outline,
        maxWidth: touch ? r.w - 874 : 580,
      });
    }
  }
  g.feed.slice(0, h.detain !== null ? 1 : 3).forEach((f, i) => {
    const y = r.top + 126 + i * 41,
      alpha = Math.min(1, f.t * 3);
    r.image('shade', r.right - 192, y, 395, 40, { alpha, flipX: true });
    r.text(f.s, r.right - 28, y, 21, f.color, { ...outline, align: 'right', alpha, maxWidth: 365 });
  });
}
