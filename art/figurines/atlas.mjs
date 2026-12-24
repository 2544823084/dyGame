// Run sprites.py in Blender first, then:
// node art/figurines/atlas.mjs /path/to/deliverables /tmp/sprites assets
// Only the two PNG pages ship. No runtime filters or image processing.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const [models, bakes, out] = process.argv.slice(2);
if (!out) throw Error('Expected model directory, sprite directory, output directory');
const heroes = ['Wukong','Nezha','YangJian','Leizhenzi','JiangZiya','Daji','AoBing','TuXingsun'];

async function sprite(path) {
  const image = await loadImage(await readFile(path));
  const { width: w, height: h } = image;
  const ctx = createCanvas(w, h).getContext('2d');
  ctx.drawImage(image, 0, 0);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  let left = w, top = h, right = 0, bottom = 0, sole = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = rgba[(y * w + x) * 4 + 3];
    if (!a) continue;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + 1);
    bottom = Math.max(bottom, y + 1);
    // Exclude the staff, tails and fans from the foot alignment.
    if (x > .37 * w && x < .67 * w && a >= 64) sole = Math.max(sole, y + 1);
  }
  assert.ok(left > 0 && top > 0 && right < w && bottom < h && right > left, 'Empty or clipped ' + path);
  return { image, w, h, left, top, right, bottom, sole };
}

function draw(ctx, s, x, y, scale, cx, cy, flip = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -scale : scale, scale);
  ctx.drawImage(s.image, -cx, -cy);
  ctx.restore();
}

function lobby(ctx, s, i, slot) {
  // Align to the boots at the same height as the lobby stage. Wukong's
  // centre line is slightly off-axis to leave room for the staff.
  const cx = s.w * (i ? .5 : 645 / 1254);
  const scale = Math.min(351 / (s.sole - s.top), 186 / (cx - s.left), 186 / (s.right - cx));
  draw(ctx, s, slot * 384 + 192, 366, scale, cx, s.sole);
}

function head(ctx, s, i, slot, y) {
  // Match the chin and pivot across both angles. Leave space below the
  // jaw for the longer beard and Daji's trailing hair.
  const ratio = [.76, .76, .79, .81, .72, .735, .75, .79][i];
  draw(ctx, s, 1024 + slot * 256 + 128, y + 213, ratio, .5 * s.w, .765 * s.h);
}

function part(ctx, s, x, y, w, h, flip = false) {
  const ratio = Math.min(w / (s.right - s.left), h / (s.bottom - s.top));
  draw(ctx, s, x, y, ratio, (s.left + s.right) / 2, (s.top + s.bottom) / 2, flip);
}

// Filter only fully opaque texels. Centre the colour window on the local
// median, so single-sample fireflies don't survive as white specks on hair.
// Using the range of the local cluster keeps contours and small eye glints.
function finish(ctx) {
  const pixels = ctx.getImageData(0, 0, 2048, 1024);
  const src = pixels.data.slice(), dst = pixels.data;
  const offsets = [-8196, -8192, -8188, -4, 0, 4, 8188, 8192, 8196];
  const window = new Uint8Array(9);
  for (let p = 0; p < src.length; p += 4) {
    const a = src[p + 3];
    if (!a) continue;
    const lobby = p < 384 * 2048 * 4, step = lobby ? 2 : 4;
    for (let c = 0; c < 3; c++) {
      const k = p + c;
      let value = src[k];
      if (!lobby && a === 255) {
        for (let j = 0; j < 9; j++) {
          const d = offsets[j];
          window[j] = src[p + d + 3] === 255 ? src[k + d] : value;
        }
        window.sort();
        const median = window[4];
        const edge = Math.min(1, (window[7] - window[1]) / 88);
        const weight = .13 + .7 * edge;
        value = value * weight + (1 - weight) * (window[2] + window[3] + median + window[5] + window[6]) / 5;
      }
      dst[k] = Math.round(value / step) * step;
    }
  }
  ctx.putImageData(pixels, 0, 0);
}

async function page(name, first) {
  const canvas = createCanvas(2048, 1024);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const accessories = await sprite(join(bakes, name + '-parts.png'));
  assert.equal(accessories.w, 1024);
  assert.equal(accessories.h, 256);
  for (let slot = 0; slot < 4; slot++) {
    const i = first + slot, hero = heroes[i], x = slot * 256;
    const dir = i ? join(models, '神将公仔模型', hero) : join(models, 'Wukong-v2');
    const source = key => sprite(join(bakes, hero + '-' + key + '.png'));
    lobby(ctx, await sprite(join(dir, 'selection.png')), i, slot);
    head(ctx, await source('face'), i, slot, 384);
    head(ctx, await source('attack'), i, slot, 640);
    ctx.drawImage(accessories.image, x, 0, 256, 128, x, 640, 256, 128);
    ctx.drawImage(accessories.image, x + 128, 200, 112, 48, x + 128, 840, 112, 48);
    part(ctx, await source('body'), x + 58, 832, 104, 98);
    part(ctx, await source('boot'), x + 156, 805, 53, 57);
    part(ctx, await source('fist'), x + 216, 804, 46, 47, hero !== 'Daji');
  }
  finish(ctx);
  const png = canvas.toBuffer('image/png');
  console.log(name, png.length, 'bytes');
  return png;
}

const first = await page('heroes', 0), second = await page('legends', 4);
await mkdir(out, { recursive: true });
await writeFile(join(out, 'heroes.png'), first);
await writeFile(join(out, 'legends.png'), second);
