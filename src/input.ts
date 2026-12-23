import { platform as host, type PointerData, type PointerPhase, type KeyPhase } from './platform.js';
import type { Game, Point, Player } from './game.js';
import type { Scene } from './render.js';
import type { Interface } from './interface.js';
import { zoom } from './arena.js';

// Shared hit regions: both the HUD and touch dispatch use these logical positions.
export interface Control extends Point {
  r: number;
}
export type Layout = ReturnType<typeof controls>;
export function controls(r: Scene, g: Game) {
  const l = r.left,
    edge = r.right,
    y = Math.min(715, r.bottom - 142);
  const spot = (x: number, y: number, radius: number): Control => ({
    x: g.leftHand ? edge + l - x : x,
    y,
    r: radius,
  });
  return {
    joy: spot(l + 198, y - 30, 136),
    main: spot(edge - 159, y, 105),
    melee: spot(edge - 360, y + 41, 70),
    dodge: spot(edge - 489, y - 86, 69),
    skill: spot(edge - 322, y - 155, 70),
    pick: spot(edge - 520, y - 249, 64),
    artifact: spot(edge - 128, y - 217, 64),
    cancel: spot(edge - 195, y - 356, 63),
    drop: spot(edge - 144, 213, 70),
  };
}
const near = (p: Point, c: Control) => Math.hypot(p.x - c.x, p.y - c.y) <= c.r + 14;
function world(r: Scene, g: Game, p: Point): Point {
  return { x: g.camera.x + (p.x - r.w / 2) / zoom(), y: g.camera.y + (p.y - 468) / zoom() };
}
function vector(p: Point, from: Point) {
  return { dx: p.x - from.x, dy: p.y - from.y };
}

