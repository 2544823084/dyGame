"""Feather vanes, fur tufts, scales and creature-specific silhouettes."""

from math import cos, pi, sin

from base import ball, fur, group, linear, material, mesh, spline, stitch, sweep
from mathutils import Vector
from monkey import oval, patch

from locks import _wave

C = 627


def _lock(name, mat, path, comb, nap=15, density=0.126, sign=1):
    return _wave(name, mat, sign, [(x - C, y, d, a, b) for x, y, d, a, b in path], comb, nap, density)


def _bolt(depth, metal):
    corners = [(641, 327), (743, 316), (674, 395), (727, 396), (578, 536), (614, 439), (571, 439)]
    n = len(corners)
    rings = [(0.1, -47), (0.93, -32), (1, -8), (1, 2), (0.95, 14), (0.82, 19), (0.42, 22), (0.02, 24)]
    verts = []
    for radius, raise_by in rings:
        for a, b in corners:
            x, y = 638 + (a - 638) * radius, 410 + (b - 410) * radius
            verts.append((x, y, depth(x, y) + raise_by))
    bolt = mesh("Thunder seal", verts, stitch(n, len(rings)), metal)
    for p in bolt.data.polygons:
        p.use_smooth = False
    bevel = bolt.modifiers.new("Gilded edges", "BEVEL")
    bevel.width = 0.009
    bevel.segments = 3


