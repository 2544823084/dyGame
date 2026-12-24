import type { Game, Player } from './game.js';
import type { Layout } from './input.js';
import type { Scene } from './render.js';
import { portalOpen } from './battlefield.js';
import { arenaProjection } from './projection.js';
import { wrap } from './world.js';
import { SIGHT_RADIUS } from './vision.js';
import { gold, ink, ivory, jade, panel } from './ornament.js';

const tau = 2 * Math.PI;
const bold = { weight: 'bold', stroke: ink };
const gates = [
  { key: 'signal:moon', color: '#50f6ff', base: '#093879' },
  { key: 'signal:star', color: '#ff97f1', base: '#561682' },
];
function paintSignals(r: Scene) {
  // Draw the symbols at texture resolution so they remain distinguishable
  // even when a phone displays the entire map in less than 80 CSS pixels.
  for (const [key, color] of [['wall', '#ffd368'], ['rail', '#34fff3']]) {
    r.paint('signal:' + key, 128, 32, c => {
      c.fillStyle = ink;
      c.fillRect(0, 0, 128, 32);
      c.fillStyle = color;
      c.fillRect(7, 7, 114, 18);
    });
  }
  r.paint('signal:relic', 64, 64, c => {
    c.beginPath();
    c.moveTo(32, 5);
    c.lineTo(59, 32);
    c.lineTo(32, 59);
    c.lineTo(5, 32);
    c.closePath();
    c.lineJoin = 'round';
    c.strokeStyle = '#673712';
    c.lineWidth = 10;
    c.stroke();
    c.fillStyle = '#ffde44';
    c.fill();
    c.fillStyle = ivory;
    c.fillRect(24, 24, 16, 16);
  });
  for (const [i, gate] of gates.entries()) {
    r.paint(gate.key, 96, 96, c => {
      c.beginPath();
      c.arc(48, 48, 43, 0, tau);
      c.fillStyle = gate.base;
      c.fill();
      c.strokeStyle = gate.color;
      c.lineWidth = 7;
      c.stroke();
      c.beginPath();
      if (i === 0) {
        c.arc(48, 48, 31, .2, -1.53);
        c.bezierCurveTo(29, 42, 54, 69, 78, 54);
      } else {
        c.moveTo(48, 14);
        for (let j = 1; j < 10; j++) {
          const a = tau * (j / 10 - .25), d = j % 2 ? 16 : 35;
          c.lineTo(48 + Math.cos(a) * d, 49 + Math.sin(a) * d);
        }
      }
      c.closePath();
      c.fillStyle = gate.color;
      c.fill();
    });
  }
  r.paint('signal:closed', 96, 96, c => {
    c.beginPath();
    c.arc(48, 48, 47, 0, tau);
    c.fillStyle = 'rgba(22,35,57,.67)';
    c.fill();
    c.beginPath();
    c.moveTo(19, 77);
    c.lineTo(77, 19);
    c.lineCap = 'round';
    c.strokeStyle = '#ffcf92';
    c.lineWidth = 12;
    c.stroke();
  });
  r.paint('signal:exit', 96, 96, c => {
    c.beginPath();
    c.arc(48, 48, 44, 0, tau);
    c.fillStyle = gold;
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = ink;
    c.stroke();
  });
  for (const [key, color] of [['self', '#fffdf5'], ['pin', '#ff543e']] as const) {
    r.paint('signal:' + key, 128, 128, (c) => {
      c.fillStyle = color;
      c.strokeStyle = key === 'self' ? ink : '#ffe696';
      c.lineWidth = key === 'self' ? 15 : 9;
      c.beginPath();
      c.arc(64, 64, key === 'self' ? 55 : 58, 0, tau);
      c.fill();
      c.stroke();
    });
  }
  r.paint('signal:vector', 176, 76, (c) => {
    c.beginPath();
    c.moveTo(5, 29);
    c.lineTo(114, 29);
    c.lineTo(102, 6);
    c.lineTo(170, 38);
    c.lineTo(102, 70);
    c.lineTo(114, 47);
    c.lineTo(5, 47);
    c.closePath();
    c.lineJoin = 'round';
    c.strokeStyle = ink;
    c.lineWidth = 10;
    c.stroke();
    c.strokeStyle = '#fff0b2';
    c.lineWidth = 5;
    c.stroke();
    const fill = c.createLinearGradient(0, 0, 170, 0);
    fill.addColorStop(0, '#ff4730');
    fill.addColorStop(1, '#ffb214');
    c.fillStyle = fill;
    c.fill();
  });
}

