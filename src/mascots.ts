import type { Actor } from './pose.js';
import type { Scene } from './render.js';
import { joints, type Joint } from './rig-format.js';

// The drawings use the same 192-unit frame as the original skeleton. They are
// painted once, including on hosts without Path2D or SVG support.
type Brush = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const ink = '#202043', milk = '#fff9e1', gold = '#ffd43d', amber = '#f48c20';
const palettes = [
  ['#ffbe27', '#ed7017', '#ef4031', '#ac2836'],
  ['#ff5353', '#ce244b', '#ff7d93', '#e7304c'],
  ['#39cdff', '#3181d6', '#fffdf5', '#a2d7f3'],
  ['#a585ff', '#7343c2', '#65eddf', '#2aaace'],
];
type Segment = [number, number] | [number, number, number, number] | [number, number, number, number, number, number];

function shade(c: Brush, top: number, bottom: number, bright: string, dark: string) {
  const gradient = c.createLinearGradient(-6, top, 4, bottom);
  gradient.addColorStop(0, bright);
  gradient.addColorStop(1, dark);
  return gradient;
}
function finish(c: Brush, fill: Paint, weight: number, line = ink) {
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (weight) {
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = line;
    c.lineWidth = weight;
    c.stroke();
  }
}
function path(c: Brush, fill: Paint, weight: number, start: [number, number], ...segments: Segment[]) {
  c.beginPath();
  c.moveTo(...start);
  for (const s of segments) {
    if (s.length === 2) c.lineTo(...s);
    else if (s.length === 4) c.quadraticCurveTo(...s);
    else c.bezierCurveTo(...s);
  }
  finish(c, fill, weight);
}
function oval(c: Brush, x: number, y: number, w: number, h: number, fill: Paint, weight = 0, a = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(w, h);
  c.beginPath();
  c.arc(0, 0, 1, 0, Math.PI * 2);
  c.restore();
  finish(c, fill, weight);
}
function pair(c: Brush, draw: (mirror: boolean) => void) {
  c.save();
  draw(false);
  c.scale(-1, 1);
  draw(true);
  c.restore();
}
function jewel(c: Brush, x: number, y: number, radius: number, color: string) {
  oval(c, x, y, radius, radius, color, 3);
  oval(c, x - radius * .28, y - radius * .35, radius * .42, radius * .23, '#ffffff', 0, -.45);
}