def _bird(m, depth):
    cyan = m["skin"]
    purple = m["hair"]
    light = material("Feather • sky", "54e1ff", 0.66, texture="fuzz")
    blue = material("Feather • base", "6249d4", 0.65, texture="fuzz")
    grape = material("Feather • grape", "7931cf", 0.61, texture="fuzz")
    lilac = material("Feather • tip", "c862ff", 0.66, texture="fuzz")
    fur(
        ball("Crest • underdown", (C, 427, -61), (344, 245, 251), grape, 0.9, 80, 48),
        13,
        0.062,
        (0, -1, 0),
    )
    for j, path in enumerate(
        [
            [
                (596, 355, -53, 136, 193),
                (674, 263, -58, 148, 181),
                (648, 169, -11, 94, 123),
                (560, 96, 4, 40, 71),
                (520, 26, 25, 1, 1),
            ],
            [
                (726, 395, -96, 151, 133),
                (826, 332, -65, 102, 153),
                (877, 235, -49, 72, 117),
                (879, 169, -23, 26, 65),
                (847, 112, -16, 0.5, 1),
            ],
            [
                (786, 460, -30, 168, 186),
                (891, 410, -23, 115, 140),
                (966, 348, -29, 58, 70),
                (1007, 274, -25, 1, 1),
            ],
            [
                (616, 385, 59, 108, 155),
                (650, 292, 112, 101, 162),
                (570, 240, 140, 81, 142),
                (456, 198, 81, 60, 77),
                (387, 116, 51, 1, 1),
            ],
            [
                (541, 398, 50, 110, 167),
                (493, 323, 147, 82, 126),
                (406, 324, 74, 68, 106),
                (313, 301, 40, 43, 59),
                (249, 223, 30, 1, 1),
            ],
            [
                (468, 431, -18, 93, 128),
                (386, 391, -3, 68, 94),
                (306, 391, 0, 48, 73),
                (239, 331, -6, 1, 1),
            ],
        ]
    ):
        _lock(
            "Violet crest",
            purple if j != 5 else grape,
            path,
            (-1 if j not in (1, 2) else 1, -0.6),
            17,
            0.115,
        )
    for s in (-1, 1):
        for j, (y, reach) in enumerate([(392, 377), (476, 420), (553, 420), (626, 398), (682, 342)]):
            path = [
                (C + 120, y + 36, 94, 52, 52),
                (C + 208, y + 18, 67, 76, 82),
                (C + reach - 69, y + 11, 59, 45, 63),
                (C + reach, y - 39, 47, 1, 2),
            ]
            _lock("Cheek feathers", cyan if j != 1 else light, path, (1, -0.3), 11, 0.126, s)
        _lock(
            "Seafoam hairline",
            cyan,
            [
                (C + 14, 444, 221, 45, 43),
                (C + 109, 399, 202, 50, 53),
                (C + 227, 395, 140, 37, 56),
                (C + 308, 346, 107, 1, 1),
            ],
            (1, -0.41),
            12,
            0.16,
            s,
        )
    _bolt(
        lambda x, y: max(depth(x, y) + 16, 324 - 0.0016 * (y - 427) ** 2 - 0.0008 * (x - C) ** 2),
        m["gold"],
    )
    beak = material("Marigold", "ffb614", 0.44, 0.1)
    lower = material("Mandarin", "ff8b08", 0.56)
    berry = material("Beak lining", "6b1b15", 0.69)
    tongue = material("Chirp", "ff7865", 0.58)
    nostril = material("Dimple", "b85c11", 0.68)

    def lip(x, y):
        return 335 - 0.003 * (x - C) ** 2 - 0.59 * (y - 640)

    patch(
        "Lower mandible",
        [
            (548, 646),
            (576, 617),
            (677, 617),
            (706, 646),
            (695, 706),
            (654, 748),
            (616, 750),
            (564, 708),
        ],
        lip,
        lower,
        rim=12,
        bulge=15,
    )
    patch(
        "Chirp",
        [(555, 649), (699, 649), (690, 689), (647, 733), (618, 734), (575, 697)],
        lambda x, y: lip(x, y) + 19,
        berry,
        rim=4,
    )
    patch(
        "Tongue",
        [(585, 703), (607, 692), (648, 692), (672, 704), (648, 729), (622, 732)],
        lambda x, y: lip(x, y) + 25,
        tongue,
        rim=5,
        bulge=9,
    )

    def top(x, y):
        return 368 - 0.006 * (x - C) ** 2 - 0.010 * (y - 665) ** 2

    bill = [
        (546, 653),
        (568, 621),
        (613, 592),
        (644, 592),
        (686, 621),
        (708, 652),
        (670, 660),
        (628, 682),
        (587, 662),
    ]
    ball("Bill • base", (C, 633, 241), (69, 40, 72), beak)
    ball("Jaw • base", (C, 655, 218), (64, 59, 60), lower)
    patch("Sun gold bill", bill, top, beak, rim=12, bulge=8)
    for s in (-1, 1):
        oval("Bill • nare", 627 + s * 34, 624, 5, 6, lambda x, y: top(x, y) + 20, nostril)
    for s in (-1, 1):
        group("Wing." + ("R" if s > 0 else "L"), (C + 165 * s, 829, -114))
        # Three overlapping courses of pointed feathers with separate quills.
        sweep(
            "Wing bone",
            [
                (C + s * u, y, d, w)
                for u, y, d, w in [
                    (124, 842, -127, 48),
                    (256, 805, -176, 76),
                    (373, 797, -180, 93),
                    (462, 848, -189, 69),
                ]
            ],
            blue,
            36,
        )
        # Fan the long primaries out, then layer shorter coverts over the
        # quills. All tangents progress outwards even on the upper edge.
        for row, tips in enumerate(
            [
                [
                    (225, 1015),
                    (283, 1043),
                    (345, 1067),
                    (410, 1099),
                    (472, 1111),
                    (522, 1040),
                    (568, 974),
                    (590, 912),
                ],
                [(235, 951), (308, 967), (370, 987), (441, 1006), (492, 966), (545, 921), (598, 877)],
                [(283, 904), (346, 912), (409, 916), (470, 899), (533, 850), (579, 808)],
            ]
        ):
            for j, (end, yend) in enumerate(tips):
                t = j / (len(tips) - 1)
                xbase = 153 + 170 * t - 18 * row
                ybase = 787 - 39 * t - 10 * row
                d = -232 + row * 68 + 6 * j
                w = 56 - 5 * row
                spread = end - xbase
                drop = yend - ybase
                curve = [
                    (C + xbase, ybase, d, 20, 17),
                    (C + xbase + spread * 0.31 + 22, ybase + drop * 0.29 - 35, d + 14, w * 0.92, 33),
                    (C + xbase + spread * 0.66 + 17, ybase + drop * 0.58 - 33, d + 22, w, 35),
                    (C + end - spread * 0.12, yend - drop * 0.22 - 18, d + 18, w * 0.61, 23),
                    (C + end, yend, d + 7, 0.6, 0.7),
                ]
                color = ([lilac, purple, lilac], [blue, grape, blue], [light, cyan, light])[row][j % 3]
                _lock("Silken vane", color, curve, (0.49, 1), 9, 0.052, s)
        _lock(
            "Wing • shoulder",
            light,
            [
                (C + 192, 833, -90, 19, 28),
                (C + 299, 772, -67, 42, 40),
                (C + 407, 730, -51, 41, 29),
                (C + 475, 728, -44, 27, 19),
                (C + 553, 767, -51, 0.7, 1),
            ],
            (1, -0.09),
            10,
            0.078,
            s,
        )