// Only the observer can light up a route. Show a closed entrance when its
// destination is outside the storm, even if the opposite trip is still safe.
function portals(r: Scene, g: Game, p: Player, mapX: (x: number) => number, mapY: (y: number) => number) {
  const { map, zone } = g;
  const near = map.portals.find(gate => g.dist(p, gate) < 6 * map.scale);
  const blocked = near && !portalOpen(map, near, zone);
  const exit = near && !blocked && !p.portalCd && p.portalLock === null ? map.portals[near.to] : null;
  if (near && exit) {
    const x = mapX(near.x), y = mapY(near.y);
    const dx = mapX(exit.x) - x, dy = mapY(exit.y) - y;
    for (let i = 2; i <= 8; i++) {
      const a = (i - .28) / 10, b = (i + .28) / 10;
      const x1 = x + a * dx, y1 = y + a * dy, x2 = x + b * dx, y2 = y + b * dy;
      r.line(x1, y1, x2, y2, 5, ink, .8);
      r.line(x1, y1, x2, y2, 3, gates[near.pair].color);
    }
  }
  for (const gate of map.portals) {
    const x = mapX(gate.x), y = mapY(gate.y);
    const d = gate === exit ? 27 : 17;
    if (gate === exit) r.image('signal:exit', x, y, 39, 39);
    r.image(gates[gate.pair].key, x, y, d, d);
    if (gate !== exit && !portalOpen(map, gate, zone)) r.image('signal:closed', x, y, d, d);
  }
  if (blocked) return '出口在圈外';
  if (p.portalCd > 0) return '传送冷却 ' + Math.ceil(p.portalCd) + ' 秒';
  if (near && p.portalLock !== null) return '请先离开门圈';
  return '';
}

