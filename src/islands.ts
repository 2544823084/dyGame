import type { Game, Wall } from './game.js';
import type { arenaProjection } from './projection.js';
import type { Scene } from './render.js';

type Projection = ReturnType<typeof arenaProjection>;
type Brush = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const { sin, cos, PI } = Math;
const tau = 2 * PI;

// Independent of the simulation's RNG. Paint the scenery once, even across rounds.
function noise(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function fill(c: Brush, color: Paint) {
  c.fillStyle = color;
  c.fill();
}

function line(c: Brush, color: Paint, weight: number) {
  c.strokeStyle = color;
  c.lineWidth = weight;
  c.stroke();
}

function fade(c: Brush, top: number, bottom: number, ...colors: string[]) {
  const f = c.createLinearGradient(0, top, 0, bottom);
  colors.forEach((s, i) => f.addColorStop(i / (colors.length - 1), s));
  return f;
}

function dot(c: Brush, x: number, y: number, radius: number, color: Paint, ry = radius) {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / radius);
  c.beginPath();
  c.arc(0, 0, radius, 0, tau);
  fill(c, color);
  c.restore();
}

function box(c: Brush, x: number, y: number, w: number, h: number, r: number, color: Paint) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  fill(c, color);
}

function bloom(c: Brush, x: number, y: number, size: number, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  dot(c, 0.18, 0.36, 1.1, '#2476664d', 0.85);
  for (let i = 0; i < 5; i++) {
    c.rotate(tau / 5);
    dot(c, 0, -0.53, 0.41, color, 0.5);
  }
  dot(c, 0, 0, 0.38, '#ffb62f');
  dot(c, -0.08, -0.08, 0.24, '#fff486');
  c.restore();
}

function starfish(c: Brush, x: number, y: number, size: number, angle: number) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(size, size);
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(1, 0);
  for (let i = 1; i < 10; i++) {
    const a = tau * i / 10, d = i % 2 ? 0.42 : 1;
    c.lineTo(d * cos(a), d * sin(a));
  }
  c.closePath();
  line(c, '#db7444', 0.42);
  line(c, '#ff9262', 0.26);
  fill(c, '#ff9262');
  for (let i = 0; i < 5; i++) {
    c.rotate(tau / 5);
    dot(c, 0.4, 0, 0.09, '#ffe58a');
    dot(c, 0.69, 0, 0.065, '#ffe58a');
  }
  c.restore();
}

function garden(c: Brush, x: number, y: number, size: number, angle: number, flowers = true) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(size, size);
  dot(c, 2, 7, 26, '#3084564d', 14);
  for (let i = -2; i <= 2; i++) {
    c.save();
    c.rotate(i * 0.58);
    const h = i === 0 ? -32 : i % 2 ? -26 : -18;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-15, h * 0.5, 0, h);
    c.quadraticCurveTo(14, h * 0.6, 0, 0);
    fill(c, '#259b72');
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-14, h * 0.5, 0, h);
    fill(c, i % 2 ? '#57d76e' : '#93e858');
    c.restore();
  }
  if (flowers) {
    bloom(c, -10, -2, 8, '#fffde0');
    bloom(c, 4, -10, 10, '#ff7b73');
    bloom(c, 11, 2, 6, '#fffde0');
  }
  c.restore();
}

function rocks(c: Brush, x: number, y: number, size: number) {
  for (const [dx, dy, d] of [[13, -8, 8], [0, 0, 15], [15, 8, 6]]) {
    const px = x + dx * size, py = y + dy * size, r = d * size;
    dot(c, px + 3, py + 3, r * 1.2, '#65743a4d', r * 0.8);
    dot(c, px, py, r, '#ba8f61', r * 0.8);
    dot(c, px - 1, py - 3, r * 0.94, '#f3c788', r * 0.72);
    dot(c, px - r * 0.3, py - 5, r * 0.45, '#fff2b3', r * 0.3);
  }
}

