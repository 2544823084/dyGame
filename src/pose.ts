import { isIce } from './battlefield.js';
import type { Game, Player } from './game.js';
import type { Scene } from './render.js';
import { Skeleton, type Model } from './skeleton.js';
import { animations, type Cue, type Motion } from './motions.js';
export const motionNames: Record<Motion, string> = {
  idle: '待机',
  run: '奔跑',
  charge: '蓄力',
  throw: '投掷',
  recall: '召回',
  melee: '近战',
  dodge: '闪避',
  skill: '神技',
  hit: '受击',
  parry: '弹反',
};
export function combatCue(g: Game, p: Player): Cue {
  const { action, events } = p;
  const elapsed = (event: keyof Player['events']) => g.roundT - events[event];
  if (elapsed('hurt') < animations.hit.duration) return { name: 'hit', time: elapsed('hurt') };
  if (elapsed('deflect') < animations.parry.duration)
    return { name: 'parry', time: elapsed('deflect') };
  if (action)
    return {
      name: action.type,
      time: (action.t / action.duration) * animations[action.type].duration,
    };
  if (p.charge) return { name: 'charge', time: p.charge.t };
  const event = events.recall > events.throw ? 'recall' : 'throw';
  if (events[event] >= events.skill && elapsed(event) < animations[event].duration)
    return { name: event, time: elapsed(event) };
  if (elapsed('skill') < animations.skill.duration) return { name: 'skill', time: elapsed('skill') };
  // Coasting after releasing the stick keeps both feet planted.
  const coasting = !p.moveX && !p.moveY && isIce(g.map, p);
  const running = !coasting && Math.hypot(p.vx, p.vy) > .8;
  return { name: running ? 'run' : 'idle', time: g.globalT + .176 * p.id };
}

// Move the balance point out from the hand so the shorter heroes can see over their weapons.
const grips = [
  { offset: 17, a: -0.22, size: 64 },
  { offset: 16, a: 0, size: 61 },
  { offset: 20, a: -0.28, size: 72 },
  { offset: 10, a: -1, size: 62 },
  { offset: 19, a: -0.36, size: 78 },
  { offset: 16, a: -0.42, size: 74 },
  { offset: 21, a: -0.4, size: 80 },
  { offset: 14, a: -0.95, size: 76 },
];

/** One mutable pose per player. Mirroring is deferred to the draw call so
 * an afterimage or clone uses exactly the same pose and clock as its owner. */
export class Actor extends Skeleton {
  constructor(
    model: Model,
    private readonly hero: number,
  ) {
    super(model);
  }

  draw(
    r: Pick<Scene, 'image'>,
    x: number,
    y: number,
    size: number,
    dir: number,
    alpha = 1,
    tint = 0xffffff,
    add = false,
  ) {
    const ratio = size / this.model.size;
    for (const layer of this.model.layers) {
      const bone = this.world[layer.joint];
      const cx = bone.x + bone.cos * layer.dx - bone.sin * layer.dy;
      const cy = bone.y + bone.sin * layer.dx + bone.cos * layer.dy;
      r.image(layer.key, x + dir * cx * ratio, y + cy * ratio, layer.w * ratio, layer.h * ratio, {
        flipX: dir < 0,
        rotation: dir * bone.angle,
        alpha,
        tint,
        add,
      });
    }
  }

  mount(cx: number, cy: number, size: number, dir: number, sweep?: number, scale = size / 112) {
    const settings = grips[this.hero],
      hand = this.grip;
    const rotation = sweep ?? (dir < 0 ? Math.PI : 0) + dir * (settings.a + hand.angle);
    const along = (sweep === undefined ? settings.offset : 12) * scale;
    return {
      x: cx + (dir * hand.x * size) / this.model.size + along * Math.cos(rotation),
      y: cy + (hand.y * size) / this.model.size + along * Math.sin(rotation),
      width: scale * (sweep === undefined ? settings.size : 97),
      rotation,
    };
  }
}
