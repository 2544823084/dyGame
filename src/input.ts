import { platform as host, type PointerData, type PointerPhase, type KeyPhase } from './platform.js';
import type { Game, Point, Player } from './game.js';
import type { Scene } from './render.js';
import type { Interface } from './interface.js';
import { arenaProjection, controlsBelow, worldAngle } from './projection.js';

// Shared hit regions: both the HUD and touch dispatch use these logical positions.
export interface Control extends Point {
  r: number;
}
export type Layout = ReturnType<typeof controls>;
export function controls(r: Scene, g: Game) {
  const l = r.left,
    edge = r.right,
    y = r.bottom;
  const spot = (x: number, y: number, radius: number): Control => ({
    x: g.leftHand ? edge + l - x : x,
    y,
    r: radius,
  });
  if (controlsBelow(r, g)) {
    // Keep contextual items between the movement and combat clusters.
    // Pickup and cancel are mutually exclusive during a throw.
    const middle = (l + edge - 260) / 2;
    const pick = spot(middle + 104, y - 71, 54);
    return {
      joy: spot(l + 128, y - 123, 99),
      main: spot(edge - 127, y - 124, 85),
      melee: spot(edge - 291, y - 181, 51),
      dodge: spot(edge - 291, y - 58, 51),
      skill: spot(edge - 426, y - 123, 60),
      artifact: spot(middle, y - 184, 58),
      drop: spot(middle - 104, y - 71, 58),
      pick,
      cancel: pick,
    };
  }
  // Use the two gutters so neither thumb covers a corner of the arena.
  const right = edge - 123;
  return {
    joy: spot(l + 123, y - 175, 107),
    main: spot(right, y - 140, 84),
    melee: spot(right + 60, y - 282, 51),
    dodge: spot(right - 60, y - 282, 51),
    skill: spot(right, y - 397, 58),
    pick: spot(right, y - 531, 54),
    artifact: spot(l + 123, y - 365, 60),
    cancel: spot(right, y - 531, 54),
    drop: r.touch
      ? spot(l + 123, y - 515, 63)
      : { x: r.actionsRight - 239, y: r.top + 62, r: 54 },
  };
}
const near = (p: Point, c: Control) => Math.hypot(p.x - c.x, p.y - c.y) <= c.r + 8;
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
    const target = arenaProjection(r, g).world(p);
    // Mouse charges track the map position even when the fighter moves.
    // Touch charges instead keep their screen-space drag origin.
    if (g.chargePointer?.mouse) Object.assign(g.chargePointer, target);
    const { dx, dy } = vector(target, h);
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
        if (active) {
          const k = g.keys;
          const arrows = k.arrowleft || k.arrowright || k.arrowup || k.arrowdown;
          if (p.mouse && h.charge && !cancel && !arrows) aim(p, h);
          g.primaryUp(h, cancel);
        }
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
      if (r.touch && !p.mouse) {
        if (near(p, L.joy) && g.joy.id === null) {
          g.joy.id = id;
          joystick(p, L);
          return;
        }
        if (near(p, L.dodge)) return g.tryDodge(h);
        if (near(p, L.melee)) return g.tryMelee(h);
        if (near(p, L.skill)) {
          // Keep release timing for the original four. The new skills fire
          // on touch-down, just like their keyboard shortcut.
          if (h.char >= 4) return g.trySkill(h);
          g.skillPointer = { id, target: null };
          return;
        }
        if (!h.charge && g.getPickup(h) && near(p, L.pick)) return g.tryPickup(h);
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
        if (Math.hypot(dx, dy) > 15) h.charge.angle = worldAngle(dx, dy);
        h.charge.cancel = near(p, L.cancel);
      }
      if (g.lookPointer?.id === id && !h.action) {
        const { dx, dy } = vector(p, g.lookPointer);
        if (Math.hypot(dx, dy) > 16) {
          h.angle = worldAngle(dx, dy);
          h.manualAim = 1.2;
        }
      }
      // Keep the actual aim point. Preview and release clamp range from the
      // fighter's current position, which can change during a drag.
      if (h.char === 3 && g.skillPointer?.id === id)
        g.skillPointer.target = arenaProjection(r, g).world(p);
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
    if (
      g.state === 'menu' &&
      (!ui.sheet || ui.sheet === 'detail') &&
      (k === 'arrowleft' || k === 'arrowright')
    ) {
      ui.select(g.selected + (k === 'arrowleft' ? -1 : 1));
      g.sound('click');
      return;
    }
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
    if (k === 'q') g.trySkill(h, h.char === 3 ? arenaProjection(r, g).world(g.pointer) : null);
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
