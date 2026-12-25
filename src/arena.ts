import { drawMascot } from './mascots.js';
import { isIce } from './battlefield.js';
import { offset } from './world.js';
import { inSight } from './vision.js';
import { drawStructures } from './structures.js';
import { drawPortals } from './portal-art.js';
import { drawIslands } from './islands.js';
import { glyph, ink } from './ornament.js';
import { drawFinish } from './finish.js';
import { prepareImpacts } from './impact-art.js';
import { arenaProjection, betweenTicks } from './projection.js';
import layout from './lagoon.json';
import { samplePlayer } from './actors.js';
import type { Actor } from './pose.js';
import type { Scene } from './render.js';
import type { Game, Player, Weapon, Point, Artifact, Thunder, Zone, Phantom } from './game.js';
import { drawAura, drawBolt } from './shaders.js';
import { chargeMeter, combatTints as colors, heldWeapon, prepareArt } from './arena-art.js';

interface ArenaView extends ReturnType<typeof arenaProjection> {
  r: Scene;
  g: Game;
  t: number;
  obs: Player;
  scale: number;
  labels: (Point & { p: Player })[];
}

const TAU = Math.PI * 2;
const depth = layout.depthScale;
const screenAngle = (a: number) => Math.atan2(Math.sin(a) * depth, Math.cos(a));
const { cos, sin, min, max, abs, hypot, atan2 } = Math;
const limit = (n: number) => min(1, max(0, n));
const hex = (s: string) => parseInt(s.slice(1, 7), 16);

const onScreen = (v: ArenaView, x: number, y: number, pad = 145) =>
  abs(x - v.r.w / 2) < v.viewportWidth / 2 + pad &&
  abs(y - v.r.h / 2) < v.viewportHeight / 2 + pad;

function glow(r: Scene, x: number, y: number, w: number, h: number, tint: number, alpha: number) {
  r.image('arena:glow', x, y, w, h, { tint, alpha, add: true });
}

function sigil(
  r: Scene,
  x: number,
  y: number,
  d: number,
  tint: number,
  rotation: number,
  alpha: number,
) {
  r.image('arena:sigil', x, y, d, d, { rotation, tint, alpha, add: true });
}

function flare(r: Scene, x: number, y: number, w: number, tint: number, alpha: number, rotation = 0) {
  r.image('arena:flare', x, y, w, w / 4, { rotation, tint, alpha, add: true });
}

function storm(v: ArenaView) {
  const { r, g, z, zy, t, X, Y } = v;
  if (!g.zone) return;
  // Only draw portions of the circle in the nearest copy of the world.
  // Larger radii cut the top/bottom edges. An uncut disk would wrongly
  // mark safe water on the opposite shore as outside the zone.
  const radius = g.zone.radius;
  const count = max(20, Math.ceil(TAU * radius * z / 18));
  for (let i = 0; i < count; ++i) {
    const a = i * TAU / count;
    const x = radius * cos(a), y = radius * sin(a);
    if (abs(x) > g.map.width / 2 || abs(y) > g.map.height / 2) continue;
    const sx = X(x), sy = Y(y);
    if (!onScreen(v, sx, sy, 90)) continue;
    // Keep a whole segment in one copy, even at the projection's far cut.
    const b = a + TAU / count;
    const ex = sx + (radius * cos(b) - x) * z, ey = sy + (radius * sin(b) - y) * zy;
    r.line(sx, sy, ex, ey, 14, '#fa4c34', .36);
    r.line(sx, sy, ex, ey, 6, '#e92e52');
    if (i % 2 === 0) r.line(sx, sy, ex, ey, 3, '#fff799');
    if (i % 6 === 0) {
      const spark = .48 + .47 * sin(7 * t + i * 45);
      glow(r, sx, sy, 112, 112, 0xff671d, .45 * spark);
      if (spark > .72) r.image('arena:lightning', sx, sy - 53, 36, 106, {
        alpha: (spark - .72) * 3, add: true, tint: 0xffca7f,
      });
    }
  }
}

function lightning(v: ArenaView, q: Zone | Thunder, isCast: boolean) {
  const { r, t, z, X, Y } = v;
  const x = X(q.x),
    y = Y(q.y),
    d = q.r * z * 2;
  if (!onScreen(v, x, y, d)) return;
  const active = 'arm' in q ? (q.arm <= 0 ? 1 : 0.28) : limit(1 - q.t / 0.8);
  r.image('arena:target', x, y, d * 1.06, d * 1.06 * depth, { alpha: 0.68 + 0.32 * active });
  if (isCast) {
    const size = d * (0.03 + 1.09 * active);
    r.image('arena:sigil', x, y, size, size, { depthScale: depth, rotation: -t, alpha: .8 });
    if (q.t < 0.24) {
      if (r.gpu) drawBolt(r, x, y, t, 1.13 - q.t * 2.1);
      else r.image('arena:lightning', x, y - 230, 108, 460, { flipX: sin(t * 65) > 0 });
      flare(r, x, y, 116, 0xffffff, 0.82);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const a = t * 3 + (i * TAU) / 3;
      r.image('arena:lightning', x + d * 0.23 * cos(a), y + d * 0.23 * depth * sin(a), 32, d * 0.43, {
        rotation: a + Math.PI / 2,
        alpha: active,
      });
    }
  }
}

function artifact(v: ArenaView, q: Artifact) {
  const { r, t, X, Y, scale: k } = v;
  const x = X(q.x),
    y = Y(q.y);
  if (!onScreen(v, x, y)) return;
  const id = q.type === '葫芦' ? 0 : q.type === '芭蕉扇' ? 1 : 2;
  const d = 86 * k, lift = d * (0.39 + 0.09 * sin(t * 3 + x * 0.015));
  r.image('arena:shadow', x, y + d * 0.08, d * 0.84, d * 0.34);
  r.image('arena:relic' + id, x, y - lift, d, d);
  r.image('arena:spark', x + d * 0.44, y - lift * 1.8, d * 0.36, d * 0.48, {
    alpha: 0.55 + 0.44 * sin(t * 4),
  });
}