// Both the ordinary and the small portrait views keep catchlights and distinct brows.
function expression(c: Brush, id: number, wink: boolean) {
  const iris = ['#cd6135', '#d72e6c', '#197abe', '#8137db'][id];
  pair(c, (mirror) => {
    oval(c, 37, 14, 10, 5.5, id === 3 ? '#ff9aaa' : '#ff8b7e', 0, -.12);
    for (const x of [35, 40]) oval(c, x, 14, 1, 2.8, '#ffe5bd', 0, .36);
    if (wink && !mirror) {
      path(c, '', 4.4, [33, -3], [15, 5], [33, 9]);
      return;
    }
    oval(c, 24, 3, 11.4, 15.8, '#fff', 1.8, .05);
    oval(c, 24, 2, 10.4, 14.6, ink, 0, .05);
    oval(c, 24, 10, 7.2, 5.8, shade(c, 4, 17, iris, ['#ff9238','#ff83ac','#64edff','#dc83ff'][id]));
    oval(c, 24, 3, 8.4, 10, '#171835');
    oval(c, 20.5, -3.2, 4.6, 4.8, '#fff');
    oval(c, 27.5, 8.5, 2.1, 2.1, '#fff');
    if (id === 1) path(c, '', 3.5, [30, -5], [36, -5, 37, -9]);
    if (id === 2 || id === 0) path(c, ink, 1.5, [11, -10], [20, -18, 36, -18], [26, -12, 14, -7]);
    else oval(c, 24, -16, 6, 2.3, ink, 0, -.13);
  });
  if (id === 3) {
    path(c, '#ff9841', 3.3, [-12, 9], [-4, 4, 13, 8], [10, 17, 2, 22], [-6, 20, -12, 9]);
    path(c, gold, 2.5, [-13, 9], [-4, -1, 12, 2, 16, 10], [4, 15, -13, 9]);
    oval(c, 4, 6, 4, 1.5, milk);
  } else if (id === 2) {
    path(c, '', 3.4, [-8, 14], [-1, 19, 8, 12]);
  } else {
    const y = id === 0 ? 15 : 10;
    c.translate(0, y);
    path(c, '#81233d', 3.5, [-12, 0], [-2, 3, 13, -1], [9, 16, -7, 16, -12, 0]);
    oval(c, 0, 7.5, 6, 2.8, '#ff8b8a');
    path(c, milk, 0, [-8, 2], [-2, 3, 3, 2], [-5, 5, -8, 2]);
    if (id === 0) oval(c, 0, -7, 5, 3, ink);
  }
}
function monkey(c: Brush) {
  pair(c, () => {
    oval(c, 59, 4, 22, 23, '#ff992d', 6);
    oval(c, 61, 4, 13, 14, '#ed6055');
    oval(c, 62, 8, 9, 9, '#ffb372');
  });
  path(c, shade(c, -51, 35, '#ffb121', '#d9521b'), 6, [-56, 1], [-72, -20, -48, -43], [-40, -53, -21, -54],
    [-34, -62, -32, -74], [-16, -68, -8, -69], [-17, -77, -9, -85],
    [7, -74, 17, -75, 25, -57], [36, -68, 48, -64], [42, -57, 41, -48],
    [70, -32, 59, 0], [67, 8], [60, 10], [61, 32, 38, 36], [5, 53, -39, 36],
    [-58, 29, -61, 11], [-68, 10]);
  path(c, gold, 0, [-49, -42], [-30, -52, -12, -50], [-21, -57, -22, -64],
    [-7, -59, 7, -66], [5, -54, 17, -53], [31, -60, 37, -59], [33, -49, 42, -42]);
  path(c, shade(c, -10, 38, '#ffe1a6', '#ffae6a'), 3.5, [0, -12], [-18, -40, -56, -31, -46, 5],
    [-63, 33, -20, 39, 0, 39], [20, 39, 63, 33, 46, 5], [56, -31, 18, -40, 0, -12]);
  oval(c, 0, 23, 30, 14, '#ffebbc');
  path(c, shade(c, -39, -23, '#ffe86c', amber), 4, [-59, -37], [-8, -54, 58, -37], [62, -23], [7, -36, -62, -23]);
  pair(c, () => {
    path(c, gold, 3, [0, -26], [4, -55, 33, -47, 21, -30], [13, -21, 7, -30, 12, -34], [3, -27, 3, -21]);
    oval(c, 38, -36, 11, 2, milk, 0, .16);
  });
  jewel(c, 0, -26, 7.5, '#ff4737');
}

function lotus(c: Brush) {
  pair(c, () => {
    path(c, '#fa3859', 4, [47, -31], [68, -36, 86, -8], [73, -9], [72, 0], [52, -7]);
    oval(c, 48, -52, 26, 24, '#362a55', 5);
    oval(c, 47, -61, 18, 11, '#654e87');
    oval(c, 54, -65, 7, 3, '#ad87ac', 0, .3);
    path(c, '#ff3d59', 4, [29, -57], [53, -58, 67, -34], [59, -26], [46, -42, 27, -44]);
    jewel(c, 62, -31, 7, gold);
    oval(c, 55, 12, 10, 11, '#ffb38b', 4);
  });
  oval(c, 0, -8, 59, 54, '#342843', 6);
  oval(c, 0, 3, 52, 42, '#ffb88e', 4);
  oval(c, 0, -1, 51, 41, shade(c, -8, 40, '#ffe9be', '#ffbf94'));
  path(c, shade(c, -58, 2, '#573d78', '#292040'), 4, [-52, 6], [-64, -16, -44, -48], [-13, -68, 23, -58, 46, -41],
    [57, -29, 54, 3], [47, -6, 39, -25], [32, -19, 14, -21], [24, -27, 17, -38],
    [0, -23, -23, -21], [-20, -27], [-38, -18, -45, -22]);
  pair(c, () => {
    oval(c, 29, -42, 12, 5, '#745384', 0, .48);
    oval(c, 41, -36, 4, 3, '#b17b97');
    oval(c, 6, -12, 3, 6, '#fa3859', 0, .89);
    jewel(c, 56, 22, 5.3, gold);
  });
  path(c, '#fa3150', 0, [0, -23], [7, -13, 0, -8], [-7, -13, 0, -23]);
}

