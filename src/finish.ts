import type { Game } from './game.js';
import type { Finish } from './combat-clock.js';
import type { arenaProjection } from './projection.js';
import type { Scene } from './render.js';
import { inSight } from './vision.js';

const limit = (n: number) => Math.max(0, Math.min(1, n));

// Cache a single texture for each caption. Scaling this sprite instead of
// changing a font size avoids rasterizing text on every frame of the punch.
function caption(r: Scene, text: string, x: number, y: number, u: number, final: boolean) {
  const key = 'finish:' + text;
  r.paint(key, 600, 160, (c) => {
    c.translate(300, 80);
    c.lineJoin = 'round';
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      c.translate(text.length <= 3 ? 95 : 170, 0);
      for (const row of [0, 1]) {
        c.beginPath();
        c.moveTo(-24, -14 + row * 36);
        c.lineTo(103 - row * 32, -38 + row * 46);
        c.lineTo(75 - row * 32, -5 + row * 38);
        c.lineTo(-27, 8 + row * 31);
        c.closePath();
        c.lineWidth = 10;
        c.strokeStyle = '#143252';
        c.stroke();
        c.fillStyle = row ? '#ff6446' : '#ffdd36';
        c.fill();
      }
      c.restore();
    }
    c.font = 'bold 90px sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.strokeStyle = '#143252';
    c.lineWidth = 24;
    c.strokeText(text, 0, 5);
    c.strokeText(text, 0, -4);
    c.lineWidth = 6;
    c.strokeStyle = '#fffbeb';
    c.strokeText(text, 0, -4);
    const gold = c.createLinearGradient(0, -36, 0, 28);
    gold.addColorStop(0, '#fffbc4');
    gold.addColorStop(.48, '#ffe63c');
    gold.addColorStop(1, '#ff9824');
    c.fillStyle = gold;
    c.fillText(text, 0, -4);
  });
  const pop = Math.sin(Math.PI * limit(u * 3.5));
  const scale = (final ? .64 : .51) * (.66 + .34 * limit(u * 8) + .14 * pop);
  r.image(key, x, y + 14 - u * 30, 600 * scale, 160 * scale, {
    rotation: -.07, alpha: limit((1 - u) * 4),
  });
}

// A cosmetic snapshot flies away from the witnessed point of impact. No
// tracking the eliminated player, changing collisions or moving the camera.
export function drawFinish(r: Scene, g: Game, view: ReturnType<typeof arenaProjection>, f: Finish) {
  const u = limit(f.elapsed / f.duration), out = 1 - (1 - u) ** 3;
  const alpha = limit((1 - u) * 2), k = view.spriteScale;
  for (const q of f.targets) {
    if (!inSight(g.players[0], q, g.map)) continue;
    const x = view.X(q.x), y = view.Y(q.y);
    const d = (95 + 159 * out) * k;
    r.image('arena:shock', x, y, d, d, { rotation: q.angle + u * .65, alpha: (1 - u) ** 1.5 });
    const dx = Math.cos(q.angle), dy = Math.sin(q.angle) * view.zy / view.z;
    const travel = (f.final ? 134 : 94) * k * (2 - u) * u;
    const lift = (f.final ? 79 : 60) * k * 4 * u * (1 - u);
    const size = (112 + 14 * Math.sin(5 * u) - 63 * u * u) * k;
    r.image('mascot' + q.char, x + dx * travel, y + dy * travel - lift, size, size, {
      rotation: (dx < 0 ? -1 : 1) * (u * 1.35 + u * u * 2.1), flipX: q.dir < 0, alpha,
    });
    const flash = limit(1 - u * 2.8);
    r.image('arena:flare', x, y, d * 1.4, d * .5, {
      rotation: Math.atan2(dy, dx), add: true, alpha: flash,
    });
  }
  const title = f.targets.length > 1 ? '连斩！' : f.targets[0].recall ? '回马一枪！'
    : f.final ? '一击定胜！' : '击败！';
  caption(r, title, r.w / 2, r.top + 164, u, f.final);
}
