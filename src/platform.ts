/**
 * 小游戏主画布必须是第一次 createCanvas 的结果。此模块应先于渲染器加载。
 * 所有输入坐标、视口与安全区均为逻辑像素。仅渲染器使用 dpr。
 */
export interface PointerData {
  id: number;
  x: number;
  y: number;
  mouse: boolean;
  button: number;
}
export type PointerPhase = 'down' | 'move' | 'up' | 'cancel';
export type KeyPhase = 'down' | 'up';
export type HapticStrength = 'light' | 'medium' | 'heavy' | 'stop';

interface Listeners {
  pointer?(type: PointerPhase, data: PointerData): void;
  key?(type: KeyPhase, key: string, repeat: boolean): void;
  resize?(): void;
  hide?(): void;
  show?(): void;
}

interface Bounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface Viewport extends Bounds {
  width: number;
  height: number;
  dpr: number;
  capsule: Bounds | null;
}

interface HostWindow {
  platform?: string;
  screenWidth: number;
  screenHeight: number;
  windowWidth: number;
  windowHeight: number;
  pixelRatio: number;
  safeArea?: Bounds;
}

// 微信返回 client/page 坐标，抖音部分基础库只提供 screen 坐标。
interface HostTouch {
  identifier?: number;
  id?: number;
  clientX?: number;
  clientY?: number;
  pageX?: number;
  pageY?: number;
  screenX?: number;
  screenY?: number;
  x?: number;
  y?: number;
}
type TouchListener = (event: { changedTouches?: HostTouch[]; touches?: HostTouch[] }) => void;
type MiniCanvas = Pick<HTMLCanvasElement, 'width' | 'height' | 'getContext'> & {
  dispose?(): void;
  requestAnimationFrame?(callback: () => void): number;
};
export type GameCanvas = HTMLCanvasElement & MiniCanvas;
type MiniImage = Pick<HTMLImageElement, 'src' | 'width' | 'height'> &
  Partial<Pick<HTMLImageElement, 'onload' | 'onerror' | 'addEventListener'>>;
interface MiniAudio {
  src: string;
  play(): void;
  stop(): void;
}
interface MiniHost {
  createCanvas(): MiniCanvas;
  createImage(): MiniImage;
  createInnerAudioContext(): MiniAudio;
  vibrateShort?(options: {
    type: Exclude<HapticStrength, 'stop'>;
    fail(): void;
  }): void | Promise<unknown>;
  getDeviceInfo?(): { platform?: string };
  getSystemInfoSync(): HostWindow;
  getWindowInfo?(): HostWindow;
  getMenuButtonLayout?(): Bounds;
  getMenuButtonBoundingClientRect?(): Bounds;
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, value: string): void;
  onTouchStart(fn: TouchListener): void;
  onTouchMove(fn: TouchListener): void;
  onTouchEnd(fn: TouchListener): void;
  onTouchCancel(fn: TouchListener): void;
  onWindowResize?(fn: () => void): void;
  onDeviceOrientationChange?(fn: () => void): void;
  onHide(fn: () => void): void;
  onShow(fn: () => void): void;
}

declare const tt: MiniHost | undefined;
declare const wx: MiniHost | undefined;
declare global {
  var __embeddedGameAssets: Record<string, string> | undefined;
}

type PixiBindings = Pick<
  typeof import('@pixi/core'),
  'settings' | 'ENV' | 'INSTALLED' | 'CanvasResource'
>;
const douyin = typeof tt !== 'undefined' && typeof tt?.createCanvas === 'function';
const wechat = typeof wx !== 'undefined' && typeof wx?.createCanvas === 'function';
const api = douyin ? tt : wechat ? wx : null;
const platformName = douyin ? 'douyin' : wechat ? 'wechat' : 'web';
const assetURL = (path: string) => (api ? path : globalThis.__embeddedGameAssets?.[path] || path);
// 小游戏宿主直接把原生 Canvas 和 Image 作为 drawImage / texImage2D 的参数。
// 在适配边界接入 Pixi 和标准画布签名，保留原对象引用。
const canvas: GameCanvas = api
  ? (api.createCanvas() as GameCanvas)
  : document.querySelector('canvas') || document.body.appendChild(document.createElement('canvas'));

