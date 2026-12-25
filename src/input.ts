import { platform as host, type PointerData, type PointerPhase, type KeyPhase } from './platform.js';
import { THUNDER_RANGE, type Game, type Point, type Player } from './game.js';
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
  // Fan the three secondary actions around the throwing thumb. On tablets
  // pull the fan lower and toward the edge to keep the middle clear.
  const compact = controlsBelow(r);
  const joy = compact ? spot(l + 166, y - 161, 122) : spot(l + 193, y - 183, 132);
  const artifact = spot(l + 108, y - 449, 64);
  const drop = r.touch
    ? spot(l + 285, y - 449, 64)
    : { x: r.actionsRight - 239, y: r.top + 62, r: 54 };
  const origin = g.joy.origin;
  if (origin) {
    // Clamp only the drawing. A press near the bezel still starts at zero.
    const fromEdge = g.leftHand ? edge - origin.x : origin.x - l;
    const inset = Math.min(Math.max(fromEdge, joy.r), (edge - l) / 2 - joy.r - 84);
    joy.x = g.leftHand ? edge - inset : l + inset;
    const p = g.players[0];
    const blocked = (p?.artifact && Math.abs(joy.x - artifact.x) < joy.r + artifact.r) ||
      (p?.detain != null && Math.abs(joy.x - drop.x) < joy.r + drop.r);
    const top = blocked ? artifact.y + artifact.r + 12 : r.top + 280;
    joy.y = Math.min(y - joy.r, Math.max(top + joy.r, origin.y));
  }
  // Pickup and cancel are mutually exclusive.
  const pick = compact ? spot(edge - 469, y - 215, 61) : spot(edge - 499, y - 377, 65);
  return {
    joy,
    main: compact ? spot(edge - 130, y - 132, 96) : spot(edge - 165, y - 155, 102),
    melee: compact ? spot(edge - 91, y - 323, 66) : spot(edge - 111, y - 363, 68),
    dodge: compact ? spot(edge - 329, y - 94, 65) : spot(edge - 388, y - 103, 69),
    skill: compact ? spot(edge - 271, y - 271, 71) : spot(edge - 323, y - 310, 76),
    artifact, drop, pick, cancel: pick,
  };
}
const near = (p: Point, c: Control) => Math.hypot(p.x - c.x, p.y - c.y) <= c.r + 8;
const directionKeys = new Set(['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown']);
const dragRadius = 15;
// Movement needs a shorter, more sensitive stroke than aiming or casting.
const joyDeadZone = 5;
export const joyTravel = 52;
function vector(p: Point, from: Point) {
  return { dx: p.x - from.x, dy: p.y - from.y };
}

