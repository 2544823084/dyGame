"""Parametric chibi Sun Wukong. No image planes, projections or linked textures."""

from math import cos, exp, pi, radians, sin

import staff
from base import ball, fur, group, linear, material, mesh, spline, stitch, sweep
from mathutils import Vector


def skull(x, y):
    return 310 * max(0.002, 1 - abs((x - 627) / 399) ** 2.3 - abs((y - 484) / 295) ** 2.3) ** (1 / 2.3)


def cheek(x, y):
    # One continuous convex face under the eyes and the muzzle.
    a = abs((x - 654) / 344) ** 2.55
    b = abs((y - 565) / 219) ** 2.55
    return (
        (max(0, 1 - a - b) * 310**2.55 + (skull(x, y) + 4) ** 2.55) ** (1 / 2.55) * 0.90
        + 7
        + 22 * exp(-(((x - 686) / 118) ** 2) - ((y - 646) / 75) ** 2)
    )


def patch(name, outline, depth, mat, middle=None, rim=1, bulge=0, steps=4, rings=12):
    """Conform a curved, rounded inlay to an analytic surface."""
    border = spline(outline, steps, True)
    n = len(border)
    mid = Vector(middle) if middle else sum(border, Vector((0, 0))) / n
    verts = []
    # Roll the perimeter back into the supporting surface.
    for i in range(rings + 2):
        f = 0.006 + 0.994 * sin(pi * 0.5 * min(i / rings, 1))
        lift = bulge * (1 - f * f) + rim * (1 - exp(-24 * (1 - f)))
        if i > rings:
            lift -= rim + 1
            f -= 0.004
        for p in border:
            x, y = mid.lerp(p, f)
            verts.append((x, y, depth(x, y) + lift))
    # An inset rear cap instead of a flat ngon across a curved front.
    for f in (0.8, 0.58, 0.3, 0.01):
        for p in border:
            x, y = mid.lerp(p, f)
            verts.append((x, y, depth(x, y) - rim - 5))
    faces = stitch(n, len(verts) // n)
    return mesh(name, verts, faces, mat)


def oval(name, cx, cy, rx, ry, depth, mat, tilt=0, **kwargs):
    path = [
        (cx + rx * cos(i * pi / 10), cy + ry * sin(i * pi / 10) + tilt * cos(i * pi / 10))
        for i in range(20)
    ]
    return patch(name, path, depth, mat, (cx, cy), steps=3, **kwargs)


def iris_material():
    mat = material('Firelit amber', '572309', 0.34, glow=0.16)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    coord = nodes.new('ShaderNodeTexCoord')
    axis = nodes.new('ShaderNodeSeparateXYZ')
    ramp = nodes.new('ShaderNodeValToRGB')
    coord.location, axis.location, ramp.location = (-870, 0), (-650, 0), (-440, 0)
    links.new(coord.outputs['Generated'], axis.inputs[0])
    links.new(axis.outputs['Z'], ramp.inputs[0])
    ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1])
    ramp.color_ramp.elements[0].color = linear('843108')
    for t, col in [
        (0.05, 'ff970d'),
        (0.13, 'ffac08'),
        (0.24, 'c25b0b'),
        (0.38, '612404'),
        (0.59, '301512'),
        (1, '221318'),
    ]:
        ramp.color_ramp.elements.new(t).color = linear(col)
    bs = nodes['Principled BSDF'].inputs
    bs['Specular IOR Level'].default_value = 0.06
    for socket in ('Base Color', 'Emission Color'):
        links.new(ramp.outputs['Color'], bs[socket])
    return mat