function weapon(r: Scene, id: number, x: number, y: number, a: number, size: number, alpha = 1) {
  r.image('arena:weapon' + id, x, y, size, (size * 2) / 3, { rotation: a, alpha });
}

// Draw from the player backwards so a wrapped segment never crosses the
// entire screen. The turquoise chevrons travel in the incoming direction.
function recallGuide(v: ArenaView, w: Weapon) {
  const { r, g } = v;
  const path = g.recallPath(w);
  let x = r.w / 2, y = r.h / 2;
  let gap = g.reducedShake ? 16 : 32 - (g.roundT * 72) % 32;
  for (let i = path.length - 1; i > 0; i--) {
    const d = offset(path[i], path[i - 1], g.map);
    const dx = d.x * v.z, dy = d.y * v.zy, length = hypot(dx, dy);
    if (!length) continue;
    const rotation = atan2(-dy, -dx);
    for (; gap < length; gap += 32) {
      const sx = x + dx * gap / length, sy = y + dy * gap / length;
      if ((i === path.length - 1 && gap < 30) || (i === 1 && length - gap < 26)) continue;
      if (!onScreen(v, sx, sy, 16)) continue;
      r.image('impact:recall', sx, sy, 18, 18, { rotation, alpha: .86 });
    }
    gap -= length;
    x += dx;
    y += dy;
  }
}

// Opponents only see the resting point, never a line to the thrower.
function parked(v: ArenaView, w: Weapon) {
  const { r, g, obs, scale: k } = v;
  const own = w.owner === obs.id;
  if (!own && !inSight(obs, w, g.map)) return;
  if (own) recallGuide(v, w);
  const x = v.X(w.x), y = v.Y(w.y);
  if (!onScreen(v, x, y)) return;
  const d = (own ? 124 : 96) * k;
  const still = g.reducedShake || g.state !== 'playing';
  if (!still && w.stable < .18) {
    const u = w.stable / .18, spread = d * (1 + u * .8);
    r.image('arena:shock', x, y, spread, spread * .64, { alpha: .85 * (1 - u) });
  }
  r.image(own ? 'impact:home' : 'impact:rest', x, y, d, d * .66);
  r.image('arena:shadow', x, y + 5 * k, d * .78, d * .23);
  weapon(r, g.players[w.owner].char, x, y - 6 * k, -.37, (own ? 101 : 86) * k);
  if (own) {
    const bob = still ? 0 : 4 * sin(w.stable * 6);
    r.image('impact:marker', x, y - (60 + bob) * k, 49 * k, 37 * k);
  }
}

function dropped(v: ArenaView, w: Weapon) {
  const { r, g, t, X, Y, obs } = v;
  const x = X(w.x),
    y = Y(w.y);
  if (!onScreen(v, x, y)) return;
  const own = w.owner === obs.id, k = v.scale;
  const col = own ? 0xffd356 : 0x85ddea;
  const id = g.players[w.owner].char,
    h = w.state === 'knocked' ? sin(w.knockedT * TAU) * 32 : 0;
  const bob = 4 * sin(t * 3 + w.owner);
  glow(r, x, y - 18 * k, 90 * k, 152 * k, col, 0.48);
  sigil(r, x, y, 92 * k + bob, col, t, 0.9);
  sigil(r, x, y, 124 * k - 3 * bob, col, -t, 0.21);
  r.image('arena:shadow', x, y + 6, 72 * k, 24 * k);
  weapon(r, id, x, y - 10 - h + bob, -0.58 + 0.18 * sin(t * 2), 90 * k);
  flare(r, x + 17, y - 28 - h + bob, 65, col, 0.6 + 0.38 * sin(t * 5));
  if (w.protect > 0 || own) {
    r.text(w.protect > 0 ? '原主优先' : '本命神兵', x, y - 49 - h, 17, '#ffe598', {
      weight: 'bold',
      stroke: '#1c2424',
    });
  }
}

function reflectedGuide(
  r: Scene, x: number, y: number, dx: number, dy: number, d: number, rotation: number, tip: Point,
) {
  r.line(x, y, x + dx, y + dy, 8, '#54216f', .94);
  r.line(x, y, x + dx, y + dy, 4, '#ff9aff');
  if (d < 68) return;
  r.paint('arena:bank-arrow', 44, 52, c => {
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    c.moveTo(12, 10);
    c.lineTo(32, 26);
    c.lineTo(12, 42);
    c.strokeStyle = '#54216f';
    c.lineWidth = 17;
    c.stroke();
    c.strokeStyle = '#fff3ff';
    c.lineWidth = 8;
    c.stroke();
  });
  const count = Math.ceil((d - 56) / 95);
  for (let i = 0; i < count; i++) {
    const u = (i + .5) / count;
    const ax = x + dx * u, ay = y + dy * u;
    if (hypot(ax - tip.x, ay - tip.y) > 32)
      r.image('arena:bank-arrow', ax, ay, 22, 26, { rotation });
  }
}