export function bind(ui: Interface, lifecycle: (hidden: boolean) => void) {
  const { r, g } = ui;
  function reset() {
    g.clearInputs();
    ui.hover = '';
    ui.pressed = null;
  }
  function joystick(p: Point, L: Layout) {
    const { dx, dy } = vector(p, L.joy),
      n = Math.hypot(dx, dy),
      v = Math.max(n, L.joy.r * 0.76);
    g.joy.dx = n < 15 ? 0 : dx / v;
    g.joy.dy = n < 15 ? 0 : dy / v;
  }
  function aim(p: Point, h: Player) {
    const { dx, dy } = vector(world(r, g, p), h);
    if (Math.hypot(dx, dy) < 0.1) return;
    if (h.charge) h.charge.angle = Math.atan2(dy, dx);
    else if (!h.action) {
      h.angle = Math.atan2(dy, dx);
      h.manualAim = 1.5;
    }
  }
  function pointer(type: PointerPhase, event: PointerData) {
    const p: PointerData = r.logical(event),
      id = p.id;
    const b = ui.hit(p),
      h = g.players[0],
      L = controls(r, g);
    if (p.mouse) {
      g.pointer.x = p.x;
      g.pointer.y = p.y;
      ui.hover = b?.id || '';
      if (!host.mini)
        host.canvas.style.cursor = b ? 'pointer' : g.state === 'playing' ? 'crosshair' : 'default';
    }
    if (type === 'down' && b) {
      ui.pressed = { id: b.id, pointer: id };
      return;
    }
    const active = g.state === 'playing' && h?.alive;
    if (type === 'cancel' || type === 'up') {
      const cancel = type === 'cancel';
      if (ui.pressed?.pointer === id) {
        const match = b?.id === ui.pressed.id;
        ui.pressed = null;
        if (!cancel && match && b) {
          b.fn();
          if (!['sound', 'mute', 'pause'].includes(b.id) || !g.muted) g.sound('click');
          ui.buttons = [];
        }
        return;
      }
      if (g.joy.id === id) {
        g.joy.id = null;
        g.joy.dx = g.joy.dy = 0;
      }
      if (g.chargePointer?.id === id) {
        if (active) g.primaryUp(h, cancel);
        g.chargePointer = null;
      }
      if (g.lookPointer?.id === id) g.lookPointer = null;
      if (g.dropPointer?.id === id) g.dropPointer = null;
      if (g.skillPointer?.id === id) {
        if (active && !cancel) g.trySkill(h, g.skillPointer.target);
        g.skillPointer = null;
      }
      return;
    }
    if (!active) return;
    if (type === 'down') {
      if (p.button === 2) {
        if (h.charge) g.cancelCharge(h);
        else g.startReturn(g.ownW(h), true);
        return;
      }
      if (h.detain !== null && near(p, L.drop)) {
        g.dropPointer = { id, t: 0 };
        return;
      }
      if (host.touch && !p.mouse) {
        if (near(p, L.joy) && g.joy.id === null) {
          g.joy.id = id;
          joystick(p, L);
          return;
        }
        if (near(p, L.dodge)) return g.tryDodge(h);
        if (near(p, L.melee)) return g.tryMelee(h);
        if (near(p, L.skill)) {
          g.skillPointer = { id, target: null };
          return;
        }
        if (g.getPickup(h) && near(p, L.pick)) return g.tryPickup(h);
        if (h.artifact && near(p, L.artifact)) return g.tryArtifact(h);
        if (!near(p, L.main)) {
          g.lookPointer = { id, x: p.x, y: p.y };
          return;
        }
      }
      if (!g.chargePointer) {
        g.chargePointer = { id, x: p.x, y: p.y, mouse: p.mouse };
        if (p.mouse) aim(p, h);
        g.primaryDown(h);
      }
    } else if (type === 'move') {
      if (g.joy.id === id) joystick(p, L);
      if (p.mouse) aim(p, h);
      if (g.chargePointer?.id === id && h.charge && !p.mouse) {
        const { dx, dy } = vector(p, g.chargePointer);
        if (Math.hypot(dx, dy) > 15) h.charge.angle = Math.atan2(dy, dx);
        h.charge.cancel = near(p, L.cancel);
      }
      if (g.lookPointer?.id === id && !h.action) {
        const { dx, dy } = vector(p, g.lookPointer);
        if (Math.hypot(dx, dy) > 16) {
          h.angle = Math.atan2(dy, dx);
          h.manualAim = 1.2;
        }
      }
      if (g.skillPointer?.id === id) {
        const { dx, dy } = vector(world(r, g, p), h),
          k = Math.min(1, 10 / (Math.hypot(dx, dy) || 1));
        g.skillPointer.target = { x: h.x + dx * k, y: h.y + dy * k };
      }
    }
  }
  function key(type: KeyPhase, k: string, repeat: boolean) {
    const h = g.players[0];
    if (type === 'up') {
      g.keys[k] = false;
      if (k === 'k' && h && g.state === 'playing') g.primaryUp(h);
      return;
    }
    if (repeat) return;
    if (ui.sheet) {
      if (k === 'escape' || k === 'enter') ui.open('');
      return;
    }
    if (k === 'escape') {
      if (g.state === 'paused') g.resumeGame();
      else g.pauseGame();
      return;
    }
    if (k === 'm') {
      ui.mute();
      g.sound('click');
      return;
    }
    if (g.state === 'menu' && (k === 'arrowleft' || k === 'arrowright')) {
      ui.select((g.selected + (k === 'arrowleft' ? 3 : 1)) % 4);
      g.sound('click');
      return;
    }
    if (k === 'enter') {
      if (g.state === 'roundover') g.nextRound();
      else if (g.state === 'menu' || g.state === 'matchover') ui.start();
      else if (g.state === 'paused') g.resumeGame();
      return;
    }
    if (g.state !== 'playing') return;
    if (!h.alive) {
      if (k === 'tab') ui.spectator();
      return;
    }
    g.keys[k] = true;
    if (k === 'k') g.primaryDown(h);
    if (k === ' ') g.tryDodge(h);
    if (k === 'j') g.tryMelee(h);
    if (k === 'q') g.trySkill(h, h.char === 3 ? world(r, g, g.pointer) : null);
    if (k === 'e') g.tryPickup(h);
    if (k === 'r') g.tryArtifact(h);
  }
  host.listen({
    key,
    pointer,
    resize() {
      r.resize();
      reset();
      ui.buttons = [];
    },
    hide() {
      reset();
      g.pauseGame();
      lifecycle(true);
    },
    show() {
      lifecycle(false);
    },
  });
}
