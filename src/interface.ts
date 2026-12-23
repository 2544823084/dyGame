import type { Game, Point } from './game.js';
import type { Scene } from './render.js';
import type { Glyph } from './ornament.js';
import { platform } from './platform.js';
import { motionNames } from './pose.js';
import { previewPose } from './actors.js';
import { prepareArt } from './arena-art.js';
import { titleShimmer, drawAura } from './shaders.js';
import { badge, glyph, gold, ivory, jade, panel } from './ornament.js';

const bold = { weight: 'bold' } as const,
  centerTitle = { serif: true, weight: 'bold' } as const;
const smooth = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(t, 1)), 3);
const accents = [0xffbf62, 0xff6731, 0x67ccff, 0xdb8eff];

type Sheet = 'settings' | 'guide' | 'detail' | '';
type Action = () => void;
export interface Button extends Point {
  id: string;
  w: number;
  h: number;
  fn: Action;
}

export class Interface {
  readonly r: Scene;
  readonly g: Game;
  buttons: Button[] = [];
  sheet: Sheet = '';
  hover = '';
  pressed: { id: string; pointer: number } | null = null;
  previous = -1;
  fade = 1;
  toast = '';
  until = 0;
  demoStart: number | null = null;

  constructor(r: Scene, g: Game) {
    this.r = r;
    this.g = g;
  }
  hit({ x, y }: Point): Button | undefined {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2) return b;
    }
  }
  hot(id: string) {
    return this.pressed?.id === id || this.hover === id;
  }
  add(id: string, x: number, y: number, w: number, h: number, fn: Action) {
    this.buttons.push({ id, x, y, w, h, fn });
    return this.hot(id);
  }
  icon(id: string, name: Glyph, x: number, y: number, d: number, fn: Action) {
    const hot = this.add(id, x, y, d + 8, d + 8, fn);
    badge(this.r, x, y, d, 'nav', hot, 0.94);
    glyph(this.r, name, x, y, d * 0.71);
  }
  button(
    id: string,
    label: string,
    x: number,
    y: number,
    w: number,
    fn: Action,
    primary = false,
    h = 66,
  ) {
    const hot = this.add(id, x, y, w, h, fn);
    panel(this.r, x, y, w, h, primary || hot ? 'active' : 'dark');
    this.r.text(label, x, y, 27, primary || hot ? ivory : gold, { ...centerTitle, maxWidth: w - 8 });
  }
  select(i: number) {
    if (i !== this.g.selected) {
      this.previous = this.g.selected;
      this.g.selected = i;
      this.fade = 0;
    }
  }
  open(id: Sheet) {
    this.sheet = id;
    this.demoStart = null;
    this.hover = '';
    this.buttons = [];
  }
  menu() {
    this.open('');
    this.g.returnMenu();
  }
  start() {
    this.open('');
    this.g.clearInputs();
    this.g.newMatch();
  }
  mute() {
    this.g.muted = !this.g.muted;
  }
  spectator() {
    const g = this.g,
      alive = g.players.filter((p) => p.alive);
    if (alive.length)
      g.observerId = alive[(alive.findIndex((p) => p.id === g.observerId) + 1) % alive.length].id;
  }
  lobby(dt: number) {
    const { r, g } = this,
      t = g.globalT,
      i = g.selected;
    const span = r.right - r.left,
      mid = r.left + Math.min(span * 0.244, 510);
    const s = Math.min(1.04, span / 1500);
    const W = r.w,
      h = 916 + Math.sin(t * 0.55) * 5;
    const splash = (hero: number, a: number) => {
      const width = Math.max(W + 12, h * 1.777);
      const height = Math.max(h, width / 1.96);
      r.image(
        'hero' + hero,
        W / 2 + (W - width) * 0.09 + Math.sin(t * 0.31) * 3,
        450 + (height - h) * 0.17,
        width,
        height,
        { alpha: a },
      );
    };
    this.fade = Math.min(1, this.fade + dt / 0.42);
    if (this.fade < 1 && this.previous >= 0) splash(this.previous, 1);
    splash(i, smooth(this.fade));
    r.image('shade', W * 0.255, 450, W * 0.51, 900, { alpha: 0.35 });
    r.image('dim', W / 2, 774, W, 260, { alpha: 0.85 });
    r.image('dim', W / 2, 78, W, 160, { alpha: 0.37, flipY: true });
    for (let k = 0; k < 48; k++) {
      const phase = (k * 0.23812 + t * (0.043 + (k % 5) * 0.009)) % 1;
      const x = ((k * 227.21) % W) + Math.sin(t * 0.7 + k) * 25 + phase * 48,
        y = 940 - phase * 1010;
      const a = Math.sin(phase * Math.PI) * (0.58 + 0.3 * Math.sin(k + t * 2));
      const d = (k % 4) * 1.7 + 2;
      r.image('halo', x, y, d * 6, d * 6, { alpha: a * 0.47, add: true, tint: accents[i] });
      r.image('sparkle', x, y, d, d * 1.9, { rotation: 0.55 + k * 0.13, alpha: a, add: true });
    }
    const top = r.top + 57;
    glyph(r, 'trophy', r.left + 66, top, 45, { tint: 0xffd178 });
    r.text('夺冠', r.left + 96, top, 24, ivory, { align: 'left', serif: true });
    r.text(g.wins, r.left + 163, top - 1, 30, gold, { ...bold, align: 'left' });
    r.image('hairline', r.left + 123, top + 30, 157, 1.3, { alpha: 0.7 });
    const gap = platform.touch ? 87 : 75,
      d = platform.touch ? 70 : 60;
    let right = r.actionsRight - d / 2 - 32;
    if (!platform.mini) {
      this.icon('fullscreen', 'expand', right, top, d, async () => {
        if (!document.fullscreenEnabled) {
          this.toast = '当前浏览器不支持全屏';
          this.until = g.globalT + 2;
        }
        await platform.fullscreen();
      });
      right -= gap;
    }
    this.icon('sound', g.muted ? 'mute' : 'sound', right, top, d, () => this.mute());
    this.icon('guide', 'guide', right - gap, top, d, () => this.open('guide'));
    // Independent calligraphy textures retain sharp edges without platform fonts.
    const u = mid - 24 * s,
      cy = 205;
    r.image('title', u + 2, cy + 6, 626 * s, 207 * s, { tint: 0x150e06, alpha: 0.78, rotation: -0.04 });
    r.image('title', u, cy, 626 * s, 207 * s, {
      rotation: -0.04,
      filter: titleShimmer(r, g.globalT),
    });
    r.image('inkseal', mid + 274 * s, cy - 7, 38 * s, 74 * s, { rotation: 0.086 });
    r.image('seal1', mid + 275 * s, cy - 22 * s, 30 * s, 38 * s, { rotation: 0.086 });
    r.image('seal2', mid + 272 * s, cy + 8 * s, 30 * s, 38 * s, { rotation: 0.086 });
    r.image('slogan', mid, 342, 306 * s, 46 * s);
    r.image('$white', mid, 342, 6, 6, { rotation: 0.7854, tint: 0xffce65 });
    for (const k of [-1, 1]) {
      r.image('hairline', mid + k * 204 * s, 341, 98 * s, 2.2);
      r.image('$white', mid + k * 166 * s, 341, 7, 7, { rotation: Math.PI / 4, tint: 0xffda8c });
    }
    const cardY = 486,
      gapX = 128 * s;
    for (let j = 0; j < 4; j++) {
      const x = mid + (j - 1.5) * gapX,
        on = i === j;
      const hot = this.add('hero' + j, x, cardY, 124 * s, 174 * s, () => this.select(j));
      const v = s * (on ? 1.075 : hot ? 1.035 : 1),
        y = cardY - (on ? 7 : hot ? 4 : 0);
      if (on)
        r.image('halo', x, y, 235 * v, 246 * v, { alpha: 0.59 + Math.sin(t * 2) * 0.08, add: true });
      r.image('portrait' + j + Number(on), x, y, 110 * v, 142 * v, {
        tint: on || hot ? 0xffffff : 0xe5e8ee,
      });
      r.image('name' + j, x, y + 46 * v, (j === 1 ? 55 : 81) * v, 34 * v);
      if (on) {
        r.image('halo', x, y - 71 * v, 134 * v, 20 * v, { add: true });
        r.image('sparkle', x - 23 * v, y - 71 * v, 44 * v, 44 * v, { add: true, rotation: t * 0.29 });
        r.image('$white', x, y + 71 * v, 14 * v, 14 * v, { rotation: 0.7854, tint: 0xffd57f });
        r.image('$white', x, y + 71 * v, 8 * v, 8 * v, { rotation: 0.7854, tint: 0xa32614 });
      }
    }
    const modeHot = this.add('config', mid, 623, 460 * s, 74, () => this.open('settings'));
    r.image('strip', mid, 622, 518 * s, 59, { alpha: modeHot ? 1 : 0.79 });
    glyph(r, 'people', mid - 163 * s, 622, 38 * s, { tint: 0xfcd798 });
    r.text(g.playerCount + ' 人混战', mid - 81 * s, 622, 25 * s, modeHot ? gold : ivory, centerTitle);
    r.image('$white', mid - 8 * s, 622, 6, 6, { rotation: 0.7854, tint: 0xffcd80 });
    r.text(
      g.gameMode === 'standard' ? '标准模式' : '快速模式',
      mid + 67 * s,
      622,
      25 * s,
      modeHot ? gold : ivory,
      centerTitle,
    );
    glyph(r, 'settings', mid + 159 * s, 623, 38 * s, { tint: 0xffce7c });
    const ty = Math.min(735, r.bottom - 85);
    const hot = this.add('start', mid, ty, 483 * s, 110, () => this.start());
    const k = s * (this.pressed?.id === 'start' ? 0.96 : hot ? 1.035 : 1);
    r.image('halo', mid, ty, 649 * k, 230 * k, {
      alpha: hot ? 0.91 : 0.54 + 0.09 * Math.sin(t * 2.5),
      add: true,
    });
    r.image('cta', mid, ty, 528 * k, 114 * k);
    r.image('start', mid, ty + 3, 228 * k, 58 * k, { tint: 0x5f0d09 });
    r.image('start', mid, ty, 228 * k, 58 * k);
    r.image('halo', mid, ty - 47 * k, 343 * k, 13 * k, { alpha: 0.83, add: true });
    r.image('sparkle', mid + Math.sin(t * 0.64) * 137 * k, ty - 49 * k, 48, 29, {
      alpha: 0.66,
      add: true,
    });
    const infoX = r.right - 199,
      infoY = r.bottom - 115;
    const infoHot = this.add('detail', infoX, infoY, 382, 158, () => this.open('detail'));
    const ix = infoX + 14 * (1 - smooth(this.fade));
    r.image('strip', ix, infoY + 6, 515, 153, { alpha: infoHot ? 1 : 0.85 });
    r.image('name' + i, ix - 24, infoY - 21, i === 1 ? 128 : 193, 79);
    glyph(r, 'info', ix + (i === 1 ? 67 : 103), infoY - 20, 39, { tint: 0xffdc8c });
    r.image('hairline', ix, infoY + 16, 326, 2);
    r.text(g.CHARS[i].weapon + '  ·  ' + g.CHARS[i].skill, ix, infoY + 45, 24, gold, centerTitle);
    if (t < this.until) r.text(this.toast, W / 2, 100, 26, ivory, { stroke: '#071721' });
    if (this.sheet) this.drawSheet();
  }
  shade(x: number, y: number, w: number, h: number, title: string) {
    const r = this.r;
    this.buttons = [];
    r.rect(0, 0, r.w, r.h, '#020d16', 0.78);
    panel(r, x, y, w, h, 'modal', 0.99);
    if (title) {
      r.text(title, x, y - h / 2 + 68, 42, gold, centerTitle);
      r.image('hairline', x, y - h / 2 + 115, w - 80, 2);
    }
  }
  drawSheet() {
    const { r, g, sheet } = this,
      x = r.w / 2;
    if (!sheet) return;
    const close = () => this.open('');
    this.shade(
      x,
      450,
      885,
      708,
      { settings: '对 局 设 置', guide: '玩 法 指 南', detail: '神 将 图 鉴' }[sheet],
    );
    this.icon('close', 'close', x + 372, 164, 57, close);
    if (sheet === 'settings') {
      const label = (s: string, y: number) =>
        r.text(s, x - 326, y, 27, ivory, { align: 'left', ...centerTitle });
      label('对局人数', 276);
      for (let i = 2; i <= 6; i++)
        this.button(
          'count' + i,
          i + ' 人',
          x - 91 + (i - 2) * 97,
          276,
          88,
          () => {
            g.playerCount = i;
          },
          g.playerCount === i,
        );
      label('对局模式', 379);
      this.button(
        'standard',
        '标准 · 5 生命',
        x - 22,
        379,
        227,
        () => {
          g.gameMode = 'standard';
        },
        g.gameMode === 'standard',
      );
      this.button(
        'quick',
        '快速 · 3 生命',
        x + 222,
        379,
        227,
        () => {
          g.gameMode = 'quick';
        },
        g.gameMode === 'quick',
      );
      label('触屏布局', 482);
      this.button(
        'right',
        '右手投掷',
        x - 22,
        482,
        227,
        () => {
          g.leftHand = false;
        },
        !g.leftHand,
      );
      this.button(
        'left',
        '左手投掷',
        x + 222,
        482,
        227,
        () => {
          g.leftHand = true;
        },
        g.leftHand,
      );
      label('打击震屏', 585);
      this.button(
        'normalShake',
        '标准',
        x - 22,
        585,
        227,
        () => {
          g.reducedShake = false;
        },
        !g.reducedShake,
      );
      this.button(
        'lowShake',
        '关闭',
        x + 222,
        585,
        227,
        () => {
          g.reducedShake = true;
        },
        g.reducedShake,
      );
      r.text('单人对战 ' + (g.playerCount - 1) + ' 名电脑对手，先赢两回合夺冠', x, 658, 23, '#c4d7c9');
    } else if (sheet === 'detail') {
      const c = g.CHARS[g.selected];
      prepareArt(r);
      const { actor, name, time } = previewPose(g, this.demoStart);
      const cx = x - 224,
        cy = 416,
        tint = accents[g.selected],
        t = g.globalT;
      const casting = name === 'charge' || name === 'skill' || name === 'parry' || name === 'recall';
      r.image('halo', cx, cy, 420, 420, { alpha: 0.7, add: true, tint });
      r.image('arena:sigil', cx, cy, 329, 329, { alpha: 0.41, add: true, tint, rotation: t * 0.19 });
      r.image('arena:base', cx, cy + 124, 234, 50, { alpha: 0.72, add: true, tint });
      if (casting) drawAura(r, cx, cy, 354, t, tint, 0.88, name === 'recall');
      for (let i = 0; i < 14; i++) {
        const k = (i * 0.61 + t * 0.38) % 1;
        const px = cx + Math.sin(i * 14.38 + k * 0.42) * 151,
          py = cy + 146 - k * 257;
        r.image('sparkle', px, py, 15, 15, { alpha: Math.sin(k * Math.PI) * 0.87, add: true, tint });
      }
      actor.draw(r, cx, cy, 276, 1);
      const mount = actor.mount(cx, cy, 276, 1, undefined, 1.54);
      const flight =
        name === 'throw'
          ? Math.min(1, time / 0.24)
          : name === 'recall'
            ? Math.max(0, 1 - time / 0.21)
            : 0;
      const size = mount.width * (1 - flight * 0.45);
      if (flight < 1)
        r.image(
          'arena:weapon' + g.selected,
          mount.x + flight * 62,
          mount.y - flight * 85,
          size,
          (size * 2) / 3,
          {
            rotation: mount.rotation + flight * Math.PI * 2,
            alpha: 1 - flight * flight,
          },
        );
      if (casting) {
        r.image('sparkle', cx + (actor.grip.x * 276) / 192, cy + (actor.grip.y * 276) / 192, 98, 98, {
          rotation: t * 4,
          add: true,
          tint,
          alpha: 0.65 + 0.22 * Math.sin(time * 15),
        });
      }
      r.image('name' + g.selected, cx, 613, c.name.length * 48, 64);
      for (const dir of [-1, 1]) {
        const px = cx + dir * 132;
        const hot = this.add(dir < 0 ? 'prevHero' : 'nextHero', px, 613, 69, 74, () =>
          this.select((g.selected + dir + 4) % 4),
        );
        badge(r, px, 613, 48, 'nav', hot, 0.88);
        glyph(r, 'arrow', px, 613, 38, { flipX: dir < 0 });
      }
      const playing = this.demoStart !== null;
      this.button(
        'reel',
        playing ? '停止演示' : '招式演示',
        cx,
        725,
        254,
        () => {
          this.demoStart = playing ? null : g.globalT;
        },
        false,
        70,
      );
      if (playing) r.text(motionNames[name], x, 726, 27, jade, centerTitle);
      this.button('done', '选 定', x + 224, 725, 254, close, true, 70);
      const line = (msg: string, y: number, col: string, size = 26) =>
        r.text(msg, x - 28, y, size, col, { align: 'left', maxWidth: 405 });
      line('本命神兵   ' + c.weapon, 285, gold, 31);
      line('天赋   ' + c.passive, 352, ivory);
      r.image('hairline', x + 154, 395, 434, 2);
      line('神技   ' + c.skill + '   ·   ' + c.cd + ' 秒', 451, jade, 29);
      line(c.desc, 516, ivory);
      line(c.tip, 579, gold);
    } else {
      const hints = platform.touch
        ? [
            ['移动', '左侧摇杆移动，拖动右侧空白处调整朝向。'],
            ['投掷', '按住神兵键蓄力，拖动瞄准，松手投出。'],
            ['召回', '侧移后再点神兵键，让回程穿过对手。'],
            ['反击', '迎面挥击可弹反，闪避能躲开追击。'],
            ['夺兵', '神兵相撞会落地。靠近拾回，或扣押敌兵 5 秒。'],
          ]
        : [
            ['移动', 'WASD 移动，鼠标或方向键瞄准。'],
            ['投掷', '按住左键或 K 蓄力，松开投出，金色墙面可反弹。'],
            ['召回', '侧移后再点左键或 K，让回程穿过对手。'],
            ['反击', 'J 迎面挥击弹反，空格闪避，Q 使用神技。'],
            ['夺兵', 'E 拾回或扣押敌兵 5 秒，也能拾取法宝，R 使用。'],
          ];
      hints.push(['双阙', '过桥抢法宝，踏青阵加速。神兵能飞越云隙。']);
      hints.forEach(([label, msg], i) => {
        const y = 258 + i * 65;
        r.text(label, x - 331, y, 29, gold, centerTitle);
        r.text(msg, x - 252, y, 25, ivory, { align: 'left', maxWidth: 637 });
      });
      r.text('先赢两回合夺冠  ·  空手连击两次可击落对手神兵', x, 652, 25, jade);
    }
    if (sheet !== 'detail')
      this.button('done', sheet === 'guide' ? '明白了' : '确 定', x, 730, 320, close, true, 70);
  }
  pause() {
    const { r, g } = this,
      x = r.w / 2;
    this.shade(x, 450, 692, 622, '对 局 暂 停');
    r.text(
      '第 ' +
        g.round +
        ' 回合     ·     ' +
        g.fmt(g.roundT) +
        '     ·     存活 ' +
        g.aliveCount() +
        ' 人',
      x,
      301,
      25,
      ivory,
    );
    this.button('resume', '继续对局', x, 392, 464, () => g.resumeGame(), true, 82);
    this.button('mute', g.muted ? '音效已关闭' : '音效已开启', x - 122, 491, 224, () => this.mute());
    this.button('shake', g.reducedShake ? '震屏已关闭' : '震屏已开启', x + 122, 491, 224, () => {
      g.reducedShake = !g.reducedShake;
    });
    this.button('restart', '重新挑战', x, 581, 464, () => this.start());
    this.button('menu', '返回选将', x, 672, 464, () => this.menu());
  }
  result() {
    const { r, g } = this,
      win = g.roundWinner === 0,
      tie = g.roundWinner === null;
    const final = g.state === 'matchover';
    const winner = g.roundWinner === null ? undefined : g.players[g.roundWinner];
    const panoramic = final && winner !== undefined && r.right - r.left >= 1460;
    const x = panoramic ? r.left + 454 : r.w / 2;
    const who = win ? '你' : winner ? '0' + (winner.id + 1) + ' 号 · ' + g.CHARS[winner.char].name : '';
    const top = final ? 60 : 150;
    if (panoramic) {
      // Award scene. Keep the winner visible alongside the local player's stats.
      const width = Math.max(1640, r.w * 1.02);
      r.image('hero' + winner.char, r.w / 2 + 6, 445, width, Math.max(929, width / 2));
      r.image('dim', r.w / 2, 740, r.w, 330);
      r.image('shade', r.w * 0.32, 450, r.w * 0.64, 900);
      panel(r, x, 450, 822, 780, 'modal', 0.955);
      const cx = r.right - 232,
        cy = r.bottom - 125;
      r.image('strip', cx, cy, 540, 165);
      r.text('本 局 魁 首', cx, cy - 41, 24, gold, centerTitle);
      r.image('hairline', cx, cy - 12, 276, 2);
      r.image('name' + winner.char, cx, cy + 30, winner.char === 1 ? 116 : 174, 74);
      for (let i = 0; i < 25; i++) {
        const t = (g.globalT * 0.1 + i * 0.371) % 1;
        const px = 875 + ((i * 273) % (r.w - 900)) + Math.sin(t * 3 + i) * 42,
          py = 890 - t * 910;
        r.image('sparkle', px, py, 8 + (i % 8), 19 + (i % 6), {
          alpha: Math.sin(t * Math.PI),
          rotation: i + t,
          add: true,
        });
      }
    } else this.shade(x, 450, 928, 900 - top * 2, '');
    r.text(final ? '封 神 战 报' : '第 ' + g.round + ' 回 合', x, top + 56, 29, gold, centerTitle);
    r.image('hairline', x, top + 89, 690, 2);
    r.image('halo', x, top + 156, 550, 219, {
      alpha: win ? 0.77 : 0.28,
      add: true,
      tint: win ? 0xffda58 : 0x82e0f7,
    });
    if (tie) r.text('同归于尽', x, top + 160, 61, ivory, centerTitle);
    else {
      const entry = final || g.reducedShake ? 1 : smooth((4 - g.roundEndT) * 3.6);
      const scale = 1.5 - entry * 0.5;
      r.image(win ? 'victory' : 'loss', x, top + 162, 189 * scale, 122 * scale, {
        tint: win ? 0xffdb81 : 0xcfe6ea,
        alpha: entry,
      });
      if (win)
        r.image('sparkle', x + 80 + Math.sin(g.globalT) * 7, top + 113, 40, 40, {
          rotation: g.globalT * 0.57,
          add: true,
        });
    }
    r.text(
      tie ? '本回合不计分' : who + (final ? '  率先赢下两回合' : '  赢得本回合'),
      x,
      top + 245,
      27,
      ivory,
    );
    const detail = final ? '本局称号  ·  ' + g.matchTitle() : g.deathReason();
    if (detail) r.text(detail, x, top + 291, 26, win ? gold : jade);
    if (final) {
      const data = g.matchStats[0];
      const stats: [string, number][] = [
        ['伤害', data.damage],
        ['命中', data.hits],
        ['淘汰', data.kills],
        ['弹反', data.parries],
        ['拾取', data.pickups],
        ['胜局', data.rounds],
      ];
      stats.forEach(([label, n], j) => {
        const dx = x + (j - 2.5) * 132;
        r.text(label, dx, 424, 24, '#b8cecc');
        r.text(n, dx, 472, 36, gold, bold);
      });
      r.image('hairline', x, 516, 782, 2);
    }
    g.players.forEach((player, j) => {
      const columns = Math.min(3, g.players.length);
      const dx = x + ((j % columns) - (columns - 1) / 2) * 261,
        dy = (final ? 570 : 513) + Math.floor(j / columns) * 65;
      r.image('portrait' + player.char + '0', dx - 91, dy, 43, 55);
      r.text(
        (j ? '0' + (j + 1) + ' 号' : '你') + '  ·  ' + g.scores[j] + ' 胜',
        dx + 18,
        dy,
        24,
        j === g.roundWinner ? gold : ivory,
      );
    });
    if (final) {
      this.button('rematch', '再来一局', x - 181, 743, 326, () => this.start(), true, 78);
      this.button('menu', '返回选将', x + 181, 743, 326, () => this.menu(), false, 78);
    } else {
      const label = g.roundWinner !== null && g.scores[g.roundWinner] >= 2 ? '查看战报' : '下一回合';
      this.button(
        'next',
        label + '  ·  ' + Math.ceil(g.roundEndT) + ' 秒',
        x,
        666,
        390,
        () => g.nextRound(),
        true,
        78,
      );
    }
  }
}