function createCanvas(width = 16, height = 16) {
  // 两个小游戏平台后续创建的 Canvas 均为离屏画布，可作为 WebGL 纹理源。
  const c: GameCanvas = api ? (api.createCanvas() as GameCanvas) : document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

function configurePixi({ settings, ENV, INSTALLED, CanvasResource }: PixiBindings) {
  if (!api) return;
  // Pixi 7 通过 ADAPTER 获取遮罩常量及着色器精度探测用的画布。
  // 部分宿主没有暴露 WebGLRenderingContext 构造器或 HTMLCanvasElement。
  settings.PREFER_ENV = ENV.WEBGL;
  settings.ADAPTER = {
    ...settings.ADAPTER,
    createCanvas,
    getWebGLRenderingContext: () =>
      ({ SCISSOR_TEST: 0x0c11, STENCIL_TEST: 0x0b90 }) as typeof WebGLRenderingContext,
    getNavigator: () => ({ userAgent: 'MiniGame' }),
    getBaseUrl: () => '',
  };
  // 同时覆盖 Pixi 内部 Texture.WHITE 的自动资源检测。
  INSTALLED.push(
    class NativeCanvasResource extends CanvasResource {
      static test(source: unknown): source is HTMLCanvasElement | OffscreenCanvas {
        return (
          typeof source === 'object' &&
          source !== null &&
          'getContext' in source &&
          typeof source.getContext === 'function'
        );
      }
    },
  );
}

function image(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = api ? (api.createImage() as HTMLImageElement) : new Image();
    const loaded = () => resolve(img);
    const failed = () => reject(new Error('无法载入图片 ' + src));
    if (douyin && img.addEventListener) {
      img.addEventListener('load', loaded);
      img.addEventListener('error', failed);
    } else {
      img.onload = loaded;
      img.onerror = failed;
    }
    img.src = assetURL(src);
  });
}

let insets: CSSStyleDeclaration | undefined;
function size(): Viewport {
  if (!api) {
    if (!insets) {
      const el = document.createElement('div');
      el.style.cssText =
        'position:fixed;visibility:hidden;pointer-events:none;' +
        'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      document.body.appendChild(el);
      insets = getComputedStyle(el);
    }
    return {
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      left: parseFloat(insets.paddingLeft) || 0,
      top: parseFloat(insets.paddingTop) || 0,
      right: parseFloat(insets.paddingRight) || 0,
      bottom: parseFloat(insets.paddingBottom) || 0,
      capsule: null,
    };
  }
  let info: HostWindow | undefined;
  try {
    info = api.getWindowInfo?.();
  } catch {
    /* 旧版基础库使用系统信息 */
  }
  if (!info?.windowWidth) info = api.getSystemInfoSync();
  const width = info.windowWidth || info.screenWidth;
  const height = info.windowHeight || info.screenHeight;
  const safe = info.safeArea;
  const rectOK = (r: Bounds) =>
    r.left >= 0 &&
    r.top >= 0 &&
    r.right > r.left &&
    r.bottom > r.top &&
    r.right <= width + 1 &&
    r.bottom <= height + 1;
  const result: Viewport = {
    width,
    height,
    dpr: info.pixelRatio || 1,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    capsule: null,
  };
  // 部分版本的 getWindowInfo / getSystemInfoSync 以竖屏正方向返回安全区。
  // 无法确定刘海朝向时为横屏两侧都留足空间。
  if (safe && rectOK(safe)) {
    result.left = safe.left;
    result.top = safe.top;
    result.right = Math.max(0, width - safe.right);
    result.bottom = Math.max(0, height - safe.bottom);
  } else if (
    safe &&
    width > height &&
    safe.right <= height + 1 &&
    safe.top >= 0 &&
    safe.bottom > height &&
    safe.bottom <= width + 1 &&
    safe.bottom > width * 0.8
  ) {
    result.left = result.right = Math.max(0, safe.top, width - safe.bottom);
    result.bottom = Math.max(0, width - safe.bottom);
  }
  try {
    const rect = api.getMenuButtonLayout?.() || api.getMenuButtonBoundingClientRect?.();
    if (rect && rectOK(rect)) {
      const { left, top, right, bottom } = rect;
      result.capsule = { left, top, right, bottom };
    }
  } catch {
    /* 无胶囊按钮的运行环境 */
  }
  return result;
}

function load(key: string) {
  try {
    const value = api ? api.getStorageSync(key) : localStorage.getItem(key);
    return value == null || value === '' ? null : String(value);
  } catch {
    return null;
  }
}
function save(key: string, value: string) {
  try {
    if (api) api.setStorageSync(key, String(value));
    else localStorage.setItem(key, String(value));
  } catch {
    /* 禁用存储时仍可在内存中完整对局 */
  }
}

// 部分小游戏宿主的 performance.now() 返回微秒，统一回调基准为毫秒。
const now = api ? () => Date.now() : () => performance.now();
function frame(callback: FrameRequestCallback) {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(() => callback(now()));
  if (canvas.requestAnimationFrame) return canvas.requestAnimationFrame(() => callback(now()));
  return setTimeout(() => callback(now()), 1000 / 60);
}

