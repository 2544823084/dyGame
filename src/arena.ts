import { drawMascot } from './mascots.js';
import { drawIslands } from './islands.js';
import { arenaProjection } from './projection.js';
import layout from './lagoon.json';
import { samplePlayer } from './actors.js';
import type { Scene } from './render.js';
import type { Game, Player, Weapon, Point, Artifact, Thunder, Zone, Phantom } from './game.js';
import { drawAura, drawBolt } from './shaders.js';
import { combatTints as colors, prepareArt } from './arena-art.js';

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
  x > -pad && x < v.r.w + pad && y > -pad && y < v.r.h + pad;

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
  const { r, g, z, ox, oy, t } = v;
  if (!g.zone) return;
  const radius = g.zone.radius * z;
  const half = radius * 1.28;
  const l = ox - half,
    top = oy - half * depth,
    rt = ox + half,
    b = oy + half * depth;
  // A single transparent disk and four cheap rectangles avoid masks or a
  // screen-sized render texture while the playable area collapses.
  if (top > 0) r.rect(0, 0, r.w, top, '#bb2928', 0.2);
  if (b < r.h) r.rect(0, b, r.w, r.h - b, '#bb2928', 0.2);
  if (l > 0) r.rect(0, top, l, b - top, '#bb2928', 0.2);
  if (rt < r.w) r.rect(rt, top, r.w - rt, b - top, '#bb2928', 0.2);
  r.image('arena:storm', ox, oy, 2 * half, b - top);
  const n = max(3, Math.floor(radius / 42));
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n + t * 0.12,
      x = ox + radius * cos(a),
      y = oy + radius * depth * sin(a);
    if (!onScreen(v, x, y, 90)) continue;
    const spark = 0.48 + 0.47 * sin(7 * t + i * 45);
    glow(r, x, y, 112, 112, 0xff671d, 0.45 * spark);
    if (spark > 0.72)
      r.image('arena:lightning', x, y - 53, 36, 106, {
        alpha: (spark - 0.72) * 3,
        add: true,
        tint: 0xffca7f,
      });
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