export function bind(ui: Interface, lifecycle: (hidden: boolean) => void) {
  const { r, g } = ui;
  let skillFinger: Point;
  // A recall is handled on press. Ignore the same finger if a mini-game
  // host replays all touches on the next press after the weapon returns.
  const recallTouches = new Set<number>();
  // On ultrawide screens a cursor can be more than half a map away.
  // Limit its ray before game logic selects the nearest copy of the mark.
  function thunderCursor(p: Point, h: Player) {
    const target = arenaProjection(r, g).world(p);
    const { dx, dy } = vector(target, h);
    const distance = Math.hypot(dx, dy);
    if (distance <= THUNDER_RANGE) return target;
    const scale = THUNDER_RANGE / distance;
    return { x: h.x + dx * scale, y: h.y + dy * scale };
  }
  function reset() {
    g.clearInputs();
    recallTouches.clear();
    ui.hover = '';
    ui.pressed = null;
  }
  function joystick(p: Point, L: Layout) {
    const origin = g.joy.origin;
    const { dx, dy } = vector(p, origin ?? L.joy);
    const n = Math.hypot(dx, dy);
    // Slide the centre with the thumb beyond full tilt so reversing direction
    // takes the same distance even after a long swipe.
    if (origin && n > joyTravel) {
      origin.x = p.x - dx * joyTravel / n;
      origin.y = p.y - dy * joyTravel / n;
    }
    const t = Math.min(1, Math.max(0, (n - joyDeadZone) / (joyTravel - joyDeadZone)));
    const factor = n > joyDeadZone ? t * (1.6 - .6 * t) / n : 0;
    g.joy.dx = dx * factor;
    g.joy.dy = dy * factor;
    g.humanMovement();
  }
  function arrowAim() {
    const k = g.keys;
    return !!k.arrowleft !== !!k.arrowright || !!k.arrowup !== !!k.arrowdown;
  }
  function touchAim(p: Point, h: Player, L: Layout) {
    const start = g.chargePointer;
    if (!start || !h.charge) return;
    // The final touch event can be the first sample after a fast flick.
    // Recompute cancel as well, so dragging back out works on release.
    h.charge.cancel = near(p, L.cancel);
    const { dx, dy } = vector(p, start);
    if (!h.charge.cancel && Math.hypot(dx, dy) > dragRadius && !arrowAim())
      h.charge.angle = worldAngle(dx, dy);
  }
  function look(p: Point, h: Player) {
    if (!g.lookPointer || h.action || h.charge || arrowAim()) return;
    const { dx, dy } = vector(p, g.lookPointer);
    if (Math.hypot(dx, dy) > 16) {
      h.angle = worldAngle(dx, dy);
      h.manualAim = 1.2;
    }
  }
  function aim(p: Point, h: Player) {
    if (g.chargePointer && !g.chargePointer.mouse) return;
    const target = arenaProjection(r, g).world(p);
    const { dx, dy } = vector(target, h);
    // A stationary cursor keeps the same heading while the camera follows.
    // Touch charges instead keep their screen-space drag origin.
    if (g.chargePointer?.mouse) {
      g.chargePointer.x = dx;
      g.chargePointer.y = dy;
    }
    if (arrowAim() || Math.hypot(dx, dy) < 0.1) return;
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
      h = g.players[0];
    if (p.mouse) {
      g.pointer.x = p.x;
      g.pointer.y = p.y;
      ui.hover = b?.id || '';
      if (!host.mini)
        host.canvas.style.cursor = b ? 'pointer' : g.state === 'playing' ? 'crosshair' : 'default';
    }
    // Some hosts also report fingers that were already down in a multi-touch
    // start event. Keep each gesture attached to its original control.
    if (type === 'down' && !p.mouse && (
      id === g.joy.id || id === g.chargePointer?.id || id === g.skillPointer?.id ||
      id === g.lookPointer?.id || id === g.dropPointer?.id || id === ui.pressed?.pointer ||
      recallTouches.has(id)
    )) return;
    if (type === 'down' && b) {
      if (!ui.pressed) ui.pressed = { id: b.id, pointer: id };
      return;
    }
    const active = g.state === 'playing' && h?.alive;
    if (type === 'cancel' || type === 'up') {
      recallTouches.delete(id);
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
        g.releaseJoystick();
        if (active) g.humanMovement();
      }
      if (g.chargePointer?.id === id) {
        if (active) {
          if (!cancel && h.charge) {
            if (g.chargePointer.mouse) aim(p, h);
            else touchAim(p, h, controls(r, g));
          }
          g.primaryUp(h, cancel);
        }
        g.chargePointer = null;
      }
      if (g.lookPointer?.id === id) {
        if (active && !cancel) look(p, h);
        g.lookPointer = null;
      }
      if (g.dropPointer?.id === id) g.dropPointer = null;
      if (g.skillPointer?.id === id) {
        if (active && !cancel) {
          skillFinger = p;
          g.trySkill(h, g.skillPointer.target);
        }
        g.skillPointer = null;
      }
      return;
    }
    if (!active) return;
    // Pressing the second mouse button while holding the first produces a
    // pointermove with the changed button in browsers.
    if (p.mouse && p.button === 2) {
      if (h.charge && (type === 'down' || g.chargePointer?.id === id)) {
        g.cancelCharge(h);
        g.chargePointer = null;
      } else if (type === 'down') {
        const weapon = g.ownW(h);
        if (g.canRecall(weapon)) g.startReturn(weapon, true);
      }
      return;
    }
    if (type === 'down') {
      if (p.mouse && p.button !== 0) return;
      const L = controls(r, g);
      if (h.detain !== null && near(p, L.drop)) {
        if (!g.dropPointer) g.dropPointer = { id, t: 0 };
        return;
      }
      if (r.touch && !p.mouse) {
        if (near(p, L.dodge)) return g.tryDodge(h);
        if (near(p, L.melee)) return g.tryMelee(h);
        if (near(p, L.skill)) {
          // Keep release timing for the original four. The new skills fire
          // on touch-down, just like their keyboard shortcut.
          if (h.char >= 4) return g.trySkill(h);
          if (g.skillPointer) return;
          skillFinger = p;
          g.skillPointer = {
            id,
            // Reproject the finger whenever the fighter moves under it.
            // Tap jitter must still place Thunder at the fighter's feet.
            get target() {
              if (h.char !== 3 || Math.hypot(skillFinger.x - p.x, skillFinger.y - p.y) <= dragRadius)
                return null;
              return thunderCursor(skillFinger, h);
            },
          };
          return;
        }
        if (h.charge && near(p, L.cancel)) {
          g.primaryUp(h, true);
          g.chargePointer = null;
          return;
        }
        if (!h.charge && g.getPickup(h) && near(p, L.pick)) return g.tryPickup(h);
        if (h.artifact && near(p, L.artifact)) return g.tryArtifact(h);
        if (!near(p, L.main)) {
          const follow = g.joystickMode === 'follow';
          const inset = g.leftHand ? r.right - p.x : p.x - r.left;
          const moveArea = inset <= (r.right - r.left) * .42 && p.y >= (r.top + r.bottom) / 2;
          if (near(p, L.joy) || (follow && moveArea)) {
            if (g.joy.id !== null) return;
            g.joy.id = id;
            g.joy.origin = follow ? { x: p.x, y: p.y } : null;
            joystick(p, L);
            return;
          }
          if (!g.lookPointer) g.lookPointer = { id, x: p.x, y: p.y };
          return;
        }
      }
      if (!g.chargePointer && !h.charge) {
        // Recalling takes neither aim nor a release gesture. Don't turn
        // the fighter toward the cursor, or start a second charge on up.
        const weapon = g.ownW(h);
        if (weapon.state !== 'held') {
          if (!p.mouse) recallTouches.add(id);
          if (g.canRecall(weapon)) g.primaryDown(h);
          return;
        }
        g.chargePointer = { id, x: p.x, y: p.y, mouse: p.mouse };
        if (p.mouse) aim(p, h);
        g.primaryDown(h);
        if (!h.charge) g.chargePointer = null;
      }
    } else if (type === 'move') {
      if (g.joy.id === id) joystick(p, controls(r, g));
      if (p.mouse) aim(p, h);
      if (g.chargePointer?.id === id && !p.mouse) touchAim(p, h, controls(r, g));
      if (g.lookPointer?.id === id) look(p, h);
      if (g.skillPointer?.id === id) skillFinger = p;
    }
  }
  function key(type: KeyPhase, k: string, repeat: boolean) {
    const h = g.players[0];
    if (type === 'up') {
      if (!g.keys[k]) return;
      g.keys[k] = false;
      if (g.state === 'playing' && h?.alive) {
        if (directionKeys.has(k)) g.humanMovement();
        if (k === 'k' && !g.chargePointer) g.primaryUp(h);
      }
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
    if (k === 'k' && (g.chargePointer || g.keys.k)) return;
    g.keys[k] = true;
    if (directionKeys.has(k)) g.humanMovement();
    if (k === 'k') g.primaryDown(h);
    if (k === ' ') g.tryDodge(h);
    if (k === 'j') g.tryMelee(h);
    if (k === 'q') g.trySkill(h, h.char === 3 ? thunderCursor(g.pointer, h) : null);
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
