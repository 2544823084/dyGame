import type { Scene } from './render.js';

type Paint = string | CanvasGradient;
type Brush = CanvasRenderingContext2D;

// Small local texture library. Paths are rasterized on first use, then batched by Pixi.
const TAU = Math.PI * 2;
const INK = '#173455';
const GOLD = '#ffe248';
const WHITE = '#fffdf5';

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

function gleam(c: Brush, x: number, y: number, radius: number) {
  circle(c, x, y, radius, WHITE);
  circle(c, x + radius * 1.9, y - radius * 0.7, radius * 0.42, WHITE);
}

// Keep the same 3:2 canvas and grip as the combat animation. Broad bands
// and end caps keep the four silhouettes legible at full-map scale.
export function weapon(c: Brush, i: number) {
  c.translate(96, 64);
  c.lineJoin = c.lineCap = 'round';
  if (i === 1) {
    circle(c, 0, 0, 43, null, INK, 30);
    circle(c, 0, 0, 43, null, '#ff8b29', 18);
    circle(c, 0, -4, 43, null, GOLD, 11);
    circle(c, 0, 0, 49, null, WHITE, 4, 3.5, 4.5);
    for (let j = 0; j < 4; j++) {
      c.rotate(Math.PI / 2);
      poly(c, [0,-60,15,-44,0,-29,-15,-44], '#ff5264', INK, 5);
      circle(c, -2, -47, 4, '#ffc7a6');
    }
    return;
  }
  const end = i === 2 ? 32 : 70;
  poly(c, [-70,0,end,0], null, INK, 27);
  poly(c, [-70,0,end,0], null, ['#ff5248', '', '#1889ee', '#9957ed'][i], 15);
  poly(c, [-65,-5,end,-5], null, '#ffffff', 3);
  for (const d of i === 2 ? [-1] : [-1, 1]) {
    c.save();
    c.scale(d, 1);
    if (i === 3) {
      poly(c, [29,0,56,-23,86,-13,91,0,86,13,56,23], GOLD, INK, 7);
      poly(c, [39,2,88,2,80,11,55,18], '#ffaa20');
      poly(c, [45,0,61,-14,77,0,61,14], '#9957ed', INK, 4);
    } else {
      poly(c, [48,-16,82,-16,87,-10,87,10,82,16,48,16], GOLD, INK, 7);
      poly(c, [52,5,83,5,81,12,52,12], '#ff9c23');
      poly(c, [54,-10,77,-10], null, WHITE, 4);
      poly(c, [60,-13,60,12], null, INK, 4);
    }
    c.restore();
  }
  if (i === 2) {
    poly(c, [15,0,30,-25,43,-22,68,-33,56,-13,92,0,56,13,68,33,43,22,30,25], WHITE, INK, 7);
    poly(c, [23,0,80,0,49,11,57,24,39,16,31,20], '#45d3ff');
    circle(c, 33, 0, 11, GOLD, INK, 5);
  }
}

function relic(c: Brush, i: number) {
  c.translate(64, 64);
  c.rotate(0.35);
  c.lineJoin = c.lineCap = 'round';
  if (i === 0) {
    poly(c, [-12,-54,12,-54,10,-24,-10,-24], GOLD, INK, 6);
    circle(c, 0, -22, 24, '#bf76ff', INK, 7);
    circle(c, 0, 20, 36, '#8842d1', INK, 7);
    circle(c, -3, 14, 29, '#bc67f8');
    poly(c, [-19,-5,19,-5], null, INK, 16);
    poly(c, [-19,-5,19,-5], null, GOLD, 8);
    gleam(c, -13, 11, 7);
    gleam(c, -8, -30, 6);
  } else if (i === 1) {
    poly(c, [0,52,0,10], null, INK, 22);
    poly(c, [0,52,0,10], null, GOLD, 10);
    poly(c, [0,28,-38,-6,-44,-31,-31,-46,-12,-51,0,-39,12,-51,31,-46,44,-31,38,-6],
      '#22c9a0', INK, 7);
    for (const end of [-28,0,28]) poly(c, [0,18,end,-26], null, '#a6ffe3', 5);
    circle(c, 0, 26, 10, GOLD, INK, 5);
  } else {
    circle(c, 0, 0, 52, GOLD, INK, 8);
    circle(c, 0, 0, 37, '#4ed5ff', INK, 6);
    poly(c, [-29,-9,-9,-29,9,-29,-29,9], WHITE);
    poly(c, [-21,21,21,-21], null, WHITE, 6);
  }
}

