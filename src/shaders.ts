import { BLEND_MODES, Filter } from '@pixi/core';
import type { Scene } from './render.js';

// GLSL ES 1.00. Pixi can lease a power-of-two target larger than the requested
// area. Keep source texture coordinates and effect-local coordinates separate.
// uTurn puts the effect back in landscape space on a rotated portrait canvas.
const vertex = `
attribute vec2 aVertexPosition;
uniform mat3 projectionMatrix;
uniform vec4 outputFrame;
uniform vec4 inputSize;
uniform float uTurn;
varying mediump vec2 vTextureCoord;
varying mediump vec2 vLocal;
void main() {
    vec2 size = max(outputFrame.zw, vec2(0.0));
    vec2 pos = aVertexPosition * size + outputFrame.xy;
    gl_Position = vec4((projectionMatrix * vec3(pos, 1.0)).xy, 0.0, 1.0);
    vTextureCoord = aVertexPosition * size * inputSize.zw;
    vLocal = mix(aVertexPosition, vec2(aVertexPosition.y, 1.0-aVertexPosition.x), uTurn);
}
`;

// The alpha gradient gives the calligraphy a shallow bevel. The sweep and
// smaller moving glints never fill a transparent part of the brush stroke.
const title = `
#define FENGSHEN_TITLE 1
varying mediump vec2 vTextureCoord;
varying mediump vec2 vLocal;
uniform sampler2D uSampler;
uniform vec4 inputPixel;
uniform vec4 inputClamp;
uniform float uTime;
void main() {
    vec4 ink = texture2D(uSampler, vTextureCoord);
    vec2 stepUV = inputPixel.zw * vec2(1.35, -1.65);
    float edge1 = texture2D(uSampler, clamp(vTextureCoord + stepUV, inputClamp.xy, inputClamp.zw)).a;
    float edge2 = texture2D(uSampler, clamp(vTextureCoord - stepUV, inputClamp.xy, inputClamp.zw)).a;
    float light = 0.19 * (edge2 - edge1);
    float lane = vLocal.x + vLocal.y * 0.16;
    float x = lane - uTime;
    float broad = 1.0 - smoothstep(0.012, 0.17, abs(x));
    float streak = 1.0 - smoothstep(0.0, 0.033, abs(x-0.015));
    float echo = 1.0 - smoothstep(0.0, 0.005, abs(x+0.052));
    float glints = pow(max(0.0, sin(101.0 * lane + 13.0 * vLocal.y)), 13.0);
    float gloss = broad * (0.29 + glints * 0.12) + streak * 0.57 + echo * 0.16;
    vec3 raised = ink.rgb + vec3(light * ink.a);
    vec3 gold = mix(raised, ink.a * vec3(1.0, 1.0, 0.96), gloss);
    gl_FragColor = vec4(clamp(gold, vec3(0.0), vec3(ink.a)), ink.a);
}
`;

// Counter-rotating arcs. Each angle samples two distorted radial curves.
// The sign of uFlow reverses spark travel when a projectile is recalled.
const aura = `
#define FENGSHEN_AURA 1
varying mediump vec2 vLocal;
uniform float uTime;
uniform float uFlow;
uniform float uStrength;
uniform vec3 uColor;
float filament(float delta, float width) {
    float z = delta / width;
    return 1.0 / (1.0 + z*z);
}
void main() {
    vec2 p = 2.0*vLocal-1.0;
    float radius = length(p);
    float angle = atan(p.y, p.x + 0.0001);
    float turn = uTime * uFlow;
    float a = angle - turn;
    float b = angle + 2.0*turn;
    float drift = 0.021*sin(3.0*b) + 0.026*cos(5.0*a);
    float first = radius - 0.54 - drift;
    float second = radius - 0.46 + 0.042*sin(4.0*b+0.8) - drift*0.4;
    float stroke = 0.48 + 0.52*cos(2.0*a + sin(5.0*b)*0.15);
    float tip = max(0.0, cos(3.0*b));
    float core = filament(first, 0.019) * (0.2 + stroke*0.94)
               + filament(second, 0.012) * (0.1 + tip*0.80);
    float mist = filament(first, 0.11) * (0.19 + 0.29*stroke)
               + filament(second, 0.08) * (0.05 + 0.15*tip);
    // Long angular sectors taper the streaks into little comet tails.
    float teeth = angle * 3.8197186 - turn * 1.5915494;
    float sector = floor(teeth);
    float seed = fract(sin(mod(sector, 24.0)*7.7) * 37.31);
    float fall = fract(turn*0.3183099 + seed);
    float track = radius - (0.45 + fall*0.48);
    float sparks = filament(fract(teeth)-0.5, 0.064)
                 * filament(track, 0.066) * sin(fall*3.14159265);
    float feather = smoothstep(0.20, 0.40, radius) * (1.0 - smoothstep(0.78, 0.99, radius));
    vec3 energy = uColor * (core + mist + sparks*0.98)
                + vec3(0.90, 0.96, 1.0) * (core*core*0.59 + sparks*0.68);
    vec3 light = clamp(energy * uStrength * feather, 0.0, 1.0);
    gl_FragColor = vec4(light, max(max(light.r,light.g), light.b));
}
`;

