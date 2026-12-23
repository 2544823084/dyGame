import { Filter } from '@pixi/core';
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

// Keep the title shimmer inside the outline of the lettering.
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

// Opaque edges and a white highlight keep the trails visible across sand,
// water and grass. Output is premultiplied for Pixi's normal blend mode.
const aura = `
#define FENGSHEN_AURA 1
varying mediump vec2 vLocal;
uniform float uTime;
uniform float uFlow;
uniform float uStrength;
uniform vec3 uColor;
void main() {
    vec2 p = 2.0*vLocal - 1.0;
    float radius = length(p);
    float angle = atan(p.y, p.x + 0.0001);
    float turn = uTime * uFlow;
    float a = angle - turn;
    float b = angle + 2.0*turn;
    float stroke = max(0.0, cos(2.0*a));
    float tip = max(0.0, cos(3.0*b));
    float d1 = abs(radius - 0.56 + 0.035*sin(2.0*a)) - 0.071*stroke;
    float d2 = abs(radius - 0.72 + 0.05*cos(3.0*b)) - 0.036*tip;
    float d = min(d1 + 0.018, d2 + 0.014);
    float alpha = (1.0 - smoothstep(-0.01, 0.012, d)) * clamp(uStrength, 0.0, 1.0);
    vec3 rim = mix(uColor*0.62, uColor, 1.0-smoothstep(-0.01,0.0,d));
    vec3 fill = mix(rim, vec3(1.0,1.0,0.95), 1.0-smoothstep(-0.04,-0.02,d));
    gl_FragColor = vec4(fill*alpha, alpha);
}
`;

// A jagged, forked bolt ends exactly on the marked patch of ground.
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
void main() {
    float y = vLocal.y;
    float x = vLocal.x - 0.5;
    float path = (0.58*crack(y*7.0) + 0.13*crack(y*15.0))*sin(y*3.14159265);
    float trunk = x - path;
    float offshoot = trunk - max(y-0.30, 0.0) * (0.65 + 0.33*crack(y*16.0));
    float fork = trunk + max(y-0.58, 0.0) * (0.98 + 0.47*crack(y*16.0));
    float sides = min(abs(offshoot)+max(y-0.76,0.0), abs(fork)+max(y-0.91,0.0));
    float distance = min(abs(trunk)-0.036*(1.0-y), sides+0.004);
    float fade = smoothstep(0.0,0.14,y)*(1.0-smoothstep(0.97,1.0,y));
    float alpha = (1.0-smoothstep(0.024,0.045,distance))*fade*clamp(uStrength,0.0,1.0);
    vec3 beam = mix(vec3(1.0,1.0,0.77),vec3(0.55,0.21,0.96),smoothstep(0.0,0.02,distance));
    gl_FragColor = vec4(beam*alpha,alpha);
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
