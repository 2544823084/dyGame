import layout from './lagoon.json';
import type { Game } from './game.js';
import type { arenaProjection } from './projection.js';
import type { Scene } from './render.js';

type Projection = ReturnType<typeof arenaProjection>;
type Brush = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const { sin, cos, PI } = Math;
const tau = 2 * PI;

function fill(c: Brush, color: Paint) {
  c.fillStyle = color;
  c.fill();
}

function line(c: Brush, color: Paint, weight: number) {
  c.strokeStyle = color;
  c.lineWidth = weight;
  c.stroke();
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
      alpha: 0.33,
    });
    r.image('isle:ring', x + 8 * sin(t * 0.7), v.oy - (r.touch ? 217 : side * 217) + 6 * cos(t * 2),
      60 * s, 52 * s, { rotation: t * 0.16 + side });
  }
  for (let i = 0; i < 44; i++) {
    const x = 14 + (i * 359) % (r.w - 28), y = 12 + (i * 137) % (r.h - 24);
    if (Math.abs(x - v.ox) < v.width / 2 + 12 && Math.abs(y - v.oy - 16) < v.height / 2 + 26) continue;
    const d = 12 + 9 * sin(3 * t + i);
    r.image('arena:spark', x + 5 * sin(t + i), y, d, d, { alpha: d * 0.04 });
  }
}

// The painted margins extend into open water. On very wide devices and
// narrow tablets, mirror the sea past the edge without stretching the board.
export function drawIslands(r: Scene, g: Game, v: Projection) {
  const { ox, oy, X, Y, z, zy } = v;
  const w = v.width * layout.cameraWidth / layout.width;
  const h = w * layout.cameraHeight / layout.cameraWidth;
  for (const dx of [0, -1, 1]) {
    const cx = ox + w * dx;
    if (cx - w / 2 > r.w || cx + w / 2 < 0) continue;
    for (const dy of [0, -1, 1]) {
      const cy = oy + h * dy;
      if (cy - h / 2 > r.h || cy + h / 2 < 0) continue;
      r.image('lagoon', cx, cy, w, h, { flipX: dx !== 0, flipY: dy !== 0 });
    }
  }
  r.paint('isle:fish', 144, 80, fish);
  r.paint('isle:ring', 96, 96, floatRing);
  r.paint('isle:ripple', 128, 64, (c) => {
    c.lineCap = 'round';
    c.beginPath();
    c.arc(64, -21, 79, .28 * PI, .72 * PI);
    line(c, '#deffff', 6);
  });
  sea(r, g.globalT, v);

  // The board is lit offline. Dynamic ripples, reflected glints and pad
  // pulses share its projection and only need a few transparent sprites.
  for (const pad of g.map.pads) {
    const phase = (g.globalT * 0.88 + Math.abs(pad.y) * .25) % 1;
    const d = pad.r * (2.15 + 1.16 * phase);
    r.image('arena:base', X(pad.x), Y(pad.y), d * z, d * zy, { alpha: 0.60 * (1 - phase) });
  }
  const gap = g.map.wing - g.map.height / 2;
  for (const s of [-1, 1]) {
    for (const cy of g.map.bridges) {
      const x = X(s * (g.map.wing - gap / 2));
      const y = Y(cy + g.map.bridgeHalf);
      const phase = (g.globalT * .65 + cy + s * .22 + 100) % 1;
      r.image('isle:ripple', x, y + gap * zy * (.46 + phase * .23),
        gap * z * (.45 + phase * .50), gap * zy * (.20 + phase * .27),
        { alpha: .46 * Math.sin(phase * PI) });
    }
  }
}