// Local lightning: three piecewise-linear frequency bands, two side branches,
// a pale violet core and a soft bloom. Both ends converge at a fixed point.
const bolt = `
#define FENGSHEN_BOLT 1
varying mediump vec2 vLocal;
uniform float uTime;
uniform float uStrength;
float sampleLine(float n) {
    return fract(sin(n*2.38 + floor(uTime*17.0)) * 97.17) - 0.5;
}
float crack(float n) {
    float cell = floor(n);
    return mix(sampleLine(cell), sampleLine(cell+1.0), fract(n));
}
float pulse(float x, float width) {
    float z = x / width;
    return 1.0 / (1.0 + z*z);
}
void main() {
    float y = vLocal.y;
    float x = vLocal.x - 0.5;
    float jagged = 0.52*crack(y*7.0) + 0.18*crack(y*23.0) + 0.067*crack(y*59.0);
    float path = jagged*sin(y*3.14159265);
    float trunk = x - path;
    float offshoot = x - path - max(y-0.30, 0.0) * (0.52 + 0.33*crack(y*24.0));
    float fork = x - path + max(y-0.58, 0.0) * (0.98 + 0.51*crack(y*32.0));
    float sides = pulse(offshoot,0.006)*(1.0-smoothstep(0.3,0.8,y))
                + pulse(fork,0.006)*(1.0-smoothstep(0.58,0.94,y));
    float core = pulse(trunk,0.012) * 1.48 + sides*0.57;
    float halo = pulse(trunk,0.086) * 0.8 + pulse(x,0.21) * 0.21;
    vec3 beam = vec3(0.91,0.94,1.0) * core + vec3(0.46,0.12,1.0) * halo;
    float feather = (1.0-smoothstep(0.37,0.5,abs(x))) * smoothstep(0.0,0.16,y)
                  * (1.0-smoothstep(0.98,1.0,y));
    vec3 light = clamp(beam * feather * uStrength,0.0,1.0);
    gl_FragColor = vec4(light,max(max(light.r,light.g),light.b));
}
`;

const sources = { title, aura, bolt };
type Effect = keyof typeof sources;
type Counts = Record<Effect, number>;

function uniforms() {
  return {
    uTime: 0,
    uTurn: 0,
    uStrength: 1,
    uFlow: 1,
    uColor: new Float32Array(3),
  };
}

class LocalFilter extends Filter {
  readonly params: ReturnType<typeof uniforms>;
  constructor(
    private kind: Effect,
    private counts: Counts,
  ) {
    const params = uniforms();
    super(vertex, sources[kind], params);
    this.params = params;
    this.autoFit = false;
    if (kind !== 'title') this.blendMode = BLEND_MODES.ADD;
  }

  override apply(...args: Parameters<Filter['apply']>): void {
    super.apply(...args);
    this.counts[this.kind]++;
  }
}

// Each simultaneously drawn sprite needs independent uniforms until Pixi
// flushes the frame. The programs and filters are reused on the next frame.
type Pool = {
  frame: number;
  next: Counts;
  counts: Counts;
  filters: Record<Effect, LocalFilter[]>;
};

const pools = new WeakMap<Scene, Pool>();
const emptyCounts = (): Counts => ({ title: 0, aura: 0, bolt: 0 });

export function shaderStats(r: Scene): Counts {
  return { ...(pools.get(r)?.counts ?? emptyCounts()) };
}

function acquire(r: Scene, kind: Effect): LocalFilter {
  let pool = pools.get(r);
  if (!pool) {
    pool = {
      frame: r.frame,
      counts: emptyCounts(),
      next: emptyCounts(),
      filters: { title: [], aura: [], bolt: [] },
    };
    pools.set(r, pool);
  } else if (pool.frame !== r.frame) {
    pool.frame = r.frame;
    pool.next.aura = pool.next.bolt = pool.next.title = 0;
  }
  const index = pool.next[kind]++;
  const filter = (pool.filters[kind][index] ??= new LocalFilter(kind, pool.counts));
  filter.params.uTurn = r.sideways ? 1 : 0;
  return filter;
}

export function titleShimmer(r: Scene, seconds: number): Filter | undefined {
  if (!r.gpu) return;
  const fx = acquire(r, 'title');
  fx.params.uTime = (seconds % 4.8) * 0.64 - 0.21;
  return fx;
}

export function drawAura(
  r: Scene,
  x: number,
  y: number,
  diameter: number,
  seconds: number,
  tint: number,
  strength: number,
  reverse = false,
): void {
  const radius = diameter / 2;
  if (!r.gpu || strength <= 0 || x < -radius || y < -radius || x > r.w + radius || y > r.h + radius)
    return;
  const fx = acquire(r, 'aura');
  fx.params.uTime = (seconds * 2.4) % (Math.PI * 2);
  fx.params.uFlow = reverse ? -1 : 1;
  fx.params.uStrength = strength;
  fx.params.uColor[0] = ((tint >> 16) & 255) / 255;
  fx.params.uColor[1] = ((tint >> 8) & 255) / 255;
  fx.params.uColor[2] = (tint & 255) / 255;
  r.image('$white', x, y, diameter, diameter, { filter: fx });
}

export function drawBolt(r: Scene, x: number, y: number, seconds: number, strength: number): void {
  if (!r.gpu || x < -92 || x > r.w + 92 || y < 0 || y > r.h + 460) return;
  const fx = acquire(r, 'bolt');
  fx.params.uTime = seconds % 32;
  fx.params.uStrength = strength;
  r.image('$white', x, y - 230, 184, 460, { filter: fx });
}