function lagoon(c: Brush, w: number, h: number) {
  const rand = noise(8);
  c.fillStyle = fade(c, 0, h, '#189bd9', '#32dce2', '#1dc9df', '#129ad6');
  c.fillRect(0, 0, w, h);
  // Soft, broken underwater sandbars and overlapping streaks of reflected sky.
  c.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x = rand() * w, y = rand() * h;
    c.beginPath();
    c.moveTo(x - 160, y);
    c.bezierCurveTo(x - 90, y - 30, x - 40, y + 20, x + 40, y - 25);
    line(c, i % 2 ? '#8fffff12' : '#0068ac0d', rand() * 66 + 5);
  }
  for (let i = 0; i < 380; i++) {
    const x = rand() * w, y = rand() * h, d = 8 + 36 * rand();
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + d * 0.28, y + 7, x + d * 0.55, y);
    c.quadraticCurveTo(x + d * 0.75, y + 5, x + d, y - 2);
    line(c, i % 3 ? '#b8fffb39' : '#dcffff6b', 1.3 + rand() * 2);
    if (!(i % 3)) dot(c, x - 8, y + 6, 3, '#cdfffa80', 1.5);
  }
}

function fish(c: Brush) {
  c.translate(72, 40);
  c.beginPath();
  for (const side of [1, -1]) {
    c.moveTo(68, 0);
    c.quadraticCurveTo(55, 20 * side, 18, 16 * side);
    c.lineTo(-9, 36 * side);
    c.lineTo(-1, 14 * side);
    c.quadraticCurveTo(-29, 11 * side, -46, 3 * side);
    c.lineTo(-66, 22 * side);
    c.lineTo(-61, 0);
  }
  fill(c, '#057ea5');
}

function floatRing(c: Brush) {
  for (const [y, color] of [[50, '#138ea5'], [45, '#d2523c'], [41, '#fff8da']] as const) {
    c.beginPath();
    c.arc(48, y, 31, 0, tau);
    line(c, color, 20);
  }
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.arc(48, 41, 31, i * PI / 2, i * PI / 2 + PI / 4);
    line(c, '#ff644f', 20);
    c.beginPath();
    c.arc(48, 39, 34, i * PI / 2 + 0.1, i * PI / 2 + 0.55);
    line(c, '#ff9c75', 5);
  }
}

function sea(r: Scene, t: number, v: Projection) {
  r.image('isle:sea', r.w / 2, r.h / 2, r.w, r.h);
  // Keep marine life in the water margins on both narrow and long phones.
  for (const side of [-1, 1]) {
    const room = (side < 0 ? v.ox : r.w - v.ox) - v.width / 2;
    if (room < 82) continue;
    const x = side < 0 ? room * 0.46 : r.w - room * 0.46;
    const s = Math.min(1, room / 180);
    const a = (0.32 + 0.04 * side) * t + side * 2.4, dx = 24 * s;
    const y = v.oy + side * 70 + 165 * sin(a);
    r.image('isle:fish', x + dx * cos(a), y, 117 * s, 65 * s, {
      rotation: Math.atan2(165 * cos(a), -dx * sin(a)) + 0.075 * sin(t * 4),
      alpha: 0.44,
    });
    r.image('isle:ring', x + 8 * sin(t * 0.7), v.oy - (r.touch ? 217 : side * 217) + 6 * cos(t * 2),
      60 * s, 52 * s, { rotation: t * 0.16 + side });
  }
  for (let i = 0; i < 44; i++) {
    const x = 14 + (i * 359) % (r.w - 28), y = 12 + (i * 137) % (r.h - 24);
    if (Math.abs(x - v.ox) < v.height / 2 && Math.abs(y - v.oy) < v.height / 2) continue;
    const d = 12 + 9 * sin(3 * t + i);
    r.image('isle:glint', x + 5 * sin(t + i), y, d, d, { alpha: d * 0.04 });
  }
}

