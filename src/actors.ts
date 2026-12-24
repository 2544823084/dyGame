import sheet from '../rig/characters.json';
import type { Game, Player } from './game.js';
import type { Scene } from './render.js';
import { Actor, combatCue } from './pose.js';
import { compileSheet } from './skeleton.js';
import type { Cue } from './motions.js';

export const models = compileSheet(sheet);
const regions = models.reduce((count, model) => count + model.layers.length, 0);
export function initCharacters(r: Scene) {
  const page = r.textures.get('heroes');
  if (!page || page.w !== sheet.width || page.h !== sheet.height) throw Error('角色图集尺寸不匹配');
  for (const actor of models)
    for (const part of actor.layers) {
      r.region(part.key, 'heroes', part.left, part.top, part.w, part.h);
    }
}
const active = new WeakMap<Player, Actor>();
const previews: Actor[] = [];
export function samplePlayer(g: Game, p: Player) {
  let actor = active.get(p);
  if (!actor) active.set(p, (actor = new Actor(models[g.CHARS[p.char].rig], p.char)));
  const cue = combatCue(g, p), lag = g.clock.lag / 60;
  cue.time = Math.max(0, cue.time - lag);
  return actor.play(cue, g.globalT - lag);
}
export function rigStats(g: Game) {
  return {
    regions,
    preview: previews[g.selected]?.inspect(),
    players: g.players.map((p) => g.visible(g.players[g.observerId], p) ? active.get(p)?.inspect() : null),
  };
}

// Slow the short combat clips for the illustrated character guide.
const reel: [Cue['name'], number, number][] = [
  ['run', 1.14, 1],
  ['charge', 1.4, 1],
  ['throw', 0.9, 0.4],
  ['recall', 0.85, 0.4],
  ['melee', 0.75, 0.4],
  ['dodge', 0.6, 1 / 3],
  ['parry', 0.65, 0.4],
  ['hit', 0.6, 0.425],
  ['skill', 1.24, 0.5],
  ['idle', 1.9, 1],
];
const duration = reel.reduce((sum, clip) => sum + clip[1], 0);
export function previewPose(g: Game, start: number | null) {
  let name: Cue['name'] = 'idle',
    time = g.globalT;
  if (start !== null) {
    let phase = (g.globalT - start) % duration;
    for (const [motion, length, rate] of reel) {
      if (phase < length) {
        name = motion;
        time = phase * rate;
        break;
      }
      phase -= length;
    }
  }
  const actor = (previews[g.selected] ??= new Actor(models[g.CHARS[g.selected].rig], g.selected));
  actor.play({ name, time }, g.globalT);
  return { actor, name, time };
}
