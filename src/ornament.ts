import type { Scene, ImageOptions } from './render.js';

type Context = CanvasRenderingContext2D;
type Paint = Context['fillStyle'] | null;
export type BadgeStyle = 'nav' | 'red' | 'aqua';
type PanelStyle = 'dark' | 'active' | 'modal' | 'light' | 'cta';
export type Glyph =
  | 'sound'
  | 'mute'
  | 'guide'
  | 'expand'
  | 'trophy'
  | 'pause'
  | 'close'
  | 'info'
  | 'settings'
  | 'arrow'
  | 'return'
  | 'throw'
  | 'dodge'
  | 'melee'
  | 'skill'
  | 'check'
  | 'people';

// Small, reusable textures. The mini-game builds use the same paths as the Web build.
export const gold = '#ffe562',
  ivory = '#fffdf5',
  jade = '#70f8c6';
const pi = Math.PI;
function gradient(c: Context, h: number, palette: readonly string[], across = false) {
  const g = c.createLinearGradient(0, 0, across ? h : 0, across ? 0 : h);
  palette.forEach((s, i) => g.addColorStop(i / (palette.length - 1), s));
  return g;
}
function path(c: Context, coords: readonly number[], fill: Paint, stroke?: Paint, weight = 2) {
  c.beginPath();
  c.moveTo(coords[0], coords[1]);
  for (let i = 2; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1]);
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = weight;
    c.stroke();
  }
}
function orb(c: Context, x: number, y: number, r: number, fill: Paint, stroke?: Paint, l = 2) {
  c.beginPath();
  c.arc(x, y, r, 0, pi * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = l;
    c.stroke();
  }
}
function icon(c: Context, name: Glyph) {
  const s = (...points: number[]) => path(c, points, null, ivory, 5.2);
  const ring = (x: number, y: number, r: number) => orb(c, x, y, r, null, ivory, 5.2);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = ivory;
  c.lineWidth = 5.2;
  switch (name) {
    case 'sound':
    case 'mute':
      s(10, 26, 20, 26, 31, 16, 31, 48, 20, 38, 10, 38, 10, 26);
      if (name === 'sound') {
        for (const rad of [10, 18]) {
          c.beginPath();
          c.arc(32, 32, rad, -0.86, 0.86);
          c.stroke();
        }
      } else {
        s(40, 26, 52, 38);
        s(40, 38, 52, 26);
      }
      break;
    case 'guide':
      s(32, 21, 32, 49);
      s(12, 16, 23, 16, 32, 20, 41, 16, 52, 16, 52, 44, 41, 44, 32, 49, 23, 44, 12, 44, 12, 16);
      s(18, 25, 24, 26);
      s(40, 26, 46, 25);
      s(18, 32, 24, 33);
      s(40, 33, 46, 32);
      break;
    case 'expand':
      s(14, 26, 14, 14, 26, 14);
      s(38, 14, 50, 14, 50, 26);
      s(14, 38, 14, 50, 26, 50);
      s(38, 50, 50, 50, 50, 38);
      break;
    case 'trophy':
      s(17, 13, 47, 13, 45, 29, 41, 36, 36, 40, 28, 40, 23, 36, 19, 29, 17, 13);
      s(17, 17, 8, 17, 10, 26, 13, 30, 20, 33);
      s(47, 17, 56, 17, 54, 26, 51, 30, 44, 33);
      s(32, 41, 32, 47, 25, 52, 39, 52, 32, 47);
      s(22, 53, 42, 53);
      path(c, [32, 18, 37, 25, 32, 32, 27, 25], gold);
      break;
    case 'pause':
      c.fillStyle = ivory;
      c.fillRect(18, 15, 9, 34);
      c.fillRect(37, 15, 9, 34);
      break;
    case 'close':
      s(17, 17, 47, 47);
      s(47, 17, 17, 47);
      break;
    case 'info':
      ring(32, 32, 22);
      s(30, 30, 33, 30, 33, 43);
      orb(c, 32, 22, 2.6, ivory);
      break;
    case 'settings':
      s(10, 19, 23, 19);
      s(34, 19, 54, 19);
      ring(28, 19, 5);
      s(10, 43, 33, 43);
      s(44, 43, 54, 43);
      ring(38, 43, 5);
      break;
    case 'arrow':
      s(24, 13, 43, 32, 24, 51);
      break;
    case 'return':
      s(26, 14, 12, 27, 26, 40);
      s(13, 27, 40, 27, 48, 30, 52, 37, 52, 43, 47, 49, 35, 49);
      break;
    case 'throw':
      s(8, 50, 54, 11, 38, 49, 29, 36, 8, 50);
      s(29, 36, 53, 12);
      s(15, 28, 31, 14);
      s(32, 53, 23, 58);
      break;
    case 'dodge':
      s(8, 23, 27, 23, 16, 41, 55, 41);
      s(27, 14, 53, 14, 42, 31, 57, 31);
      s(9, 49, 33, 49);
      break;
    case 'melee':
      s(11, 52, 44, 19, 54, 10, 50, 25, 24, 46);
      s(13, 33, 31, 51);
      s(10, 15, 24, 27);
      s(15, 10, 28, 23);
      s(40, 38, 52, 51);
      break;
    case 'skill':
      path(
        c,
        [31, 4, 26, 25, 13, 15, 14, 31, 4, 33, 20, 44, 31, 57, 44, 44, 60, 33, 50, 31, 51, 15, 38, 25],
        null,
        ivory,
        3,
      );
      path(c, [32, 21, 40, 35, 32, 47, 24, 35], ivory);
      break;
    case 'check':
      s(13, 32, 26, 44, 52, 17);
      break;
    case 'people':
      ring(26, 22, 9);
      s(8, 48, 10, 42, 16, 37, 26, 35, 36, 37, 42, 42, 44, 48);
      s(43, 15, 48, 18, 49, 24, 46, 29);
      s(48, 36, 54, 40, 57, 47);
      break;
  }
}
export function glyph(r: Scene, name: Glyph, x: number, y: number, size: number, opt?: ImageOptions) {
  const key = 'icon:' + name;
  r.paint(key, 96, 96, (c) => {
    c.scale(1.5, 1.5);
    icon(c, name);
  });
  r.image(key, x, y, size, size, opt);
}
export const ink = '#173455';
// Top and shaded rim of each hero's podium, in roster order.
const podiums = [
  ['#ffd149', '#d2711d'], ['#ff776a', '#b32847'],
  ['#6eecdf', '#09799f'], ['#bd9dff', '#6632b4'],
  ['#a1ef8a', '#168868'], ['#ff9fc9', '#c32f76'],
  ['#8eefff', '#276cce'], ['#ffac56', '#ac4823'],
];
export const accents = podiums.map(([tint]) => tint);