def expression():
    cream = material('Peach down', 'ffc598', 0.8, texture='fuzz')
    mask = [
        (666, 489),
        (703, 453),
        (769, 416),
        (826, 404),
        (882, 412),
        (923, 447),
        (939, 504),
        (937, 571),
        (950, 602),
        (960, 644),
        (948, 685),
        (901, 727),
        (840, 751),
        (745, 774),
        (655, 781),
        (555, 774),
        (472, 753),
        (405, 716),
        (376, 666),
        (378, 624),
        (389, 594),
        (369, 547),
        (371, 495),
        (398, 441),
        (441, 419),
        (502, 410),
        (563, 421),
        (627, 451),
    ]
    face = patch(
        'Peach heart • cheek and muzzle', mask, cheek, cream, (660, 624), rim=10, bulge=0, rings=38
    )
    fur(face, 1.9, 0.065, (0, 1, 0.05))
    white = material('Ivory', 'fff7f2', 0.42, glow=0.16)
    glint = material('Catchlight', 'fffdfa', 0.17, glow=1.8)
    dark = material('Espresso eye rim', '321317', 0.59)
    pupil = material('Brown velvet pupil', '261316', 0.44)
    pupil.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.045
    amber = iris_material()
    brow = material('Cinnamon', '622304', 0.68, texture='fuzz')
    blush = material('Guava blush', 'f36551', 0.82, texture='fuzz')
    blush_light = material('Blush fleck', 'ffb697', 0.75, glow=0.20)
    for s in (-1, 1):
        left = s < 0
        x, y, w, h = (528, 565, 84, 79) if left else (808, 554, 77, 77)
        ix, iy, iw, ih = (539, 565, 70, 77) if left else (799, 554, 66, 74)

        def socket(a, b):
            return cheek(a, b) + 10

        def lens(a, b, x=x, y=y, w=w, h=h):
            return socket(a, b) + 6 + 27 * (1 - ((a - x) / w) ** 2 - ((b - y) / h) ** 2)

        def iris(a, b, ix=ix, iy=iy, iw=iw, ih=ih):
            return lens(a, b) + 4 + 5 * (1 - ((a - ix) / iw) ** 2 - ((b - iy) / ih) ** 2)

        oval('Lash line', x, y - 4, w + 6, h + 7, socket, dark, rim=2, bulge=27)
        oval('Eye white', x, y + 1, w, h, lens, white, rim=1.5)
        oval('Amber limbus', ix, iy, iw + 2, ih + 2, lambda a, b: lens(a, b) + 2, dark, rim=1, bulge=5)
        oval('Honey iris', ix, iy, iw, ih, iris, amber, rim=0.8)
        oval('Pupil', ix, iy - 17, iw * 0.86, ih * 0.76, lambda a, b: iris(a, b) + 1.2, pupil, rim=0.8)
        for dx, dy, r in ((-23, -31, 18.5), (31, 23, 8.5)):
            dot = oval(
                'Softbox reflection',
                ix + dx,
                iy + dy,
                r,
                r,
                lambda a, b: iris(a, b) + 3.4,
                glint,
                rim=0.8,
                bulge=1.5,
                rings=6,
            )
            dot.visible_shadow = False
        # Tilt the inner tips down and round the outside of each brow.
        path = (
            [(468, 439), (494, 422), (527, 427), (573, 452), (605, 486), (570, 479), (528, 460), (491, 450)]
            if left
            else [(738, 474), (777, 432), (814, 414), (836, 415), (852, 428), (821, 439), (779, 464)]
        )
        ridge = patch('Impish arch', path, lambda a, b: cheek(a, b) + 15, brow, rim=4, bulge=8, steps=6)
        fur(ridge, 4, 0.45, (s, -0.45, 0.1))
        bx, by = (450, 660) if left else (899, 641)
        oval(
            'Rosy cheek',
            bx,
            by,
            44 if left else 37,
            29,
            lambda a, b: cheek(a, b) + 11,
            blush,
            tilt=-6,
            rim=1.8,
        )
        for delta in (-11, 11):
            oval(
                'Freckle',
                bx + delta,
                by - 2,
                6,
                9,
                lambda a, b: cheek(a, b) + 13.4,
                blush_light,
                tilt=-5,
                rim=0.65,
                rings=5,
            )
    cocoa = material('Cocoa nose', '5e281a', 0.43, texture='leather')
    nose = [(659, 594), (667, 585), (687, 582), (707, 586), (716, 595), (709, 607), (688, 616), (667, 608)]
    patch('Button nose', nose, lambda x, y: cheek(x, y) + 12, cocoa, rim=4, bulge=14)
    berry = material('Smile outline', '42121a', 0.72)
    plum = material('Inside smile', '741e28', 0.7)
    rose = material('Tongue', 'fc6970', 0.63)
    mouth = [
        (619, 639),
        (639, 639),
        (686, 635),
        (735, 628),
        (757, 624),
        (757, 650),
        (747, 684),
        (725, 713),
        (696, 724),
        (667, 718),
        (642, 694),
        (628, 667),
    ]

    def lip(x, y):
        return cheek(x, y) + 12

    patch('Smile', mouth, lip, berry, rim=1.7)
    patch(
        'Mouth',
        [(625, 645), (688, 640), (751, 632), (744, 674), (717, 709), (682, 714), (650, 696)],
        lambda a, b: lip(a, b) + 2,
        plum,
        rim=1,
    )
    patch(
        'Little tongue',
        [(647, 684), (667, 673), (696, 674), (717, 679), (735, 694), (717, 712), (693, 719), (668, 710)],
        lambda a, b: lip(a, b) + 3.5,
        rose,
        rim=1.4,
        bulge=3,
    )
    patch(
        'Toothy grin',
        [(633, 645), (683, 640), (746, 632), (731, 649), (688, 657), (653, 656)],
        lambda a, b: lip(a, b) + 4.5,
        white,
        rim=1,
        bulge=2,
    )
    sweep('Dimple', [(688, 613, lip(688, 613), 1.5), (690, 635, lip(690, 635), 1)], cocoa)


