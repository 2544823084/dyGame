import { arenaProjection } from './projection.js';
import { samplePlayer } from './actors.js';
import type { Scene } from './render.js';
import type { Game, Player, Weapon, Wall, Point, Artifact, Thunder, Zone, Phantom } from './game.js';
import { drawAura, drawBolt } from './shaders.js';
import { prepareArt } from './arena-art.js';

interface ArenaView extends ReturnType<typeof arenaProjection> {
  r: Scene;
  g: Game;
  t: number;
  obs: Player;
  scale: number;
  labels: (Point & { p: Player })[];
}

const TAU = Math.PI * 2;
const { cos, sin, min, max, abs, hypot, atan2 } = Math;
const colors = [0xffb943, 0xff7545, 0x7aeaff, 0xca90ff];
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

function ground(v: ArenaView) {
  const { r, g, ox, oy, z, t, X, Y } = v;
  const { map } = g;
  const sky = max(r.w, (r.h * 16) / 9);
  r.image('sky', r.w / 2, r.h / 2, sky, (sky * 9) / 16, { tint: 0x92c9d4 });
  r.rect(0, 0, r.w, r.h, '#001621', 0.26);
  r.image('arena:vignette', r.w / 2, r.h / 2, r.w, r.h);
  const h = map.height * z;
  function island(key: string, x: number, w: number) {
    const l = x - w / 2, y = oy - h / 2;
    r.rect(l - 3, y + 9, w + 6, h + 8, '#031921', 0.85);
    r.rect(l - 2, y + 4, w + 4, h + 6, '#87603b');
    r.rect(l - 2, y - 2, w + 4, h + 8, '#152a2c');
    r.image(key, x, oy, w, h);
    r.rect(l, y, w, h, '#001920', 0.15);
  }
  island('floor', ox, h);
  for (const side of [-1, 1]) {
    const edge = map.width / 2;
    island('arena:wing', X(side * (edge + map.wing) / 2), (edge - map.wing) * z);
    const gap = map.wing - map.height / 2;
    const cx = X(side * (map.wing - gap / 2));
    for (const y of map.bridges) {
      const w = (gap + 1.6) * z, bh = map.bridgeHalf * 2 * z;
      r.image('arena:ink', cx, Y(y) + 9, w * 1.5, bh * 1.6);
      r.image('arena:bridge', cx, Y(y), w, bh);
    }
  }
  for (const pad of map.pads) {
    const x = X(pad.x), y = Y(pad.y), d = 2 * z * pad.r;
    glow(r, x, y, d * 2.1, d * 2.1, 0x36f8da, 0.3 + 0.1 * sin(t * 4));
    r.image('arena:wind', x, y, d, d);
    sigil(r, x, y, d * 1.31, 0x65ffec, -t * 0.75, 0.65);
  }
  if (g.zone?.shrinking || g.zone?.duel) storm(v);

  // Sparse flecks of gold leaf. Use a repeatable layout; cosmetic effects never
  // consume random numbers that would change AI decisions between frames.
  for (let i = 0; i < 8; i++) {
    const x = ((i * 563 + t * 27 + ox * 0.72 + 5000) % (r.w + 80)) - 40;
    const y = ((i * 445 + t * 19 + oy * 0.72 + 6000) % (r.h + 120)) - 60 + 27 * sin(i + t);
    const b = 17 + i * 1.6;
    r.image('arena:leaf', x, y, b, b * (0.66 + 0.32 * sin(t * 2 + i)), {
      rotation: i * 1.7 + t * 0.73,
      alpha: 0.44 + 0.18 * cos(i + t),
    });
  }
  for (let i = 0; i < 45; i++) {
    const x = ((i * 373 + t * 12 + ox * 0.3 + 12000) % (r.w + 100)) - 50;
    const y = ((i * 233 + t * 4 + oy * 0.3 + 9000) % (r.h + 100)) - 50 + 24 * sin(i * 0.9 + t * 0.7);
    const a = 0.42 + 0.36 * sin(t * 1.8 + i);
    const b = ((i % 4) + 1) * 2.8;
    if (a > 0.46 && b >= 6) glow(r, x, y, b * 5, b * 5, 0xffbf47, a * 0.34);
    r.image('arena:spark', x, y, b, b * 1.5, {
      rotation: i + t * 0.8,
      tint: 0xffdf90,
      alpha: a,
      add: true,
    });
  }
}

