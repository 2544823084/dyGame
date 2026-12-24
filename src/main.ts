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

async function boot() {
  const r = new Scene(),
    g = createGame(platform),
    ui = new Interface(r, g);
  // Load the same baked pages from disk or the offline HTML.
  r.begin();
  r.rect(0, 0, r.w, r.h, '#16bcca');
  r.text('晴浪三岛', r.w / 2, 429, 46, '#fff7d0', { weight: 'bold', stroke: '#173455' });
  r.text('准备登岛…', r.w / 2, 498, 24, '#ffffff');
  r.end();
  try {
    await Promise.all([
      r.load('dolls', 'heroes.png'),
      r.load('legends', 'legends.png'),
      r.load('lagoon', 'lagoon.jpg'),
      r.load('lobby:beach', 'beach.jpg'),
    ]);
  } catch (error) {
    r.begin();
    r.text('场景加载失败，请检查资源包', r.w / 2, 445, 28);
    r.end();
    throw error;
  }
  initMascots(r);
  initArt(r);

  let hidden = false,
    last = platform.now(),
    acc = 0;
  bind(ui, (hide) => {
    hidden = hide;
    last = platform.now();
    acc = 0;
  });
  function draw(dt: number) {
    r.begin();
    ui.buttons = [];
    if (g.state === 'menu') ui.lobby(dt);
    else {
      if (!ui.panoramicResult) drawArena(r, g);
      if (g.state === 'paused') ui.pause();
      else if (g.state === 'roundover' || g.state === 'matchover') ui.result();
      else hud(ui);
    }
    r.end();
  }
  function loop(t: number) {
    const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
    last = t;
    if (!hidden) {
      if (g.hitPause > 0) g.hitPause -= dt;
      else acc += dt;
      while (acc >= 1 / 60) {
        g.update(1 / 60);
        acc -= 1 / 60;
      }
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
      muted: g.muted,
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
boot().catch((error) => console.error(error));