// Normalized 800 px lawn. The side islands share the same shoreline height.
function shore(c: Brush, wing: boolean, seed: number) {
  const rand = noise(seed);
  const a = wing ? 110 : 400;
  c.translate(a + 48, 448);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const coast = (dy: number, d: number, color: Paint) =>
    box(c, -a - d, -400 - d + dy, 2 * (a + d), 800 + 2 * d, 41 + d, color);
  coast(12, 32, '#86fff948');
  coast(15, 18, '#affffc8c');
  coast(18, 9, '#e1fffc');
  coast(22, 3, '#108ca6');
  coast(19, 2, '#aa693f');
  coast(15, 1, '#eb9049');
  for (let i = 0; i < a / 18; i++) {
    const x = (rand() * 2 - 1) * (a - 20);
    dot(c, x, 426, 3 + rand() * 9, '#fffde4', 2 + rand() * 3);
    dot(c, x - 5, 432, 2.5, '#fffde4', 1.6);
    dot(c, x + 16, 430, 1.8, '#fffde4');
  }
  for (let x = -a + 33; x < a - 33; x += 19 + rand() * 30) {
    box(c, x, 390, 6 + rand() * 12, 21 + 7 * rand(), 4, '#ffc569');
  }
  coast(7, 1, '#ffbf5f');
  coast(0, 0, '#ffefa4');
  coast(0, -5, '#ffda80');
  coast(-3, -13, '#ffe69d');
  coast(-1, -23, '#6bad45');
  coast(-6, -23, '#d2f675');
  coast(-3, -26, fade(c, -400, 400, '#b4ec68', '#96df61', '#72d470'));

  c.save();
  c.clip();
  for (let x = -a - 480; x < a + 420; x += 132) {
    c.beginPath();
    c.moveTo(x - 420, 420);
    c.lineTo(x + 420, -420);
    line(c, '#edff951c', 48);
  }
  c.restore();

  // The three bridge entrances on each shore continue into the same trail.
  c.beginPath();
  if (wing) {
    c.moveTo(0, -280);
    c.bezierCurveTo(-72, -218, -68, -61, 0, 0);
    c.bezierCurveTo(68, 61, 72, 218, 0, 280);
    for (const y of [-280, 0, 280]) {
      c.moveTo(0, y);
      c.lineTo(a - 39, y);
    }
  } else {
    for (const side of [-1, 1]) {
      for (const v of [-1, 1]) {
        c.moveTo(side * 367, v * 280);
        c.bezierCurveTo(side * 141, v * 293, side * 181, v * 85, 0, 0);
      }
      c.moveTo(side * 370, 0);
      c.lineTo(0, 0);
    }
  }
  line(c, '#8ec657', 83);
  line(c, '#ffdf96', 78);
  line(c, '#ffe8aa', 68);
  if (!wing) {
    // Low-contrast sun painted into the sand, below pickups and fighters.
    dot(c, 0, 0, 109, '#ffe8aa');
    c.save();
    for (let i = 0; i < 12; i++) {
      c.rotate(PI / 6);
      box(c, -6, -90, 12, 23, 6, '#f5ca7b');
    }
    dot(c, 0, 0, 54, '#f5ca7b');
    for (const side of [-1, 1]) {
      dot(c, side * 19, -6, 5, '#ffe8aa', 9);
      dot(c, side * 30, 7, 8, '#f0ad68', 4);
    }
    c.beginPath();
    c.arc(0, 7, 13, 0.4, PI - 0.4);
    line(c, '#ffe8aa', 6);
    c.restore();
  }
  for (let i = 0; i < a * 1.4; i++) {
    const x = (rand() * 2 - 1) * (a - 14), y = (rand() * 2 - 1) * 383;
    if (Math.hypot(x, y) < 50) continue;
    const d = rand() * 3 + 1.7;
    dot(c, x, y, d, i % 3 ? '#ffffda70' : '#92663725', d * 0.7);
    if (i % 4 === 0) dot(c, x + d + 3, y - 4, 1.8, '#fffade9c');
  }
  const patch = (x: number, y: number) => {
    for (let i = 0; i < 24; i++) {
      const px = x + (rand() * 2 - 1) * 53, py = y + (rand() * 2 - 1) * 38;
      if (!(i % 6)) bloom(c, px, py, 4 + 3 * rand(), i % 12 ? '#fffcee' : '#ffbd44');
      else {
        c.beginPath();
        c.moveTo(px - 3.5, py - 4);
        c.lineTo(px, py);
        c.lineTo(px + 4, py - 5.5);
        line(c, i % 3 ? '#429f5466' : '#edff96a8', 2.9);
      }
    }
  };
  for (const i of [-1, 1]) {
    starfish(c, i * (a - 20), i * 330, 10, rand() * PI);
    if (!wing) {
      patch(0, i * 307);
      for (const j of [-1, 1]) patch(i * 302, j * 135);
    }
    for (const j of [-1, 1]) {
      const variation = i * j * (seed === 75 ? -1 : 1);
      const x = i * (a - 43), y = j * 354;
      if (variation > 0) {
        rocks(c, x - i * 17, y + j * 3, 1.1);
        garden(c, x, y, 1.16, -i * 0.8);
        garden(c, x + i * 8, j * (185 + rand() * 30), 0.78, i * 1.3, false);
        rocks(c, x + i * 6, j * 80, 0.69);
      } else {
        garden(c, x, y, 1.24, -i * 0.92, false);
        garden(c, x - i * 25, y + j * 4, 0.83, i * 1.31);
        const py = j * (76 + rand() * 18);
        garden(c, x, py, 0.86, i * 1.12, false);
        bloom(c, x + i * 6, py + 6, 8, '#ffffe6');
      }
      if (!wing) {
        if (variation > 0) garden(c, i * 287, j * 364, 0.9, j * 2.5, false);
        else rocks(c, i * 282, j * 369, 0.93);
        patch(i * 185, j * 338);
      }
    }
  }
}

