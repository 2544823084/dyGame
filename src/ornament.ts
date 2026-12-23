import type { Scene, ImageOptions } from './render.js';

type Context = CanvasRenderingContext2D;
type Paint = Context['fillStyle'] | null;
export type BadgeStyle = 'nav' | 'red' | 'aqua';
type PanelStyle = 'dark' | 'active' | 'modal';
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
export const gold = '#ffdc94',
  ivory = '#fff3d2',
  jade = '#85ecd8';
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
function bevel(
  c: Context,
  w: number,
  h: number,
  d: number,
  b: number,
  fill: Paint,
  stroke: Paint,
  weight = 2,
) {
  path(
    c,
    [
      d + b,
      d,
      w - d - b,
      d,
      w - d,
      d + b,
      w - d,
      h - d - b,
      w - d - b,
      h - d,
      d + b,
      h - d,
      d,
      h - d - b,
      d,
      d + b,
      d + b,
      d,
    ],
    fill,
    stroke,
    weight,
  );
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
  const s = (...points: number[]) => path(c, points, null, ivory, 3.6);
  const ring = (x: number, y: number, r: number) => orb(c, x, y, r, null, ivory, 3.6);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = ivory;
  c.lineWidth = 3.6;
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
export function initArt(r: Scene) {
  for (const [key, pal] of Object.entries({
    dim: ['rgba(3,13,18,0)', 'rgba(3,13,18,.8)'],
    shade: ['rgba(3,18,24,.8)', 'rgba(3,18,24,0)'],
    strip: [
      'rgba(5,20,28,0)',
      'rgba(5,20,28,.84)',
      'rgba(5,20,28,.95)',
      'rgba(5,20,28,.84)',
      'rgba(5,20,28,0)',
    ],
    hairline: ['rgba(240,178,69,0)', '#e5b663', '#fff3ad', '#e5b663', 'rgba(240,178,69,0)'],
  }))
    r.paint(key, 256, 128, (c, w, h) => {
      c.fillStyle = gradient(c, key === 'dim' ? h : w, pal, key !== 'dim');
      c.fillRect(0, 0, w, h);
    });
  r.paint('halo', 256, 256, (c) => {
    const a = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    [
      '#fff9de',
      'rgba(255,193,90,.45)',
      'rgba(239,117,16,.15)',
      'rgba(234,111,15,.05)',
      'rgba(239,103,14,0)',
    ].forEach((s, i) => a.addColorStop(i / 4, s));
    c.fillStyle = a;
    c.fillRect(0, 0, 256, 256);
  });
  r.paint('sparkle', 112, 112, (c) => {
    path(c, [0, 56, 51, 51, 56, 1, 61, 51, 112, 56, 61, 61, 56, 110, 51, 61], '#ffedb5');
    orb(c, 56, 56, 6, '#ffffff');
  });
  r.paint('inkseal', 72, 137, (c, w, h) => {
    bevel(c, w, h, 3, 7, '#b82b1d', '#6f170c', 2);
    bevel(c, w, h, 7, 5, null, '#ffbd75', 2);
    for (let i = 0; i < 95; i++) c.fillRect((i * 113) % 68, (i * 73) % 137, 2, 2);
  });
  r.paint('cta', 1050, 226, (c, w, h) => {
    const frame = gradient(c, h, ['#8d4511', '#fff0ae', '#dca247', '#9e5419', '#f9d880']);
    const lacquer = gradient(c, h, ['#fe9459', '#df4323', '#bf2314', '#921209', '#631107']);
    // Gilded, recessed corners and ruyi scrolls at either end of the plaque.
    c.translate(46, 0);
    const W = w - 92;
    const plaque = (d: number, fill: Paint, stroke: Paint, l = 2) =>
      path(
        c,
        [
          d + 55,
          d,
          d + 22,
          d + 32,
          d + 22,
          h * 0.34,
          d,
          h * 0.5,
          d + 22,
          h * 0.66,
          d + 22,
          h - d - 32,
          d + 55,
          h - d,
          W - d - 55,
          h - d,
          W - d - 22,
          h - d - 32,
          W - d - 22,
          h * 0.66,
          W - d,
          h * 0.5,
          W - d - 22,
          h * 0.34,
          W - d - 22,
          d + 32,
          W - d - 55,
          d,
          d + 55,
          d,
        ],
        fill,
        stroke,
        l,
      );
    plaque(5, '#491e10', '#4e2d10', 8);
    plaque(11, lacquer, frame, 8);
    plaque(22, null, '#ffbd6e', 2);
    const glow = c.createRadialGradient(W / 2, h / 2, 0, W / 2, h / 2, 360);
    glow.addColorStop(0, 'rgba(255,119,39,.45)');
    glow.addColorStop(1, 'rgba(246,57,4,0)');
    plaque(25, glow, null);
    for (let i = 0; i < 850; i++) {
      c.fillStyle = 'rgba(255,214,108,.25)';
      c.fillRect(62 + ((i * 127) % 824), 27 + ((i * 113) % 171), (i % 5) + 1, 1);
    }
    for (let side = 0; side < 2; side++) {
      c.save();
      if (side) {
        c.translate(W, 0);
        c.scale(-1, 1);
      }
      path(c, [-38, 113, 7, 94, 24, 113, 7, 132], frame);
      path(c, [20, 113, 49, 74, 78, 113, 49, 152], frame, '#781706', 3);
      path(c, [32, 113, 49, 90, 66, 113, 49, 136], '#b9210c');
      for (let flip = 0; flip < 2; flip++) {
        c.save();
        if (flip) {
          c.translate(0, h);
          c.scale(1, -1);
        }
        c.strokeStyle = '#ffcd76';
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(65, 54);
        c.lineTo(92, 54);
        c.bezierCurveTo(137, 54, 102, 105, 87, 79);
        c.bezierCurveTo(116, 114, 135, 52, 156, 78);
        c.bezierCurveTo(183, 104, 135, 107, 150, 88);
        c.moveTo(90, 112);
        c.lineTo(184, 112);
        c.lineTo(209, 93);
        c.lineTo(232, 93);
        c.stroke();
        c.restore();
      }
      c.restore();
    }
  });
  [
    [1152, 248, 425],
    [1150, 280, 455],
    [1145, 287, 451],
    [1100, 284, 453],
  ].forEach(([x, y, s], i) => {
    const a = r.textures.get('hero' + i);
    if (!a) throw new Error('缺少神将立绘 hero' + i);
    for (const selected of [false, true])
      r.paint('portrait' + i + Number(selected), 224, 284, (c, w, h) => {
        c.save();
        bevel(c, w, h, 6, 18, '#162c32', null);
        c.clip();
        c.drawImage(
          a.source,
          ((x - s / 2) * a.w) / 1672,
          ((y - s / 2) * a.h) / 941,
          (s * a.w) / 1672,
          (s * a.h) / 941,
          4,
          2,
          216,
          222,
        );
        const grad = c.createLinearGradient(0, 161, 0, 260);
        grad.addColorStop(0, 'rgba(4,10,15,0)');
        grad.addColorStop(0.7, selected ? '#862213' : '#0b1e29');
        grad.addColorStop(1, selected ? '#992a11' : '#07111f');
        c.fillStyle = grad;
        c.fillRect(0, 160, w, h);
        c.restore();
        const goldFrame = gradient(
          c,
          h,
          selected
            ? ['#ffffcb', '#ffe384', '#ffb338', '#fff09e']
            : ['#debf80', '#988462', '#786245', '#d1ad6b'],
        );
        bevel(c, w, h, 6, 18, null, goldFrame, selected ? 8 : 4);
        bevel(c, w, h, 13, 16, null, goldFrame, 1.2);
      });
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
  r.paint(key, 196, 196, (c, w, h) => {
    const pal = hot
      ? ['#995125', '#69381d', '#2c1612']
      : kind === 'red'
        ? ['#cc5730', '#a62412', '#641d0d']
        : kind === 'aqua'
          ? ['#1d786e', '#104d52', '#0b242c']
          : ['#193941', '#0b222d', '#05161e'];
    orb(c, 98, 98, 94, '#04151c', gradient(c, h, ['#fff3b6', '#a16a31', '#ffda8a']), 5);
    orb(c, 98, 98, 84, gradient(c, h, pal), '#9a784c', 2);
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(98, 98);
      c.rotate((i * pi) / 2);
      path(c, [0, -95, 7, -86, 0, -77, -7, -86], gold);
      c.restore();
    }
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
    const active = style === 'active',
      modal = style === 'modal';
    const pal = active
      ? ['#73341c', '#a5361b', '#73200d']
      : modal
        ? ['#173743', '#09252e', '#061c25']
        : ['#102f38', '#071922'];
    const border = gradient(
      c,
      h,
      active || modal
        ? ['#ffedb7', '#9f7538', '#d09845', '#ffd694']
        : ['#b3935d', '#886d4d', '#a78153'],
    );
    bevel(c, w, h, 2, Math.min(20, h * 0.19), gradient(c, h, pal), border, modal ? 3 : 2);
    if (modal) {
      bevel(c, w, h, 10, 17, null, '#7f693e', 1.2);
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(i % 2 ? w : 0, i > 1 ? h : 0);
        c.scale(i % 2 ? -1 : 1, i > 1 ? -1 : 1);
        path(c, [11, 104, 11, 57, 31, 57, 31, 34, 55, 34, 55, 11, 104, 11], null, border, 3);
        path(c, [15, 34, 34, 15, 40, 21, 21, 40], border);
        c.restore();
      }
    }
  });
  r.image(key, x, y, w, h, { alpha });
}