function storm(v: ArenaView) {
  const { r, g, z, ox, oy, t } = v;
  if (!g.zone) return;
  const radius = g.zone.radius * z;
  const half = radius * 1.28;
  const l = ox - half,
    top = oy - half,
    rt = ox + half,
    b = oy + half;
  // A single transparent disk and four cheap rectangles avoid masks or a
  // screen-sized render texture while the playable area collapses.
  if (top > 0) r.rect(0, 0, r.w, top, '#bb2928', 0.2);
  if (b < r.h) r.rect(0, b, r.w, r.h - b, '#bb2928', 0.2);
  if (l > 0) r.rect(0, top, l, 2 * half, '#bb2928', 0.2);
  if (rt < r.w) r.rect(rt, top, r.w - rt, 2 * half, '#bb2928', 0.2);
  r.image('arena:storm', ox, oy, 2 * half, 2 * half);
  const n = max(3, Math.floor(radius / 42));
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n + t * 0.12,
      x = ox + radius * cos(a),
      y = oy + radius * sin(a);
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

function obstacle(v: ArenaView, o: Wall) {
  const { r, z, X, Y, t } = v;
  const x = X(o.x + o.w / 2), y = Y(o.y + o.h / 2);
  const h = o.h * z, w = max(o.w * z, z * 0.6);
  if (!o.gold) {
    r.image('arena:ink', x, y, w * 2.3, h * 2.2);
    r.image('arena:plinth', x, y, w * 1.2, h * 1.2);
    r.image('arena:maple', x, y - h * 0.43, w * 1.85, h * 1.62, {
      flipX: o.x < 0, rotation: sin(t * 1.6 + o.x) * 0.018,
    });
    return;
  }
  r.image('arena:wall', x, y, (w * 64) / 24, h, { flipX: o.gold < 0 });
  const edge = x + o.gold * w * 0.53;
  const wy = y + h * (((t * 0.45 + o.x + 20) % 1) - 0.5);
  glow(r, edge, wy, z * 2, z * 4.5, 0xffad25, 0.55);
  flare(r, edge, wy, z * 3, 0xffe598, 0.86, Math.PI / 2);
  for (const end of [y - h / 2, y + h / 2]) {
    r.image('arena:plinth', x, end, z * 1.45, z * 1.45);
    glow(r, x, end, z * 1.9, z * 1.9, 0x55f5d2, 0.32);
  }
}

function lightning(v: ArenaView, q: Zone | Thunder, isCast: boolean) {
  const { r, t, z, X, Y } = v;
  const x = X(q.x),
    y = Y(q.y),
    d = q.r * z * 2;
  if (!onScreen(v, x, y, d)) return;
  const active = 'arm' in q ? (q.arm <= 0 ? 1 : 0.28) : limit(1 - q.t / 0.8);
  glow(r, x, y, d * 1.25, d * 1.25, 0xa250ff, 0.2 + 0.37 * active);
  sigil(r, x, y, d * 1.12, 0xe7bfff, t * (isCast ? 2 : -1), 0.55 + 0.4 * active);
  if (isCast) {
    sigil(r, x, y, d * (0.03 + 1.09 * active), 0xffc9ff, -t, 0.8);
    if (q.t < 0.24) {
      if (r.gpu) drawBolt(r, x, y, t, 1.13 - q.t * 2.1);
      else r.image('arena:lightning', x, y - 230, 108, 460, { add: true, flipX: sin(t * 65) > 0 });
      flare(r, x, y, 282, 0xffffff, 0.92);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const a = t * 3 + (i * TAU) / 3;
      r.image('arena:lightning', x + d * 0.23 * cos(a), y + d * 0.23 * sin(a), 32, d * 0.43, {
        rotation: a + Math.PI / 2,
        add: true,
        alpha: active,
      });
    }
  }
}

function artifact(v: ArenaView, q: Artifact) {
  const { r, t, X, Y } = v;
  const x = X(q.x),
    y = Y(q.y);
  if (!onScreen(v, x, y)) return;
  const id = q.type === '葫芦' ? 0 : q.type === '芭蕉扇' ? 1 : 2;
  r.image('arena:ink', x, y + 8, 88, 45);
  r.image('arena:base', x, y + 11, 74, 40, { add: true, tint: 0xe3b4ff, alpha: 0.8 });
  glow(r, x, y - 12, 113, 120, 0xca93ff, 0.53);
  r.image('arena:relic' + id, x, y - 14 + sin(t * 3 + x * 0.015) * 4, 52, 52);
  flare(r, x + 15, y - 29, 38, 0xfff5cd, 0.55 + 0.44 * sin(t * 4));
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
  r.image('arena:ink', x, y + 6, 80 * k, 30 * k);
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
  const tint = w.rally ? 0xff4d21 : returning ? 0x4affec : full ? 0xffbf39 : colors[id];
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
    const size = (full ? 40 : 27) * amt * kSize;
    glow(r, px, py, size * 2.3, size * 1.5, tint, k * 0.62);
    // Stay in additive blending for the complete ribbon so long trails
    // don't force the sprite batcher to flush for every segment.
    const len = hypot(qx - px, qy - py) + 1;
    r.image('arena:beam', (px + qx) / 2, (py + qy) / 2, len, kSize * amt * (full ? 16 : 10), {
      rotation: a,
      tint: returning ? 0xc8ffff : 0xfff6c9,
      alpha: k,
      add: true,
    });
    if (full || returning || w.rally) {
      const offset = sin(amt * 11 - t * 13) * (16 - amt * 11) * kSize;
      r.image('arena:beam', (px + qx) / 2 - sin(a) * offset, (py + qy) / 2 + cos(a) * offset, len, 4, {
        rotation: a,
        tint,
        alpha: k * 0.74,
        add: true,
      });
    }
    if (j % 3 === 0) {
      const shift = sin(t * 10 + j * 0.6) * (21 - 12 * amt) * kSize;
      const sx = px - shift * sin(a),
        sy = py + shift * cos(a);
      r.image('arena:spark', sx, sy, 23 * amt, 8 * amt, { rotation: a, alpha: k, tint, add: true });
    }
  }
  glow(r, x, y, 120 * kSize, 120 * kSize, tint, 0.65 * strength);
  if (!ghost && r.gpu && (returning || full || w.rally)) {
    drawAura(r, x, y, (full ? 179 : 147) * kSize, t, tint, full ? 1.04 : 0.87, returning);
  } else {
    sigil(r, x, y, (full ? 93 : 74) * kSize, tint, -w.spin, strength * (full ? 0.88 : 0.52));
  }
  weapon(r, id, x, y, w.spin, (full ? 104 : 92) * kSize, strength);
  flare(r, x + 31 * kSize * cos(w.spin), y + 31 * kSize * sin(w.spin), 78 * kSize, 0xfff8d7, strength * 0.78);
}

