import type { Scene } from './render.js';

type Paint = string | CanvasGradient;
type Brush = CanvasRenderingContext2D;

// Small local texture library. Paths are rasterized on first use, then batched by Pixi.
const TAU = Math.PI * 2;
const GOLD = ['#80511d', '#f8c866', '#fffad6', '#ce8b39', '#613515', '#ffdf92'];
const BRONZE = ['#462919', '#935324', '#ffe8a2', '#995d29', '#462719'];
const JADE = ['#10414b', '#37928c', '#d1fff5', '#53c1ae', '#0e615c', '#082929'];
const INK = '#15161a';

function ramp(gradient: CanvasGradient, stops: readonly string[]) {
  stops.forEach((s, i) => gradient.addColorStop(i / (stops.length - 1), s));
  return gradient;
}

function poly(c: Brush, points: readonly number[], fill: Paint | null, stroke?: Paint, lw = 1) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

function circle(
  c: Brush,
  x: number,
  y: number,
  radius: number,
  fill: Paint | null,
  stroke?: Paint,
  lw = 1,
  from = 0,
  to = TAU,
) {
  c.beginPath();
  c.arc(x, y, radius, from, to);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

function gem(c: Brush, x: number, y: number, size: number, color = JADE) {
  const vertices = [x, y - size, x + size * 0.8, y, x, y + size, x - size * 0.8, y, x, y - size];
  poly(c, vertices, ramp(c.createLinearGradient(x, y - size, x, y + size), color), INK, 2);
  poly(c, [x, y - size, x + size * 0.8, y, x, y], '#fffde4');
  poly(c, [x - size * 0.8, y, x, y, x, y + size], 'rgba(0,18,25,.4)');
}

// Raised dark stone plinth, brass fretwork, and an inlaid jade lens.
function pedestal(c: Brush) {
  c.translate(112, 95);
  const bronze = ramp(c.createLinearGradient(-80, 70, 58, -90), BRONZE);
  const gold = ramp(c.createLinearGradient(-70, -90, 20, 70), GOLD);
  function slab(
    x: number,
    y: number,
    size: number,
    corner: number,
    fill: Paint,
    edge: Paint,
    lw: number,
  ) {
    const a = size,
      b = size - corner;
    c.save();
    c.translate(x, y);
    poly(c, [-b, -a, b, -a, a, -b, a, b, b, a, -b, a, -a, b, -a, -b, -b, -a], fill, edge, lw);
    c.restore();
  }
  slab(-9, 25, 94, 21, '#091e21', '#110f10', 4);
  slab(-6, 21, 93, 21, '#253433', bronze, 3);
  slab(-4, 16, 92, 20, '#212521', '#715334', 4);
  slab(-2, 10, 88, 18, '#414031', '#110f10', 3);
  slab(0, 4, 88, 18, '#133034', gold, 4);
  slab(
    0,
    0,
    86,
    18,
    ramp(c.createLinearGradient(-80, 80, 75, -80), ['#132731', '#1b4849', '#285754', '#3d7470']),
    '#233231',
    3,
  );
  slab(0, 0, 77, 12, '#163739', bronze, 4);
  for (let i = 0; i < 4; i++) {
    c.rotate(TAU / 4);
    poly(c, [-70, -31, -70, -54, -55, -70, -30, -70, -49, -63, -58, -63, -63, -58, -63, -49], bronze);
    gem(c, -58, -58, 8, GOLD);
    poly(c, [-18, -85, 0, -78, 18, -85, 18, -77, 0, -71, -18, -77], gold, INK, 2);
  }
  circle(c, 0, 0, 66, INK, gold, 4);
  circle(c, 0, 0, 58, '#0d2729', bronze, 8);
  for (let i = 0; i < 12; i++) {
    c.rotate(TAU / 12);
    poly(c, [-15, -47, 0, -47, 14, -36, 7, -21, 4, -34], bronze, '#151e19', 2);
    poly(c, [0, -47, 14, -36, 7, -21], gold);
    poly(c, [0, -41, 7, -35, 4, -30], '#2c6769');
  }
  circle(c, 0, 0, 28, '#17262b', gold, 5);
  circle(
    c,
    0,
    0,
    21,
    ramp(c.createRadialGradient(5, -7, 0, 0, 0, 24), [
      '#fcfff1',
      '#5cfde7',
      '#1fb6a8',
      '#064d52',
      '#091a22',
    ]),
    '#2d8b7c',
    2,
  );
  gem(c, 1, 0, 17);
}

// The bright, raised lip is the reflective collision face. Mirror it for left-facing walls.
function parapet(c: Brush) {
  c.translate(32, 0);
  const brass = ramp(c.createLinearGradient(-12, 0, 10, 0), BRONZE);
  const gold = ramp(c.createLinearGradient(2, 0, 13, 0), GOLD);
  c.fillStyle = '#0a2025';
  c.fillRect(-12, 0, 24, 1008);
  c.fillStyle = brass;
  c.fillRect(-12, 0, 4, 1008);
  c.fillStyle = '#163c42';
  c.fillRect(-8, 0, 12, 1008);
  c.fillStyle = gold;
  c.fillRect(3, 0, 10, 1008);
  c.fillStyle = '#fff1ae';
  c.fillRect(10, 0, 2, 1008);
  const light = ramp(c.createLinearGradient(13, 0, 31, 0), [
    'rgba(255,169,63,.7)',
    'rgba(255,180,53,.18)',
    'rgba(252,190,87,0)',
  ]);
  c.fillStyle = light;
  c.fillRect(13, 0, 18, 1008);
  for (let i = 0; i < 12; i++) {
    const y = i * 84;
    poly(c, [-6, y + 12, -2, y + 20, 1, y + 52, -4, y + 44], '#6e9483');
    poly(c, [-15, y - 6, 4, y - 6, 11, y, 4, y + 6, -15, y + 6, -15, y - 6], brass, INK, 2);
    gem(c, 0, y, 15, GOLD);
    gem(c, 0, y, 8, JADE);
    poly(c, [14, y + 24, 21, y + 42, 14, y + 60, 16, y + 42], '#ffe091');
  }
}

export function weapon(c: Brush, i: number) {
  c.translate(96, 64);
  const gold = ramp(c.createLinearGradient(0, -11, 0, 11), GOLD);
  const steel = ramp(c.createLinearGradient(-88, -28, -65, 25), [
    '#bde9ff',
    '#345372',
    '#ffffff',
    '#84d5ec',
    '#2a5a86',
    '#c8f9ff',
  ]);
  if (i === 1) {
    const rim = ramp(c.createLinearGradient(-30, -38, 22, 43), GOLD);
    circle(c, 0, 0, 44, null, INK, 20);
    circle(c, 0, 0, 44, null, rim, 14);
    circle(c, 0, 0, 42, null, '#a35424', 3);
    circle(c, 0, 0, 48, null, '#fff3ab', 2);
    for (let j = 0; j < 8; j++) {
      c.rotate(TAU / 8);
      gem(c, 0, -44, 11, j % 2 ? GOLD : ['#dc2d0f', '#ff883e', '#9d0f0b']);
    }
    return;
  }
  const end = i === 2 ? 34 : 80;
  c.fillStyle = INK;
  c.fillRect(-86, -10, end + 90, 20);
  const shaft =
    i === 0
      ? ['#f5501a', '#ffa062', '#d7280e', '#771504']
      : i === 2
        ? ['#2770a2', '#a7fdff', '#2a5eb4', '#1c2547']
        : ['#4e2884', '#b992fc', '#7648af', '#200e45'];
  c.fillStyle = ramp(c.createLinearGradient(0, -7, 0, 7), shaft);
  c.fillRect(-84, -7, end + 84, 14);
  for (let j = 0; j < (i === 2 ? 1 : 2); j++) {
    c.save();
    if (j === 1) c.scale(-1, 1);
    c.fillStyle = gold;
    c.fillRect(-84, -9, 32, 18);
    for (const x of [-86, -78, -58, -49]) {
      c.fillStyle = INK;
      c.fillRect(x - 2, -13, 9, 26);
      c.fillStyle = gold;
      c.fillRect(x, -11, 5, 22);
    }
    if (i === 3) {
      poly(c, [-86, 0, -62, -21, -27, 0, -62, 21, -86, 0], gold, INK, 3);
      gem(c, -61, 0, 14, shaft);
    } else {
      poly(c, [-72, 0, -68, -7, -63, 0, -68, 7, -72, 0], null, '#73380f', 2);
    }
    c.restore();
  }
  if (i === 2) {
    poly(
      c,
      [17, 0, 32, -19, 41, -15, 67, -29, 49, -11, 90, 0, 49, 11, 67, 29, 41, 15, 32, 19, 17, 0],
      steel,
      INK,
      4,
    );
    poly(c, [32, 0, 54, -5, 88, 0, 54, 5], '#ffffff');
    gem(c, 31, 0, 12, GOLD);
    poly(c, [18, -11, 24, -11, 24, 11, 18, 11, 18, -11], gold, INK, 2);
  }
}

function relic(c: Brush, i: number) {
  c.translate(64, 64);
  const gold = ramp(c.createLinearGradient(-29, -24, 32, 37), GOLD);
  const jade = ramp(c.createLinearGradient(-35, -23, 24, 20), JADE);
  if (i === 0) {
    c.rotate(0.42);
    circle(c, 0, 15, 32, '#692aaa', gold, 6);
    circle(c, 0, -24, 21, '#a057df', gold, 6);
    c.fillStyle = gold;
    c.fillRect(-8, -57, 16, 15);
    c.fillRect(-18, -11, 36, 10);
    gem(c, 0, 20, 20, GOLD);
    circle(c, 7, -31, 5, '#ffdcff');
  } else if (i === 1) {
    c.rotate(0.55);
    poly(c, [-4, 56, -7, 14, 0, -10, 8, 14, 5, 56], gold, INK, 3);
    poly(
      c,
      [0, 28, -38, -6, -44, -31, -31, -46, -12, -51, 0, -39, 12, -51, 31, -46, 44, -31, 38, -6, 0, 28],
      jade,
      gold,
      5,
    );
    for (const end of [-34, -14, 0, 14, 34]) poly(c, [0, 23, end, -34], null, '#a6ffe3', 3);
    gem(c, 0, 26, 12, GOLD);
  } else {
    circle(c, 0, 0, 47, '#253763', gold, 9);
    circle(
      c,
      0,
      0,
      32,
      ramp(c.createLinearGradient(-20, -20, 15, 21), ['#64ccff', '#fbf6ff', '#5d78d7']),
      gold,
      4,
    );
    for (let j = 0; j < 8; j++) {
      c.rotate(TAU / 8);
      gem(c, 0, -45, 13, GOLD);
    }
  }
}

function sigil(c: Brush) {
  c.translate(128, 128);
  const white = '#ffffff';
  circle(c, 0, 0, 114, null, white, 3);
  circle(c, 0, 0, 101, null, white, 1.6);
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4);
    circle(c, 0, 0, 109, null, white, 3, 0.12, 0.64);
    poly(c, [92, 0, 109, -8, 126, 0, 109, 8], white);
    poly(c, [93, 0, 70, 70, 0, 93], null, white, 1.25);
    for (let j = 1; j < 5; j++) {
      const a = (Math.PI * j) / 20;
      poly(
        c,
        [93 * Math.cos(a), 93 * Math.sin(a), 100 * Math.cos(a), 100 * Math.sin(a)],
        null,
        white,
        2,
      );
    }
  }
}