function bankMark(r: Scene, x: number, y: number, moving = false) {
  const key = moving ? 'arena:bank-moving' : 'arena:bank';
  const width = moving ? 136 : 72;
  r.paint(key, width, 72, c => {
    c.translate(width / 2, 36);
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(0, -30);
    c.lineTo(30, 0);
    c.lineTo(0, 30);
    c.lineTo(-30, 0);
    c.closePath();
    c.strokeStyle = ink;
    c.lineWidth = 10;
    c.stroke();
    c.fillStyle = '#ffb219';
    c.fill();
    c.beginPath();
    c.moveTo(0, -30);
    c.lineTo(30, 0);
    c.lineTo(-30, 0);
    c.fillStyle = '#fff474';
    c.fill();
    c.rotate(Math.PI / 4);
    c.fillStyle = '#fffefa';
    c.fillRect(-10, -10, 20, 20);
    c.rotate(-Math.PI / 4);
    // Two outward pointers distinguish the predicted contact on a moving rail.
    if (moving) for (const sign of [-1, 1]) {
      c.beginPath();
      c.moveTo(44 * sign, -15);
      c.lineTo(63 * sign, 0);
      c.lineTo(44 * sign, 15);
      c.closePath();
      c.lineWidth = 8;
      c.stroke();
      c.fillStyle = '#5bfff1';
      c.fill();
    }
  });
  r.image(key, x, y, width * .5, 36);
}

// Lay the guide on the ground, under every fighter. The live launch point
// stays at the centre even while the terrain interpolates between ticks.
function aimGuide(v: ArenaView) {
  const { r, g, obs: p, z, zy } = v;
  if (!p.alive || !p.charge || g.state !== 'playing') return;
  const path = g.aimPath(p);
  if (path.length < 2) return;
  const { full, pulse, color } = chargeMeter(g, p.charge);
  const X = (x: number) => r.w / 2 + (x - p.x) * z;
  const Y = (y: number) => r.h / 2 + (y - p.y) * zy;
  const last = path[path.length - 1];
  const tip = { x: X(last.x), y: Y(last.y) };
  let shortFinish = false;
  let remaining = g.reducedShake ? 9 : 9 - ((v.t * 63) % 18);
  let reflected = false;
  let rotation = screenAngle(p.charge.angle);
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1], b = path[j];
    if (a.bounce && !p.charge.cancel) reflected = true;
    const x = X(a.x), y = Y(a.y);
    const dx = X(b.x) - x, dy = Y(b.y) - y, d = hypot(dx, dy);
    if (d < 1e-6) continue;
    rotation = atan2(dy, dx);
    const ux = dx / d, uy = dy / d;
    if (reflected) {
      // A head-on shot doubles back over its own dashes. Separate only
      // the strokes in screen space. Contact and end points stay exact.
      const prev = path[j - 2];
      const incoming = atan2((a.y - prev.y) * zy, (a.x - prev.x) * z);
      const shift = cos(rotation - incoming) < -.9998 ? 7 : 0;
      reflectedGuide(r, x + uy * shift, y - ux * shift, dx, dy, d, rotation, tip);
      if (b === last && d < 37) shortFinish = true;
      continue;
    }
    while (remaining < d) {
      if (remaining >= 0 && remaining + 144 <= d) {
        r.image('arena:guide' + color, x + ux * remaining, y + uy * remaining,
          144, 8, { anchorX: 0, rotation, alpha: .91 });
        remaining += 144;
      } else {
        const start = max(remaining, 0), end = min(remaining + 12, d);
        if (end > start) {
          const sx = x + ux * start, sy = y + uy * start;
          const ex = x + ux * end, ey = y + uy * end;
          r.line(sx, sy, ex, ey, 7, ink, .91);
          r.line(sx, sy, ex, ey, 4, color);
        }
        remaining += 18;
      }
    }
    remaining -= d;
    if (remaining > 6) remaining -= 18;
  }
  // Paint on top of both adjoining segments. Curve samples are not impacts.
  if (reflected) for (const point of path) {
    if (point.bounce) bankMark(r, X(point.x), Y(point.y), point.moving);
  }
  if (full && !shortFinish) {
    const size = 51 + pulse * 18;
    r.image('halo', tip.x, tip.y, size, size, { add: true, alpha: .62 });
  }
  const diameter = shortFinish ? 20 : full ? 36 : 30;
  r.image('arena:aim-tip', tip.x, tip.y, diameter, diameter);
  glyph(r, 'arrow', tip.x, tip.y, diameter, { rotation });
}

