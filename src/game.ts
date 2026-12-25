import { bankShot } from './bank-shot.js';
import { CombatClock, type Knockout } from './combat-clock.js';
import { worldAngle, worldMovement } from './projection.js';
import { battlefield, railX, isIce, portalOpen, railTime } from './battlefield.js';
import { offset, wrap, wrapPoint } from './world.js';
import { inSight, SIGHT_RADIUS } from './vision.js';
import type {
  AimPoint,
  Artifact,
  ChargeInfo,
  ChargePointer,
  Collision,
  DamageEvent,
  DropPointer,
  FeedItem,
  Floater,
  GameMode,
  GameOptions,
  GameState,
  Joystick,
  JoystickMode,
  LookPointer,
  MatchStats,
  MeleeAction,
  Particle,
  Phantom,
  Pickup,
  Player,
  Point,
  PressedControl,
  SafeZone,
  SkillPointer,
  ThrowAlert,
  Thunder,
  Wall,
  Weapon,
  Zone,
} from './game-types.js';

export type * from './game-types.js';
export type Game = ReturnType<typeof createGame>;

/**
 * 《一掷封神》战斗规则。每次 createGame 都有独立的对局和输入状态。
 * 宿主调用 frame 传入真实秒数，战斗以固定 60 Hz 推进。update 可单独执行逻辑步。
 * 地图、坐标及射程使用同一套世界单位，角度为弧度。
 */
/* ========== 配置与角色 ========== */
export const THUNDER_RANGE = 10;
const TAU = Math.PI * 2;
const C = {
  minCharge: 0,
  fullCharge: 0.78,
  fullEnd: 1.85,
  decayEnd: 2.45,
  throwSpeed: 28,
  throwRange: 14,
  fullThrowSpeed: 46,
  fullThrowRange: 32,
  parrySpeedCap: 60,
  returnSpeed: 42,
  moveSpeed: 11.2,
  unarmedSpeed: 12.5,
  weaponR: 0.2,
  reflectionSpeed: .9,
  maxBounces: 3,
  actorR: 0.4,
  iceSpeed: 0.9,
  iceAccelTime: 1 / 3,
  iceStopTime: 2 / 3,
  interact: 1.5,
  detainTime: 5,
  alertTime: 1.8,
};
// Character indices double as saved selection IDs. Each hero has its own
// artwork and weapon mount, and shares one of four base animation rigs.
const CHARS = [
  {
    name: '孙悟空',
    rig: 0,
    title: '移形换影',
    weapon: '金箍棒',
    skill: '虚实三路',
    cd: 12,
    color: '#e9b95f',
    dark: '#704731',
    desc: '两道幻影扰乱判断，横移避开攻击。',
    tip: '技能后：近战横移 / 三路投掷',
    passive: '闪避距离 +20%',
  },
  {
    name: '哪吒',
    rig: 1,
    title: '踏火追风',
    weapon: '乾坤圈',
    skill: '风火回环',
    cd: 10,
    color: '#ed8068',
    dark: '#7c3540',
    desc: '加速逼近对手，固定左弧绕过掩体。',
    tip: '技能后：踏进近战 / 弧线投掷',
    passive: '近战扇角 +30°',
  },
  {
    name: '二郎神',
    rig: 2,
    title: '洞察回锋',
    weapon: '三尖两刃刀',
    skill: '天眼回锋',
    cd: 15,
    color: '#85c9d5',
    dark: '#31576d',
    desc: '看穿敌方蓄力弹道，架招并控制回程。',
    tip: '技能后：正面架招 / 回锋折返',
    passive: '更早预警 · 长距突刺',
  },
  {
    name: '雷震子',
    rig: 3,
    title: '雷印封路',
    weapon: '黄金棍',
    skill: '雷印封路',
    cd: 16,
    color: '#b5a0d8',
    dark: '#4f466e',
    desc: '落雷截击神兵，雷区限制对手走位。',
    tip: '技能后：震地留雷 / 反弹留雷',
    passive: '近战击退 +0.5 米',
  },
  {
    name: '姜子牙',
    rig: 2,
    title: '玉虚太公',
    weapon: '打神鞭',
    skill: '八卦护身',
    cd: 14,
    color: '#48c590',
    dark: '#226351',
    desc: '结阵护体 3 秒，抵挡一次敌方攻击。',
    tip: '护盾挡一次攻击，圈外仍会掉血',
    passive: '受击后退距离减少 40%',
  },
  {
    name: '苏妲己',
    rig: 3,
    title: '九尾灵狐',
    weapon: '灵狐扇',
    skill: '妖狐魅影',
    cd: 12,
    color: '#ff6598',
    dark: '#91345c',
    desc: '向前跃进，留下两道狐影挡住飞兵。',
    tip: '狐影可拦截去程神兵，持续 3 秒',
    passive: '神兵回程速度提高 20%',
  },
  {
    name: '敖丙',
    rig: 2,
    title: '东海龙子',
    weapon: '龙牙戟',
    skill: '霜龙吐息',
    cd: 13,
    color: '#43ccf1',
    dark: '#1c5b85',
    desc: '4 秒内投出的下一戟可冻住首个目标。',
    tip: '首个命中的对手定身 0.8 秒',
    passive: '投掷距离提高 12.5%',
  },
  {
    name: '土行孙',
    rig: 3,
    title: '遁地奇兵',
    weapon: '镔铁棍',
    skill: '地行术',
    cd: 11,
    color: '#ed7736',
    dark: '#7b422a',
    desc: '加速 3 秒，迎着掩体走可遁至另一侧。',
    tip: '移速提高 40%，贴近掩体可瞬穿',
    passive: '闪避冷却缩短 0.5 秒',
  },
];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const normAng = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const angleDiff = (a: number, b: number) => Math.abs(normAng(a - b));
const fmt = (t: number) =>
  `${Math.floor(t / 60)
    .toString()
    .padStart(2, '0')}:${Math.floor(t % 60)
    .toString()
    .padStart(2, '0')}`;

