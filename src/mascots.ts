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
  ['#31d7a8', '#10877c', '#fff1bf', '#5fb8c3'],
  ['#ff6899', '#c72164', '#ffcfcc', '#ef397c'],
  ['#4d9bff', '#2e53bc', '#96faff', '#2489de'],
  ['#f88127', '#994632', '#ffbf54', '#de4918'],
];
const iris = ['#cd6135', '#d72e6c', '#197abe', '#8137db', '#0b9566', '#d32875', '#1371da', '#c56629'];
const shine = ['#ff9238', '#ff83ac', '#64edff', '#dc83ff', '#69ffa7', '#ff829c', '#50f8ff', '#ffca36'];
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
  pair(c, (mirror) => {
    oval(c, 37, 14, 10, 5.5, id === 3 ? '#ff9aaa' : '#ff8b7e', 0, -.12);
    for (const x of [35, 40]) oval(c, x, 14, 1, 2.8, '#ffe5bd', 0, .36);
    if (wink && !mirror) {
      path(c, '', 4.4, [33, -3], [15, 5], [33, 9]);
      return;
    }
    oval(c, 24, 3, 11.4, 15.8, '#fff', 1.8, .05);
    oval(c, 24, 2, 10.4, 14.6, ink, 0, .05);
    oval(c, 24, 10, 7.2, 5.8, shade(c, 4, 17, iris[id], shine[id]));
    oval(c, 24, 3, 8.4, 10, '#171835');
    oval(c, 20.5, -3.2, 4.6, 4.8, '#fff');
    oval(c, 27.5, 8.5, 2.1, 2.1, '#fff');
    if (id === 1) path(c, '', 3.5, [30, -5], [36, -5, 37, -9]);
    if (id === 4 || id === 6) {
      path(c, '#fffefa', 2.6, [9, -9], [11, -19, 32, -20], [40, -21, 43, -25],
        [42, -13, 26, -12], [13, -5, 9, -9]);
    } else if (id === 5) {
      path(c, ink, 1.8, [19, -11], [34, -10, 39, -17], [39, -8, 33, -5]);
      path(c, '#913058', 0, [12, -12], [15, -21, 29, -19], [20, -16, 12, -12]);
    } else if (id === 2 || id === 0 || id === 7) path(c, ink, 1.5, [11, -10], [20, -18, 36, -18], [26, -12, 14, -7]);
    else oval(c, 24, -16, 6, 2.3, ink, 0, -.13);
  });
  if (id === 3) {
    path(c, '#ff9841', 3.3, [-12, 9], [-4, 4, 13, 8], [10, 17, 2, 22], [-6, 20, -12, 9]);
    path(c, gold, 2.5, [-13, 9], [-4, -1, 12, 2, 16, 10], [4, 15, -13, 9]);
    oval(c, 4, 6, 4, 1.5, milk);
  } else if (id === 2) {
    path(c, '', 3.4, [-8, 14], [-1, 19, 8, 12]);
  } else if (id === 5) {
    oval(c, 0, 12, 4.8, 3, '#c93059');
    pair(c, () => path(c, '', 3.1, [0, 14], [1, 22, 11, 17]));
  } else if (id === 7) {
    oval(c, 0, 8, 6.5, 4.5, '#772932', 2);
    oval(c, -2, 6.5, 2.2, 1.2, milk);
    path(c, '#81233d', 3.1, [-15, 14], [0, 19, 15, 14], [11, 37, -9, 37, -15, 14]);
    oval(c, 0, 26, 5, 2.3, '#ff8589');
    pair(c, () => path(c, milk, 1.8, [0, 16], [8, 15], [7, 23], [6, 25, 0, 24]));
  } else {
    const y = id === 0 ? 15 : id === 6 ? 13 : 10;
    c.translate(0, y);
    path(c, '#81233d', 3.5, [-12, 0], [-2, 3, 13, -1], [9, 16, -7, 16, -12, 0]);
    oval(c, 0, 7.5, 6, 2.8, '#ff8b8a');
    if (id === 6) pair(c, () => {
      path(c, '#fff', 0, [5, 2], [10, 1], [7, 6]);
      oval(c, 4, -5, 1.5, 2.1, '#3f5095', 0, .6);
    });
    else path(c, milk, 0, [-8, 2], [-2, 3, 3, 2], [-5, 5, -8, 2]);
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
  path(c, shade(c, -67, -19, '#e6faff', '#4182e0'), 5, [-60, -19], [-54, -57, -36, -58], [-12, -62, 0, -80],
    [15, -63, 32, -60], [52, -56, 60, -19], [0, -30]);
  pair(c, () => {
    path(c, shade(c, -49, -28, '#fff', '#d7efff'), 0, [12, -39], [13, -56], [48, -51, 51, -30], [37, -43, 12, -39]);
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

// Cloud locks, jade hairpin and a taiji clasp. The beard leaves both cheeks
// and the smile uncovered, even in the miniature score portraits.
function sage(c: Brush) {
  const pearl = shade(c, -51, 40, '#fffdf2', '#b1cbe2');
  pair(c, () => {
    path(c, pearl, 5, [15, -47], [58, -54, 59, -21], [61, -10, 75, -14],
      [76, -5, 64, 0], [86, 12, 74, 33], [69, 20, 57, 24], [64, 34, 48, 41], [23, 26]);
    oval(c, 52, 5, 12, 13, '#ffad80', 3);
  });
  oval(c, 0, 0, 52, 42, shade(c, -6, 40, '#ffeac4', '#ffbc89'), 4);
  path(c, pearl, 5, [-54, 1], [-73, -43, -29, -55], [-8, -63, 21, -57, 36, -52],
    [59, -48, 67, -19, 53, 2], [45, -24, 30, -26], [16, -26, 0, -19],
    [-19, -29, -34, -24], [-48, -21, -54, 1]);
  pair(c, () => {
    path(c, '#fff', 0, [11, -34], [23, -48, 43, -44], [50, -36, 51, -27], [38, -39, 11, -34]);
    path(c, '#fff', 0, [56, -30], [70, -15, 58, -6], [61, -12, 56, -30]);
  });
  oval(c, 0, -65, 29, 21, pearl, 5);
  oval(c, -6, -75, 14, 5.5, '#fff', 0, -.18);
  path(c, gold, 3, [-50, -59], [50, -59], [50, -52], [-50, -52]);
  pair(c, () => jewel(c, 52, -56, 7, '#25e5a3'));
  path(c, '#0c9583', 3.5, [-26, -47], [-26, -67, 26, -67, 26, -47], [0, -40]);
  path(c, gold, 3.5, [-29, -40], [-27, -54], [0, -64, 27, -54], [29, -40], [0, -50, -29, -40]);
  oval(c, 0, -43, 16, 16, amber, 3);
  oval(c, 0, -43, 13, 13, milk, 2.5);
  path(c, ink, 0, [0, -56], [17, -56, 17, -30, 0, -30], [-9, -30, -9, -43, 0, -43],
    [9, -43, 9, -56, 0, -56]);
  oval(c, 0, -49, 2.5, 2.5, ink);
  oval(c, 0, -37, 2.5, 2.5, '#fff');
  path(c, shade(c, 30, 51, '#fff', '#bbd1e9'), 3.5, [-20, 24], [-25, 35, -12, 46], [-11, 40],
    [0, 52], [11, 40], [12, 46], [25, 35, 20, 24]);
  pair(c, () => {
    path(c, pearl, 3, [4, 14], [18, 9, 20, 29, 38, 20], [34, 34, 17, 32, 7, 23]);
    path(c, '#fff', 0, [12, 17], [18, 16, 22, 26, 31, 24], [23, 30, 16, 20, 12, 17]);
  });
}

function blossom(c: Brush, x: number, y: number) {
  c.save();
  c.translate(x, y);
  for (let i = 0; i < 5; i++) {
    oval(c, 0, -8, 6, 9, '#ffb4c1', 2.2);
    oval(c, 0, -6, 3, 6, '#ff5b85');
    c.rotate(Math.PI * .4);
  }
  jewel(c, 0, 0, 5.2, gold);
  c.restore();
}

function fox(c: Brush) {
  const rose = shade(c, -66, 20, '#ff598a', '#ab175d');
  pair(c, () => {
    path(c, rose, 5.5, [18, -42], [19, -63, 51, -64, 55, -84],
      [72, -64, 76, -37, 59, -17]);
    path(c, shade(c, -69, -32, '#ffe8c9', '#ff8a91'), 2.7, [31, -43],
      [41, -56, 54, -55, 56, -70], [66, -45, 60, -31], [56, -36], [55, -25]);
    path(c, '#ffead8', 0, [46, -44], [54, -49], [53, -43], [61, -50], [55, -34]);
    path(c, rose, 5, [20, -42], [59, -47, 76, -16, 60, 1], [77, 18, 54, 27, 62, 41],
      [47, 40, 32, 27], [24, -6]);
  });
  oval(c, 0, 2, 52, 41, shade(c, -10, 42, '#fff2ce', '#ffbf9b'), 4);
  path(c, rose, 4.5, [-58, 1], [-66, -24, -38, -64, -11, -55], [-5, -65, 4, -68, 14, -65],
    [9, -62, 9, -57], [35, -63, 66, -27, 57, 1], [35, -3, 36, -39, 0, -26],
    [-27, -42, -32, -5, -58, 1]);
  pair(c, () => {
    path(c, '#ff86a5', 0, [3, -37], [17, -55, 30, -51, 40, -35], [24, -44, 16, -44, 3, -37]);
    oval(c, 33, -39, 6, 3, '#ffd3d6', 0, .5);
    path(c, '#eb456f', 0, [2, -11], [5, -19, 12, -18], [11, -11, 2, -11]);
    path(c, '#f67178', 0, [36, 7], [46, 3], [47, 7]);
    path(c, gold, 2.5, [43, -29], [34, -43, 45, -47], [49, -35, 43, -29]);
    path(c, gold, 2.8, [59, -18], [64, 14], [57, 12], [55, -15]);
    path(c, gold, 3, [61, 7], [76, 28, 49, 30, 61, 7]);
    jewel(c, 59, 3, 4.4, '#ff645f');
    blossom(c, 54, -21);
  });
  path(c, '#ec245c', 0, [0, -24], [7, -16, 0, -8], [-7, -16, 0, -24]);
}

function dragon(c: Brush) {
  const blue = shade(c, -60, 28, '#5ccfff', '#2645ad');
  pair(c, () => {
    path(c, blue, 5, [0, -46], [50, -56, 55, -38], [67, -38, 69, -48],
      [74, -29, 63, -23], [73, -23, 77, -28], [82, -5, 66, -2], [87, 14, 72, 33],
      [66, 21, 59, 26], [58, 38, 25, 40], [0, 31]);
    path(c, '#77dafe', 0, [48, -31], [60, -30, 65, -34], [64, -25, 48, -18]);
    path(c, shade(c, -17, 23, '#f4ffff', '#28bfd9'), 4.5, [42, 8], [56, -12, 85, -19],
      [72, -6, 74, 1], [84, 5], [68, 8, 72, 25], [57, 16, 43, 21]);
    path(c, '#2982c2', 0, [47, 9], [61, -4, 71, -8], [65, -1, 57, 8], [70, 6], [57, 13, 49, 14]);
  });
  oval(c, 0, 0, 52, 43, shade(c, -5, 42, '#e2ffff', '#88ddf8'), 4);
  path(c, '#e3faff', 0, [-30, 23], [-22, 12, 22, 12, 30, 23], [12, 42, -12, 42, -30, 23]);
  pair(c, () => {
    for (const [x,y] of [[42,-15], [46,-8], [39,-8]]) oval(c, x, y, 3, 4, '#56bbf5', 1.3, -.5);
    path(c, shade(c, -79, -31, '#fff482', '#f38c1c'), 4.5, [19, -33],
      [25, -55, 4, -65, 30, -84], [25, -65, 38, -64, 39, -54],
      [50, -61, 49, -68], [65, -57, 57, -45, 46, -43], [35, -40, 33, -26]);
    path(c, milk, 0, [22, -71], [20, -61, 33, -59, 33, -49], [28, -55, 16, -60, 22, -71]);
  });
  path(c, blue, 4.5, [0, -20], [-34, -25, -51, -25, -53, -46], [-47, -41, -31, -41],
    [-35, -51, -29, -59], [-20, -49, -13, -50], [-16, -67, 1, -71, 10, -74],
    [4, -65, 12, -56], [21, -58, 23, -62], [25, -51, 21, -42], [46, -39, 56, -46],
    [51, -20, 17, -28, 0, -20]);
  path(c, '#95eeff', 0, [-5, -45], [-14, -52, -7, -61, 2, -65], [-3, -56, 3, -51, -5, -45]);
  pair(c, () => path(c, gold, 2.6, [1, -22], [25, -25, 35, -39], [33, -21, 4, -18]));
  path(c, gold, 3.5, [0, -48], [16, -29], [0, -13], [-16, -29]);
  path(c, shade(c, -37, -20, '#5ffbff', '#0d80f8'), 2.2, [0, -40], [8, -29], [0, -20], [-8, -29]);
  oval(c, -2, -32, 1.8, 3, '#fff', 0, .5);
}

function burrower(c: Brush) {
  const chestnut = shade(c, -68, 33, '#f89438', '#a24223');
  pair(c, () => {
    oval(c, 57, 2, 22, 23, '#fcab62', 5);
    oval(c, 59, 4, 14, 14, '#d95f46');
    oval(c, 60, 10, 9, 7, '#f8845d');
  });
  path(c, chestnut, 5.5, [-59, -3], [-74, -13, -72, -33], [-64, -24, -52, -29],
    [-55, -41, -72, -45], [-55, -62, -31, -55], [-31, -72, -51, -75],
    [-22, -85, 0, -72, 9, -57], [12, -61, 10, -76], [26, -68, 29, -54],
    [41, -58, 43, -65], [52, -57, 51, -44], [66, -40, 68, -25],
    [59, -31, 58, -26], [68, -5, 58, 7], [64, 15], [55, 15], [49, 45, 0, 44],
    [-46, 46, -56, 16], [-61, 17]);
  path(c, '#ffba54', 0, [-49, -45], [-37, -45, -26, -43], [-19, -54, -31, -71],
    [-10, -65, -4, -49], [4, -45, 11, -44], [-23, -39, -43, -37]);
  oval(c, 0, 4, 50, 37, '#ffb66e');
  oval(c, 0, 18, 45, 22, shade(c, 8, 40, '#fff0b9', '#ffcc85'));
  pair(c, () => {
    for (const [x,y] of [[39,5], [44,3], [45,8]]) oval(c, x, y, 1.8, 1.4, '#bd5335');
    path(c, '#ea6730', 4, [0, -32], [39, -33, 60, -19], [56, -4], [44, -23, 0, -21]);
  });
  path(c, '#734031', 4, [-61, -26], [-31, -52, 31, -52, 61, -26], [60, -16],
    [32, -39, -32, -39, -60, -16]);
  pair(c, () => {
    path(c, gold, 2.2, [46, -37], [54, -32], [52, -21], [45, -25]);
    oval(c, 23, -40, 22, 19, shade(c, -56, -19, '#ffe581', '#df7d22'), 4.3, .2);
    oval(c, 23, -41, 16, 13.5, shade(c, -53, -26, '#253361', '#28cbdf'), 3.4, .2);
    oval(c, 18, -46, 6.8, 3.4, '#b3f8fe', 0, -.41);
    oval(c, 29, -38, 2.2, 2.2, '#e5f9ff');
  });
}
function head(c: Brush, id: number, wink = false) {
  [monkey, lotus, thirdEye, thunder, sage, fox, dragon, burrower][id](c);
  expression(c, id, wink);
}

function cape(c: Brush, id: number) {
  const [, shadow, light, dark] = palettes[id];
  if (id === 4) {
    pair(c, () => {
      path(c, shade(c, 16, 59, '#fffcf4', '#b5d8ec'), 5, [21, 3], [55, -4, 62, 14],
        [83, 21, 72, 46], [63, 37, 57, 40], [68, 50, 58, 57], [39, 35, 13, 42]);
      path(c, shadow, 5, [0, 26], [45, 20, 66, 42], [74, 71, 30, 63], [18, 52]);
      path(c, '#fff5c8', 2.8, [49, 33], [72, 32, 69, 65, 47, 62], [38, 57]);
      path(c, gold, 0, [55, 40], [67, 49, 57, 56], [61, 47, 55, 40]);
    });
    return;
  }
  if (id === 5) {
    // The outer brushes fan out from a single tuft behind the belt.
    path(c, light, 4, [-24, 50], [-36, 19, 0, -19], [36, 19, 24, 50]);
    pair(c, () => {
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(13, 40);
        c.rotate(-1.12 + i * .51);
        const tip = i < 2 ? 69 : 71;
        path(c, shade(c, -20, 22, '#ff8baf', '#db276d'), 4, [0, -6],
          [25, -29, 45, 0, tip, -17], [tip + 6, 5, 54, 24, 30, 18], [17, 15, 0, 5]);
        path(c, shade(c, -10, 19, '#fff7df', '#ffa8ae'), 0, [38, -7],
          [54, -5, tip - 6, -8, tip - 2, -12], [tip + 1, 7, 55, 16, 46, 16],
          [48, 12, 48, 9], [42, 10], [44, 5, 38, -7]);
        c.restore();
      }
    });
    return;
  }
  if (id === 6) {
    path(c, shadow, 5, [-6, 23], [-41, 11, -50, 42, -74, 32], [-72, 46, -58, 51],
      [-66, 56], [-42, 70, -11, 53]);
    path(c, '#56b4ff', 0, [-24, 35], [-36, 42, -46, 49, -63, 40], [-55, 55, -27, 47]);
    path(c, shade(c, 27, 65, '#32dbea', '#2460c9'), 5, [13, 42], [46, 58, 68, 42, 66, 15],
      [92, 39, 69, 80, 22, 63]);
    path(c, light, 0, [37, 61], [57, 59, 71, 47, 74, 31], [75, 49, 66, 65, 37, 61]);
    path(c, shade(c, -9, 29, '#dcfcff', '#42cff8'), 4, [60, 24], [52, 4, 66, -12],
      [69, -3], [75, -11, 87, -10], [78, 1, 80, 7], [86, 6], [78, 21, 60, 24]);
    path(c, '#4e9be6', 0, [62, 20], [66, 7, 78, 0], [71, 10, 75, 14]);
    return;
  }
  if (id === 7) {
    path(c, dark, 5, [-8, 27], [-33, 45, -45, 67, -79, 53], [-69, 47], [-77, 37],
      [-55, 50, -51, 23, -25, 20]);
    path(c, shade(c, 11, 42, '#ffb333', '#f25413'), 5, [-4, 39],
      [-41, 49, -54, 22, -89, 31], [-80, 20], [-89, 10], [-60, 1, -29, 27, -12, 17]);
    path(c, '#ffdb62', 0, [-35, 26], [-57, 21, -68, 15, -79, 14], [-65, 11, -53, 14, -35, 26]);
    return;
  }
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
  if (id === 4 || id === 5) {
    const hem = id === 4 ? '#fff3ba' : '#ffb4c4';
    path(c, shadow, 4.5, [-27, 29], [-35, 41, -43, 62], [-24, 71, 0, 70],
      [24, 71, 43, 62], [35, 41, 27, 29]);
    pair(c, () => {
      path(c, hem, 3, [0, 44], [26, 29], [44, 62], [28, 69, 13, 69]);
      path(c, base, 0, [3, 45], [26, 31], [38, 59], [22, 63, 15, 62]);
    });
    path(c, gold, 2.5, [-33, 45], [0, 51, 33, 45], [34, 53], [0, 60, -34, 53]);
    if (id === 4) {
      path(c, gold, 2.5, [0, 56], [7, 67], [5, 70, -6, 68], [-4, 60]);
      jewel(c, 0, 53, 8, gold);
      oval(c, 0, 52, 4.4, 4.4, '#08ae8c');
      oval(c, -1, 50, 2, 1.6, '#f2ffef');
    } else {
      path(c, shadow, 2.4, [0, 45], [12, 63], [0, 70], [-12, 63]);
      c.save();
      c.translate(0, 52);
      c.scale(.7, .7);
      blossom(c, 0, 0);
      c.restore();
    }
    return;
  }
  if (id === 6) {
    pair(c, () => {
      path(c, shadow, 4.3, [0, 47], [30, 32], [40, 63], [26, 66, 0, 59]);
      path(c, base, 2.5, [1, 42], [27, 35], [37, 54], [20, 63, 1, 59]);
      path(c, light, 0, [17, 53], [23, 47, 28, 50, 31, 53], [27, 53, 21, 56, 17, 53]);
    });
    path(c, gold, 3, [-33, 44], [0, 52, 33, 44], [33, 51], [0, 59, -33, 51]);
    path(c, gold, 3, [0, 41], [13, 55], [0, 70], [-13, 55]);
    path(c, '#31fcff', 2.5, [0, 48], [7, 55], [0, 62], [-7, 55]);
    return;
  }
  if (id === 7) {
    path(c, '#86412d', 4, [-29, 36], [29, 36], [36, 61], [20, 69], [0, 61],
      [-20, 69], [-36, 61]);
    path(c, '#eda542', 3, [-33, 48], [0, 54, 33, 48], [34, 55], [0, 61, -34, 55]);
    path(c, shade(c, 33, 50, '#ffb427', '#ff4b16'), 3.5, [-35, 30], [35, 30],
      [31, 43], [4, 59, -26, 44]);
    pair(c, () => jewel(c, 22, 54, 4, gold));
    path(c, gold, 3, [0, 48], [11, 56], [0, 65], [-11, 56]);
    oval(c, 0, 56, 4, 3.8, '#dc6924');
    return;
  }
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
  if (id >= 4) {
    path(c, base, 0, [-11, -7], [8, -8], [11, -1], [22, 3, 18, 10], [-11, 10]);
    path(c, id === 6 ? '#96faff' : gold, 2.3, [-13, 9], [6, 11, 10, 5],
      [17, -4, 23, 3, 21, 11], [19, 16, 11, 16], [-10, 16]);
    oval(c, 16, 6.5, 3.8, 1.8, milk, 0, -.3);
    return;
  }
  oval(c, 8, 6, 12, 6, base);
  oval(c, 12, 4, 5, 2.5, milk);
  path(c, gold, 2.5, [-14, -9], [12, -11], [15, -4], [-15, -2]);
}
function fist(c: Brush, id: number) {
  const [base] = palettes[id];
  const skin = id === 3 ? '#8ee8f7' : id === 6 ? '#c3faff' : id === 5 ? '#ffe1b5' : '#ffd599';
  oval(c, -6, 3, 15, 12, id >= 4 ? gold : base, 4);
  oval(c, 1, 1, 13, 13, id === 7 ? '#a35937' : skin, 4.5);
  if (id === 7) {
    path(c, skin, 2.4, [7, -11], [17, -7, 12, 8], [5, 7, 5, 2], [0, -3, 7, -11]);
    path(c, '', 2, [6, -2], [13, 0]);
  } else oval(c, 3, -4, 6, 3, '#fff7d2', 0, .45);
  path(c, '', 2.4, [-10, 4], [-2, 1, -4, 8]);
}

function arm(c: Brush, id: number) {
  if (id === 4 || id === 5) {
    path(c, palettes[id][0], 4, [-18, -10], [18, -15], [18, 19], [-18, 10], [-29, 1, -18, -10]);
    path(c, id === 4 ? milk : '#ffc9da', 2, [7, -13], [15, -14], [15, 17], [7, 15]);
    return;
  }
  path(c, palettes[id][0], 4, [-18, -10], [18, -10], [18, 10], [-18, 10],
    [-29, 1, -18, -10]);
}

const parts = { cape, boot, body, head, fist, arm };
type Part = keyof typeof parts;
const spans = { cape: 192, boot: 56, body: 150, head: 192, fist: 50, arm: 54 };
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
  place('head', 0, -3, [-.075, .06, -.02, .08, -.025, .066, -.06, .07][id]);
  if (cheer) place('fist', 49, 19, -1.2);
  else place('fist', 41, 31, -.65);
}

export function initMascots(r: Scene) {
  for (let id = 0; id < palettes.length; id++) {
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
  const trailing = id === 0 || id === 5 || id === 6 ? 'tail' : 'cape';
  place('cape', root.x, root.y, bone(trailing).angle * .75);
  for (const back of [true, false]) {
    const leg = bone(back ? 'backLeg' : 'leg'), shin = bone(back ? 'backShin' : 'shin');
    place('boot', root.x + (back ? -22 : 22) - 44 * leg.sin,
      root.y + 65 - 16 * Math.abs(shin.sin) - 12 * (1 - leg.cos), shin.angle, back);
  }
  const leftX = guard.x - 30 * guard.sin - 32, leftY = guard.y + (id === 1 ? 35 : 46) * guard.cos;
  function sleeve(side: number, handX: number, handY: number) {
    const sx = root.x + 18 * side, sy = root.y + 36;
    const dx = handX - sx, dy = handY - sy;
    const w = Math.hypot(dx, dy);
    if (w < 16) return;
    r.image('hero:arm' + id, x + dir * (sx + dx / 2) * scale, y + (sy + dy / 2) * scale,
      w * spans.arm / 41 * scale, spans.arm * scale, {
        rotation: Math.atan2(dy, dir * dx), alpha, tint, add,
      });
  }
  sleeve(-1, leftX, leftY);
  sleeve(1, pose.grip.x, pose.grip.y);
  place('body', root.x, root.y, chest.angle * .48);
  place('fist', leftX, leftY, guard.angle, true);
  // Lean away from the raised weapon, especially when the ring swings up.
  const { name } = pose.inspect();
  const raised = name === 'charge' || name === 'parry' || name === 'melee';
  const lean = id === 1 ? (raised ? 16 : 11) : name === 'throw' ? 8 : raised ? 4 : 0;
  place('head', root.x + 28 * chest.sin - lean, root.y - (id === 1 ? 6 : 3), face.angle);
  place('fist', pose.grip.x, pose.grip.y, pose.grip.angle);
}