function thirdEye(c: Brush) {
  pair(c, () => {
    path(c, '#74c5ee', 5, [37, -28], [76, -50, 85, -70], [91, -39, 67, -29],
      [80, -33], [76, -8, 46, -9]);
    path(c, '#ffffff', 0, [52, -29], [74, -45, 81, -56], [79, -34, 52, -24]);
  });
  oval(c, 0, -5, 62, 54, '#21396a', 6);
  oval(c, 0, 1, 50, 43, '#f1ac79', 4);
  oval(c, 0, -3, 49, 42, shade(c, -10, 42, '#ffebbe', '#ffbc7b'));
  pair(c, () => {
    path(c, '#204d92', 4, [36, -35], [62, -35], [56, 10, 68, 22], [51, 22, 46, -5]);
    jewel(c, 55, 9, 6, gold);
  });
  path(c, shade(c, -67, -19, '#31e7ff', '#316ce6'), 5, [-60, -19], [-54, -57, -36, -58], [-12, -62, 0, -80],
    [15, -63, 32, -60], [52, -56, 60, -19], [0, -30]);
  pair(c, () => {
    path(c, milk, 0, [12, -42], [13, -56], [48, -51, 51, -30], [37, -43, 12, -42]);
    path(c, gold, 4, [0, -32], [39, -35, 61, -25], [58, -12], [39, -26, 0, -22]);
  });
  path(c, shade(c, -60, -14, '#fff8aa', amber), 4, [0, -74], [10, -57, 13, -47], [24, -37], [14, -20], [0, -13],
    [-14, -20], [-24, -37], [-13, -47], [-10, -57]);
  path(c, '#fff', 3.5, [0, -49], [21, -34, 0, -20], [-21, -34, 0, -49]);
  jewel(c, 0, -34, 6.5, '#32dce5');
}

function thunder(c: Brush) {
  path(c, shade(c, -53, 45, '#a85eff', '#5632b2'), 6, [-59, -6], [-66, -41, -28, -48], [-44, -60, -43, -72],
    [-26, -64, -10, -63], [-21, -75, -14, -85], [9, -71, 16, -59], [26, -75, 36, -74],
    [30, -60, 30, -45], [64, -37, 59, 4], [66, 20], [55, 19], [58, 28],
    [28, 47, 0, 44], [-27, 48, -55, 29], [-52, 18], [-67, 19]);
  path(c, '#c38bff', 0, [-51, -16], [-48, -37, -18, -42], [-31, -51, -31, -60],
    [-14, -49, 6, -53], [1, -70], [20, -51, 15, -45], [51, -34, 52, -17]);
  oval(c, 0, 10, 46, 30, shade(c, 9, 41, '#85fbff', '#29c3ca'));
  pair(c, () => {
    path(c, shade(c, -33, 3, '#fff24b', '#ff9319'), 4.5, [43, -25], [81, -56], [71, -30], [85, -33], [53, 3], [56, -18]);
    path(c, '#fff5bf', 0, [56, -25], [74, -45], [66, -24]);
    oval(c, 23, 6, 22, 26, '#d4feff', 0, -.25);
    path(c, '#f4fffa', 3, [8, -12], [8, -24, 45, -32], [40, -18, 8, -12]);
  });
  path(c, gold, 1.6, [-3, -46], [9, -44], [2, -32], [10, -31], [-4, -14], [-1, -26], [-10, -25]);
}