function arc(c: Brush, angle: number) {
  const a = (angle * Math.PI) / 360;
  c.translate(160, 160);
  c.fillStyle = ramp(c.createRadialGradient(0, 0, 0, 0, 0, 147), [
    'rgba(255,255,255,0)',
    'rgba(255,255,255,.04)',
    'rgba(255,255,255,.1)',
    'rgba(255,255,255,.45)',
  ]);
  c.beginPath();
  c.moveTo(0, 0);
  c.arc(0, 0, 147, -a, a);
  c.closePath();
  c.fill();
  circle(c, 0, 0, 147, null, '#ffffff', 3, -a, a);
  circle(c, 0, 0, 140, null, '#ffffff', 6, -a * 0.74, a * 0.96);
  circle(c, 0, 0, 129, null, '#ffffff', 2, -a * 0.91, a * 0.53);
}

// 雕花栈桥，横向连接岛台。深色桥板与两侧的铜包边都在可走范围内。
function bridge(c: Brush) {
  c.fillStyle = '#1e1919';
  c.fillRect(0, 0, 256, 160);
  const timber = ramp(c.createLinearGradient(0, 0, 0, 160),
    ['#251819', '#644436', '#ab6940', '#855032', '#442626', '#23191a']);
  for (let i = 0; i < 12; i++) {
    const x = i * 21.3;
    c.fillStyle = timber;
    c.fillRect(x + 1, 0, 20, 160);
    c.fillStyle = '#dda663';
    c.fillRect(x + 1, 25, 1.5, 110);
    for (const y of [30, 130]) circle(c, x + 11, y, 2.6, '#d8ae6e', INK);
  }
  for (const y of [0, 139]) {
    c.fillStyle = ramp(c.createLinearGradient(0, y, 0, y + 21), BRONZE);
    c.fillRect(0, y, 256, 21);
    c.fillStyle = '#43272a';
    c.fillRect(0, y + 5, 256, 9);
    for (let x = 14; x <= 250; x += 38) gem(c, x, y + 10, 10, GOLD);
  }
  for (const x of [11, 245]) {
    c.fillStyle = ramp(c.createLinearGradient(x - 11, 0, x + 11, 0), BRONZE);
    c.fillRect(x - 11, 0, 22, 160);
    for (const y of [13, 147]) gem(c, x, y, 14);
  }
}