def _brushes():
    """Continuous tapered plumes. Pigment fades to cream on the same surface."""
    group("Tails", (627, 978, -130))
    for s in (-1, 1):
        for j, path in enumerate(
            [
                [
                    (0, 965, 20),
                    (210, 925, 77),
                    (310, 806, 92),
                    (360, 685, 88),
                    (371, 590, 53),
                    (348, 511, 1),
                ],
                [
                    (0, 966, 29),
                    (186, 933, 86),
                    (332, 856, 107),
                    (435, 796, 107),
                    (515, 720, 82),
                    (520, 655, 39),
                    (463, 593, 0.3),
                ],
                [
                    (0, 974, 32),
                    (162, 996, 78),
                    (313, 972, 116),
                    (433, 948, 110),
                    (520, 918, 85),
                    (565, 862, 49),
                    (546, 793, 0.3),
                ],
                [
                    (0, 980, 36),
                    (167, 1033, 86),
                    (282, 1064, 107),
                    (376, 1062, 94),
                    (418, 1081, 72),
                    (448, 1119, 45),
                    (435, 1154, 23),
                    (392, 1172, 0.3),
                ],
            ]
        ):
            d = -401 + j * 87
            hue = material(
                f"Brush {j}{'L' if s < 0 else 'R'}",
                "f74783" if j % 2 == 0 else "f977a2",
                0.78,
                texture="fuzz",
            )
            locks = [
                (
                    x,
                    y,
                    -164 if k == 0 else (d + (-164 - d) * 0.45 if k == 1 else d + 3 * k),
                    r,
                    r * 0.73,
                )
                for k, (x, y, r) in enumerate(path)
            ]
            _wave("Fox brush", hue, s, locks, (1, 0.45 if j == 3 else -0.42), 21, 0.145)
    pale = material("Brush 4", "f45591", 0.74, texture="fuzz")
    _wave(
        "Ninth plume",
        pale,
        1,
        [
            (0, 984, -155, 30, 30),
            (-2, 990, -389, 71, 68),
            (-34, 877, -500, 114, 85),
            (-57, 748, -491, 95, 70),
            (-34, 676, -467, 62, 40),
            (3, 614, -450, 0.5, 0.4),
        ],
        (0.22, -1),
        17,
        0.1,
    )


def build(i, m, depth):
    group("Head")
    if i == 3:
        _bird(m, depth)
    elif i == 5:
        _brushes()
    elif i == 6:
        _dragon(m, depth)
    elif i == 7:
        _tunneler(m, depth)


