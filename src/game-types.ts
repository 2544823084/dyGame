/** 单局逻辑的宿主接口。无声、无持久化时仍可独立运行。 */
export interface GameOptions {
  sound?: (name: string) => void;
  haptic?: (strength: 'light' | 'medium' | 'heavy' | 'stop') => void;
  load?: (key: string) => string | null | undefined;
  save?: (key: string, value: string) => void;
  random?: () => number;
}

export type GameMode = 'standard' | 'quick';
export type GameState = 'menu' | 'countdown' | 'playing' | 'paused' | 'roundover' | 'matchover';
export interface Point {
  x: number;
  y: number;
}

/** 仅出手点与去程方向。owner 是本次出手者，弹反后可以与神兵原主不同。 */
export interface ThrowAlert extends Point {
  owner: number;
  dx: number;
  dy: number;
  life: number;
}

export interface Wall extends Point {
  w: number;
  h: number;
  /** 金墙的两条长边反弹，深色端头和普通掩体截停神兵。 */
  gold?: boolean;
}

export interface AimPoint extends Point {
  bounce?: true;
  moving?: true;
}

export interface Collision {
  t: number;
  nx: number;
  ny: number;
  o?: Wall;
  outer?: boolean;
}

export interface MatchStats {
  damage: number;
  kills: number;
  hits: number;
  throws: number;
  knockdowns: number;
  pickups: number;
  rounds: number;
  parries: number;
  recallKills: boolean;
}

export interface DamageEvent {
  source: number | null;
  target: number;
  damage: number;
  kind: string;
  angle: number;
  knock: number;
  disarm: boolean;
}

interface Action {
  t: number;
  angle: number;
  duration: number;
}
export interface MeleeAction extends Action {
  type: 'melee';
  armed: boolean;
  windup: number;
  hits: Set<number>;
  enh: boolean;
  side: number;
  didAttack: boolean;
  parried?: boolean;
}
export interface DodgeAction extends Action {
  type: 'dodge';
  distance: number;
  nearAward: boolean;
}

export interface Charge {
  t: number;
  angle: number;
  cancel: boolean;
}
export interface ChargeInfo {
  speed: number;
  range: number;
  full: boolean;
}

/** 以 roundT 秒为基准。负无穷表示本回合尚未触发，0 是有效时刻。 */
export type EventTimes = Record<'throw' | 'recall' | 'skill' | 'deflect' | 'hurt', number>;

export interface Player extends Point {
  id: number;
  char: number;
  name: string;
  stats: MatchStats;
  events: EventTimes;
  release?: { angle: number; full: boolean };
  hp: number;
  maxHp: number;
  alive: boolean;
  px: number;
  py: number;
  vx: number;
  vy: number;
  /** 步行惯性只继承正常跑动，不包括闪避、击退、技能位移。 */
  walkVX: number;
  walkVY: number;
  moveX: number;
  moveY: number;
  angle: number;
  manualAim: number;
  /** Locked until leaving the exit circle, even if the cooldown has elapsed. */
  portalLock: number | null;
  portalCd: number;
  portalFlash: number;
  portalPair: 0 | 1;
  action: MeleeAction | DodgeAction | null;
  charge: Charge | null;
  meleeCd: number;
  throwCd: number;
  dodgeCd: number;
  skillCd: number;
  buff: number;
  empowered: boolean;
  clones: Array<Point & { angle: number; life: number }>;
  detain: number | null;
  stun: number;
  stunImmune: number;
  slow: number;
  slowT: number;
  disarmProtect: number;
  disarmTarget: number | null;
  disarmT: number;
  pickLock: number;
  outside: number;
  artifact: Artifact['type'] | null;
  hurt: number;
  hitAngle: number;
  hitPower: number;
  lastHitBy: number | null;
  deathCause: string;
  aiThink: number;
  aiCharge: number;
  aiStrafe: number;
  aiMemory: (Point & { until: number }) | null;
  aiWaypoint: number;
  lastContact: number;
  revealUntil: number;
  windUntil: number;
}

export type WeaponState =
  'held' | 'melee' | 'out' | 'parked' | 'return' | 'knocked' | 'dropped' | 'detained' | 'destroyed';

interface Projectile extends Point {
  owner: number;
  prevX: number;
  prevY: number;
  dx: number;
  dy: number;
  speed: number;
  age: number;
  distance: number;
  maxDistance: number;
  bounces: number;
  spin: number;
  trail: Point[];
}

/** 分身飞行物共享移动和绘制字段，不参与本命神兵的伤害和归属判定。 */
export interface Phantom extends Projectile {
  char: number;
  life: number;
  full?: never;
  state?: never;
  rally?: never;
}

export interface Weapon extends Projectile {
  char?: never;
  state: WeaponState;
  full: boolean;
  hitOut: Set<number>;
  hitBack: Set<number>;
  lastHits: Partial<Record<number, number>>;
  detainT: number;
  detainedBy: number | null;
  stable: number;
  protect: number;
  knockedT: number;
  dropProtect: boolean;
  path: Point[];
  pathTimer: number;
  blockedT: number;
  route: 'curve' | null;
  eyeReturn: boolean;
  lastBounce: Point | null;
  returnPoint: Point | null;
  thunderMark: boolean;
  frost: boolean;
  striker: number;
  rally: number;
  reachedEnd: boolean;
}

export interface Artifact extends Point {
  type: '葫芦' | '芭蕉扇' | '照妖镜';
  name: string;
}
export type Pickup = Point & { d: number } & (
    { type: 'weapon'; w: Weapon } | { type: 'artifact'; a: Artifact }
  );

interface Area extends Point {
  owner: number;
  r: number;
  t: number;
}
export interface Thunder extends Area {
  done?: boolean;
}
export interface Zone extends Area {
  arm: number;
}

export interface SafeZone {
  startRadius: number;
  radius: number;
  shrinkAt: number;
  warned: boolean;
  shrinking: boolean;
  shrinkStart: number;
  shrinkFrom: number;
  shrinkDuration: number;
  duel: boolean;
  duelScheduled?: boolean;
  quiet: number;
  finalWarn: boolean;
}

export interface Particle extends Point {
  vx: number;
  vy: number;
  t: number;
  max: number;
  color: string;
  size: number;
}

export interface Floater extends Point {
  text: string;
  color: string;
  t: number;
}
export interface FeedItem {
  s: string;
  color: string;
  t: number;
  max: number;
}

export type JoystickMode = 'follow' | 'fixed';
export interface Joystick {
  id: number | null;
  origin: Point | null;
  dx: number;
  dy: number;
}
export interface LookPointer extends Point {
  id: number;
}
export interface ChargePointer extends LookPointer {
  /** 鼠标的 x、y 是相对角色的世界偏移，随动镜头移动时不变。 */
  mouse: boolean;
}
export interface SkillPointer {
  id: number;
  target: Point | null;
}
export interface DropPointer {
  id: number;
  t: number;
}
export interface PressedControl {
  id: number;
  button: string;
}