function sigil(c: Brush) {
  c.translate(128, 128);
  c.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    circle(c, 0, 0, 108, null, '#ffffff', 10, 0.23, 1.32);
    poly(c, [84,0,106,-13,126,0,106,13], '#ffffff');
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
  r.paint('arena:cast', 128, 128, (c) => {
    c.fillStyle = ramp(c.createRadialGradient(64,64,13,64,64,64), [
      'rgba(32,45,54,.4)', 'rgba(32,45,54,.37)', 'rgba(32,45,54,.29)', 'rgba(32,45,54,0)',
    ]);
    c.fillRect(0, 0, 128, 128);
  });
  r.paint('arena:shadow', 96, 96, (c) => {
    circle(c, 48, 48, 47, 'rgba(21,54,81,.24)');
  });
  r.paint('arena:base', 128, 128, (c) => {
    circle(c, 64, 64, 56, null, '#ffffff', 10);
  });
  r.paint('arena:player', 128, 128, (c) => {
    circle(c, 64, 64, 54, 'rgba(255,213,47,.42)', INK, 18);
    circle(c, 64, 64, 54, null, GOLD, 10);
  });
  for (const mine of [true, false]) {
    r.paint(mine ? 'arena:you' : 'arena:foe', 208, 72, (c) => {
      c.lineCap = 'round';
      poly(c, [36,36,185,36], null, INK, 36);
      circle(c, 36, 36, 35, INK);
      circle(c, 36, 36, 28, mine ? GOLD : WHITE);
    });
  }
  r.paint('arena:burst', 160, 160, (c) => {
    const points = [];
    for (let i = 0; i < 20; i++) {
      const a = TAU * i / 20, radius = i % 2 ? 46 : i % 4 ? 68 : 78;
      points.push(80 + radius * Math.cos(a), 80 + radius * Math.sin(a));
    }
    c.lineJoin = 'round';
    poly(c, points, GOLD, '#ff723d', 4);
  });
  r.paint('arena:sigil', 256, 256, sigil);
  r.paint('arena:spark', 72, 72, (c: Brush) => {
    poly(c, [0, 36, 30, 30, 36, 0, 42, 30, 72, 36, 42, 42, 36, 72, 30, 42], '#ffffff');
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
    c.lineJoin = 'round';
    poly(c, [6,6,58,32,6,58,16,32], GOLD, INK, 8);
    poly(c, [17,17,42,31,20,29], WHITE);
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
  r.paint('arena:target', 256, 256, (c) => {
    circle(c, 128, 128, 120, 'rgba(144,63,229,.32)', '#7e41bf', 10);
    for (let i = 0; i < 12; i++) {
      const a = TAU * i / 12;
      circle(c, 128, 128, 117, null, '#fffcbb', 6, a, a + 0.32);
    }
  });
  r.paint('arena:lightning', 128, 384, (c: Brush) => {
    c.lineJoin = 'round';
    poly(c, [58,6,116,6,66,134,119,127,27,375,47,197,8,211], '#fff695', '#7132c8', 11);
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
    circle(c, 256, 256, 200, null, '#ff4966', 9);
    for (let j = 0; j < 48; j++)
      circle(c, 256, 256, 200, null, '#fff9c6', 5, (j * TAU) / 48, (j * TAU) / 48 + 0.09);
  });
  for (let i = 0; i < 4; i++) r.paint('arena:weapon' + i, 256, 128, (c) => {
    c.scale(256 / 192, 1);
    weapon(c, i);
  });
  for (let i = 0; i < 3; i++) r.paint('arena:relic' + i, 128, 128, (c: Brush) => relic(c, i));
  for (const a of [70, 100, 120, 140, 150]) r.paint('arena:arc' + a, 320, 320, (c: Brush) => arc(c, a));
}
