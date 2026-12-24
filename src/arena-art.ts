import type { Scene } from './render.js';
import type { Actor } from './pose.js';
import type { Charge, Game } from './game.js';

type Paint = string | CanvasGradient;
type Brush = CanvasRenderingContext2D;

// Small local texture library. Paths are rasterized on first use, then batched by Pixi.
const TAU = Math.PI * 2;
const INK = '#173455';
const GOLD = '#ffe248';
const WHITE = '#fffdf5';
export const combatTints = [
  0xffa22c, 0xff5167, 0x229bff, 0xab65fb,
  0x48c590, 0xff6598, 0x43ccf1, 0xed7736,
];

const chargeColors = {
  cancel: '#ff6c6a', start: '#a7c7dc', fading: '#ff854e', full: '#ffe44e', build: '#5bfff1',
};

// The weapon, the overhead gauge and the touch button all read the same
// charge window. A late throw retains a portion of its range.
export function chargeMeter(g: Game, charge: Charge) {
  const { t, cancel } = charge;
  const { minCharge, fullCharge, fullEnd } = g.C;
  const fading = t > fullEnd;
  const full = !cancel && !fading && t >= fullCharge;
  const amount = fading ? g.chargeInfo(t).range / g.chargeInfo(fullCharge).range
    : Math.min(1, t / fullCharge);
  const color = cancel ? chargeColors.cancel : t < minCharge ? chargeColors.start
    : fading ? chargeColors.fading : full ? chargeColors.full : chargeColors.build;
  const pulse = full && !g.reducedShake ? Math.max(0, 1 - (t - fullCharge) / .28) : 0;
  return { full, fading, amount, color, pulse };
}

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

// All weapons use the same 3:2 frame. The grip sits to the left of centre
// and the tip points along +X, including when the hand swings through a parry.
export function weapon(c: Brush, i: number) {
  c.translate(96, 64);
  c.lineJoin = c.lineCap = 'round';
  if (i === 4) return jadeWhip(c);
  if (i === 5) return foxFan(c);
  if (i === 6) return dragonHalberd(c);
  if (i === 7) return ironCudgel(c);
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

function jadeWhip(c: Brush) {
  // The whip is a rigid, tapering baton made of joined golden sections.
  poly(c, [-72,1,-87,29,-77,25,-65,40,-59,7], '#ff645c', INK, 6);
  poly(c, [-69,0,-18,0], null, INK, 29);
  poly(c, [-69,0,-18,0], null, '#16af8a', 16);
  circle(c, -72, 0, 14, GOLD, INK, 6);
  poly(c, [-21,-19,64,-12,90,0,64,12,-21,19],
    ramp(c.createLinearGradient(0,-14,0,14), [WHITE,GOLD,'#fc9819']), INK, 8);
  for (let j = 0; j < 4; j++) {
    const x = 2 + j * 19, h = 15 - j * 1.55;
    poly(c, [x,-h,x+5,0,x,h], null, '#96512e', 5);
  }
  poly(c, [-20,-37,3,0,-20,37,-40,0], GOLD, INK, 7);
  poly(c, [-20,-21,-8,0,-20,21,-32,0], '#0aa87e', INK, 4);
  gleam(c, -23, -6, 4);
}

function foxFan(c: Brush) {
  poly(c, [-67,0,-10,0], null, INK, 25);
  poly(c, [-67,0,-10,0], null, GOLD, 13);
  circle(c, -67, 0, 11, '#f64786', INK, 5);
  const silk = ramp(c.createLinearGradient(-12,0,83,0), ['#a1226e','#ff5184','#ffb2c8']);
  poly(c, [-34,0,26,-57,46,-47,62,-58,71,-34,84,-24,80,0,
    84,24,71,34,62,58,46,47,26,57], silk, INK, 8);
  for (const s of [-1, 1]) {
    poly(c, [-27,0,28,53*s], null, GOLD, 7);
    poly(c, [-25,0,62,54*s], null, '#ffcbcd', 4);
    poly(c, [-18,0,80,22*s], null, '#b52163', 4);
  }
  // Two fox ears and a heart-shaped white face on the outer silk.
  poly(c, [18,0,41,-28,64,-35,57,-11,63,0,57,11,64,35,41,28], WHITE, '#c82265', 4);
  for (const s of [-1, 1]) poly(c, [45,18*s,39,10*s], null, INK, 5);
  circle(c, 30, 0, 4, INK);
  circle(c, -24, 0, 14, GOLD, INK, 7);
  circle(c, -24, 0, 6, '#e02767');
}

function dragonHalberd(c: Brush) {
  poly(c, [-82,0,39,0], null, INK, 27);
  poly(c, [-82,0,39,0], null, '#198abf', 14);
  poly(c, [-80,-4,29,-4], null, '#95f8ff', 4);
  poly(c, [-92,0,-69,-17,-59,0,-69,17], '#80eaff', INK, 6);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(1, side);
    poly(c, [0,0,13,-34,37,-46,70,-46,45,-26,34,-17,34,0], '#47cef7', INK, 7);
    poly(c, [10,-9,20,-30,39,-42,58,-42,25,-25], WHITE);
    c.restore();
  }
  poly(c, [14,0,48,-21,92,0,48,21], WHITE, INK, 7);
  poly(c, [21,0,82,0,48,16], '#38c6ff');
  poly(c, [6,0,25,-22,44,0,25,22], '#45edff', INK, 6);
  poly(c, [12,0,37,0,25,16], '#1566bc');
  gleam(c, 23, -5, 4);
}

