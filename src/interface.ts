import type { Game, Point } from './game.js';
import type { Scene } from './render.js';
import type { Glyph } from './ornament.js';
import { platform } from './platform.js';
import { motionNames } from './pose.js';
import { previewPose } from './actors.js';
import { heldWeapon, prepareArt } from './arena-art.js';
import { titleShimmer, drawAura } from './shaders.js';
import { accents, badge, glyph, gold, ink, ivory, panel } from './ornament.js';
import { SIGHT_RADIUS } from './vision.js';
import { drawMascot } from './mascots.js';

const bold = { weight: 'bold' } as const,
  centerTitle = { weight: '900' } as const;
const smooth = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(t, 1)), 3);
const sea = '#166878', coral = '#bb3243';
const pageSize = 4;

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
    h = 86,
  ) {
    const hot = this.add(id, x, y, w, h, fn);
    const dy = this.pressed?.id === id ? 3 : hot ? -3 : 0;
    panel(this.r, x, y + dy, w, h, primary ? 'active' : hot ? 'dark' : 'light');
    this.r.text(label, x, y + dy - 2, h >= 82 ? 32 : 27, hot && !primary ? ivory : ink, {
      ...centerTitle, maxWidth: w - 10,
    });
  }
  select(index: number) {
    const count = this.g.CHARS.length;
    const i = (index + count) % count;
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
  beach() {
    const { r, g } = this;
    const t = g.globalT;
    r.image('lobby:beach', r.w / 2, 450, r.viewportWidth, r.viewportHeight);
    for (let k = 0; k < 7; k++) {
      const px = ((k * 369 + t * (7 + k)) % (r.w + 480)) - 240;
      const w = 145 + (k * 73 % 232);
      r.image('lobby:cloud', px, 83 + (k * 97 % 131), w, .36 * w, { alpha: .85 });
    }
    for (const side of [-1, 1]) {
      const x = r.w / 2 + side * r.viewportWidth / 2;
      const w = Math.min(460, r.w * .25);
      r.image('lobby:flags', x + side * -.5 * w, 59, w, w * .41, { flipX: side > 0 });
      r.image('lobby:flowers', x - side * w * .45, (r.h + r.viewportHeight) / 2, w, w * .65, {
        anchorY: 1, flipX: side > 0,
      });
    }
    for (let k = 0; k < 28; k++) {
      const x = ((k * 597) % r.w), y = 397 + (k * 47 % 120);
      const d = 18 * Math.max(0, Math.sin(t * 2.1 + k * 0.73));
      r.image('sparkle', x, y, d, d * 1.4);
    }
  }

  private rosterActions(mid: number, y: number, first: number) {
    const { r, g } = this;
    const c = g.CHARS[g.selected];
    const hasMore = g.CHARS.length > pageSize;
    const infoX = hasMore ? mid - 292 : mid;
    const hot = this.add('detail', infoX, y, 448, 96, () => this.open('detail'));
    panel(r, infoX, y, 448, 96, hot ? 'active' : 'dark');
    r.text(c.weapon + '  ·  ' + c.skill, infoX - 52, y - 3, 29, hot ? ink : ivory, {
      ...bold, maxWidth: 295,
    });
    r.text('图鉴  ›', infoX + 151, y - 3, 29, hot ? ink : gold, bold);
    if (!hasMore) return;

    // Show the other group here. Each portrait picks that hero directly.
    const next = first + pageSize < g.CHARS.length ? first + pageSize : 0;
    const count = Math.min(pageSize, g.CHARS.length - next);
    const swap = this.add('switchGroup', mid + 432, y, 168, 96, () => this.select(next));
    panel(r, mid + 238, y, 556, 96, swap ? 'active' : 'light');
    const step = 376 / count;
    for (let slot = 0; slot < count; slot++) {
      const id = next + slot;
      const x = mid - 28 + (slot + .5) * step;
      const focus = this.add('hero' + id, x, y, step, 96, () => this.select(id));
      const size = focus ? 96 : 86;
      r.image('face' + id, x, y - (focus ? 8 : 3), size, size);
    }
    r.rect(mid + 348, y - 26, 3, 46, ink, .22);
    r.text('换一组', mid + 403, y - 3, 28, ink, centerTitle);
    badge(r, mid + 474, y - 3, 50, 'aqua', swap);
    glyph(r, 'arrow', mid + 474, y - 3, 40);
  }

  lobby(dt: number) {
    const { r, g } = this,
      t = g.globalT,
      i = g.selected,
      mid = (r.left + r.right) / 2;
    this.beach();
    const span = r.right - r.left;
    const top = r.top + 61;
    panel(r, r.left + 127, top, 200, 68);
    glyph(r, 'trophy', r.left + 69, top - 4, 46, { tint: 0xffdf52 });
    r.text('夺冠', r.left + 123, top - 1, 23, ivory, bold);
    r.text(g.wins, r.left + 182, top - 4, 31, gold, { ...bold, maxWidth: 47 });
    const gap = r.touch ? 118 : 83,
      d = r.touch ? 96 : 70;
    let right = r.actionsRight - d / 2 - 26;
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
    // On small mini-host screens the system capsule takes the top right.
    // Move the guide next to the trophy before it can hide behind the logo.
    const desiredWidth = Math.min(574, span * .428);
    const guideLeft = right - gap - d / 2 < mid + desiredWidth / 2 + 12;
    const guideX = guideLeft ? r.left + 227 + gap - d / 2 : right - gap;
    this.icon('guide', 'guide', guideX, top, d, () => this.open('guide'));
    const titleWidth = guideLeft
      ? Math.min(desiredWidth, 2 * Math.min(mid - guideX, right - mid) - d - 24)
      : desiredWidth;
    const titleY = 129 + 3 * Math.sin(t * 1.5);
    r.image('lobby:logo', mid, titleY, titleWidth, titleWidth * 290 / 822, {
      rotation: -.052, filter: titleShimmer(r, t),
    });
    const first = Math.floor(i / pageSize) * pageSize;
    const shown = Math.min(pageSize, g.CHARS.length - first);
    const gapX = Math.min(350, (span - 92) / pageSize);
    const ty = Math.min(786, r.bottom - 69);
    const stageY = ty - 284;
    const scale = Math.min(gapX / 350, (stageY - 215) / 308);
    const hitHeight = stageY + 94 - 220;
    this.fade = Math.min(1, this.fade + dt / .25);
    for (let slot = 0; slot < shown; slot++) {
      const j = first + slot;
      const x = mid + (slot - (shown - 1) / 2) * gapX;
      const on = i === j;
      const hot = this.add('hero' + j, x, 220 + hitHeight / 2, gapX - 6, hitHeight, () => this.select(j));
      const lift = on ? smooth(this.fade) : j === this.previous ? 1 - smooth(this.fade) : 0;
      const y = stageY - 7 * lift - (hot ? 4 : 0);
      const diameter = scale * (300 + 32 * lift + (hot ? 6 : 0));
      const cy = y - diameter * .418 + 6 * Math.sin(t * 2.85 + j * 1.56);
      if (on) {
        r.image('lobby:burst', x, cy + 18, diameter * 1.3, diameter * 1.14, {
          alpha: .8, rotation: .08 * Math.sin(t * 1.6),
        });
      }
      r.image('lobby:shadow', x, stageY + 48, gapX * .89, 55 * scale, { alpha: .23 });
      r.image('lobby:stage' + j, x, y + 10, gapX * .9, 98 * scale);
      const cheer = on && this.fade < 1;
      const hop = cheer ? Math.sin(this.fade * Math.PI) : 0;
      r.image((cheer ? 'cheer' : 'mascot') + j, x, cy - 18 * hop, diameter, diameter, {
        rotation: .025 * Math.sin(t * 2.6 + j) - .08 * hop,
      });
      if (on) {
        for (let a = 0; a < 4; a++) {
          const sx = x + (a % 2 ? 1 : -1) * diameter * (.35 + a * .025);
          const sy = cy - diameter * .28 + (a > 1 ? diameter * .42 : 0);
          const size = 27 + Math.sin(t * 4 + a) * 10;
          r.image('sparkle', sx, sy, size, size * 1.28);
        }
      }
      const nameY = stageY + 62;
      panel(r, x, nameY, on ? 209 : 168, 64, on ? 'active' : 'light');
      r.text(g.CHARS[j].name, x - (on ? 16 : 0), nameY - 1, 31, ink, centerTitle);
      if (on) {
        badge(r, x + 67, nameY - 3, 41, 'aqua');
        glyph(r, 'check', x + 67, nameY - 4, 34);
      }
    }

    this.rosterActions(mid, ty - 126, first);

    const configX = mid - 292, startX = mid + 238;
    const modeHot = this.add('config', configX, ty, 448, 112, () => this.open('settings'));
    panel(r, configX, ty, 448, 112, modeHot ? 'active' : 'light');
    r.text(g.playerCount + ' 人混战  ·  ' + (g.gameMode === 'standard' ? '标准' : '快速'),
      configX - 32, ty - 3, 35, ink, centerTitle);
    badge(r, configX + 158, ty - 5, 68);
    glyph(r, 'settings', configX + 158, ty - 7, 54);
    const hot = this.add('start', startX, ty, 556, 116, () => this.start());
    const by = ty + (this.pressed?.id === 'start' ? 6 : hot ? -6 : 0);
    panel(r, startX, by, 556, 116, 'cta');
    r.text('开始对战', startX - 28, by - 1, 49, ivory, { ...centerTitle, stroke: '#a62d42' });
    glyph(r, 'arrow', startX + 130, by - 5, 62);
    glyph(r, 'arrow', startX + 157, by - 5, 62, { alpha: .55 });
    r.image('sparkle', startX - 166, by - 43, 34, 40, { rotation: t });
    if (t < this.until) r.text(this.toast, mid, 220, 26, ivory, { stroke: ink });
    if (this.sheet) this.drawSheet();
  }
  shade(x: number, y: number, w: number, h: number, title: string) {
    const r = this.r;
    this.buttons = [];
    r.rect(0, 0, r.w, r.h, ink, 0.64);
    panel(r, x, y, w, h, 'modal', 0.99);
    if (title) {
      panel(r, x, y - h / 2 + 48, 346, 92, 'active');
      r.text(title, x, y - h / 2 + 46, 37, ink, centerTitle);
    }
  }
  private joystickOptions(x: number, y: number) {
    const { g } = this;
    this.button('joy-follow', '跟随摇杆', x - 171, y, 318, () => {
      g.joystickMode = 'follow';
    }, g.joystickMode === 'follow');
    this.button('joy-fixed', '固定摇杆', x + 171, y, 318, () => {
      g.joystickMode = 'fixed';
    }, g.joystickMode === 'fixed');
  }
  private settings(x: number, y: number) {
    const { r, g } = this;
    const label = (s: string, row: number) =>
      r.text(s, x - 437, row - 2, 32, ink, { align: 'left', ...centerTitle });
    const left = x - 71, right = x + 271;
    label('对局人数', y - 233);
    for (let i = 2; i <= 6; i++) {
      this.button('count' + i, i + ' 人', x - 172 + (i - 2) * 136, y - 233, 116, () => {
        g.playerCount = i;
      }, g.playerCount === i);
    }
    label('对局模式', y - 130);
    this.button('standard', '标准 · 5 生命', left, y - 130, 318, () => {
      g.gameMode = 'standard';
    }, g.gameMode === 'standard');
    this.button('quick', '快速 · 3 生命', right, y - 130, 318, () => {
      g.gameMode = 'quick';
    }, g.gameMode === 'quick');
    label('触屏布局', y - 27);
    this.button('right', '右手投掷', left, y - 27, 318, () => {
      g.leftHand = false;
    }, !g.leftHand);
    this.button('left', '左手投掷', right, y - 27, 318, () => {
      g.leftHand = true;
    }, g.leftHand);
    label('移动方式', y + 76);
    this.joystickOptions(x + 100, y + 76);
    label('战斗反馈', y + 179);
    this.button('vibration', g.vibration ? '震动 · 开' : '震动 · 关', left, y + 179, 318, () => {
      g.vibration = !g.vibration;
    }, g.vibration);
    this.button('shake', g.reducedShake ? '精简动效' : '完整动效', right, y + 179, 318, () => {
      g.reducedShake = !g.reducedShake;
    }, !g.reducedShake);
    r.text('单人对战 ' + (g.playerCount - 1) + ' 名电脑对手，先赢两回合夺冠', x, y + 247, 26, sea);
  }
  drawSheet() {
    const { r, g, sheet } = this,
      x = (r.left + r.right) / 2;
    if (!sheet) return;
    const close = () => this.open('');
    const y = sheet === 'settings' ? (r.top + r.bottom) / 2 : 450;
    const height = sheet === 'settings' ? 788 : 750;
    this.shade(
      x,
      y,
      1032,
      height,
      { settings: '对 局 设 置', guide: '玩 法 指 南', detail: '神 将 图 鉴' }[sheet],
    );
    // Keep the close button clear of the system capsule and the title.
    const closeX = Math.min(x + 439, r.actionsRight - 54);
    this.icon('close', 'close', closeX > x + 240 ? closeX : x - 439, y - height / 2 + 63, 90, close);
    if (sheet === 'settings') {
      this.settings(x, y);
    } else if (sheet === 'detail') {
      const c = g.CHARS[g.selected];
      prepareArt(r);
      const { actor, name, time } = previewPose(g, this.demoStart);
      const cx = x - 224,
        cy = 416,
        tint = parseInt(accents[g.selected].slice(1), 16),
        t = g.globalT;
      const casting = name === 'charge' || name === 'skill' || name === 'parry' || name === 'recall';
      r.image('lobby:burst', cx, cy, 395, 395, { rotation: t * .19 });
      r.image('lobby:stage' + g.selected, cx, cy + 125, 259, 74);
      r.image('lobby:shadow', cx, cy + 156, 225, 38, { alpha: .22 });
      if (casting) drawAura(r, cx, cy, 354, t, tint, 0.88, name === 'recall');
      for (let i = 0; i < 14; i++) {
        const k = (i * 0.61 + t * 0.38) % 1;
        const px = cx + Math.sin(i * 14.38 + k * 0.42) * 151,
          py = cy + 146 - k * 257;
        r.image('sparkle', px, py, 15, 15, { alpha: Math.sin(k * Math.PI) * 0.87, add: true, tint });
      }
      drawMascot(r, actor, g.selected, cx, cy, 276, 1);
      const flight =
        name === 'throw'
          ? Math.min(1, time / 0.24)
          : name === 'recall'
            ? Math.max(0, 1 - time / 0.21)
            : 0;
      if (flight < 1) heldWeapon(r, actor, g.selected, cx, cy, 276, 1, { flight, scale: 1.54 });
      if (casting) {
        r.image('sparkle', cx + (actor.grip.x * 276) / 192, cy + (actor.grip.y * 276) / 192, 98, 98, {
          rotation: t * 4,
          add: true,
          tint,
          alpha: 0.65 + 0.22 * Math.sin(time * 15),
        });
      }
      r.text(c.name, cx, 613, 40, ink, centerTitle);
      r.text((g.selected + 1) + ' / ' + g.CHARS.length, cx, 655, 23, sea, bold);
      for (const dir of [-1, 1]) {
        const px = cx + dir * 145;
        const hot = this.add(dir < 0 ? 'prevHero' : 'nextHero', px, 613, 100, 100, () =>
          this.select(g.selected + dir),
        );
        badge(r, px, 613, 84, 'nav', hot, 0.94);
        glyph(r, 'arrow', px, 613, 58, { flipX: dir < 0 });
      }
      const playing = this.demoStart !== null;
      this.button(
        'reel',
        playing ? '停止演示' : '招式演示',
        cx,
        736,
        298,
        () => {
          this.demoStart = playing ? null : g.globalT;
        },
        false,
        90,
      );
      if (playing) r.text(motionNames[name], x, 736, 27, sea, { ...centerTitle, maxWidth: 133 });
      this.button('done', '选 定', x + 224, 736, 298, close, true, 90);
      const line = (msg: string, y: number, col: string, size = 30) =>
        r.text(msg, x - 28, y, size, col, { align: 'left', maxWidth: 475 });
      line('本命神兵   ' + c.weapon, 285, coral, 31);
      line('天赋   ' + c.passive, 352, ink);
      r.rect(x - 28, 395, 394, 3, ink, .15);
      line('神技   ' + c.skill + '   ·   ' + c.cd + ' 秒', 451, sea, 29);
      line(c.desc, 516, ink);
      line(c.tip, 579, coral);
    } else {
      const hints = r.touch
        ? [
            ['移动', '摇杆移动，拖动空白处转向。暂停可切换摇杆。'],
            ['投掷', '轻点即投，按住拖动瞄准。蓄力越足，飞得越快越远。'],
            ['召回', '飞行中或停驻后点「召回」，神兵不会自动回手。'],
            ['反击', '迎面挥击可弹反，闪避能躲开追击。'],
            ['夺兵', '神兵被击落须靠近拾取，也能扣押敌兵 5 秒。'],
          ]
        : [
            ['移动', 'WASD 移动，鼠标或方向键瞄准。'],
            ['投掷', '轻点左键或 K 即投，蓄力可加速增程，右键取消。'],
            ['召回', '飞行中或停驻后用左键、右键或 K 手动召回。'],
            ['反击', 'J 迎面挥击弹反，空格闪避，Q 使用神技。'],
            ['夺兵', '神兵被击落须靠近按 E 拾取，也能扣押敌兵 5 秒。'],
          ];
      hints.splice(2, 0, ['满蓄', `按住 ${g.C.fullCharge}～${g.C.fullEnd} 秒满蓄，继续按住威力衰减。`]);
      hints.push(['法宝', '金菱标出法宝刷新点。' + (r.touch ? '抢占两翼，拾取后点按使用。' : '两翼争夺，E 拾取，R 使用。')]);
      hints.push(['视野', `${SIGHT_RADIUS} 米外隐藏对手。远处投掷会标出起点和方向。`]);
      hints.push(['地形', '四边相通，冰滑桥稳。青纹墙会移动，人可穿墙。']);
      hints.push(['借墙', '金色长边反弹，深色短端截停。看紫线绕过掩体。']);
      hints.push(['传送', '同色门双向相通，走入即传。出口在圈外时入口关闭。']);
      hints.push(['冷却', '每人冷却 3 秒。先离开门圈，再走入才能传送。']);
      hints.forEach(([label, msg], i) => {
        const y = 210 + i * 37;
        r.text(label, x - 392, y, 29, coral, centerTitle);
        r.text(msg, x - 317, y, 28, ink, { align: 'left', maxWidth: 748 });
      });
      r.text('反弹命中扣 2 点，满蓄扣 3 点  ·  先赢两回合夺冠', x, 662, 25, sea);
    }
    if (sheet !== 'detail')
      this.button('done', sheet === 'guide' ? '明白了' : '确 定', x,
        sheet === 'guide' ? 740 : y + 320, 392, close, true, 90);
  }
  pause() {
    const { r, g } = this,
      x = (r.left + r.right) / 2,
      y = (r.top + r.bottom) / 2;
    this.shade(x, y, 812, 710, '对 局 暂 停');
    r.text(
      '第 ' +
        g.round +
        ' 回合     ·     ' +
        g.fmt(g.roundT) +
        '     ·     存活 ' +
        g.aliveCount() +
        ' 人',
      x,
      y - 208,
      29,
      ink,
    );
    this.button('resume', '继续对局', x, y - 115, 660, () => g.resumeGame(), true, 100);
    this.joystickOptions(x, y);
    const tip = g.joystickMode === 'follow'
      ? '在' + (g.leftHand ? '右' : '左') + '下方按住滑动，摇杆跟随手指移动'
      : '摇杆位置固定，按住外圈即可移动';
    r.text(tip, x, y + 73, 26, sea);
    this.button('mute', g.muted ? '音效关' : '音效开', x - 228, y + 152, 204, () => this.mute(), !g.muted);
    this.button('vibration', g.vibration ? '震动开' : '震动关', x, y + 152, 204, () => {
      g.vibration = !g.vibration;
    }, g.vibration);
    this.button('shake', g.reducedShake ? '精简动效' : '完整动效', x + 228, y + 152, 204, () => {
      g.reducedShake = !g.reducedShake;
    }, !g.reducedShake);
    this.button('restart', '重新挑战', x - 171, y + 262, 318, () => this.start());
    this.button('menu', '返回选将', x + 171, y + 262, 318, () => this.menu());
  }
  get panoramicResult() {
    return this.g.state === 'matchover' && this.g.roundWinner !== null &&
      this.r.right - this.r.left >= 1220;
  }

  result() {
    const { r, g } = this;
    const final = g.state === 'matchover';
    const win = g.roundWinner === 0;
    const winner = g.roundWinner === null ? undefined : g.players[g.roundWinner];
    const panoramic = this.panoramicResult && winner;
    const x = panoramic ? r.left + 460 : (r.left + r.right) / 2;
    const top = final ? 60 : 148;
    if (panoramic) {
      this.beach();
      const heroX = (x + 430 + r.right) / 2;
      const size = Math.min(530, r.right - x - 432);
      r.image('lobby:burst', heroX, 393, size * 1.4, size * 1.4, { rotation: g.globalT * .23 });
      r.image('lobby:stage' + winner.char, heroX, 588, size * .93, size * .29);
      r.image('lobby:shadow', heroX, 627, size * .77, size * .12, { alpha: .23 });
      r.image('mascot' + winner.char, heroX, 583 - size * .42 + Math.sin(g.globalT * 3) * 10, size, size);
      panel(r, heroX, 707, 304, 80);
      glyph(r, 'trophy', heroX - 107, 702, 50, { tint: 0xffdd34 });
      r.text('冠军  ' + g.CHARS[winner.char].name, heroX + 23, 702, 29, gold, centerTitle);
      for (let i = 0; i < 55; i++) {
        const px = (i * 271) % r.w + 36 * Math.sin(g.globalT + i);
        const py = (i * 399 + 123 * g.globalT) % 945 - 24;
        r.image('$white', px, py, 11, 16, {
          tint: parseInt(accents[i % accents.length].slice(1), 16), rotation: i + g.globalT * 3,
        });
      }
      panel(r, x, 450, 850, 780, 'modal');
    } else {
      this.shade(x, 450, 850, 900 - top * 2, '');
    }
    const head = final ? '封神战报' : '第 ' + g.round + ' 回合';
    const verdict = !winner ? '同归于尽' : win ? (final ? '夺冠啦！' : '拿下一局！') :
      final ? '挑战结束' : '惜败一局';
    panel(r, x, top + 49, 310, 79, 'dark');
    r.text(head, x, top + 47, 30, ivory, centerTitle);
    const k = final || g.reducedShake ? 1 : smooth((4 - g.roundEndT) * 3.6);
    r.text(verdict, x, top + 151, 64 + Math.round(12 * (1 - k)), win ? coral : sea, centerTitle);
    const who = win ? '你' : winner ? '0' + (winner.id + 1) + ' 号 · ' + g.CHARS[winner.char].name : '';
    r.text(winner ? who + (final ? '  率先赢下两回合' : '  赢得本回合') : '本回合不计分',
      x, top + 222, 27, ink, bold);
    const detail = final ? '本局称号  ·  ' + g.matchTitle() : g.deathReason();
    if (detail) r.text(detail, x, top + 269, 26, sea);
    if (final) {
      const data = g.matchStats[0];
      const stats: [string, number][] = [
        ['伤害', data.damage], ['命中', data.hits], ['淘汰', data.kills],
        ['弹反', data.parries], ['拾取', data.pickups], ['胜局', data.rounds],
      ];
      panel(r, x, 439, 761, 125, 'light');
      stats.forEach(([label, n], j) => {
        const dx = x + (j - 2.5) * 122;
        r.text(label, dx, 412, 24, sea, bold);
        r.text(n, dx, 459, 36, ink, bold);
      });
    }
    const columns = Math.min(3, g.players.length);
    g.players.forEach((player, j) => {
      const dx = x + ((j % columns) - (columns - 1) / 2) * 256;
      const dy = (final ? 553 : 489) + Math.floor(j / columns) * 71;
      panel(r, dx, dy, 237, 65, j === g.roundWinner ? 'active' : 'light');
      r.image('face' + player.char, dx - 76, dy - 4, 62, 62);
      r.text((j ? '0' + (j + 1) + ' 号' : '你') + '  ·  ' + g.scores[j] + ' 胜',
        dx + 25, dy - 1, 24, ink, bold);
    });
    if (final) {
      this.button('rematch', '再来一局', x - 181, 743, 326, () => this.start(), true, 94);
      this.button('menu', '返回选将', x + 181, 743, 326, () => this.menu(), false, 94);
    } else {
      const label = winner && g.scores[winner.id] >= 2 ? '查看战报' : '下一回合';
      this.button('next', label + '  ·  ' + Math.ceil(g.roundEndT) + ' 秒',
        x, 664, 426, () => g.nextRound(), true, 94);
    }
  }
}