// Use the playable terrain itself for orientation. The detection radius
// wraps around both axes, just like the full-size battlefield.
export function signals(r: Scene, g: Game, p: Player, buttons: Layout) {
  const v = arenaProjection(r, g);
  const cx = v.X(p.x), cy = v.Y(p.y);
  const mx = r.left + 123, my = r.top + 208;
  const scale = 170 / g.map.width;
  const mapX = (x: number) => mx + wrap(x, g.map.width) * scale;
  const mapY = (y: number) => my + wrap(y, g.map.height) * scale;
  paintSignals(r);
  panel(r, mx, my - 14, 200, 163, 'dark', .94);
  r.image('isle:tile', mx, my, 170, g.map.height * scale);
  // Show public geometry and possible spawn sites only. A remote pickup
  // mustn't reveal that another fighter has just visited a flank.
  for (const walls of [g.map.structures, g.map.movers]) {
    const key = walls === g.map.movers ? 'signal:rail' : 'signal:wall';
    for (const w of walls) {
      r.image(key, mapX(w.x + w.w / 2), mapY(w.y + w.h / 2),
        Math.max(w.w, w.h) * scale, Math.max(5, Math.min(w.w, w.h) * scale),
        { rotation: w.h > w.w ? Math.PI / 2 : 0 });
    }
  }
  for (const [x, y] of g.map.itemSpawns)
    r.image('signal:relic', mapX(x), mapY(y), 11, 11);
  // The storm can be entirely outside the camera.
  // Clip its boundary to the map, leaving all terrain visible underneath.
  if (g.zone?.shrinking) {
    const radius = g.zone.radius * scale;
    const steps = Math.max(16, Math.ceil(tau * radius / 6));
    for (let i = 0; i < steps; i++) {
      const a = i * tau / steps, b = (i + 1) * tau / steps;
      const x = radius * Math.cos(a), y = radius * Math.sin(a);
      const endX = radius * Math.cos(b), endY = radius * Math.sin(b);
      if (Math.max(Math.abs(x), Math.abs(endX)) > g.map.width * scale / 2 ||
          Math.max(Math.abs(y), Math.abs(endY)) > g.map.height * scale / 2) continue;
      r.line(mx + x, my + y, mx + endX, my + endY, 3, '#fc384d');
    }
  }
  for (let i = 0; i < 20; i++) {
    const a = i * tau / 20;
    const x = mapX(p.x + Math.cos(a) * SIGHT_RADIUS);
    const y = mapY(p.y + Math.sin(a) * SIGHT_RADIUS);
    r.image('signal:self', x, y, 3.3, 3.3);
  }
  const notice = portals(r, g, p, mapX, mapY);
  r.text(notice || '侦察 ' + SIGHT_RADIUS + ' 米', mx, my - 74, 20, notice ? gold : jade, bold);
  r.image('signal:self', mapX(p.x), mapY(p.y), 13, 13);

  const alerts = g.throwAlerts(p);
  if (!alerts.length) return;
  const controls = r.touch && g.players[0].alive
    ? [buttons.main, buttons.joy, buttons.skill, buttons.melee, buttons.dodge]
    : [];
  if (r.touch && g.players[0].alive) {
    if (p.charge) controls.push(buttons.cancel);
    else if (g.getPickup(p)) controls.push(buttons.pick);
    if (p.artifact) controls.push(buttons.artifact);
    if (p.detain !== null) controls.push(buttons.drop);
  }
  // Leave the actions, timers and minimap usable. Place nearer throws
  // first so several pins on the same bearing can still be distinguished.
  // A thrower can come into range before the alert expires. Never draw
  // the large pin over a face, or use a hidden fighter for placement.
  const bodies = g.players.filter(q => g.visible(p, q)).map(q => ({ x: v.X(q.x), y: v.Y(q.y) }));
  const coversBody = (x: number, y: number, pad: number) =>
    bodies.some(b => Math.abs(b.x - x) < 65 + pad && y > b.y - 124 - pad && y < b.y + 65 + pad);
  const marks: { x: number; y: number }[] = [];
  for (const a of alerts.sort((a, b) => g.dist(a, p) - g.dist(b, p))) {
    const alpha = Math.min(1, a.life * 4);
    const tx = mapX(a.x), ty = mapY(a.y);
    r.image('signal:vector', tx, ty, 18, 10, { rotation: Math.atan2(a.dy, a.dx), anchorX: 0, alpha });
    r.image('signal:pin', tx, ty, 11, 11, { alpha });

    // Preserve bearing to the thrower on the screen edge. The arrow itself
    // points along the weapon's velocity, which can be completely different.
    const dx = v.X(a.x) - cx, dy = v.Y(a.y) - cy;
    const rotation = Math.atan2(a.dy * v.zy, a.dx * v.z);
    const xRoom = dx < 0 ? cx - r.left : r.right - cx;
    const yRoom = dy < 0 ? cy - r.top - 65 : r.bottom - cy - (r.touch ? 0 : 68);
    let k = Math.min(1, (xRoom - 100) / (Math.abs(dx) || 1), (yRoom - 100) / (Math.abs(dy) || 1));
    if (cx + dx * k < mx + 172 && cy + dy * k < my + 138) {
      // Intersect with the corner of the minimap, keeping the bearing
      // accurate instead of adding an unrelated warning dot to the grid.
      k = Math.max((mx + 173 - cx) / dx, (my + 139 - cy) / dy);
    }
    const bx = cx + dx * k, by = cy + dy * k;
    let x = bx, y = by;
    const horizontal = Math.abs(dx) / xRoom > Math.abs(dy) / yRoom;
    // Only move a marker if the original spot is covered. The minimap remains exact.
    place: for (const shift of [0, -152, 152, -228, 228, -315, 315]) {
      for (const inward of [0, .14, .28, .42]) {
        const px = bx - dx * k * inward + (horizontal ? 0 : shift);
        const py = by - dy * k * inward + (horizontal ? shift : 0);
        if (px < r.left + 99 || px > r.right - 99 || py < r.top + 165 ||
            py > r.bottom - (r.touch ? 100 : 168) ||
            (px < mx + 172 && py < my + 138)) continue;
        if (coversBody(px, py, 78)) continue;
        if (controls.some(b => Math.hypot(px - b.x, py - b.y) < b.r + 93)) continue;
        if (marks.some(m => Math.hypot(px - m.x, py - m.y) < 123)) continue;
        x = px;
        y = py;
        break place;
      }
    }
    marks.push({ x, y });
    if ((x !== bx || y !== by) && !coversBody(bx, by, 4)) {
      r.line(bx, by, x, y, 2, '#ffca87', .7 * alpha);
      r.image('signal:pin', bx, by, 10, 10, { alpha });
    }
    const w = 81 + 8 * Math.sin(10 * g.globalT);
    const id = a.owner + 1, d = Math.round(g.dist(p, a));
    r.image('signal:vector', x, y, w, 36, { rotation, anchorX: 0, alpha });
    r.image('signal:pin', x, y, 43, 43, { alpha });
    r.text(id, x, y - 1, 23, ivory, { weight: 'bold', alpha });
    const ly = y + (Math.sin(rotation) < -.25 ? 42 : -42);
    panel(r, x, ly + 1, 126, 32, 'dark', .92 * alpha);
    r.text('投掷 · ' + d + ' 米', x, ly, 19, gold, { ...bold, alpha });
  }
}