function ironCudgel(c: Brush) {
  poly(c, [-68,0,68,0], null, INK, 32);
  poly(c, [-68,0,68,0], null, '#f46b21', 21);
  for (let x = -33; x < 34; x += 20) poly(c, [x,-9,x+7,9], null, '#922e25', 6);
  const iron = ramp(c.createLinearGradient(0,-25,0,24), ['#bce2e6','#667492','#28314b']);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    poly(c, [37,-17,50,-25,78,-25,90,-13,90,13,78,25,50,25,37,17], iron, INK, 7);
    poly(c, [48,-23,48,23], null, '#ffb526', 9);
    poly(c, [58,-18,77,-18], null, WHITE, 4);
    circle(c, 70, 0, 10, '#ff9921', INK, 5);
    circle(c, 68, -2, 4, '#fff3ac');
    c.restore();
  }
}

// The grip and the weapon share one animated joint, even during a mirrored swing.
export function heldWeapon(
  r: Scene, pose: Actor, id: number, x: number, y: number, size: number, dir: number,
  { sweep, alpha = 1, flight = 0, scale = size / 112 }: {
    sweep?: number; alpha?: number; flight?: number; scale?: number;
  } = {},
) {
  const mount = pose.mount(x, y, size, dir, sweep, scale);
  const { x: wx, y: wy, rotation, width } = mount;
  const w = width * (1 - flight * .45);
  r.image('arena:weapon' + id, wx + flight * 62, wy - flight * 85, w, w * 2 / 3, {
    rotation: rotation + flight * TAU, alpha: alpha * (1 - flight * flight),
  });
  if (!flight && alpha === 1) {
    const k = size / 192;
    r.image('hero:fist' + id, x + dir * pose.grip.x * k, y + pose.grip.y * k, 50 * k, 50 * k, {
      rotation: pose.grip.angle * dir, flipX: dir < 0,
    });
  }
  const tip = width * (id === 1 ? 0 : id === 5 ? .34 : .46);
  return { x: wx + Math.cos(rotation) * tip, y: wy + Math.sin(rotation) * tip };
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

function bagua(c: Brush) {
  c.translate(128, 128);
  c.lineJoin = 'round';
  const rim = [];
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * TAU / 8;
    rim.push(121 * Math.cos(a), 121 * Math.sin(a));
  }
  poly(c, rim, 'rgba(0,208,148,.23)', '#137b64', 12);
  poly(c, rim, 'rgba(0,0,0,0)', '#feffac', 6);
  circle(c, 0, 0, 69, null, '#bcffdb', 5);
  // The three lines of each trigram read from the centre outwards.
  for (const trigram of [7, 6, 5, 4, 0, 1, 2, 3]) {
    poly(c, [-32,-104,32,-104,22,-75,-22,-75], '#139574');
    c.fillStyle = '#fffcad';
    for (let i = 0; i < 3; i++) {
      const y = -82 - 10 * i;
      if (trigram & (1 << i)) c.fillRect(-21, y, 42, 6);
      else {
        c.fillRect(-21, y, 16, 6);
        c.fillRect(5, y, 16, 6);
      }
    }
    c.rotate(TAU / 8);
  }
}