// 风纹与场地圆环分层，只有外圈随风旋转。
function wind(c: Brush) {
  const sea = ramp(c.createRadialGradient(80, 80, 16, 80, 80, 77),
    ['#04625f', '#004041', '#147479', '#052f37']);
  circle(c, 80, 80, 76, sea, '#49dbce', 5);
  circle(c, 80, 80, 62, null, '#72e4cf', 2);
  c.lineCap = 'round';
  c.strokeStyle = '#bdfff2';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(43, 69);
  c.lineTo(83, 69);
  c.arc(83, 57, 12, Math.PI / 2, -Math.PI, true);
  c.moveTo(31, 84);
  c.lineTo(111, 84);
  c.arc(111, 73, 11, Math.PI / 2, -Math.PI, true);
  c.moveTo(52, 99);
  c.lineTo(90, 99);
  c.arc(90, 110, 11, -Math.PI / 2, Math.PI);
  c.stroke();
}

// 两翼石坛上的秋树。固定的叶簇分布不影响对局随机数。
function maple(c: Brush) {
  let seed = 42;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const palette = ['#551721', '#87251f', '#af3422', '#d4481e', '#fc6d24', '#ffa135', '#ffe19c'];
  for (const [x, y, size] of [[68, 86, 49], [137, 78, 52], [188, 109, 40],
    [89, 135, 52], [155, 144, 38], [118, 48, 36]]) {
    poly(c, [131, 211, 118, 172, x - 6, y, x + 3, y, 141, 172, 146, 208], '#382128');
    for (let layer = 0; layer < 5; layer++) {
      for (let i = 0; i < 50; i++) {
        const a = rand() * TAU, d = Math.sqrt(rand()) * size * (1 - layer * 0.08);
        const u = x + Math.cos(a) * d, v = y + Math.sin(a) * d * 0.62 - layer * 5;
        const w = 3 + rand() * (15 - layer * 2);
        poly(c, [u - w, v, u - w / 2, v - w * 0.5, u + w, v - w * 0.3, u, v + w * 0.6],
          palette[layer + Math.floor(rand() * 2.2)]);
      }
    }
  }
}

