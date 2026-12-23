/** Independent 2D cutout animation. No canvas, global timer or display objects.
 * Positions and angles are local to the fighter until the renderer mirrors it. */
import {
  joints,
  parents,
  pinOf,
  type Character,
  type Joint,
  type Layer,
  type Part,
  type Sheet,
} from './rig-format.js';
import { animations, type Clip, type Cue, type Motion } from './motions.js';

interface Link {
  parent: number;
  dx: number;
  dy: number;
}
interface Piece extends Layer {
  key: string;
  joint: number;
  dx: number;
  dy: number;
}
export interface Model {
  id: string;
  size: number;
  links: Link[];
  layers: Piece[];
}

function compile(character: Character, sheet: Sheet): Model {
  const { id, pins } = character;
  // Artist-facing coordinates are absolute. Convert them to joint-local
  // offsets once, and keep attachment order independent of traversal order.
  const links = joints.map((key, index) => {
    const parent = parents[key];
    const previous = parent === null ? -1 : joints.indexOf(parent);
    const origin = parent === null ? { x: sheet.size / 2, y: sheet.size / 2 } : pins[parent];
    const pin = pins[key];
    if (
      !pin ||
      ![pin.x, pin.y].every(Number.isFinite) ||
      previous >= index ||
      (index > 0 && previous < 0)
    ) {
      throw Error('关节坐标或层级无效 ' + id + '/' + key);
    }
    return { parent: previous, dx: pin.x - origin.x, dy: pin.y - origin.y };
  });
  const seen = new Set<string>();
  const layers = character.layers.map((layer) => {
    const { name, left, top, w, h, cx, cy } = layer;
    if (
      !Object.prototype.hasOwnProperty.call(pinOf, name) ||
      seen.has(name) ||
      ![left, top, w, h].every(Number.isInteger) ||
      !Number.isFinite(cx) ||
      !Number.isFinite(cy) ||
      left < 0 ||
      top < 0 ||
      w <= 0 ||
      h <= 0 ||
      left + w > sheet.width ||
      top + h > sheet.height
    ) {
      throw Error('图层数据无效 ' + id + '/' + name);
    }
    seen.add(name);
    const key = pinOf[name as Part],
      pivot = pins[key];
    return {
      ...layer,
      key: id + '/' + name,
      joint: joints.indexOf(key),
      dx: cx - pivot.x,
      dy: cy - pivot.y,
    };
  });
  if (seen.size !== Object.keys(pinOf).length) throw Error('图层不完整 ' + id);
  return { id, size: sheet.size, links, layers };
}
export function compileSheet(sheet: Sheet): Model[] {
  if (
    sheet.version !== 1 ||
    ![sheet.size, sheet.width, sheet.height].every((n) => Number.isInteger(n) && n > 0) ||
    !sheet.characters.length ||
    new Set(sheet.characters.map((c) => c.id)).size !== sheet.characters.length
  )
    throw Error('图集版本、尺寸或角色标识无效');
  return sheet.characters.map((c) => compile(c, sheet));
}

// Rotation channels take the shorter arc. Translation channels are linear.
export function interpolate(index: number, a: number, b: number, weight: number) {
  let delta = b - a;
  if (index >= 2 && Math.abs(delta) > Math.PI) delta = Math.atan2(Math.sin(delta), Math.cos(delta));
  return a + delta * weight;
}
function sample(clip: Clip, elapsed: number, out: Float64Array) {
  const { frames, duration, loop } = clip;
  const time = loop ? elapsed % duration : Math.min(elapsed, duration);
  // Actions have 5-6 frames. One search serves all channels, including knees.
  let end = 1;
  while (end < frames.length - 1 && frames[end].time < time) end++;
  const a = frames[end - 1],
    b = frames[end];
  const t = (time - a.time) / (b.time - a.time);
  for (let i = 0; i < out.length; i++) out[i] = interpolate(i, a.channels[i], b.channels[i], t);
}

interface Transform {
  x: number;
  y: number;
  angle: number;
  cos: number;
  sin: number;
}
const makeTransform = (): Transform => ({ x: 0, y: 0, angle: 0, cos: 1, sin: 0 });
const gripIndex = joints.indexOf('grip');
export class Skeleton {
  readonly world = joints.map(makeTransform);
  readonly grip = this.world[gripIndex];
  private readonly local = new Float64Array(2 + joints.length);
  private readonly from = new Float64Array(this.local.length);
  private lastClock = -1;
  private remaining = 0;
  private duration = 0;
  private current?: Motion;
  private elapsed = 0;

  constructor(readonly model: Model) {
    this.place();
  }

  play(cue: Cue, clock: number) {
    if (!Number.isFinite(clock) || !Number.isFinite(cue.time)) throw Error('动作时钟无效');
    const { name } = cue,
      time = Math.max(0, cue.time);
    if (clock === this.lastClock && name === this.current && time === this.elapsed) return this;
    const clip = animations[name];
    const restart = this.current === undefined || clock < this.lastClock;
    if (restart) this.remaining = 0;
    else if (name !== this.current) {
      // Capture the displayed pose, including an interrupted blend. A new
      // attack can cancel a run or a hit without snapping back to neutral.
      this.from.set(this.local);
      this.duration = this.remaining = clip.loop ? 0.065 : 0.032;
    }
    const delta = Math.max(0, clock - this.lastClock);
    this.remaining = Math.max(0, this.remaining - delta);
    this.lastClock = clock;
    this.current = name;
    this.elapsed = time;
    sample(clip, time, this.local);
    if (this.remaining > 0) {
      const t = 1 - this.remaining / this.duration;
      for (let i = 0; i < this.local.length; i++)
        this.local[i] = interpolate(i, this.from[i], this.local[i], t);
    }
    this.place();
    return this;
  }

  private place() {
    const { links } = this.model;
    for (let i = 0; i < links.length; i++) {
      const { dx, dy, parent } = links[i],
        target = this.world[i];
      const rotation = this.local[2 + i];
      if (parent < 0) {
        target.x = dx + this.local[0];
        target.y = dy + this.local[1];
        target.angle = rotation;
      } else {
        const p = this.world[parent];
        target.x = p.x + p.cos * dx - p.sin * dy;
        target.y = p.y + p.sin * dx + p.cos * dy;
        target.angle = p.angle + rotation;
      }
      target.cos = Math.cos(target.angle);
      target.sin = Math.sin(target.angle);
    }
  }

  inspect() {
    return {
      hero: this.model.id,
      name: this.current,
      time: this.elapsed,
      bones: this.world.length,
      x: this.grip.x,
      y: this.grip.y,
      rotation: this.grip.angle,
    };
  }
}
