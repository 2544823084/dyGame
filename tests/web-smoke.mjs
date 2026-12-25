// 对构建产物执行真实浏览器输入。静态路由只读 dist/web，不依赖外网或开发服务器。
import assert from 'node:assert/strict';
import { resolve, sep } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve('dist/web');
const origin = 'http://fengshen.test';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
});

async function run(touch) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 960, height: 500 };
  const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch });
  page.setDefaultTimeout(10000);
  const failures = [];
  page.on('pageerror', (e) => failures.push(e.stack));
  page.on('console', (m) => {
    if (m.type() === 'error') failures.push(m.text());
  });
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    const path = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (url.origin === origin && path.startsWith(root + sep)) {
      try {
        return await route.fulfill({ path });
      } catch {}
    }
    failures.push(url.href);
    await route.abort();
  });

  // 反算指针坐标，包括竖屏设备上旋转了 90 度的场景。
  function screen(v, pos) {
    const x = v.offsetX + pos.x * v.scale,
      y = v.offsetY + pos.y * v.scale;
    const { width, height } = page.viewportSize();
    const point = v.sideways ? { x: width - y, y: x } : { x, y };
    assert.ok(point.x > 0 && point.x < width && point.y > 0 && point.y < height);
    return point;
  }
  async function click(id) {
    // 一次输入可切换界面，等待下一帧注册目标按钮，避免慢速 GPU 上点到旧界面。
    const handle = await page.waitForFunction((id) => {
      const game = window.__fengshen;
      const b = game.buttons().find((it) => it.id === id);
      return b && { pos: b, v: game.viewport() };
    }, id);
    const { pos, v } = await handle.jsonValue();
    await handle.dispose();
    const { x, y } = screen(v, pos);
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  }
  const snapshot = () => page.evaluate(() => window.__fengshen.snapshot());
  const shaders = () => page.evaluate(() => window.__fengshen.shaders());
  // 在实际松手事件内读出投掷结果。等到下一帧时，两把神兵可能已经相撞落地。
  async function checkThrow(release) {
    await page.evaluate(() => {
      window.throwAtRelease = () => {
        window.releasedWeapon = window.__fengshen.snapshot().weapons[0].state;
      };
      window.addEventListener('pointerup', window.throwAtRelease);
    });
    await release();
    const state = await page.evaluate(() => {
      window.removeEventListener('pointerup', window.throwAtRelease);
      return window.releasedWeapon;
    });
    assert.equal(state, 'out');
  }
  // 一次推进全部逻辑帧，仅在最后刷新一次画面。
  const step = (seconds) =>
    page.evaluate((seconds) => {
      window.__fengshen.step(seconds);
      return window.__fengshen.snapshot();
    }, seconds);

  try {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.goto(origin + '/index.html');
    await page.waitForFunction(() => !!window.__fengshen);
    const boot = await page.evaluate(() => {
      const g = window.__fengshen;
      return [g.platform, g.renderer, g.viewport().sideways, g.snapshot().state];
    });
    assert.deepEqual(boot, ['web', 'webgl', touch, 'menu']);
    assert.ok((await shaders()).title > 0, '选将标题应实际执行流金滤镜');
    await click('detail');
    await click('reel');
    // 在同一个浏览器任务中推进演示，避免真实动画帧插入两个采样点。
    const gallery = await page.evaluate(() => {
      const game = window.__fengshen;
      return [0.1, 0.1, 0.13, 1.15].map((dt) => {
        game.step(dt);
        return game.rig().preview;
      });
    });
    assert.deepEqual(
      gallery.map((p) => p.name),
      ['run', 'run', 'run', 'charge'],
    );
    for (const p of gallery) {
      assert.equal(p.bones, 12);
      assert.ok([p.time, p.x, p.y].every(Number.isFinite));
    }
    const [first, second, third] = gallery;
    assert.ok(first.time < second.time && second.time < third.time);
    assert.ok(
      [second, third].some((p) => Math.hypot(p.x - first.x, p.y - first.y) > 0.001),
      '奔跑时武器挂点应随手臂移动',
    );
    await click('nextHero');
    assert.equal((await snapshot()).selected, 1);
    await click('prevHero');
    assert.equal((await snapshot()).selected, 0);
    await click('reel');
    await step(0.2);
    assert.equal(await page.evaluate(() => window.__fengshen.rig().preview.name), 'idle');
    await click('done');
    await click('switchGroup');
    await step(0.3);
    assert.equal((await snapshot()).selected, 4);
    await click('hero7');
    await click('detail');
    await step(0.2);
    assert.equal((await snapshot()).selected, 7);
    await click('nextHero');
    assert.equal((await snapshot()).selected, 0);
    await click('prevHero');
    assert.equal((await snapshot()).selected, 7);
    await click('done');
    await step(0.3);
    // A small portrait in the opposite group is a direct shortcut.
    await click('hero1');
    assert.equal((await snapshot()).selected, 1);
    if (!touch) {
      await page.keyboard.press('ArrowRight');
      assert.equal((await snapshot()).selected, 2);
    }
    await click('config');
    assert.equal((await snapshot()).sheet, 'settings');
    assert.equal((await snapshot()).joystickMode, 'follow');
    await click('joy-fixed');
    assert.equal((await snapshot()).joystickMode, 'fixed');
    await click('vibration');
    assert.equal((await snapshot()).vibration, false);
    await click('shake');
    assert.equal((await snapshot()).reducedShake, true);
    await click('count2');
    await click('quick');
    if (touch) await click('left');
    await click('done');
    const settings = await snapshot();
    assert.equal(settings.playerCount, 2);
    assert.equal(settings.gameMode, 'quick');
    assert.equal(settings.leftHand, touch);
    assert.equal(settings.sheet, '');
    await click('start');
    const initial = await snapshot();
    assert.equal(initial.state, 'countdown');
    assert.equal(initial.players.length, 2);
    assert.equal(initial.players[0].hp, 3);
    assert.equal(initial.players[0].char, touch ? 1 : 2);
    await click('pause');
    assert.equal((await snapshot()).state, 'paused');
    assert.equal((await snapshot()).joystickMode, 'fixed');
    await click('joy-follow');
    assert.equal((await snapshot()).joystickMode, 'follow');
    await click('vibration');
    await click('shake');
    const feedback = await snapshot();
    assert.equal(feedback.vibration, true);
    assert.equal(feedback.reducedShake, false);
    if (touch) {
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForFunction(() => !window.__fengshen.viewport().sideways);
    }
    // Only explicit steps advance the quick duel during the gesture. On a
    // busy software GPU an AI could otherwise win between touchEnd and pause.
    await page.clock.pauseAt(new Date('2026-01-01T00:30:00Z'));
    await step(0);
    await click('resume');
    const playing = await step(3.2);
    assert.equal(playing.state, 'playing');
    const initialAura = (await shaders()).aura;
    if (touch) {
      // Chromium 真实双指触摸。摇杆上推，同时从投掷键拖向上方瞄准。
      const cdp = await page.context().newCDPSession(page);
      const { v, joy, main } = await page.evaluate(() => {
        const g = window.__fengshen;
        return { v: g.viewport(), ...g.controls() };
      });
      assert.ok(joy.x > main.x, '左手布局应把投掷键换到左侧');
      const dispatch = (type, touchPoints) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      const pt = (id, button, dy = 0) => ({ id, ...screen(v, { x: button.x, y: button.y + dy }) });
      await dispatch('touchStart', [pt(1, joy), pt(2, main)]);
      await dispatch('touchMove', [pt(1, joy, -105), pt(2, main, -132)]);
      const moved = await step(0.55);
      assert.ok(moved.players[0].y < playing.players[0].y - 1);
      assert.ok(moved.players[0].charge >= 0.5);
      assert.ok((await shaders()).aura > initialAura, '触屏蓄力应执行聚气滤镜');
      await checkThrow(() => dispatch('touchEnd', []));
      await click('pause');
      assert.equal((await snapshot()).state, 'paused');
      await step(0);
      await click('menu');
    } else {
      await page.keyboard.down('w');
      await page.mouse.move(480, 110);
      await page.mouse.down();
      const moved = await step(0.5);
      assert.ok(moved.players[0].y < playing.players[0].y - 1);
      assert.ok(moved.players[0].charge >= 0.45);
      assert.ok((await shaders()).aura > initialAura, '鼠标蓄力应执行聚气滤镜');
      await checkThrow(() => page.mouse.up());
      await page.keyboard.up('w');
      await page.keyboard.press('Escape');
      assert.equal((await snapshot()).state, 'paused');
      await page.keyboard.press('Enter');
      assert.equal((await snapshot()).state, 'playing');
      const final = await step(900);
      assert.equal(final.state, 'matchover');
      assert.ok(final.round >= 2);
      assert.equal(final.scores[final.roundWinner], 2);
      await click('menu');
    }
    assert.equal((await snapshot()).state, 'menu');
    if (!touch) {
      // 施法和推进在同一任务中执行，确保能捕获短暂的落雷阶段。
      await page.mouse.move(480, 242);
      const cast = await page.evaluate(() => {
        const game = window.__fengshen;
        // 只允许读取当前视野内神将的动作时钟。
        game.start(6, 'standard', 3);
        const actors = game.rig().players;
        const heroes = game.snapshot().players;
        game.step(3.3);
        // 远端两翼的角色不能从调试接口泄露位置或动作。
        const active = game.rig().players;
        const before = game.shaders().bolt;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'q' }));
        game.step(0.65);
        return {
          passes: game.shaders().bolt - before,
          roster: heroes.map((p) => p.char),
          idle: actors[0].name,
          animated: active[0].name !== actors[0].name || active[0].time !== actors[0].time,
          hidden: heroes.slice(1).every((p, i) => !('x' in p) && actors[i + 1] === null),
          wing: active[4],
        };
      });
      assert.equal(cast.roster[0], 3);
      assert.equal(new Set(cast.roster).size, 6);
      assert.equal(cast.idle, 'idle');
      assert.ok(cast.animated, '本机角色应持续绘制');
      assert.ok(cast.hidden);
      assert.equal(cast.wing, null);
      assert.ok(cast.passes > 0, '雷震子神技应执行落雷滤镜');
    }
    const glError = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      return gl.getError();
    });
    assert.equal(glError, 0, 'WebGL 驱动报告绘制错误');
    assert.deepEqual(failures, []);
    console.log(
      touch
        ? 'WebGL 触屏通过，竖屏选将、流金、旋转、左手布局、双指蓄力和投掷'
        : 'WebGL 宽屏通过，流金、聚气、落雷、键鼠选将、设置、暂停、投掷、完整对局及返回选将',
    );
  } catch (error) {
    if (failures.length) console.error(failures.slice(0, 5));
    throw error;
  } finally {
    await page.close();
  }
}
try {
  await run(false);
  await run(true);
} finally {
  await browser.close();
}
