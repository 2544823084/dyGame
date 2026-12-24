import type { Game } from './game.js';
import type { Scene } from './render.js';
import type { arenaProjection } from './projection.js';
import { railX } from './battlefield.js';

type Brush = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
type Projection = ReturnType<typeof arenaProjection>;
type Surface = 'gold' | 'moving' | 'rail';

const ink = '#223454', bronze = '#9a451e', cream = '#fffaaf';
const thickness = 64;

function ramp(c: Brush, from: number, to: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, from, 0, to);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function finish(c: Brush, fill: Paint, edge?: string, width = 3) {
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.stroke();
  }
}

function shape(c: Brush, points: number[], fill: Paint, edge?: string, width?: number) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  finish(c, fill, edge, width);
}

function band(c: Brush, x: number, y: number, w: number, h: number, r: number, fill: Paint) {
  const right = x + w, bottom = y + h;
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(right - r, y);
  c.quadraticCurveTo(right, y, right, y + r);
  c.lineTo(right, bottom - r);
  c.quadraticCurveTo(right, bottom, right - r, bottom);
  c.lineTo(x + r, bottom);
  c.quadraticCurveTo(x, bottom, x, bottom - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  finish(c, fill);
}

function mirrored(c: Brush, center: number, draw: () => void) {
  draw();
  c.save();
  c.translate(2 * center, 0);
  c.scale(-1, 1);
  draw();
  c.restore();
}

// A dark oxhide cap closes each short end. The continuous, bright gold
// surfaces on the two long sides mark where a weapon will bounce.
function cap(c: Brush, moving: boolean) {
  band(c, 0, 0, 35, 64, 12, ink);
  band(c, 5, 5, 24, 50, 8, ramp(c, 5, 55, '#6983a5', '#35527a', '#2a4167'));
  band(c, 8, 7, 17, 6, 3, '#96b5ca');
  band(c, 31, 4, 10, 56, 4, bronze);
  band(c, 33, 6, 6, 48, 3, '#ffcd44');
  shape(c, [17,19,27,30,17,42,7,30], moving ? '#3ef0e8' : '#ffbd36', ink, 3);
  shape(c, [17,22,24,30,10,30], moving ? '#cdfffb' : cream);
}

function crest(c: Brush, moving: boolean) {
  const dark = moving ? '#10587a' : '#a73f21';
  // The two bent rays meet at a single faceted inlay.
  mirrored(c, 0, () => {
    shape(c, [12,32,33,22,64,32,33,42], dark);
    shape(c, [19,32,34,27,52,32,34,37], moving ? '#75fff6' : '#ffe779');
  });
  shape(c, [0,7,35,32,0,57,-35,32], '#ffda4d', bronze, 4);
  shape(c, [-32,32,0,10,29,31,0,20], cream);
  shape(c, [0,16,22,32,0,48,-22,32], moving ? '#11ddd4' : '#ff7037', dark, 3);
  shape(c, [-19,32,0,32,0,45], moving ? '#1b9bc0' : '#df4726');
  shape(c, [0,21,4,29,13,32,4,35,0,43,-4,35,-13,32,-4,29], '#fffce2');
}

// Work in the wall's local frame. For upright walls we bake the turn into
// the sprite, so the upper highlight becomes a left-facing highlight.
function wall(c: Brush, length: number, upright: boolean, moving: boolean) {
  if (upright) {
    c.translate(0, length);
    c.rotate(-Math.PI / 2);
  }
  c.lineJoin = 'round';
  band(c, 6, 0, length - 12, 64, 7, '#934328');
  band(c, 8, 4, length - 16, 56, 6, ramp(c, 4, 60, '#fff26c', '#f99918', '#ffd239'));
  const channel = moving
    ? ramp(c, 18, 46, '#18c1ce', '#42eee1', '#0daed3')
    : ramp(c, 18, 46, '#ffb42f', '#ffca31', '#ff9a26');
  band(c, 14, 14, length - 28, 36, 5, moving ? '#17658c' : '#d56a1a');
  band(c, 16, 18, length - 32, 28, 4, channel);
  for (const y of [5, 52]) {
    band(c, 18, y, length - 36, 7, 3, y === 5 ? '#ffffb1' : '#fff078');
  }
  // A pair of specular glints across the lacquer without repeated chevrons.
  const shine = length * .26;
  shape(c, [shine,18,shine+18,18,shine+3,46,shine-15,46], '#ffffff49');
  shape(c, [shine+24,18,shine+32,18,shine+17,46,shine+9,46], '#ffffff49');
  mirrored(c, length / 2, () => cap(c, moving));
  c.translate(length / 2, 0);
  crest(c, moving);
}

function rail(c: Brush) {
  // A thin recessed guide with two jade stops shows the swept interval.
  band(c, 1, 11, 510, 10, 5, '#205779b8');
  band(c, 7, 13, 498, 4, 2, '#89fff3');
  mirrored(c, 256, () => {
    band(c, 0, 2, 13, 28, 5, '#224561');
    band(c, 3, 5, 7, 20, 3, '#70fbe5');
    shape(c, [18,16,27,5,34,5,26,16,34,27,27,27], '#2f7b89');
  });
}

function texture(r: Scene, w: number, h: number, kind: Surface) {
  if (kind === 'rail') return 'wall:rail';
  // Quantize only the source aspect ratio, never the projected collider.
  // Changing player count or zoom reuses the same small set of textures.
  const upright = h > w;
  const aspect = Math.max(w, h) / Math.min(w, h);
  const length = Math.round(aspect * 2 + 1e-8) * (thickness / 2);
  const key = 'wall:' + kind + (upright ? ':v' : ':h') + length;
  if (!r.textures.has(key)) {
    r.paint(key, upright ? thickness : length, upright ? length : thickness,
      c => wall(c, length, upright, kind === 'moving'));
  }
  return key;
}

export function drawStructures(r: Scene, g: Game, v: Projection) {
  const { map } = g;
  const { X, Y, z, zy, viewportWidth, viewportHeight } = v;
  const left = (r.w - viewportWidth) / 2, top = (r.h - viewportHeight) / 2;
  const right = left + viewportWidth, bottom = top + viewportHeight;
  // A long wall can appear on both sides of a seam in a wide viewport.
  function copies(x: number, y: number, w: number, h: number, kind: Surface) {
    const x0 = x + (Math.floor((left - w / 2 - x) / v.width) + 1) * v.width;
    const y0 = y + (Math.floor((top - h / 2 - y) / v.height) + 1) * v.height;
    if (x0 >= right + w / 2 || y0 >= bottom + h / 2) return;
    const key = texture(r, w, h, kind);
    for (let cy = y0; cy < bottom + h / 2; cy += v.height) {
      for (let cx = x0; cx < right + w / 2; cx += v.width) {
        if (kind !== 'rail') {
          const shift = Math.min(w, h) * .12;
          if (cx + shift * .5 < right + w / 2 && cy + shift < bottom + h / 2)
            r.image('wall:shadow', cx + shift * .5, cy + shift, w, h);
        }
        r.image(key, cx, cy, w, h);
      }
    }
  }
  if (!r.textures.has('wall:rail')) {
    r.paint('wall:rail', 512, 32, rail);
    r.paint('wall:shadow', 64, 64, c => band(c, 0, 0, 64, 64, 8, '#1a445e42'));
  }
  for (const m of map.movers) {
    copies(X(m.homeX + m.w / 2), Y(m.y + m.h / 2),
      (m.travel * 2 + m.w) * z, m.h * zy * .54, 'rail');
  }
  for (const s of map.structures)
    copies(X(s.x + s.w / 2), Y(s.y + s.h / 2), s.w * z, s.h * zy, 'gold');
  // Sampling the exact rail path also handles a reversal within one tick.
  const delay = g.state === 'playing' ? g.clock.lag / 60 : 0;
  for (const m of map.movers) {
    const x = delay ? railX(m, Math.max(0, g.roundT - delay)) : m.x;
    copies(X(x + m.w / 2), Y(m.y + m.h / 2), m.w * z, m.h * zy, 'moving');
  }
}
