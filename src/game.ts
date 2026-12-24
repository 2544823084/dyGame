import { worldAngle, worldMovement } from './projection.js';
import { battlefield } from './battlefield.js';
import type {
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
  Thunder,
  Wall,
  Weapon,
  Zone,
} from './game-types.js';

export type * from './game-types.js';
export type Game = ReturnType<typeof createGame>;

/**
 * 《一掷封神》战斗规则。每次 createGame 都有独立的对局和输入状态。
 * update 的参数为秒，固定 60 Hz。时间控制、渲染和平台事件由宿主负责。
 * 地图、坐标及射程使用同一套世界单位，角度为弧度。
 */
/* ========== 配置与角色 ========== */
const TAU = Math.PI * 2;
const C = {
  minCharge: 0.2,
  fullCharge: 1.5,
  fullEnd: 2.3,
  decayEnd: 2.8,
  returnSpeed: 20,
  weaponR: 0.2,
  actorR: 0.4,
  interact: 1.5,
  detainTime: 5,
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
    tip: '移速提高 40%，过海仍需走桥',
    passive: '闪避冷却缩短 0.5 秒',
  },
];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const normAng = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const angleDiff = (a: number, b: number) => Math.abs(normAng(a - b));
const fmt = (t: number) =>
  `${Math.floor(t / 60)
    .toString()
    .padStart(2, '0')}:${Math.floor(t % 60)
    .toString()
    .padStart(2, '0')}`;