// Use only standard 2D paths here so both mini-game adapters rasterize identical assets.
const initialized = new WeakSet<Scene>();
export function prepareArt(r: Scene) {
  if (initialized.has(r)) return;
  initialized.add(r);
  r.paint('arena:glow', 128, 128, (c: Brush) => {
    const light = ramp(c.createRadialGradient(64, 64, 0, 64, 64, 64), [
      'rgba(255,255,255,1)',
      'rgba(255,255,255,.58)',
      'rgba(255,255,255,.2)',
      'rgba(255,255,255,.05)',
      'rgba(255,255,255,0)',
    ]);
    c.fillStyle = light;
    c.fillRect(0, 0, 128, 128);
  });
  r.paint('arena:ink', 96, 96, (c: Brush) => {
    c.fillStyle = ramp(c.createRadialGradient(48, 48, 12, 48, 48, 48), [
      'rgba(4,12,20,.98)',
      'rgba(4,12,20,.84)',
      'rgba(4,12,20,.24)',
      'rgba(4,12,20,0)',
    ]);
    c.fillRect(0, 0, 96, 96);
  });
  r.paint('arena:vignette', 256, 256, (c: Brush) => {
    c.fillStyle = ramp(c.createRadialGradient(135, 119, 60, 135, 119, 187), [
      'rgba(0,12,22,0)',
      'rgba(0,12,22,.09)',
      'rgba(0,12,22,.32)',
      'rgba(0,12,22,.7)',
    ]);
    c.fillRect(0, 0, 256, 256);
  });
  r.paint('arena:base', 128, 128, (c: Brush) => {
    circle(c, 64, 64, 56, null, '#ffffff', 4);
    circle(c, 64, 64, 48, null, 'rgba(255,255,255,.55)', 2);
    poly(c, [0, 64, 9, 56, 14, 64, 9, 72], '#ffffff');
    poly(c, [128, 64, 119, 56, 114, 64, 119, 72], '#ffffff');
  });
  r.paint('arena:plinth', 224, 224, pedestal);
  r.paint('arena:wall', 64, 1008, parapet);
  r.paint('arena:sigil', 256, 256, sigil);
  r.paint('arena:spark', 72, 72, (c: Brush) => {
    poly(c, [0, 36, 30, 30, 36, 0, 42, 30, 72, 36, 42, 42, 36, 72, 30, 42], '#ffffff');
  });
  r.paint('arena:leaf', 72, 72, (c: Brush) => {
    // A windblown ginkgo matching the inlays at the edge of the stage.
    const gold = ramp(c.createLinearGradient(0, 56, 12, 10), [
      '#ab4c24',
      '#ef922e',
      '#ffdb6c',
      '#ffefb3',
    ]);
    poly(
      c,
      [
        4, 67, 18, 51, 21, 43, 17, 27, 20, 15, 33, 7, 44, 6, 39, 14, 49, 7, 56, 9, 64, 18, 67, 27, 61,
        36, 48, 44, 30, 46, 21, 50, 9, 67,
      ],
      gold,
      '#da8026',
      2,
    );
    for (let i = 0; i < 5; i++) {
      const a = i * 0.24 + 0.18;
      poly(c, [21, 48, 18 + 42 * Math.cos(a), 49 - 42 * Math.sin(a)], null, 'rgba(132,71,29,.48)', 1.3);
    }
  });
  r.paint('arena:beam', 12, 32, (c: Brush) => {
    c.fillStyle = ramp(c.createLinearGradient(0, 0, 0, 32), [
      'rgba(255,255,255,0)',
      'rgba(255,255,255,.32)',
      '#ffffff',
      'rgba(255,255,255,.32)',
      'rgba(255,255,255,0)',
    ]);
    c.fillRect(0, 0, 12, 32);
  });
  r.paint('arena:direction', 64, 64, (c: Brush) => {
    poly(c, [2, 2, 61, 32, 2, 62, 18, 32, 2, 2], '#fff0af', '#40260d', 3);
    poly(c, [15, 15, 52, 32, 21, 32], '#ffffff');
    poly(c, [21, 32, 52, 32, 15, 49], '#d99835');
  });
  r.paint('arena:flare', 192, 48, (c: Brush) => {
    c.fillStyle = ramp(c.createLinearGradient(0, 0, 192, 0), [
      'rgba(255,255,255,0)',
      'rgba(255,255,255,.4)',
      '#ffffff',
      'rgba(255,255,255,.4)',
      'rgba(255,255,255,0)',
    ]);
    c.fillRect(0, 22, 192, 4);
    poly(c, [0, 24, 89, 19, 96, 0, 103, 19, 192, 24, 103, 29, 96, 48, 89, 29], '#ffffff');
  });
  r.paint('arena:lightning', 128, 384, (c: Brush) => {
    const path = [43, -2, 89, 73, 66, 116, 94, 141, 55, 209, 74, 232, 36, 298, 60, 308, 64, 384];
    poly(c, path, null, 'rgba(186,82,255,.55)', 17);
    poly(c, path, null, '#d2a1ff', 8);
    poly(c, path, null, '#ffffff', 3);
    poly(c, [89, 73, 97, 100, 82, 119, 119, 181], null, '#efdeff', 2);
    poly(c, [74, 232, 28, 252, 30, 274, 8, 312], null, '#e8ccff', 2);
  });
  r.paint('arena:storm', 512, 512, (c: Brush) => {
    c.fillStyle = ramp(c.createRadialGradient(256, 256, 178, 256, 256, 222), [
      'rgba(255,106,68,0)',
      'rgba(255,106,68,.09)',
      'rgba(255,126,68,.45)',
      'rgba(235,67,45,.26)',
      'rgba(187,41,40,.2)',
    ]);
    c.fillRect(0, 0, 512, 512);
    circle(c, 256, 256, 200, null, '#ffe3a6', 1.8);
    for (let j = 0; j < 48; j++)
      circle(c, 256, 256, 204, null, '#ff9b65', 2, (j * TAU) / 48, (j * TAU) / 48 + 0.09);
  });
  for (let i = 0; i < 4; i++) r.paint('arena:weapon' + i, 192, 128, (c: Brush) => weapon(c, i));
  for (let i = 0; i < 3; i++) r.paint('arena:relic' + i, 128, 128, (c: Brush) => relic(c, i));
  for (const a of [70, 100, 120, 140, 150]) r.paint('arena:arc' + a, 320, 320, (c: Brush) => arc(c, a));
  r.paint('arena:bridge', 256, 160, bridge);
  r.paint('arena:wind', 160, 160, wind);
  r.paint('arena:maple', 256, 224, maple);
  // Reuse only the side tiles and borders so the central emblem stays circular.
  const floor = r.textures.get('floor')!;
  const strip = Math.round(floor.w * 0.14);
  r.paint('arena:wing', strip * 2, floor.h, (c) => {
    c.drawImage(floor.source, 0, 0, strip, floor.h, 0, 0, strip, floor.h);
    c.drawImage(floor.source, floor.w - strip, 0, strip, floor.h, strip, 0, strip, floor.h);
  });
}