function head(c: Brush, id: number, wink = false) {
  [monkey, lotus, thirdEye, thunder][id](c);
  expression(c, id, wink);
}

function cape(c: Brush, id: number) {
  const [, shadow, light, dark] = palettes[id];
  if (id === 3) {
    pair(c, () => {
      path(c, dark, 5, [14, 40], [48, 37, 87, 3], [89, 29, 71, 36],
        [83, 34], [81, 49, 60, 52], [73, 54], [50, 78, 14, 53]);
      path(c, light, 0, [33, 41], [61, 32, 82, 16], [75, 36, 33, 41]);
    });
  } else if (id === 0) {
    path(c, ink, 0, [-16, 46], [-53, 91, -95, 66, -85, 36], [-73, 9, -43, 31, -61, 46],
      [-74, 40, -67, 51], [-60, 61, -37, 51, -35, 39]);
    path(c, '#e57e28', 0, [-20, 42], [-55, 83, -88, 65, -81, 37], [-74, 19, -52, 33, -62, 41],
      [-83, 32, -72, 80, -31, 45]);
    path(c, light, 4, [0, 27], [-38, 12, -57, 52, -82, 24], [-73, 27], [-88, 7],
      [-62, 21, -48, 3, -19, 11]);
  } else {
    pair(c, () => {
      path(c, dark, 5, [0, 13], [34, 1, 45, 42, 83, 34], [78, 48, 67, 50],
        [73, 57], [53, 74, 18, 50], [0, 42]);
      path(c, id === 1 ? '#ff575a' : shadow, 0, [21, 27], [52, 36, 51, 45, 74, 40],
        [57, 56, 21, 40]);
    });
  }
}
function body(c: Brush, id: number) {
  const [base, shadow, light] = palettes[id];
  oval(c, 0, 40, 35, 29, shadow, 5);
  oval(c, 0, 36, 33, 24, base);
  path(c, light, 3.5, [-34, 27], [0, 33], [34, 27], [29, 40], [1, 53], [-30, 41]);
  path(c, ink, 0, [-34, 49], [1, 56, 34, 49], [31, 58], [-1, 66, -31, 58]);
  jewel(c, 0, 55, 8.3, gold);
  oval(c, 0, 56, 3.8, 3.8, shadow);
}
function boot(c: Brush, id: number) {
  const [base, shadow] = palettes[id];
  path(c, shadow, 5, [-12, -16], [11, -15], [12, -4], [28, 3, 22, 16, 13, 16],
    [-9, 16], [-18, 12, -12, -16]);
  oval(c, 8, 6, 12, 6, base);
  oval(c, 12, 4, 5, 2.5, milk);
  path(c, gold, 2.5, [-14, -9], [12, -11], [15, -4], [-15, -2]);
}
function fist(c: Brush, id: number) {
  const [base] = palettes[id];
  oval(c, -6, 3, 15, 12, base, 4);
  oval(c, 1, 1, 13, 13, id === 3 ? '#8ee8f7' : '#ffd599', 4.5);
  oval(c, 3, -4, 6, 3, '#fff7d2', 0, .45);
  path(c, '', 2.4, [-10, 4], [-2, 1, -4, 8]);
}

function arm(c: Brush, id: number) {
  path(c, palettes[id][0], 4, [-18, -10], [18, -10], [18, 10], [-18, 10],
    [-29, 1, -18, -10]);
}

const parts = { cape, boot, body, head, fist, arm };
type Part = keyof typeof parts;
const spans = { cape: 192, boot: 56, body: 150, head: 192, fist: 50, arm: 50 };
type Place = (part: Part, x: number, y: number, angle?: number, mirror?: boolean) => void;