export function createGame({ sound: play, load, save, random = Math.random }: GameOptions = {}) {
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
  function sound(name: string) {
    if (!muted) play?.(name);
  }
  let state: GameState = 'menu',
    previousState: GameState = 'playing',
    hitPause = 0,
    selected = intOption(read('char'), 0, CHARS.length - 1, 0),
    playerCount = intOption(read('count'), 2, 6, 4),
    gameMode: GameMode = read('mode') === 'quick' ? 'quick' : 'standard',
    muted = read('mute') === '1',
    leftHand = read('left') === '1',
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
  let joy: Joystick = { id: null, dx: 0, dy: 0 },
    chargePointer: ChargePointer | null = null,
    lookPointer: LookPointer | null = null,
    skillPointer: SkillPointer | null = null,
    dropPointer: DropPointer | null = null,
    pressedControl: PressedControl | null = null;

  /* ========== 地图与几何 ========== */
  function circleRect(x: number, y: number, r: number, o: Wall) {
    const nx = clamp(x, o.x, o.x + o.w),
      ny = clamp(y, o.y, o.y + o.h);
    return (x - nx) ** 2 + (y - ny) ** 2 < r * r;
  }
  function blocked(x: number, y: number, r = C.actorR, flying = false) {
    if (Math.abs(x) > map.width / 2 - r || Math.abs(y) > map.height / 2 - r) return true;
    return map.walls.some((o) => circleRect(x, y, r, o)) ||
      (!flying && map.gaps.some((o) => circleRect(x, y, r, o)));
  }
  function groundLine(x: number, y: number, tx: number, ty: number, r: number) {
    return !sweepWorld(x, y, tx - x, ty - y, r) && !crossesWater(x, y, tx, ty, r);
  }
  function crossesWater(x: number, y: number, tx: number, ty: number, r: number) {
    return map.gaps.some((gap) => sweepRect(x, y, tx - x, ty - y, r, gap));
  }
  // Cross a single obstacle atomically. The fighter always ends a tick on
  // solid, open ground, even when the skill expires or a stun interrupts it.
  function tunnel(p: Player, dx: number, dy: number) {
    const wall = map.walls.find((o) => circleRect(p.x + dx, p.y + dy, C.actorR, o));
    if (!wall) return false;
    const length = Math.hypot(dx, dy);
    const limit = Math.hypot(wall.w, wall.h) + 2 * C.actorR + 0.2;
    for (let d = length; d <= limit; d += 0.1) {
      const x = p.x + dx * d / length, y = p.y + dy * d / length;
      if (circleRect(x, y, C.actorR, wall)) continue;
      if (blocked(x, y) || crossesWater(p.x, p.y, x, y, C.actorR)) return false;
      burst(p.x, p.y, '#ed994d', 10, 3);
      p.x = x;
      p.y = y;
      burst(x, y, '#ffc969', 12, 4);
      return true;
    }
    return false;
  }
  function moveBody(p: Player, dx: number, dy: number, walking = false) {
    let hit = false;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.18));
    for (let i = 0; i < n; i++) {
      const sx = dx / n,
        sy = dy / n;
      if (walking && p.char === 7 && p.buff > 0 && (sx || sy) && tunnel(p, sx, sy)) continue;
      if (!blocked(p.x + sx, p.y, C.actorR)) p.x += sx;
      else hit = true;
      if (!blocked(p.x, p.y + sy, C.actorR)) p.y += sy;
      else hit = true;
    }
    return hit;
  }
  function sweepRect(
    x: number,
    y: number,
    dx: number,
    dy: number,
    r: number,
    o: Wall,
  ): Collision | null {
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
        if (a > near) {
          near = a;
          nx = axis ? 0 : sign;
          ny = axis ? sign : 0;
        }
        far = Math.min(far, b);
        if (near > far) return null;
      }
    }
    // 已接触墙面并沿法线离开时，不要把返回神兵再次卡在同一面墙。
    if (far <= 1e-9 || near > 1) return null;
    return { t: near, nx, ny, o };
  }
  function sweepWorld(x: number, y: number, dx: number, dy: number, r = 0.2): Collision | null {
    let best: Collision | null = null;
    for (const o of map.walls) {
      const h = sweepRect(x, y, dx, dy, r, o);
      if (h && (!best || h.t < best.t)) best = h;
    }
    const halfW = map.width / 2, halfH = map.height / 2;
    const targets = [];
    if (dx > 0) targets.push({ v: (halfW - r - x) / dx, nx: -1, ny: 0 });
    if (dx < 0) targets.push({ v: (-halfW + r - x) / dx, nx: 1, ny: 0 });
    if (dy > 0) targets.push({ v: (halfH - r - y) / dy, nx: 0, ny: -1 });
    if (dy < 0) targets.push({ v: (-halfH + r - y) / dy, nx: 0, ny: 1 });
    for (const t of targets)
      if (t.v >= 0 && t.v <= 1 && (!best || t.v < best.t))
        best = { t: t.v, nx: t.nx, ny: t.ny, outer: true };
    return best;
  }
  function segmentPoint(x1: number, y1: number, x2: number, y2: number, px: number, py: number) {
    const dx = x2 - x1,
      dy = y2 - y1,
      l = dx * dx + dy * dy,
      t = l ? clamp(((px - x1) * dx + (py - y1) * dy) / l, 0, 1) : 0;
    return { d: Math.hypot(x1 + dx * t - px, y1 + dy * t - py), t };
  }
  function clearLine(x1: number, y1: number, x2: number, y2: number) {
    const dx = x2 - x1,
      dy = y2 - y1;
    return !sweepWorld(x1, y1, dx, dy, 0.04);
  }
  function safePoint(x: number, y: number) {
    if (!blocked(x, y, 0.3)) return { x, y };
    for (let r = 0.5; r <= (map.wing - map.height / 2) / 2 + 1; r += 0.5)
      for (let a = 0; a < TAU; a += Math.PI / 8) {
        const nx = x + Math.cos(a) * r,
          ny = y + Math.sin(a) * r;
        if (!blocked(nx, ny, 0.3)) return { x: nx, y: ny };
      }
    return { x: 0, y: 0 };
  }
  function findPath(sx: number, sy: number, tx: number, ty: number, radius: number, flying = false): Point[] {
    // 圆形角色贴着墙角时，四舍五入可能会把起点放进墙里，导致第一步穿墙。
    const candidates = [];
    for (const x of [Math.floor(sx), Math.ceil(sx)])
      for (const y of [Math.floor(sy), Math.ceil(sy)])
        if (!blocked(x, y, radius, flying)) candidates.push({ x, y });
    const start = { x: sx, y: sy };
    const s = candidates.sort((a, b) => dist(a, start) - dist(b, start))[0];
    if (!s) return [];
    const key = (x: number, y: number) => `${x},${y}`,
      goal = { x: Math.round(tx), y: Math.round(ty) },
      queue = [s],
      seen = new Map<string, Point | null>([[key(s.x, s.y), null]]);
    let end: Point | null = null;
    for (let q = 0; q < queue.length; q++) {
      const n = queue[q];
      if (Math.abs(n.x - goal.x) + Math.abs(n.y - goal.y) <= 1) {
        end = n;
        break;
      }
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const a = { x: n.x + dx, y: n.y + dy },
          k = key(a.x, a.y);
        if (seen.has(k) || blocked(a.x, a.y, radius, flying))
          continue;
        seen.set(k, n);
        queue.push(a);
      }
    }
    if (!end) return [];
    const out = [];
    while (end) {
      out.unshift({ x: end.x, y: end.y });
      end = seen.get(key(end.x, end.y)) ?? null;
    }
    return dist(start, s) < 0.3 ? out.slice(1) : out;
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
    hitPause = shake = 0;
    round++;
    roundT = 0;
    roundWinner = null;
    roundEndT = 0;
    observerId = 0;
    map = battlefield(initialCount);
    const startRadius = Math.hypot(map.width, map.height) / 2;
    const hp = gameMode === 'quick' ? 3 : 5;
    players = [];
    weapons = [];
    phantoms = [];
    // 两个对角桥头各放一件法宝，不与任何初始出生点重合。
    artifacts = map.itemSpawns
      .filter(([x, y]) => Math.abs(x) > map.wing && x * y < 0)
      .map(([x, y]) => ({ x, y, type: '葫芦', name: '紫金葫芦' }));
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
        angle: Math.atan2(-sp[1], -sp[0]),
        hp,
        maxHp: hp,
        alive: true,
        vx: 0,
        vy: 0,
        moveX: 0,
        moveY: 0,
        manualAim: 0,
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
        lastHitBy: null,
        deathCause: '',
        aiThink: 0,
        aiCharge: 1,
        aiStrafe: i % 2 ? 1 : -1,
        aiMoveT: 0,
        aiRoute: [],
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
      shrinkAt: [0, 0, 40, 50, 60, 75, 75][initialCount],
      warned: false,
      shrinking: false,
      shrinkStart: 0,
      shrinkFrom: startRadius,
      shrinkDuration: 30,
      duel: false,
      quiet: 0,
      finalWarn: false,
    };
    banner = { title: `第 ${round} 回合`, sub: '神兵归位 · 自由混战', t: 2.1 };
    state = 'countdown';
    roundEndT = 3.15;
    clearInputs();
  }
  function eliminate(p: Player, cause: string) {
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
    notify(
      `${p.id === 0 ? '你' : `0${p.id + 1} 号`} 淘汰 · ${cause}`,
      p.id === 0 ? '#f3a28c' : '#d2ded6',
      3,
    );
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
    for (const e of events) {
      const p = players[e.target];
      if (!p.alive) continue;
      p.hp = Math.max(0, p.hp - e.damage);
      p.hurt = 0.3;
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
      floaters.push({
        x: p.x,
        y: p.y - 0.8,
        text: `−${e.damage}`,
        color: e.damage >= 3 ? '#ffd08a' : '#fff1d2',
        t: 1,
      });
      if (e.knock) moveBody(p, Math.cos(e.angle) * e.knock, Math.sin(e.angle) * e.knock);
      if (p.id === 0 || e.source === 0) {
        if (e.damage >= 3) hitPause = 0.08;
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
        eliminate(p, p.deathCause || '神兵命中');
      }
    for (const e of events)
      if (e.disarm) {
        const p = players[e.target];
        if (p.alive && isArmed(p) && p.disarmProtect <= 0) {
          p.action = null;
          p.charge = null;
          p.disarmProtect = 3;
          dropWeapon(ownW(p), p.x, p.y);
          if (e.source === 0 || p.id === 0)
            notify(e.source === 0 ? '夺兵成功！靠近拾取' : '你的神兵被空手击落', '#f2cc83', 3);
        }
      }
    checkRoundEnd();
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
      floaters.push({ x: p.x, y: p.y - 1.6, text: '护身', color: '#abffdf', t: 0.8 });
      if (target === 0 || source === 0) sound('parry');
      return false;
    }
    if (source !== null && (kind === '持械近战' || kind === '空手近战') && canParry(p, source)) {
      const a = players[source];
      if (a.action?.type === 'melee') a.action.hits.add(target);
      p.events.deflect = roundT;
      notify(target === 0 ? '架招成功！' : '天眼架招 · 攻击被抵消', '#a9e8ee', 1.5);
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
    clearInputs();
  }
  /* ========== 输入动作与技能 ========== */
  function chargeInfo(t: number): ChargeInfo {
    if (t < C.fullCharge) {
      const q = clamp((t - C.minCharge) / (C.fullCharge - C.minCharge), 0, 1);
      return { speed: lerp(9, 18, q), range: lerp(8, 24, q), full: false };
    }
    if (t <= C.fullEnd) return { speed: 18, range: 24, full: true };
    const q = clamp((t - C.fullEnd) / (C.decayEnd - C.fullEnd), 0, 1);
    return { speed: lerp(18, 12, q), range: lerp(24, 16, q), full: false };
  }
  function canAct(p: Player) {
    return p.alive && !p.action && !p.charge && state === 'playing';
  }
  function primaryDown(p: Player) {
    if (!p.alive || state !== 'playing') return;
    const w = ownW(p);
    if (w.state === 'out') {
      if (!w.rally) startReturn(w, true);
      return;
    }
    if (!canAct(p) || w.state !== 'held' || p.throwCd > 0 || p.pickLock > 0) return;
    p.charge = { t: 0, angle: p.angle, cancel: false };
    sound('click');
  }
  function cancelCharge(p: Player) {
    if (p.charge) {
      p.charge = null;
      ownW(p).state = 'held';
    }
  }
  function primaryUp(p: Player, cancel = false) {
    if (!p.charge) return;
    const c = p.charge;
    p.charge = null;
    if (cancel || c.cancel || c.t < C.minCharge || !isArmed(p) || p.action) return;
    launch(p, c.angle, c.t);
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
    w.maxDistance = q.range * (p.char === 1 ? 0.9 : p.char === 6 ? 1.125 : 1);
    w.distance = 0;
    w.age = 0;
    w.full = q.full;
    w.bounces = 0;
    w.route = p.char === 1 && p.empowered ? 'curve' : null;
  }
  // 预览和实战共用弹道，预览只记录转向点，不触发音效、雷印或状态切换。
  function aimPath(p: Player): Point[] {
    if (!p?.charge) return [];
    const w = { ...ownW(p) };
    const points = [{ x: p.x, y: p.y }];
    setTrajectory(w, p, p.charge.angle, chargeInfo(p.charge.t));
    for (let i = 0; i < 144; ++i) {
      w.age += 1 / 60;
      if (w.age >= 2.4 || moveOutbound(w, 1 / 60, points)) break;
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
    p.throwCd = 0.8;
    p.events.throw = roundT;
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
    sound('throw');
    burst(p.x, p.y, CHARS[p.char].color, 7, 2);
    if (p.id === 0 && tutorialStep < 2) tutorialStep = 2;
  }
  function startReturn(w: Weapon, manual = false) {
    if (w.state !== 'out' || (manual && w.rally)) return;
    w.rally = 0;
    w.striker = w.owner;
    w.state = 'return';
    players[w.owner].events.recall = roundT;
    w.speed = C.returnSpeed * (players[w.owner].char === 5 ? 1.2 : 1);
    w.hitBack = new Set();
    w.returnPoint = manual && w.eyeReturn && w.lastBounce ? { ...w.lastBounce } : null;
    const target = w.returnPoint || players[w.owner];
    const angle = Math.atan2(target.y - w.y, target.x - w.x);
    w.dx = Math.cos(angle);
    w.dy = Math.sin(angle);
    w.path = [];
    w.pathTimer = 0;
    w.blockedT = 0;
    phantoms = phantoms.filter((s) => s.owner !== w.owner);
    if (w.owner === 0) sound('recall');
  }
  function tryMelee(p: Player) {
    if (!canAct(p) || p.meleeCd > 0 || p.pickLock > 0) return;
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
    sound('click');
  }
  function tryDodge(p: Player, angle?: number) {
    if (!canAct(p) || p.dodgeCd > 0 || p.stun > 0) return;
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
    p.dodgeCd = p.char === 7 ? 2 : 2.5;
    cancelCharge(p);
    sound('dodge');
  }
  function thunderTarget(p: Player, target: Point | null) {
    const dx = target ? target.x - p.x : 0, dy = target ? target.y - p.y : 0;
    const scale = 10 / Math.max(10, Math.hypot(dx, dy));
    return { x: p.x + dx * scale, y: p.y + dy * scale, r: 3 };
  }
  function trySkill(p: Player, target: Point | null = null) {
    if (!canAct(p) || p.skillCd > 0 || (p.char === 5 && p.stun > 0)) return;
    p.events.skill = roundT;
    const hero = CHARS[p.char];
    p.skillCd = hero.cd;
    p.empowered = p.char < 4 || p.char === 6;
    p.buff = p.char === 0 || p.char === 3 || p.char === 6 ? 4 : 3;
    if (p.char === 0 || p.char === 5) {
      const offset = p.char === 5 ? 0.85 : 1.2;
      p.clones = [-1, 1].map((s) => ({
        ...safePoint(p.x - Math.sin(p.angle) * s * offset, p.y + Math.cos(p.angle) * s * offset),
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
    sound('skill');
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
        notify(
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
        if (p.id === 0 || w.owner === 0)
          notify(
            p.id === 0 ? `已扣押 0${w.owner + 1} 号神兵 · 5 秒` : `本命被 0${p.id + 1} 号扣押 · 5 秒`,
            '#efbf84',
            2.5,
          );
      }
      p.stats.pickups++;
      p.pickLock = 0.2;
      sound('pick');
      burst(w.x, w.y, '#f0d38a', 12, 2);
    } else {
      p.artifact = item.a.type;
      artifacts.splice(artifacts.indexOf(item.a), 1);
      p.pickLock = 0.2;
      sound('pick');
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
          angleDiff(Math.atan2(q.y - p.y, q.x - p.x), p.angle) <= Math.PI / 4 &&
          clearLine(p.x, p.y, q.x, q.y)
        ) {
          const a = Math.atan2(q.y - p.y, q.x - p.x);
          moveBody(q, Math.cos(a) * 3, Math.sin(a) * 3);
        }
      sound('throw');
    } else {
      p.revealUntil = roundT + 3;
      for (const other of players) if (other !== p) {
        other.clones = [];
        if (other.char === 5) other.buff = 0;
      }
      phantoms = phantoms.filter((w) => w.owner === p.id);
      notify(p.id === 0 ? '照妖镜 · 破除幻影，预见敌方弹道 3 秒' : '照妖镜正在扫描', '#c8d9f0', 1.5);
    }
    p.artifact = null;
    sound('skill');
  }
  function canParry(p: Player, source: number | null) {
    const a = p.action;
    if (source === null || !a || a.type !== 'melee' || !a.enh || p.char !== 2) return false;
    if (a.t > (a.armed ? 0.134 : 0.067)) return false;
    const q = players[source];
    return angleDiff(Math.atan2(q.y - p.y, q.x - p.x), a.angle) <= Math.PI / 4;
  }
  function addZone(owner: number, x: number, y: number) {
    if (blocked(x, y, 0.1)) {
      const q = safePoint(x, y);
      x = q.x;
      y = q.y;
    }
    zones.push({ owner, x, y, r: 1.5, arm: 0.3, t: 1.2 });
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
    w.x = x;
    w.y = y;
    w.prevX = x;
    w.prevY = y;
    w.knockedT = 0;
    w.dropProtect = false;
    const a = random() * TAU;
    w.dx = Math.cos(a);
    w.dy = Math.sin(a);
    w.trail = [];
    phantoms = phantoms.filter((s) => s.owner !== w.owner);
    if (w.owner === 0) notify(`${CHARS[players[w.owner].char].weapon}掉落 · 当前空手`, '#edbd82', 2.4);
    sound('drop');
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
  // 所有人共享全图视野。只有攻击、拾取和寻路需要检测遮挡。
  function visible(observer: Player, target: Player) {
    return !!observer && target.alive;
  }
  function nearestEnemy(p: Player, max = 18): Player | null {
    return (
      players
        .filter((q) => q.alive && q.id !== p.id && dist(p, q) <= max && clearLine(p.x, p.y, q.x, q.y))
        .sort((a, b) => dist(p, a) - dist(p, b))[0] || null
    );
  }
  function incomingWeapon(p: Player): Weapon | null {
    for (const w of weapons) {
      if (w.state !== 'out' && w.state !== 'return') continue;
      if (attacker(w) === p.id) continue;
      if ((w.state === 'out' ? w.hitOut : w.hitBack).has(p.id)) continue;
      const dx = p.x - w.x,
        dy = p.y - w.y;
      const along = w.dx * dx + w.dy * dy;
      if (along <= 0 || along > w.speed * 0.36) continue;
      if (w.state === 'out' && along > w.maxDistance - w.distance + 0.65) continue;
      if (Math.abs(w.dx * dy - w.dy * dx) < 0.85 && clearLine(w.x, w.y, p.x, p.y)) return w;
    }
    return null;
  }
  // 全图索敌与射程分开。隔墙也能追踪目标，但必须绕墙、过桥才能接近。
  const center = { x: 0, y: 0 };
  function patrol(p: Player, dest: Point): Point {
    if (p.char === 7 && dist(p, dest) < 15 && !crossesWater(p.x, p.y, dest.x, dest.y, C.actorR)) {
      if (p.skillCd <= 0 && !clearLine(p.x, p.y, dest.x, dest.y)) trySkill(p);
      if (p.buff > 0) {
        p.aiRoute.length = 0;
        p.aiMoveT = 0;
        return dest;
      }
    }
    const reachable = (q: Point) => groundLine(p.x, p.y, q.x, q.y, C.actorR);
    if (reachable(dest)) {
      p.aiRoute.length = 0;
      p.aiMoveT = 0;
      return dest;
    }
    const last = p.aiRoute[p.aiRoute.length - 1];
    if (roundT >= p.aiMoveT || (last && dist(last, dest) > 4)) {
      p.aiRoute = findPath(p.x, p.y, dest.x, dest.y, C.actorR);
      p.aiMoveT = roundT + 1;
    }
    // 跳过能直达的中间格，避免在拐角提前切入障碍。
    while (p.aiRoute.length > 1 && reachable(p.aiRoute[1])) p.aiRoute.shift();
    return p.aiRoute[0] || dest;
  }
  function aiThink(p: Player, dt: number) {
    p.aiThink -= dt;
    const w = ownW(p);
    if (p.charge) {
      const t = nearestEnemy(p, 22);
      if (t) p.charge.angle = Math.atan2(t.y - p.y, t.x - p.x);
      if (p.charge.t >= p.aiCharge) primaryUp(p, !t);
      return;
    }
    if (p.aiThink > 0) return;
    p.aiThink = 0.1 + random() * 0.09;
    if (canAct(p) && p.dodgeCd <= 0 && p.stun <= 0) {
      const threat = incomingWeapon(p);
      if (threat && random() < 0.38) {
        tryDodge(p, Math.atan2(-threat.dx, threat.dy));
        return;
      }
    }
    const retreat = zone?.shrinking && dist(p, center) > Math.max(zone.radius * 0.8, zone.radius - 4);
    const target = retreat ? null : nearestEnemy(p, 18);
    let mx = 0,
      my = 0;
    if (target) {
      const d = dist(p, target),
        a = Math.atan2(target.y - p.y, target.x - p.x);
      p.angle = a;
      if (isArmed(p)) {
        if (d < 2.35) {
          tryMelee(p);
          mx = -Math.cos(a) * 0.2;
          my = -Math.sin(a) * 0.2;
        } else if (d < 16) {
          if (d < 5) {
            mx = -Math.cos(a) * 0.55 - Math.sin(a) * p.aiStrafe * 0.6;
            my = -Math.sin(a) * 0.55 + Math.cos(a) * p.aiStrafe * 0.6;
          } else {
            mx = Math.cos(a) * 0.5 - Math.sin(a) * p.aiStrafe * 0.35;
            my = Math.sin(a) * 0.5 + Math.cos(a) * p.aiStrafe * 0.35;
          }
          if (random() < 0.32) {
            p.aiCharge = 0.78 + random() * 0.83;
            primaryDown(p);
          }
        } else {
          mx = Math.cos(a) * 0.65;
          my = Math.sin(a) * 0.65;
        }
        // 神兵可以飞过海面，追击的神将仍需走桥。
        if (d >= 5 && !groundLine(p.x, p.y, target.x, target.y, C.actorR)) {
          const dest = patrol(p, target);
          mx = dest.x - p.x;
          my = dest.y - p.y;
        }
      } else {
        if (d < 1.08) tryMelee(p);
        const dest = patrol(p, w.state === 'dropped' ? w : target);
        mx = dest.x - p.x;
        my = dest.y - p.y;
        if (w.state === 'out' && w.age > 0.5 && d < 6 && random() < 0.25)
          startReturn(w, true);
      }
      if (p.skillCd <= 0 && d < 13 && random() < 0.12)
        trySkill(p, p.char === 3 ? { x: target.x, y: target.y } : null);
      if (p.artifact && d < 5 && random() < 0.1) tryArtifact(p);
    } else {
      const enemy = players
        .filter((q) => q.alive && q !== p)
        .sort((a, b) => dist(p, a) - dist(p, b))[0];
      const relic = !p.artifact && artifacts.find((a) => dist(p, a) < 9);
      const goal = w.state === 'dropped' && dist(p, w) < 12 ? w : relic || enemy;
      const dest = patrol(p, retreat || !goal ? center : goal);
      mx = dest.x - p.x;
      my = dest.y - p.y;
      if (Math.hypot(mx, my) < 0.1) {
        mx = p.aiStrafe;
        my = 0;
      }
    }
    const pickup = getPickup(p);
    if (pickup && pickup.type === 'weapon') {
      const own = pickup.w.owner === p.id;
      if (own || isArmed(p) || !flying(p)) {
        const a = Math.atan2(pickup.y - p.y, pickup.x - p.x);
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
  function updatePlayers(dt: number) {
    for (const p of players) {
      p.px = p.x;
      p.py = p.y;
      if (!p.alive) continue;
      p.meleeCd = Math.max(0, p.meleeCd - dt);
      p.throwCd = Math.max(0, p.throwCd - dt);
      p.dodgeCd = Math.max(0, p.dodgeCd - dt);
      p.skillCd = Math.max(0, p.skillCd - dt);
      p.buff = Math.max(0, p.buff - dt);
      if (p.buff <= 0) p.empowered = false;
      p.stun = Math.max(0, p.stun - dt);
      p.stunImmune = Math.max(0, p.stunImmune - dt);
      p.slowT = Math.max(0, p.slowT - dt);
      p.disarmProtect = Math.max(0, p.disarmProtect - dt);
      p.pickLock = Math.max(0, p.pickLock - dt);
      p.hurt = Math.max(0, p.hurt - dt);
      p.manualAim = Math.max(0, p.manualAim - dt);
      p.disarmT = Math.max(0, p.disarmT - dt);
      if (p.disarmT <= 0) p.disarmTarget = null;
      for (const c of p.clones) c.life -= dt;
      p.clones = p.clones.filter((c) => c.life > 0);
      if (p.charge) {
        const before = p.charge.t;
        p.charge.t += dt;
        // 60 Hz 累加时 12 帧可能是 0.19999999999999998，吸附到技能阈值。
        for (const mark of [C.minCharge, C.fullCharge, C.fullEnd]) {
          if (Math.abs(p.charge.t - mark) < 1e-9) p.charge.t = mark;
        }
        p.angle = p.charge.angle;
        if (p.id === 0 && p.charge.t >= C.fullCharge && before < C.fullCharge) {
          sound('charge');
          notify('满蓄力！直击造成 3 点伤害', '#ffe09a', 1);
        }
      }
      if (p.id === 0) humanMovement();
      else aiThink(p, dt);
      let mx = p.moveX,
        my = p.moveY,
        l = Math.hypot(mx, my);
      if (l > 1) {
        mx /= l;
        my /= l;
      }
      let speed = isArmed(p) ? 5 : 5.6;
      if (map.pads.some((pad) => dist(p, pad) <= pad.r)) {
        if (p.windUntil <= roundT) burst(p.x, p.y, '#64ffe6', 10, 4);
        p.windUntil = roundT + 1.2;
      }
      if (p.windUntil > roundT) speed *= 1.5;
      if (p.charge) speed *= 0.8;
      if (p.char === 1 && p.buff > 0) speed *= 1.5;
      if (p.char === 7 && p.buff > 0) speed *= 1.4;
      if (p.slowT > 0) speed *= 1 - p.slow;
      if (p.stun > 0) speed = 0;
      if (p.action?.type === 'melee') speed *= p.action.armed ? 0.7 : 0.9;
      if (!p.action && p.manualAim <= 0 && !p.charge && l > 0.1) p.angle = Math.atan2(my, mx);
      if (p.action) {
        const a = p.action;
        a.t += dt;
        if (a.type === 'dodge') {
          if (p.stun <= 0) {
            const hit = moveBody(
              p,
              ((Math.cos(a.angle) * a.distance) / 0.2) * dt,
              ((Math.sin(a.angle) * a.distance) / 0.2) * dt,
            );
            if (hit) a.distance = 0;
          }
          if (a.t >= a.duration) p.action = null;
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
          } else moveBody(p, mx * speed * dt, my * speed * dt, true);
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
          if (a.t >= a.duration) {
            p.action = null;
            if (a.armed && ownW(p).state === 'melee') ownW(p).state = 'held';
          }
        }
      } else moveBody(p, mx * speed * dt, my * speed * dt, true);
      p.vx = (p.x - p.px) / Math.max(dt, 0.001);
      p.vy = (p.y - p.py) / Math.max(dt, 0.001);
    }
    for (let i = 0; i < players.length; i++)
      for (let j = i + 1; j < players.length; j++) {
        const a = players[i],
          b = players[j];
        if (!a.alive || !b.alive) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy);
        if (d > 0 && d < 0.8) {
          const push = (0.8 - d) / 2,
            nx = dx / d,
            ny = dy / d;
          if (!blocked(a.x - nx * push, a.y - ny * push)) {
            a.x -= nx * push;
            a.y -= ny * push;
          }
          if (!blocked(b.x + nx * push, b.y + ny * push)) {
            b.x += nx * push;
            b.y += ny * push;
          }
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
      const dx = chargePointer.x - p.x, dy = chargePointer.y - p.y;
      if (Math.hypot(dx, dy) > 0.1) p.angle = p.charge.angle = Math.atan2(dy, dx);
    }
    const move = worldMovement(x, y);
    p.moveX = move.x;
    p.moveY = move.y;
  }
  function meleeAttack(p: Player, a: MeleeAction) {
    const range = a.armed ? (p.char === 2 ? 3 : 2.5) : 1.2,
      arc = (a.armed ? (p.char === 0 ? 140 : p.char === 2 ? 70 : 120) : 70) + (p.char === 1 ? 30 : 0);
    for (const q of players) {
      if (!q.alive || q.id === p.id || a.hits.has(q.id) || dist(p, q) > range) continue;
      const ang = Math.atan2(q.y - p.y, q.x - p.x);
      if (angleDiff(ang, a.angle) > (arc * Math.PI) / 360 || !clearLine(p.x, p.y, q.x, q.y)) continue;
      a.hits.add(q.id);
      let disarm = false,
        knock = a.armed ? (p.char === 3 ? 2.5 : 2) : 1;
      if (!a.armed && !flying(p) && isArmed(q) && q.disarmProtect <= 0) {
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
    sound(a.armed ? 'throw' : 'click');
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
        if (w.knockedT < 0.35 && Math.hypot(w.dx, w.dy) > 0) moveLoose(w, w.dx * 6 * dt, w.dy * 6 * dt);
        if (w.knockedT >= 0.5) {
          const q = safePoint(w.x, w.y);
          w.x = q.x;
          w.y = q.y;
          w.state = 'dropped';
          w.stable = 0;
          w.protect = w.dropProtect ? 3 : 0;
        }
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
        if (w.age >= 2.4 || w.distance >= w.maxDistance) {
          startReturn(w, false);
          continue;
        }
        w.reachedEnd = moveOutbound(w, dt);
      } else moveReturn(w, dt);
    }
    collideWeapons();
    for (const w of weapons) {
      if (w.state === 'out' || w.state === 'return') hitPlayers(w);
      // 射程末端的碰撞仍是去程命中，结算完这一帧再折返。
      if (w.state === 'out' && w.reachedEnd) startReturn(w);
    }
  }
  function moveLoose(w: Weapon, dx: number, dy: number) {
    if (!blocked(w.x + dx, w.y, 0.2)) w.x += dx;
    if (!blocked(w.x, w.y + dy, 0.2)) w.y += dy;
  }
  function moveOutbound(w: Weapon, dt: number, preview: Point[] | null = null) {
    let remain = dt,
      bump = 0;
    while (remain > 0.00001 && w.state === 'out' && bump++ < 4) {
      let step = Math.min(w.speed * remain, w.maxDistance - w.distance),
        dx = w.dx * step,
        dy = w.dy * step;
      const h = sweepWorld(w.x, w.y, dx, dy, 0.2);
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
      const canBounce =
        h.o &&
        h.nx === h.o.gold &&
        h.ny === 0 &&
        w.speed * 0.8 >= 7 &&
        w.age < 2.4 &&
        w.distance < w.maxDistance;
      if (canBounce) {
        const dot = w.dx * h.nx + w.dy * h.ny;
        w.dx -= 2 * dot * h.nx;
        w.dy -= 2 * dot * h.ny;
        w.speed *= 0.8;
        w.bounces++;
        w.x += h.nx * 0.015;
        w.y += h.ny * 0.015;
        w.lastBounce = { x: w.x, y: w.y };
        w.route = null;
        if (preview) {
          preview.push(w.lastBounce);
          continue;
        }
        if (w.thunderMark) {
          addZone(w.owner, w.x + h.nx * 0.7, w.y + h.ny * 0.7);
          w.thunderMark = false;
        }
        burst(w.x, w.y, '#f1cd78', 12, 3);
        if (w.owner === 0) sound('bounce');
      } else return true;
    }
    return w.age >= 2.4;
  }
  function moveReturn(w: Weapon, dt: number) {
    const p = players[w.owner];
    if (w.returnPoint) {
      if (Math.hypot(w.x - w.returnPoint.x, w.y - w.returnPoint.y) < 0.35) w.returnPoint = null;
    }
    let target = w.returnPoint || p;
    if (w.returnPoint || clearLine(w.x, w.y, p.x, p.y)) {
      w.path = [];
    } else {
      w.pathTimer -= dt;
      if (w.pathTimer <= 0 || !w.path.length) {
        w.path = findPath(w.x, w.y, p.x, p.y, 0.32, true);
        w.pathTimer = 0.5;
      }
      while (w.path.length && Math.hypot(w.x - w.path[0].x, w.y - w.path[0].y) < 0.4) w.path.shift();
      if (w.path.length) target = w.path[0];
    }
    const a = Math.atan2(target.y - w.y, target.x - w.x),
      step = w.speed * dt,
      dx = Math.cos(a) * step,
      dy = Math.sin(a) * step;
    w.dx = Math.cos(a);
    w.dy = Math.sin(a);
    const h = sweepWorld(w.x, w.y, dx, dy, 0.2);
    if (h) {
      w.blockedT += dt;
      w.pathTimer = 0;
      w.path = [];
      if (w.blockedT >= 2) dropWeapon(w, w.x, w.y);
    } else {
      w.x += dx;
      w.y += dy;
      w.blockedT = Math.max(0, w.blockedT - dt * 2);
    }
    if (Math.hypot(w.x - p.x, w.y - p.y) <= 0.65 && clearLine(w.x, w.y, p.x, p.y)) {
      w.state = 'held';
      w.frost = false;
      w.x = p.x;
      w.y = p.y;
      w.trail = [];
      if (p.id === 0) {
        sound('pick');
        notify('神兵接回 · 恢复持械攻击', '#b9d8bd', 1);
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
    if (dead.size) notify('神兵互撞 · 双方落地', '#f0d396', 1.4);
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
    w.speed = Math.min(27, Math.max(13, w.speed) * (perfect ? 1.24 : 1.05));
    w.maxDistance = 18;
    w.route = null;
    w.hitOut.clear();
    w.lastHits = {};
    w.trail = [];
    p.stats.parries++;
    burst(w.x, w.y, perfect ? '#ffcf55' : '#fff4cd', 30, 7);
    floaters.push({
      x: p.x,
      y: p.y - 1.6,
      text: perfect ? '破！' : '弹反',
      t: 0.86,
      color: '#ffdf7e',
    });
    if (p.id === 0 || w.owner === 0) {
      shake = perfect ? 9 : 4;
      hitPause = perfect ? 0.075 : 0.035;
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
        floaters.push({ x: c.x, y: c.y - 1, text: '狐影', color: '#ffb5da', t: 0.8 });
        startReturn(w);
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
      const qx = lerp(w.prevX, w.x, hit.t),
        qy = lerp(w.prevY, w.y, hit.t);
      if (!clearLine(qx, qy, p.x, p.y)) continue;
      if (parry(p, w)) return;
      hitSet.add(p.id);
      w.lastHits[p.id] = roundT;
      const amount = w.state === 'out' && w.full && w.bounces === 0 ? 3 : 1;
      const landed = damage(
        attacker(w),
        p.id,
        w.rally ? 2 : amount,
        w.rally ? '弹反命中' : w.state === 'out' ? '飞行直击' : '回程命中',
        Math.atan2(w.dy, w.dx),
        0.35,
      );
      if (landed && w.frost) {
        w.frost = false;
        if (immobilize(p)) {
          burst(p.x, p.y, '#87f6ff', 20, 4);
          floaters.push({ x: p.x, y: p.y - 2.5, text: '冰封', color: '#b2fbff', t: 0.8 });
        }
      }
      if (landed && attacker(w) === 0 && tutorialStep < 3) tutorialStep = 3;
      if (w.rally) {
        startReturn(w);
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
      const step = Math.min(s.speed * dt, s.maxDistance - s.distance),
        dx = s.dx * step,
        dy = s.dy * step,
        h = sweepWorld(s.x, s.y, dx, dy, 0.2);
      if (h && h.o && h.nx === h.o.gold && s.speed * 0.8 >= 7) {
        const dot = s.dx * h.nx + s.dy * h.ny;
        s.dx -= 2 * dot * h.nx;
        s.dy -= 2 * dot * h.ny;
        s.speed *= 0.8;
        s.x += h.nx * 0.02;
        s.y += h.ny * 0.02;
        s.bounces++;
      } else if (h) {
        s.life = 0;
      } else {
        s.x += dx;
        s.y += dy;
        s.distance += step;
      }
      if (s.distance >= s.maxDistance) s.life = 0;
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
          if (p.alive && p.id !== t.owner && Math.hypot(p.x - t.x, p.y - t.y) <= t.r) {
            p.slow = Math.max(p.slow, 0.4);
            p.slowT = Math.max(p.slowT, 1);
          }
        for (const w of weapons)
          if (
            w.owner !== t.owner &&
            (w.state === 'out' || w.state === 'return') &&
            Math.hypot(w.x - t.x, w.y - t.y) <= t.r
          )
            dropWeapon(w);
        sound('thunder');
        burst(t.x, t.y, '#c9b5fa', 30, 6);
      }
    }
    thunders = thunders.filter((t) => !t.done);
    for (const z of zones) {
      z.arm -= dt;
      z.t -= dt;
      if (z.arm <= 0)
        for (const p of players)
          if (p.alive && p.id !== z.owner && Math.hypot(p.x - z.x, p.y - z.y) <= z.r) {
            p.slow = Math.max(p.slow, 0.25);
            p.slowT = Math.max(p.slowT, 0.12);
          }
    }
    zones = zones.filter((z) => z.t > 0);
    if (!zone?.shrinking && artifacts.length < 3) {
      itemTimer -= dt;
      if (itemTimer <= 0) {
        itemTimer = 15;
        const options = map.itemSpawns.filter(
          (s) =>
            !blocked(s[0], s[1], 0.5) &&
            players.every((p) => !p.alive || Math.hypot(p.x - s[0], p.y - s[1]) >= 3) &&
            artifacts.every((a) => Math.hypot(a.x - s[0], a.y - s[1]) > 2),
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
          if (roundT < 35) {
            const route = Math.abs(s[0]) > map.wing ? (s[0] < 0 ? '左岛' : '右岛') : (s[1] < 0 ? '上路' : '下路');
            notify(route + '出现了' + type, '#d1bee9', 2);
          }
        }
      }
    }
    for (const p of players) {
      if (!p.alive) continue;
      if (zone && Math.hypot(p.x, p.y) > zone.radius) {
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
  let itemTimer = 10;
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
    if (!flying(p))
      for (const w of weapons) {
        if (w.state === 'dropped' && (!w.protect || w.owner === p.id)) {
          const d = Math.hypot(w.x - p.x, w.y - p.y);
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
        const d = Math.hypot(a.x - p.x, a.y - p.y);
        if (d <= C.interact && clearLine(p.x, p.y, a.x, a.y))
          choices.push({ type: 'artifact', a, x: a.x, y: a.y, d });
      }
    return choices.sort((a, b) => a.d - b.d)[0] || null;
  }
  /* ========== 粒子与提示 ========== */
  const particlePool: Particle[] = [];
  function burst(x: number, y: number, color: string, n = 10, speed = 3) {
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
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      if (p.t <= 0) {
        particlePool.push(p);
        particles.splice(i, 1);
      }
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      floaters[i].t -= dt;
      floaters[i].y -= dt * 0.5;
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
  function update(dt: number) {
    if (state === 'paused') return;
    globalT += dt;
    updateEffects(dt);
    if (state === 'countdown') {
      roundEndT -= dt;
      if (roundEndT <= 0) {
        state = 'playing';
        itemTimer = 10;
        notify('开战！先赢两回合夺冠', '#f3d28c', 2.5);
      }
      return;
    }
    if (state === 'roundover') {
      roundEndT -= dt;
      if (roundEndT <= 0) nextRound();
      return;
    }
    if (state !== 'playing') return;
    roundT += dt;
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
    updatePlayers(dt);
    updateWeapons(dt);
    updatePhantoms(dt);
    updateZone(dt);
    updateWorld(dt);
    if (
      players[0].alive &&
      tutorialStep === 0 &&
      Math.hypot(players[0].x - map.spawns[0][0], players[0].y - map.spawns[0][1]) > 2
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
            notify(p.id === 0 ? '极限闪避 · 冷却减少 0.5 秒' : '对手极限闪避', '#bde1c6', 1.2);
          }
      }
  }

  function pauseGame() {
    if (state === 'playing' || state === 'countdown') {
      previousState = state;
      state = 'paused';
      clearInputs();
      sound('click');
    }
  }

  function resumeGame() {
    if (state === 'paused') state = previousState;
  }
  /* ========== 输入绑定 ========== */
  function clearInputs() {
    for (const k in keys) keys[k] = false;
    joy.id = null;
    joy.dx = joy.dy = 0;
    chargePointer = null;
    lookPointer = null;
    skillPointer = null;
    dropPointer = null;
    pressedControl = null;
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
    const weapon = p.deathCause === '飞行直击' || p.deathCause === '回程命中' ? '的' + ch.weapon : '';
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
    matchTitle,
    deathReason,
    update,
    canAct,
    chargeInfo,
    aimPath,
    primaryDown,
    cancelCharge,
    primaryUp,
    launch,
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
      return hitPause;
    },
    set hitPause(value: number) {
      hitPause = value;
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
    get muted(): boolean {
      return muted;
    },
    set muted(value: boolean) {
      muted = !!value;
      persist('mute', +muted);
    },
    get reducedShake(): boolean {
      return reducedShake;
    },
    set reducedShake(value: boolean) {
      reducedShake = !!value;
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
      players: players.map((p) => ({
        id: p.id,
        char: p.char,
        hp: p.hp,
        x: p.x,
        y: p.y,
        weapon: ownW(p).state,
        charge: p.charge?.t || 0,
        cooldowns: { melee: p.meleeCd, dodge: p.dodgeCd, skill: p.skillCd },
      })),
      weapons: weapons.map((w) => ({
        owner: w.owner,
        state: w.state,
        bounces: w.bounces,
        full: w.full,
        detainT: w.detainT,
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