def build():
    group('Head', (627, 695, 0))
    ginger = material('Golden ginger', 'ce600d', 0.73, texture='fuzz')
    fur(
        ball('Head coat', (627, 484, 0), (399, 295, 310), ginger, power=2 / 2.3, segments=100, rings=72),
        21,
        0.225,
        (0, 1, 0),
    )
    expression()
    honey = material('Crown • apricot', 'ec8703', 0.67, texture='fuzz')
    copper = material('Crown • burnt orange', 'c44500', 0.67, texture='fuzz')
    gold = material('Gold • 如意', 'ffb72d', 0.42, 0.65, texture='metal')
    ears(ginger)
    mane(ginger, honey, copper)
    circlet(gold)
    limbs(gold, ginger)
    staff.build()


def ears(ginger):
    pink = material('Inner ear', 'f58a72', 0.8, texture='fuzz')
    for s, cx, cy in [(-1, 264, 574), (1, 998, 550)]:
        # A plush rolled rim with a recessed, concave shell.
        profile = [
            (0.01, -60),
            (0.52, -51),
            (0.9, -8),
            (1, 40),
            (0.98, 96),
            (0.88, 140),
            (0.74, 154),
            (0.72, 152),
            (0.66, 135),
            (0.52, 130),
            (0.34, 95),
            (0.01, 88),
        ]
        n = 60
        verts = [
            (cx + 136 * r * cos(a), cy + 138 * r * sin(a), d + 25 - 18 * s * r * cos(a))
            for r, d in profile
            for a in [j * 2 * pi / n for j in range(n)]
        ]
        ear = mesh('Round auricle', verts, stitch(n, len(profile)), ginger, sub=2)
        ear.data.materials.append(pink)
        for poly in ear.data.polygons:
            if poly.index >= n * 8:
                poly.material_index = 1
        fur(ear, 13, 0.32, (s * 0.33, 0.9, 0))


