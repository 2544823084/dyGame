"""Reusable Blender 4.3 toy scenery. Ground is z=0, angles are radians.

Each function links one collection instance into the active collection and returns
it. The prototype meshes live outside the scene so they cast no extra shadows.
"""
from math import cos, sin, pi, tau

import bpy


def _material(color, gloss=False):
    name = "Lagoon." + color + (".gloss" if gloss else "")
    if name in bpy.data.materials:
        return bpy.data.materials[name]

    def linear(value):
        s = value / 255
        return s / 12.92 if s <= 0.04045 else ((s + .055) / 1.055) ** 2.4

    rgba = tuple(linear(v) for v in bytes.fromhex(color)) + (1.0,)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgba
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = .27 if gloss else .43
    if gloss:
        bsdf.inputs["Coat Weight"].default_value = .24
    return mat


def _place(key, x, y, scale, angle, build):
    name = "Lagoon." + key
    library = bpy.data.collections.get(name)
    if library is None:
        library = bpy.data.collections.new(name)
        build(library)
    obj = bpy.data.objects.new(name, None)
    obj.instance_type = 'COLLECTION'
    obj.instance_collection = library
    obj.location = x, y, 0
    obj.scale = (scale,) * 3
    obj.rotation_euler.z = angle
    obj.empty_display_size = .1
    bpy.context.collection.objects.link(obj)
    return obj


def _mesh(group, label, verts, faces, color, bevel=0, gloss=False):
    data = bpy.data.meshes.new(label)
    data.from_pydata(verts, [], faces)
    data.update()
    data.materials.append(_material(color, gloss))
    obj = bpy.data.objects.new(label, data)
    group.objects.link(obj)
    for poly in data.polygons:
        poly.use_smooth = True
    if bevel:
        edge = obj.modifiers.new("Rounded edges", 'BEVEL')
        edge.width = bevel
        edge.segments = 4
        edge.harden_normals = True
        obj.modifiers.new("Flat faces", 'WEIGHTED_NORMAL')
    return obj


def _layers(group, name, rows, color, bevel=0, gloss=False):
    """Join matching counterclockwise perimeters, bottom to top."""
    n = len(rows[0])
    verts = [p for ring in rows for p in ring]
    faces = [tuple(reversed(range(n))), tuple(range(len(verts) - n, len(verts)))]
    for offset in range(0, len(verts) - n, n):
        for i in range(n):
            a, b = i + offset, (i + 1) % n + offset
            faces.append((a, b, b + n, a + n))
    return _mesh(group, name, verts, faces, color, bevel, gloss)


def _circle(z, r, x=0, y=0, n=32):
    return [(x + r * cos(tau * i / n), y + r * sin(tau * i / n), z) for i in range(n)]


def _oval(group, center, radii, color, rotation=(0, 0, 0), gloss=False):
    # Linked sphere meshes keep the many petals and fruit cheap to instance.
    key = "Lagoon.oval." + color + (".gloss" if gloss else "")
    if key in bpy.data.meshes:
        obj = bpy.data.objects.new("Oval", bpy.data.meshes[key])
        group.objects.link(obj)
    else:
        angles = [pi * (i / 18 - .5) for i in range(1, 18)]
        rows = [_circle(sin(a), cos(a)) for a in angles]
        obj = _layers(group, key, rows, color, gloss=gloss)
    obj.location = center
    obj.rotation_euler = rotation
    obj.scale = radii
    return obj


def _slab(group, outline, bottom, top, color, bevel, gloss=False):
    rows = [[(x, y, z) for x, y in outline] for z in (bottom, top)]
    return _layers(group, "Moulding", rows, color, bevel, gloss)


