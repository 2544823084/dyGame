import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createGame } from '../src/game.js';

for (const [host, name] of [
  ['wx', 'wechat'],
  ['tt', 'douyin'],
]) {
  test(name + ' 入口、尺寸、安全区、多指输入、前后台与持久化', async (t) => {
    const config = async (filename) =>
      JSON.parse(
        await readFile(new URL('../platforms/' + name + '/' + filename, import.meta.url), 'utf8'),
      );
    assert.equal((await config('game.json')).deviceOrientation, 'landscape');
    const project = await config('project.config.json');
    if (host === 'tt') assert.equal(project.douyinProjectType, 'native');
    else assert.equal(project.compileType, 'game');
    const canvases = [];
    const events = {};
    const store = new Map();
    const sounds = [];
    const info = {
      windowWidth: 896,
      windowHeight: 414,
      pixelRatio: 2,
      safeArea: { left: 44, top: 0, right: 852, bottom: 393 },
    };
    const capsule = { left: 748, top: 7, right: 838, bottom: 38 };
    const api = {
      [host === 'wx' ? 'getWindowInfo' : 'getSystemInfoSync']: () => info,
      [host === 'wx' ? 'getMenuButtonBoundingClientRect' : 'getMenuButtonLayout']: () => capsule,
      getStorageSync: (key) => store.get(key),
      setStorageSync: (key, value) => store.set(key, value),
      createCanvas() {
        const c = { getContext: () => null };
        canvases.push(c);
        return c;
      },
      createImage: () =>
        host === 'wx'
          ? {
              set src(v) {
                v === 'missing' ? this.onerror() : this.onload();
              },
            }
          : {
              addEventListener(event, fn) {
                this[event] = fn;
              },
              set src(v) {
                v === 'missing' ? this.error() : this.load();
              },
            },
      createInnerAudioContext: () => ({
        play() {
          sounds.push(this.src);
        },
        stop() {
          sounds.push('stop');
        },
      }),
    };
    const resizeEvent = host === 'wx' ? 'WindowResize' : 'DeviceOrientationChange';
    for (const key of [
      'TouchStart',
      'TouchMove',
      'TouchEnd',
      'TouchCancel',
      'Hide',
      'Show',
      resizeEvent,
    ])
      api['on' + key] = (handler) => {
        events[key] = handler;
      };
    globalThis[host] = api;
    t.after(() => {
      delete globalThis[host];
    });

    const { platform: p } = await import('../src/platform.js?test=' + name);
    assert.ok(p.mini && p.touch);
    assert.equal(p.name, name);
    assert.equal(p.canvas, canvases[0]);
    const settings = {};
    const INSTALLED = [];
    p.configurePixi({ settings, ENV: { WEBGL: 1 }, INSTALLED, CanvasResource: class {} });
    const offscreen = settings.ADAPTER.createCanvas(128, 64);
    assert.equal(canvases[1], offscreen);
    assert.notEqual(p.canvas, offscreen);
    assert.ok(INSTALLED.some((R) => R.test(offscreen)));
    assert.equal(offscreen.height, 64);
    assert.equal(settings.PREFER_ENV, 1);
    await p.image('local');
    await assert.rejects(() => p.image('missing'), /missing/);
    assert.deepEqual(p.size(), {
      width: 896,
      height: 414,
      dpr: 2,
      left: 44,
      right: 44,
      top: 0,
      bottom: 21,
      capsule,
    });
    info.safeArea = { left: 0, top: 44, right: 414, bottom: 856 };
    assert.equal(p.size().right, 44, '按正向竖屏换算安全区');

    const game = createGame(p);
    game.leftHand = true;
    assert.equal(createGame(p).leftHand, true);
    assert.equal(game.joystickMode, 'follow');
    game.joystickMode = 'fixed';
    assert.equal(createGame(p).joystickMode, 'fixed');
    game.joystickMode = 'follow';
    assert.equal(createGame(p).joystickMode, 'follow');
    api.getStorageSync = api.setStorageSync = () => {
      throw Error('blocked');
    };
    assert.equal(p.load('missing'), null);
    p.save('test', 1);
    game.newMatch();
    game.step(4);
    assert.equal(game.state, 'playing');
    let resized = 0;
    const pointers = [];
    p.listen({
      resize: () => resized++,
      hide: () => game.pauseGame(),
      pointer: (type, { id, x, y }) => pointers.push([type, id, x, y]),
    });
    const a = { identifier: 0, clientX: 0, clientY: 300 };
    const b =
      host === 'wx'
        ? { identifier: 3, pageX: 700, pageY: 280 }
        : { identifier: 3, screenX: 700, screenY: 280 };
    events.TouchStart({ changedTouches: [a, b] });
    events.TouchMove({ changedTouches: [b], touches: [a, b] });
    events.TouchEnd({ changedTouches: [b], touches: [a] });
    events.TouchCancel({ changedTouches: [a] });
    assert.deepEqual(pointers, [
      ['down', 0, 0, 300],
      ['down', 3, 700, 280],
      ['move', 3, 700, 280],
      ['up', 3, 700, 280],
      ['cancel', 0, 0, 300],
    ]);
    p.sound('parry');
    assert.ok(sounds.includes('assets/sfx/parry.mp3'));
    events.Hide();
    assert.equal(game.state, 'paused');
    assert.equal(sounds.at(-1), 'stop');
    events.Show();
    events[resizeEvent]();
    assert.equal(resized, 2);
    assert.equal(game.state, 'paused');
  });
}

