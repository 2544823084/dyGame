import layout from './lagoon.json';
import type { Game } from './game.js';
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

// The original illustrations use 800 units for the 60 m central lawn.
// Paint the whole period once, in this coordinate system. Birds-eye depth
// is applied by the texture aspect ratio, never a second time at draw time.
const unit = 800 / layout.height;
const W = unit * layout.periodWidth, H = unit * layout.periodHeight;
const bank = unit * layout.height / 2, wing = unit * layout.wing;
const flank = (wing + unit * layout.width / 2) / 2;
const deckY = layout.lanes.map(y => unit * y);
const lane = deckY[2];
const tileW = 3600, tileH = Math.round(tileW * layout.depthScale * H / W);
const bleed = 4;

function lawn(c: Brush) {
  c.fillStyle = fade(c, -H / 2, H / 2, '#98df66', '#b4ec68', '#96df61', '#75d471', '#98df66');
  c.fillRect(-W / 2, -H / 2, W, H);
  // Exactly twelve stripes across and eight down, including both seams.
  c.beginPath();
  for (let i = -11; i <= 11; i++) {
    const x = i * W / 12, run = W * 8 / 12;
    c.moveTo(x - run, H);
    c.lineTo(x + run, -H);
  }
  line(c, '#edff951c', 47);

  // Trails run through all six bridge decks. The outer lanes curve between
  // fruit trees, then straighten across the north/south joins.
  c.beginPath();
  c.moveTo(-W, 0);
  c.lineTo(W, 0);
  for (const s of [-1, 1]) {
    c.moveTo(s * flank, -lane);
    c.bezierCurveTo(s * (flank + 73), -218, s * (flank + 73), -61, s * flank, 0);
    c.bezierCurveTo(s * (flank - 65), 61, s * (flank - 65), 218, s * flank, lane);
    for (const v of [-1, 1]) {
      c.moveTo(0, 0);
      c.bezierCurveTo(s * 181, v * 85, s * 141, v * lane, s * 350, v * lane);
      c.lineTo(s * flank, v * lane);
      c.bezierCurveTo(s * (flank + 60), v * (lane + 49),
        s * (flank + 56), v * (H / 2 - 80), s * (flank + 56), v * H / 2);
      c.lineTo(s * (flank + 56), v * H);
    }
  }
  line(c, '#8ec657', 83);
  line(c, '#ffdf96', 78);
  line(c, '#ffe8aa', 68);

  // A smaller stepping-stone path links the two centre speed pads.
  for (const v of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const y = 129 + i * 29;
      if (Math.abs(y - 293) < 39) continue;
      const x = sin(i * .78) * 17;
      c.save();
      c.translate(x, y * v);
      c.rotate(.12 * v * cos(i));
      box(c, -17, -7, 34, 19, 7, '#74b649');
      box(c, -17, -10, 34, 19, 7, '#ffda8a');
      box(c, -16, -10, 32, 16, 7, '#ffe9ae');
      dot(c, -8, -6, 4, '#fff8ce', 1.3);
      c.restore();
    }
  }

  // Keep the smile legible under moving heroes and pickups.
  dot(c, 0, 0, 110, '#ffe8aa');
  c.save();
  for (let i = 0; i < 12; i++) {
    c.rotate(PI / 6);
    box(c, -6, -90, 12, 23, 6, '#f5ca7b');
  }
  dot(c, 0, 0, 54, '#f5ca7b');
  for (const side of [-1, 1]) {
    dot(c, side * 19, -6, 5, '#fff1b2', 9);
    dot(c, side * 30, 7, 8, '#f0ad68', 4);
  }
  c.beginPath();
  c.arc(0, 7, 13, .4, PI - .4);
  line(c, '#fff1b2', 6);
  c.restore();

  const rand = noise(91);
  for (let i = 0; i < 1290; i++) {
    const x = (rand() - .5) * (W - 24), y = (rand() - .5) * (H - 20);
    if (Math.hypot(x, y) < 95) continue;
    const d = 1.55 + rand() * 2.75;
    dot(c, x, y, d, i % 3 ? '#ffffda70' : '#92663725', d * .7);
    if (i % 4 === 0) dot(c, x + d + 3, y - 4, 1.8, '#fffade9c');
  }
}

