import { platform } from './platform.js';
import { rigStats } from './actors.js';
import { Scene } from './render.js';
import { shaderStats } from './shaders.js';
import { createGame, type GameMode } from './game.js';
import { drawArena } from './arena.js';
import { initMascots } from './mascots.js';
import { initArt } from './ornament.js';
import { Interface } from './interface.js';
import { bind, controls } from './input.js';
import { hud } from './hud.js';

function boot() {
  const r = new Scene(),
    g = createGame(platform),
    ui = new Interface(r, g);
  // Portraits, terrain and interface art are drawn locally, with no image fetches.
  initMascots(r);
  initArt(r);

  let hidden = false,
    last = platform.now();
  bind(ui, (hide) => {
    hidden = hide;
    last = platform.now();
  });
  function draw(dt: number) {
    r.begin();
    ui.buttons = [];
    if (g.state === 'menu') ui.lobby(dt);
    else {
      if (!ui.panoramicResult) drawArena(r, g);
      if (g.state === 'paused') ui.pause();
      else if (g.state === 'roundover' || g.state === 'matchover') {
        if (!g.clock.finish) ui.result();
      } else hud(ui);
    }
    r.end();
  }
  function loop(t: number) {
    const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
    last = t;
    if (!hidden) {
      g.frame(dt);
      draw(dt);
    }
    platform.frame(loop);
  }
  draw(0);
  // Host-neutral inspection surface for repeatable browser and mini-host tests.
  const api = {
    rig: () => rigStats(g),
    shaders: () => shaderStats(r),
    renderer: r.gpu ? 'webgl' : 'canvas',
    platform: platform.name,
    snapshot: () => ({
      ...g.snapshot(),
      sheet: ui.sheet,
      selected: g.selected,
      playerCount: g.playerCount,
      gameMode: g.gameMode,
      leftHand: g.leftHand,
      joystickMode: g.joystickMode,
      muted: g.muted,
      vibration: g.vibration,
      reducedShake: g.reducedShake,
      timeScale: g.clock.speed,
      wins: g.wins,
    }),
    buttons: () => ui.buttons.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })),
    controls: () => controls(r, g),
    viewport: () => ({
      width: r.w,
      height: r.h,
      scale: r.scale,
      offsetX: r.offsetX,
      offsetY: r.offsetY,
      sideways: r.sideways,
    }),
    start(count: number, mode: GameMode, char: number) {
      ui.open('');
      g.start(count, mode, char);
      draw(0);
    },
    step(seconds: number) {
      g.step(seconds);
      draw(0);
    },
  };
  Object.assign(globalThis, { __fengshen: api });
  platform.frame(loop);
}
boot();
