// 运行最终的两个 game.js。以 Chromium 的 WebGL1 和本地静态文件模拟小游戏宿主。
// 沙箱内没有 DOM，内容安全策略禁止 eval。无法代替开发者工具或真机测试。
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { basename, resolve, sep } from 'node:path';
import { chromium } from 'playwright-core';

function nativeHost(name) {
  const events = {},
    data = new Map();
  const host = (window.host = {
    events,
    frames: 0,
    draws: 0,
    audio: [],
    images: [],
    errors: [],
    created: 0,
    width: 896,
    height: 414,
    name,
  });
  const api = {
    createCanvas() {
      const canvas = document.createElement('canvas');
      if (++host.created === 1) {
        document.body.appendChild(canvas);
        const native = canvas.getContext.bind(canvas);
        canvas.getContext = function (kind, options) {
          if (kind === 'webgl2') throw Error('本次测试仅提供 WebGL 1');
          const context = native(kind, options);
          if (kind === 'webgl' && context && !host.gl) {
            host.gl = context;
            const link = context.linkProgram.bind(context);
            context.linkProgram = (program) => {
              link(program);
              if (!context.getProgramParameter(program, context.LINK_STATUS))
                host.errors.push(context.getProgramInfoLog(program) || 'GLSL link failed');
            };
            const draw = context.drawElements.bind(context);
            context.drawElements = function (...args) {
              host.draws++;
              draw(...args);
            };
            const flush = context.flush.bind(context);
            context.flush = function () {
              flush();
              const error = context.getError();
              if (error) host.errors.push(error);
              host.frames++;
            };
          }
          return context;
        };
      }
      return canvas;
    },
    createImage() {
      const image = new Image();
      image.addEventListener('load', () => host.images.push(image.src));
      image.addEventListener('error', () => host.errors.push(image.src));
      Object.defineProperty(image, 'complete', { value: undefined });
      return image;
    },
    createInnerAudioContext: () => ({
      play() {
        host.audio.push(this.src);
      },
      stop() {},
    }),
    [name === 'wx' ? 'getMenuButtonBoundingClientRect' : 'getMenuButtonLayout']: () => ({
      left: 744,
      top: 12,
      right: 838,
      bottom: 44,
    }),
    [name === 'wx' ? 'getWindowInfo' : 'getSystemInfoSync']: () => ({
      pixelRatio: 1.25,
      windowWidth: host.width,
      windowHeight: host.height,
      safeArea: { left: 44, top: 0, right: host.width - 44, bottom: host.height - 21 },
    }),
    getStorageSync: (key) => data.get(key),
    setStorageSync: (key, value) => data.set(key, value),
  };
  host.resizeEvent = name === 'wx' ? 'WindowResize' : 'DeviceOrientationChange';
  for (const event of [
    'TouchStart',
    'TouchMove',
    'TouchEnd',
    'TouchCancel',
    host.resizeEvent,
    'Show',
    'Hide',
  ])
    api['on' + event] = (f) => {
      events[event] = f;
    };

  window.GameGlobal = { [name]: api };
}

// 隔离浏览器专有变量，保留宿主提供的计时器。抖音用例仅提供 GameGlobal。
function wrap(code) {
  return `(function(globalThis, wx, tt, window, document, navigator, location,
      HTMLCanvasElement, HTMLImageElement, HTMLVideoElement, Image, Audio, OffscreenCanvas,
      WebGLRenderingContext, WebGL2RenderingContext, fetch, localStorage, matchMedia,
      createImageBitmap, performance, self, screen, addEventListener, removeEventListener){
    ${code}
  })(GameGlobal.tt ? undefined : GameGlobal,GameGlobal.wx,GameGlobal.tt);`;
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
});

