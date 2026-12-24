import type { Actor } from './pose.js';
import type { Scene } from './render.js';
import { joints, type Joint } from './rig-format.js';

// Each group of four has a prelit Cycles atlas (art/heroes.py).
// Each small part is cropped out of a 256 px square at 4/3 px per rig unit.
const parts = {
  cape: [0, 0, 256, 128],
  body: [0, 128, 116, 128],
  boot: [124, 132, 64, 66],
  fist: [188, 132, 56, 64],
  arm: [128, 200, 112, 48],
} as const;
type Part = keyof typeof parts;

export function initMascots(r: Scene) {
  registerPage(r, 'dolls', 0);
  registerPage(r, 'legends', 4);
}

function registerPage(r: Scene, page: string, first: number) {
  const atlas = r.textures.get(page);
  if (atlas?.w !== 2048 || atlas.h !== 1024) throw Error('神将公仔图集尺寸不匹配');
  for (let slot = 0; slot < 4; slot++) {
    const id = first + slot, x = slot * 256;
    r.region('mascot' + id, page, slot * 384, 0, 384, 384);
    r.region('cheer' + id, page, x, 384, 256, 256);
    r.region('face' + id, page, x + 1024, 384, 256, 256);
    r.region('attack' + id, page, x + 1024, 640, 256, 256);
    for (const key of Object.keys(parts) as Part[]) {
      const [dx, dy, w, h] = parts[key];
      r.region('hero:' + key + id, page, x + dx, 640 + dy, w, h);
    }
  }
}

// Retarget the original animation to shorter limbs. The active glove follows
// the exact grip joint used by Actor.mount, including mirrored attack poses.
export function drawMascot(
  r: Scene, pose: Actor, id: number, x: number, y: number, size: number, dir: number,
  alpha = 1, tint = 0xffffff, add = false,
) {
  const scale = size / 192;
  const bone = (name: Joint) => pose.world[joints.indexOf(name)];
  const root = bone('root'), chest = bone('chest'), guard = bone('guard');
  const { name } = pose.inspect();
  const attacking = name === 'charge' || name === 'throw' || name === 'melee' || name === 'parry';

  function part(key: Part, dx: number, dy: number, angle: number, mirror = false, depth = 1) {
    const [, , w, h] = parts[key];
    const unit = .75 * scale * depth;
    r.image('hero:' + key + id, x + dx * dir * scale, y + dy * scale, w * unit, h * unit, {
      rotation: angle * dir, flipX: (dir < 0) !== mirror, alpha, tint, add,
    });
  }
  function sleeve(side: number, handX: number, handY: number) {
    const sx = root.x + 18 * side, sy = root.y + 36;
    const dx = handX - sx, dy = handY - sy;
    const w = Math.hypot(dx, dy);
    if (w < 16) return;
    // In the padded 84-unit tile, the actual sleeve spans 46 units.
    r.image('hero:arm' + id, x + dir * (sx + dx / 2) * scale, y + (sy + dy / 2) * scale,
      (w + 12) * scale * 84 / 46, 36 * scale, { rotation: Math.atan2(dy, dir * dx), alpha, tint, add });
  }

  // Swing the cape from the collar and bring the leading foot forward.
  const cloak = (id === 0 ? bone('tail') : bone('cape')).angle;
  part('cape', root.x - 22 * Math.sin(cloak), root.y + 26 + 22 * Math.cos(cloak), cloak);
  for (const back of [true, false]) {
    const leg = bone(back ? 'backLeg' : 'leg'), shin = bone(back ? 'backShin' : 'shin');
    const lift = Math.abs(shin.sin);
    part('boot', root.x + (back ? -21 : 21) - 48 * leg.sin,
      root.y + 67 - 18 * lift - 12 * (1 - leg.cos), shin.angle, back, 1 - leg.sin * .26);
  }
  const leftX = guard.x - 30 * guard.sin - 32, leftY = guard.y + 36 * guard.cos;
  sleeve(-1, leftX, leftY);
  sleeve(1, pose.grip.x, pose.grip.y);
  part('body', root.x - 12 * chest.sin, root.y + 48, chest.angle * .6);
  part('fist', leftX, leftY, guard.angle, true);
  // The second head pose turns toward the throw. Nezha's nearer grip needs
  // a little extra clearance to keep the ring away from the eyes.
  const hx = root.x + 30 * chest.sin - (id === 1 ? 12 : 6);
  const hy = root.y - 29 - (id === 1 ? 3 : 0);
  r.image((attacking ? 'attack' : 'face') + id, x + hx * dir * scale, y + hy * scale, size, size, {
    rotation: bone('head').angle * dir, flipX: dir < 0, alpha, tint, add,
  });
  part('fist', pose.grip.x, pose.grip.y, pose.grip.angle, false, name === 'throw' ? 1.18 : 1);
}