def mane(ginger, honey, copper):
    def lock(name, sections, mat, comb):
        # Each section specifies the two edges in silhouette and the depth
        # ellipse independently, allowing pointed locks with a curved spine.
        n = 28
        verts = []
        for x1, y1, x2, y2, d, r in sections:
            for i in range(n):
                t = i * 2 * pi / n
                verts.append(
                    ((x1 + x2 + (x2 - x1) * cos(t)) / 2, (y1 + y2 + (y2 - y1) * cos(t)) / 2, d + r * sin(t))
                )
        obj = mesh(name, verts, stitch(n, len(sections)), mat, sub=2)
        fur(obj, 25 if name.startswith('Crown') else 15, 0.28, comb)

    # Work from the buried base to the tip. Bend the exposed left lip back
    # over the forehead; the centre plume is a copper crest, not a fringe.
    lock(
        'Crown • middle',
        [
            (503, 340, 794, 327, -28, 122),
            (518, 247, 767, 229, -14, 181),
            (536, 185, 769, 163, -2, 167),
            (549, 125, 736, 88, 5, 149),
            (544, 86, 667, 37, 22, 103),
            (531, 66, 599, 26, 29, 62),
            (514, 55, 542, 40, 38, 24),
            (507, 53, 508, 52, 41, 1),
        ],
        copper,
        (-0.43, -1, 0.18),
    )
    lock(
        'Crown • left wave',
        [
            (410, 352, 651, 318, -22, 124),
            (373, 263, 602, 219, -23, 151),
            (338, 170, 559, 143, -30, 120),
            (341, 129, 486, 115, -32, 76),
            (354, 100, 402, 116, -36, 36),
            (364, 82, 366, 84, -40, 1),
        ],
        honey,
        (-0.7, -1, 0.12),
    )
    lock(
        'Crown • right wave',
        [
            (633, 341, 884, 341, 0, 126),
            (678, 245, 865, 257, 21, 176),
            (702, 164, 870, 212, 28, 148),
            (761, 117, 879, 174, 38, 104),
            (820, 104, 894, 149, 41, 70),
            (906, 119, 920, 145, 42, 27),
            (938, 146, 937, 148, 42, 1),
        ],
        honey,
        (0.68, -1, 0),
    )
    # Two overlapping forelocks rising just above the gold band. The split
    # between them leaves the red-orange crest visible in a small V.
    auburn = material('Crown • fringe', 'b85204', 0.74, texture='fuzz')
    lock(
        'Brow • left',
        [
            (291, 434, 714, 430, 117, 105),
            (279, 353, 739, 377, 157, 124),
            (328, 273, 735, 311, 158, 126),
            (421, 215, 710, 224, 150, 96),
            (519, 173, 620, 174, 138, 53),
            (552, 180, 563, 179, 123, 25),
        ],
        auburn,
        (-1, -0.3, 0),
    )
    lock(
        'Brow • right',
        [
            (644, 418, 980, 414, 112, 95),
            (652, 330, 979, 335, 132, 125),
            (677, 242, 921, 256, 139, 102),
            (775, 213, 871, 212, 130, 66),
            (819, 218, 836, 217, 110, 31),
        ],
        auburn,
        (1, -0.24, 0),
    )
    side = material('Warm sideburns', 'e5750a', 0.67, texture='fuzz')
    lock(
        'Temple flame',
        [
            (359, 403, 474, 286, -26, 104),
            (263, 317, 409, 229, -20, 104),
            (241, 261, 331, 237, -15, 66),
            (249, 221, 278, 235, -2, 30),
            (257, 206, 258, 207, 0, 1),
        ],
        side,
        (-0.67, -1, 0),
    )
    for s in (-1, 1):

        def both(name, data, tint, comb, s=s):
            lock(
                name,
                [(627 + s * a, y, 627 + s * b, v, d, r) for a, y, b, v, d, r in data],
                tint,
                (s * comb[0], *comb[1:]),
            )

        both(
            'Sideburn • sweep',
            [
                (241, 416, 290, 452, 96, 66),
                (244, 542, 290, 516, 178, 77),
                (270, 622, 308, 572, 198, 47),
                (359, 624, 360, 623, 184, 2),
            ],
            side,
            (0.58, 1, 0),
        )
        both(
            'Sideburn • cheek',
            [
                (232, 531, 300, 528, 119, 63),
                (221, 632, 302, 615, 168, 75),
                (239, 695, 292, 665, 153, 54),
                (317, 688, 318, 686, 139, 2),
            ],
            ginger,
            (0.86, 0.73, 0),
        )
        both(
            'Sideburn • lower',
            [
                (177, 611, 277, 620, 99, 72),
                (165, 722, 284, 669, 106, 68),
                (202, 752, 238, 714, 100, 40),
                (255, 747, 256, 746, 101, 1),
            ],
            ginger,
            (0.62, 1, 0),
        )