function bridge(c: Brush) {
  c.lineCap = 'round';
  box(c, 15, 35, 210, 121, 12, '#16566c68');
  box(c, 10, 26, 220, 119, 9, '#864735');
  for (let i = 0; i < 8; i++) {
    const x = 11 + i * 27.5, y = 20 + sin(i * 2.5) * 3;
    box(c, x, y + 5, 26, 119, 5, '#b96137');
    box(c, x, y, 26, 116, 5, '#ffe09a');
    box(c, x, y + 5, 26, 112, 5, i % 2 ? '#f6a65a' : '#ffc276');
    box(c, x + 4, y + 13, 3, 79, 1.5, '#ffe6a461');
    box(c, x + 15, y + 62, 4, 30, 2, '#c666433b');
  }
  for (const y of [17, 135]) {
    c.beginPath();
    c.moveTo(15, y);
    c.quadraticCurveTo(120, y + 24, 225, y);
    line(c, '#89472c', 11);
    line(c, '#ffda88', 5);
    for (const x of [15, 225]) {
      box(c, x - 13, y - 3, 26, 24, 9, '#8d4639');
      box(c, x - 13, y, 26, 10, 4, '#ffd36c');
      dot(c, x, y - 2, 14, '#974331', 12);
      dot(c, x, y - 4, 12, '#ffce83', 10);
      dot(c, x, y - 4, 7, '#dc874f', 6);
      dot(c, x - 1, y - 5, 4, '#ffc979');
    }
  }
}

function tree(c: Brush, cherry: boolean) {
  dot(c, 111, 163, 78, '#1651364a', 34);
  dot(c, 102, 165, 49, '#13444456', 19);
  box(c, 83, 94, 36, 75, 11, '#824435');
  box(c, 88, 99, 22, 61, 6, '#bf7440');
  for (const [x, y, d] of [[99, 99, 57], [53, 98, 47], [145, 94, 48], [96, 63, 58]]) {
    dot(c, x, y + 7, d, '#10684f');
    dot(c, x, y, d, '#18a35e');
    dot(c, x - 2, y - 8, d - 4, '#41cd59');
    dot(c, x - d * 0.2, y - d * 0.43, d * 0.66, '#81ea50', d * 0.54);
    dot(c, x - d * 0.36, y - d * 0.66, d * 0.21, '#d5fa6f', d * 0.14);
    dot(c, x + d * 0.04, y - d * 0.7, d * 0.1, '#d5fa6f');
  }
  for (const [x, y] of [[49, 105], [108, 56], [140, 111]]) {
    dot(c, x, y + 4, 20, '#13824c');
    dot(c, x, y, 18, cherry ? '#ce2953' : '#fa6032');
    dot(c, x, y - 4, 15.5, cherry ? '#ff5477' : '#ffb32a');
    dot(c, x - 5, y - 10, 5, cherry ? '#ffebde' : '#fff69b');
    dot(c, x + 6, y - 18, 10, '#247c49', 5);
  }
}