function missile(v: ArenaView, w: Weapon | Phantom, ghost = false) {
  const { r, X, Y, g, t } = v;
  const pos = betweenTicks(g, w, w.prevX, w.prevY);
  const x = X(pos.x), y = Y(pos.y);
  const finish = g.clock.finish;
  const spin = finish?.final ? w.spin + 2.4 * finish.elapsed / finish.duration
    : w.spin - (w.trail.length && g.state === 'playing' ? g.clock.lag * 13 / 60 : 0);
  if (!onScreen(v, x, y, 490)) return;
  const id = w.char ?? g.players[w.owner].char;
  const full = w.full && w.state === 'out';
  const bank = w.state === 'out' && !w.rally && w.bounces > 0;
  const returning = w.state === 'return';
  // A missed throw can still freeze on the way back. Phantom shots never carry frost.
  const frost = 'frost' in w && w.frost;
  const trailTint = w.rally ? 0xff394c : bank ? 0xce4fff : frost ? 0x36bcff
    : returning ? 0x00bcce : full ? 0xffa515 : colors[id];
  const tint = frost ? 0x36bcff : trailTint;
  const strength = ghost ? 0.4 : 1, kSize = v.scale;
  const trail = w.trail;
  for (let j = 0; j < trail.length; j++) {
    const from = trail[j],
      to = trail[j + 1] || pos;
    // Measure trail samples relative to the tip. A pair of samples can
    // straddle either edge without drawing a streak across the whole map.
    const a0 = offset(pos, from, g.map), a1 = offset(pos, to, g.map);
    const px = x + a0.x * v.z, py = y + a0.y * v.zy;
    const qx = x + a1.x * v.z, qy = y + a1.y * v.zy;
    const amt = (j + 1) / trail.length,
      k = amt * strength;
    const a = atan2(qy - py, qx - px);
    // One solid stroke and a narrower highlight make the throw readable on
    // both bright grass and water, including the Canvas fallback.
    const width = (full ? 24 : 16) * amt * kSize;
    r.line(px, py, qx + cos(a), qy + sin(a), width, trailTint, k);
    r.line(px, py, qx + cos(a), qy + sin(a), width * 0.42, bank ? 0xffedff : 0xfffef3, k);
    if (j % 3 === 0 && !g.reducedShake) {
      const shift = sin(t * 10 + j * 0.6) * (21 - 12 * amt) * kSize;
      const sx = px - shift * sin(a),
        sy = py + shift * cos(a);
      if (frost) {
        const d = (21 + amt * 18) * kSize;
        r.image('arena:snow', sx, sy, d, d, { rotation: t * 2 + j, alpha: k });
      } else {
        r.image('arena:spark', sx, sy, 23 * amt, 8 * amt, { rotation: a, alpha: k, tint, add: true });
      }
    }
  }
  r.image('arena:shadow', x, y + 24 * kSize, 63 * kSize, 20 * kSize, { alpha: strength });
  if (!ghost && r.gpu && (returning || full || w.rally || frost)) {
    drawAura(r, x, y, (full ? 179 : 147) * kSize, t, tint, full ? 1.04 : 0.87, returning);
  } else {
    sigil(r, x, y, (full ? 93 : 74) * kSize, tint, -spin, strength * (full ? 0.88 : 0.52));
  }
  if (frost) r.image('arena:snow', x, y, 114 * kSize, 114 * kSize, { rotation: -t * 3, alpha: 0.83 });
  weapon(r, id, x, y, spin, (full ? 104 : 92) * kSize, strength);
  flare(r, x + 31 * kSize * cos(spin), y + 31 * kSize * sin(spin), 78 * kSize, 0xfff8d7, strength * 0.78);
}

function swing(v: ArenaView, p: Player, x: number, y: number, alpha: number) {
  const { r, z } = v;
  const a = p.action;
  if (a?.type !== 'melee') return;
  const distance = a.armed ? (p.char === 2 ? 3 : 2.5) : 1.2;
  const arc = (a.armed ? (p.char === 0 ? 140 : p.char === 2 ? 70 : 120) : 70) + (p.char === 1 ? 30 : 0);
  const d = (distance * z * 320) / 147;
  const phase = limit((a.t - a.windup) / (a.duration - a.windup));
  const early = a.t <= 0.115;
  const tint = early ? 0xffe271 : colors[p.char];
  const brightness = early ? 0.73 : a.didAttack ? 1 - phase * 0.8 : 0.44;
  r.image('arena:arc' + arc, x, y, d, d, {
    rotation: a.angle, depthScale: depth,
    add: true,
    tint,
    alpha: alpha * brightness,
  });
  if (a.didAttack) {
    const angle = a.angle + ((phase - 0.5) * arc * Math.PI) / 180;
    const px = x + distance * z * cos(angle),
      py = y + distance * v.zy * sin(angle);
    glow(r, px, py, 78, 78, tint, alpha * (1 - phase));
    flare(r, px, py, 112, tint, alpha * (1 - phase), angle + Math.PI / 2);
  }
}

// A local view of the grip keeps the sleeve, glove and weapon together.
// The cached animation, including the pose shared with clones, stays intact.
const handPoses = new WeakMap<Actor, Actor>();
function localHand(v: ArenaView, p: Player, pose: Actor, dir: number, x: number, y: number) {
  const { g, r, scale: k } = v;
  if (g.reducedShake || g.state !== 'playing') return pose;
  let dx = 0, dy = 0, turn = 0;
  if (p.charge && !p.charge.cancel) {
    const t = p.charge.t - g.clock.lag / 60;
    const { minCharge, fullCharge, fullEnd, decayEnd } = g.C;
    if (t < minCharge) return pose;
    const build = limit((t - minCharge) / (fullCharge - minCharge));
    const strength = build ** 2 * (1 - .8 * limit((t - fullEnd) / (decayEnd - fullEnd)));
    // Accelerate towards the release window, then hold the frequency steady.
    const phase = TAU * (5 * t + 2 * min(t, fullCharge) ** 2 + 4 * fullCharge * max(0, t - fullCharge));
    dx = 3.2 * strength * sin(phase);
    dy = 2.7 * strength * cos(phase * .79);
    turn = .037 * strength * sin(phase + .9);
  } else if (p.release) {
    const u = Math.max(0, g.roundT - p.events.throw - g.clock.lag / 60) / .18;
    if (u >= 1) return pose;
    const angle = screenAngle(p.release.angle);
    const kick = (1 - u) ** 2 * min(1, .3 + 5 * u);
    const travel = kick * (p.release.full ? 24 : 16);
    dx = -dir * cos(angle) * travel;
    dy = -sin(angle) * travel;
    const distance = (45 + 42 * u) * k;
    const width = (p.release.full ? 84 : 66) * k;
    r.image('arena:release', x + distance * cos(angle), y + distance * sin(angle),
      width, width * .75, { rotation: angle, alpha: (1 - u) ** 2 });
  } else return pose;
  let view = handPoses.get(pose);
  if (!view) {
    view = Object.create(pose, { grip: { value: { ...pose.grip } } }) as Actor;
    handPoses.set(pose, view);
  }
  view.grip.x = pose.grip.x + dx;
  view.grip.y = pose.grip.y + dy;
  view.grip.angle = pose.grip.angle + turn;
  return view;
}