function snowflake(c: Brush) {
  c.translate(48, 48);
  c.lineJoin = c.lineCap = 'round';
  for (const [color, width] of [['#1684d3', 16], [WHITE, 8]] as const) {
    for (let i = 0; i < 6; i++) {
      c.rotate(TAU / 6);
      poly(c, [0,0,0,-39], null, color, width);
      poly(c, [-12,-28,0,-18,12,-28], null, color, width);
    }
  }
  circle(c, 0, 0, 7, '#64eaff');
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
  r.paint('arena:shadow', 96, 96, (c) => {
    circle(c, 48, 48, 47, 'rgba(21,54,81,.24)');
  });
  r.paint('arena:base', 128, 128, (c) => {
    circle(c, 64, 64, 56, null, '#ffffff', 10);
  });
  r.paint('arena:charged', 128, 128, c => {
    c.translate(64, 64);
    circle(c, 0, 0, 47, null, '#ff9f26', 9);
    circle(c, 0, 0, 47, null, '#fff19c', 5);
    for (let i = 0; i < 4; i++) {
      poly(c, [0,31,5,47,0,63,-5,47], WHITE);
      c.rotate(TAU / 4);
    }
  });
  r.paint('arena:release', 128, 96, c => {
    // Leave the trajectory clear between the two wind strokes.
    for (const side of [-1, 1]) {
      c.save();
      c.translate(0, 48);
      c.scale(1, side);
      c.beginPath();
      c.moveTo(3, 42);
      c.quadraticCurveTo(55, 15, 126, 27);
      c.quadraticCurveTo(46, 27, 3, 42);
      c.fillStyle = '#fff9cb';
      c.fill();
      poly(c, [30,47,58,36,90,36], '#ffc431');
      c.restore();
    }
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
  // Batch eight outlined dashes into a single sprite on long straight runs.
  for (const color of Object.values(chargeColors)) {
    r.paint('arena:guide' + color, 288, 16, (c) => {
      for (let x = 0; x < 288; x += 36) {
        c.fillStyle = INK;
        c.fillRect(x, 1, 24, 14);
        c.fillStyle = color;
        c.fillRect(x + 2, 4, 20, 8);
      }
    });
  }
  r.paint('arena:aim-tip', 72, 72, (c) => {
    circle(c, 36, 36, 32, INK, WHITE, 4);
  });
  r.paint('arena:shock', 256, 256, (c) => {
    c.translate(128, 128);
    circle(c, 0, 0, 89, null, '#ff942c', 9);
    circle(c, 0, 0, 86, null, '#fffbb4', 5);
    for (let i = 0; i < 12; i++) {
      const tip = i % 2 ? 109 : 127;
      poly(c, [53,0,83,-9,tip,0,86,9], '#ffb82e');
      poly(c, [53,0,83,-6,tip-4,0,85,4], WHITE);
      c.rotate(TAU / 12);
    }
  });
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
  // Tapered skate tracks and little ice chips trail the actual slide direction.
  r.paint('arena:skid', 192, 72, c => {
    const line = ramp(c.createLinearGradient(0,0,188,0),
      ['rgba(208,255,255,0)', '#bbfaff', '#ffffff']);
    for (const y of [19, 53]) {
      poly(c, [1,y,178,y-4,190,y,178,y+5], line);
      poly(c, [64,y+3,185,y+6,180,y+9], '#159eca88');
    }
  });
  r.paint('arena:chip', 32, 40, c => {
    c.lineJoin = 'round';
    poly(c, [3,24,14,3,29,14,22,36], '#d3fcff', '#4fb7f3', 3);
    poly(c, [3,24,14,3,15,16], WHITE);
  });
  r.paint('arena:bagua', 256, 256, bagua);
  r.paint('arena:snow', 96, 96, snowflake);
  r.paint('arena:foxfire', 64, 64, (c) => {
    c.lineJoin = 'round';
    poly(c, [13,37,33,4,35,25,52,15,51,40], '#ff72b8', '#bb347f', 6);
    circle(c, 32, 40, 20, '#ff72b8', '#bb347f', 6);
    poly(c, [16,40,31,20,34,35,47,25,47,40], '#ff72b8');
    poly(c, [21,44,36,25,43,44], WHITE);
    circle(c, 32, 44, 11, WHITE);
  });
  r.paint('arena:dust', 64, 64, (c) => {
    c.lineJoin = 'round';
    circle(c, 20, 42, 17, '#ffe0a7');
    circle(c, 39, 40, 14, '#ffbc6f');
    poly(c, [8,24,23,8,38,19,31,35,14,37], '#bc612f', '#7e421d', 5);
    poly(c, [9,24,23,9,38,19,25,19], '#ffb251');
    circle(c, 52, 14, 8, '#a9502a');
  });
  for (let i = 0; i < combatTints.length; i++) r.paint('arena:weapon' + i, 256, 128, (c) => {
    c.scale(256 / 192, 1);
    weapon(c, i);
  });
  for (let i = 0; i < 3; i++) r.paint('arena:relic' + i, 128, 128, (c: Brush) => relic(c, i));
  for (const a of [70, 100, 120, 140, 150]) r.paint('arena:arc' + a, 320, 320, (c: Brush) => arc(c, a));
}