function bounce(c: Brush) {
  box(c, 20, 20, 41, 196, 15, '#32454454');
  box(c, 10, 1, 48, 207, 16, '#a84d2d');
  box(c, 16, 5, 36, 192, 11, '#ff7b25');
  box(c, 23, 5, 27, 183, 8, '#ffce26');
  box(c, 41, 8, 8, 179, 4, '#fff9a7');
  c.lineJoin = 'round';
  for (let i = 0; i < 4; i++) {
    const y = 36 + i * 37;
    c.beginPath();
    c.moveTo(22, y - 11);
    c.lineTo(34, y);
    c.lineTo(22, y + 11);
    line(c, '#dc5021', 8);
  }
}

function rotor(c: Brush) {
  c.translate(80, 80);
  dot(c, 0, 5, 74, '#146a6877');
  dot(c, 0, 2, 70, '#047c86');
  dot(c, 0, -3, 67, '#ecfffa');
  dot(c, 0, -3, 61, '#19d9ca');
  dot(c, 0, -3, 47, '#00b9c3');
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let i = 0; i < 2; i++) {
    const y = 10 - 25 * i;
    c.beginPath();
    c.moveTo(-28, y + 10);
    c.lineTo(0, y - 9);
    c.lineTo(28, y + 10);
    line(c, '#effffc', 12);
  }
}

function assets(r: Scene) {
  if (r.textures.has('isle:sea')) return;
  r.paint('isle:sea', 1440, 810, lagoon);
  r.paint('isle:fish', 144, 80, fish);
  r.paint('isle:ring', 96, 96, floatRing);
  r.paint('isle:glint', 32, 32, (c) => {
    c.translate(16, 16);
    c.beginPath();
    c.moveTo(0, -15);
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(2, -2, 15, 0);
      c.rotate(PI / 2);
    }
    fill(c, '#ffffff');
  });
  r.paint('isle:main', 896, 896, (c) => shore(c, false, 91));
  r.paint('isle:left', 316, 896, (c) => shore(c, true, 75));
  r.paint('isle:right', 316, 896, (c) => shore(c, true, 914));
  r.paint('isle:orange', 204, 204, (c) => tree(c, false));
  r.paint('isle:cherry', 204, 204, (c) => tree(c, true));
  r.paint('isle:deck', 240, 160, bridge);
  r.paint('isle:wall', 68, 220, bounce);
  r.paint('isle:boost', 160, 160, rotor);
}

export function drawIslands(r: Scene, g: Game, v: Projection) {
  assets(r);
  const { ox, oy, X, Y, z, height: h } = v;
  const { map, globalT: t } = g;
  sea(r, t, v);
  r.image('isle:main', ox, oy, h * 1.12, h * 1.12);
  for (const side of [-1, 1]) {
    const x = X(side * (map.width / 2 + map.wing) / 2);
    const width = z * (map.width / 2 - map.wing);
    r.image(side < 0 ? 'isle:left' : 'isle:right', x, oy, width * 316 / 220, h * 1.12, {
      flipX: side > 0,
    });
    const gap = map.wing - map.height / 2;
    const cx = X(side * (map.wing - gap / 2));
    for (const y of map.bridges) {
      r.image('isle:deck', cx, Y(y), (gap + 2) * z, map.bridgeHalf * z * 160 / 60);
    }
  }
  for (const pad of map.pads) {
    const d = 2 * pad.r * z * (1.14 + 0.035 * sin(5 * t));
    r.image('isle:boost', X(pad.x), Y(pad.y), d, d);
  }
}

export function drawObstacle(r: Scene, g: Game, v: Projection, o: Wall) {
  const x = v.X(o.x + o.w / 2), y = v.Y(o.y + o.h / 2);
  const h = o.h * v.z;
  if (o.gold) {
    r.image('isle:wall', x, y, v.z * (o.w + 1.15), h * 1.12, { flipX: o.gold < 0 });
  } else {
    r.image(o.x < 0 ? 'isle:orange' : 'isle:cherry', x, y - h * 0.36, o.w * v.z * 1.87, h * 1.87, {
      rotation: 0.035 * sin(g.globalT * 2 + o.y + o.x),
    });
  }
}