function charge(v: ArenaView, p: Player, x: number, y: number) {
  const { r, g, scale: k } = v;
  if (!p.charge || p.charge.cancel) return;
  const { full, fading, amount, pulse } = chargeMeter(g, p.charge);
  const tint = full ? 0xffdc45 : fading ? 0xff7733 : colors[p.char];
  const diameter = (46 + amount * 58) * k;
  glow(r, x, y, diameter, diameter, tint, amount * .43);
  // Keep the GPU pass local to the controlled character. Opponents use the
  // shared sprites so simultaneous charges don't multiply offscreen passes.
  if (p === v.obs && !g.reducedShake && !fading && p.charge.t >= g.C.minCharge)
    drawAura(r, x, y, diameter * 1.16, v.t, tint, amount * (full ? .55 : .43), true);
  if (full) {
    if (pulse) {
      const d = (118 - pulse * 76) * k;
      r.image('arena:charged', x, y, d, d, { alpha: pulse });
    }
    flare(r, x, y, (67 + 36 * pulse) * k, 0xffef98, .76);
  } else if (!g.reducedShake && !fading && p.charge.t >= g.C.minCharge) {
    for (let j = 0; j < 4; j++) {
      const a = j * TAU / 4 + p.charge.t * 2;
      const q = (p.charge.t * 1.6 + j * .27) % 1;
      const radius = (12 + 35 * (1 - q)) * k;
      r.image('arena:spark', x + radius * cos(a), y + radius * sin(a), 22 * k, 9 * k, {
        tint, alpha: amount * sin(q * Math.PI), add: true, rotation: a,
      });
    }
  }
}

// Use the skill event so the opening pulse stays in sync with different buff durations.
function power(v: ArenaView, p: Player, x: number, y: number, alpha: number) {
  const { r, t, scale: k } = v;
  const color = colors[p.char];
  const elapsed = v.g.roundT - p.events.skill;
  const pulse = limit(elapsed / 0.35);
  if (alpha === 1 && pulse < 1) {
    drawAura(r, x, y, (145 + pulse * 162) * k, t, color, 1 - pulse);
  }
  if (pulse < 1) sigil(r, x, y, (82 + 195 * pulse) * k, color, pulse * 0.7, (1 - pulse) * alpha);
  switch (p.char) {
    case 0:
      for (let j = 0; j < 5; j++) {
        const a = (j * TAU) / 5 + t * 2;
        r.image('arena:spark', x + cos(a) * 55 * k, y + sin(a) * 42 * k, 12 * k, 25 * k, {
          rotation: a,
          tint: 0xffdd66,
          alpha,
          add: true,
        });
      }
      break;
    case 1:
      for (const d of [-1, 1]) {
        const px = x + 26 * d * k;
        glow(r, px, y + 24 * k, 81 * k, 64 * k, 0xff6322, alpha);
        sigil(r, px, y + 24 * k, 40 * k, 0xffb140, t * 8 * d, alpha);
        for (let j = 1; j < 6; j++) {
          const lift = (j * 0.23 + t * 2.4) % 1;
          const fx = px + cos(t * 7 + j) * 14 - p.vx * lift * 6;
          glow(r, fx, y + (24 - lift * 40) * k, 12, 30, 0xff4814, (1 - lift) * alpha);
        }
      }
      break;
    case 2: {
      const scan = (elapsed * 0.83) % 1;
      const d = (145 + scan * 860) * k;
      r.image('arena:base', x, y, d, d, {
        add: true,
        tint: 0x64daff,
        alpha: (1 - scan) * 0.28 * alpha,
      });
      break;
    }
    case 3:
      for (const sign of [-1, 1]) {
        r.image('arena:lightning', x + sign * 48 * k, y - 9, 49 * k, 102 * k, {
          rotation: sign * (0.51 + 0.18 * sin(t * 27)),
          alpha: alpha * 0.86,
          add: true,
        });
      }
      break;
    case 4: {
      const d = (170 + 6 * sin(elapsed * 5)) * k;
      r.image('arena:bagua', x, y - 36 * k, d, d, { rotation: elapsed * 0.52, alpha });
      break;
    }
    case 5:
      for (const side of [-1, 1]) {
        const u = elapsed * 4 + side * 1.5;
        const fx = x + side * (47 + 5 * cos(u)) * k;
        const fy = y - (31 + 16 * sin(u)) * k;
        glow(r, fx, fy, 66 * k, 72 * k, color, 0.7 * alpha);
        r.image('arena:foxfire', fx, fy, 30 * k, 35 * k, { rotation: 0.3 * side, alpha });
      }
      break;
    case 6:
      for (let i = 0; i < 3; i++) {
        const a = elapsed * 2 + i * TAU / 3;
        r.image('arena:snow', x + cos(a) * 62 * k, y + (sin(a) * 53 - 33) * k,
          35 * k, 35 * k, { rotation: -a, alpha });
      }
      break;
    case 7: {
      // Limit the trail when the hero emerges on the far side of a wall.
      const speed = hypot(p.vx, p.vy);
      if (speed < 0.2) break;
      const dx = p.vx / speed, dy = p.vy / speed;
      for (let i = 0; i < 6; i++) {
        const u = (elapsed * 2.7 + i / 6) % 1;
        const back = 14 + u * min(speed, 10) * 10;
        const side = (i % 2 ? -1 : 1) * (16 + 24 * u);
        const lift = 82 * u * (1 - u);
        const sx = x - (dx * back + dy * side) * k;
        const sy = y + ((dx * side - dy * back) * depth - lift) * k;
        const d = (38 - 19 * u) * k;
        r.image('arena:dust', sx, sy, d, d, { rotation: i + u * 4, alpha: alpha * (1 - u * u) });
      }
      break;
    }
  }
}

