/** Reference pose in the same coordinate system as Pixi: +X right, +Y down.
 * The order is topological, so one forward pass computes all transforms. */
export const joints = [
  'root',
  'chest',
  'head',
  'arm',
  'guard',
  'leg',
  'backLeg',
  'cape',
  'tail',
  'grip',
  'shin',
  'backShin',
] as const;
export type Joint = (typeof joints)[number];
export const parents: Record<Joint, Joint | null> = {
  root: null,
  chest: 'root',
  head: 'chest',
  arm: 'chest',
  guard: 'chest',
  leg: 'root',
  backLeg: 'root',
  cape: 'chest',
  tail: 'chest',
  grip: 'arm',
  shin: 'leg',
  backShin: 'backLeg',
};
export const pinOf = {
  head: 'head',
  arm: 'arm',
  guard: 'guard',
  leg: 'leg',
  backLeg: 'backLeg',
  shin: 'shin',
  backShin: 'backShin',
  cape: 'cape',
  tail: 'tail',
  lining: 'chest',
  body: 'chest',
} as const satisfies Record<string, Joint>;
export type Part = keyof typeof pinOf;
export interface Pin {
  x: number;
  y: number;
}
export interface Layer {
  name: string;
  /** Top left on the packed texture and dimensions in pixels. */
  left: number;
  top: number;
  w: number;
  h: number;
  /** Center in the reference pose, in original source pixels. */
  cx: number;
  cy: number;
}
export interface Character {
  id: string;
  pins: Record<Joint, Pin>;
  layers: Layer[];
}
export interface Sheet {
  version: number;
  size: number;
  width: number;
  height: number;
  characters: Character[];
}
