import type { Point } from './game-types.js';

export interface Knockout extends Point {
  char: number;
  angle: number;
  dir: number;
  recall: boolean;
}
export interface Finish {
  targets: Knockout[];
  final: boolean;
  elapsed: number;
  duration: number;
}

const tick = 1 / 60;
// Align the speed ramp to its own 120 Hz timeline so a slower display and
// a faster one integrate the same amount of game time between two inputs.
const rampStep = tick / 2;
const rampStart = (elapsed: number) => Math.floor((elapsed + 1e-9) / rampStep) * rampStep;

// Simulation remains fixed at 60 Hz. Holds and the speed ramp consume
// real seconds, even if a frame contains both a collision and spare time.
export class CombatClock {
  private accumulator = 0;
  private snapped = true;
  hitPause = 0;
  finish: Finish | null = null;
  get lag() {
    return this.snapped ? 0 : 1 - this.accumulator / tick;
  }
  get speed() {
    if (this.hitPause > 0) return 0;
    if (!this.finish) return 1;
    const { elapsed, duration, final } = this.finish;
    const u = Math.max(0, (rampStart(elapsed) / duration - .28) / .72);
    const rate = final ? .22 : .36;
    return rate + (1 - rate) * u * u * (3 - 2 * u);
  }

  hold(seconds: number) {
    this.hitPause = Math.max(this.hitPause, seconds);
    this.snapped = true;
  }
  knockout(targets: Knockout[], final: boolean) {
    this.finish = { targets, final, elapsed: 0, duration: final ? .62 : .34 };
    this.hold(.045);
  }
  // A new deliberate action takes priority over the rest of a mid-round flourish.
  interrupt() {
    if (this.finish && !this.finish.final) {
      this.finish = null;
      this.hitPause = 0;
    }
  }
  reset() {
    this.accumulator = this.hitPause = 0;
    this.finish = null;
    this.snapped = true;
  }
  private animate(dt: number) {
    if (this.finish && (this.finish.elapsed += dt) >= this.finish.duration - 1e-9) this.finish = null;
  }
  // An explicit simulation step (e.g. a replay test) has no wall-clock debt.
  direct(dt: number) {
    this.accumulator = 0;
    this.snapped = true;
    this.hitPause = Math.max(0, this.hitPause - dt);
    this.animate(dt);
  }
  advance(dt: number, simulate: (step: number) => void) {
    // Cap catch-up after a stalled frame. Consume only the paused fraction,
    // and check for new impact holds after each simulation tick.
    let left = Math.min(dt, .1);
    while (left > 1e-9) {
      if (this.hitPause > 0) {
        const hold = Math.min(left, this.hitPause);
        this.hitPause -= hold;
        left -= hold;
        continue;
      }
      const rate = this.speed;
      let slice = Math.min(left, (tick - this.accumulator) / rate);
      if (this.finish) {
        const { elapsed, duration } = this.finish;
        const next = Math.min(duration, rampStart(elapsed) + rampStep);
        slice = Math.min(slice, next - elapsed);
      }
      left -= slice;
      this.animate(slice);
      this.accumulator += slice * rate;
      if (this.accumulator >= tick - 1e-9) {
        this.accumulator = 0;
        this.snapped = false;
        simulate(tick);
      }
    }
  }
}