// These trails are attached to visible fighters, with no history that could
// reveal a player after leaving sight or jumping through a portal.
function run(v: ArenaView, p: Player, x: number, y: number) {
  const { r, scale: k } = v;
  if (v.g.reducedShake || v.g.state !== 'playing' || p.action || (p.char === 7 && p.buff > 0)) return;
  // Walk velocity excludes knockback, dodges and sudden displacements.
  const speed = hypot(p.walkVX, p.walkVY);
  if (speed <= 5.8) return;
  const strength = limit((speed - 5.8) / (v.g.C.moveSpeed - 5.8));
  const a = atan2(p.walkVY * depth, p.walkVX), dx = cos(a), dy = sin(a);
  for (let i = 0; i < 2; i++) {
    const u = (v.t * 3.5 + p.id * .31 + i * .5) % 1;
    const back = (21 + u * min(98, speed * 8)) * k;
    const side = (i ? -1 : 1) * (13 + u * 16) * k;
    const size = (19 + 21 * u) * k;
    r.image('impact:step', x - dx * back - dy * side, y - dy * back + dx * side - 13 * u * k,
      size, size * .72, { flipX: dx < 0, alpha: strength * (1 - u) });
  }
  if (speed > 7 && p.windUntil <= v.g.roundT) {
    const length = min(96, speed * 8) * k;
    r.image('impact:rush', x - dx * length * .75, y - dy * length * .75 - 17 * k,
      length, 51 * k, { rotation: a, alpha: .75 * strength });
  }
}

function skate(v: ArenaView, p: Player, x: number, y: number) {
  const { r, scale: k } = v;
  const speed = hypot(p.vx, p.vy);
  if (speed < .2) return;
  const a = atan2(p.vy * depth, p.vx);
  const dx = cos(a), dy = sin(a);
  const length = min(speed * 25, 137) * k;
  r.image('arena:skid', x - dx * length * .53, y - dy * length * .53, length, 52 * k, {
    rotation: a, alpha: limit(speed * .28),
  });
  if (v.g.reducedShake) return;
  for (let i = 0; i < 4; i++) {
    const u = (v.t * 2.5 + i * .25) % 1;
    const back = u * length, side = (i % 2 ? -1 : 1) * (14 + 21 * u) * k;
    const d = (7 + i * 2) * k;
    r.image('arena:chip', x - dx * back - dy * side, y - dy * back + dx * side - 52 * u * (1 - u) * k,
      d, d * 1.25, { rotation: i + u * 4, alpha: limit(speed * .3) * (1 - u) });
  }
}

function fighter(v: ArenaView, p: Player, body: Point & { angle: number } = p) {
  const { r, g, z, t, obs, X, Y } = v;
  const point = body === p ? betweenTicks(g, p, p.px, p.py) : body;
  const x = X(point.x),
    y = Y(point.y) + 36 * v.scale;
  if (!onScreen(v, x, y, 205)) return;
  const ghost = body !== p, fox = ghost && p.char === 5;
  const alpha = fox ? 0.68 : ghost ? 0.45 : 1;
  const own = p.id === obs.id && !ghost;
  const a = p.action,
    dodge = a?.type === 'dodge',
    melee = a?.type === 'melee';
  const dir = cos(fox ? body.angle : p.angle) < -0.02 ? -1 : 1;
  const tint = colors[p.char];
  const k = v.scale;
  const sy = y - 36 * k,
    size = (ghost ? 102 : 112) * k;
  const basePose = samplePlayer(g, p);
  const pose = own && p.id === 0 ? localHand(v, p, basePose, dir, x, sy) : basePose;
  if (!ghost) {
    if (isIce(g.map, body)) skate(v, p, x, y + 9 * k);
    else run(v, p, x, y + 9 * k);
  }
  r.image('arena:shadow', x, y + 8 * k, 87 * k, 35 * k, { alpha });
  // Stationary fox spirits block a throw. Only the monkey's clones mimic attacks.
  if (fox) {
    power(v, p, x, y, alpha);
    drawMascot(r, pose, p.char, x, sy, size, dir, alpha, 0xffbadf);
    return;
  }
  if (melee) swing(v, p, x, y, alpha);
  if (p.buff > 0 || p.stun > 0 || p.slowT > 0) {
    const col = p.stun > 0 || p.slowT > 0 ? 0xb879ff : tint;
    glow(r, x, sy, 172 * k, 178 * k, col, 0.48 * alpha);
    if (p.char !== 4 || !p.buff) sigil(r, x, y - 9 * k, 130 * k, col, t * 1.4, 0.66 * alpha);
    if (p.buff > 0) power(v, p, x, y, alpha);
  }
  if (own) r.image('arena:player', x, y + 3 * k, 112 * k, 73 * k);
  if (own && !p.charge && !melee) {
    const a = screenAngle(p.angle);
    const distance = 65 * k + 10;
    r.image('arena:direction', x + cos(a) * distance, sy + sin(a) * distance, 20, 20, {
      rotation: a,
    });
  }
  if (dodge) {
    for (let j = 3; j >= 1; j--) {
      const d = min(a.t / 0.2, 1) * a.distance * z * j * 0.26;
      drawMascot(
        r, pose, p.char,
        x - cos(a.angle) * d,
        sy - sin(a.angle) * d * depth,
        size,
        dir,
        alpha * (0.43 - 0.09 * j),
        tint,
        true,
      );
    }
  }
  drawMascot(r, pose, p.char, x, sy, size, dir, alpha);
  if (p.char === 2 && p.buff > 0)
    flare(r, x + dir * 11 * k, sy - 25 * k, 75 * k, 0x7af6ff, 0.79 + 0.2 * sin(t * 7));
  if (!ghost && !g.reducedShake && g.state === 'playing' && p.hurt > .22) {
    const flash = (p.hurt - .22) / .08;
    drawMascot(r, pose, p.char, x, sy, size, dir, flash * .8, 0xffffff, true);
  }
  if (g.isArmed(p) || (melee && a.armed)) {
    // Keep the grip on the moving fist. A melee attack drives the weapon
    // angle from the sweep, while the socket still comes from the skeleton.
    const sweep = melee ? screenAngle(a.angle + (a.t / a.duration - 0.5) * 2.6) : undefined;
    const tip = heldWeapon(r, pose, p.char, x, sy, size, dir, { sweep, alpha });
    if (p.charge && !ghost) charge(v, p, tip.x, tip.y);
  }
  if (!ghost) {
    if (p.windUntil > g.roundT) {
      const a = atan2(p.vy * depth, p.vx);
      for (const side of [-1, 1]) {
        const bx = x - side * sin(a) * size * 0.22, by = y + side * cos(a) * size * 0.22;
        r.image('arena:beam', bx - cos(a) * size * 0.46, by - sin(a) * size * 0.46,
          size * 0.78, 8, { rotation: a, tint: 0x5dffeb, add: true, alpha: 0.6 });
      }
    }
    v.labels.push({ x, y, p });
  }
}