function hostGlobal(t, name, value) {
  const before = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, name, before);
    else delete globalThis[name];
  });
}

for (const host of ['wx', 'tt']) {
  test(host + ' 短振同步触发、合并重复事件，切后台和宿主失败时不中断操作', async (t) => {
    const pulses = [];
    const events = {};
    let clock = 1000, queries = 0;
    const api = {
      createCanvas: () => ({
        requestAnimationFrame(callback) { callback(987654321); },
      }),
      [host === 'wx' ? 'getDeviceInfo' : 'getSystemInfoSync']() {
        queries++;
        return { platform: 'android' };
      },
      vibrateShort({ type, fail }) {
        pulses.push(type);
        if (type === 'light') fail({ errMsg: 'unavailable' });
        if (type === 'medium') return Promise.reject(Error('disabled'));
        if (type === 'heavy') throw Error('blocked');
      },
      onHide: (fn) => { events.hide = fn; },
      onShow: (fn) => { events.show = fn; },
    };
    hostGlobal(t, host, api);
    const { platform: p } = await import('../src/platform.js?pulse=' + host);
    t.mock.method(Date, 'now', () => clock);
    p.listen({});
    assert.deepEqual(pulses, []);
    p.frame((time) => assert.equal(time, p.now(), '忽略宿主传入的异单位时间戳'));
    p.haptic('light');
    p.haptic('light');
    p.haptic('medium');
    p.haptic('light');
    assert.deepEqual(pulses, ['light', 'medium']);
    clock += 45;
    p.haptic('light');
    p.haptic('heavy');
    p.haptic('stop');
    events.hide();
    p.haptic('heavy');
    events.show();
    p.haptic('light');
    assert.deepEqual(pulses, ['light', 'medium', 'light', 'heavy', 'light']);
    assert.equal(queries, 1);
  });
}

test('手机网页只振动短脉冲，强档可抢占，取消不排队，拒绝和缺失接口均可继续操作', async (t) => {
  const pulses = [];
  hostGlobal(t, 'document', { querySelector: () => ({}) });
  hostGlobal(t, 'matchMedia', () => ({ matches: true }));
  hostGlobal(t, 'navigator', {
    vibrate(duration) { pulses.push(duration); return true; },
  });
  const { platform: p } = await import('../src/platform.js?pulse=web');
  t.mock.method(performance, 'now', () => 10);
  p.haptic('light');
  p.haptic('medium');
  p.haptic('heavy');
  p.haptic('medium');
  p.haptic('stop');
  p.haptic('stop');
  p.haptic('light');
  assert.deepEqual(pulses, [14, 26, 44, 0, 14]);
  navigator.vibrate = () => { throw Error('blocked'); };
  p.haptic('stop');
  p.haptic('heavy');
  delete navigator.vibrate;
  p.haptic('medium');
});

test('桌面网页和小游戏桌面宿主不调用振动接口', async (t) => {
  const pulses = [];
  hostGlobal(t, 'document', { querySelector: () => ({}) });
  hostGlobal(t, 'matchMedia', () => ({ matches: false }));
  hostGlobal(t, 'navigator', { vibrate: (ms) => pulses.push(ms) });
  const web = await import('../src/platform.js?pulse=desktop');
  web.platform.haptic('heavy');
  hostGlobal(t, 'wx', {
    createCanvas: () => ({}),
    getDeviceInfo: () => ({ platform: 'windows' }),
    vibrateShort: (options) => pulses.push(options),
  });
  const desktop = await import('../src/platform.js?pulse=windows');
  desktop.platform.haptic('heavy');
  assert.deepEqual(pulses, []);
});