function meadows(c: Brush) {
  const meadow = noise(803);
  function patch(x: number, y: number, spread: number, rand = meadow) {
    for (let i = 0; i < 21; i++) {
      const px = x + (rand() * 2 - 1) * spread, py = y + (rand() * 2 - 1) * spread * .72;
      if (i % 6 === 0) bloom(c, px, py, 4 + 3 * rand(), i % 12 ? '#fffcee' : '#ffbd44');
      else {
        c.beginPath();
        c.moveTo(px - 3.5, py - 4);
        c.lineTo(px, py);
        c.lineTo(px + 4, py - 5.5);
        line(c, i % 3 ? '#429f5466' : '#edff96a8', 2.9);
      }
    }
  }
  for (const s of [-1, 1]) {
    for (const v of [-1, 1]) {
      patch(s * 278, v * 170, 49);
      patch(s * 117, v * 311, 41);
      patch(s * 231, v * 387, 48);
      patch(s * 526, v * 340, 30);
      patch(s * 696, v * 177, 32);
      patch(s * 74, v * 409, 32);
      garden(c, s * 363, v * 353, 1.1, -s * .75);
      garden(c, s * 541, v * 384, .94, s * .55, s === v);
      garden(c, s * 357, v * 89, .85, s * .9, s !== v);
      garden(c, s * 703, v * 299, 1.05, -s * .34, s === v);
      garden(c, s * 293, v * 386, .75, v * 2.23, false);
      garden(c, s * 89, v * 222, .87, -v * .38, s !== v);
      garden(c, s * 691, v * 72, .73, s * .47, false);
      garden(c, s * 186, v * 410, .92, v * .64);
      rocks(c, s * 566, v * 410, .66);
      rocks(c, s * 341, v * 369, .72);
      rocks(c, s * 357, v * 203, .64);
      rocks(c, s * 693, v * 235, .7);
      bloom(c, s * (715 + 8 * v), v * (397 + 21 * s), 8, '#fff2a1');
      bloom(c, s * 102, v * 263, 6, '#fffceb');
    }
  }
  // Let the grass tufts wander across the corners of the period.
  for (const x of [-W / 2, W / 2]) {
    for (const y of [-H / 2, H / 2]) patch(x, y, 48, noise(389));
  }
}

// Clip a pane against the perpendicular bisector between two ice crystals.
type Point = { x: number; y: number };
function cut(pane: Point[], a: Point, b: Point) {
  const nx = b.x - a.x, ny = b.y - a.y;
  const offset = ((a.x + b.x) * nx + (a.y + b.y) * ny) / 2;
  const result: Point[] = [];
  let prev = pane[pane.length - 1];
  for (const p of pane) {
    const d = p.x * nx + p.y * ny - offset;
    const last = prev.x * nx + prev.y * ny - offset;
    if ((d < 0) !== (last < 0)) {
      const w = d / (d - last);
      result.push({ x: p.x + w * (prev.x - p.x), y: p.y + w * (prev.y - p.y) });
    }
    if (d < 0) result.push(p);
    prev = p;
  }
  return result;
}

function crystal(c: Brush, x: number, y: number, r: number) {
  c.save();
  c.translate(x, y);
  c.rotate(PI / 6);
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    c.rotate(PI / 3);
    c.moveTo(0, 0);
    c.lineTo(0, r);
    c.moveTo(-r * .24, r * .74);
    c.lineTo(0, r * .53);
    c.lineTo(r * .24, r * .74);
  }
  line(c, '#0887c35e', 5.3);
  line(c, '#eeffffe3', 2.9);
  c.restore();
}

