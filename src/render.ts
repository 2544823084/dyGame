// A sprite batch is shared by the lobby, battle, effects and menus. Rasterize
// vector art only on first use. No Pixi DOM interaction or dynamic codegen.
import { platform as p, type PointerData } from './platform.js';
import '@pixi/unsafe-eval';
import {
  Renderer,
  Rectangle,
  type Filter,
  Texture,
  BaseTexture,
  CanvasResource,
  BaseImageResource,
  BLEND_MODES,
  settings,
  ENV,
  INSTALLED,
  MIPMAP_MODES,
} from '@pixi/core';
import { Container } from '@pixi/display';
import { Sprite } from '@pixi/sprite';

type Source = (HTMLImageElement | HTMLCanvasElement) & { dispose?(): void };
interface Asset {
  w: number;
  h: number;
  source: Source;
  texture?: Texture;
  region?: Rectangle;
}
interface Label {
  w: number;
  h: number;
  padding: number;
  used: number;
}
export interface ImageOptions {
  anchorX?: number;
  anchorY?: number;
  alpha?: number;
  rotation?: number;
  /** Project an already rotated floor sprite onto the inclined board. */
  depthScale?: number;
  flipX?: boolean;
  flipY?: boolean;
  add?: boolean;
  tint?: number;
  filter?: Filter;
}
interface TextOptions {
  alpha?: number;
  weight?: string;
  serif?: boolean;
  stroke?: string;
  align?: string;
  maxWidth?: number;
}
type Paint = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const rgb = (c: string | number) => (typeof c === 'number' ? c : parseInt(c.slice(1, 7), 16));
const empty = {};
export class Scene {
  readonly touch = p.touch;
  private readonly pool: Sprite[] = [];
  private readonly stage = new Container();
  readonly textures = new Map<string, Asset>();
  private readonly labels = new Map<string, Label>();
  private readonly filters = new WeakMap<Filter, Filter[]>();
  private readonly measure: CanvasRenderingContext2D;
  readonly gpu?: Renderer;
  private readonly ctx?: CanvasRenderingContext2D;
  private count = 0;
  frame = 0;
  w = 0;
  h = 0;
  sw = 0;
  sh = 0;
  scale = 1;
  sideways = false;
  offsetX = 0;
  offsetY = 0;
  ratio = 1;
  left = 0;
  right = 0;
  top = 0;
  bottom = 0;
  actionsRight = 0;
  constructor() {
    p.configurePixi({ settings, ENV, INSTALLED, CanvasResource });
    this.measure = p.createCanvas(2, 2).getContext('2d')!;
    try {
      this.gpu = new Renderer({
        view: p.canvas,
        width: 32,
        height: 32,
        antialias: false,
        backgroundColor: 0x173455,
        backgroundAlpha: 1,
        autoDensity: false,
        resolution: 1,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch (error) {
      this.ctx = p.canvas.getContext('2d') ?? undefined;
      if (!this.ctx) throw error;
      console.warn('当前设备没有可用的 WebGL，切换为 2D 兼容绘制', String(error));
    }
    this.resize();
    this.paint('$white', 4, 4, (c) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, 4, 4);
    });
  }
  resize() {
    const s = p.size();
    const { width: w, height: h, dpr } = s;
    const sideways = w < h && p.touch;
    const rw = sideways ? h : w,
      rh = sideways ? w : h;
    const scale = Math.min(rw / 1260, rh / 900);
    const width = Math.min(2300, rw / scale);
    const px = Math.min(dpr, (p.mini ? 1920 : 2560) / Math.max(w, h));
    const bw = Math.round(w * px),
      bh = Math.round(h * px);
    const offsetX = (rw - width * scale) / 2,
      offsetY = (rh - 900 * scale) / 2;
    Object.assign(this, { w: width, h: 900, scale, sideways, offsetX, offsetY, sw: w, sh: h });
    this.ratio = scale * px;
    this.left = Math.max(0, ((sideways ? s.top : s.left) - offsetX) / scale);
    this.right = width - Math.max(0, ((sideways ? s.bottom : s.right) - offsetX) / scale);
    this.top = Math.max(0, ((sideways ? s.right : s.top) - offsetY) / scale);
    this.bottom = 900 - Math.max(0, ((sideways ? s.left : s.bottom) - offsetY) / scale);
    this.actionsRight =
      s.capsule && !sideways
        ? Math.min(this.right, (s.capsule.left - offsetX) / scale - 12)
        : this.right;
    if (this.gpu) this.gpu.resize(bw, bh);
    else {
      p.canvas.width = bw;
      p.canvas.height = bh;
    }
    this.stage.scale.set(this.ratio);
    this.stage.rotation = sideways ? Math.PI / 2 : 0;
    this.stage.position.set(
      sideways ? bw - offsetY * px : offsetX * px,
      sideways ? offsetX * px : offsetY * px,
    );
  }
  logical(e: PointerData) {
    return {
      ...e,
      x: ((this.sideways ? e.y : e.x) - this.offsetX) / this.scale,
      y: ((this.sideways ? this.sw - e.x : e.y) - this.offsetY) / this.scale,
    };
  }
  // Frames share one base texture. Canvas2D uses the same pixel rectangle.
  region(key: string, page: string, x: number, y: number, w: number, h: number) {
    const base = this.textures.get(page);
    if (!base || x < 0 || y < 0 || x + w > base.w || y + h > base.h) throw Error('图集坐标错误 ' + key);
    const region = new Rectangle(x, y, w, h);
    const texture = base.texture && new Texture(base.texture.baseTexture, region);
    this.textures.set(key, { w, h, region, texture, source: base.source });
  }
  private register(key: string, source: Source) {
    const w = 'naturalWidth' in source ? source.naturalWidth || source.width : source.width,
      h = 'naturalHeight' in source ? source.naturalHeight || source.height : source.height;
    let texture;
    if (this.gpu) {
      const resource =
        'getContext' in source ? new CanvasResource(source) : new BaseImageResource(source);
      resource.internal = true;
      texture = new Texture(new BaseTexture(resource, { mipmap: MIPMAP_MODES.POW2 }));
    }
    const asset = { w, h, texture, source };
    this.textures.set(key, asset);
    return asset;
  }
  async load(key: string, url: string) {
    return this.register(key, await p.image('assets/' + url));
  }
  paint(key: string, w: number, h: number, draw: Paint) {
    if (this.textures.has(key)) return this.textures.get(key);
    const source = p.createCanvas(Math.ceil(w), Math.ceil(h));
    const c = source.getContext('2d');
    if (!c) throw Error('无法创建离屏画布 ' + key);
    draw(c, source.width, source.height);
    return this.register(key, source);
  }
  begin() {
    this.count = 0;
    this.frame++;
    if (this.ctx) {
      const c = this.ctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#173455';
      c.fillRect(0, 0, p.canvas.width, p.canvas.height);
      c.translate(this.stage.x, this.stage.y);
      c.rotate(this.stage.rotation);
      c.scale(this.ratio, this.ratio);
    }
  }
  image(key: string, x: number, y: number, w: number, h: number, opt: ImageOptions = empty) {
    const asset = this.textures.get(key);
    if (!asset || !w || !h || (opt.alpha ?? 1) <= 0) return;
    const ax = opt.anchorX ?? 0.5,
      ay = opt.anchorY ?? 0.5,
      alpha = opt.alpha ?? 1,
      rot = opt.rotation || 0;
    if (this.gpu) {
      let sprite = this.pool[this.count++];
      if (!sprite) {
        sprite = new Sprite(asset.texture);
        this.stage.addChild(sprite);
        this.pool.push(sprite);
      }
      sprite.visible = true;
      sprite.texture = asset.texture!;
      if (opt.filter) {
        let chain = this.filters.get(opt.filter);
        if (!chain) this.filters.set(opt.filter, (chain = [opt.filter]));
        sprite.filters = chain;
      } else if (sprite.filters) sprite.filters = null;
      sprite.position.set(x, y);
      sprite.anchor.set(ax, ay);
      const sx = (opt.flipX ? -w : w) / asset.w, sy = (opt.flipY ? -h : h) / asset.h;
      if (opt.depthScale) {
        // Decompose scale(1,depth) * rotate(angle) into Pixi's two axis
        // directions. Rotating an already flattened arc would miss its hitbox.
        const c = Math.cos(rot), s = Math.sin(rot), k = opt.depthScale;
        sprite.rotation = Math.atan2(s * k, c);
        sprite.skew.x = sprite.rotation - Math.atan2(s, c * k);
        sprite.scale.set(sx * Math.hypot(c, s * k), sy * Math.hypot(s, c * k));
      } else {
        sprite.skew.x = 0;
        sprite.rotation = rot;
        sprite.scale.set(sx, sy);
      }
      sprite.tint = opt.tint ?? 0xffffff;
      sprite.alpha = alpha;
      sprite.blendMode = opt.add ? BLEND_MODES.ADD : BLEND_MODES.NORMAL;
    } else {
      const c = this.ctx!;
      c.save();
      c.globalAlpha = alpha;
      c.translate(x, y);
      if (opt.depthScale) c.scale(1, opt.depthScale);
      if (rot) c.rotate(rot);
      if (opt.flipX || opt.flipY) c.scale(opt.flipX ? -1 : 1, opt.flipY ? -1 : 1);
      if (opt.add) c.globalCompositeOperation = 'lighter';
      if (key === '$white') {
        c.fillStyle = '#' + (opt.tint ?? 0xffffff).toString(16).padStart(6, '0');
        c.fillRect(-ax * w, -ay * h, w, h);
      } else if (asset.region) {
        const { x: sx, y: sy, width, height } = asset.region;
        c.drawImage(asset.source, sx, sy, width, height, -ax * w, -ay * h, w, h);
      } else c.drawImage(asset.source, -ax * w, -ay * h, w, h);
      c.restore();
    }
  }
  rect(x: number, y: number, w: number, h: number, color: string | number, alpha = 1) {
    this.image('$white', x, y, w, h, { anchorX: 0, anchorY: 0, tint: rgb(color), alpha });
  }
  line(x1: number, y1: number, x2: number, y2: number, t: number, color: string | number, alpha = 1) {
    this.image('$white', x1, y1, Math.hypot(x2 - x1, y2 - y1), t, {
      anchorX: 0,
      tint: rgb(color),
      alpha,
      rotation: Math.atan2(y2 - y1, x2 - x1),
    });
  }
  text(
    value: string | number,
    x: number,
    y: number,
    size: number,
    color = '#fff2cd',
    opt: TextOptions = empty,
  ) {
    const str = String(value);
    if (!str || (opt.alpha ?? 1) <= 0) return;
    const px = Math.round(size * 1.25),
      weight = opt.weight || 'normal';
    const key = ['txt', str, px, color, weight, opt.stroke, opt.serif].join(':');
    let label = this.labels.get(key);
    if (!label) {
      const font = weight + ' ' + px + 'px ' + (opt.serif ? 'serif' : 'sans-serif');
      this.measure.font = font;
      const padding = Math.ceil(px * 0.24);
      const w = Math.ceil(this.measure.measureText(str).width) + padding * 2,
        h = Math.ceil(px * 1.6);
      this.paint(key, w, h, (c) => {
        c.font = font;
        c.textBaseline = 'middle';
        c.textAlign = 'center';
        if (opt.stroke && c.strokeText) {
          c.strokeStyle = opt.stroke;
          c.lineWidth = Math.max(3, px * 0.13);
          c.lineJoin = 'round';
          c.strokeText(str, w / 2, h / 2);
        }
        c.fillStyle = color;
        c.fillText(str, w / 2, h / 2);
      });
      label = { used: this.frame, w: w / 1.25, h: h / 1.25, padding: padding / 1.25 };
      this.labels.set(key, label);
    }
    label.used = this.frame;
    const align = opt.align === 'left' ? 1 : opt.align === 'right' ? -1 : 0;
    const scale = Math.min(1, (opt.maxWidth || Infinity) / label.w);
    this.image(
      key,
      x + align * (label.w / 2 - label.padding) * scale,
      y,
      label.w * scale,
      label.h * scale,
      { alpha: opt.alpha },
    );
  }
  end() {
    // Hide the outer overscan of the animated splash on unusual aspect ratios.
    if (this.offsetX > 0.1 || this.offsetY > 0.1) {
      this.rect(-5000, -5000, 5000, 10900, '#173455');
      this.rect(this.w, -5000, 5000, 10900, '#173455');
      this.rect(0, -5000, this.w, 5000, '#173455');
      this.rect(0, 900, this.w, 5000, '#173455');
    }
    if (this.gpu) {
      for (let i = this.count; i < this.pool.length; i++) this.pool[i].visible = false;
      this.gpu.render(this.stage);
    }
    if (this.labels.size > 115 || this.frame % 180 === 0) {
      for (const [key, label] of this.labels) {
        if (this.frame - label.used < (this.labels.size > 115 ? 3 : 150)) continue;
        this.textures.get(key)?.texture?.destroy(true);
        this.textures.get(key)?.source.dispose?.();
        this.textures.delete(key);
        this.labels.delete(key);
      }
    }
  }
}
