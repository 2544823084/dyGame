import { joints, type Joint } from './rig-format.js';
// Key poses in seconds, source pixels and degrees. Facing right, positive Y up.
// Root carries body weight. Chest rotates about the waist. Legs counterbalance
// the torso. Secondary overlap is keyed independently for scarf and wings.
type Pose = [
  time: number,
  x: number,
  y: number,
  chest: number,
  head: number,
  arm: number,
  guard: number,
  leg: number,
  backLeg: number,
  cape: number,
  tail: number,
  weapon?: number,
  shin?: number,
  backShin?: number,
];
// Two leading translation channels followed by one local turn per joint.
// Convert the authored coordinates to screen coordinates only once.
export interface Key {
  time: number;
  channels: Float64Array;
}
export interface Clip {
  frames: Key[];
  duration: number;
  loop: boolean;
}
const rad = -Math.PI / 180;
function clip(...poses: Pose[]): Clip {
  const frames = poses.map(
    ([time, x, y, chest, head, arm, guard, leg, backLeg, cape, tail, grip = 0, shin, backShin], i) => {
      if (i === 0 ? time !== 0 : time <= poses[i - 1][0]) throw Error('关键帧时间必须从 0 开始并递增');
      const angles: Record<Joint, number> = {
        root: 0,
        chest,
        head,
        arm,
        guard,
        leg,
        backLeg,
        cape,
        tail,
        grip,
        shin: shin ?? Math.round(-leg * 0.48),
        backShin: backShin ?? Math.round(-backLeg * 0.48),
      };
      const channels = new Float64Array([x, -y, ...joints.map((j) => angles[j] * rad)]);
      return { time, channels };
    },
  );
  return { frames, duration: frames[frames.length - 1].time, loop: false };
}
function cycle(...poses: Pose[]): Clip {
  const motion = clip(...poses);
  motion.loop = true;
  return motion;
}
const rest: Pose = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const settle = (t: number): Pose => {
  const p: Pose = [...rest];
  p[0] = t;
  return p;
};
export const animations = {
  idle: cycle(
    rest,
    [0.38, 0, 1, 1.1, -1.7, 2, -2, -1, 1, 4, -3],
    [0.78, 0, 2.5, 1.4, 1, 6, -5, -2, 2, 1, -1],
    [1.15, 0, 1.6, 0.5, 2, 4, -3, -1, 1, -4, 4],
    [1.57, 0, -0.8, -1, 0, -2, 1, 1, -1, -1, 2],
    settle(1.9),
  ),
  run: cycle(
    [0, 0, -3, -7, 4, 20, -19, -20, 25, -7, 9, 0, -22, -14],
    [0.095, 1, 5, -4, 3, 0, 1, 2, 9, 6, -4, 0, -31, -1],
    [0.19, 0, -3, -6, 3, -19, 17, 19, -20, -3, 2, 0, -7, -12],
    [0.285, -1, 5, -4, 4, -2, 1, 8, -7, 7, -6, 0, 0, -28],
    [0.38, 0, -3, -7, 4, 20, -19, -20, 25, -7, 9, 0, -22, -14],
  ),
  charge: cycle(
    [0, -3, -4, 6, -5, 31, 13, 3, -5, -9, 6, 7],
    [0.25, -4, -6, 8, -8, 39, 10, 4, -7, -4, 2, 10],
    [0.51, -3, -5, 7, -7, 36, 11, 3, -5, 6, -6, 9],
    [0.7, -3, -4, 6, -5, 31, 13, 3, -5, -9, 6, 7],
  ),
  throw: clip(
    [0, -3, -6, 8, -8, 39, 16, 4, -6, -5, 5],
    [0.085, 10, 3, -13, 6, -20, -27, -6, -12, 18, -11],
    [0.16, 11, 0, -11, 4, -25, -30, 0, -15, 12, -6],
    [0.25, 4, -4, -4, 2, -9, -10, 3, -7, 4, 2],
    settle(0.36),
  ),
  recall: clip(
    [0, 5, 0, -5, 2, -8, -7, 4, 0, 2, -4],
    [0.1, 7, 1, -9, 7, 15, -15, 0, -6, 7, -10],
    [0.205, -4, -3, 5, -4, 54, 8, 3, -2, -12, 11, 24],
    settle(0.34),
  ),
  melee: clip(
    [0, -4, -3, 7, -4, 50, 12, 6, -4, -9, 7, 12],
    [0.08, 2, 4, 2, -4, 43, -11, 0, -9, 7, -2, 14],
    [0.14, 9, -2, -12, 4, -31, -24, 6, -14, 16, -8, -9],
    [0.21, 6, -4, -9, 6, -19, -15, 3, -7, 7, -4, -5],
    settle(0.3),
  ),
  dodge: clip(
    rest,
    [0.045, -4, -9, 5, -4, 19, 10, 14, -11, -13, 9],
    [0.115, 6, 4, -16, 6, -21, -27, -18, -26, 12, -9],
    [0.165, 4, -7, -6, 3, -7, -12, 6, -5, 3, -3],
    settle(0.2),
  ),
  skill: clip(
    [0, 0, -6, -5, 7, -10, 7, 6, -7, -12, 9],
    [0.11, 0, -10, -6, -2, -16, 15, 8, -10, -20, 16],
    [0.24, 0, 14, 5, 6, 61, -49, -16, 16, 25, -22, 8],
    [0.38, 0, 9, 4, 0, 49, -35, -8, 8, 15, -12, 4],
    [0.5, 0, -6, -3, -4, 4, -5, 4, -5, -5, 7],
    settle(0.62),
  ),
  hit: clip(
    rest,
    [0.058, -9, 4, 11, 10, 27, -13, 8, 10, -14, 14],
    [0.13, -5, -3, 7, 4, 12, -8, 5, -1, -11, 7],
    settle(0.255),
  ),
  parry: clip(
    [0, 3, 0, -5, 4, 11, -11, 0, -5, 7, -7],
    [0.052, -4, -5, 5, -7, 44, 12, 8, -4, -14, 16, 32],
    [0.147, -2, -3, 3, -5, 27, 2, 4, -2, 4, -7, 28],
    settle(0.26),
  ),
};

export type Motion = keyof typeof animations;
export interface Cue {
  name: Motion;
  time: number;
}
