import type { Game, Player, Weapon } from './game.js';
import type { Scene } from './render.js';
import type { Interface } from './interface.js';
import type { Layout, Control } from './input.js';
import type { Glyph, BadgeStyle } from './ornament.js';
import { badge, glyph, gold, ivory, jade, panel, ink } from './ornament.js';
import { controls, joyTravel } from './input.js';
import { arenaProjection } from './projection.js';
import { signals } from './signals.js';
import { inSight, SIGHT_RADIUS } from './vision.js';
import { chargeMeter } from './arena-art.js';

const outline = { stroke: ink, weight: 'bold' } as const;
const left = { align: 'left', weight: 'bold' } as const;
function guidance(r: Scene, g: Game, p: Player) {
  const { z, zy, X, Y } = arenaProjection(r, g);
  if (p.char === 3 && p.id === 0 && g.skillPointer) {
    const mark = g.thunderTarget(p, g.skillPointer.target);
    const diameter = 2 * mark.r * 1.06;
    r.image('arena:target', X(mark.x), Y(mark.y), diameter * z, diameter * zy, {
      alpha: 0.85 + 0.15 * Math.sin(g.globalT * 6),
    });
  }
  for (const w of g.weapons) {
    if (!inSight(p, w, g.map) || !['out', 'return'].includes(w.state) || g.attacker(w) === p.id) continue;
    // Reserve the outer edge of sight for the early-warning passive even at full charge.
    const s = p.char === 2 ? w.speed * .55 : Math.min(w.speed * .35, SIGHT_RADIUS * .85);
    if (
      g.dist(p, w) < s &&
      g.clearLine(w.x, w.y, p.x, p.y) &&
      g.segmentPoint(w.x, w.y, w.x + w.dx * s, w.y + w.dy * s, p.x, p.y).d < 1
    ) {
      const a = Math.atan2(Y(w.y) - Y(p.y), X(w.x) - X(p.x));
      // Keep the warning clear of the larger doll, including the health
      // bar directly above it. The tip always faces the incoming projectile.
      const d = Math.sin(a) < -.85 ? 152 : 104;
      const x = X(p.x) + d * Math.cos(a), y = Y(p.y) + d * Math.sin(a);
      glyph(r, 'arrow', x, y, 28, { rotation: a, tint: 0xff6633 });
      r.text('来袭', x, y + (Math.sin(a) < -.25 ? -19 : 19), 19, '#ff876c', outline);
    }
  }
}
function weaponStatus(g: Game, p: Player, w: Weapon) {
  if (p.charge)
    return p.charge.cancel
      ? '松开取消'
      : p.charge.t > g.C.fullEnd
        ? '蓄力衰减'
        : p.charge.t >= g.C.fullCharge
          ? '满蓄力 · 松开投出'
          : '蓄力中';
  if (w.rally && w.state === 'out') return '弹反中';
  if (w.state === 'out' && w.bounces) return '反弹 ×' + w.bounces;
  if (w.state === 'detained') return '被扣押 ' + Math.max(0, w.detainT).toFixed(1) + ' 秒';
  return (
    {
      held: '在手',
      out: '飞行中',
      parked: '待召回',
      return: '回程中',
      knocked: '被击落',
      dropped: '需拾取',
      destroyed: '消散',
      melee: '挥击',
    }[w.state] || '在手'
  );
}
function bar(r: Scene, g: Game, p: Player) {
  const w = g.ownW(p), ch = g.CHARS[p.char];
  const x = r.left + 20, y = r.top + 12;
  panel(r, x + 149, y + 47, 292, 94);
  badge(r, x + 44, y + 47, 96, 'aqua');
  r.image('face' + p.char, x + 44, y + 44, 84, 84);
  r.text(ch.name, x + 100, y + 20, 22, ivory, left);
  glyph(r, 'trophy', x + 239, y + 19, 24);
  r.text(g.scores[p.id], x + 264, y + 20, 22, gold, outline);
  for (const filled of [false, true]) {
    r.paint('hud:heart' + filled, 64, 64, (c) => {
      c.beginPath();
      c.moveTo(32, 58);
      c.bezierCurveTo(-27, 19, 18, -11, 32, 15);
      c.bezierCurveTo(46, -11, 91, 19, 32, 58);
      const gradient = c.createLinearGradient(0, 6, 0, 58);
      gradient.addColorStop(0, filled ? '#ff9978' : '#0b274f');
      gradient.addColorStop(0.58, filled ? '#ff4655' : '#142f54');
      gradient.addColorStop(1, filled ? '#ce244e' : '#2b5275');
      c.fillStyle = gradient;
      c.fill();
      c.strokeStyle = filled ? '#ffdec2' : '#4475a1';
      c.lineWidth = 4;
      c.stroke();
      if (filled) {
        c.beginPath();
        c.arc(18, 18, 6, 0, Math.PI * 2);
        c.fillStyle = ivory;
        c.fill();
      }
    });
  }
  for (let i = 0; i < p.maxHp; i++) {
    r.image('hud:heart' + (i < p.hp), x + 114 + i * 34, y + 45, 31, 31);
  }
  const status = weaponStatus(g, p, w);
  let label = p.charge || w.state === 'detained' ? status : ch.weapon + ' · ' + status;
  // Only a parked weapon has a fixed, known landing spot. In particular,
  // never point to a disarmed weapon that a hidden fighter could be carrying.
  let room = 177;
  if (p.id === 0 && p.alive && w.state === 'parked' && g.canRecall(w)) {
    const v = arenaProjection(r, g), wx = v.X(w.x), wy = v.Y(w.y);
    const behindClock = wy < r.top + 106 && Math.abs(wx - (r.left + r.right) / 2) < 220;
    if (behindClock || wx < r.left || wx > r.right || wy < r.top || wy > r.bottom) {
      const rotation = Math.atan2(wy - v.Y(p.y), wx - v.X(p.x));
      glyph(r, 'arrow', x + 260, y + 70, 26, { rotation, tint: 0x58ffdc });
      label = status + ' · ' + Math.round(g.dist(p, w)) + ' 米';
      room = 140;
    }
  }
  r.text(label, x + 100, y + 70, 19, p.charge ? chargeMeter(g, p.charge).color : jade, {
    ...left, maxWidth: room,
  });
  const cx = (r.left + r.right) / 2, zone = g.zone;
  if (!zone) return;
  const delta = Math.ceil(zone.shrinkAt - g.roundT);
  panel(r, cx, y + 31, 390, 54, 'light');
  r.text('第 ' + g.round + ' 回合', cx - 125, y + 28, 22, ink, { weight: 'bold' });
  r.text('存活 ' + g.aliveCount() + '/' + g.playerCount, cx + 125, y + 28, 22, ink, { weight: 'bold' });
  panel(r, cx, y + 31, 122, 62);
  r.text(g.fmt(g.roundT), cx, y + 27, 32, gold, outline);
  // Keep messages in the header instead of covering the edges of the arena.
  const message = g.feed[0];
  const ty = y + 82;
  const shrinking = zone.shrinking || delta <= 10;
  if (shrinking) {
    const outside = zone.shrinking ? Math.ceil(Math.hypot(p.x, p.y) - zone.radius) : 0;
    const ax = message ? cx - 155 : cx;
    if (outside > 0) {
      const v = arenaProjection(r, g);
      const rotation = Math.atan2(v.Y(0) - v.Y(p.y), v.X(0) - v.X(p.x));
      glyph(r, 'arrow', ax - 77, ty, 30, { rotation, tint: 0xffcb51 });
      r.text('回圈 ' + outside + ' 米', ax, ty, 22, gold, outline);
    } else {
      const alert = zone.shrinking
        ? '决战圈 ' + Math.ceil(zone.radius) + ' 米'
        : delta + ' 秒后缩圈';
      r.text(alert, ax, ty, 22, '#ffc389', outline);
    }
  }
  if (message) {
    r.text(message.s, shrinking ? cx + 70 : cx, ty, 22, message.color, {
      ...outline,
      maxWidth: shrinking ? 290 : 450,
    });
  }
  if (message || shrinking) return;
  let tip = '晴浪三岛';
  if (p.id === 0 && p.alive && g.state === 'playing') {
    const learning = g.roundT < 14 && g.tutorialStep < 3;
    if (w.state === 'dropped' || w.state === 'knocked') {
      tip = r.touch ? '神兵被击落，靠近后点「拾取」' : '神兵被击落，靠近后按 E 拾取';
    } else if (g.canRecall(w) && (learning || w.state === 'parked')) {
      tip = w.state === 'out' ? '再按一次召回，回程也能伤敌' : r.touch ? '沿青色箭头对准敌人，点「召回」' : '沿青色箭头对准敌人，左键、右键或 K 召回';
    } else if (learning && p.charge && !p.charge.cancel) {
      tip = `按住 ${g.C.fullCharge}～${g.C.fullEnd} 秒满蓄，松开投出`;
    } else if (learning && w.state === 'held' && !p.charge) {
      tip = g.tutorialStep === 0
        ? r.touch ? '摇杆移动，拖动空白处转向' : 'WASD 移动，鼠标瞄准'
        : r.touch ? '轻点即投，按住拖动瞄准' : '轻点左键或 K 即投，按住蓄力';
    }
  }
  r.text(tip, cx, ty, 22, ivory, outline);
}
// Reuse one track and one marker at every charge level. Only the arc's
// endpoints change; its short strokes share the renderer's white texture.
function chargeArc(r: Scene, b: Control, meter: ReturnType<typeof chargeMeter>) {
  const { x, y } = b;
  const radius = b.r + 4, diameter = radius * 2.2;
  r.paint('hud:charge-track', 220, 220, c => {
    c.beginPath();
    c.arc(110, 110, 100, 0, Math.PI * 2);
    c.strokeStyle = ink;
    c.lineWidth = 16;
    c.stroke();
    c.strokeStyle = '#427094';
    c.lineWidth = 8;
    c.stroke();
  });
  r.paint('hud:charge-tip', 32, 32, c => {
    c.beginPath();
    c.arc(16, 16, 13, 0, Math.PI * 2);
    c.fillStyle = ivory;
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = 4;
    c.stroke();
  });
  r.image('hud:charge-track', x, y, diameter, diameter);
  let ax = x, ay = y - radius;
  const segments = 32;
  for (let i = 1; i <= Math.ceil(meter.amount * segments); i++) {
    const angle = Math.min(i / segments, meter.amount) * Math.PI * 2;
    const bx = x + Math.sin(angle) * radius, by = y - Math.cos(angle) * radius;
    // A one-pixel overlap keeps joins closed at small device resolutions.
    const d = Math.hypot(bx - ax, by - ay);
    if (d > .01) r.line(ax, ay, bx + (bx - ax) / d, by + (by - ay) / d,
      8 + 3 * meter.pulse, meter.color);
    ax = bx;
    ay = by;
  }
  const tip = 16 + 7 * meter.pulse;
  r.image('hud:charge-tip', ax, ay, tip, tip);
}
function drawJoystick(r: Scene, g: Game, j: Control) {
  const { x, y } = j, d = j.r * 2;
  const { dx, dy, id } = g.joy;
  r.paint('hud:stick-base', 288, 288, c => {
    c.translate(144, 144);
    c.beginPath();
    c.arc(0, 0, 137, 0, Math.PI * 2);
    c.fillStyle = 'rgba(13,48,82,.59)';
    c.fill();
    c.lineWidth = 9;
    c.strokeStyle = ink;
    c.stroke();
    c.lineWidth = 4;
    c.strokeStyle = '#94eeea';
    c.stroke();
    c.lineCap = c.lineJoin = 'round';
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4);
      c.beginPath();
      if (i % 2) {
        c.moveTo(97, -15);
        c.lineTo(112, 0);
        c.lineTo(97, 15);
      } else {
        c.moveTo(106, 0);
        c.lineTo(115, 0);
      }
      c.lineWidth = i % 2 ? 8 : 5;
      c.strokeStyle = i % 2 ? ivory : '#94eeea';
      c.stroke();
    }
  });
  r.image('hud:stick-base', x, y, d, d, { alpha: id === null ? .72 : 1 });
  if (dx || dy) {
    r.paint('hud:stick-heading', 288, 288, c => {
      c.translate(144, 144);
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 137, -.45, .45);
      c.fillStyle = 'rgba(71,255,232,.42)';
      c.fill();
      c.beginPath();
      c.arc(0, 0, 137, -.4, .4);
      c.lineWidth = 11;
      c.lineCap = 'round';
      c.strokeStyle = gold;
      c.stroke();
    });
    r.image('hud:stick-heading', x, y, d, d, { rotation: Math.atan2(dy, dx) });
  }
  badge(r, x + dx * joyTravel, y + dy * joyTravel, j.r * .87, 'aqua', false, id === null ? .84 : 1);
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
    if (icon && cd <= 0) glyph(r, icon, b.x, b.y - diam * .135, diam * .41);
    if (cd > 0) r.text(cd.toFixed(1), b.x, b.y - 16, 32, gold, outline);
    r.text(label, b.x, b.y + (icon ? diam * 0.177 : 0), diam > 170 ? 36 : 28, ivory, {
      ...outline,
      maxWidth: diam * 0.78,
    });
  }
  drawJoystick(r, g, L.joy);
  const recall = g.canRecall(w);
  const meter = p.charge && chargeMeter(g, p.charge);
  const action = recall ? '召回' : p.charge?.cancel ? '取消' : meter?.full ? '松手！'
    : w.state === 'detained' ? '被扣押'
    : meter?.fading ? '衰减' : meter ? '蓄力' : w.state === 'held' ? '投掷' : weaponStatus(g, p, w);
  roundBtn(
    L.main,
    recall ? 'return' : w.state === 'held' ? 'throw' : '',
    action,
    0,
    recall || meter?.full ? 'aqua' : w.state === 'held' ? 'red' : 'nav',
  );
  if (meter) chargeArc(r, L.main, meter);
  roundBtn(L.melee, 'melee', g.isArmed(p) ? '挥击' : '拳击', p.meleeCd);
  roundBtn(L.skill, 'skill', '神技', p.skillCd, p.empowered ? 'red' : 'aqua');
  roundBtn(L.dodge, 'dodge', '闪避', p.dodgeCd);
  if (!p.charge && g.getPickup(p)) roundBtn(L.pick, '', '拾取', 0, 'aqua');
  if (p.artifact) roundBtn(L.artifact, '', p.artifact, 0, 'aqua');
  if (p.charge) roundBtn(L.cancel, 'close', '取消', 0, p.charge.cancel ? 'red' : 'nav');
}
function keysHud(r: Scene, g: Game, p: Player) {
  const w = g.ownW(p);
  const recall = g.canRecall(w), enabled = recall || w.state === 'held';
  const action = recall ? '召回' : p.charge ? '松开投出' : w.state === 'held' ? '轻点投掷'
    : w.state === 'detained' ? '被扣押' : weaponStatus(g, p, w);
  const list: [string, string, number?][] = [
    ['WASD', '移动'],
    [recall ? '左键/右键/K' : enabled ? '左键 / K' : '—', action],
    ['J', '挥击弹反', p.meleeCd],
    ['空格', '闪避', p.dodgeCd],
    ['Q', g.CHARS[p.char].skill, p.skillCd],
    ['E', '拾取'],
    ['R', p.artifact || '法宝'],
  ];
  const widths = [135, 180, 137, 120, 137, 99, 101];
  const y = r.bottom - 39;
  const half = widths.reduce((a, b) => a + b) * 0.5;
  const mid = (r.left + r.right) / 2;
  let x = mid - half;
  panel(r, mid, y + 3, half * 2 + 36, 60, 'dark', 0.94);
  list.forEach(([key, label, cd = 0], i) => {
    const w = [70, recall ? 116 : 80, 36, 57, 36, 36, 36][i];
    const disabled = cd > 0 || (i === 1 && !enabled) || (i === 5 && !g.getPickup(p)) || (i === 6 && !p.artifact);
    panel(r, x + w / 2, y, w, 36, i === 1 && enabled ? 'active' : 'light', disabled ? 0.6 : 1);
    r.text(key, x + w / 2, y - 2, 18, ink, { weight: 'bold' });
    r.text(cd > 0 ? cd.toFixed(1) + ' 秒' : label, x + w + 8, y, 19, disabled ? '#bddeed' : ivory, left);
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
  signals(r, g, p, L);
  bar(r, g, p);
  const d = touch ? 96 : 56,
    right = r.actionsRight - 24 - d / 2,
    y = r.top + 23 + d / 2;
  ui.icon('pause', 'pause', right, y, d, () => g.pauseGame());
  ui.icon('mute', g.muted ? 'mute' : 'sound', right - d - (touch ? 26 : 15), y, d, () => ui.mute());
  const footer = r.bottom - (touch ? 27 : 45);
  if (g.state === 'countdown') {
    const n = Math.max(1, Math.min(3, Math.ceil(g.roundEndT)));
    const u = g.roundEndT % 1,
      y = r.h / 2 - 164;
    const d = 92 + 32 * u ** 4;
    r.image('arena:burst', mid, y, d * 1.35, d * 1.35, { rotation: u * 0.46 });
    r.text(n, mid, y - 1, Math.round(d * 0.71), ivory, outline);
    panel(r, mid, footer, 840, 54);
    r.text(touch ? '轻点即投，拖动瞄准' : '轻点左键或 K 即投', mid - 268, footer - 3, 24, ivory, outline);
    r.text('落地后须手动召回', mid, footer - 3, 24, gold, outline);
    r.text('被击落须靠近拾取', mid + 268, footer - 3, 24, jade, outline);
  } else if (!h.alive) {
    const rowY = r.bottom - (touch ? 57 : 45);
    r.image('strip', mid, rowY, Math.min(r.right - r.left, 1240), touch ? 108 : 54);
    r.text(g.deathReason() + '  ·  观战 ' + g.CHARS[p.char].name, mid - 228, rowY, 23, ivory, {
      ...outline,
      maxWidth: 510,
    });
    ui.button('observer', '切换观战', mid + 144, rowY, 194, () => ui.spectator(), false, touch ? 88 : 52);
    ui.button('restart', '重新挑战', mid + 368, rowY, 194, () => ui.start(), true, touch ? 88 : 52);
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