def _dragon(m, depth):
    sky = m["hair"]
    sea = material("Surf", "63b5ff", 0.6, texture="fuzz")
    ice = material("Ice tips", "9cd7ff", 0.53, texture="fuzz", glow=0.24)
    celadon = material("Fin web", "80d9e8", 0.58, texture="fuzz")
    pearl = material("Moon scale", "829dff", 0.36, 0.18)

    def glaze(mat, field, stops):
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        attr = nodes.new("ShaderNodeAttribute")
        attr.attribute_name = field
        ramp = nodes.new("ShaderNodeValToRGB")
        attr.location = (-750, 415)
        ramp.location = (-488, 415)
        blend = ramp.color_ramp
        blend.elements[0].color = linear(stops[0][1])
        blend.elements[1].color = linear(stops[-1][1])
        for position, color in stops[1:-1]:
            blend.elements.new(position).color = linear(color)
        links.new(attr.outputs["Fac"], ramp.inputs[0])
        links.new(ramp.outputs[0], nodes["Principled BSDF"].inputs["Base Color"])

    glaze(celadon, "frost", [(0, "438fbe"), (0.4, "89d8f2"), (0.74, "cbeeff"), (1, "f7fbff")])
    glaze(pearl, "lustre", [(0, "518eff"), (0.46, "6ad1ff"), (0.75, "aba5ff"), (1, "e3ecff")])
    gold = m["gold"]
    fur(
        ball("Mane • undercoat", (C, 466, -96), (373, 294, 273), sky, 0.92, 86, 54),
        16,
        0.063,
        (0, 1, 0),
    )
    for s in (-1, 1):
        for j, (y, x, a) in enumerate(
            [
                (328, 343, -122),
                (372, 420, -89),
                (444, 487, -58),
                (526, 515, -33),
                (612, 513, 83),
                (680, 420, 75),
                (708, 303, 55),
            ]
        ):
            path = [
                (C + 165, y - 71, -82, 102, 115),
                (C + (x - 70) * 0.77, y - 34, -112, 94, 145),
                (C + x - 66, y + a * 0.14, -103, 56, 94),
                (C + x - 23, y + a * 0.56, -73, 24, 48),
                (C + x, y + a, -46, 0.4, 1),
            ]
            _lock("Tidal mane", sky if j % 3 else sea, path, (1, a / 91), 16, 0.074, s)
        for j in (0, 1):
            _lock(
                "Brow crest",
                sky if j == 0 else sea,
                [
                    (C + 53 + j * 71, 441, 197, 61, 48),
                    (C + 119 + j * 64, 349, 171, 83, 111),
                    (C + 186 + j * 61, 316, 113, 76, 92),
                    (C + 235 + j * 71, 262, 83, 48, 63),
                    (C + 230 + j * 86, 159 + j * 55, 62, 0.5, 0.5),
                ],
                (0.61, -1),
                15,
                0.125,
                s,
            )

        # Build each horn around its own flowing centreline, with shallow
        # longitudinal channels continuing all the way into the tips.
        for label, path in [
            (
                "Golden antler",
                [
                    (143, 340, 131, 20),
                    (165, 283, 144, 44),
                    (191, 212, 122, 40),
                    (193, 163, 104, 33),
                    (171, 128, 99, 30),
                    (136, 101, 96, 28),
                    (127, 73, 94, 22),
                    (139, 44, 95, 14),
                    (165, 26, 98, 3),
                ],
            ),
            (
                "Antler tine",
                [
                    (152, 307, 139, 23),
                    (175, 266, 161, 40),
                    (203, 235, 163, 37),
                    (240, 220, 155, 32),
                    (277, 208, 147, 26),
                    (295, 182, 142, 23),
                    (294, 151, 140, 17),
                    (270, 119, 141, 2),
                ],
            ),
        ]:
            spine = spline(path, 10)
            verts = []
            n = 80
            for i, (x, y, d, r) in enumerate(spine):
                axis = (spine[min(len(spine) - 1, i + 1)] - spine[max(0, i - 1)]).to_3d().normalized()
                side = Vector((-axis.y, axis.x, 0)).normalized()
                normal = axis.cross(side)
                p = Vector((x, y, d))
                for k in range(n):
                    a = 2 * pi * k / n
                    twist = a + 0.008 * i
                    radius = r * (1 + 0.019 * sin(10 * twist) + 0.008 * sin(17 * twist))
                    u, v, w = p + radius * (cos(a) * side + 0.91 * sin(a) * normal)
                    verts.append((C + s * u, v, w))
            mesh(label, verts, stitch(n, len(spine)), gold, sub=1)

        # A single closed, pleated shell. Each scallop shortens the span
        # between rays, and the frost follows their actual raised ridges.
        verts, colors = [], []
        rows = 38
        half = 80
        for i in range(rows):
            t = i / (rows - 1)
            for k in range(2 * half):
                u = 2 * min(k, 2 * half - k) / half
                valley = abs(sin(pi * u))
                length = t * (1 - 0.39 * valley**0.77)
                x = 238 + (198 - 7 * u - 9 * u * u) * length
                y = 542 + 44 * u + (-89 + 71 * u - 11 * u * (u - 1)) * length - 19 * sin(pi * length)
                rib = (1 - valley**1.45) ** 3
                mid = 142 - 58 * length + 13 * sin(pi * length)
                thickness = (13 + 10 * rib) * (1 - 0.92 * t) * min(1, (u * (2 - u)) ** 0.27 * 2.3)
                d = mid + thickness if k <= half else mid - thickness
                verts.append((C + s * x, y, d))
                colors.append(min(1, 0.08 + 0.85 * t + 0.36 * rib))
        web = mesh("Sea fin • scalloped fan", verts, stitch(2 * half, rows), celadon, sub=1)
        web.data.attributes.new("frost", "FLOAT", "POINT").data.foreach_set("value", colors)
        contour = [(-18, -7), (-11, -17), (6, -19), (17, -11), (18, 2), (12, 13), (-3, 21), (-15, 12)]
        for j, (u, y, count) in enumerate(
            [(221, 432, 3), (227, 460, 3), (240, 486, 2), (251, 512, 2), (266, 536, 1)]
        ):
            for k in range(count):
                x = u + 24 * k
                cy = y - 9 * k
                size = 1 - 0.07 * j - 0.06 * k
                tile = patch(
                    "Temple • opal",
                    [(C + s * (x + size * a), cy + size * (b + 0.25 * a)) for a, b in contour],
                    lambda a, b, j=j, k=k: depth(a, b) + 2 + (4 - j) + 1.25 * k,
                    pearl,
                    rim=4,
                    bulge=7,
                    steps=4,
                    rings=10,
                )
                tile.data.attributes.new("lustre", "FLOAT", "POINT").data.foreach_set(
                    "value",
                    [max(0, min(1, (i / 11) ** 1.25 + 0.09 * k)) for i in range(16) for _ in range(32)],
                )
    _lock(
        "Ocean wave",
        sky,
        [
            (C, 381, 168, 94, 102),
            (C - 63, 272, 148, 111, 148),
            (C - 45, 167, 104, 65, 99),
            (C + 6, 99, 102, 27, 42),
            (C + 82, 85, 86, 1, 1),
        ],
        (0.24, -1),
        20,
    )
    _lock(
        "Crest curl",
        sea,
        [
            (C + 37, 355, 201, 71, 83),
            (C + 55, 259, 137, 69, 103),
            (C + 113, 197, 83, 36, 72),
            (C + 109, 131, 48, 0.5, 0.5),
        ],
        (0.8, -1),
    )
    for s in (-1, 1):
        sweep(
            "Golden brow prong",
            [
                (C + s * x, y, d, k)
                for x, y, d, k in [
                    (11, 421, 298, 12),
                    (67, 400, 292, 21),
                    (112, 377, 275, 14),
                    (143, 325, 258, 1),
                ]
            ],
            gold,
            28,
        )

    def drop(name, material, r, d):
        path = [
            (C + x * r, 371 + y * r)
            for x, y in [(0, -96), (46, -19), (44, 22), (0, 85), (-44, 22), (-46, -19)]
        ]
        patch(name, path, lambda x, y: d - 0.0018 * (y - 400) ** 2, material, rim=10, bulge=18)

    drop("Sea crown", gold, 1, 310)
    drop("Aquamarine", m["jewel"], 0.75, 340)
    group("Tail", (C, 975, -132))
    points = [
        (C, 975, -123, 44),
        (725, 1012, -194, 68),
        (846, 1059, -196, 66),
        (944, 1034, -174, 64),
        (1005, 978, -160, 64),
        (1036, 908, -149, 53),
        (1069, 861, -133, 38),
    ]
    sweep("Dragon tail", points, sky, 48, 9)
    # Wrap offset rows around the full circumference. Each pointed scale
    # follows the same moving frame as the tapered tail under it.
    enamel = material("Scale • azure", "398fe0", 0.41, 0.14)
    backbone = spline(points, 28)

    def frame(t):
        k = int(t)
        q = backbone[k].lerp(backbone[k + 1], t - k)
        axis = (backbone[k + 1] - backbone[k - 1]).to_3d().normalized()
        side = Vector((-axis.y, axis.x, 0)).normalized()
        return q.to_3d(), q[3], side, axis.cross(side)

    verts, tiles = [], []
    rows, sections = 11, 12
    for j in range(rows):
        for k in range(sections):
            start = len(verts)
            for n in range(10):
                v = n / 9
                for column in range(11):
                    u = (column - 5) / 5
                    t = 50 + j * 9.3 + v * (14.1 - 4.3 * abs(u) ** 1.65)
                    p, r, a, b = frame(t)
                    angle = (k + 0.5 * (j % 2) + 0.51 * u) * 2 * pi / sections
                    relief = 1.6 + 5.1 * v + 2.2 * sin(pi * v) - 1.6 * u * u
                    if n in (0, 9) or column in (0, 10):
                        relief = -2
                    verts.append(p + (r + relief) * (a * cos(angle) + b * sin(angle)))
            for n in range(9):
                for col in range(10):
                    ix = start + n * 11 + col
                    tiles.append((ix, ix + 1, ix + 12, ix + 11))
    scales = mesh("Shingled tail", verts, tiles, enamel)
    scales.data.materials.append(sea)
    for poly in scales.data.polygons:
        if poly.index % 90 >= 80:
            poly.material_index = 1

    # Offset the roots across the end of the scaled spine. The outer
    # filaments sweep back into the silhouette instead of ending in a wedge.
    for name, path in [
        (
            "Nape",
            [
                (1032, 873, -148, 29, 43),
                (1004, 847, -166, 28, 39),
                (997, 805, -162, 18, 28),
                (1013, 765, -151, 0.3, 0.3),
            ],
        ),
        (
            "Spray",
            [
                (1035, 876, -146, 21, 27),
                (1038, 832, -154, 40, 44),
                (1076, 784, -153, 37, 44),
                (1125, 755, -142, 25, 30),
                (1165, 750, -127, 13, 17),
                (1197, 760, -118, 0.4, 0.4),
            ],
        ),
        (
            "Breaker",
            [
                (1045, 876, -127, 20, 28),
                (1089, 834, -122, 35, 49),
                (1143, 817, -106, 37, 43),
                (1190, 827, -96, 26, 35),
                (1214, 856, -88, 13, 18),
                (1215, 889, -84, 0.2, 0.3),
            ],
        ),
        (
            "Lower curl",
            [
                (1044, 849, -112, 11, 21),
                (1092, 858, -97, 32, 42),
                (1141, 889, -93, 32, 38),
                (1161, 924, -98, 23, 31),
                (1162, 953, -95, 12, 18),
                (1148, 978, -91, 0.3, 0.3),
            ],
        ),
        (
            "Ripple",
            [
                (1016, 886, -104, 4, 12),
                (1032, 851, -89, 17, 21),
                (1067, 818, -81, 18, 25),
                (1112, 788, -89, 9, 16),
                (1139, 785, -102, 0.3, 0.3),
            ],
        ),
    ]:
        _lock("Sea foam • " + name, ice, path, (1, -0.45), 6, 0.054)