function swing(v: ArenaView, p: Player, x: number, y: number, alpha: number) {
  const { r, z } = v;
  const a = p.action;
  if (a?.type !== 'melee') return;
  const distance = a.armed ? (p.char === 2 ? 3 : 2.5) : 1.2;
  const arc = (a.armed ? [140, 120, 70, 120][p.char] : 70) + (p.char === 1 ? 30 : 0);
  const d = (distance * z * 320) / 147;
  const phase = limit((a.t - a.windup) / (a.duration - a.windup));
  const early = a.t <= 0.115;
  const tint = early ? 0xffe271 : colors[p.char];
  const brightness = early ? 0.73 : a.didAttack ? 1 - phase * 0.8 : 0.44;
  r.image('arena:arc' + arc, x, y, d, d, {
    rotation: a.angle,
    add: true,
    tint,
    alpha: alpha * brightness,
  });
  if (a.didAttack) {
    const angle = a.angle + ((phase - 0.5) * arc * Math.PI) / 180;
    const px = x + distance * z * cos(angle),
      py = y + distance * z * sin(angle);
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

// The four active powers get their own motion signatures as well as a color.
// Timing comes from the live buff so pause, hit-stop and reset stay in sync.
function power(v: ArenaView, p: Player, x: number, y: number, alpha: number) {
  const { r, t, scale: k } = v;
  const color = colors[p.char];
  const elapsed = (p.char === 1 || p.char === 2 ? 3 : 4) - p.buff;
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
  }
}

function fighter(v: ArenaView, p: Player, body: Point = p) {
  const { r, g, z, t, obs, X, Y } = v;
  const x = X(body.x),
    y = Y(body.y);
  if (!onScreen(v, x, y, 205)) return;
  const ghost = body !== p,
    alpha = ghost ? 0.45 : 1;
  const own = p.id === obs.id && !ghost;
  const a = p.action,
    dodge = a?.type === 'dodge',
    melee = a?.type === 'melee';
  const dir = cos(p.angle) < -0.02 ? -1 : 1;
  const pose = samplePlayer(g, p);
  const tint = colors[p.char];
  const k = v.scale;
  const sy = y - 16 * k,
    size = (ghost ? 102 : 112) * k;
  r.image('arena:ink', x - 6 * k, y + 24 * k, 142 * k, 63 * k, { alpha });
  r.image('arena:ink', x, sy, 166 * k, 170 * k, { alpha: 0.54 * alpha });
  if (!ghost) {
    r.image('arena:base', x, y + 21 * k, (own ? 121 : 112) * k, (own ? 49 : 44) * k, {
      tint: own ? 0xffdf78 : 0xff6245,
      alpha: own ? 1 : 0.67,
      add: true,
    });
    if (own) glow(r, x, y + 19 * k, 131 * k, 55 * k, 0xffbe34, 0.32 + 0.07 * sin(t * 4));
  }
  if (melee) swing(v, p, x, y, alpha);
  if (p.buff > 0 || p.stun > 0 || p.slowT > 0) {
    const col = p.stun > 0 || p.slowT > 0 ? 0xb879ff : tint;
    glow(r, x, sy, 172 * k, 178 * k, col, 0.48 * alpha);
    sigil(r, x, y - 9 * k, 130 * k, col, t * 1.4, 0.66 * alpha);
    if (p.buff > 0) power(v, p, x, y, alpha);
  }
  if (own && !p.charge && !melee) {
    r.image('arena:direction', x + cos(p.angle) * 75 * k, y + sin(p.angle) * 75 * k, 17, 17, {
      rotation: p.angle,
    });
  }
  if (dodge) {
    for (let j = 3; j >= 1; j--) {
      const d = min(a.t / 0.2, 1) * a.distance * z * j * 0.26;
      pose.draw(
        r,
        x - cos(a.angle) * d,
        sy - sin(a.angle) * d,
        size,
        dir,
        alpha * (0.43 - 0.09 * j),
        tint,
        true,
      );
    }
  }
  if (p.id === 0 && p.alive) glow(r, x, sy, 175 * k, 168 * k, 0xffc245, 0.17);
  pose.draw(r, x, sy, size, dir, alpha);
  if (p.char === 2 && p.buff > 0)
    flare(r, x + dir * 11 * k, sy - 25 * k, 75 * k, 0x7af6ff, 0.79 + 0.2 * sin(t * 7));
  if (p.hurt > 0.06) {
    const strength = (p.hurt - 0.06) / 0.24;
    pose.draw(r, x, sy, size, dir, strength * 0.73, 0xffffff, true);
    glow(r, x, y, 160 * k, 160 * k, 0xff6515, strength * 0.7);
    sigil(r, x, y, (205 - 122 * strength) * k, 0xffaa61, strength * 0.25, strength * 0.7);
  }
  if (g.isArmed(p) || (melee && a.armed)) {
    // Keep the grip on the moving fist. A melee attack drives the weapon
    // angle from the sweep, while the socket still comes from the skeleton.
    const sweep = melee ? a.angle + (a.t / a.duration - 0.5) * 2.6 : undefined;
    const { x: wx, y: wy, rotation: orientation, width } = pose.mount(x, sy, size, dir, sweep);
    weapon(r, p.char, wx, wy, orientation, width, alpha);
    if (p.charge) {
      const d = p.char === 1 ? 0 : 34 * k;
      charge(v, p, wx + cos(orientation) * d, wy + sin(orientation) * d, alpha);
    }
  }
  if (!ghost) {
    if (p.windUntil > g.roundT) {
      const a = atan2(p.vy, p.vx);
      for (const side of [-1, 1]) {
        const bx = x - side * sin(a) * size * 0.22, by = y + side * cos(a) * size * 0.22;
        r.image('arena:beam', bx - cos(a) * size * 0.46, by - sin(a) * size * 0.46,
          size * 0.78, 8, { rotation: a, tint: 0x5dffeb, add: true, alpha: 0.6 });
      }
    }
    v.labels.push({ x, y: y - size * 0.77 - 15, p });
  }
}

function labels(v: ArenaView) {
  const { r, g } = v;
  const placed: Point[] = [];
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
              ? '神技强化'
              : p.windUntil > g.roundT
                ? '乘风'
                : '';
    // Keep labels inside the play area. At the north edge flip underneath
    // the fighter; when several meet, try the closest clear row on either side.
    const x = g.clamp(label.x, v.ox - v.width / 2 + 42, v.ox + v.width / 2 - 42);
    const top = v.oy - v.height / 2 + (extra ? 41 : 22);
    const bottom = v.oy + v.height / 2 - 21;
    let y = label.y;
    const below = v.Y(p.y) + 40 * v.scale + (extra ? 44 : 23);
    for (let row = 0; row < 12; row++) {
      const candidate = row % 2 === 0 ? label.y - row * 28 : below + (row - 1) * 28;
      if (candidate < top || candidate > bottom) continue;
      if (placed.some((q) => abs(x - q.x) < 100 && abs(candidate - q.y) < 55)) continue;
      y = candidate;
      break;
    }
    placed.push({ x, y });
    const mine = p.id === 0;
    const name = (mine ? '你' : '0' + (p.id + 1)) + ' · ' + g.CHARS[p.char].name;
    const col = mine ? '#79f3bf' : '#ff785b';
    const edge = mine ? '#fff1ab' : '#fff1e3';
    const stroke = '#091c24';
    const width = 69,
      unit = width / p.maxHp;
    r.image('arena:ink', x, y - 7, 151, 42, { alpha: 0.65 });
    r.text(name, x, y - 8, 19, edge, { weight: 'bold', stroke });
    r.rect(x - width / 2 - 3, y + 4, width + 5, 10, stroke, 0.96);
    for (let i = 0; i < p.maxHp; i++) {
      const left = x - width / 2 + unit * i;
      r.rect(left, y + 6, unit - 2, 6, p.hp > i ? col : '#374747');
      if (p.hp > i) r.rect(left, y + 6, unit - 2, 1.5, '#fffee5', 0.72);
    }
    if (p.charge) {
      const u = p.charge.t;
      r.rect(x - width / 2 - 2, y + 14, width + 2, 6, stroke);
      r.rect(
        x - width / 2,
        y + 15,
        (width - 2) * limit(u / 1.5) * (1 - 0.35 * limit((u - 2.3) / 0.5)),
        4,
        g.chargeInfo(u).full ? '#ffe764' : '#ffd5a4',
      );
    }
    if (extra)
      r.text(extra, x, y - 29, 17, p.stun > 0 || p.slowT > 0 ? '#e9c6ff' : '#ffe68e', {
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
      flare(r, x, y + 8, 230, 0xff902a, k * 0.91, -0.25);
      glow(r, x, y, 172, 132, 0xff9b2b, k * 0.45);
      if (parry) drawAura(r, x, y, 244 - 142 * k, g.globalT, 0xffb027, k);
    }
    r.text(f.text, x + (parry ? 0 : 53), y, parry ? 50 : f.text === '−3' ? 45 : 33, f.color, {
      weight: 'bold',
      stroke: '#431e13',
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
    scale: max(0.42, min(0.7, projection.z / 27)),
    labels: [],
  };
  ground(v);
  for (const q of g.zones) lightning(v, q, false);
  for (const q of g.thunders) lightning(v, q, true);
  for (const o of g.map.walls) obstacle(v, o);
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
  seen.sort((a, b) => a.y - b.y);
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