function ice(c: Brush, w: number, h: number, random: () => number) {
  // Water is clipped to the exact walkable ice rectangle. The dry bank
  // lies outside it, so the cap never cuts into the next grass period.
  box(c, -11, -9, w + 22, h + 20, 17, '#7abc4b');
  box(c, -9, -10, w + 18, h + 17, 14, '#fff2a5');
  box(c, -5, -6, w + 10, h + 10, 11, '#ffcf70');
  box(c, -2, -2, w + 4, h + 4, 8, '#d98d52');
  box(c, 0, 0, w, h, 6, fade(c, 0, h, '#039bdd', '#31d6f6', '#47e5ef', '#19bbef'));
  c.clip();
  const seeds: Point[] = [];
  for (let y = 0; y < h; y += 35) {
    for (let x = 0; x < w; x += 34) seeds.push({ x: x + 3 + random() * 26, y: y + random() * 30 });
  }
  for (const a of seeds) {
    let pane = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
    for (const b of seeds) if (a !== b) pane = cut(pane, a, b);
    if (!pane.length) continue;
    c.beginPath();
    c.moveTo(pane[0].x, pane[0].y);
    for (const p of pane) c.lineTo(p.x, p.y);
    c.closePath();
    fill(c, random() < .35 ? '#015fcb19' : '#defeff37');
    line(c, '#029ede54', 4.6);
    line(c, '#cbffffa8', 2);
  }
  // Oblique shafts of reflected light and the cast shadow under the deck.
  for (const y of [h * .29, h * .81]) {
    c.beginPath();
    c.moveTo(-10, y + 28);
    c.lineTo(w + 10, y - 26);
    line(c, '#ffffff37', 10);
    c.beginPath();
    c.moveTo(-10, y + 37);
    c.lineTo(w + 10, y - 17);
    line(c, '#ffffff52', 2);
  }
  c.fillStyle = fade(c, 0, 24, '#005cb585', '#1a78b000');
  c.fillRect(0, 0, w, 24);
  box(c, 0, 0, w, h, 6, '#ffffff00');
  line(c, '#e7ffffce', 7);
  crystal(c, w / 2, h / 2, h > 100 ? 18 : 13);
}

function terrain(c: Brush, map: Game['map']) {
  const u = unit / map.scale;
  c.translate(tileW / 2, tileH / 2);
  c.scale(tileW / W, tileH / H);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  lawn(c);
  meadows(c);

  const random = noise(257);
  for (const gap of map.gaps) {
    c.save();
    c.translate(gap.x * u, gap.y * u);
    ice(c, gap.w * u, gap.h * u, random);
    c.restore();
  }
  for (const s of [-1, 1]) {
    for (const cy of map.bridges) {
      c.save();
      c.translate(s * (map.wing + map.bank) * .5 * u, cy * u);
      c.scale((map.wing - map.bank) * u / 174, map.bridgeHalf * u / 58);
      c.translate(-120, -79);
      bridge(c);
      c.restore();
    }
  }
  for (const pad of map.pads) {
    c.save();
    c.translate(pad.x * u, pad.y * u);
    c.scale(pad.r * u / 69, pad.r * u / 69);
    c.translate(-80, -80);
    rotor(c);
    c.restore();
  }
  for (const wall of map.scenery) {
    const x = (wall.x + wall.w / 2) * u, y = (wall.y + wall.h / 2) * u;
    c.save();
    c.translate(x, y);
    // Trees stand upright, so undo depth compression above the trunk.
    const d = wall.w * u * 1.82 / 204;
    c.scale(d, d / layout.depthScale);
    c.translate(-102, -160);
    tree(c, x > 0);
    c.restore();
  }
}