export function createGame({ sound: play, haptic, load, save, random = Math.random }: GameOptions = {}) {
  // 在不支持存储或用户关闭授权的环境中继续在内存中对战。
  function read(key: string) {
    try {
      return load?.('fs_' + key);
    } catch {
      return null;
    }
  }
  function persist(key: string, value: string | number) {
    try {
      save?.('fs_' + key, String(value));
    } catch {}
  }
  function intOption(value: unknown, min: number, max: number, fallback: number) {
    const n = Number(value);
    return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
  }
  function observed(point: Point) {
    const observer = players[observerId];
    return observer?.alive && inSight(observer, point, map);
  }
  function sound(name: string, point?: Point) {
    if (!muted && (!point || observed(point))) play?.(name);
  }
  const clock = new CombatClock();
  function pulse(strength: 'light' | 'medium' | 'heavy' | 'stop') {
    if (vibration) haptic?.(strength);
  }
  let state: GameState = 'menu',
    previousState: GameState = 'playing',
    vibration = read('vibration') !== '0',
    selected = intOption(read('char'), 0, CHARS.length - 1, 0),
    playerCount = intOption(read('count'), 2, 6, 4),
    gameMode: GameMode = read('mode') === 'quick' ? 'quick' : 'standard',
    muted = read('mute') === '1',
    leftHand = read('left') === '1',
    joystickMode: JoystickMode = read('joystick') === 'fixed' ? 'fixed' : 'follow',
    reducedShake = read('shake') === '1',
    wins = intOption(read('wins'), 0, Number.MAX_SAFE_INTEGER, 0);
  let players: Player[] = [],
    weapons: Weapon[] = [],
    phantoms: Phantom[] = [],
    artifacts: Artifact[] = [],
    thunders: Thunder[] = [],
    zones: Zone[] = [],
    particles: Particle[] = [],
    floaters: Floater[] = [],
    feed: FeedItem[] = [];
  let round = 0,
    roundT = 0,
    roundEndT = 0,
    roundWinner: number | null = null,
    roster: number[] = [],
    scores: number[] = [],
    matchStats: MatchStats[] = [],
    initialCount = 4,
    map = battlefield(initialCount);
  let observerId = 0,
    shake = 0,
    globalT = 0,
    banner: { title: string; sub: string; t: number } | null = null,
    zone: SafeZone | null = null,
    tutorialStep = 0;
  const keys: Record<string, boolean> = {},
    pointer = { x: 0, y: 0 };
  let joy: Joystick = { id: null, origin: null, dx: 0, dy: 0 },
    chargePointer: ChargePointer | null = null,
    lookPointer: LookPointer | null = null,
    skillPointer: SkillPointer | null = null,
    dropPointer: DropPointer | null = null,
    pressedControl: PressedControl | null = null;

  /* ========== 地图与几何 ========== */
  // 实体存放在主周期内。交互统一使用最短位移，投掷预览保留连续的展开坐标。
  function dist(a: Point, b: Point) {
    const d = offset(a, b, map);
    return Math.hypot(d.x, d.y);
  }
  function bearing(a: Point, b: Point) {
    const d = offset(a, b, map);
    return Math.atan2(d.y, d.x);
  }
  function translate(p: Point, dx: number, dy: number) {
    p.x = wrap(p.x + dx, map.width);
    p.y = wrap(p.y + dy, map.height);
  }
  function circleRect(x: number, y: number, r: number, o: Wall) {
    const dx = Math.abs(wrap(x - o.x - o.w / 2, map.width)) - o.w / 2,
      dy = Math.abs(wrap(y - o.y - o.h / 2, map.height)) - o.h / 2;
    return Math.max(0, dx) ** 2 + Math.max(0, dy) ** 2 < r * r;
  }
  // 低矮掩体和冰面均可通行。只有飞行神兵需要检查障碍。
  function blocked(x: number, y: number, r = C.actorR, flying = false) {
    return flying && map.walls.some((o) => circleRect(x, y, r, o));
  }
  function safePoint(x: number, y: number) {
    return wrapPoint({ x, y }, map);
  }
  // 地行术从接触面瞬移到另一侧。普通行走与闪避只按自身速度穿越。
  function tunnel(p: Player, dx: number, dy: number) {
    const wall = map.walls.find((o) => circleRect(p.x + dx, p.y + dy, C.actorR, o));
    if (!wall) return false;
    const length = Math.hypot(dx, dy);
    const limit = Math.hypot(wall.w, wall.h) + 2 * C.actorR + 0.2;
    for (let d = length; d <= limit; d += 0.1) {
      const x = p.x + dx * d / length, y = p.y + dy * d / length;
      if (circleRect(x, y, C.actorR, wall)) continue;
      if (blocked(x, y, C.actorR, true)) return false;
      burst(p.x, p.y, '#ed994d', 10, 3);
      translate(p, x - p.x, y - p.y);
      burst(p.x, p.y, '#ffc969', 12, 4);
      return true;
    }
    return false;
  }
  function moveBody(p: Player, dx: number, dy: number) {
    p.walkVX = p.walkVY = 0;
    translate(p, dx, dy);
  }
  function walk(p: Player, mx: number, my: number, speed: number, dt: number) {
    const ice = speed > 0 && isIce(map, p);
    const top = ice ? speed * C.iceSpeed : speed;
    let vx = mx * top, vy = my * top;
    if (ice) {
      // 入冰和加速结束时先限速。转向与松手都按整个速度向量制动，斜走不会超速。
      const scale = top / Math.max(top, Math.hypot(p.walkVX, p.walkVY));
      const oldX = p.walkVX * scale, oldY = p.walkVY * scale;
      const delta = Math.hypot(vx - oldX, vy - oldY);
      const change = top * dt / (mx || my ? C.iceAccelTime : C.iceStopTime);
      if (delta > change) {
        vx = lerp(oldX, vx, change / delta);
        vy = lerp(oldY, vy, change / delta);
      }
    }
    p.walkVX = vx;
    p.walkVY = vy;
    const dx = vx * dt, dy = vy * dt;
    if (p.char === 7 && p.buff > 0 && (dx || dy) && tunnel(p, dx, dy)) return;
    translate(p, dx, dy);
  }
  function sweepRect(
    x: number,
    y: number,
    dx: number,
    dy: number,
    r: number,
    o: Wall,
  ): Collision | null {
    // Use the same tolerance in metres for long rays and per-tick sweeps.
    const eps = 1e-8 / Math.max(1e-8, Math.abs(dx), Math.abs(dy));
    const minX = o.x - r,
      maxX = o.x + o.w + r,
      minY = o.y - r,
      maxY = o.y + o.h + r;
    let near = 0,
      far = 1,
      nx = 0,
      ny = 0;
    for (const axis of [0, 1]) {
      const p = axis ? y : x,
        d = axis ? dy : dx,
        mn = axis ? minY : minX,
        mx = axis ? maxY : maxX;
      if (Math.abs(d) < 1e-9) {
        if (p < mn || p > mx) return null;
      } else {
        let a = (mn - p) / d,
          b = (mx - p) / d,
          sign = -Math.sign(d);
        if (a > b) {
          [a, b] = [b, a];
        }
        // Prefer the Y face at an exact corner, for both long preview rays
        // and short simulation steps that accumulate floating-point error.
        if (a >= near - eps) {
          near = Math.max(near, a);
          nx = axis ? 0 : sign;
          ny = axis ? sign : 0;
        }
        far = Math.min(far, b);
        if (near > far + eps) return null;
      }
    }
    // 已接触墙面并沿法线离开时，不要把返回神兵再次卡在同一面墙。
    if (far <= eps || near > 1 + eps) return null;
    return { t: Math.min(1, near), nx, ny, o };
  }
  function sweepWorld(
    x: number, y: number, dx: number, dy: number, r = C.weaponR, receiver?: Point,
    start = roundT, duration = 0,
  ): Collision | null {
    let best: Collision | null = null;
    // 每段飞行和最短连线都不超过半个周期，只需查离线段中点最近的墙体副本。
    const mx = x + dx / 2, my = y + dy / 2;
    const rx = Math.abs(dx) / 2 + r + 1e-8, ry = Math.abs(dy) / 2 + r + 1e-8;
    for (const o of duration ? map.fixedWalls : map.walls) {
      // Reject remote scenery before the expensive segment/rectangle test.
      const sx = Math.round((mx - o.x - o.w / 2) / map.width) * map.width;
      if (Math.abs(mx - sx - o.x - o.w / 2) > o.w / 2 + rx) continue;
      const sy = Math.round((my - o.y - o.h / 2) / map.height) * map.height;
      if (Math.abs(my - sy - o.y - o.h / 2) > o.h / 2 + ry) continue;
      const ox = x - sx, oy = y - sy;
      // 站在掩体上可以向外出手，也允许本命神兵返回手心。其余墙面照常碰撞。
      const halfW = o.w / 2 + r, halfH = o.h / 2 + r;
      if (
        Math.abs(ox - o.x - o.w / 2) < halfW - 1e-8 &&
        Math.abs(oy - o.y - o.h / 2) < halfH - 1e-8
      ) continue;
      if (
        receiver &&
        Math.abs(wrap(receiver.x - o.x - o.w / 2, map.width)) <= halfW + 1e-8 &&
        Math.abs(wrap(receiver.y - o.y - o.h / 2, map.height)) <= halfH + 1e-8
      ) continue;
      const h = sweepRect(ox, oy, dx, dy, r, o);
      if (h && (!best || h.t < best.t)) best = h;
    }
    // A projectile can cross a rail long after the player lets go. Sweep in
    // the wall's frame of reference, splitting at the precise reversal time.
    // The same calculation works for a single tick and the entire aiming ray.
    if (duration > 0) for (const wall of map.movers) {
      const cy = wall.y + wall.h / 2;
      const sy = Math.round((my - cy) / map.height) * map.height;
      if (Math.abs(my - sy - cy) > wall.h / 2 + ry) continue;
      const cx = wall.homeX + wall.w / 2;
      const sx = Math.round((mx - cx) / map.width) * map.width;
      if (Math.abs(mx - sx - cx) > wall.w / 2 + wall.travel + rx) continue;
      const phase = start / railTime + wall.phase;
      const turn = Math.min(1, (Math.floor(phase) + 1 - phase) * railTime / duration);
      // Maximum flight time is shorter than a single traversal of the rail.
      let a = 0, x0 = railX(wall, start);
      for (const b of [turn, 1]) {
        if (b <= a || a >= (best?.t ?? 1)) continue;
        const x1 = railX(wall, start + duration * b);
        const ox = x - sx + a * dx - x0, oy = y - sy + a * dy - wall.y;
        // Throwing out from under a wall is allowed. After a reversal
        // it can catch up again, so ignore only the overlapping segment.
        const inside = ox > -r + 1e-8 && ox < wall.w + r - 1e-8 &&
          oy > -r + 1e-8 && oy < wall.h + r - 1e-8;
        const h = inside ? null : sweepRect(ox + wall.x, oy + wall.y, dx * (b - a) - (x1 - x0),
          dy * (b - a), r, wall);
        if (h) {
          h.t = a + (b - a) * h.t;
          if (!best || h.t < best.t) best = h;
          break;
        }
        a = b;
        x0 = x1;
      }
    }
    return best;
  }
  function segmentPoint(x1: number, y1: number, x2: number, y2: number, px: number, py: number) {
    const dx = wrap(x2 - x1, map.width), dy = wrap(y2 - y1, map.height);
    const rx = wrap(px - x1 - dx / 2, map.width) + dx / 2,
      ry = wrap(py - y1 - dy / 2, map.height) + dy / 2;
    const l = dx * dx + dy * dy,
      t = l ? clamp((rx * dx + ry * dy) / l, 0, 1) : 0;
    return { d: Math.hypot(dx * t - rx, dy * t - ry), t };
  }
  function clearLine(x1: number, y1: number, x2: number, y2: number) {
    const dx = wrap(x2 - x1, map.width), dy = wrap(y2 - y1, map.height);
    return !sweepWorld(x1, y1, dx, dy, 0.04, { x: x2, y: y2 });
  }
  function returnLine(from: Point, to: Point) {
    const d = offset(from, to, map);
    return !sweepWorld(from.x, from.y, d.x, d.y, C.weaponR, to);
  }
  // 回程只在直线受阻时寻路。每个掩体的四角各入图一次，跨缝边也用最短距离。
  // 图的大小与掩体数量有关，不随地图面积增长，搜索不会绕着周期无限扩张。
  // First try short detours. The two distances are a lower bound for any
  // path through this corner, even across a seam. Retry without a bound if
  // the local search fails, e.g. after the owner took a portal.
  function findPath(start: Point, end: Point, limit = dist(start, end) + 6 * map.scale): Point[] {
    const nodes = [start, end];
    const pad = C.weaponR + 0.1;
    for (const o of map.walls) {
      for (const x of [o.x - pad, o.x + o.w + pad])
        for (const y of [o.y - pad, o.y + o.h + pad]) {
          const point = { x, y };
          if (dist(start, point) + dist(point, end) <= limit && !blocked(x, y, C.weaponR, true))
            nodes.push(point);
        }
    }
    const done = new Set<Point>();
    const cost = new Map<Point, number>([[start, 0]]);
    const previous = new Map<Point, Point>();
    while (done.size < nodes.length) {
      let next: Point | undefined, shortest = Infinity;
      for (const [candidate, d] of cost) {
        if (done.has(candidate)) continue;
        const estimate = d + dist(candidate, end);
        if (estimate < shortest) {
          shortest = estimate;
          next = candidate;
        }
      }
      if (!next || shortest > limit)
        return limit < Infinity ? findPath(start, end, Infinity) : [];
      if (next === end) {
        const path = [];
        let step = previous.get(end);
        while (step && step !== start) {
          path.push(step);
          step = previous.get(step);
        }
        return path.reverse();
      }
      done.add(next);
      const d = cost.get(next)!;
      for (const node of nodes) {
        if (done.has(node)) continue;
        const length = d + dist(next, node);
        if (length >= (cost.get(node) ?? Infinity) || !returnLine(next, node)) continue;
        cost.set(node, length);
        previous.set(node, next);
      }
    }
    return [];
  }
  /* ========== 对局生命周期 ========== */
  function ownW(p: Player) {
    return weapons[p.id];
  }
  function isArmed(p: Player) {
    return !!(p && p.alive && weapons[p.id] && weapons[p.id].state === 'held');
  }
  function flying(p: Player) {
    const s = ownW(p).state;
    return s === 'out' || s === 'return';
  }
  function deployed(p: Player) {
    return flying(p) || ownW(p).state === 'parked';
  }
  function newMatch() {
    // Draw opponents without replacement. Keep the same hero for each
    // scoreboard slot until the match ends, including tied rounds.
    const pool = CHARS.map((_, id) => id).filter((id) => id !== selected);
    roster = [selected];
    while (roster.length < playerCount) {
      const index = Math.floor(random() * pool.length);
      roster.push(pool.splice(index, 1)[0]);
    }
    scores = Array<number>(playerCount).fill(0);
    round = 0;
    matchStats = Array.from({ length: playerCount }, () => ({
      damage: 0,
      kills: 0,
      hits: 0,
      throws: 0,
      knockdowns: 0,
      pickups: 0,
      rounds: 0,
      parries: 0,
      recallKills: false,
    }));
    initialCount = playerCount;
    beginRound();
  }
  function beginRound() {
    pendingDamage = [];
    alerts.clear();
    clock.reset();
    shake = 0;
    round++;
    roundT = 0;
    roundWinner = null;
    roundEndT = 0;
    observerId = 0;
    map = battlefield(initialCount, round);
    const startRadius = Math.hypot(map.width, map.height) / 2;
    const hp = gameMode === 'quick' ? 3 : 5;
    players = [];
    weapons = [];
    phantoms = [];
    // 两翼桥头有定身葫芦，上下外环交替提供驱散和击退，出生点不会直接领到法宝。
    artifacts = map.itemSpawns
      .filter(([x, y]) => Math.abs(x) > map.wing && x * y < 0)
      .map(([x, y]) => ({ x, y, type: '葫芦', name: '紫金葫芦' }));
    for (const [x, y] of map.itemSpawns) {
      if (Math.abs(x) >= map.wing || (x * y > 0) !== (round % 2 === 1)) continue;
      const type = y > 0 ? '芭蕉扇' : '照妖镜';
      artifacts.push({ x, y, type, name: type });
    }
    thunders = [];
    zones = [];
    particles = [];
    floaters = [];
    feed = [];
    tutorialStep = round === 1 ? 0 : 9;
    for (let i = 0; i < initialCount; i++) {
      const ci = roster[i],
        sp = map.spawns[i];
      players.push({
        id: i,
        char: ci,
        name: i === 0 ? '你' : `0${i + 1} 号`,
        stats: matchStats[i],
        events: {
          throw: -Infinity,
          recall: -Infinity,
          skill: -Infinity,
          deflect: -Infinity,
          hurt: -Infinity,
        },
        x: sp[0],
        y: sp[1],
        px: sp[0],
        py: sp[1],
        angle: Math.atan2(-sp[1], sp[1] ? 0 : map.spawns[0][0] - sp[0]),
        hp,
        maxHp: hp,
        alive: true,
        vx: 0,
        vy: 0,
        walkVX: 0,
        walkVY: 0,
        moveX: 0,
        moveY: 0,
        manualAim: 0,
        portalCd: 0,
        portalLock: null,
        portalFlash: 0,
        portalPair: 0,
        action: null,
        charge: null,
        meleeCd: 0,
        throwCd: 0,
        dodgeCd: 0,
        skillCd: 0,
        buff: 0,
        empowered: false,
        clones: [],
        detain: null,
        stun: 0,
        stunImmune: 0,
        slow: 0,
        slowT: 0,
        disarmProtect: 0,
        disarmTarget: null,
        disarmT: 0,
        pickLock: 0,
        outside: 0,
        artifact: null,
        hurt: 0,
        hitAngle: 0,
        hitPower: 0,
        lastHitBy: null,
        deathCause: '',
        aiThink: 0,
        aiCharge: 1,
        aiStrafe: i % 2 ? 1 : -1,
        aiMemory: null,
        aiWaypoint: 0,
        lastContact: 0,
        revealUntil: 0,
        windUntil: 0,
      });
      weapons.push({
        owner: i,
        striker: i,
        rally: 0,
        reachedEnd: false,
        state: 'held',
        x: sp[0],
        y: sp[1],
        prevX: sp[0],
        prevY: sp[1],
        dx: 0,
        dy: -1,
        speed: 0,
        age: 0,
        distance: 0,
        maxDistance: 0,
        full: false,
        bounces: 0,
        hitOut: new Set(),
        hitBack: new Set(),
        lastHits: {},
        spin: 0,
        trail: [],
        detainT: 0,
        detainedBy: null,
        stable: 0,
        protect: 0,
        knockedT: 0,
        dropProtect: false,
        path: [],
        pathTimer: 0,
        blockedT: 0,
        route: null,
        eyeReturn: false,
        lastBounce: null,
        returnPoint: null,
        thunderMark: false,
        frost: false,
      });
    }
    zone = {
      startRadius,
      radius: startRadius,
      shrinkAt: [0, 0, 26, 50, 60, 75, 75][initialCount],
      warned: false,
      shrinking: false,
      shrinkStart: 0,
      shrinkFrom: startRadius,
      shrinkDuration: initialCount === 2 ? 16 : 30,
      duel: false,
      quiet: 0,
      finalWarn: false,
    };
    banner = { title: `第 ${round} 回合`, sub: '神兵归位 · 自由混战', t: 2.1 };
    state = 'countdown';
    roundEndT = 3.15;
    clearInputs();
  }
  function eliminate(p: Player, cause: string, witnessed: boolean) {
    if (!p.alive) return;
    p.alive = false;
    p.hp = 0;
    p.action = null;
    p.charge = null;
    p.deathCause = cause;
    p.clones = [];
    const w = ownW(p);
    w.state = 'destroyed';
    w.detainedBy = null;
    for (const q of players) if (q.detain === p.id) q.detain = null;
    if (p.detain !== null) {
      const ew = weapons[p.detain],
        owner = players[p.detain];
      p.detain = null;
      if (owner.alive) releaseWeapon(ew, p);
    }
    phantoms = phantoms.filter((s) => s.owner !== p.id);
    if (witnessed) {
      notify(
        `${p.id === 0 ? '你' : `0${p.id + 1} 号`} 淘汰 · ${cause}`,
        p.id === 0 ? '#f3a28c' : '#d2ded6',
        3,
      );
    }
    burst(p.x, p.y, CHARS[p.char].color, 28, 5);
    if (p.id === 0) {
      sound('lose');
      const next = players.find((q) => q.alive);
      if (next) observerId = next.id;
    }
    if (p.id === observerId) {
      const next = players.find((q) => q.alive);
      if (next) observerId = next.id;
    }
  }
  function flushDamage(events: DamageEvent[]) {
    if (!events.length) return;
    // Freeze visibility before knockback or a simultaneous elimination can
    // move the observer. Resolving a blind hit must not confirm its target.
    const witnessed = new Set(players.filter(observed));
    const knockouts: Knockout[] = [];
    let feedback: 'light' | 'medium' | 'heavy' | undefined;
    for (const e of events) {
      const p = players[e.target];
      if (!p.alive || p.hp <= 0) continue;
      p.hp = Math.max(0, p.hp - e.damage);
      p.hurt = 0.3;
      p.hitAngle = e.angle;
      p.hitPower = e.damage;
      p.events.hurt = roundT;
      p.lastHitBy = e.source;
      p.deathCause = e.kind;
      p.vx = Math.cos(e.angle) * 5;
      p.vy = Math.sin(e.angle) * 5;
      if (e.source !== null && e.source !== undefined) {
        const a = players[e.source];
        a.stats.damage += e.damage;
        a.stats.hits++;
        if (zone) zone.quiet = 0;
      }
      if (witnessed.has(p)) floaters.push({
        x: p.x,
        y: wrap(p.y - 0.8, map.height),
        text: e.kind === '借墙命中' ? `借墙 −${e.damage}` : `−${e.damage}`,
        color: e.kind === '借墙命中' ? '#fff05a' : e.damage >= 3 ? '#ffd08a' : '#fff1d2',
        t: 1,
      });
      if (e.source === 0 && p.id !== 0 && p.hp === 0 && witnessed.has(p)) {
        // Remember only the visible impact point, never the victim's later position.
        knockouts.push({ x: p.x, y: p.y, char: p.char, angle: e.angle,
          dir: Math.cos(p.angle) < 0 ? -1 : 1, recall: e.kind === '回程命中' });
      }
      if (e.knock) moveBody(p, Math.cos(e.angle) * e.knock, Math.sin(e.angle) * e.knock);
      if (witnessed.has(p) && (p.id === 0 || e.source === 0)) {
        if (e.source !== null) {
          if (!reducedShake) clock.hold(e.damage >= 3 ? .068 : e.damage === 2 ? .05 : .032);
          if (e.damage >= 3) feedback = 'heavy';
          else if (e.damage === 2 && feedback !== 'heavy') feedback = 'medium';
          else feedback ??= 'light';
        }
        shake = Math.max(shake, e.damage >= 3 ? 8 : 4);
        sound(e.damage >= 3 ? 'heavy' : 'hit');
      }
      burst(p.x, p.y, e.source === null ? '#a2d4cc' : '#f1c180', e.damage >= 3 ? 16 : 8, 3);
    }
    for (const p of players)
      if (p.alive && p.hp <= 0) {
        const killer = p.lastHitBy;
        if (killer !== null && killer !== undefined) {
          players[killer].stats.kills++;
          if (p.deathCause === '回程命中') players[killer].stats.recallKills = true;
        }
        eliminate(p, p.deathCause || '神兵命中', witnessed.has(p));
      }
    for (const e of events)
      if (e.disarm) {
        const p = players[e.target];
        if (p.alive && isArmed(p) && p.disarmProtect <= 0) {
          p.action = null;
          p.charge = null;
          p.disarmProtect = 3;
          dropWeapon(ownW(p), p.x, p.y);
          if (witnessed.has(p) && (e.source === 0 || p.id === 0))
            notify(e.source === 0 ? '夺兵成功！靠近拾取' : '你的神兵被空手击落', '#f2cc83', 3);
        }
      }
    checkRoundEnd();
    if (!players[0].alive) clock.reset();
    else if (knockouts.length) {
      if (!reducedShake) clock.knockout(knockouts, aliveCount() === 1);
      feedback = 'heavy';
    }
    if (feedback) pulse(feedback);
  }
  function damage(
    source: number | null,
    target: number,
    amount: number,
    kind: string,
    angle = 0,
    knock = 0,
    disarm = false,
  ) {
    const p = players[target];
    if (!p || !p.alive || state !== 'playing') return false;
    // Consume the seal immediately so a second blow in this frame can land.
    // A shrinking zone has no attacker and always bypasses the shield.
    if (source !== null && p.char === 4 && p.buff > 0) {
      p.buff = 0;
      p.events.deflect = roundT;
      burst(p.x, p.y, CHARS[p.char].color, 18, 5);
      if (observed(p)) {
        floaters.push({ x: p.x, y: wrap(p.y - 1.6, map.height), text: '护身', color: '#abffdf', t: 0.8 });
        if (target === 0 || source === 0) sound('parry');
      }
      return false;
    }
    if (source !== null && (kind === '持械近战' || kind === '空手近战') && canParry(p, source)) {
      const a = players[source];
      if (a.action?.type === 'melee') a.action.hits.add(target);
      p.events.deflect = roundT;
      if (observed(p)) notify(target === 0 ? '架招成功！' : '天眼架招 · 攻击被抵消', '#a9e8ee', 1.5);
      burst(p.x, p.y, '#bceeff', 15, 4);
      return false;
    }
    pendingDamage.push({
      source,
      target,
      damage: amount,
      kind,
      angle,
      knock: p.char === 4 ? knock * 0.6 : knock,
      disarm,
    });
    return true;
  }
  let pendingDamage: DamageEvent[] = [];
  function checkRoundEnd() {
    if (state !== 'playing') return;
    const alive = players.filter((p) => p.alive);
    if (alive.length > 1) return;
    roundWinner = alive.length ? alive[0].id : null;
    if (roundWinner !== null) {
      scores[roundWinner]++;
      players[roundWinner].stats.rounds++;
    }
    state = 'roundover';
    roundEndT = 4;
    banner = null;
    clearInputs();
    if (roundWinner === 0) sound('win');
  }
  function nextRound() {
    if (state !== 'roundover') return;
    clock.reset();
    if (roundWinner !== null && scores[roundWinner] >= 2) {
      state = 'matchover';
      if (roundWinner === 0) {
        wins++;
        persist('wins', wins);
      }
    } else beginRound();
  }
  function returnMenu() {
    state = 'menu';
    clock.reset();
    alerts.clear();
    clearInputs();
  }
  /* ========== 输入动作与技能 ========== */
  function chargeInfo(t: number): ChargeInfo {
    if (t < C.fullCharge) {
      const q = clamp((t - C.minCharge) / (C.fullCharge - C.minCharge), 0, 1);
      return {
        speed: lerp(C.throwSpeed, C.fullThrowSpeed, q),
        range: lerp(C.throwRange, C.fullThrowRange, q),
        full: false,
      };
    }
    if (t <= C.fullEnd) return { speed: C.fullThrowSpeed, range: C.fullThrowRange, full: true };
    const q = clamp((t - C.fullEnd) / (C.decayEnd - C.fullEnd), 0, 1);
    return { speed: lerp(C.fullThrowSpeed, 32, q), range: lerp(C.fullThrowRange, 20, q), full: false };
  }
  function canAct(p: Player) {
    return p.alive && !p.action && !p.charge && state === 'playing';
  }
  function primaryDown(p: Player) {
    if (!p.alive || state !== 'playing') return;
    const w = ownW(p);
    if (canRecall(w)) {
      startReturn(w, true);
      return;
    }
    if (!canAct(p) || w.state !== 'held' || p.throwCd > 0 || p.pickLock > 0) return;
    if (p.id === 0) {
      clock.interrupt();
      buffered = null;
    }
    p.charge = { t: 0, angle: p.angle, cancel: false };
    sound('click', p);
  }
  function cancelCharge(p: Player) {
    if (p.charge) {
      if (p.id === 0) pulse('stop');
      p.charge = null;
      ownW(p).state = 'held';
    }
  }
  function primaryUp(p: Player, cancel = false) {
    if (!p.charge) return;
    const c = p.charge;
    p.charge = null;
    if (cancel || c.cancel || c.t < C.minCharge || !isArmed(p) || p.action) {
      if (p.id === 0) pulse('stop');
      return;
    }
    launch(p, c.angle, c.t);
  }
  function throwRange(p: Player, q: ChargeInfo) {
    return q.range * (p.char === 1 ? .9 : p.char === 6 ? 1.125 : 1);
  }
  function setTrajectory(w: Weapon, p: Player, angle: number, q: ChargeInfo) {
    w.state = 'out';
    w.x = p.x;
    w.y = p.y;
    w.prevX = p.x;
    w.prevY = p.y;
    w.dx = Math.cos(angle);
    w.dy = Math.sin(angle);
    w.speed = q.speed * (p.char === 2 ? 1.15 : 1);
    w.maxDistance = throwRange(p, q);
    w.distance = 0;
    w.age = 0;
    w.full = q.full;
    w.bounces = 0;
    w.route = p.char === 1 && p.empowered ? 'curve' : null;
  }
  // 预览和实战共用弹道，预览只记录转向点，不触发音效、雷印或状态切换。
  function aimPath(p: Player): AimPoint[] {
    if (!p?.charge || !visible(players[observerId], p)) return [];
    return trajectory(p, p.charge.angle, p.charge.t);
  }
  function trajectory(p: Player, angle: number, seconds: number) {
    const w = { ...ownW(p) };
    const points: AimPoint[] = [{ x: p.x, y: p.y }];
    setTrajectory(w, p, angle, chargeInfo(seconds));
    // Only the curved portion changes direction every tick. Sweep the
    // remaining straight segments in one call, including wall bounces.
    const horizon = 143 / 60;
    while (w.age < horizon - 1e-9) {
      const dt = w.route ? 1 / 60 : horizon - w.age;
      w.age += dt;
      if (moveOutbound(w, dt, points)) break;
    }
    points.push({ x: w.x, y: w.y });
    return points;
  }
  function launch(p: Player, angle: number, t: number) {
    const w = ownW(p),
      q = chargeInfo(t),
      enh = p.empowered;
    setTrajectory(w, p, angle, q);
    w.rally = 0;
    w.striker = p.id;
    w.reachedEnd = false;
    w.hitOut = new Set();
    w.hitBack = new Set();
    w.lastHits = {};
    w.trail = [];
    w.spin = 0;
    w.eyeReturn = p.char === 2 && enh;
    w.thunderMark = p.char === 3 && enh;
    w.frost = p.char === 6 && enh;
    if (w.frost) p.buff = 0;
    w.lastBounce = null;
    w.returnPoint = null;
    w.path = [];
    w.blockedT = 0;
    p.throwCd = 0.24;
    p.events.throw = roundT;
    p.release = { angle, full: q.full };
    if (p.id === 0) pulse(q.full ? 'medium' : 'light');
    p.stats.throws++;
    p.angle = angle;
    if (enh) {
      p.empowered = false;
      if (p.char === 0) {
        for (let i = 0; i < 2; i++) {
          const c = p.clones[i] || { x: p.x, y: p.y };
          spawnPhantom(p, c, angle + ((i ? 1 : -1) * Math.PI) / 10, q);
        }
      }
    }
    announceThrow(p, w);
    sound('throw', p);
    burst(p.x, p.y, CHARS[p.char].color, 7, 2);
    if (p.id === 0 && tutorialStep < 2) tutorialStep = 2;
  }
  // 投掷结束只停在原地。与碰落的兵器不同，驻留期间不伤人、不可拾取或扣押。
  function park(w: Weapon) {
    w.state = 'parked';
    w.prevX = w.x;
    w.prevY = w.y;
    w.stable = w.speed = w.dx = w.dy = 0;
    w.rally = 0;
    w.striker = w.owner;
    w.trail = [];
    w.path = [];
    phantoms = phantoms.filter(s => s.owner !== w.owner);
  }
  function canRecall(w: Weapon) {
    return w.state === 'parked' || (w.state === 'out' && !w.rally);
  }
  function startReturn(w: Weapon, manual: boolean) {
    if (!manual || state !== 'playing' || !players[w.owner]?.alive || !canRecall(w)) return;
    if (w.owner === 0) {
      clock.interrupt();
      pulse('light');
    }
    w.rally = 0;
    w.striker = w.owner;
    w.state = 'return';
    players[w.owner].events.recall = roundT;
    w.speed = C.returnSpeed * (players[w.owner].char === 5 ? 1.2 : 1);
    w.hitBack = new Set();
    w.returnPoint = w.eyeReturn && w.lastBounce ? { ...w.lastBounce } : null;
    const target = w.returnPoint || players[w.owner];
    const angle = bearing(w, target);
    w.dx = Math.cos(angle);
    w.dy = Math.sin(angle);
    w.path = [];
    w.pathTimer = 0;
    w.blockedT = 0;
    phantoms = phantoms.filter((s) => s.owner !== w.owner);
    if (w.owner === 0) sound('recall');
  }
  // Accept one early press during the last 100 ms of recovery. A new
  // press replaces the old one. Never queue against a held charge or stun.
  type Buffered = { until: number } & (
    { kind: 'melee' } | { kind: 'dodge'; angle?: number } | { kind: 'skill'; target: Point | null }
  );
  let buffered: Buffered | null = null;
  const grace = .1;
  function ready(p: Player, cd: number, command: Buffered) {
    if (state !== 'playing' || !p.alive || p.charge) return false;
    const wait = Math.max(cd, p.action ? p.action.duration - p.action.t : 0);
    if (p.id === 0) {
      buffered = wait <= grace + 1e-9 && p.stun <= 0 && (p.action || cd > 0) ? command : null;
      if (wait <= grace + 1e-9) clock.interrupt();
    }
    return !p.action && cd <= 0;
  }
  function acceptBuffer(p: Player) {
    const cmd = buffered;
    if (!cmd) return;
    if (roundT > cmd.until + 1e-9 || p.stun > 0 || p.charge || !p.alive) {
      buffered = null;
      return;
    }
    if (p.action) return;
    if (cmd.kind === 'melee' && p.meleeCd <= 0 && p.pickLock <= 0) tryMelee(p);
    if (cmd.kind === 'dodge' && p.dodgeCd <= 0) tryDodge(p, cmd.angle);
    if (cmd.kind === 'skill' && p.skillCd <= 0) trySkill(p, cmd.target);
  }
  function tryMelee(p: Player) {
    if (!ready(p, Math.max(p.meleeCd, p.pickLock), { kind: 'melee', until: roundT + grace })) return;
    const armed = isArmed(p),
      a = p.angle,
      enh = p.empowered && p.char !== 6;
    ownW(p).state = armed ? 'melee' : ownW(p).state;
    let side = 0;
    if (p.char === 0 && enh) {
      const lateral = p.moveX * -Math.sin(a) + p.moveY * Math.cos(a);
      side = Math.abs(lateral) >= 0.35 ? Math.sign(lateral) : 0;
    }
    p.action = {
      type: 'melee',
      t: 0,
      armed,
      angle: a,
      windup: armed ? 0.18 : 0.1,
      duration: armed ? 0.3 : 0.2,
      hits: new Set(),
      enh,
      side,
      didAttack: false,
    };
    p.meleeCd = armed ? (p.char === 1 ? 0.7 : 0.8) : 0.6;
    if (enh) p.empowered = false;
    sound('click', p);
  }
  function tryDodge(p: Player, angle?: number) {
    if (p.stun > 0 || !ready(p, p.dodgeCd, { kind: 'dodge', angle, until: roundT + grace })) return;
    let dx = p.moveX,
      dy = p.moveY;
    if (angle !== undefined || Math.hypot(dx, dy) < 0.1) {
      dx = Math.cos(angle ?? p.angle);
      dy = Math.sin(angle ?? p.angle);
    }
    p.action = {
      type: 'dodge',
      t: 0,
      duration: 0.2,
      angle: Math.atan2(dy, dx),
      distance: p.char === 0 ? 3.6 : 3,
      nearAward: false,
    };
    p.angle = Math.atan2(dy, dx);
    p.dodgeCd = p.char === 7 ? 1.15 : 1.65;
    cancelCharge(p);
    sound('dodge', p);
  }
  function thunderTarget(p: Player, target: Point | null) {
    const { x: dx, y: dy } = offset(p, target ?? p, map);
    const scale = THUNDER_RANGE / Math.max(THUNDER_RANGE, Math.hypot(dx, dy));
    return { ...safePoint(p.x + dx * scale, p.y + dy * scale), r: 3 };
  }
  function trySkill(p: Player, target: Point | null = null) {
    if ((p.char === 5 && p.stun > 0) ||
        !ready(p, p.skillCd, { kind: 'skill', target, until: roundT + grace })) return;
    p.events.skill = roundT;
    const hero = CHARS[p.char];
    p.skillCd = hero.cd;
    p.empowered = p.char < 4 || p.char === 6;
    p.buff = p.char === 0 || p.char === 3 || p.char === 6 ? 4 : 3;
    if (p.char === 0 || p.char === 5) {
      const spacing = p.char === 5 ? 0.85 : 1.2;
      p.clones = [-1, 1].map((s) => ({
        ...safePoint(p.x - Math.sin(p.angle) * s * spacing, p.y + Math.cos(p.angle) * s * spacing),
        angle: p.angle,
        life: p.buff,
      }));
      if (p.char === 5) {
        burst(p.x, p.y, hero.color, 12, 3);
        moveBody(p, Math.cos(p.angle) * 3.6, Math.sin(p.angle) * 3.6);
      }
    } else if (p.char === 3) {
      thunders.push({ owner: p.id, ...thunderTarget(p, target), t: 0.8 });
    }
    sound('skill', p);
    if (p.id === 0) notify(hero.skill + ' · ' + hero.tip, hero.color, 2.2);
  }
  function tryPickup(p: Player) {
    if (!canAct(p) || p.pickLock > 0) return;
    const item = getPickup(p);
    if (!item) return;
    if (item.type === 'weapon') {
      const w = item.w;
      if (w.owner === p.id) {
        w.state = 'held';
        w.detainedBy = null;
        if (observed(p)) notify(
          p.id === 0 ? `${CHARS[p.char].weapon}已回到手中` : `0${p.id + 1} 号拾回神兵`,
          '#d8d59c',
          1.5,
        );
      } else {
        if (p.detain !== null) return;
        w.state = 'detained';
        w.detainedBy = p.id;
        w.detainT = C.detainTime;
        p.detain = w.owner;
        players[w.owner].charge = null;
        if (p.id === 0) notify(`已扣押 0${w.owner + 1} 号神兵 · 5 秒`, '#efbf84', 2.5);
        else if (w.owner === 0) {
          const holder = observed(p) ? ` 0${p.id + 1} 号` : '';
          notify(`本命被${holder}扣押 · 5 秒`, '#efbf84', 2.5);
        }
      }
      p.stats.pickups++;
      p.pickLock = 0.2;
      sound('pick', p);
      burst(w.x, w.y, '#f0d38a', 12, 2);
    } else {
      p.artifact = item.a.type;
      artifacts.splice(artifacts.indexOf(item.a), 1);
      p.pickLock = 0.2;
      sound('pick', p);
      if (p.id === 0) notify(`获得法宝 · ${item.a.name}`, '#d8c6f1', 2);
    }
  }
  function immobilize(p: Player) {
    if (p.stunImmune > 0) return false;
    p.stun = 0.8;
    p.stunImmune = 1.8;
    if (p.action?.type === 'dodge') p.action = null;
    return true;
  }
  function tryArtifact(p: Player) {
    if (!canAct(p) || !p.artifact) return;
    const type = p.artifact;
    if (type === '葫芦') {
      const targets = players
        .filter((q) => q.alive && q.id !== p.id && dist(p, q) <= 6 && clearLine(p.x, p.y, q.x, q.y))
        .sort((a, b) => dist(p, a) - dist(p, b));
      if (!targets.length) {
        if (p.id === 0) notify('前方 6 米内暂无合法目标', '#a8bcb5', 1.3);
        return;
      }
      const q = targets[0];
      immobilize(q);
      if (p.id === 0 || q.id === 0)
        notify(p.id === 0 ? '紫金葫芦 · 定身！' : '你被紫金葫芦定身', '#d4bdf0', 1.5);
    } else if (type === '芭蕉扇') {
      for (const q of players)
        if (
          q.alive &&
          q.id !== p.id &&
          dist(p, q) <= 5 &&
          angleDiff(bearing(p, q), p.angle) <= Math.PI / 4 &&
          clearLine(p.x, p.y, q.x, q.y)
        ) {
          const a = bearing(p, q);
          moveBody(q, Math.cos(a) * 3, Math.sin(a) * 3);
        }
      sound('throw', p);
    } else {
      p.revealUntil = roundT + 3;
      for (const other of players) if (other !== p && other.clones.length) {
        other.clones = other.clones.filter((clone) => !inSight(p, clone, map));
        if (other.char === 5 && !other.clones.length) other.buff = 0;
      }
      phantoms = phantoms.filter((w) => w.owner === p.id || !inSight(p, w, map));
      if (observed(p))
        notify(p.id === 0 ? '照妖镜 · 破除视野内幻影，预见弹道 3 秒' : '照妖镜正在扫描', '#c8d9f0', 1.5);
    }
    p.artifact = null;
    sound('skill', p);
  }
  function canParry(p: Player, source: number | null) {
    const a = p.action;
    if (source === null || !a || a.type !== 'melee' || !a.enh || p.char !== 2) return false;
    if (a.t > (a.armed ? 0.134 : 0.067)) return false;
    const q = players[source];
    return angleDiff(bearing(p, q), a.angle) <= Math.PI / 4;
  }
  function addZone(owner: number, x: number, y: number) {
    zones.push({ owner, ...safePoint(x, y), r: 1.5, arm: 0.3, t: 1.2 });
  }
  function releaseWeapon(w: Weapon, holder: Player) {
    if (w.state === 'destroyed') return;
    w.state = 'knocked';
    w.x = holder.x;
    w.y = holder.y;
    w.prevX = w.x;
    w.prevY = w.y;
    w.knockedT = 0;
    w.dropProtect = true;
    w.detainedBy = null;
    w.detainT = 0;
    w.dx = 0;
    w.dy = 0;
    w.trail = [];
    if (w.owner === 0 || holder.id === 0)
      notify(`${CHARS[players[w.owner].char].weapon}已释放 · 原主优先拾取`, '#e9c88e', 2);
  }
  function dropWeapon(w: Weapon, x = w.x, y = w.y) {
    w.frost = false;
    if (!['out', 'return', 'held', 'detained'].includes(w.state)) return;
    w.state = 'knocked';
    w.prevX = w.x = wrap(x, map.width);
    w.prevY = w.y = wrap(y, map.height);
    w.knockedT = 0;
    w.dropProtect = false;
    const a = random() * TAU;
    w.dx = Math.cos(a);
    w.dy = Math.sin(a);
    w.trail = [];
    phantoms = phantoms.filter((s) => s.owner !== w.owner);
    if (w.owner === 0) notify(`${CHARS[players[w.owner].char].weapon}掉落 · 当前空手`, '#edbd82', 2.4);
    sound('drop', w);
  }
  function spawnPhantom(p: Player, c: Point, angle: number, q: ChargeInfo) {
    phantoms.push({
      owner: p.id,
      char: p.char,
      x: c.x,
      y: c.y,
      prevX: c.x,
      prevY: c.y,
      dx: Math.cos(angle),
      dy: Math.sin(angle),
      speed: q.speed,
      distance: 0,
      maxDistance: q.range,
      age: 0,
      life: p.buff,
      spin: 0,
      trail: [],
      bounces: 0,
    });
  }
  /* ========== 玩家、AI 与战斗更新 ========== */
  // 只在出手的一刻判定接收者，之后双方走动不会改变出手点或增删接收者。
  // 弹反是一次新的出手，覆盖同一神兵的旧告警，归属以实际出手者为准。
  const alerts = new Map<Weapon, {
    message: Omit<ThrowAlert, 'life'>;
    recipients: Set<number>;
    until: number;
  }>();
  function announceThrow(source: Player, w: Weapon) {
    const recipients = new Set<number>();
    for (const observer of players)
      if (observer.alive && !inSight(observer, source, map)) recipients.add(observer.id);
    if (!recipients.size) {
      alerts.delete(w);
      return;
    }
    alerts.set(w, {
      message: { owner: source.id, x: source.x, y: source.y, dx: w.dx, dy: w.dy },
      recipients,
      until: roundT + C.alertTime,
    });
  }
  function throwAlerts(observer: Player): ThrowAlert[] {
    const out: ThrowAlert[] = [];
    if (!observer?.alive) return out;
    for (const { message, recipients, until } of alerts.values()) {
      if (recipients.has(observer.id) && until > roundT)
        out.push({ ...message, life: until - roundT });
    }
    return out;
  }
  function visible(observer: Player, target: Player) {
    return !!observer?.alive && target.alive && inSight(observer, target, map);
  }
  function observedWeapon(w: Weapon) {
    if (w.owner === observerId) return true;
    if (w.state === 'destroyed') return false;
    if (w.state === 'held' || w.state === 'melee') return observed(players[w.owner]);
    if (w.state === 'detained') return w.detainedBy !== null && observed(players[w.detainedBy]);
    return observed(w);
  }
  function nearestEnemy(p: Player, max = SIGHT_RADIUS): Player | null {
    return (
      players
        .filter((q) => q !== p && visible(p, q) && dist(p, q) <= max && clearLine(p.x, p.y, q.x, q.y))
        .sort((a, b) => dist(p, a) - dist(p, b))[0] || null
    );
  }
  function incomingWeapon(p: Player): Weapon | null {
    for (const w of weapons) {
      if (w.state !== 'out' && w.state !== 'return') continue;
      if (attacker(w) === p.id || !inSight(p, w, map)) continue;
      if ((w.state === 'out' ? w.hitOut : w.hitBack).has(p.id)) continue;
      const { x: dx, y: dy } = offset(w, p, map);
      const along = w.dx * dx + w.dy * dy;
      if (along <= 0 || along > w.speed * 0.36) continue;
      if (w.state === 'out' && along > w.maxDistance - w.distance + 0.65) continue;
      if (Math.abs(w.dx * dy - w.dy * dx) < 0.85 && clearLine(w.x, w.y, p.x, p.y)) return w;
    }
    return null;
  }
  // 巡逻只依赖公开地标和自己的出生位置，不读隐藏对手的坐标。
  const center = { x: 0, y: 0 };
  function explore(p: Player): Point {
    if (zone?.shrinking) return center;
    // 同向绕场可能一直错过。脱战五秒后去争夺同一个风阵，每十秒轮换一处。
    if (roundT - p.lastContact > 5) {
      // 双人局没有队伍可会合，交替巡查开场赛道和其他路线。
      if (initialCount === 2 && (roundT - p.lastContact) % 12 < 6)
        return { x: map.spawns[p.id][0], y: 0 };
      const index = 2 * (round - 1) + Math.floor((roundT - 5) / 10);
      return map.pads[index % map.pads.length];
    }
    const [x, y] = map.spawns[p.id];
    const side = Math.sign(x) || (p.id % 2 ? 1 : -1);
    const lane = Math.sign(y) || -side;
    const bridge = { x: side * map.wing, y: lane * map.bridges[2] };
    const rim = { x: side * 17 * map.scale, y: lane * 26 * map.scale };
    const far = { x: -bridge.x, y: -bridge.y };
    // 每组先在本岛相向交锋，再从两条不同的桥路巡查，落单者从侧面切入。
    const opening = { x: y ? x : map.spawns[0][0], y: 0 };
    const stops = [opening, bridge, rim, center, far];
    if (dist(p, stops[p.aiWaypoint]) < 2) p.aiWaypoint = (p.aiWaypoint + 1) % stops.length;
    return stops[p.aiWaypoint];
  }

  // 只存坐标副本，不保留目标引用。警报的记忆期限从出手算起，避免每帧续期。
  function remember(p: Player, seen: Player | null) {
    if (seen) {
      p.lastContact = roundT;
      p.aiMemory = { x: seen.x, y: seen.y, until: roundT + 3 };
    } else {
      for (const alert of throwAlerts(p)) {
        const until = roundT + alert.life + (3 - C.alertTime);
        if (dist(p, alert) <= 30 && (!p.aiMemory || until > p.aiMemory.until))
          p.aiMemory = { x: alert.x, y: alert.y, until };
      }
    }
    if (p.aiMemory && (roundT >= p.aiMemory.until || dist(p, p.aiMemory) > 30)) p.aiMemory = null;
    return p.aiMemory;
  }
  function patrol(p: Player, dest: Point): Point {
    if (p.char === 7 && p.skillCd <= 0 && inSight(p, dest, map) && !clearLine(p.x, p.y, dest.x, dest.y))
      trySkill(p);
    // Only route to a gate when it clearly saves distance. The destination
    // is already a visible object, a last known point or a patrol waypoint.
    if (!p.portalCd && p.portalLock === null && !p.charge) {
      let best = dist(p, dest) - 5, next = dest;
      for (const gate of map.portals) {
        if (!portalOpen(map, gate, zone)) continue;
        const cost = dist(p, gate) + dist(map.portals[gate.to], dest);
        if (cost < best) {
          best = cost;
          next = gate;
        }
      }
      if (next !== dest) return offset(p, next, map);
      // Pass around an unwanted portal, especially on the way back from
      // the diagonal lanes. Deliberate shortcuts took priority above.
      const move = offset(p, dest, map);
      const length = Math.hypot(move.x, move.y);
      for (const gate of map.portals) {
        if (!portalOpen(map, gate, zone) || dist(p, gate) > 8 || dist(dest, gate) <= gate.r) continue;
        const hit = segmentPoint(p.x, p.y, dest.x, dest.y, gate.x, gate.y);
        if (hit.t <= 0 || hit.d > gate.r + .4) continue;
        const d = offset(p, gate, map);
        const side = Math.sign(d.x * move.y - d.y * move.x) || 1;
        const k = side * (gate.r + 1.5) / length;
        return { x: d.x - move.y * k, y: d.y + move.x * k };
      }
    }
    return offset(p, dest, map);
  }
  // Never consult hidden fighters when selecting or refreshing a bank.
  // A mirror gives only a candidate. Validate both legs using the actual
  // trajectory so sliding walls, scenery and the charge range still count.
  function bankAim(p: Player, target: Player, seconds: number) {
    if (!visible(p, target) || (p.char === 1 && p.empowered)) return null;
    const range = throwRange(p, chargeInfo(seconds));
    return bankShot(map, p, target, C.weaponR, range, angle => {
      const path = trajectory(p, angle, seconds);
      const turn = path[1], end = path[2];
      return !!(turn?.bounce && end &&
        segmentPoint(turn.x, turn.y, end.x, end.y, target.x, target.y).d < .35);
    });
  }
  function nearestVisible(p: Player) {
    let nearest: Player | null = null, best = Infinity;
    for (const q of players) {
      if (q === p || !visible(p, q)) continue;
      const d = dist(p, q);
      if (d < best) {
        best = d;
        nearest = q;
      }
    }
    return nearest;
  }
  function aiThink(p: Player, dt: number) {
    p.aiThink -= dt;
    const w = ownW(p);
    if (p.charge) {
      const direct = nearestEnemy(p);
      const target = direct ?? nearestVisible(p);
      const t = remember(p, target);
      const release = p.charge.t >= p.aiCharge;
      if (direct) p.charge.angle = bearing(p, direct);
      else if (target) {
        // Recheck a moving target at decision rate and again on release.
        if (p.aiThink > 0 && !release) return;
        p.aiThink = .12;
        const angle = bankAim(p, target, release ? p.charge.t : p.aiCharge);
        if (angle !== null) p.charge.angle = angle;
        else if (release) return primaryUp(p, true);
      } else if (t) p.charge.angle = bearing(p, t);
      if (release) primaryUp(p, !t || (!target && !clearLine(p.x, p.y, t.x, t.y)));
      return;
    }
    if (p.aiThink > 0) return;
    p.aiThink = 0.1 + random() * 0.09;
    // AI 也必须主动召回。只用可见对手判断是否提前拉回。
    if (w.state === 'parked' && w.stable >= .25) {
      const linedUp = players.some(q => q !== p && visible(p, q) &&
        segmentPoint(w.x, w.y, p.x, p.y, q.x, q.y).d <= .65);
      if (linedUp || w.stable >= .65) startReturn(w, true);
    }
    if (canAct(p) && p.dodgeCd <= 0 && p.stun <= 0) {
      const threat = incomingWeapon(p);
      if (threat && random() < 0.38) {
        tryDodge(p, Math.atan2(-threat.dx, threat.dy));
        return;
      }
    }
    const retreat = zone?.shrinking && dist(p, center) > Math.max(zone.radius * 0.8, zone.radius - 4);
    const target = retreat ? null : nearestEnemy(p);
    const memory = remember(p, target);
    let mx = 0,
      my = 0;
    if (target) {
      const d = dist(p, target),
        a = bearing(p, target);
      p.angle = a;
      if (isArmed(p)) {
        if (d < 2.35) {
          tryMelee(p);
          mx = -Math.cos(a) * 0.2;
          my = -Math.sin(a) * 0.2;
        } else {
          if (d < 5) {
            mx = -Math.cos(a) * 0.55 - Math.sin(a) * p.aiStrafe * 0.6;
            my = -Math.sin(a) * 0.55 + Math.cos(a) * p.aiStrafe * 0.6;
          } else {
            mx = Math.cos(a) * 0.5 - Math.sin(a) * p.aiStrafe * 0.35;
            my = Math.sin(a) * 0.5 + Math.cos(a) * p.aiStrafe * 0.35;
          }
          if (random() < 0.32) {
            p.aiCharge = 0.32 + random() * 0.69;
            primaryDown(p);
          }
        }
      } else {
        if (d < 1.08) tryMelee(p);
        const dest = patrol(p, w.state === 'dropped' && inSight(p, w, map) ? w : target);
        mx = dest.x;
        my = dest.y;
        // Don't recall a reflected shot just before it reaches the target.
        if (w.state === 'out' && w.age > .5 && d < 6 && random() < .25) {
          const toTarget = offset(w, target, map);
          if (w.hitOut.has(target.id) || toTarget.x * w.dx + toTarget.y * w.dy <= 0)
            startReturn(w, true);
        }
      }
      if (p.skillCd <= 0 && d < 13 && random() < 0.12)
        trySkill(p, p.char === 3 ? { x: target.x, y: target.y } : null);
      if (p.artifact && d < 5 && random() < 0.1) tryArtifact(p);
    } else {
      const enemy = nearestVisible(p);
      if (enemy && !retreat) {
        remember(p, enemy);
        if (isArmed(p) && canAct(p) && p.throwCd <= 0 && p.pickLock <= 0 && random() < .23) {
          const angle = bankAim(p, enemy, C.fullCharge);
          if (angle !== null) {
            p.angle = angle;
            p.aiCharge = C.fullCharge;
            p.moveX = p.moveY = 0;
            primaryDown(p);
            return;
          }
        }
      }
      // 对最后目击点或出手点偶尔盲投。能看到这块空地时不再对空地蓄力。
      if (
        !retreat && !enemy && memory && !inSight(p, memory, map) && isArmed(p) &&
        canAct(p) && p.throwCd <= 0 && p.pickLock <= 0 &&
        clearLine(p.x, p.y, memory.x, memory.y) && random() < 0.065
      ) {
        p.angle = bearing(p, memory);
        p.moveX = p.moveY = 0;
        p.aiCharge = C.fullCharge;
        primaryDown(p);
        return;
      }
      const relic = !p.artifact && artifacts.find((a) => dist(p, a) < 9);
      const clue = memory && !inSight(p, memory, map) ? memory : null;
      // Own dropped weapons are public. A portal can put one far beyond sight.
      const recover = w.state === 'dropped' && (!enemy || inSight(p, w, map)) &&
        (!zone?.shrinking || dist(w, center) < zone.radius);
      const goal = recover ? w : enemy || clue || relic;
      const dest = patrol(p, retreat ? center : goal || explore(p));
      mx = dest.x;
      my = dest.y;
      if (Math.hypot(mx, my) < 0.1) {
        mx = p.aiStrafe;
        my = 0;
      }
    }
    const pickup = getPickup(p);
    if (pickup && pickup.type === 'weapon') {
      const own = pickup.w.owner === p.id;
      if (own || isArmed(p) || !deployed(p)) {
        const a = bearing(p, pickup);
        mx = Math.cos(a);
        my = Math.sin(a);
        if (pickup.d < 1.45) tryPickup(p);
      }
    }
    if (pickup?.type === 'artifact' && pickup.d < 1.45) tryPickup(p);
    if (Math.hypot(mx, my) < 0.1 && random() < 0.08) p.aiStrafe *= -1;
    p.moveX = mx;
    p.moveY = my;
  }
  // Avoid a one-tick delay when a cooldown falls exactly on the input window.
  const cooldown = (remaining: number, dt: number) => remaining <= dt + 1e-9 ? 0 : remaining - dt;
  // Teleport on entry only. The lock prevents immediate return at the
  // destination, even if the player waits on the doorway for several seconds.
  function portalStep(p: Player, dt: number) {
    p.portalCd = cooldown(p.portalCd, dt);
    p.portalFlash = cooldown(p.portalFlash, dt);
    if (p.portalLock !== null) {
      const locked = map.portals[p.portalLock];
      if (dist(p, locked) <= locked.r + .08) return;
      p.portalLock = null;
    }
    for (let i = 0; i < map.portals.length; i++) {
      const gate = map.portals[i];
      if (dist(p, gate) > gate.r) continue;
      p.portalLock = i;
      if (p.portalCd || !portalOpen(map, gate, zone)) return;
      const exit = map.portals[gate.to];
      p.x = p.px = exit.x;
      p.y = p.py = exit.y;
      p.vx = p.vy = p.walkVX = p.walkVY = 0;
      p.portalLock = gate.to;
      p.portalCd = 3;
      p.portalPair = gate.pair;
      p.portalFlash = .4;
      // Flying weapons stay in the world. Any cached return route led to
      // the old position and must be recalculated before the next move.
      const w = ownW(p);
      w.path = [];
      w.pathTimer = 0;
      if (p.id === 0) {
        sound('skill');
        pulse('light');
        notify(gate.pair === 0 ? '月门穿梭 · 已抵达对岸' : '星门穿梭 · 已抵达对岸', '#affdff', 1.25);
      } else {
        p.aiThink = 0;
        p.aiMemory = null;
      }
      return;
    }
  }
  function updatePlayers(dt: number) {
    for (const p of players) {
      p.px = p.x;
      p.py = p.y;
      if (!p.alive) continue;
      p.meleeCd = cooldown(p.meleeCd, dt);
      p.throwCd = cooldown(p.throwCd, dt);
      p.dodgeCd = cooldown(p.dodgeCd, dt);
      p.skillCd = cooldown(p.skillCd, dt);
      p.buff = Math.max(0, p.buff - dt);
      if (p.buff <= 0) p.empowered = false;
      p.stun = Math.max(0, p.stun - dt);
      p.stunImmune = Math.max(0, p.stunImmune - dt);
      p.slowT = Math.max(0, p.slowT - dt);
      p.disarmProtect = Math.max(0, p.disarmProtect - dt);
      p.pickLock = cooldown(p.pickLock, dt);
      p.hurt = Math.max(0, p.hurt - dt);
      p.manualAim = Math.max(0, p.manualAim - dt);
      p.disarmT = Math.max(0, p.disarmT - dt);
      if (p.disarmT <= 0) p.disarmTarget = null;
      for (const c of p.clones) c.life -= dt;
      p.clones = p.clones.filter((c) => c.life > 0);
      if (p.charge) {
        const before = p.charge.t;
        p.charge.t += dt;
        // 消除固定步长累加到满蓄力边界时的浮点误差。
        for (const mark of [C.minCharge, C.fullCharge, C.fullEnd]) {
          if (Math.abs(p.charge.t - mark) < 1e-9) p.charge.t = mark;
        }
        p.angle = p.charge.angle;
        if (p.id === 0 && !p.charge.cancel) {
          // Short, finite pulses at progressively smaller intervals. No timer
          // can outlive the held input or loop indefinitely at full power.
          for (const mark of [.09, .33, .52, .67, C.fullCharge]) {
            if (before < mark && p.charge.t >= mark)
              pulse(mark === C.fullCharge ? 'heavy' : mark >= .52 ? 'medium' : 'light');
          }
        }
        if (p.id === 0 && !p.charge.cancel && p.charge.t >= C.fullCharge && before < C.fullCharge) {
          sound('charge');
          notify('满蓄力！直击、反弹均为 3 点', '#ffe09a', 1);
        }
      }
      if (p.id === 0) {
        humanMovement();
        acceptBuffer(p);
      } else aiThink(p, dt);
      let mx = p.moveX,
        my = p.moveY,
        l = Math.hypot(mx, my);
      if (l > 1) {
        mx /= l;
        my /= l;
      }
      let speed = isArmed(p) ? C.moveSpeed : C.unarmedSpeed;
      if (map.pads.some((pad) => dist(p, pad) <= pad.r)) {
        if (p.windUntil <= roundT) burst(p.x, p.y, '#64ffe6', 10, 4);
        p.windUntil = roundT + 1.2;
      }
      if (p.windUntil > roundT) speed *= 1.5;
      if (p.charge) speed *= 0.85;
      if (p.char === 1 && p.buff > 0) speed *= 1.5;
      if (p.char === 7 && p.buff > 0) speed *= 1.4;
      if (p.slowT > 0) speed *= 1 - p.slow;
      if (p.stun > 0) speed = 0;
      if (p.action?.type === 'melee') speed *= p.action.armed ? 0.7 : 0.9;
      if (p.id !== 0 && !p.action && p.manualAim <= 0 && !p.charge && l > 0.1) p.angle = Math.atan2(my, mx);
      if (p.action) {
        const a = p.action;
        a.t += dt;
        if (a.type === 'dodge') {
          if (p.stun <= 0) {
            moveBody(
              p,
              ((Math.cos(a.angle) * a.distance) / 0.2) * dt,
              ((Math.sin(a.angle) * a.distance) / 0.2) * dt,
            );
          }
          if (a.t >= a.duration - 1e-9) p.action = null;
        } else {
          if (a.enh && a.t < a.windup && p.stun <= 0) {
            let da = a.angle,
              distance = 0;
            if (p.char === 0 && a.side) {
              da = a.angle + (a.side * Math.PI) / 2;
              distance = a.armed ? 0.9 : 0.6;
            } else if (p.char === 1) {
              distance = a.armed ? 1.2 : 0.7;
            }
            if (distance)
              moveBody(
                p,
                ((Math.cos(da) * distance) / a.windup) * dt,
                ((Math.sin(da) * distance) / a.windup) * dt,
              );
            else walk(p, 0, 0, speed, dt);
          } else walk(p, mx, my, speed, dt);
          if (!a.didAttack && a.t >= a.windup) {
            a.didAttack = true;
            meleeAttack(p, a);
            if (a.enh && p.char === 3)
              addZone(
                p.id,
                p.x + Math.cos(a.angle) * (a.armed ? 1.2 : 0.8),
                p.y + Math.sin(a.angle) * (a.armed ? 1.2 : 0.8),
              );
          }
          if (a.t >= a.duration - 1e-9) {
            p.action = null;
            if (a.armed && ownW(p).state === 'melee') ownW(p).state = 'held';
          }
        }
      } else walk(p, mx, my, speed, dt);
      portalStep(p, dt);
      if (p.id === 0 && buffered && !p.action) acceptBuffer(p);
      p.vx = wrap(p.x - p.px, map.width) / Math.max(dt, 0.001);
      p.vy = wrap(p.y - p.py, map.height) / Math.max(dt, 0.001);
    }
    for (let i = 0; i < players.length; i++)
      for (let j = i + 1; j < players.length; j++) {
        const a = players[i],
          b = players[j];
        if (!a.alive || !b.alive) continue;
        const { x: dx, y: dy } = offset(a, b, map);
        const d = Math.hypot(dx, dy);
        if (d < 0.8) {
          const push = (0.8 - d) / 2,
            nx = d ? dx / d : 1,
            ny = d ? dy / d : 0;
          translate(a, -nx * push, -ny * push);
          translate(b, nx * push, ny * push);
        }
      }
  }
  function humanMovement() {
    const p = players[0];
    let x = (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + joy.dx,
      y = (keys.s ? 1 : 0) - (keys.w ? 1 : 0) + joy.dy;
    const ax = (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0),
      ay = (keys.arrowdown ? 1 : 0) - (keys.arrowup ? 1 : 0);
    if (ax || ay) {
      p.angle = worldAngle(ax, ay);
      if (p.charge) p.charge.angle = p.angle;
      p.manualAim = 0.2;
    } else if (p.charge && chargePointer?.mouse) {
      const dx = chargePointer.x, dy = chargePointer.y;
      if (Math.hypot(dx, dy) > 0.1) p.angle = p.charge.angle = Math.atan2(dy, dx);
    }
    const move = worldMovement(x, y);
    p.moveX = move.x;
    p.moveY = move.y;
    if (!p.action && !p.charge && p.manualAim <= 0 && Math.hypot(move.x, move.y) > .1)
      p.angle = Math.atan2(move.y, move.x);
  }
  function meleeAttack(p: Player, a: MeleeAction) {
    const range = a.armed ? (p.char === 2 ? 3 : 2.5) : 1.2,
      arc = (a.armed ? (p.char === 0 ? 140 : p.char === 2 ? 70 : 120) : 70) + (p.char === 1 ? 30 : 0);
    for (const q of players) {
      if (!q.alive || q.id === p.id || a.hits.has(q.id) || dist(p, q) > range) continue;
      const ang = bearing(p, q);
      if (angleDiff(ang, a.angle) > (arc * Math.PI) / 360 || !clearLine(p.x, p.y, q.x, q.y)) continue;
      a.hits.add(q.id);
      let disarm = false,
        knock = a.armed ? (p.char === 3 ? 2.5 : 2) : 1;
      if (!a.armed && !deployed(p) && isArmed(q) && q.disarmProtect <= 0) {
        if (p.disarmTarget === q.id && p.disarmT > 0) {
          disarm = true;
          knock = 1.5;
          p.disarmTarget = null;
          p.disarmT = 0;
        } else {
          p.disarmTarget = q.id;
          p.disarmT = 2.5;
          knock = 0.3;
          if (p.id === 0) notify('夺兵进度 1 / 2 · 2.5 秒内再击中', '#e7ca86', 1.4);
        }
      }
      damage(p.id, q.id, a.armed ? 3 : 1, a.armed ? '持械近战' : '空手近战', a.angle, knock, disarm);
    }
    sound(a.armed ? 'throw' : 'click', p);
  }
  /* ========== 神兵飞行、反弹、归属 ========== */
  function updateWeapons(dt: number) {
    for (const w of weapons) {
      const p = players[w.owner];
      if (w.state === 'destroyed') continue;
      if (!p.alive) {
        w.state = 'destroyed';
        continue;
      }
      if (w.state === 'detained') {
        w.detainT -= dt;
        const holder = w.detainedBy === null ? undefined : players[w.detainedBy];
        if (!holder || !holder.alive) {
          if (holder) holder.detain = null;
          releaseWeapon(w, holder || p);
        } else if (w.detainT <= 0) {
          holder.detain = null;
          releaseWeapon(w, holder);
        }
        continue;
      }
      if (w.state === 'knocked') {
        w.knockedT += dt;
        if (w.knockedT < 0.35 && Math.hypot(w.dx, w.dy) > 0) translate(w, w.dx * 6 * dt, w.dy * 6 * dt);
        if (w.knockedT >= 0.5) {
          w.state = 'dropped';
          w.stable = 0;
          w.protect = w.dropProtect ? 3 : 0;
        }
        continue;
      }
      if (w.state === 'parked') {
        w.stable += dt;
        continue;
      }
      if (w.state === 'dropped') {
        w.protect = Math.max(0, w.protect - dt);
        w.stable += dt;
        continue;
      }
      if (w.state === 'held' || w.state === 'melee') continue;
      if (w.state !== 'out' && w.state !== 'return') continue;
      w.prevX = w.x;
      w.prevY = w.y;
      w.spin += dt * 13;
      w.trail.push({ x: w.x, y: w.y });
      if (w.trail.length > 18) w.trail.shift();
      if (w.state === 'out') {
        w.age += dt;
        if (w.age >= 2.4 - 1e-9 || w.distance >= w.maxDistance) {
          park(w);
          continue;
        }
        w.reachedEnd = moveOutbound(w, dt);
        translate(w, 0, 0);
        // 在任何召回、碰落或拦截改写方向以前，只采样真实去程（含弧线与反弹）。
        const alert = alerts.get(w);
        if (alert) {
          alert.message.dx = w.dx;
          alert.message.dy = w.dy;
        }
      } else moveReturn(w, dt);
    }
    collideWeapons();
    for (const w of weapons) {
      if (w.state === 'out' || w.state === 'return') hitPlayers(w);
      // 射程末端的碰撞仍是去程命中，结算完这一帧再停驻。
      if (w.state === 'out' && w.reachedEnd) park(w);
    }
  }
  // Moving walls only travel along their reflecting faces, so the normal
  // component of surface velocity is zero. The same reflection works for
  // static walls, sliding walls, preview rays and Wukong's decoys.
  function canReflect(h: Collision, w: Weapon | Phantom) {
    return h.o?.gold && (h.o.w > h.o.h ? h.ny !== 0 : h.nx !== 0) &&
      w.bounces < C.maxBounces && w.speed * C.reflectionSpeed >= 7;
  }
  function reflect(w: Weapon | Phantom, h: Collision) {
    const dot = w.dx * h.nx + w.dy * h.ny;
    w.dx -= 2 * dot * h.nx;
    w.dy -= 2 * dot * h.ny;
    w.speed *= C.reflectionSpeed;
    w.bounces++;
    w.x += h.nx * .015;
    w.y += h.ny * .015;
  }
  function moveOutbound(w: Weapon, dt: number, preview: AimPoint[] | null = null) {
    let remain = dt,
      bump = 0;
    while (remain > 0.00001 && w.state === 'out' && bump++ < (preview ? 6 : 4)) {
      let step = Math.min(w.speed * remain, w.maxDistance - w.distance),
        dx = w.dx * step,
        dy = w.dy * step;
      const time = (preview ? roundT + w.age : roundT) - remain;
      const h = sweepWorld(w.x, w.y, dx, dy, C.weaponR, undefined, time, step / w.speed);
      if (!h) {
        w.x += dx;
        w.y += dy;
        w.distance += step;
        remain = 0;
        if (w.route === 'curve') {
          if (preview) preview.push({ x: w.x, y: w.y });
          const before = w.distance - step,
            turn = (clamp((Math.min(w.distance, 4) - Math.min(before, 4)) / 4, 0, 1) * Math.PI) / 6,
            a = Math.atan2(w.dy, w.dx) - turn;
          w.dx = Math.cos(a);
          w.dy = Math.sin(a);
          if (w.distance >= 4) w.route = null;
        }
        return w.distance >= w.maxDistance;
      }
      const travel = step * h.t;
      w.x += dx * h.t;
      w.y += dy * h.t;
      w.distance += travel;
      remain -= travel / w.speed;
      if (canReflect(h, w) && w.age < 2.4 && w.distance < w.maxDistance - 1e-9) {
        reflect(w, h);
        w.lastBounce = preview ? { x: w.x, y: w.y } : safePoint(w.x, w.y);
        w.route = null;
        if (preview) {
          const mark: AimPoint = { ...w.lastBounce, bounce: true };
          if (h.o && 'homeX' in h.o) mark.moving = true;
          preview.push(mark);
          continue;
        }
        if (w.thunderMark) {
          addZone(w.owner, w.x + h.nx * 0.7, w.y + h.ny * 0.7);
          w.thunderMark = false;
        }
        burst(w.x, w.y, '#ffcd38', 12, 3);
        if (w.owner === 0) {
          sound('bounce', w);
          if (observed(w) && w.bounces === 1) pulse('light');
        }
      } else {
        if (!preview && h.o?.gold && observed(w)) burst(w.x, w.y, '#a1c8cd', 6, 2);
        return true;
      }
    }
    return w.age >= 2.4;
  }
  // Recall uses the current corners for pathfinding. A moving wall may have
  // overtaken the weapon since the previous tick. Separate them first so
  // the rule for throwing from inside cover cannot bypass the entire wall.
  function separateMovingWall(w: Weapon, goal: Point) {
    for (const wall of map.movers) {
      const dx = w.x - wall.x - wall.w / 2, dy = w.y - wall.y - wall.h / 2;
      const overlapX = wall.w / 2 + C.weaponR - Math.abs(dx);
      const overlapY = wall.h / 2 + C.weaponR - Math.abs(dy);
      // Rails are wholly inside the map, away from the periodic seam.
      if (overlapX <= 1e-8 || overlapY <= 1e-8 || circleRect(goal.x, goal.y, C.weaponR, wall)) continue;
      if (overlapX < overlapY) w.x += (dx < 0 ? -1 : 1) * (overlapX + .01);
      else w.y += (dy < 0 ? -1 : 1) * (overlapY + .01);
      w.path = [];
      w.pathTimer = 0;
    }
  }
  // Only the owner sees this guide. Probe the current geometry on a copy:
  // a rail can slide over a resting weapon before the player presses recall.
  function recallPath(w: Weapon): Point[] {
    if (w.owner !== 0 || observerId !== 0 || !players[0].alive || w.state !== 'parked') return [];
    const probe = { ...w };
    const via = w.eyeReturn && w.lastBounce && dist(w, w.lastBounce) >= .35 ? w.lastBounce : null;
    separateMovingWall(probe, via || players[0]);
    const path: Point[] = [{ x: probe.x, y: probe.y }];
    for (const goal of via ? [via, players[0]] : [players[0]]) {
      const from = path[path.length - 1];
      if (!returnLine(from, goal)) {
        const corners = findPath(from, goal);
        if (!corners.length) return [];
        path.push(...corners);
      }
      path.push({ x: goal.x, y: goal.y });
    }
    return path;
  }
  function moveReturn(w: Weapon, dt: number) {
    const p = players[w.owner];
    if (w.returnPoint && dist(w, w.returnPoint) < 0.35) {
      w.returnPoint = null;
      w.path = [];
    }
    const goal = w.returnPoint || p;
    separateMovingWall(w, goal);
    if (returnLine(w, goal)) {
      w.path = [];
    } else {
      w.pathTimer -= dt;
      const corner = w.path[0];
      if (w.pathTimer <= 0 || !corner || map.movers.some(o => circleRect(corner.x, corner.y, C.weaponR, o))) {
        w.path = findPath(w, goal);
        w.pathTimer = 0.5;
      }
      while (w.path.length && dist(w, w.path[0]) < 0.001) w.path.shift();
    }
    const target = w.path[0] || goal;
    const a = bearing(w, target),
      step = Math.min(w.speed * dt, dist(w, target)),
      dx = Math.cos(a) * step,
      dy = Math.sin(a) * step;
    w.dx = Math.cos(a);
    w.dy = Math.sin(a);
    const h = sweepWorld(w.x, w.y, dx, dy, C.weaponR, target);
    if (h) {
      w.blockedT += dt;
      w.pathTimer = 0;
      w.path = [];
      if (w.blockedT >= 2) dropWeapon(w, w.x, w.y);
    } else {
      translate(w, dx, dy);
      w.blockedT = Math.max(0, w.blockedT - dt * 2);
    }
    if (!w.returnPoint && dist(w, p) <= 0.65 && returnLine(w, p)) {
      w.state = 'held';
      p.throwCd = 0;
      w.frost = false;
      w.x = p.x;
      w.y = p.y;
      w.trail = [];
      if (p.id === 0) {
        pulse('light');
        sound('pick');
        burst(p.x, p.y, '#ffdc83', 6, 2);
      }
    }
  }
  function collideWeapons() {
    const active = weapons.filter((w) => w.state === 'out' || w.state === 'return'),
      dead = new Set<number>();
    for (let i = 0; i < active.length; i++)
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i],
          b = active[j];
        if (a.owner === b.owner || dead.has(a.owner) || dead.has(b.owner)) continue;
        const rx = a.prevX - b.prevX,
          ry = a.prevY - b.prevY,
          ex = a.x - b.x,
          ey = a.y - b.y;
        if (segmentPoint(rx, ry, ex, ey, 0, 0).d <= 0.6 && clearLine(a.x, a.y, b.x, b.y)) {
          dead.add(a.owner);
          dead.add(b.owner);
        }
      }
    if ([...dead].some((id) => observed(weapons[id])))
      notify('神兵互撞 · 双方落地', '#f0d396', 1.4);
    for (const id of dead) {
      const w = weapons[id];
      if (w.state === 'out' || w.state === 'return') {
        dropWeapon(w);
        players[id].stats.knockdowns++;
        burst(w.x, w.y, '#f7dda1', 20, 5);
      }
    }
  }

  function attacker(w: Weapon) {
    return w.state === 'out' && w.rally ? w.striker : w.owner;
  }
  function parry(p: Player, w: Weapon) {
    const a = p.action;
    if (a?.type !== 'melee' || a.t > a.windup + 0.06 || a.parried) return false;
    const incoming = Math.atan2(-w.dy, -w.dx);
    if (angleDiff(incoming, a.angle) > Math.PI * 0.4) return false;
    const perfect = a.t <= 0.115;
    const angle = perfect ? incoming : a.angle;
    a.parried = true;
    p.events.deflect = roundT;
    w.striker = p.id;
    w.rally = (w.rally || 0) + 1;
    w.reachedEnd = false;
    w.state = 'out';
    w.full = false;
    w.frost = false;
    w.dx = Math.cos(angle);
    w.dy = Math.sin(angle);
    w.distance = 0;
    w.age = 0;
    w.speed = Math.min(C.parrySpeedCap, Math.max(C.throwSpeed, w.speed) * (perfect ? 1.24 : 1.05));
    w.maxDistance = 18;
    w.bounces = 0;
    w.lastBounce = null;
    w.route = null;
    w.hitOut.clear();
    w.lastHits = {};
    w.trail = [];
    p.stats.parries++;
    announceThrow(p, w);
    burst(w.x, w.y, perfect ? '#ffcf55' : '#fff4cd', 30, 7);
    if (observed(p)) floaters.push({
      x: p.x,
      y: wrap(p.y - 1.6, map.height),
      text: perfect ? '破！' : '弹反',
      t: 0.86,
      color: '#ffdf7e',
    });
    if (observed(p) && (p.id === 0 || w.owner === 0)) {
      shake = perfect ? 9 : 4;
      if (!reducedShake) clock.hold(perfect ? .075 : .035);
      pulse(perfect ? 'heavy' : 'medium');
      sound('parry');
      notify(perfect ? '完美弹反 · 破！' : '弹反成功', '#ffe293', 1.6);
    }
    return true;
  }
  function interceptWithFox(w: Weapon) {
    if (w.state !== 'out') return false;
    for (const p of players) {
      if (p.char !== 5 || p.id === attacker(w)) continue;
      for (const [index, c] of p.clones.entries()) {
        const hit = segmentPoint(w.prevX, w.prevY, w.x, w.y, c.x, c.y);
        if (hit.d > 0.95 || !clearLine(w.x, w.y, c.x, c.y)) continue;
        p.clones.splice(index, 1);
        if (!p.clones.length) p.buff = 0;
        burst(c.x, c.y, CHARS[p.char].color, 14, 4);
        if (observed(c))
          floaters.push({ x: c.x, y: wrap(c.y - 1, map.height), text: '狐影', color: '#ffb5da', t: 0.8 });
        park(w);
        return true;
      }
    }
    return false;
  }
  function hitPlayers(w: Weapon) {
    if (interceptWithFox(w)) return;
    for (const p of players) {
      if (!p.alive || p.id === attacker(w)) continue;
      const hitSet = w.state === 'out' ? w.hitOut : w.hitBack,
        last = w.lastHits[p.id] ?? -9;
      if (hitSet.has(p.id) || roundT - last < 0.3) continue;
      const hit = segmentPoint(w.prevX, w.prevY, w.x, w.y, p.x, p.y);
      if (hit.d > 0.65) continue;
      const qx = w.prevX + wrap(w.x - w.prevX, map.width) * hit.t,
        qy = w.prevY + wrap(w.y - w.prevY, map.height) * hit.t;
      if (!clearLine(qx, qy, p.x, p.y)) continue;
      if (parry(p, w)) return;
      hitSet.add(p.id);
      w.lastHits[p.id] = roundT;
      const bank = w.state === 'out' && w.bounces > 0;
      const amount = w.state === 'out' && w.full ? 3 : bank ? 2 : 1;
      const landed = damage(
        attacker(w),
        p.id,
        w.rally ? 2 : amount,
        w.rally ? '弹反命中' : bank ? '借墙命中' : w.state === 'out' ? '飞行直击' : '回程命中',
        Math.atan2(w.dy, w.dx),
        amount >= 3 ? .72 : .48,
      );
      if (landed && w.frost) {
        w.frost = false;
        if (immobilize(p)) {
          burst(p.x, p.y, '#87f6ff', 20, 4);
          if (observed(p))
            floaters.push({ x: p.x, y: wrap(p.y - 2.5, map.height), text: '冰封', color: '#b2fbff', t: 0.8 });
        }
      }
      if (landed && attacker(w) === 0 && tutorialStep < 3 && observed(p)) tutorialStep = 3;
      if (w.rally) {
        park(w);
        return;
      }
    }
  }
  function updatePhantoms(dt: number) {
    for (const s of phantoms) {
      s.prevX = s.x;
      s.prevY = s.y;
      s.life -= dt;
      s.age += dt;
      s.spin += dt * 13;
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > 12) s.trail.shift();
      if (s.life <= 0 || weapons[s.owner].state !== 'out') {
        s.life = 0;
        continue;
      }
      let remaining = dt;
      while (remaining > .00001 && s.distance < s.maxDistance - 1e-9) {
        const step = Math.min(s.speed * remaining, s.maxDistance - s.distance);
        const dx = s.dx * step, dy = s.dy * step;
        const h = sweepWorld(s.x, s.y, dx, dy, C.weaponR, undefined, roundT - remaining, step / s.speed);
        const fraction = h?.t ?? 1;
        translate(s, dx * fraction, dy * fraction);
        s.distance += step * fraction;
        if (!h) break;
        if (!canReflect(h, s)) {
          s.life = 0;
          break;
        }
        remaining -= step * fraction / s.speed;
        reflect(s, h);
      }
      if (s.distance >= s.maxDistance - 1e-9) s.life = 0;
    }
    phantoms = phantoms.filter((s) => s.life > 0);
  }
  function updateWorld(dt: number) {
    for (const w of weapons)
      if (w.state === 'held' || w.state === 'melee') {
        const p = players[w.owner];
        w.x = p.x;
        w.y = p.y;
      }
    for (const t of thunders) {
      t.t -= dt;
      if (t.t <= 0 && !t.done) {
        t.done = true;
        for (const p of players)
          if (p.alive && p.id !== t.owner && dist(p, t) <= t.r) {
            p.slow = Math.max(p.slow, 0.4);
            p.slowT = Math.max(p.slowT, 1);
          }
        for (const w of weapons)
          if (
            w.owner !== t.owner &&
            (w.state === 'out' || w.state === 'return') &&
            dist(w, t) <= t.r
          )
            dropWeapon(w);
        sound('thunder', t);
        burst(t.x, t.y, '#c9b5fa', 30, 6);
      }
    }
    thunders = thunders.filter((t) => !t.done);
    for (const z of zones) {
      z.arm -= dt;
      z.t -= dt;
      if (z.arm <= 0)
        for (const p of players)
          if (p.alive && p.id !== z.owner && dist(p, z) <= z.r) {
            p.slow = Math.max(p.slow, 0.25);
            p.slowT = Math.max(p.slowT, 0.12);
          }
    }
    zones = zones.filter((z) => z.t > 0);
    if (!zone?.shrinking && artifacts.length < 4) {
      itemTimer -= dt;
      if (itemTimer <= 0) {
        itemTimer = 8;
        const options = map.itemSpawns.filter(
          (s) =>
            players.every((p) => !p.alive || dist(p, { x: s[0], y: s[1] }) >= 3) &&
            artifacts.every((a) => dist(a, { x: s[0], y: s[1] }) > 2),
        );
        if (options.length) {
          const s = options[Math.floor(random() * options.length)],
            types: Artifact['type'][] = ['葫芦', '芭蕉扇', '照妖镜'],
            type = types[Math.floor(random() * 3)];
          artifacts.push({
            x: s[0],
            y: s[1],
            type,
            name: type === '葫芦' ? '紫金葫芦' : type,
          });
          if (roundT < 35 && observed({ x: s[0], y: s[1] })) {
            const route = Math.abs(s[0]) > map.wing ? (s[0] < 0 ? '左岛' : '右岛') : (s[1] < 0 ? '上路' : '下路');
            notify(route + '出现了' + type, '#d1bee9', 2);
          }
        }
      }
    }
    for (const p of players) {
      if (!p.alive) continue;
      if (zone && dist(p, center) > zone.radius) {
        p.outside += dt;
        if (p.outside >= 1) {
          p.outside -= 1;
          damage(null, p.id, 1, '决战区外', 0, 0);
        }
      } else p.outside = Math.max(0, p.outside - dt * 0.15);
    }
    flushDamage(pendingDamage);
    pendingDamage = [];
  }
  let itemTimer = 8;
  function updateZone(dt: number) {
    if (!zone) return;
    const n = aliveCount();
    if (!zone.duel) {
      if (
        n === 2 &&
        initialCount > 2 &&
        !zone.shrinking &&
        !zone.duelScheduled &&
        roundT < zone.shrinkAt
      ) {
        zone.duelScheduled = true;
        zone.shrinkAt = Math.min(zone.shrinkAt, roundT + 10);
        zone.shrinkDuration = 10;
      }
      if (roundT >= zone.shrinkAt - 10 && !zone.warned) {
        zone.warned = true;
        notify('决战预警 · 安全区即将收缩', '#efc784', 3);
      }
      if (roundT >= zone.shrinkAt && !zone.shrinking) {
        zone.shrinking = true;
        zone.shrinkStart = roundT;
        zone.shrinkFrom = zone.radius;
      }
      if (zone.shrinking) {
        zone.radius = lerp(
          zone.shrinkFrom,
          5,
          clamp((roundT - zone.shrinkStart) / zone.shrinkDuration, 0, 1),
        );
        if (zone.radius <= 5) {
          zone.radius = 5;
          zone.duel = true;
          zone.quiet = 0;
        }
      }
    } else {
      zone.quiet += dt;
      if (zone.quiet >= 12 && !zone.finalWarn) {
        zone.finalWarn = true;
        notify('静战收缩 · 3 秒后决战区继续缩小', '#edb58b', 3);
      }
      if (zone.quiet >= 15) zone.radius = Math.max(0.35, zone.radius - 0.5 * dt);
    }
  }
  function aliveCount() {
    return players.filter((p) => p.alive).length;
  }
  function getPickup(p: Player): Pickup | null {
    const choices: Pickup[] = [];
    if (!deployed(p))
      for (const w of weapons) {
        if (w.state === 'dropped' && (!w.protect || w.owner === p.id)) {
          const d = dist(w, p);
          if (
            d <= C.interact &&
            clearLine(p.x, p.y, w.x, w.y) &&
            (w.owner === p.id || p.detain === null)
          )
            choices.push({
              type: 'weapon',
              w,
              x: w.x,
              y: w.y,
              d: d - (w.owner === p.id ? 0.25 : 0),
            });
        }
      }
    if (p.artifact === null)
      for (const a of artifacts) {
        const d = dist(a, p);
        if (d <= C.interact && clearLine(p.x, p.y, a.x, a.y))
          choices.push({ type: 'artifact', a, x: a.x, y: a.y, d });
      }
    return choices.sort((a, b) => a.d - b.d)[0] || null;
  }
  /* ========== 粒子与提示 ========== */
  const particlePool: Particle[] = [];
  function burst(x: number, y: number, color: string, n = 10, speed = 3) {
    x = wrap(x, map.width);
    y = wrap(y, map.height);
    for (let i = 0; i < n && particles.length < 420; i++) {
      const a = random() * TAU,
        s = speed * (0.3 + random() * 0.7);
      const p = Object.assign(particlePool.pop() ?? {}, {
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        t: 0.35 + random() * 0.45,
        max: 0.8,
        color,
        size: 0.05 + random() * 0.09,
      });
      particles.push(p);
    }
  }
  function updateEffects(dt: number) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.t -= dt;
      translate(p, p.vx * dt, p.vy * dt);
      p.vx *= 0.96;
      p.vy *= 0.96;
      if (p.t <= 0) {
        particlePool.push(p);
        particles.splice(i, 1);
      }
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      floaters[i].t -= dt;
      floaters[i].y = wrap(floaters[i].y - dt * 0.5, map.height);
      if (floaters[i].t <= 0) floaters.splice(i, 1);
    }
    for (let i = feed.length - 1; i >= 0; i--) {
      feed[i].t -= dt;
      if (feed[i].t <= 0) feed.splice(i, 1);
    }
    if (banner) {
      banner.t -= dt;
      if (banner.t <= 0) banner = null;
    }
    shake = Math.max(0, shake - dt * 25);
  }
  function notify(s: string, color = '#e5e3ce', t = 2) {
    feed.unshift({ s, color, t, max: t });
    if (feed.length > 4) feed.pop();
  }
  /* ========== 主更新 ========== */
  function frame(dt: number) {
    if (state !== 'paused') clock.advance(dt, simulate);
  }
  function update(dt: number) {
    if (state === 'paused') return;
    clock.direct(dt);
    simulate(dt);
  }
  function simulate(dt: number) {
    globalT += dt;
    updateEffects(dt);
    if (state === 'countdown') {
      roundEndT -= dt;
      if (roundEndT <= 0) {
        state = 'playing';
        itemTimer = 8;
        notify('开战！先赢两回合夺冠', '#f3d28c', 2.5);
      }
      return;
    }
    if (state === 'roundover') {
      // Give the result sheet its full lifetime after the last impact.
      if (clock.finish) return;
      roundEndT -= dt;
      if (roundEndT <= 0) nextRound();
      return;
    }
    if (state !== 'playing') return;
    roundT += dt;
    for (const [w, alert] of alerts) if (roundT >= alert.until - 1e-9) alerts.delete(w);
    if (dropPointer) {
      dropPointer.t += dt;
      if (dropPointer.t >= 0.4) {
        const p = players[0];
        if (p.detain !== null && !p.action && !p.charge) {
          const w = weapons[p.detain];
          p.detain = null;
          releaseWeapon(w, p);
        }
        dropPointer = null;
      }
    }
    for (const wall of map.movers) wall.x = railX(wall, roundT);
    updatePlayers(dt);
    updateWeapons(dt);
    updatePhantoms(dt);
    updateZone(dt);
    updateWorld(dt);
    if (
      players[0].alive &&
      tutorialStep === 0 &&
      dist(players[0], { x: map.spawns[0][0], y: map.spawns[0][1] }) > 2
    )
      tutorialStep = 1;
    for (const s of weapons)
      if (s.state === 'out' || s.state === 'return') {
        for (const p of players)
          if (
            p.id !== attacker(s) &&
            p.alive &&
            p.action?.type === 'dodge' &&
            !p.action.nearAward &&
            segmentPoint(
              s.prevX,
              s.prevY,
              s.x + s.dx * s.speed * 0.25,
              s.y + s.dy * s.speed * 0.25,
              p.x,
              p.y,
            ).d < 0.9
          ) {
            p.action.nearAward = true;
            p.dodgeCd = Math.max(0, p.dodgeCd - 0.5);
            if (observed(p)) notify(p.id === 0 ? '极限闪避 · 冷却减少 0.5 秒' : '对手极限闪避', '#bde1c6', 1.2);
          }
      }
  }

  function pauseGame() {
    if (state === 'playing' || state === 'countdown') {
      previousState = state;
      state = 'paused';
      clock.reset();
      clearInputs();
      sound('click');
    }
  }

  function resumeGame() {
    if (state === 'paused') state = previousState;
  }
  /* ========== 输入绑定 ========== */
  function releaseJoystick() {
    joy.id = null;
    joy.origin = null;
    joy.dx = joy.dy = 0;
  }
  function clearInputs() {
    for (const k in keys) keys[k] = false;
    releaseJoystick();
    chargePointer = null;
    lookPointer = null;
    skillPointer = null;
    dropPointer = null;
    pressedControl = null;
    buffered = null;
    if (players[0]?.charge) cancelCharge(players[0]);
  }

  function matchTitle() {
    const stats = matchStats[0];
    if (!stats) return '';
    if (roundWinner === 0 && players[0].hp === 1) return '绝境封神';
    if (stats.recallKills) return '回马一枪';
    if (stats.parries) return '以攻为守';
    if (stats.knockdowns >= 2) return '神兵克星';
    if (stats.pickups >= 2) return '夺兵能手';
    if (stats.kills) return '初露锋芒';
    return roundWinner === 0 ? '封神得胜' : '再接再厉';
  }

  function deathReason(p = players[0]) {
    if (!p || p.alive) return '';
    if (p.lastHitBy === null) return p.deathCause;
    const killer = players[p.lastHitBy];
    if (!killer) return p.deathCause;
    const ch = CHARS[killer.char];
    const weapon = ['飞行直击', '借墙命中', '回程命中'].includes(p.deathCause) ? '的' + ch.weapon : '';
    return '被' + ch.name + weapon + p.deathCause;
  }

  // 用 getter 暴露实时状态。切换回合会替换实体数组，不要在外部缓存它们。
  return {
    C,
    CHARS,
    TAU,
    keys,
    pointer,
    get map() { return map; },
    clamp,
    lerp,
    dist,
    normAng,
    angleDiff,
    fmt,
    blocked,
    sweepRect,
    sweepWorld,
    segmentPoint,
    clearLine,
    safePoint,
    ownW,
    isArmed,
    flying,
    newMatch,
    beginRound,
    nextRound,
    returnMenu,
    pauseGame,
    resumeGame,
    clearInputs,
    humanMovement,
    releaseJoystick,
    matchTitle,
    deathReason,
    update,
    frame,
    clock,
    canAct,
    chargeInfo,
    aimPath,
    primaryDown,
    cancelCharge,
    primaryUp,
    launch,
    canRecall,
    recallPath,
    startReturn,
    tryMelee,
    tryDodge,
    trySkill,
    thunderTarget,
    tryPickup,
    tryArtifact,
    canParry,
    addZone,
    releaseWeapon,
    dropWeapon,
    visible,
    throwAlerts,
    nearestEnemy,
    damage,
    attacker,
    aliveCount,
    getPickup,
    burst,
    notify,
    sound,
    get players() {
      return players;
    },
    get weapons() {
      return weapons;
    },
    get phantoms() {
      return phantoms;
    },
    get artifacts() {
      return artifacts;
    },
    get thunders() {
      return thunders;
    },
    get zones() {
      return zones;
    },
    get particles() {
      return particles;
    },
    get floaters() {
      return floaters;
    },
    get feed() {
      return feed;
    },
    get round() {
      return round;
    },
    get roundT() {
      return roundT;
    },
    get roundEndT() {
      return roundEndT;
    },
    get roundWinner() {
      return roundWinner;
    },
    get scores() {
      return scores;
    },
    get matchStats() {
      return matchStats;
    },
    get initialCount() {
      return initialCount;
    },
    get shake() {
      return shake;
    },
    get globalT() {
      return globalT;
    },
    get banner() {
      return banner;
    },
    get zone() {
      return zone;
    },
    get tutorialStep() {
      return tutorialStep;
    },
    get state(): GameState {
      return state;
    },
    set state(value: GameState) {
      state = value;
    },
    get previousState(): GameState {
      return previousState;
    },
    set previousState(value: GameState) {
      previousState = value;
    },
    get observerId(): number {
      return observerId;
    },
    set observerId(value: number) {
      observerId = value;
    },
    get hitPause(): number {
      return clock.hitPause;
    },
    set hitPause(value: number) {
      clock.hitPause = value;
    },
    get joy(): Joystick {
      return joy;
    },
    set joy(value: Joystick) {
      joy = value;
    },
    get chargePointer(): ChargePointer | null {
      return chargePointer;
    },
    set chargePointer(value: ChargePointer | null) {
      chargePointer = value;
    },
    get lookPointer(): LookPointer | null {
      return lookPointer;
    },
    set lookPointer(value: LookPointer | null) {
      lookPointer = value;
    },
    get skillPointer(): SkillPointer | null {
      return skillPointer;
    },
    set skillPointer(value: SkillPointer | null) {
      skillPointer = value;
    },
    get dropPointer(): DropPointer | null {
      return dropPointer;
    },
    set dropPointer(value: DropPointer | null) {
      dropPointer = value;
    },
    get pressedControl(): PressedControl | null {
      return pressedControl;
    },
    set pressedControl(value: PressedControl | null) {
      pressedControl = value;
    },
    get selected(): number {
      return selected;
    },
    set selected(value: number) {
      selected = intOption(value, 0, CHARS.length - 1, 0);
      persist('char', selected);
    },
    get playerCount(): number {
      return playerCount;
    },
    set playerCount(value: number) {
      playerCount = intOption(value, 2, 6, 4);
      persist('count', playerCount);
    },
    get gameMode(): GameMode {
      return gameMode;
    },
    set gameMode(value: GameMode) {
      gameMode = value === 'quick' ? 'quick' : 'standard';
      persist('mode', gameMode);
    },
    get leftHand(): boolean {
      return leftHand;
    },
    set leftHand(value: boolean) {
      leftHand = !!value;
      persist('left', +leftHand);
    },
    get joystickMode(): JoystickMode {
      return joystickMode;
    },
    set joystickMode(value: JoystickMode) {
      joystickMode = value === 'fixed' ? 'fixed' : 'follow';
      releaseJoystick();
      persist('joystick', joystickMode);
    },
    get muted(): boolean {
      return muted;
    },
    set muted(value: boolean) {
      muted = !!value;
      persist('mute', +muted);
    },
    get vibration(): boolean { return vibration; },
    set vibration(value: boolean) {
      if (!value && vibration) pulse('stop');
      vibration = !!value;
      persist('vibration', +vibration);
      if (vibration) pulse('light');
    },
    get reducedShake(): boolean {
      return reducedShake;
    },
    set reducedShake(value: boolean) {
      reducedShake = !!value;
      if (reducedShake) clock.reset();
      persist('shake', +reducedShake);
    },
    get wins(): number {
      return wins;
    },
    set wins(value: number) {
      wins = intOption(value, 0, Number.MAX_SAFE_INTEGER, 0);
      persist('wins', wins);
    },

    snapshot: () => ({
      state,
      round,
      roundT,
      scores: [...scores],
      roundWinner,
      roundEndT,
      alive: aliveCount(),
      observerId,
      throwAlerts: throwAlerts(players[observerId]),
      players: players.map((p) => ({
        id: p.id,
        char: p.char,
        ...(visible(players[observerId], p) && {
          hp: p.hp,
          x: p.x,
          y: p.y,
          weapon: ownW(p).state,
          charge: p.charge?.t || 0,
          cooldowns: { melee: p.meleeCd, dodge: p.dodgeCd, skill: p.skillCd },
        }),
      })),
      weapons: weapons.map((w) => ({
        owner: w.owner,
        ...(observedWeapon(w) && {
          state: w.state,
          bounces: w.bounces,
          full: w.full,
          detainT: w.detainT,
        }),
      })),
      zone: zone ? { radius: zone.radius, shrinking: zone.shrinking } : null,
    }),
    start: (count = 4, mode: GameMode = 'standard', char = 0) => {
      playerCount = intOption(count, 2, 6, 4);
      gameMode = mode === 'quick' ? 'quick' : 'standard';
      selected = intOption(char, 0, CHARS.length - 1, 0);
      newMatch();
    },
    step: (seconds: number) => {
      for (let i = 0; i < Math.ceil(seconds * 60); i++) update(1 / 60);
    },
  };
}