const touch = !!api || matchMedia('(pointer:coarse)').matches;
// 只在启动时识别桌面小游戏宿主，操作时不再同步查询系统信息。
function mobileHost() {
  if (!api) return touch;
  try {
    if (!api.vibrateShort) return false;
    const os = api.getDeviceInfo?.()?.platform ?? api.getSystemInfoSync?.()?.platform;
    return !/^(windows|win32|mac|linux|devtools|pc)/i.test(os ?? '');
  } catch {
    return true;
  }
}
const mobile = mobileHost();
const pulseMs = { light: 14, medium: 26, heavy: 44 } as const;
let lastPulse = -Infinity, lastStrength = 0;
const ignoreFailure = () => {};
function haptic(strength: HapticStrength) {
  if (!mobile || (hidden && strength !== 'stop')) return;
  try {
    if (strength === 'stop') {
      if (!lastStrength) return;
      lastStrength = 0;
      // 小游戏的原生短振是一次性脉冲，无取消接口。
      if (!api) navigator.vibrate?.(0);
      return;
    }
    const duration = pulseMs[strength], time = now();
    // 同一帧的多个事件只允许升级力度，绝不排队补振。
    if (time >= lastPulse && time - lastPulse < 40 && duration <= lastStrength) return;
    if (api) {
      const result = api.vibrateShort?.({ type: strength, fail: ignoreFailure });
      result?.catch?.(ignoreFailure);
    } else if (!navigator.vibrate || navigator.vibrate(duration) === false) return;
    lastPulse = time;
    lastStrength = duration;
  } catch {
    /* 设备不支持或系统禁用触觉反馈时，输入和战斗继续。 */
  }
}

type Voice = { id: string | null; t: number; audio: HTMLAudioElement | MiniAudio };
const voices: Voice[] = [];
let hidden = false;
function stopVoice(audio: Voice['audio']) {
  if ('stop' in audio) audio.stop();
  else audio.pause();
}
function sound(id: string) {
  if (hidden) return;
  try {
    const time = now();
    let voice = voices.find((v) => v.id === id);
    if (voice && time - voice.t < 40) return;
    if (!voice && voices.length < 8) {
      const audio = api ? api.createInnerAudioContext() : new Audio();
      voice = { id: null, t: 0, audio };
      voices.push(voice);
    }
    if (!voice) voice = voices.reduce((a, b) => (a.t < b.t ? a : b));
    const audio = voice.audio;
    if (voice.id !== null) stopVoice(audio);
    if (voice.id !== id) audio.src = assetURL('assets/sfx/' + id + '.mp3');
    else if (!('stop' in audio)) audio.currentTime = 0;
    voice.id = id;
    voice.t = time;
    const play = audio.play();
    play?.catch?.(() => {}); // 浏览器可能在第一次交互前限制音频。
  } catch {
    /* 无音频设备的宿主 */
  }
}

async function fullscreen() {
  if (api) return true;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen();
      const orientation: ScreenOrientation & { lock?(type: 'landscape'): Promise<void> } =
        screen.orientation;
      await orientation?.lock?.('landscape');
    }
  } catch {
    /* iOS Safari 可能不允许网页锁定方向 */
  }
  return !!document.fullscreenElement;
}

function listen({ pointer, key, resize, hide, show }: Listeners) {
  function onHide() {
    if (hidden) return;
    hidden = true;
    for (const v of voices) {
      try {
        stopVoice(v.audio);
      } catch {
        /* 宿主已经关闭音频 */
      }
    }
    hide?.();
  }
  function onShow() {
    hidden = false;
    resize?.();
    show?.();
  }
  if (api) {
    for (const [event, type] of [
      ['onTouchStart', 'down'],
      ['onTouchMove', 'move'],
      ['onTouchEnd', 'up'],
      ['onTouchCancel', 'cancel'],
    ] as const) {
      api[event]?.((e) => {
        for (const t of e.changedTouches || e.touches || []) {
          const x = t.clientX ?? t.pageX ?? t.screenX ?? t.x;
          const y = t.clientY ?? t.pageY ?? t.screenY ?? t.y;
          if (x === undefined || y === undefined) continue;
          pointer?.(type, {
            x,
            y,
            id: t.identifier ?? t.id ?? 0,
            mouse: false,
            button: 0,
          });
        }
      });
    }
    api.onWindowResize?.(() => resize?.());
    if (douyin) api.onDeviceOrientationChange?.(() => resize?.());
    api.onHide?.(onHide);
    api.onShow?.(onShow);
    return;
  }
  canvas.style.touchAction = 'none';
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const type of ['down', 'move', 'up', 'cancel'] as const) {
    canvas.addEventListener(`pointer${type}` as const, (e) => {
      e.preventDefault();
      if (type === 'down') {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          /* 合成测试事件 */
        }
      }
      pointer?.(type, {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        mouse: e.pointerType === 'mouse',
        button: e.button,
      });
    });
  }
  for (const type of ['down', 'up'] as const) {
    window.addEventListener(`key${type}` as const, (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const k = e.key.toLowerCase();
      if ([' ', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k))
        e.preventDefault();
      key?.(type, k, e.repeat);
    });
  }
  window.addEventListener('resize', () => resize?.());
  window.addEventListener('blur', onHide);
  window.addEventListener('focus', onShow);
  document.addEventListener('visibilitychange', () => (document.hidden ? onHide() : onShow()));
}

export const platform = {
  name: platformName,
  mini: !!api,
  canvas,
  touch,
  size,
  configurePixi,
  createCanvas,
  image,
  load,
  save,
  sound,
  haptic,
  now,
  frame,
  fullscreen,
  listen,
} as const;