function assets(r: Scene, map: Game['map']) {
  if (r.textures.has('isle:tile')) return;
  let board: HTMLCanvasElement;
  const tile = r.paint('isle:tile', tileW, tileH, c => {
    board = c.canvas;
    terrain(c, map);
  });
  // Paint one continuous sample across each join. The strips cover
  // fractional raster edges on Canvas2D without expanding the base tile.
  r.paint('isle:joinX', 2 * bleed, tileH, c => {
    const source = tile?.source ?? board;
    c.drawImage(source, tileW - bleed, 0, bleed, tileH, 0, 0, bleed, tileH);
    c.drawImage(source, 0, 0, bleed, tileH, bleed, 0, bleed, tileH);
  });
  r.paint('isle:joinY', tileW + 2 * bleed, 2 * bleed, c => {
    const source = tile?.source ?? board;
    for (const y of [0, bleed]) {
      const top = y ? 0 : tileH - bleed;
      c.drawImage(source, tileW - bleed, top, bleed, bleed, 0, y, bleed, bleed);
      c.drawImage(source, 0, top, tileW, bleed, bleed, y, tileW, bleed);
      c.drawImage(source, 0, top, bleed, bleed, tileW + bleed, y, bleed, bleed);
    }
  });
  r.paint('isle:glint', 48, 48, c => {
    c.translate(24, 24);
    c.beginPath();
    c.moveTo(0, -23);
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(3, -3, 23, 0);
      c.rotate(PI / 2);
    }
    fill(c, '#ffffff');
  });
  r.paint('isle:ripple', 128, 32, c => {
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(6, 16);
    c.lineTo(74, 6);
    c.moveTo(55, 26);
    c.lineTo(122, 16);
    line(c, '#ffffff', 4);
  });
}

function ground(r: Scene, v: Projection) {
  const { width, height, viewportWidth, viewportHeight } = v;
  const x0 = v.ox - width / 2, y0 = v.oy - height / 2;
  const left = (r.w - viewportWidth) / 2, top = (r.h - viewportHeight) / 2;
  const right = left + viewportWidth, bottom = top + viewportHeight;
  const bx = width * bleed / tileW, by = height * bleed / tileH;
  const firstX = Math.floor((left - x0) / width), firstY = Math.floor((top - y0) / height);
  for (let j = firstY; y0 + j * height < bottom; j++) {
    const y = y0 + j * height;
    for (let i = firstX; x0 + i * width < right; i++) {
      const x = x0 + i * width;
      r.image('isle:tile', x + width / 2, y + height / 2, width, height);
      if (x + bx > left) r.image('isle:joinX', x, y + height / 2, 2 * bx, height);
      if (y + by > top) r.image('isle:joinY', x + width / 2, y, width + 2 * bx, 2 * by);
    }
  }
}

export function drawIslands(r: Scene, g: Game, v: Projection) {
  const { map, globalT: t } = g;
  const { X, Y, z, zy } = v;
  assets(r, map);
  ground(r, v);
  for (const pad of map.pads) {
    const phase = (t * .88 + Math.abs(pad.y) * .25) % 1;
    const d = pad.r * (2.15 + 1.16 * phase);
    r.image('arena:base', X(pad.x), Y(pad.y), d * z, d * zy, { alpha: .60 * (1 - phase) });
  }
  const gap = map.wing - map.bank;
  for (const s of [-1, 1]) {
    for (const cy of map.bridges) {
      const x = X(s * (map.wing - gap / 2));
      const y = Y(cy + map.bridgeHalf);
      const phase = (t * .65 + cy + s * .22 + 100) % 1;
      r.image('isle:ripple', x, y + gap * zy * (.23 + phase * .18),
        gap * z * (.44 + phase * .31), gap * zy * .15, { alpha: .68 * sin(phase * PI) });
    }
  }
  for (const part of map.gaps) {
    const cx = X(part.x + part.w / 2), cy = Y(part.y + part.h / 2);
    if (Math.abs(cx - r.w / 2) > (v.viewportWidth + part.w * z) / 2 ||
        Math.abs(cy - r.h / 2) > (v.viewportHeight + part.h * zy) / 2) continue;
    for (let i = 0; i < 4; i++) {
      const a = i * 2.39 + part.x + part.y;
      const glow = Math.max(0, sin(t * 2.56 + a * 3));
      const d = gap * z * (.044 + .128 * glow);
      r.image('isle:glint', cx + part.w * z * .33 * cos(a), cy + part.h * zy * .32 * sin(a),
        d, d, { alpha: glow, rotation: .37 * sin(a + t) });
    }
  }
}