function labels(v: ArenaView) {
  const { r, g } = v;
  // Reserve the silhouettes before laying out tags. Two fighters can be
  // vertically aligned near a bridge, with one standing in the other's label.
  const k = v.scale;
  const occupied = v.labels.map(({ x, y }) => ({
    x, half: 55 * k, top: y - 113 * k, bottom: y + 22 * k,
  }));
  // Resolve vertical label collisions, giving the current fighter first choice.
  v.labels.sort((a, b) => Number(b.p.id === v.obs.id) - Number(a.p.id === v.obs.id) || b.y - a.y);
  for (const label of v.labels) {
    const { p } = label;
    const extra =
      p.stun > 0
        ? '定身'
        : p.slowT > 0
          ? '减速'
          : p.detain !== null
            ? '扣押中'
            : p.empowered
              ? p.char === 6 ? '冰封待发' : '神技强化'
              : p.windUntil > g.roundT
                ? '乘风'
                : isIce(g.map, p) ? '冰面' : '';
    const focused = p === v.obs;
    const headroom = extra ? 36 : 15;
    const footroom = p.charge ? 21 : 15;
    const top = r.top + 116 + headroom;
    const bottom = r.bottom - (r.touch ? 22 : 81) - footroom;
    const left = r.left + 41, right = r.right - 41;
    const above = label.y - 115 * k - footroom - (focused ? 8 : 0);
    const below = label.y + 26 * k + headroom;
    let x = g.clamp(label.x, left, right), y = g.clamp(above, top, bottom);
    // Prefer a nearby row on the same column, then try either flank.
    place: for (let row = 0; row < 6; row++) {
      for (const shift of [0, -86, 86]) {
        const px = g.clamp(label.x + shift, left, right);
        for (const py of [above - row * 44, below + row * 44]) {
          if (py < top || py > bottom) continue;
          if (occupied.some((box) => abs(px - box.x) < box.half + 41 &&
              py + footroom > box.top && py - headroom < box.bottom)) continue;
          x = px;
          y = py;
          break place;
        }
      }
    }
    occupied.push({ x, half: 41, top: y - headroom, bottom: y + footroom });
    // Only displaced tags need a leader. Stop at the outside of the head,
    // never at the centre of the sprite, where a line would cross the face.
    if (x !== label.x || (y !== above && y !== below)) {
      const dx = x - label.x, dy = y - (label.y - 46 * k);
      const edge = 66 * k / hypot(dx, dy);
      if (edge < 1) r.line(x, y, x - dx * (1 - edge), y - dy * (1 - edge), 2, '#173455', .46);
    }
    const mine = p.id === 0;
    const stroke = '#173455';
    const width = 46, unit = width / p.maxHp;
    // IDs distinguish two players using the same hero without covering the
    // action with six nameplates. The local player's tag matches their ring.
    r.image(mine ? 'arena:you' : 'arena:foe', x, y, 82, 28);
    r.text(mine ? '你' : p.id + 1, x - 27, y, mine ? 16 : 18, stroke, { weight: 'bold' });
    for (let i = 0; i < p.maxHp; i++) {
      const left = x - 11 + unit * i;
      r.rect(left, y - 4, unit - 1.5, 8, p.hp > i ? (mine ? '#60fec9' : '#ff6c70') : '#526789');
      if (p.hp > i) r.rect(left, y - 4, unit - 1.5, 2, '#fffde5', 0.42);
    }
    if (p.charge) {
      const meter = chargeMeter(g, p.charge);
      r.rect(x - width / 2 - 2, y + 10, width + 2, 8, stroke);
      r.rect(x - width / 2, y + 12, (width - 2) * meter.amount, 4, meter.color);
    }
    if (extra)
      r.text(extra, x, y - 23, 17, extra === '冰面' ? '#c2ffff' : p.stun > 0 || p.slowT > 0 ? '#e9c6ff' : '#ffe68e', {
        weight: 'bold',
        stroke,
      });
  }
}