def _box(group, x, y, w, h, bottom, top, color, bevel):
    outline = [(x + i*w/2, y + j*h/2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return _slab(group, outline, bottom, top, color, bevel, True)


def _leaf(group, base, angle, length, half_width, rise, arch, color, palm=False):
    # A closed, arched leaf with a raised midrib and paired cuts in the blades.
    rows = []
    for i in range(33):
        u = i / 32
        width = half_width * (.022 + sin(pi * u) ** .7)
        if palm and i in (12, 19, 25):
            width *= .50
        z = rise * u + 4 * arch * u * (1 - u)
        dx = length * u
        rows.append([
            (dx - .18 * width * abs(y), width * y, z + width * h)
            for y, h in ((0, -.1), (.72, -.26), (1, -.25), (.97, -.09),
                         (.42, .11), (0, .29), (-.42, .11), (-.97, -.09),
                         (-1, -.25), (-.72, -.26))
        ])
    obj = _layers(group, "Frond", rows, color)
    obj.location = base
    obj.rotation_euler.z = angle
    if palm:
        # The ridge follows the blade arc so the highlight reads from overhead.
        ridge = []
        for i in range(22):
            u = (2 + i) / 32
            width = half_width * (.022 + sin(pi * u) ** .7)
            z = rise * u + 4 * arch * u * (1 - u) + width * .25
            r = .052 * (1 - u)
            ridge.append([(length * u, r * cos(i * tau / 6), z + r * sin(i * tau / 6))
                          for i in range(6)])
        vein = _layers(group, "Midrib", ridge, 'C6EB5F')
        vein.location = base
        vein.rotation_euler.z = angle


def _palm(group):
    # A gently leaning, segmented trunk with flared growth rings.
    for n in range(9):
        z = n * .425
        x = .54 * (n / 9) ** 2
        r = .41 - .017 * n
        rows = [_circle(z - .05, r * .82, x),
                _circle(z + .36, r, x + .07),
                _circle(z + .44, r * .94, x + .075)]
        _layers(group, "Palm bark", rows, 'C97C40' if n % 2 else 'DA9050', .04)
    for i in range(8):
        a = i * tau / 8 + .15
        _leaf(group, (.53, 0, 3.77), a, 2.68 - .22 * (i % 2), .62,
              -.68 + .47 * sin(a * 3), .91, ('159B67', '24BD61')[i % 2], True)
    for i in range(5):
        _leaf(group, (.53, 0, 3.92), i * tau / 5 + .49, 1.94, .55,
              .16 + .3 * sin(i * 4), .84, ('8DE946', '51CC4E')[i % 2], True)
    for x, y, z in ((.08, -.36, 3.54), (.87, -.49, 3.49), (.43, -.73, 3.76)):
        _oval(group, (x, y, z), (.39, .39, .45), 'B95D21', gloss=True)


def palm(x, y, s=1, angle=0):
    return _place('Palm', x, y, s, angle, _palm)


def _tree(group, cherry):
    _layers(group, "Trunk", [_circle(-.1, .62), _circle(.28, .46),
                             _circle(1.55, .35), _circle(2, .54)], 'A35E36', .07)
    _oval(group, (0, .26, 2.23), (1.8, 1.73, 1.12), '20A254')
    for i in range(6):
        a = tau * i / 6 + .33
        pos = 1.12 * cos(a), 1.12 * sin(a) + .26, 2.29 + .18 * sin(a * 3)
        _oval(group, pos, (1.22, 1.12, 1.06), ('2BB64E', '50CA41')[i % 2], (0, 0, a))
    _oval(group, (-.14, .24, 2.82), (1.46, 1.4, .95), '72D53A')
    fruit = 'FA315D' if cherry else 'FF941E'
    for i, (x, y, z) in enumerate([(-1.44, -.57, 3.08), (.28, .64, 3.68),
                                   (1.51, -.08, 3.22), (.22, -1.65, 2.8)]):
        _oval(group, (x, y, z), (.46, .46, .44), fruit, gloss=True)
        _leaf(group, (x, y, z + .41), .46 + i * 2.94, .62, .185, .07, .09, '158444')


def tree(x, y, s=1, cherry=False):
    return _place('Cherry' if cherry else 'Orange', x, y, s, 0, lambda g: _tree(g, cherry))


def _flower(group, x, y, z, size, color):
    for i in range(5):
        angle = tau * i / 5 + .24
        dx, dy = cos(angle) * size, sin(angle) * size
        pos = x + .55 * dx, y + .49 * dy, z + .22 * dy
        _oval(group, pos, (.56 * size, .4 * size, .26 * size), color,
              (0, -.4 * sin(angle), angle))
    _oval(group, (x, y - size * .05, z + .15 * size), (size * .4,) * 3, 'FFAD12', gloss=True)


def _garden(group):
    for i in range(9):
        a = i * tau / 9 + .3
        _leaf(group, (0, 0, .09), a, 1.46 - (i % 3) * .14, .37,
              .41 + .13 * sin(a * 3), .26, ('149A69', '20BB64', '66D348')[i % 3])
    for i in range(5):
        _leaf(group, (0, 0, .1), i * tau / 5 + .12, 1, .33, 1.04, .25,
              '31BA52' if i % 2 else '99DA30')
    _flower(group, -.42, .12, 1.11, .46, 'FFFEEA')
    _flower(group, .32, -.24, .98, .56, 'FF5164')
    _flower(group, .56, .46, 1.23, .32, 'FFF7C8')


def garden(x, y, s=1, angle=0):
    return _place('Hibiscus', x, y, s, angle, _garden)


def _starfish(group):
    # Soft arms taper towards the sand.
    rows = []
    for h, scale in ((.018, .75), (.08, 1), (.15, .95), (.21, .65), (.25, .25)):
        row = []
        for i in range(70):
            a = tau * i / 70 + .13
            radius = (.31 + .395 * (.5 + .5 * cos(a * 5 - .65)) ** 2.1) * scale
            row.append((cos(a) * radius, sin(a) * radius, h))
        rows.append(row)
    _layers(group, "Seastar", rows, 'FF6441')
    for i in range(5):
        a = tau * i / 5 + .13
        for r, z, size in ((.26, .225, .056), (.45, .201, .042)):
            _oval(group, (cos(a)*r, sin(a)*r, z), (size,) * 3, 'FFBC52')


def starfish(x, y, s=1):
    return _place('Seastar', x, y, s, 0, _starfish)


def _rocks(group):
    _oval(group, (-.29, .11, .185), (.72, .55, .43), 'F7C47F', (.18, .27, .36))
    _oval(group, (.23, -.4, .08), (.32, .26, .24), 'FFE5AC', (.11, -.16, .32))
    _oval(group, (.65, .12, .1), (.41, .33, .25), 'FFD590', (.3, .32, -.72))


def rocks(x, y, s=1):
    return _place('Pebbles', x, y, s, 0, _rocks)


def _wall(group, w, h):
    _box(group, 0, 0, w * 1.09, h, .015, .4, 'AB3E20', .16)
    _box(group, 0, 0, w, h - .04, .21, 1.52, 'FF7518', .2)
    _box(group, w * .38, 0, w * .34, h - .4, .38, 1.59, 'FFD124', .13)
    _box(group, w * .53, 0, w * .06, h - .69, .88, 1.1, 'FFF8B6', .03)
    for side in (-1, 1):
        _box(group, 0, side * (h * .5 - .27), w * 1.08, .53, .15, 1.62, 'FFB112', .14)
    count = round(h - 1)
    for i in range(count):
        cy = (i - (count - 1) / 2) * (h - 1.2) / count
        pts = [(-.37, -.33), (-.13, -.33), (.14, 0), (-.13, .33), (-.37, .33), (-.1, 0)]
        _slab(group, [(x * w, y + cy) for x, y in pts], 1.49, 1.59, 'FFFDDE', .04)


def wall(x, y, width, length, side):
    return _place(f'Bumper.{width}.{length}', x, y, 1, 0 if side > 0 else pi,
                  lambda g: _wall(g, width, length))


def _pad(group):
    for z0, z1, r, color in ((-.03, .08, 1, '046484'), (.05, .145, .97, 'B9FFF7'),
                             (.11, .174, .887, '09DDD3'), (.15, .19, .766, '00AFC7')):
        _layers(group, "Plate", [_circle(z0, r, n=64), _circle(z1, r, n=64)], color, .025, True)
    for dy in (-.21, .16):
        pts = [(-.46, -.045), (0, .226), (.46, -.045),
               (.46, -.255), (0, .01), (-.46, -.255)]
        _slab(group, [(x, y + dy) for x, y in reversed(pts)], .174, .245, 'F5FFFF', .028)


def pad(x, y, radius):
    return _place('Boost', x, y, radius, 0, _pad)