function missile(v: ArenaView, w: Weapon | Phantom, ghost = false) {
  const { r, X, Y, g, t } = v;
  const x = X(w.x),
    y = Y(w.y);
  if (!onScreen(v, x, y, 490)) return;
  const id = w.char ?? g.players[w.owner].char;
  const full = w.full && w.bounces === 0 && w.state === 'out';
  const returning = w.state === 'return';
  // A missed throw can still freeze on the way back. Phantom shots never carry frost.
  const frost = 'frost' in w && w.frost;
  const tint = w.rally ? 0xff394c : frost ? 0x36bcff : returning ? 0x00bcce : full ? 0xffa515 : colors[id];
  const strength = ghost ? 0.4 : 1, kSize = v.scale;
  const trail = w.trail;
  for (let j = 0; j < trail.length; j++) {
    const from = trail[j],
      to = trail[j + 1] || w;
    const px = X(from.x),
      py = Y(from.y),
      qx = X(to.x),
      qy = Y(to.y);
    const amt = (j + 1) / trail.length,
      k = amt * strength;
    const a = atan2(qy - py, qx - px);
    // One solid stroke and a narrower highlight make the throw readable on
    // both bright grass and water, including the Canvas fallback.
    const width = (full ? 24 : 16) * amt * kSize;
    r.line(px, py, qx + cos(a), qy + sin(a), width, tint, k);
    r.line(px, py, qx + cos(a), qy + sin(a), width * 0.42, 0xfffef3, k);
    if (j % 3 === 0) {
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
  r.image('arena:cast', x + 22 * kSize, y + 25 * kSize, 78 * kSize, 28 * kSize, { alpha: strength });
  if (!ghost && r.gpu && (returning || full || w.rally || frost)) {
    drawAura(r, x, y, (full ? 179 : 147) * kSize, t, tint, full ? 1.04 : 0.87, returning);
  } else {
    sigil(r, x, y, (full ? 93 : 74) * kSize, tint, -w.spin, strength * (full ? 0.88 : 0.52));
  }
  if (frost) r.image('arena:snow', x, y, 114 * kSize, 114 * kSize, { rotation: -t * 3, alpha: 0.83 });
  weapon(r, id, x, y, w.spin, (full ? 104 : 92) * kSize, strength);
  flare(r, x + 31 * kSize * cos(w.spin), y + 31 * kSize * sin(w.spin), 78 * kSize, 0xfff8d7, strength * 0.78);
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

function charge(v: ArenaView, p: Player, x: number, y: number, alpha: number) {
  const { r, g, t, scale: k } = v;
  if (!p.charge) return;
  const u = p.charge.t;
  const full = g.chargeInfo(u).full;
  const amount = limit(u / 1.5) * (1 - 0.43 * limit((u - 2.3) / 0.5));
  const tint = full ? 0xffdf5b : colors[p.char];
  glow(r, x, y, 119 * k, 119 * k, tint, amount * (r.gpu ? 0.44 : 0.67) * alpha);
  if (r.gpu && alpha === 1) {
    drawAura(r, x, y, (92 + amount * 70) * k, t, tint, amount * (full ? 0.76 : 0.56), true);
  } else {
    sigil(r, x, y, (68 + amount * 24) * k, tint, t * 3, amount * 0.58 * alpha);
  }
  for (let j = 0; j < 8; j++) {
    const a = (j * TAU) / 8 + t * 1.8;
    const q = (t * 1.6 + j * 0.27) % 1;
    const radius = (21 + 52 * (1 - q)) * k;
    r.image('arena:spark', x + radius * cos(a), y + radius * sin(a), 34 * k, 10 * k, {
      tint,
      alpha: alpha * amount * sin(q * Math.PI),
      add: true,
      rotation: a,
    });
  }
  if (full) flare(r, x, y, (145 + sin(t * 22) * 28) * k, 0xffed99, alpha * 0.95);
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

function fighter(v: ArenaView, p: Player, body: Point & { angle: number } = p) {
  const { r, g, z, t, obs, X, Y } = v;
  const x = X(body.x),
    y = Y(body.y);
  if (!onScreen(v, x, y, 205)) return;
  const ghost = body !== p, fox = ghost && p.char === 5;
  const alpha = fox ? 0.68 : ghost ? 0.45 : 1;
  const own = p.id === obs.id && !ghost;
  const a = p.action,
    dodge = a?.type === 'dodge',
    melee = a?.type === 'melee';
  const dir = cos(fox ? body.angle : p.angle) < -0.02 ? -1 : 1;
  const pose = samplePlayer(g, p);
  const tint = colors[p.char];
  const k = v.scale;
  const sy = y - 36 * k,
    size = (ghost ? 102 : 112) * k;
  // Cast shadows fall to the lower right, matching the sun in art/lagoon.py.
  r.image('arena:cast', x + 31 * k, y + 21 * k, 115 * k, 66 * k, { rotation: .51, alpha });
  r.image('arena:shadow', x, y + 4 * k, 70 * k, 38 * k, { alpha });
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
  if (p.hurt > 0.06) {
    const strength = (p.hurt - 0.06) / 0.24;
    drawMascot(r, pose, p.char, x, sy, size, dir, strength * 0.73, 0xffffff, true);
    glow(r, x, y, 160 * k, 160 * k, 0xff6515, strength * 0.7);
    sigil(r, x, y, (205 - 122 * strength) * k, 0xffaa61, strength * 0.25, strength * 0.7);
  }
  if (g.isArmed(p) || (melee && a.armed)) {
    // Keep the grip on the moving fist. A melee attack drives the weapon
    // angle from the sweep, while the socket still comes from the skeleton.
    const sweep = melee ? screenAngle(a.angle + (a.t / a.duration - 0.5) * 2.6) : undefined;
    const { x: wx, y: wy, rotation: orientation, width } = pose.mount(x, sy, size, dir, sweep);
    weapon(r, p.char, wx, wy, orientation, width, alpha);
    if (p.charge) {
      const d = p.char === 1 ? 0 : 34 * k;
      charge(v, p, wx + cos(orientation) * d, wy + sin(orientation) * d, alpha);
    }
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
                : '';
    const focused = p === v.obs;
    const headroom = extra ? 36 : 15;
    const footroom = p.charge ? 21 : 15;
    const top = v.oy - v.height / 2 + headroom;
    const bottom = v.oy + v.height / 2 - footroom;
    const left = v.ox - v.width / 2 + 41, right = v.ox + v.width / 2 - 41;
    const above = label.y - 115 * k - footroom - (focused ? 14 : 0);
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
    const d = hypot(x - label.x, y - label.y);
    if (d > 98) {
      const t = 38 * k / d;
      r.line(x, y, label.x + (x - label.x) * t, label.y + (y - label.y) * t, 2, '#173455', 0.54);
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
      const u = p.charge.t;
      r.rect(x - width / 2 - 2, y + 10, width + 2, 8, stroke);
      r.rect(
        x - width / 2,
        y + 12,
        (width - 2) * limit(u / 1.5) * (1 - 0.35 * limit((u - 2.3) / 0.5)),
        4,
        g.chargeInfo(u).full ? '#ffe764' : '#ffd5a4',
      );
    }
    if (extra)
      r.text(extra, x, y - 23, 17, p.stun > 0 || p.slowT > 0 ? '#e9c6ff' : '#ffe68e', {
        weight: 'bold',
        stroke,
      });
  }
}

function impacts(v: ArenaView) {
  const { r, g, X, Y, z } = v;
  for (const p of g.particles) {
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
  for (const f of g.floaters) {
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
  const obs = g.players[g.observerId] || g.players[0];
  if (!obs) return;
  const projection = arenaProjection(r, g);
  const v: ArenaView = {
    r, g, ...projection, obs, t: g.globalT,
    scale: max(0.325, min(0.495, projection.z / 31)),
    labels: [],
  };
  drawIslands(r, g, projection);
  if (g.zone?.shrinking || g.zone?.duel) storm(v);
  for (const q of g.zones) lightning(v, q, false);
  for (const q of g.thunders) lightning(v, q, true);
  for (const a of g.artifacts) artifact(v, a);
  for (const w of g.weapons)
    if (w.state === 'dropped' || w.state === 'knocked') dropped(v, w);
  const seen = g.players.filter((p) => g.visible(obs, p));
  if (obs.revealUntil > g.roundT || (obs.char === 2 && obs.buff > 0)) {
    for (const p of seen) {
      if (p === obs || !p.charge) continue;
      const path = g.aimPath(p);
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        r.line(v.X(a.x), v.Y(a.y), v.X(b.x), v.Y(b.y), 3, '#ff8664', 0.87);
      }
    }
  }
  seen.sort((a, b) => Number(a === obs) - Number(b === obs) || a.y - b.y);
  for (const p of seen) {
    for (const clone of p.clones) fighter(v, p, clone);
    fighter(v, p);
  }
  for (const w of g.weapons)
    if (w.state === 'out' || w.state === 'return') missile(v, w);
  for (const w of g.phantoms) missile(v, w, true);
  labels(v);
  impacts(v);
}