function contact(v: ArenaView, p: Player, x: number, y: number) {
  // Damage resolves at the end of the tick. Keep the first flash visible
  // during hit stop, then sweep through the contact along the actual strike.
  if (p.hurt <= 0 || p.lastHitBy === null || p.hitPower <= 0) return;
  const { r, scale: k } = v;
  const power = limit((p.hitPower - 1) / 2);
  const age = max(0, .3 - p.hurt - v.g.clock.lag / 60);
  const u = age / (.135 + .065 * power);
  if (u >= 1) return;
  const a = screenAngle(p.hitAngle), dx = cos(a), dy = sin(a);
  const centerX = x - dx * (30 - 14 * u) * k, centerY = y - dy * (26 - 10 * u) * k;
  const size = (109 + power * 51) * k;
  const d = size * (.75 + .46 * (1 - (1 - u) ** 4));
  const alpha = limit((1 - u) * 1.6);
  r.image('impact:star', centerX, centerY, d, d * .86, { rotation: a, alpha });
  const travel = (u - .25) * size * .72;
  r.image('impact:cut', centerX + dx * travel, centerY + dy * travel, d * 1.46, d * .53,
    { rotation: a, alpha: alpha * (1 - u * .5) });
  if (u < .45) glow(r, centerX, centerY, d * 1.15, d, 0xffe174, .85 * (1 - u / .45));
}

function impacts(v: ArenaView) {
  const { r, g, X, Y, z } = v;
  for (const p of g.particles) {
    if (!inSight(v.obs, p, g.map)) continue;
    const x = X(p.x),
      y = Y(p.y);
    if (!onScreen(v, x, y, 60)) continue;
    const k = limit(p.t / 0.42),
      size = p.size * z;
    const vx = p.vx,
      vy = p.vy,
      tint = hex(p.color);
    r.image('arena:spark', x, y, size * (2.8 + hypot(vx, vy) * 2) * k, size * 1.55 * k, {
      rotation: atan2(vy, vx),
      tint,
      add: true,
      alpha: k,
    });
    if (p.size > 0.09) glow(r, x, y, size * 5, size * 5, tint, 0.55 * k);
  }
  // Labels are collected only for real, currently visible fighters. Keep
  // the strike above weapon trails but below damage numbers and health bars.
  if (!g.reducedShake && g.state === 'playing')
    for (const { p, x, y } of v.labels) contact(v, p, x, y - 30 * v.scale);
  for (const f of g.floaters) {
    if (!inSight(v.obs, f, g.map)) continue;
    const x = X(f.x),
      y = Y(f.y) - 24 - 72 * (1 - f.t);
    if (!onScreen(v, x, y)) continue;
    const parry = f.text === '破！' || f.text === '弹反';
    const k = limit((f.t - 0.54) / 0.3);
    if (parry || f.text === '−3') {
      const size = (parry ? 142 : 94) * (1.25 - k * 0.25);
      r.image('arena:burst', x + (parry ? 0 : 53), y, size, size * 0.76, {
        rotation: 0.24 * k, alpha: k,
      });
      if (parry) drawAura(r, x, y, 244 - 142 * k, g.globalT, 0xffb027, k);
    }
    r.text(f.text, x + (parry ? 0 : 53), y, parry ? 50 : f.text === '−3' ? 45 : 33, f.color, {
      weight: 'bold',
      stroke: '#173455',
      alpha: limit(f.t * 3),
    });
  }
}

export function drawArena(r: Scene, g: Game) {
  prepareArt(r);
  prepareImpacts(r);
  const obs = g.players[g.observerId] || g.players[0];
  if (!obs) return;
  const projection = arenaProjection(r, g, betweenTicks(g, obs, obs.px, obs.py));
  const v: ArenaView = {
    r, g, ...projection, obs, t: g.globalT - g.clock.lag / 60,
    // Scale bodies and their attached weapons together. Physical attack
    // ranges still use z and zy.
    scale: projection.spriteScale,
    labels: [],
  };
  drawIslands(r, g, projection);
  drawStructures(r, g, projection);
  drawPortals(r, g, projection);
  if (g.zone?.shrinking || g.zone?.duel) storm(v);
  for (const q of g.zones) lightning(v, q, false);
  for (const q of g.thunders) lightning(v, q, true);
  for (const a of g.artifacts) artifact(v, a);
  for (const w of g.weapons) {
    if (w.state === 'parked') parked(v, w);
    else if (w.state === 'dropped' || w.state === 'knocked') dropped(v, w);
  }
  aimGuide(v);
  const seen = g.players.filter((p) => g.visible(obs, p));
  if (obs.revealUntil > g.roundT || (obs.char === 2 && obs.buff > 0)) {
    for (const p of seen) {
      if (p === obs || !p.charge) continue;
      const path = g.aimPath(p);
      const sx = v.X(p.x), sy = v.Y(p.y);
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        r.line(sx + (a.x - p.x) * v.z, sy + (a.y - p.y) * v.zy,
          sx + (b.x - p.x) * v.z, sy + (b.y - p.y) * v.zy, 3, '#ff8664', .87);
      }
    }
  }
  // Sort walking bodies and decoys by their own ground contact, even when
  // the owner of a decoy has already walked out of sight.
  const bodies: { p: Player; body: Point & { angle: number } }[] = seen.map(p => ({ p, body: p }));
  for (const p of g.players) {
    if (!p.alive) continue;
    for (const body of p.clones) if (inSight(obs, body, g.map)) bodies.push({ p, body });
  }
  bodies.sort((a, b) => v.Y(a.body.y) - v.Y(b.body.y) || Number(a.body === obs) - Number(b.body === obs));
  for (const { p, body } of bodies) fighter(v, p, body);
  for (const w of g.weapons) {
    // An outbound shot is public. A recalled weapon homes in on its owner,
    // so hide the part of that path that would track an unseen fighter.
    if (w.state === 'out' || (w.state === 'return' &&
        (g.visible(obs, g.players[w.owner]) || inSight(obs, w, g.map)))) missile(v, w);
  }
  for (const w of g.phantoms) missile(v, w, true);
  impacts(v);
  labels(v);
  if (g.clock.finish) drawFinish(r, g, projection, g.clock.finish);
}