// Draw rounded rectangles without relying on Path2D or roundRect on mini hosts.
function roundBox(c: Context, x: number, y: number, w: number, h: number, radius: number,
  fill: Paint, outline?: Paint, line = 4) {
  const b = Math.min(radius, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + b, y);
  c.lineTo(x + w - b, y);
  c.quadraticCurveTo(x + w, y, x + w, y + b);
  c.lineTo(x + w, y + h - b);
  c.quadraticCurveTo(x + w, y + h, x + w - b, y + h);
  c.lineTo(x + b, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - b);
  c.lineTo(x, y + b);
  c.quadraticCurveTo(x, y, x + b, y);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (outline) { c.strokeStyle = outline; c.lineWidth = line; c.stroke(); }
}

function oval(c: Context, x: number, y: number, rx: number, ry: number, fill: Context['fillStyle']) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  orb(c, 0, 0, 1, fill);
  c.restore();
}

function logo(c: Context) {
  c.font = '900 193px sans-serif';
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.lineJoin = 'round';
  for (const [weight, shift, outline] of [
    [47, 11, '#318bbb'], [45, 0, '#ffffff'], [29, 8, ink], [29, 0, ink], [6, 0, ''],
  ] as const) {
    for (let i = 0; i < 4; i++) {
      const char = '一掷封神'[i];
      c.save();
      c.translate(122 + i * 190, 149 + shift - [0, 6, 12, 4][i]);
      if (i === 0) c.scale(.9, 1);
      c.rotate([-.145, -.065, .035, .082][i]);
      c.lineWidth = weight;
      const fill = c.createLinearGradient(0, -72, 0, 78);
      fill.addColorStop(0, i < 2 ? '#ffffff' : '#fff97e');
      fill.addColorStop(.53, i < 2 ? '#ffffff' : '#ffdf3b');
      fill.addColorStop(.54, i < 2 ? '#d7f3ff' : '#ffc228');
      fill.addColorStop(1, i < 2 ? '#99ddff' : '#ff8e37');
      c.fillStyle = c.strokeStyle = outline || fill;
      c.strokeText?.(char, 0, 0);
      c.fillText(char, 0, 0);
      c.restore();
    }
  }
  for (const [x, y, a] of [[65, 58, -.4], [104, 36, .1], [748, 30, .5]]) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    roundBox(c, -10, -23, 20, 50, 10, '#ffea62', ink, 6);
    c.restore();
  }
}

