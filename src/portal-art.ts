import { portalOpen } from './battlefield.js';
import type { Game } from './game.js';
import type { arenaProjection } from './projection.js';
import type { Scene } from './render.js';

type Brush = CanvasRenderingContext2D;
type Color = string | CanvasGradient;
type Pair = 0 | 1;
const tau = 2 * Math.PI;
const { sin, cos } = Math;
const themes = [
  { dark: '#112963', deep: '#1c48bd', mid: '#008bf3', bright: '#00e7ff', light: '#aafffa' },
  { dark: '#36145e', deep: '#6822be', mid: '#ba37f5', bright: '#ff67e7', light: '#ffccfb' },
];
const bronze = '#8b4125';

function gradient(g: CanvasGradient, ...stops: string[]) {
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

function paint(c: Brush, color: Color, stroke?: Color, weight = 0) {
  if (stroke) {
    c.lineWidth = weight;
    c.strokeStyle = stroke;
    c.stroke();
  }
  c.fillStyle = color;
  c.fill();
}

function disk(c: Brush, x: number, y: number, radius: number, color: Color, edge?: Color, width?: number) {
  c.beginPath();
  c.arc(x, y, radius, 0, tau);
  paint(c, color, edge, width);
}

function ring(c: Brush, radius: number, width: number, color: Color, a = 0, b = tau) {
  c.beginPath();
  c.arc(0, 0, radius, a, b);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function star(c: Brush, x: number, y: number, r: number, points = 4) {
  c.beginPath();
  for (let i = 0; i < 2 * points; ++i) {
    const a = i * Math.PI / points;
    const d = i % 2 ? r * (points === 5 ? .53 : .28) : r;
    c.lineTo(x + sin(a) * d, y - cos(a) * d);
  }
  c.closePath();
}

// Radius 100 in this texture is exactly the trigger radius, projected onto the ground.
function threshold(c: Brush, pair: Pair) {
  const t = themes[pair];
  c.translate(128, 128);
  disk(c, 0, 0, 127, gradient(c.createRadialGradient(0, 0, 22, 0, 0, 127),
    '#2222588c', t.deep + '96', t.mid + '99', t.bright + '85', t.mid + '00'));
  ring(c, 100, 10, t.dark + 'bc');
  ring(c, 100, 7, t.bright);
  ring(c, 100, 3, '#ffffff');
  for (let i = 0; i < 8; i++) {
    ring(c, 85, 3.5, t.light, .12, tau / 8 - .12);
    star(c, 0, 86, i % 2 ? 8 : 13);
    paint(c, '#fffcc3', t.mid, 3);
    c.rotate(tau / 8);
  }
  c.translate(0, 13);
  c.scale(1, .24);
  disk(c, 0, 0, 108, gradient(c.createRadialGradient(0, 0, 70, 0, 0, 108),
    '#260b4688', '#26164067', '#28155700'));
}

// A rotating, continuous disc. The tapered ribbons spiral inward, leaving a dark opening.
function vortex(c: Brush, pair: Pair) {
  const t = themes[pair];
  c.translate(80, 80);
  disk(c, 0, 0, 80, gradient(c.createRadialGradient(0, 0, 0, 0, 0, 79),
    '#0b0c36', t.dark, t.deep, t.mid, t.bright, t.light));
  const silk = gradient(c.createRadialGradient(0, 0, 8, 0, 0, 78),
    t.mid, t.bright, '#ffffff', t.light, t.bright);
  for (let i = 0; i < 3; i++) {
    c.rotate(tau / 3);
    for (const thin of [false, true]) {
      c.beginPath();
      for (let j = 0; j <= 96; j++) {
        const u = 1 - Math.abs(1 - j / 48), r = 10 + u * 68;
        const a = u * 4.5 + (thin ? 1.24 : 0) + (j > 48 ? sin(u * Math.PI) * (thin ? .09 : .49) : 0);
        c.lineTo(r * cos(a), r * sin(a));
      }
      paint(c, silk);
    }
    star(c, 54, -15, i === 0 ? 10 : 7);
    paint(c, '#ffffff');
    disk(c, 47, -21, 2.3, '#ffffc1');
    disk(c, 18, 25, 2, '#ffffff');
  }
  ring(c, 75, 6, '#ecffff');
}

function crest(c: Brush, pair: Pair, gold: CanvasGradient) {
  const t = themes[pair];
  c.save();
  c.translate(0, -101);
  disk(c, 0, 0, 33, gold, bronze, 8);
  disk(c, 0, 0, 28, gradient(c.createLinearGradient(0, -26, 0, 26), t.dark, t.mid), '#fff6a8', 3);
  if (pair) {
    star(c, 0, 0, 24, 5);
  } else {
    c.beginPath();
    c.moveTo(3, -21);
    c.bezierCurveTo(-11, -8, -1, 11, 20, 6);
    c.bezierCurveTo(9, 33, -28, 20, -19, -6);
    c.quadraticCurveTo(-14, -19, 3, -21);
  }
  paint(c, gradient(c.createLinearGradient(0, -22, 0, 21), '#ffffff', '#fff68a', '#ffb513'), bronze, 5);
  if (!pair) {
    star(c, 12, -10, 9);
    paint(c, '#ffffc3');
  }
  c.restore();
}

function gate(c: Brush, pair: Pair) {
  const t = themes[pair];
  c.translate(150, 150);
  c.lineJoin = c.lineCap = 'round';
  const gold = gradient(c.createLinearGradient(0, -110, 0, 91),
    '#ffcd31', '#fff59c', '#ffa51b', '#ffe67a', '#ff9615', '#ffd841');
  ring(c, 88, 33, '#572a35');
  ring(c, 88, 26, bronze);
  ring(c, 89, 20, gold);
  ring(c, 88, 9, '#c06629');
  ring(c, 88, 6, t.deep);
  ring(c, 75, 5, t.light);
  ring(c, 98, 3, '#fff9ae', Math.PI + .15, tau - .45);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    // Swept cloud finials with jade cabochons.
    c.beginPath();
    c.moveTo(79, -10);
    c.quadraticCurveTo(118, -13, 130, -40);
    c.quadraticCurveTo(135, -11, 113, 2);
    c.quadraticCurveTo(123, 5, 132, 1);
    c.quadraticCurveTo(115, 29, 83, 19);
    c.closePath();
    paint(c, gold, bronze, 8);
    c.beginPath();
    c.moveTo(93, -4);
    c.quadraticCurveTo(113, -9, 125, -24);
    c.quadraticCurveTo(119, -3, 93, 3);
    paint(c, '#fffcd1');
    // Two stone feet root the upright gate at the entrance.
    c.beginPath();
    c.moveTo(49, 88);
    c.lineTo(57, 60);
    c.lineTo(84, 60);
    c.lineTo(94, 88);
    c.closePath();
    paint(c, t.deep, '#572a35', 8);
    c.lineWidth = 10;
    c.strokeStyle = bronze;
    c.beginPath();
    c.moveTo(50, 87);
    c.lineTo(94, 87);
    c.stroke();
    c.strokeStyle = '#ffd43d';
    c.lineWidth = 5;
    c.stroke();
    for (const [x, y, size] of [[88, 3, 16], [68, 57, 11], [58, -66, 9]]) {
      disk(c, x, y, size, gold, bronze, 6);
      disk(c, x, y, size * .68, gradient(c.createLinearGradient(x, y - size, x, y + size),
        '#f5ffff', t.bright, t.deep), t.dark, 3);
      disk(c, x - 2, y - 3, size * .22, '#ffffff');
    }
    c.restore();
  }
  crest(c, pair, gold);
}

function prepare(r: Scene, pair: Pair) {
  if (r.textures.has('portal:gate' + pair)) return;
  r.paint('portal:ground' + pair, 256, 256, c => threshold(c, pair));
  r.paint('portal:swirl' + pair, 160, 160, c => vortex(c, pair));
  r.paint('portal:gate' + pair, 300, 300, c => gate(c, pair));
  r.paint('portal:veil', 96, 96, c => disk(c, 48, 48, 47, '#111533'));
  r.paint('portal:seal', 160, 160, c => {
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(53, 53); c.lineTo(107, 107);
    c.moveTo(53, 107); c.lineTo(107, 53);
    c.strokeStyle = '#ffefa9'; c.lineWidth = 20; c.stroke();
    c.strokeStyle = '#ff5154'; c.lineWidth = 12; c.stroke();
  });
}

export function drawPortals(r: Scene, g: Game, v: ReturnType<typeof arenaProjection>) {
  const obs = g.players[g.observerId];
  if (!obs) return;
  const t = g.globalT - g.clock.lag / 60, depth = v.zy / v.z;
  const cooling = obs.portalCd > 0;
  for (const gate of g.map.portals) {
    const x = v.X(gate.x), y = v.Y(gate.y), radius = gate.r * v.z;
    if (Math.abs(x - r.w / 2) > v.viewportWidth / 2 + radius * 1.5 ||
        y + radius * 1.1 < (r.h - v.viewportHeight) / 2 ||
        y - radius * 2.4 > (r.h + v.viewportHeight) / 2) continue;
    const { pair } = gate;
    prepare(r, pair);
    const open = portalOpen(g.map, gate, g.zone);
    const active = open && !cooling;
    const cy = y - .81 * radius;
    const alpha = active ? 1 : .75;
    const tint = active ? 0xffffff : 0xaaaac0;
    const d = 2.56 * radius;
    r.image('portal:ground' + pair, x, y, d, d, {
      depthScale: depth, alpha: active ? .92 + .08 * sin(t * 3) : .5,
    });
    const rotation = (pair ? 1 : -1) * t * .86;
    const opening = radius * 1.6;
    r.image('portal:swirl' + pair, x, cy, opening, opening, { rotation, flipX: !pair });
    // Canvas2D ignores sprite tint, so dim the opening with a shared transparent veil.
    if (!active) r.image('portal:veil', x, cy, opening, opening, { alpha: open ? .47 : .83 });
    r.image('portal:gate' + pair, x, cy, radius * 3, radius * 3, { alpha, tint });
    if (!open) r.image('portal:seal', x, cy, opening, opening);
    if (!active) continue;
    for (let i = 0; i < 6; i++) {
      const k = (t * .51 + i * .39 + pair * .21) % 1;
      const px = x + (i % 2 ? 1 : -1) * radius * (.96 + .32 * sin(i + k * 3));
      const py = y - k * 2.11 * radius;
      const size = radius * (.19 + .09 * cos(i * 3));
      r.image('arena:spark', px, py, size, size * 1.3, { alpha: sin(k * Math.PI), add: true });
    }
  }
  if (obs.alive && obs.portalFlash > 0) {
    const x = v.X(obs.x), y = v.Y(obs.y);
    const k = Math.min(1, obs.portalFlash / .4), size = v.z * (7 - 3.5 * k);
    prepare(r, obs.portalPair);
    r.image('portal:ground' + obs.portalPair, x, y, size, size, { alpha: k, depthScale: depth, add: true });
    const tint = obs.portalPair ? 0xff82ff : 0x63fbff;
    r.image('arena:glow', x, y, 5 * v.z, 6 * v.z, { tint, alpha: k * .88, add: true });
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8;
      r.image('arena:spark', x + cos(a) * size * .36, y + sin(a) * size * .27 - v.z * (1 - k),
        13, 22, { alpha: k, add: true });
    }
  }
}
