import { platform } from './platform.js';
import { initCharacters, rigStats } from './actors.js';
import { Scene } from './render.js';
import { shaderStats } from './shaders.js';
import { createGame, type GameMode } from './game.js';
import { drawArena } from './arena.js';
import { initArt, gold } from './ornament.js';
import { Interface } from './interface.js';
import { bind, controls } from './input.js';
import { hud } from './hud.js';

async function boot() {
  const r = new Scene(),
    g = createGame(platform),
    ui = new Interface(r, g);
  const jpeg = ['hero0', 'hero1', 'hero2', 'hero3', 'floor', 'sky'];
  const png = [
    'title',
    'slogan',
    'start',
    'seal1',
    'seal2',
    'victory',
    'loss',
    'name0',
    'name1',
    'name2',
    'name3',
    'heroes',
  ];
  let ready = 0,
    loading = true;
  function loadScreen() {
    if (!loading) return;
    r.begin();
    r.text('一 掷 封 神', r.w / 2, 392, 55, gold, { serif: true, weight: 'bold' });
    r.rect(r.w / 2 - 210, 479, 420, 3, '#3a4c4e');
    r.rect(r.w / 2 - 210, 479, (420 * ready) / (jpeg.length + png.length), 3, gold);
    r.text('神兵归位中', r.w / 2, 530, 24, '#cadae0');
    r.end();
    platform.frame(loadScreen);
  }
  loadScreen();
  try {
    await Promise.all(
      [...jpeg, ...png].map(async (key) => {
        await r.load(key, key + (jpeg.includes(key) ? '.jpg' : '.png'));
        ready++;
      }),
    );
    initCharacters(r);
    initArt(r);
  } catch (error) {
    r.begin();
    r.text(String(error), r.w / 2, 430, 30, gold);
    r.text('请检查资源目录并重新启动游戏', r.w / 2, 498, 24);
    r.end();
    throw error;
  } finally {
    loading = false;
  }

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
      if (g.state !== 'matchover' || r.right - r.left < 1460) drawArena(r, g);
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
boot().catch((error) => {
  console.error(error);
});