def circlet(gold):
    ruby = material('Pomegranate cabochon', 'bd002a', 0.21, 0.23, glow=0.09)
    ruby.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 0.38
    # Fitted half-ellipse behind the ears and two continuous growing scrolls.
    back = [
        (627 + 383 * cos(i * pi / 24), 395 - 12 * cos(i * pi / 24), -317 * sin(i * pi / 24), 24)
        for i in range(25)
    ]
    sweep('Circlet • nape', back, gold, sides=28)
    for s in (-1, 1):
        pts = []
        for i in range(14):
            angle = pi * 0.5 * (1 - i / 13) + (0.226 + s * 0.102) * (i / 13)
            x = 627 + s * 396 * sin(angle)
            f = i / 13
            y = 395 - (x - 627) * 0.029 - 31 * sin(pi * f) ** 1.5 - 21 * (f * f * (3 - 2 * f))
            x = 627 + (x - 627) * (1 - 0.033 * (1 - f) ** 3)
            d = 310 * cos(angle) + (3 + s * 7) * (i / 13) ** 4
            pts.append((x, y, d, 24))
        arc = [
            (74, 377, 22),
            (113, 355, 22),
            (129, 314, 21.5),
            (105, 283, 21),
            (63, 280, 20),
            (36, 304, 19),
            (36, 332, 17),
            (55, 348, 15),
            (78, 345, 13),
            (85, 329, 11),
            (79, 319, 10),
            (69, 318, 7),
            (64, 323, 2),
        ]
        pts = pts[:-1] + [(667 + s * dx, y - s * 2, 303 + 0.07 * (374 - y), r) for dx, y, r in arc]
        sweep('Golden fillet • scroll', pts, gold, sides=28, steps=5)
        ball('Scroll bud', pts[-2][:3], (8, 8, 8), gold)
    ball('Jewel setting', (667, 354, 303), (40, 41, 26), gold)
    ball('Ruby', (667, 354, 325), (33, 34, 20), ruby)


def limbs(gold, ginger):
    group('Tail', (586, 983, -139))
    path = [
        (612, 992, -126, 33),
        (498, 1010, -214, 49),
        (363, 1039, -201, 58),
        (192, 1034, -168, 64),
        (137, 936, -124, 61),
        (142, 842, -82, 60),
        (168, 802, -55, 57),
        (204, 791, -36, 41),
        (227, 805, -26, 25),
        (234, 822, -17, 13),
        (231, 838, -14, 0.5),
    ]
    fur(sweep('Cloud curl', path, ginger, sides=44, steps=8), 18, 0.33, (1, -0.3, 0))
    cloth = material('Sleeve wool', '302022', 0.77, texture='cloth')
    hand = material('Velvet mitt', 'ffbf8c', 0.68, texture='fuzz')
    for s, axis, hand_center in [
        (-1, (454, 844, 38), staff.GRIP),
        (1, (804, 851, 47), (912, 764, 289)),
    ]:
        start, end = Vector(axis), Vector(hand_center)
        group('Arm.L' if s < 0 else 'Arm.R', axis)
        sleeve = [
            (*start.lerp(end, t), r)
            for t, r in ((-0.16, 48), (0.09, 78), (0.36, 85), (0.7, 74), (0.85, 58))
        ]
        sweep('Wool sleeve', sleeve, cloth, sides=36)
        cuff = [
            (*start.lerp(end, t), r)
            for t, r in ((0.6, 62), (0.63, 77), (0.66, 82), (0.75, 81), (0.8, 68), (0.81, 50))
        ]
        sweep('Brushed cuff', cuff, gold, sides=36)
        group('Fist.L' if s < 0 else 'Fist.R', hand_center)

        if s < 0:
            staff.gripping_hand(hand)
            continue

        def local(x, y, d, s=s, end=end):
            a = radians(-21 if s == 1 else 14)
            return end + Vector((x * cos(a) - y * sin(a), x * sin(a) + y * cos(a), d))

        palm = ball('Plump palm', local(0, 0, -1), (65, 69, 47), hand, power=0.86)
        fur(palm, 1.9, 0.3)
        for j in range(3):
            y = (j - 1) * 37
            w = [48, 52, 43][j]
            finger = ball(
                'Curled finger',
                (0, 0, 0),
                (w, 25, 31),
                hand,
                power=0.81,
                deform=lambda x, v, d, s=s, y=y, j=j: local(x + 10 * s, v + y, d + [37, 42, 39][j]),
            )
            fur(finger, 1.6, 0.23)
        thumb = ball('Thumb', local(-49 * s, -23, 49), (29, 34, 32), hand, power=0.94)
        fur(thumb, 1.9, 0.26)
