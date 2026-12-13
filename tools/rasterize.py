#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
把 scene-render.js 输出的绘制图元光栅化为 PNG。
  python tools/rasterize.py [name ...]

支持：多边形填充/描边、线性/径向渐变、路径裁剪、文字（对齐/基线/字号）。
"""
import json
import os
import sys
import math
from PIL import Image, ImageDraw, ImageFont

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRAMES = os.path.join(ROOT, 'tools', 'frames')
OUT = os.path.join(ROOT, 'tools', 'shots')

BOLD_FONTS = [r'C:\Windows\Fonts\msyhbd.ttc', r'C:\Windows\Fonts\simhei.ttf']
REG_FONTS = [r'C:\Windows\Fonts\msyh.ttc', r'C:\Windows\Fonts\simhei.ttf',
             r'C:\Windows\Fonts\Deng.ttf', r'C:\Windows\Fonts\simsun.ttc']

_font_cache = {}


def get_font(size, bold=False):
    size = max(5, int(round(size)))
    key = (size, bold)
    if key in _font_cache:
        return _font_cache[key]
    cands = (BOLD_FONTS if bold else REG_FONTS) + REG_FONTS
    path = next((c for c in cands if os.path.exists(c)), None)
    font = None
    if path:
        try:
            if path.lower().endswith('.ttc'):
                font = ImageFont.truetype(path, size, index=0)
            else:
                font = ImageFont.truetype(path, size)
        except Exception:
            font = None
    if font is None:
        font = ImageFont.load_default()
    _font_cache[key] = font
    return font


def img_color(c, alpha=1.0):
    if c is None:
        return None
    r, g, b = c[0], c[1], c[2]
    a = c[3] if len(c) > 3 else 1.0
    return (int(max(0, min(255, r))), int(max(0, min(255, g))), int(max(0, min(255, b))),
            int(max(0, min(255, round(a * alpha * 255)))))


def transform_pts(pts, m):
    a, b, c, d, e, f = m['a'], m['b'], m['c'], m['d'], m['e'], m['f']
    return [(a * x + c * y + e, b * x + d * y + f) for (x, y) in pts]


def stop_color(stops, t):
    if not stops:
        return (128, 128, 128, 255)
    stops = sorted(stops, key=lambda s: s[0])
    if t <= stops[0][0]:
        return img_color(stops[0][1])
    if t >= stops[-1][0]:
        return img_color(stops[-1][1])
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]
        p1, c1 = stops[i + 1]
        if p0 <= t <= p1:
            k = 0 if p1 <= p0 else (t - p0) / (p1 - p0)
            a0 = c0[3] if len(c0) > 3 else 1.0
            a1 = c1[3] if len(c1) > 3 else 1.0
            return (int(c0[0] + (c1[0] - c0[0]) * k),
                    int(c0[1] + (c1[1] - c0[1]) * k),
                    int(c0[2] + (c1[2] - c0[2]) * k),
                    int(round((a0 + (a1 - a0) * k) * 255)))
    return img_color(stops[-1][1])


def gradient_fill(size, style, alpha, origin):
    """在 bbox 尺寸的图上生成渐变（考虑 origin 偏移以匹配设备坐标）"""
    w, h = max(1, int(size[0])), max(1, int(size[1]))
    ox, oy = origin
    out = Image.new('RGBA', (w, h))
    px = out.load()
    m = style.get('m') or {'a': 1, 'b': 0, 'c': 0, 'd': 1, 'e': 0, 'f': 0}
    stops = style['stops']

    if style['kind'] == 'linear':
        p0 = transform_pts([(style['x0'], style['y0'])], m)[0]
        p1 = transform_pts([(style['x1'], style['y1'])], m)[0]
        dx, dy = p1[0] - p0[0], p1[1] - p0[1]
        den = dx * dx + dy * dy
        cache = {}
        for y in range(h):
            gy = y + oy
            for x in range(w):
                if den <= 1e-6:
                    t = 0.0
                else:
                    t = ((x + ox - p0[0]) * dx + (gy - p0[1]) * dy) / den
                    t = 0.0 if t < 0 else (1.0 if t > 1 else t)
                key = int(t * 512)
                if key not in cache:
                    cache[key] = stop_color(stops, key / 512.0)
                px[x, y] = cache[key]
    else:
        c0 = transform_pts([(style['x0'], style['y0'])], m)[0]
        c1 = transform_pts([(style['x1'], style['y1'])], m)[0]
        r0 = style['r0']
        r1 = style['r1']
        cache = {}
        for y in range(h):
            gy = y + oy
            for x in range(w):
                gx = x + ox
                d0 = math.hypot(gx - c0[0], gy - c0[1])
                if abs(r1 - r0) < 1e-6:
                    t = 0.0 if d0 <= r0 else 1.0
                else:
                    t = (d0 - r0) / (r1 - r0)
                    t = 0.0 if t < 0 else (1.0 if t > 1 else t)
                key = int(t * 512)
                if key not in cache:
                    cache[key] = stop_color(stops, key / 512.0)
                px[x, y] = cache[key]

    if alpha < 1.0:
        out.putalpha(out.split()[3].point(lambda v: int(v * alpha)))
    return out


def bbox_of(sub):
    xs, ys = [], []
    for s in sub:
        for (x, y) in s['pts']:
            xs.append(x)
            ys.append(y)
    if not xs:
        return None
    return (min(xs), min(ys), max(xs), max(ys))


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.img = Image.new('RGBA', (w, h), (11, 9, 19, 255))
        self.mask = None   # 当前裁剪区 (L)
        self.stack = []

    def save(self):
        self.stack.append(self.mask)

    def restore(self):
        self.mask = self.stack.pop() if self.stack else None

    def push_clip(self, sub):
        m = Image.new('L', (self.w, self.h), 0)
        d = ImageDraw.Draw(m)
        for s in sub:
            if len(s['pts']) >= 3:
                d.polygon(s['pts'], fill=255)
        if self.mask is None:
            self.mask = m
        else:
            from PIL import ImageChops
            self.mask = ImageChops.multiply(self.mask, m)

    def composite(self, layer):
        if self.mask is None:
            self.img.alpha_composite(layer)
        else:
            a = layer.split()[3]
            from PIL import ImageChops
            layer.putalpha(ImageChops.multiply(a, self.mask))
            self.img.alpha_composite(layer)

    def draw_poly(self, op):
        sub = op.get('sub') or []
        if not sub:
            return
        fill = op.get('fill')
        stroke = op.get('stroke')
        alpha = op.get('alpha', 1.0)
        layer = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)

        if isinstance(fill, dict):
            bb = bbox_of(sub)
            if bb is None:
                return
            pad = 2
            x0 = int(math.floor(bb[0])) - pad
            y0 = int(math.floor(bb[1])) - pad
            x1 = int(math.ceil(bb[2])) + pad
            y1 = int(math.ceil(bb[3])) + pad
            w, h = max(1, x1 - x0), max(1, y1 - y0)
            if w * h > 8e6:
                return
            grad = gradient_fill((w, h), fill, alpha, (x0, y0))
            mask = Image.new('L', (w, h), 0)
            md = ImageDraw.Draw(mask)
            for s in sub:
                pts = [(x - x0, y - y0) for (x, y) in s['pts']]
                if len(pts) >= 3:
                    md.polygon(pts, fill=255)
            layer.paste(grad, (x0, y0), mask)
            ld = ImageDraw.Draw(layer)
        elif fill is not None:
            col = img_color(fill, alpha)
            if col and col[3] > 0:
                for s in sub:
                    if len(s['pts']) >= 3:
                        ld.polygon(s['pts'], fill=col)

        if stroke is not None:
            col = img_color(stroke, alpha)
            if col and col[3] > 0:
                lw = max(1, int(round(op.get('lw', 1))))
                for s in sub:
                    pts = s['pts']
                    if len(pts) >= 2:
                        if s.get('closed') and len(pts) > 2:
                            pts = list(pts) + [pts[0]]
                        ld.line(pts, fill=col, width=lw, joint='curve')

        self.composite(layer)

    def draw_text(self, op):
        m = op['m']
        pt = transform_pts([(op['x'], op['y'])], m)[0]
        sx = math.hypot(m['a'], m['b'])
        sy = math.hypot(m['c'], m['d'])
        size = op['size'] * (sx + sy) / 2.0
        if size < 4:
            return
        font = get_font(size, op.get('weight') == 'bold')
        col = img_color(op['color'], op.get('alpha', 1.0))
        if col is None or col[3] == 0:
            return
        s = op['s']
        layer = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        try:
            bb = ld.textbbox((0, 0), s, font=font)
            tw = bb[2] - bb[0]
            ascent, descent = font.getmetrics()
        except Exception:
            tw, ascent, descent = len(s) * size * 0.5, size, 0

        align = op.get('align', 'start')
        baseline = op.get('baseline', 'alphabetic')
        px = pt[0]
        if align in ('center',):
            px -= tw / 2.0
        elif align in ('right', 'end'):
            px -= tw
        py = pt[1]
        if baseline == 'middle':
            py -= (ascent + descent) / 2.0
        elif baseline == 'bottom':
            py -= (ascent + descent)
        elif baseline == 'alphabetic':
            py -= ascent
        ld.text((px, py), s, font=font, fill=col)
        self.composite(layer)


def rasterize(name):
    with open(os.path.join(FRAMES, name + '.json'), 'r', encoding='utf-8') as f:
        data = json.load(f)
    cv = Canvas(data['w'], data['h'])
    errs = 0
    for op in data['ops']:
        t = op.get('t')
        try:
            if t == 'clear':
                continue
            if t == 'save':
                cv.save()
            elif t == 'restore':
                cv.restore()
            elif t == 'clip':
                cv.push_clip(op.get('sub') or [])
            elif t == 'poly':
                cv.draw_poly(op)
            elif t == 'text':
                cv.draw_text(op)
        except Exception as e:
            errs += 1
            if errs <= 3:
                print('  ! op error', t, e)
    return cv.img


def main():
    os.makedirs(OUT, exist_ok=True)
    names = sys.argv[1:]
    if not names:
        names = sorted(f[:-5] for f in os.listdir(FRAMES) if f.endswith('.json'))
    for n in names:
        img = rasterize(n)
        out = os.path.join(OUT, n + '.png')
        img.convert('RGB').save(out)
        print('[ok]', n, '->', os.path.relpath(out, ROOT))


if __name__ == '__main__':
    main()