function portrait(c: Brush, id: number, cheer = false) {
  const place: Place = (part, x, y, angle = 0, mirror = false) => {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    if (mirror) c.scale(-1, 1);
    if (part === 'head') head(c, id, cheer);
    else parts[part](c, id);
    c.restore();
  };
  place('cape', 0, 0);
  place('boot', -22, 64, .2, true);
  place('boot', 21, 65, -.05);
  place('body', 0, 0);
  place('fist', -41, 42, -.28, true);
  place('head', 0, -3, [-.075, .06, -.02, .08][id]);
  if (cheer) place('fist', 49, 19, -1.2);
  else place('fist', 41, 31, -.65);
}

export function initMascots(r: Scene) {
  for (let id = 0; id < 4; id++) {
    // Square power-of-two pages also support mipmapping in the WebGL 1 hosts.
    function paint(key: string, span: number, pixels: number, draw: (c: Brush, i: number) => void) {
      r.paint(key + id, pixels, pixels, (c) => {
        c.scale(pixels / span, pixels / span);
        c.translate(span / 2, span / 2);
        draw(c, id);
      });
    }
    for (const key of Object.keys(parts) as Part[]) {
      paint('hero:' + key, spans[key], spans[key] > 100 ? 256 : 128, parts[key]);
    }
    paint('mascot', 192, 512, portrait);
    paint('cheer', 192, 512, (c, i) => portrait(c, i, true));
    paint('face', 192, 256, (c, i) => {
      c.translate(0, 19);
      head(c, i);
    });
  }
}

// Copy the movement of each joint relative to its bind pose, so the shorter
// mascot proportions don't inherit the four different original head offsets.
export function drawMascot(
  r: Scene, pose: Actor, id: number, x: number, y: number, size: number, dir: number,
  alpha = 1, tint = 0xffffff, add = false,
) {
  const scale = size / 192;
  const place: Place = (part, dx, dy, angle = 0, mirror = false) => {
    const d = spans[part] * scale;
    r.image('hero:' + part + id, x + dx * dir * scale, y + dy * scale, d, d, {
      rotation: angle * dir, flipX: (dir < 0) !== mirror, alpha, tint, add,
    });
  };
  const bone = (name: Joint) => pose.world[joints.indexOf(name)];
  const root = bone('root'), chest = bone('chest'), face = bone('head'), guard = bone('guard');
  place('cape', root.x, root.y, bone('cape').angle * .75);
  for (const back of [true, false]) {
    const leg = bone(back ? 'backLeg' : 'leg'), shin = bone(back ? 'backShin' : 'shin');
    place('boot', root.x + (back ? -22 : 22) - 44 * leg.sin,
      root.y + 65 - 16 * Math.abs(shin.sin) - 12 * (1 - leg.cos), shin.angle, back);
  }
  const leftX = guard.x - 30 * guard.sin - 32, leftY = guard.y + 34 * guard.cos;
  function sleeve(side: number, handX: number, handY: number) {
    const sx = root.x + 18 * side, sy = root.y + 36;
    const dx = handX - sx, dy = handY - sy;
    const w = Math.hypot(dx, dy);
    if (w < 16) return;
    r.image('hero:arm' + id, x + dir * (sx + dx / 2) * scale, y + (sy + dy / 2) * scale,
      w * 1.23 * scale, spans.arm * scale, {
        rotation: Math.atan2(dy, dir * dx), alpha, tint, add,
      });
  }
  sleeve(-1, leftX, leftY);
  sleeve(1, pose.grip.x, pose.grip.y);
  place('body', root.x, root.y, chest.angle * .48);
  place('fist', leftX, leftY, guard.angle, true);
  // Nezha holds the ring closer to the body; lean away from that leading hand.
  place('head', root.x + 28 * chest.sin - (id === 1 ? 6 : 0), root.y - (id === 1 ? 6 : 3), face.angle);
  place('fist', pose.grip.x, pose.grip.y, pose.grip.angle);
}