async function run(target) {
  const base = resolve(target);
  const name = basename(base) === 'wechat' ? 'wx' : 'tt';
  const code = await readFile(resolve(base, 'game.js'), 'utf8');
  const page = await browser.newPage({ viewport: { width: 896, height: 414 } });
  const failures = [];
  page.on('pageerror', (error) => failures.push(error.stack));
  page.on('console', (m) => {
    if (m.type() === 'error') failures.push(m.text());
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://mini.test') return route.abort();
    if (url.pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        headers: { 'Content-Security-Policy': "default-src 'self'; script-src 'self'" },
        body: '<!DOCTYPE html><meta charset=utf-8><body><script src="host.js"></script><script src="game.js"></script>',
      });
    if (url.pathname === '/host.js')
      return route.fulfill({
        contentType: 'application/javascript',
        body: '(' + nativeHost.toString() + ')("' + name + '")',
      });
    if (url.pathname === '/game.js')
      return route.fulfill({
        contentType: 'application/javascript',
        body: wrap(code),
      });
    const path = resolve(base, decodeURIComponent(url.pathname).slice(1));
    if (!path.startsWith(base + sep)) return route.abort();
    return route.fulfill({ path }).catch(() => route.abort());
  });
  try {
    await page.goto('http://mini.test/');
    await page.waitForFunction(() => !!GameGlobal.__fengshen, null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => GameGlobal.__fengshen.platform), name === 'tt' ? 'douyin' : 'wechat');
    assert.equal(await page.evaluate(() => GameGlobal.__fengshen.renderer), 'webgl');
    await page.waitForFunction(() => host.frames >= 2);
    assert.equal(await page.evaluate(() => GameGlobal.__fengshen.snapshot().state), 'menu');
    assert.ok(
      await page.evaluate(() => GameGlobal.__fengshen.shaders().title > 0),
      'WebGL 1 应实际执行选将标题流金效果',
    );
    const before = await page.evaluate(() => {
      const game = GameGlobal.__fengshen;
      const button = game.buttons?.().find((b) => b.id === 'start');
      if (button) {
        const { offsetX, offsetY, scale } = game.viewport();
        const point = {
          identifier: 1,
          [host.name === 'wx' ? 'clientX' : 'screenX']: button.x * scale + offsetX,
          [host.name === 'wx' ? 'clientY' : 'screenY']: button.y * scale + offsetY,
        };
        host.events.TouchStart({ changedTouches: [point] });
        host.events.TouchEnd({ changedTouches: [point] });
      } else throw new Error('未找到开战按钮');
      game.step(3.5);
      return host.frames;
    });
    await page.waitForFunction((n) => host.frames > n + 1, before);
    assert.equal(await page.evaluate(() => GameGlobal.__fengshen.snapshot().state), 'playing');
    const gesture = await page.evaluate(() => {
      const game = GameGlobal.__fengshen;
      const { offsetX, offsetY, scale } = game.viewport();
      const { joy, main } = game.controls();
      // Start outside the resting ring in the Douyin host.
      const origin = host.name === 'tt' ? { x: joy.x + 180, y: joy.y } : joy;
      const point = (identifier, pos, dy = 0) => ({
        identifier,
        [host.name === 'wx' ? 'clientX' : 'screenX']: pos.x * scale + offsetX,
        [host.name === 'wx' ? 'clientY' : 'screenY']: (pos.y + dy) * scale + offsetY,
      });
      const pause = game.buttons().find((b) => b.id === 'pause');
      const y = game.snapshot().players[0].y;
      const beforeCharge = game.shaders().aura;
      host.events.TouchStart({ changedTouches: [point(0, origin), point(2, main)] });
      const anchored = Math.abs(game.controls().joy.x - origin.x) < .01;
      host.events.TouchMove({ changedTouches: [point(0, origin, -99), point(2, main, -86)] });
      game.step(0.42);
      const chargePasses = game.shaders().aura - beforeCharge;
      const moved = game.snapshot().players[0];
      const chargePose = game.rig().players[0];
      host.events.TouchEnd({ changedTouches: [point(0, origin, -99), point(2, main, -86)] });
      const centered = game.controls().joy.x === joy.x && game.controls().joy.y === joy.y;
      const out = game.snapshot().weapons[0].state;
      game.step(0.22);
      const throwPose = game.rig().players[0];
      host.events.TouchStart({ changedTouches: [point(3, main)] });
      host.events.TouchEnd({ changedTouches: [point(3, main)] });
      const back = game.snapshot().weapons[0].state;
      const beforeRecall = game.shaders().aura;
      // 取动作过渡完成后的回程帧，避免刚切换动作时仍读取上一段的持握位置。
      game.step(0.08);
      const recallPasses = game.shaders().aura - beforeRecall;
      const recallPose = game.rig().players[0];
      // 在保留同一个 WebGL1 上下文的情况下切换神将，并通过触摸施放落雷。
      game.start(2, 'standard', 3);
      game.step(3.3);
      const skill = point(4, game.controls().skill);
      const beforeBolt = game.shaders().bolt;
      host.events.TouchStart({ changedTouches: [skill] });
      host.events.TouchEnd({ changedTouches: [skill] });
      game.step(0.65);
      const boltPasses = game.shaders().bolt - beforeBolt;
      const cooldowns = [4, 5, 6, 7].map((id) => {
        game.start(6, 'standard', id);
        game.step(3.3);
        const trigger = point(5, game.controls().skill);
        host.events.TouchStart({ changedTouches: [trigger] });
        host.events.TouchEnd({ changedTouches: [trigger] });
        game.step(0.1);
        return game.snapshot().players[0].cooldowns.skill;
      });
      return {
        anchored, centered,
        cooldowns,
        dy: y - moved.y,
        charge: moved.charge,
        chargePose,
        throwPose,
        recallPose,
        out,
        back,
        chargePasses,
        recallPasses,
        boltPasses,
        pauseRight: (pause.x + pause.w / 2) * scale + offsetX,
      };
    });
    assert.ok(gesture.anchored && gesture.centered, '跟随摇杆应从指下起步，松手后归位');
    assert.ok(gesture.dy > 1 && gesture.charge >= 0.4);
    assert.ok(gesture.cooldowns.every(cd => cd > 0), '四位新神将均可触屏施法');
    assert.ok(gesture.pauseRight < 744, '暂停键应避开右上角胶囊');
    const actions = [gesture.chargePose, gesture.throwPose, gesture.recallPose];
    assert.deepEqual(
      actions.map((p) => p.name),
      ['charge', 'throw', 'recall'],
    );
    for (const p of actions) {
      assert.equal(p.bones, 12);
      assert.ok([p.x, p.y, p.time].every(Number.isFinite));
    }
    assert.equal(
      new Set(actions.map((p) => [p.x, p.y].join(','))).size,
      3,
      '蓄力、投掷和召回时武器挂点应移动',
    );
    assert.equal(gesture.out, 'out');
    assert.equal(gesture.back, 'return');
    assert.ok(gesture.chargePasses > 0, '蓄力应执行聚气滤镜');
    assert.ok(gesture.recallPasses > 0, '召回应执行逆向流光滤镜');
    assert.ok(gesture.boltPasses > 0, '雷震子施法应执行落雷滤镜');
    const result = await page.evaluate(() => {
      host.events.Hide();
      host.width = 840;
      host.events[host.resizeEvent]();
      host.events.Show();
      return {
        state: GameGlobal.__fengshen.snapshot().state,
        draws: host.draws,
        errors: host.errors,
        images: host.images.length,
        audio: host.audio,
        width: host.gl.canvas.width,
      };
    });
    assert.equal(result.state, 'paused');
    assert.equal(result.width, 1050);
    assert.ok(result.draws > 0);
    assert.equal(result.images, 0, '角色、武器、选将和地图均在本地绘制，不加载外部图片');
    assert.deepEqual(result.errors, []);
    for (const src of result.audio) await access(resolve(base, src));
    assert.deepEqual(failures, []);
    console.log(
      name +
        ' WebGL1 通过，外部图片 ' +
        result.images +
        ' 张，绘制 ' +
        result.draws +
        ' 次，骨骼动作与挂点、流金、蓄力、召回、落雷滤镜、双指投掷、胶囊避让、隐藏暂停和窗口缩放正常',
    );
  } catch (e) {
    if (failures.length) console.error(failures.slice(0, 4));
    throw e;
  } finally {
    await page.close();
  }
}

try {
  const targets = process.argv.slice(2);
  for (const target of targets.length ? targets : ['dist/wechat', 'dist/douyin']) await run(target);
} finally {
  await browser.close();
}