def _tunneler(m, depth):
    hair = m["hair"]
    hide = material("Walnut", "482620", 0.51, texture="leather")
    brass = material("Brass", "f39e32", 0.34, 0.65, texture="metal")
    gold = m["gold"]
    dark = material("Shade", "342832", 0.35, 0.46)
    lens = material("Teal crystal", "065779", 0.2, 0.35, glow=0.08)
    # Curved tinted glass, with a lighter lower edge and a recessed upper rim.

    nodes, links = lens.node_tree.nodes, lens.node_tree.links
    coord = nodes.new("ShaderNodeTexCoord")
    axis = nodes.new("ShaderNodeSeparateXYZ")
    ramp = nodes.new("ShaderNodeValToRGB")
    coord.location, axis.location, ramp.location = (-870, 360), (-641, 360), (-424, 360)
    links.new(coord.outputs["Generated"], axis.inputs[0])
    links.new(axis.outputs["Z"], ramp.inputs["Fac"])
    shade = ramp.color_ramp
    shade.elements[0].color = linear("126177")
    shade.elements[1].color = linear("0b1831")
    for t, tint in [(0.13, "17c6d4"), (0.39, "07607e"), (0.65, "102746")]:
        shade.elements.new(t).color = linear(tint)
    shade.interpolation = "B_SPLINE"
    bsdf = nodes["Principled BSDF"].inputs
    bsdf["Specular IOR Level"].default_value = 0.115
    for socket in ("Emission Color", "Base Color"):
        links.new(ramp.outputs[0], bsdf[socket])
    gleam = material("Sky", "8fdaf9", 0.28, 0.11, glow=0.61)
    amber = material("Amber", "e2702a", 0.67, texture="fuzz")
    fur(
        ball("Tuft • undercoat", (C, 404, -96), (372, 215, 231), hair, 0.9, 72, 42),
        18,
        0.086,
        (0, -1, 0.17),
    )
    for j, path in enumerate(
        [
            [
                (674, 299, 33, 135, 149),
                (636, 190, 41, 114, 124),
                (557, 94, 38, 65, 78),
                (476, 54, 26, 24, 35),
                (405, 63, -12, 1, 1),
            ],
            [
                (536, 254, 75, 89, 92),
                (411, 194, 37, 86, 92),
                (264, 181, 25, 47, 62),
                (187, 226, -6, 21, 36),
                (122, 215, -44, 1, 1),
            ],
            [
                (737, 338, 39, 87, 105),
                (782, 230, 56, 104, 119),
                (852, 166, 26, 59, 86),
                (870, 104, -7, 20, 47),
                (849, 65, -21, 0.4, 1),
            ],
            [
                (801, 387, -40, 120, 152),
                (903, 278, -27, 88, 81),
                (1004, 274, 5, 46, 76),
                (1103, 233, 18, 1, 1),
            ],
            [
                (488, 384, -22, 134, 119),
                (363, 321, 0, 104, 137),
                (219, 337, 0, 39, 67),
                (160, 320, -23, 0.4, 1),
            ],
        ]
    ):
        _lock(
            "Messy quiff",
            amber if j == 1 else hair,
            path,
            (-1 if j in (0, 1, 4) else 1, -0.54),
            17,
            0.168,
        )
    n = 96
    # Both fabric and leather go all the way round the head.
    for name, y, rx, rz, w, mat in [
        ("Head wrap", 345, 354, 335, 69, m["cloth"]),
        ("Goggle strap", 333, 361, 349, 32, hide),
    ]:
        rings = [(-w, -13), (-w, 1), (-w + 8, 10), (0, 15), (w - 8, 10), (w, 0), (w, -13)]
        verts = [
            (C + (rx + d) * sin(a), y + t + 63 * sin(a) ** 2, (rz + d) * cos(a) - 35)
            for t, d in rings
            for a in [2 * pi * j / n for j in range(n)]
        ]
        mesh(name, verts, stitch(n, len(rings)), mat, sub=1)
    seam = material("Strap • sunk seam", "7d462b", 0.6, texture="leather")
    for side in (-1, 1):
        for y in (311, 355):
            for j in range(5):
                path = [
                    (C + side * 370 * sin(a), y + 63 * sin(a) ** 2, 358 * cos(a) - 35, 2)
                    for a in (0.93 + 0.115 * j, 0.97 + 0.115 * j, 1 + 0.115 * j)
                ]
                sweep("Leather • stitch", path, seam, 10)
        _lock(
            "Sideburn",
            hair,
            [
                (C + 268, 412, 138, 24, 18),
                (C + 295, 449, 107, 39, 36),
                (C + 304, 493, 90, 21, 29),
                (C + 316, 531, 75, 1, 0.5),
            ],
            (0.4, 1),
            12,
            0.15,
            side,
        )
    sweep("Goggles • bridge", [(545, 293, 355, 21), (627, 290, 381, 24), (709, 293, 355, 21)], hide, 32)
    for s in [-1, 1]:
        x = 627 + 135 * s

        def local(a, b, d, x=x, s=s):
            # Tilt each lens out and up along the brow.
            y, z = b * 0.95 - d * 0.312, d * 0.95 + b * 0.312
            return (
                x + 0.946 * a + s * 0.324 * z,
                302 + y + s * 0.15 * a,
                304 + 0.946 * z - s * 0.324 * a,
            )

        def turn(name, profile, mat):
            n = 72
            verts = [
                local(r * cos(a), r * sin(a), d)
                for r, d in profile
                for a in [2 * pi * j / n for j in range(n)]
            ]
            mesh(name, verts, stitch(n, len(profile)), mat, sub=1)

        turn(
            "Eye cup",
            [(1, -106), (83, -95), (110, -64), (118, -39), (116, 25), (105, 37), (1, 39)],
            hide,
        )
        turn(
            "Aged brass rim",
            [(80, 34), (108, 30), (114, 43), (114, 58), (101, 71), (91, 73), (81, 68), (78, 60)],
            brass,
        )
        turn("Bright bezel", [(96, 68), (100, 70), (99, 74), (93, 76), (86, 74), (85, 68)], gold)
        turn("Gasket", [(85, 27), (91, 62), (87, 74), (80, 75), (76, 69), (69, 56)], dark)
        turn("Aqua lens", [(90, 34), (80, 67), (51, 84), (27, 91), (1, 92)], lens)
        ball("Lens glimmer", local(-33, -28, 88), (21, 18, 8), gleam)
        sweep(
            "Temple hinge",
            [(*local(97, 0, -32), 27), (*local(149, 5, -41), 23), (*local(190, 27, -80), 16)],
            brass,
            24,
        )
        ball("Hinge pin", local(128, 0, -19), (12, 12, 15), gold)
        for radius, tint in [(13, hide), (6, gold)]:
            sweep(
                "Goggle • buckle",
                [
                    (*local(a, b, -46 - (a - 150) * 0.71 + (7 if radius == 6 else 0)), radius)
                    for a, b in [
                        (132, 1),
                        (134, -26),
                        (147, -35),
                        (175, -34),
                        (181, -20),
                        (181, 23),
                        (172, 34),
                        (144, 34),
                        (132, 27),
                        (132, 0),
                        (133, -11),
                    ]
                ],
                tint,
                18,
            )