export function initArt(r: Scene) {
  r.paint('lobby:logo', 822, 290, logo);
  r.paint('lobby:flags', 450, 184, (c) => {
    c.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const x = 31 + i * 56, y = 90 - x * x / 1850;
      c.save();
      c.translate(x, y);
      c.rotate(-x / 925);
      path(c, [-24, 0, 0, 57, 24, 0], [accents[0], '#ff6075', '#02c595', '#9b7aff'][i % 4]);
      path(c, [-15, 10, 2, 39, 19, 4], null, 'rgba(255,255,255,.55)', 4);
      c.restore();
    }
    c.beginPath();
    c.moveTo(0, 90);
    c.quadraticCurveTo(225, 90, 450, -20);
    c.lineWidth = 5;
    c.strokeStyle = '#fff';
    c.stroke();
  });
  r.paint('lobby:shadow', 384, 96, (c) => {
    c.scale(4, 1);
    const fade = c.createRadialGradient(48,48,0,48,48,48);
    fade.addColorStop(0, 'rgba(73,40,34,.88)');
    fade.addColorStop(.7, 'rgba(73,40,34,.52)');
    fade.addColorStop(1, 'rgba(76,42,37,0)');
    c.fillStyle = fade;
    c.fillRect(0,0,96,96);
  });
  podiums.forEach(([tint, base], i) => {
    r.paint('lobby:stage' + i, 640, 228, (c) => {
      c.scale(2, 2);
      const bevel = gradient(c, 320, [base, tint, '#fff5dc', tint, base, base, tint], true);
      oval(c, 160, 67, 159, 46, base);
      for (let y = 64; y >= 46; y -= 2) oval(c, 160, y, 159, 46, bevel);
      oval(c, 160, 46, 159, 46, gradient(c, 92, ['#fffdeb', '#b3babf', '#fffeed']));
      oval(c, 160, 44, 156, 43, ivory);
      oval(c, 160, 44, 144, 38, gradient(c, 82, [base, tint, tint, '#fffde0']));
      oval(c, 160, 45, 137, 33, gradient(c, 78, [tint, '#fff6d9', tint]));
    });
  });
  r.paint('lobby:burst', 512, 512, (c) => {
    c.translate(256, 256);
    for (let i = 0; i < 18; i++) {
      c.rotate(pi / 9);
      path(c, [0, 0, -20, -185, -3, -245 + 9 * (i % 4), 18, -185], '#fff796');
    }
  });
  r.paint('strip', 256, 50, (c) => {
    roundBox(c, 0, 1, 256, 48, 10, '#193656ee');
    roundBox(c, 4, 3, 248, 44, 9, '#21486d');
  });
  r.paint('hairline', 256, 4, (c) => {
    c.fillStyle = gradient(c, 256, ['#aaf4ff00','#aaf4ff','#aaf4ff00'], true);
    c.fillRect(0, 0, 256, 4);
  });
  r.paint('halo', 256, 256, (c) => {
    const a = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    a.addColorStop(0, '#ffffff');
    a.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = a;
    c.fillRect(0, 0, 256, 256);
  });
  r.paint('sparkle', 112, 112, (c) => {
    path(c, [0, 56, 43, 43, 56, 1, 69, 43, 112, 56, 69, 69, 56, 110, 43, 69], '#ffffff');
  });
}

export function badge(
  r: Scene,
  x: number,
  y: number,
  d: number,
  kind: BadgeStyle = 'nav',
  hot = false,
  alpha = 1,
) {
  const key = 'badge:' + kind + hot;
  r.paint(key, 196, 196, (c) => {
    const fill = hot ? '#ff9858' : { red: '#ff635b', nav: '#2c6696', aqua: '#11bcaf' }[kind];
    orb(c, 98, 103, 92, ink);
    orb(c, 98, 93, 86, fill, ink, 11);
    orb(c, 98, 100, 80, 'rgba(0,0,0,.14)');
    orb(c, 98, 88, 77, fill);
    c.beginPath();
    c.arc(98, 93, 72, -2.68, -1.73);
    c.strokeStyle = '#ffffff94';
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.stroke();
  });
  r.image(key, x, y, d, d, { alpha });
}

export function panel(
  r: Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  style: PanelStyle = 'dark',
  alpha = 1,
) {
  const key = 'box:' + w + ':' + h + ':' + style;
  r.paint(key, w, h, (c, w, h) => {
    const [fill, base] = {
      dark: ['#234c78', '#142f54'],
      light: ['#fffefa', '#a7d6df'],
      modal: ['#fff9dc', '#fdb65c'],
      active: ['#ffe248', '#f69331'],
      cta: ['#ff614e', '#ce3548'],
    }[style];
    const edge = Math.min(8, Math.max(3, Math.round(h * .065)));
    const depth = edge * 1.5;
    const radius = Math.min(45, h * .38);
    roundBox(c, 0, depth, w, h - depth, radius, ink);
    roundBox(c, edge / 2, edge / 2, w - edge, h - edge - depth / 2, radius,
      base, ink, edge);
    roundBox(c, edge, edge, w - edge * 2, h - edge * 2 - depth * 1.2, radius - edge, fill);
    if (style !== 'dark') {
      roundBox(c, radius * .9, edge * 1.65, w - radius * 1.8, Math.max(3, edge * .8), 6,
        'rgba(255,255,255,.54)');
    }
  });
  r.image(key, x, y, w, h, { alpha });
}
