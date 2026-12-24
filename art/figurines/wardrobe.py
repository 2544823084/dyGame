"""Fitted ceremonial clothes for the seven companions, in portrait coordinates."""

from math import cos, exp, pi, sin, sqrt

from base import ball, fur, group, material, mesh, spline, sweep
from costume import _angles, _fit, _loft, _piping, _scarf
from monkey import patch

C = 627
SIDES = (-1, 1)


def _body(cloth, trousers, width):
    group("Torso", (C, 923, 0))
    _fit(
        "Tunic",
        [
            (C, 685, 0, 116, 98),
            (C, 741, 0, width - 6, 144),
            (C, 809, 0, width + 7, 166),
            (C, 871, 0, width, 165),
            (C, 922, 0, width - 9, 153),
            (C, 981, 0, width - 15, 142),
        ],
        cloth,
    )
    _fit(
        "Trouser seat",
        [(C, 907, 0, 134, 109), (C, 978, 0, 193, 138), (C, 1079, 0, 166, 124), (C, 1101, 0, 92, 87)],
        trousers,
    )


def _line(name, points, mat, sign=1):
    """Stroke defined with horizontal distances from the character's midline."""
    return sweep(name, [(C + sign * x, y, *p) for x, y, *p in points], mat, sides=12)


def _plaque(name, outline, depth, mat, sign=1, rim=4, bulge=5):
    curve = [(C + sign * x, y) for x, y in outline]

    def front(x, y):
        return depth((x - C) * sign, y) if callable(depth) else depth

    return patch(name, curve, front, mat, rim=rim, bulge=bulge, steps=4, rings=8)


def _cloud(x, y, d, size, mat, s, reverse=False):
    # Continuous curled embroidery, with an upturned, tapering tail.
    path = [
        (0, 0, 1.4),
        (-3, -8, 5),
        (-14, -10, 7),
        (-21, 1, 8),
        (-11, 14, 8),
        (9, 14, 7),
        (28, 5, 5),
        (41, 7, 5),
        (54, 14, 3),
        (66, 10, 0.6),
    ]
    curve = []
    for a, b, r in path:
        u, v = x + size * a * (-1 if reverse else 1), y + size * b
        curve.append((u, v, d(u, v) if callable(d) else d, r * size))
    _line("Ruyi curl", curve, mat, s)


def _band(name, mat, y, w, r, h, edge=None, bend=0):
    rings = [
        [(C + (w + dr) * sin(a), y + dy + bend * cos(a), (r + dr) * cos(a)) for a in _angles()]
        for dy, dr in [(-h, -12), (-h, 0), (-h + 6, 2), (h - 6, 2), (h, 0), (h, -12)]
    ]
    _loft(name, rings, mat, sub=1)
    if edge:
        for dy in (-h, h):
            _piping(
                "Raised binding",
                lambda a, dy=dy: (C + w * sin(a), y + dy + bend * cos(a), r * cos(a)),
                edge,
                5,
                6,
            )


def _cabochon(x, y, d, w, frame, gem, ratio=1):
    ball("Clasp backing", (x, y, d), (w, w * ratio, 15), frame)
    _loft(
        "Rolled bezel",
        [
            [
                (
                    x + (w * 0.82 + 8 * cos(b)) * sin(a),
                    y + (w * 0.82 * ratio + 8 * cos(b)) * cos(a),
                    d + 12 + 9 * sin(b),
                )
                for b in _angles(12)
            ]
            for a in _angles(48)
        ],
        frame,
        sub=1,
        closed=True,
    )
    ball("Cabochon", (x, y, d + 12), (w * 0.68, w * 0.68 * ratio, 19), gem)


def _petal(name, x, y, d, angle, length, width, depth, mat):
    # A plump pointed cross-section with a slightly upturned tip.
    rows = []
    for t, k in [(0, 0.04), (0.28, 0.84), (0.55, 1.1), (0.8, 0.66), (0.97, 0.1), (1, 0.015)]:
        rows.append(
            [
                (
                    x + sin(angle) * length * t + cos(angle) * width * k * sin(a),
                    y - cos(angle) * length * t + sin(angle) * width * k * sin(a),
                    d + depth * (k * cos(a) + 0.44 * t * t),
                )
                for a in _angles(16)
            ]
        )
    _loft(name, rows, mat, sub=2)


def _legs(i, m, shoe, sole, leg=None):
    metal = m["silver"] if i == 2 else m["gold"]
    foot_x = (0, 159, 178, 137, 161, 151, 173, 161)[i]
    radius = (0, 89, 96, 82, 90, 84, 84, 93)[i]
    knee_x = (0, 119, 148, 104, 102, 113, 138, 124)[i]
    for s in SIDES:
        x, k = C + s * foot_x, C + s * knee_x
        group("Leg.L" if s < 0 else "Leg.R", (k, 985, 0))
        if i == 2:
            _erlang_boot(m, s, k, x)
            continue
        pants = _fit(
            "Gathered breeches",
            [
                (k - s * 28, 930, 0, 68, 73),
                (k - s * 22, 984, 0, 101, 94),
                (k, 1048, 0, 118, 118),
                (k + s * 5, 1090, 0, 110, 112),
                (x - 20 * s, 1129, 0, 86, 93),
                (x - 17 * s, 1150, 0, 65, 75),
            ],
            leg or m["dark"],
        )
        if i == 4:
            # Tuck the knees under the long Daoist robe.
            for v in pants.data.vertices:
                v.co.x = (k - C) / 300 + 0.69 * (v.co.x - (k - C) / 300)
                v.co.y *= 0.74
        if i == 3:
            fur(pants, 12, 0.19, (0, 1, 0))
        if i == 1:
            _line(
                "Embroidered flame",
                [
                    (76, 1055, 111, 1),
                    (91, 1067, 118, 6),
                    (114, 1068, 119, 8),
                    (138, 1052, 116, 8),
                    (158, 1053, 109, 6),
                    (169, 1034, 101, 0.7),
                ],
                metal,
                s,
            )
        if i == 6:

            def knee(u, v):
                return 112 - 0.0048 * (u - 143) ** 2 - 0.0018 * (v - 1057) ** 2 - 0.28 * (v - 1070)

            _plaque(
                "Knee spike", [(148, 1080), (184, 1083), (165, 1116), (158, 1116)], knee, metal, s, 6, 6
            )
            _plaque(
                "Knee chevron",
                [(117, 1110), (148, 1078), (170, 1061), (195, 1078), (212, 1095), (173, 1083)],
                lambda u, v: knee(u, v) + 6,
                metal,
                s,
                6,
                8,
            )
            _line(
                "Raised chevron",
                [(121, 1106, 107, 1), (170, 1071, 125, 5), (209, 1093, 93, 1)],
                metal,
                s,
            )

        # Shaft flares into a round toe. The heel and insole remain flush on the ground.
        _fit(
            "Boot",
            [
                (x - s * 15, 1092, 0, radius * 0.72, 69),
                (x - s * 15, 1110, 0, radius * 0.78, 76),
                (x - s * 7, 1130, 16, radius * 0.86, 87),
                (x, 1149, 28, radius * 0.94, 112),
                (x, 1172, 33, radius, 121),
                (x, 1189, 33, radius - 1, 118),
            ],
            shoe,
        )
        _fit(
            "Sole",
            [
                (x, 1174, 33, radius - 3, 117),
                (x, 1180, 33, radius + 1, 124),
                (x, 1194, 33, radius + 1, 124),
                (x, 1200, 33, radius - 3, 120),
                (x, 1200, 33, radius - 8, 112),
            ],
            sole,
        )
        _piping("Welt", lambda a, x=x: (x + radius * sin(a), 1181, 33 + 121 * cos(a)), metal, 3, 5)
        if i in (3, 7):
            for dy in (-6, 9) if i == 7 else (0,):
                _piping(
                    "Raised boot band",
                    lambda a, dy=dy, x=x, s=s: (
                        x - s * 11 + 83 * sin(a),
                        1120 - 15 * s * sin(a) + dy,
                        9 + 89 * cos(a),
                    ),
                    metal,
                    6,
                    7,
                )
            if i == 3:
                ball("Golden toe", (x + 4 * s, 1154, 61), (78, 43, 94), metal)
        if i == 1:
            _piping(
                "Boot cuff",
                lambda a, x=x, s=s: (
                    x - s * 15 + (radius * 0.8) * sin(a),
                    1116 - 14 * s * sin(a),
                    3 + 84 * cos(a),
                ),
                metal,
                7,
                8,
            )
        if i in (1, 4, 5, 7):
            # A curved metal toe cap, higher at the outer edge of each boot.
            def edge(a, s=s):
                return 1177 - (35 if i == 7 else 27) * exp(-(((s * sin(a) - 0.52) / 0.41) ** 2))

            rings = [
                [(x + width * sin(a), y + t * (edge(a) - 1177), d + r * cos(a)) for a in _angles()]
                for width, y, d, r, t in [
                    (radius - 6, 1177, 30, 116, 1),
                    (radius - 2, 1177, 32, 123, 1),
                    (radius + 1, 1178, 33, 124, 0.6),
                    (radius + 1, 1184, 33, 124, 0),
                ]
            ]
            _loft("Curved toe cap", rings, metal)
        if i == 1:
            ball("Wind wheel", (x, 1141, 136), (28, 26, 8), metal)
            for j in range(3):
                a = j * 2 * pi / 3
                sweep(
                    "Wheel spoke",
                    [
                        (x + u * cos(a) - v * sin(a), 1141 + u * sin(a) + v * cos(a), 144, r)
                        for u, v, r in [(1, 0, 3), (8, -5, 5), (17, -4, 5), (22, 4, 2)]
                    ],
                    shoe,
                )
        if i == 5:
            _line(
                "Lotus shoe scroll",
                [
                    (78, 1166, 79, 3),
                    (111, 1154, 120, 6),
                    (144, 1124, 103, 8),
                    (172, 1120, 98, 8),
                    (188, 1130, 107, 7),
                    (181, 1143, 133, 3),
                ],
                metal,
                s,
            )
        if i == 6:

            def edge_curve(a, s=s, x=x):
                slope = -sin(2.65 * s * sin(a))
                w = 78 + 5 * slope
                return (
                    x + s * (-3 + 4 * slope) + w * sin(a),
                    1145 + 15 * slope,
                    24 + 7 * slope + (107 + 14 * slope) * cos(a),
                )

            _piping("Scroll binding", edge_curve, metal, 7, 7)
        if i == 4:
            _line(
                "Gilded shoe curl",
                [
                    (158, 1173, 152, 2),
                    (170, 1165, 153, 7),
                    (178, 1150, 141, 7),
                    (193, 1147, 130, 7),
                    (201, 1156, 131, 6),
                    (194, 1161, 142, 2),
                ],
                metal,
                s,
            )
    group("Torso")


def _tabard(y, w, h, cloth, trim, round_end=False):
    def depth(x, v):
        return 193 + (50 if round_end else 29) * (v - y) / h - 15 * (x / w) ** 2

    shape = [
        (-w * 0.39, y),
        (-w * 0.85, y + 0.55 * h),
        (-w, y + 0.73 * h),
        (-w * 0.94, y + (0.89 if round_end else 0.79) * h),
        (0, y + h),
        (w * 0.94, y + (0.89 if round_end else 0.79) * h),
        (w, y + 0.73 * h),
        (w * 0.85, y + 0.55 * h),
        (w * 0.39, y),
    ]
    if not round_end:
        shape.insert(4, (-w * 0.12, y + h * 0.96))
        shape.insert(6, (w * 0.12, y + h * 0.96))
    _plaque("Bound tabard", shape, depth, trim, rim=7, bulge=1)
    inset = [(x * (0.82 if w > 58 else 0.75), y + (v - y) * 0.88) for x, v in shape]
    _plaque("Tabard face", inset, lambda x, v: depth(x, v) + 7, cloth, rim=3, bulge=1)


def _skirt(name, cloth, trim, profile, sign):
    """Side panel traced from front to back. Each section defines upper and lower welt."""
    rings = []
    hem = []
    if name in (
        "Rolling waves",
        "Short tasset",
        "Thunder tunic",
        "Lotus mantle",
        "Crimson flounce",
        "Leather tasset",
        "Tasset flap",
    ):
        # Use the same subdivisions on the plate and the turned rim.
        outer = spline([(x, y, z) for x, y, z, *_ in profile], 5)
        inner = spline([(x, y, z) for *_, x, y, z in profile], 5)
        profile = [(*a, *b) for a, b in zip(outer, inner)]
    tailored = name in (
        "Thunder tunic",
        "Leather tasset",
        "Tasset flap",
        "Lotus mantle",
        "Crimson flounce",
    )
    for x, y, d, u, v, r in profile:
        row = []
        for a in _angles(24):
            t = 0.5 - 0.5 * cos(a)
            # Turn the lining inward around the hip instead of pinching it
            # flat against the side seam as the panel heads around the back.
            px, pd = x + (u - x) * t, d + (r - d) * t
            if tailored:
                stretch = 1 + 12 * sin(a) / max(1, sqrt(px * px + pd * pd))
                px, pd = px * stretch, pd * stretch
            else:
                pd += 12 * sin(a)
            row.append((C + sign * px, y + (v - y) * t, pd))
        rings.append(row)
        hem.append((u, v, r, 10 if name == "Thunder tunic" else 7))
    _loft(name, rings, cloth, sub=2)
    _line("Bound hem", hem, trim, sign)


def _streamer(silk):
    # Nezha's Hun Tian Ling crosses behind the shoulders and folds into a loop.
    group("Red silk", (658, 789, -109))
    # Half-turn at the free end lets the viewer see the reverse of the silk.
    # Width in the image plane and the depth component rotate together.
    centers = spline(
        [
            (680, 787, -87, 24, 4),
            (837, 789, -129, 34, 8),
            (982, 740, -114, 38, -19),
            (1080, 737, -86, 27, -38),
            (1146, 774, -109, 8, -45),
            (1160, 830, -176, 35, -28),
            (1131, 899, -236, 43, 5),
            (1066, 941, -260, 32, 31),
            (958, 930, -232, 6, 46),
            (886, 940, -180, -30, 37),
            (817, 1002, -211, -41, 8),
            (689, 1025, -255, -40, -13),
            (508, 983, -241, -37, -21),
            (390, 993, -198, -41, -4),
            (319, 1042, -164, -34, 18),
            (309, 1090, -145, -29, 18),
            (329, 1123, -151, -17, 10),
            (361, 1136, -173, -2, 2),
        ],
        8,
    )
    rows = []
    for i, (x, y, d, w, twist) in enumerate(centers):
        tangent = centers[min(len(centers) - 1, i + 1)] - centers[max(0, i - 1)]
        normal = sqrt(tangent.x**2 + tangent.y**2)
        dx, h = -tangent.y * w / normal, tangent.x * w / normal
        rows.append(
            [
                (
                    x + dx * cos(a) + tangent.y / normal * twist * sin(a) / 8,
                    y + h * cos(a) - tangent.x / normal * twist * sin(a) / 8,
                    d + twist * cos(a) + min(abs(w) + 2, 6) * sin(a) + min(11, abs(w)) * cos(2 * a),
                )
                for a in _angles(24)
            ]
        )
    _loft("Hun Tian Ling", rows, silk, sub=1)


def _nezha(m):
    red, gold = m["cloth"], m["gold"]
    skin = m["skin"]
    silk = material("Vermilion streamer", "ec1322", 0.57, texture="cloth")
    _body(red, m["dark"], 176)
    _fit(
        "Neck and neckline",
        [
            (C, 692, 62, 77, 53),
            (C, 741, 104, 75, 58),
            (C, 777, 113, 61, 64),
            (C, 806, 119, 45, 62),
            (C, 853, 124, 28, 50),
            (C, 892, 124, 10, 42),
        ],
        skin,
    )
    _piping(
        "Qiankun neck ring", lambda a: (C + 94 * sin(a), 748 + 49 * cos(a), 191 * cos(a)), gold, 13, 13
    )
    _band("Crimson sash", red, 919, 175, 173, 15)
    for dy in (-8, 8):
        _piping(
            "Sash pleat",
            lambda a, dy=dy: (C + 177 * sin(a), 919 + dy + 3 * cos(a), 174 * cos(a)),
            silk,
            8,
            10,
        )
    for s in SIDES:
        _line(
            "Collar binding",
            [(6, 894, 165, 10), (22, 837, 172, 10), (43, 800, 168, 10), (72, 764, 144, 9)],
            gold,
            s,
        )
        _line(
            "Armhole binding",
            [(103, 743, 80, 8), (115, 795, 128, 11), (122, 855, 133, 10), (160, 900, 76, 9)],
            gold,
            s,
        )
        _line(
            "Lotus scroll",
            [(41, 891, 163, 1), (58, 872, 159, 7), (87, 875, 153, 8), (122, 897, 128, 1)],
            gold,
            s,
        )
        _cloud(71, 854, 159, 0.72, gold, s, True)
        _skirt(
            "Lotus mantle",
            red,
            gold,
            [
                (4, 925, 176, 26, 928, 193),
                (39, 922, 173, 60, 967, 189),
                (97, 922, 156, 140, 1016, 152),
                (154, 920, 115, 203, 1003, 83),
                (176, 917, 40, 241, 1012, 8),
                (162, 915, -86, 205, 1022, -109),
                (98, 916, -137, 137, 1032, -165),
                (0, 913, -168, -2, 1030, -204),
            ],
            s,
        )
        _cloud(133, 973, lambda x, y: 252 - 0.67 * x, 0.85, gold, s)
    _tabard(926, 68, 164, red, gold)
    for s in SIDES:
        _cloud(18, 1033, 225, 0.52, gold, s, True)
        for a in (0.68, 1.13, 1.7):
            _petal("Gold lotus", C, 925, 207 - a * 5, s * a, 74 if a < 1.4 else 62, 17, 10, gold)
    _petal("Lotus bud", C, 923, 212, 0, 73, 25, 16, gold)
    ball("Lotus knot", (C, 933, 219), (23, 13, 11), gold)
    _streamer(silk)


def _erlang_boot(m, s, k, x):
    # Tucked trousers and a continuous domed sabaton. Each knee band
    # follows its actual sloped end ring instead of crossing a flat cylinder.
    silver, steel = m["silver"], m["cuirass"]
    _fit(
        "Knee joint",
        [
            (k - 38 * s, 921, 0, 62, 66),
            (k - 27 * s, 974, 0, 99, 96),
            (k - 9 * s, 1033, 0, 99, 102),
            (k, 1090, 0, 80, 92),
        ],
        m["dark"],
    )
    _fit(
        "Steel sabaton",
        [
            (x - 25 * s, 1039, 0, 74, 77),
            (x - 25 * s, 1096, 0, 79, 86),
            (x - 14 * s, 1124, 6, 80, 92),
            (x - 5 * s, 1157, 29, 89, 118),
            (x, 1186, 33, 91, 118),
        ],
        steel,
    )
    ball("Domed toe", (x + 13 * s, 1154, 77), (80, 42, 84), silver, power=0.95)
    _fit(
        "Stacked sole",
        [
            (x, 1174, 35, 91, 121),
            (x, 1176, 35, 98, 129),
            (x, 1196, 35, 98, 129),
            (x, 1200, 35, 94, 125),
            (x, 1200, 35, 85, 114),
        ],
        steel,
    )
    _piping("Sole welt", lambda a: (x + 94 * sin(a), 1179, 35 + 125 * cos(a)), silver, 4, 4)
    _line(
        "Sabaton arch",
        [
            (107, 1176, 107, 3),
            (127, 1152, 129, 7),
            (166, 1129, 140, 8),
            (211, 1120, 124, 7),
            (246, 1133, 119, 3),
        ],
        silver,
        s,
    )

    def lip(a, w=97, r=105):
        return (k + 6 * s + w * sin(a), 1097 - 21 * s * sin(a) - 6 * cos(a) ** 2, 4 + r * cos(a))

    rings = []
    for w, r, dy in [
        (59, 68, -101),
        (75, 91, -85),
        (100, 107, -66),
        (100, 108, -19),
        (98, 106, -3),
        (96, 102, 3),
        (85, 93, 4),
    ]:
        rings.append([(u, y + dy, d) for u, y, d in (lip(a, w, r) for a in _angles())])
    _loft("Flared greave", rings, steel)
    _piping("Greave edge", lip, silver, 7, 8)


def _mantle(blue, silver):
    group("Imperial cape", (C, 761, -107))

    def surface(x, y):
        t = (y - 725) / 410
        a = (x - 77 * t) / (182 + 268 * t)
        wave = 35 * sin(11 * a + 0.45) + 14 * sin(19 * a - 1.3)
        # The turned corner catches the key light along the scrollwork.
        return -169 - 85 * t + 119 * a * a + t * wave + 43 * exp(-(((x - 386) / 96) ** 2))

    def hem(x):
        return (
            1122
            + 10 * cos(x / 45)
            - 20 * exp(-(((x + 315) / 42) ** 2))
            - 61 * exp(-(((x - 446) / 104) ** 2))
            - 15 * exp(-(((x - 516) / 26) ** 2))
        )

    def point(a, t, bend, lining):
        # A continuous roll runs around the lower edge. The two sides of
        # the cloth share its centre of curvature but have different radii.
        x = 166 * a + (420 * a + 93 - 166 * a) * sin(t * 1.53)
        y = 716 + t * (hem(x) - 716)
        radius = 33 + 22 * exp(-(((x - 433) / 87) ** 2))
        inner = radius - 23 * lining
        curl = 27 * sin(bend) ** 2 * exp(-(((x - 520) / 47) ** 2))
        return (C + x - curl, y + inner * sin(bend), surface(x, y) - radius + inner * cos(bend))

    # Quad strips close both faces along the hem and shoulders, so that
    # even the concave portions of the folded edge retain their thickness.
    rows = [(k / 32, 0) for k in range(33)] + [(1, k * 0.16) for k in range(1, 10)]
    cols = 113
    n = len(rows) * cols
    verts = [
        point(j / 56 - 1, t, angle, side) for side in [0, 1] for t, angle in rows for j in range(cols)
    ]
    faces = []
    for k in range(n - cols):
        if (k + 1) % cols:
            quad = (k, k + 1, k + 1 + cols, k + cols)
            faces.extend((quad, tuple(n + u for u in reversed(quad))))
    for k in range(cols - 1):
        for u in (k, k + n - cols):
            faces.append((u, u + 1, u + 1 + n, u + n))
    for k in range(0, n - cols, cols):
        for u in (k, k + cols - 1):
            faces.append((u, u + cols, u + cols + n, u + n))
    mesh("Indigo silk • wind folds", verts, faces, blue, sub=1)

    def brocade(name, path):
        # Project every point across the width of the silver couching, not
        # just the centreline. Its back lies within 5 units of the fabric face.
        strip = []
        samples = spline(path, 6)
        for k, (x, y, r) in enumerate(samples):
            dx, dy, _ = samples[min(len(samples) - 1, k + 1)] - samples[max(0, k - 1)]
            scale = max(0.35, r) / sqrt(dx * dx + dy * dy)
            ring = []
            for a in _angles(16):
                u, v = x - scale * dy * cos(a), y + scale * dx * cos(a)
                ring.append((C + u, v, surface(u, v) + r * (0.24 + 0.68 * sin(a))))
            strip.append(ring)
        _loft(name, strip, silver, sub=1)

    brocade(
        "Embroidered wind",
        [
            (271, 1094, 1),
            (296, 1083, 5),
            (322, 1064, 7),
            (350, 1048, 9),
            (392, 1048, 9),
            (429, 1038, 8),
            (458, 1029, 7),
            (487, 1035, 1),
        ],
    )
    brocade(
        "Embroidered cloud",
        [
            (320, 1061, 3),
            (312, 1044, 8),
            (320, 1027, 10),
            (339, 1021, 10),
            (373, 1028, 11),
            (401, 1024, 10),
            (418, 1008, 10),
            (411, 992, 9),
            (396, 991, 8),
            (390, 1000, 7),
            (395, 1006, 4),
            (403, 1003, 1),
        ],
    )
    brocade(
        "Trailing wisp",
        [
            (395, 1011, 2),
            (379, 1007, 7),
            (374, 990, 10),
            (387, 974, 11),
            (407, 970, 10),
            (426, 980, 10),
            (440, 998, 9),
            (460, 998, 7),
            (479, 1012, 1),
        ],
    )


def _erlang_relief(name, path, depth, mat, s):
    # Project the entire curve, including bends between its control points.
    stroke = [(C + s * x, y, depth(x, y), r, r * 1.13) for x, y, r in spline(path, 5)]
    sweep(name, stroke, mat, sides=16, steps=1)


def _erlang_plate(name, outline, middle, depth, mat, thickness, s=1):
    # Real rolled bevels, a dished field and a solid curved return underneath.
    border = spline(outline, 5, True)
    cx, cy = middle
    profile = [
        (0.01, 0),
        (0.25, 0),
        (0.48, 0),
        (0.68, 0),
        (0.77, 0),
        (0.81, -2),
        (0.84, -2),
        (0.87, 4),
        (0.91, 8),
        (0.96, 8),
        (1, 4),
        (1, -3),
        (0.99, -thickness * 0.7),
        (0.96, -thickness),
        (0.81, -thickness),
        (0.55, -thickness),
        (0.25, -thickness),
        (0.01, -thickness),
    ]
    rings = []
    for f, h in profile:
        row = []
        for u, v in border:
            x, y = cx + (u - cx) * f, cy + (v - cy) * f
            row.append((C + s * x, y, depth(x, y) + h))
        rings.append(row)
    _loft(name, rings, mat, sub=1)


def _pauldrons(s, ground, edge):
    # Cast in two pieces, the lower plate shelters the sleeve.
    def dome(x, y):
        return 124 - 0.0022 * (x - 198) ** 2 - 0.002 * (y - 789) ** 2

    _plaque(
        "Shoulder lame",
        [(130, 751), (201, 766), (304, 820), (312, 834), (247, 841), (182, 845), (126, 816)],
        dome,
        ground,
        s,
        10,
        9,
    )
    _line(
        "Pauldron binding",
        [
            (130, 809, 114, 4),
            (180, 837, 134, 7),
            (229, 841, 126, 7),
            (297, 832, 112, 6),
            (313, 834, 93, 1),
        ],
        edge,
        s,
    )
    _plaque(
        "Crested pauldron",
        [(92, 777), (130, 753), (226, 760), (269, 734), (286, 732), (251, 799), (160, 810), (101, 803)],
        lambda x, y: dome(x, y) + 18,
        ground,
        s,
        12,
        14,
    )
    _line(
        "Wing tip",
        [
            (107, 791, 156, 6),
            (154, 790, 170, 11),
            (209, 799, 170, 12),
            (258, 779, 157, 9),
            (285, 732, 143, 1),
        ],
        edge,
        s,
    )
    _cloud(143, 776, 170, 1.24, edge, s)


def _erlang(m):
    silver = m["silver"]
    trim = material("Bright chasing", "fff8ef", 0.28, 0.62, "metal")
    steel = m["cuirass"] = material("Forged pearl steel", "c8bfd0", 0.36, 0.67, "metal")
    under = material("Shadowed steel", "8e869f", 0.4, 0.6, "metal")
    _body(under, m["dark"], 150)

    def chest(x, y):
        return 187 - 0.0036 * x * x - 0.0019 * (y - 849) ** 2

    def lower(x, y):
        return 160 - 0.0026 * (x - 179) ** 2 - 0.0018 * (y - 818) ** 2

    def wing(x, y):
        return 201 - 0.0035 * (x - 137) ** 2 - 0.0035 * (y - 772) ** 2

    def tasset(x, y):
        return 176 + 0.28 * (y - 918) - 0.00225 * x * x

    def overlap(x, y):
        return tasset(x, y) + 24

    def tabard(x, y):
        return 208 + 0.14 * (y - 930) - 0.0028 * x * x

    _erlang_plate(
        "Cuirass",
        [
            (-144, 796),
            (-107, 744),
            (0, 742),
            (107, 744),
            (144, 796),
            (156, 873),
            (129, 912),
            (0, 932),
            (-129, 912),
            (-156, 873),
        ],
        (0, 838),
        chest,
        steel,
        79,
    )
    for s in SIDES:
        _erlang_relief(
            "Gorget",
            [(0, 835, 6), (8, 803, 8), (43, 772, 9), (99, 763, 7), (121, 755, 3)],
            chest,
            silver,
            s,
        )
        _erlang_relief(
            "Breastbone", [(0, 887, 6), (9, 839, 10), (39, 807, 10), (105, 782, 6)], chest, trim, s
        )
        _erlang_relief(
            "Pearl scroll",
            [
                (23, 872, 3),
                (34, 846, 8),
                (60, 830, 9),
                (78, 827, 8),
                (85, 815, 9),
                (71, 809, 8),
                (64, 817, 3),
            ],
            chest,
            silver,
            s,
        )
        _erlang_relief(
            "Reverse curl", [(52, 877, 3), (62, 859, 8), (76, 858, 7), (68, 866, 2)], chest, silver, s
        )
        _erlang_relief(
            "Thunder scroll",
            [
                (97, 817, 3),
                (111, 825, 9),
                (110, 849, 11),
                (92, 857, 11),
                (77, 843, 9),
                (87, 837, 8),
                (92, 842, 3),
            ],
            chest,
            trim,
            s,
        )
        # Two cast shoulder shells overlap the sleeve, with a deep undercut
        # under the upper crest and twin cloud coils above the lower plate.
        _erlang_plate(
            "Shoulder fan",
            [
                (121, 772),
                (189, 762),
                (247, 788),
                (307, 810),
                (318, 825),
                (287, 827),
                (205, 844),
                (149, 831),
                (121, 804),
            ],
            (196, 802),
            lower,
            steel,
            135,
            s,
        )
        _erlang_plate(
            "Winged pauldron",
            [
                (102, 755),
                (151, 734),
                (207, 748),
                (252, 742),
                (285, 721),
                (284, 748),
                (266, 781),
                (216, 806),
                (160, 803),
                (110, 790),
            ],
            (185, 772),
            wing,
            silver,
            108,
            s,
        )
        _erlang_relief(
            "Wind crest",
            [
                (125, 776, 4),
                (148, 778, 10),
                (155, 764, 10),
                (142, 755, 11),
                (116, 756, 12),
                (102, 774, 12),
                (114, 794, 12),
                (145, 797, 12),
                (162, 781, 10),
                (155, 769, 8),
                (145, 773, 3),
            ],
            wing,
            trim,
            s,
        )
        _erlang_relief(
            "Cloud crest",
            [
                (177, 753, 3),
                (192, 755, 8),
                (189, 741, 10),
                (168, 736, 10),
                (143, 753, 10),
                (130, 755, 3),
            ],
            wing,
            trim,
            s,
        )
        _erlang_relief(
            "Wing fillet",
            [(159, 778, 8), (199, 789, 10), (235, 780, 9), (264, 753, 6), (279, 731, 1)],
            wing,
            trim,
            s,
        )
        _erlang_plate(
            "Flaring tasset",
            [
                (49, 903),
                (143, 884),
                (179, 929),
                (218, 984),
                (252, 1024),
                (265, 1040),
                (212, 1043),
                (150, 1043),
                (102, 1015),
                (76, 972),
            ],
            (148, 972),
            tasset,
            silver,
            64,
            s,
        )
        _erlang_plate(
            "Upper tasset",
            [(78, 904), (148, 896), (171, 918), (215, 957), (192, 966), (144, 962), (103, 943)],
            (144, 934),
            overlap,
            steel,
            41,
            s,
        )
        _erlang_relief(
            "Tasset cloud",
            [
                (128, 996, 2),
                (146, 1008, 8),
                (168, 1012, 9),
                (186, 1001, 10),
                (180, 985, 10),
                (164, 983, 9),
                (157, 992, 5),
                (161, 995, 2),
            ],
            tasset,
            trim,
            s,
        )
        _erlang_relief(
            "Wind tail",
            [(172, 985, 5), (195, 989, 8), (212, 1000, 7), (225, 1003, 5), (239, 1016, 1)],
            tasset,
            trim,
            s,
        )
    _erlang_plate(
        "Pointed apron",
        [
            (-46, 897),
            (46, 897),
            (63, 951),
            (88, 1038),
            (89, 1054),
            (9, 1116),
            (0, 1121),
            (-9, 1116),
            (-89, 1054),
            (-88, 1038),
            (-63, 951),
        ],
        (0, 1014),
        tabard,
        silver,
        48,
    )
    for s in SIDES:
        _erlang_relief(
            "Apron cloud",
            [(0, 1045, 5), (11, 1023, 10), (29, 1020, 10), (46, 1033, 9), (37, 1042, 8), (24, 1038, 3)],
            tabard,
            trim,
            s,
        )
        _erlang_relief("Knot", [(0, 988, 5), (8, 976, 7), (24, 983, 7), (37, 975, 2)], tabard, trim, s)
    _erlang_relief(
        "Cloud heart",
        [(-20, 1033, 2), (-15, 1052, 10), (4, 1062, 11), (21, 1051, 9), (17, 1042, 7), (10, 1044, 1)],
        tabard,
        trim,
        1,
    )
    _band("Steel belt", under, 890, 165, 194, 21, silver, 14)
    _band("Pearl girdle", steel, 890, 166, 197, 14, None, 14)
    _cabochon(C, 905, 222, 52, steel, m["jewel"])
    _mantle(m["cloth"], silver)


def _bolt(x, y, d, size, gold):
    """A beveled lightning emblem, with a bevel small enough to keep the tips."""
    path = [(-7, -23), (19, -25), (5, -5), (23, -6), (-12, 26), (-3, 3), (-23, 4)]
    verts = [(C + x + u * size, y + v * size, d + w) for w in (-8, 4) for u, v in path]
    faces = [list(range(7)), list(range(7, 14))]
    faces.extend((i, (i + 1) % 7, (i + 1) % 7 + 7, i + 7) for i in range(7))
    pin = mesh("Thunderbolt", verts, faces, gold)
    for poly in pin.data.polygons:
        poly.use_smooth = False
    edge = pin.modifiers.new("Soft chamfer", "BEVEL")
    edge.width, edge.segments = 0.006 * size, 3


def _thunder(m):
    violet, gold = m["cloth"], m["gold"]
    plum = material("Amethyst skirt", "8f38bb", 0.66, texture="cloth")
    midnight = material("Storm wrap", "372366", 0.64, texture="cloth")
    _body(violet, m["dark"], 170)
    for s in SIDES:
        _plaque(
            "Cumulus pauldron",
            [
                (84, 781),
                (135, 758),
                (238, 772),
                (260, 790),
                (225, 812),
                (176, 823),
                (127, 840),
                (91, 823),
            ],
            112,
            violet,
            s,
            9,
            16,
        )
        _line(
            "Scalloped gold",
            [
                (84, 821, 126, 5),
                (117, 840, 132, 8),
                (139, 827, 137, 7),
                (165, 828, 140, 8),
                (182, 814, 138, 7),
                (207, 815, 135, 9),
                (257, 784, 123, 2),
            ],
            gold,
            s,
        )
        _cloud(165, 788, 136, 1.1, gold, s, True)
        _skirt(
            "Thunder tunic",
            plum,
            gold,
            [
                (12, 930, 177, 42, 943, 192),
                (52, 931, 169, 76, 1035, 192),
                (97, 928, 149, 116, 1048, 182),
                (128, 925, 122, 174, 1039, 147),
                (148, 921, 97, 235, 1031, 66),
                (162, 916, 19, 241, 1044, 0),
                (130, 916, -103, 191, 1068, -144),
                (75, 919, -142, 107, 1071, -186),
                (28, 919, -153, 42, 1073, -201),
                (-6, 919, -158, -6, 1074, -204),
            ],
            s,
        )
        _cloud(113, 996, lambda x, y: 239 - 0.58 * x + 0.21 * (y - 995), 1.22, gold, s)
        _line(
            "Cloud tip",
            [(149, 1000, 153, 2), (165, 995, 140, 6), (177, 1005, 132, 5), (196, 1007, 112, 1)],
            gold,
            s,
        )
    _bolt(0, 863, 167, 2.2, gold)
    _fit(
        "Amethyst cowl",
        [(C, 695, 0, 150, 115), (C, 755, 0, 190, 162), (C, 804, 0, 156, 183), (C, 843, 0, 97, 163)],
        midnight,
    )
    for k in range(2):
        _line(
            "Folds of silk",
            [
                (-171, 756, 63, 13),
                (-126, 782 + 13 * k, 137, 22),
                (-18, 789 + 38 * k, 180 + 11 * k, 23),
                (66, 789 + 32 * k, 173, 21),
                (159, 746 + 11 * k, 93, 16),
            ],
            midnight,
        )
    _tabard(940, 54, 168, plum, gold)
    _band("Violet sash", midnight, 934, 175, 179, 18)
    _piping("Sash fold", lambda a: (C + 173 * sin(a), 945 + 3 * cos(a), 180 * cos(a)), midnight, 8, 8)
    _piping("Band of light", lambda a: (C + 167 * sin(a), 913 + 8 * cos(a), 173 * cos(a)), gold, 8, 8)
    _cabochon(C, 938, 207, 57, gold, m["jewel"], 0.88)
    _bolt(0, 938, 239, 1.04, gold)


def _brocade(name, cloth, trim, profile, sign):
    # Sample the top and bottom edges with matching knots. A radial lining
    # keeps the fabric thick around the hips; the binding uses the same knots.
    upper = spline([(x, y, d) for x, y, d, *_ in profile], 7)
    lower = spline([(u, v, r) for *_, u, v, r in profile], 7)
    panels = []
    binding = []
    width = 10 if name in ("Celadon overskirt", "Rolling waves") else 8
    for j, (top, hem) in enumerate(zip(upper, lower)):
        row = []
        for a in _angles(24):
            x, y, d = top.lerp(hem, 0.5 - 0.5 * cos(a))
            scale = 1 + 11 * sin(a) / max(1, sqrt(x * x + d * d))
            row.append((C + sign * x * scale, y, d * scale))
        panels.append(row)
        x, y, d = hem
        dx, _, dz = lower[min(j + 1, len(lower) - 1)] - lower[max(0, j - 1)]
        r = width / max(1, sqrt(dx * dx + dz * dz))
        binding.append(
            [
                (C + sign * (x - r * dz * cos(a)), y + width * sin(a), d + r * dx * cos(a))
                for a in _angles(16)
            ]
        )
    _loft(name, panels, cloth, sub=1)
    _loft("Rolled brocade hem", binding, trim, sub=1)

    def face(x, y):
        # Locate an embroidery stitch by its height on the ruled panel.
        last = None
        for a, b in zip(upper, lower):
            t = max(0, min(1, (y - a.y) / max(1, b.y - a.y)))
            u, _, d = a.lerp(b, t)
            d += 22 * sqrt(t * (1 - t))
            if last and last[0] <= x <= u:
                return last[1] + (d - last[1]) * (x - last[0]) / max(0.001, u - last[0])
            last = u, d
        return 179

    return face


def _sage(m):
    jade, gold, ivory = m["cloth"], m["gold"], m["trim"]
    mint = material("Celadon damask", "43b5a4", 0.71, texture="cloth")
    hide = material("Cedar belt", "68371e", 0.65, texture="leather")
    thread = material("Saffron tassel", "ffac15", 0.64, texture="fuzz")
    _body(jade, m["dark"], 185)
    _fit(
        "Long undergown",
        [
            (C, 932, 0, 182, 160),
            (C, 1000, 0, 190, 174),
            (C, 1092, 0, 192, 192),
            (C, 1136, 0, 146, 180),
            (C, 1150, 0, 73, 143),
        ],
        jade,
    )
    _piping("Ivory hem", lambda a: (C + 149 * sin(a), 1117 + 8 * cos(a), 183 * cos(a)), ivory, 4, 6)
    for s in SIDES:
        _cloud(30, 1111, lambda x, y: 186 - 0.004 * x * x, 0.50, ivory, s, True)
    for s in SIDES:
        _brocade(
            "Shoulder mantle",
            jade,
            gold,
            [
                (86, 733, 129, 97, 844, 162),
                (143, 722, 101, 166, 825, 149),
                (197, 744, 57, 254, 792, 88),
                (222, 744, -12, 302, 812, 10),
                (193, 743, -63, 274, 870, -83),
                (161, 733, -90, 207, 862, -145),
                (0, 708, -149, -2, 865, -190),
            ],
            s,
        )
        face = _brocade(
            "Celadon overskirt",
            mint,
            gold,
            [
                (37, 951, 178, 78, 1123, 206),
                (77, 951, 172, 107, 1115, 189),
                (138, 951, 132, 198, 1082, 115),
                (178, 939, 75, 234, 1081, 37),
                (185, 937, 0, 238, 1107, -10),
                (122, 941, -123, 173, 1114, -151),
                (65, 942, -156, 92, 1118, -186),
                (-6, 942, -170, -6, 1119, -202),
            ],
            s,
        )
        _line("Vertical piping", [(37, 955, 181, 8), (59, 1041, 196, 10), (78, 1123, 207, 10)], gold, s)
        _brocade(
            "Green mantle",
            jade,
            gold,
            [
                (8, 942, 181, 38, 956, 191),
                (83, 934, 165, 101, 1003, 186),
                (143, 932, 129, 169, 1016, 158),
                (180, 915, 50, 239, 995, 42),
                (166, 927, -75, 211, 1023, -96),
                (90, 927, -148, 111, 1013, -179),
                (-6, 927, -175, -6, 1014, -203),
            ],
            s,
        )
        _cloud(146, 1052, face, 1.15, ivory, s, True)
        _cloud(104, 1073, face, 0.87, ivory, s)
    _band("Belt of office", hide, 938, 187, 176, 18, gold, 5)
    _cabochon(C, 947, 195, 45, gold, m["jewel"])
    for s in SIDES:
        ball("Silk knot", (C + 6 * s, 1001, 202), (11, 12, 10), gold)
    _fit("Tassel cap", [(C, 1002, 202, 15, 15), (C, 1011, 202, 20, 20), (C, 1018, 202, 14, 14)], gold)
    tassel = _fit(
        "Golden tassel",
        [(C, 1014, 202, 10, 9), (C, 1030, 204, 22, 17), (C, 1088, 220, 44, 35), (C, 1096, 220, 34, 28)],
        thread,
    )
    fur(tassel, 10, 0.32, (0, 1, 0.08))
    for j in range(12):
        a = 2 * pi * j / 12
        sweep(
            "Silk cord",
            [
                (C + w * sin(a), y, d + w * 0.85 * cos(a), r)
                for w, y, d, r in [(14, 1017, 202, 1.5), (28, 1044, 211, 2.5), (39, 1089, 220, 1.7)]
            ],
            thread,
            sides=6,
        )


def _petal_skirt(name, mat, edging, waist, width, hem, ripples, phase):
    # A gathered circle skirt. Folds widen toward the hem, where the fabric
    # rolls back on itself; both sides are present even under the flared edge.
    outer = "scallops" in name

    def panel(a, t, inset):
        wave = cos(ripples * a + phase)
        scallop = 16 * wave * t * t
        w = waist + (width - waist) * t + scallop + inset
        r = (150 if outer else 139) + (66 if outer else 45) * t + scallop + inset
        y = 883 + t * (hem - 883) - t * t * (25 * abs(sin(a)) + 11 * wave)
        return C + w * sin(a), y, r * cos(a)

    rows = [
        [panel(a, t, inset) for a in _angles(160)]
        for t, inset in [
            (0, 0),
            (0.3, 0),
            (0.6, 0),
            (0.8, 0),
            (0.96, 0),
            (0.99, 0),
            (1, 0),
            (1, -6),
            (0.975, -10),
            (0.8, -10),
            (0.56, -10),
            (0.2, -10),
            (0, -10),
        ]
    ]
    _loft(name, rows, mat, sub=1, closed=True)
    _piping("Rolled petal edge", lambda a: panel(a, 0.99, 0), edging, 6, 6)


def _daji(m):
    rose, gold, pink = m["cloth"], m["gold"], m["trim"]
    peach = material("Blossom tips", "ffdbcc", 0.68, texture="fuzz")
    petal = material("Lotus satin", "d6416a", 0.64, texture="cloth")
    bow = material("Berry sash", "a01948", 0.62, texture="cloth")
    _body(rose, m["dark"], 150)
    _petal_skirt("Corolla • petticoat", petal, pink, 134, 235, 1126, 8, 0.7)
    _petal_skirt("Corolla • scallops", pink, peach, 149, 274, 1085, 8, 0.7)
    for s in SIDES:
        _line("Sweetheart neckline", [(0, 802, 180, 4), (34, 770, 174, 6), (88, 757, 135, 9)], gold, s)
        _line(
            "Gilded lapel",
            [(0, 828, 171, 5), (41, 807, 167, 6), (96, 805, 135, 5), (127, 831, 103, 4)],
            gold,
            s,
        )
        _line("Piped armhole", [(97, 755, 101, 8), (108, 799, 134, 8), (128, 860, 121, 8)], gold, s)
        _skirt(
            "Crimson flounce",
            rose,
            gold,
            [
                (28, 879, 170, 43, 899, 184),
                (63, 882, 163, 84, 957, 220),
                (105, 878, 131, 161, 971, 203),
                (134, 883, 72, 213, 972, 139),
                (143, 883, 13, 242, 989, 23),
                (101, 879, -82, 172, 988, -136),
                (0, 880, -158, 0, 997, -204),
            ],
            s,
        )
        _petal("Sash bow", C, 883, 181, s * 1.52, 82, 21, 11, bow)
    _band("Rose sash", bow, 882, 159, 181, 20, gold)
    _tabard(888, 79, 192, rose, gold, True)
    _petal("Sash tail", C, 883, 207, pi, 90, 21, 9, bow)

    def brocade(u, v):
        return 204 + 50 * (v - 888) / 192 - 15 * (u / 79) ** 2

    for s in SIDES:
        _cloud(17, 990, brocade, 0.46, gold, s)
        _cloud(21, 1021, brocade, 0.58, gold, s)
    for i in range(5):
        a = 2 * pi * i / 5
        _petal("Peach blossom", C, 882, 218, a, 49, 16, 10, peach)
        _petal("Petal veins", C, 882, 228, a, 32, 9, 4, petal)
    ball("Flower centre", (C, 882, 234), (13, 13, 8), gold)


def _diamond(y, d, metal, stone):
    for w, h, z, mat in ((48, 56, d, metal), (32, 38, d + 15, stone)):
        _plaque(
            "Sea gem",
            [
                (0, y - h),
                (-w * 0.23, y - h * 0.8),
                (-w, y),
                (0, y + h),
                (w, y),
                (w * 0.24, y - h * 0.8),
            ],
            z,
            mat,
            rim=4,
            bulge=14,
        )


def _aobing(m):
    blue, navy, gold = m["cloth"], m["dark"], m["gold"]
    wave = material("Surf embroidery", "a5d6ff", 0.48, 0.12)
    sea = material("Ripple brocade", "4060cc", 0.53, 0.12, "cloth")
    bright = material("Kingfisher enamel", "5585ec", 0.42, 0.2)
    _body(navy, navy, 175)
    # Staggered lacquer scales sit on the curved cuirass, overlapping from
    # bottom to top so the upper rim of each row is concealed.
    for j in reversed(range(4)):
        for ix in range(-3, 4):
            u = (ix + 0.5 * (j % 2)) * 49
            v = 796 + j * 24
            if abs(u) > 143 - 14 * j:
                continue
            d = 169 - 0.0032 * u * u + (3 - j) * 5
            shape = [
                (u - 27, v - 16),
                (u - 21, v + 12),
                (u, v + 30),
                (u + 21, v + 12),
                (u + 27, v - 16),
            ]
            _plaque(
                "Dragon scale",
                shape,
                lambda x, y, d=d, u=u: d - 0.0064 * u * (x - u),
                bright if (ix + j) % 3 else sea,
                rim=4,
                bulge=4,
            )
            _line(
                "Scale edge",
                [(a, b, d - 0.0064 * u * (a - u) + 5, 2.1) for a, b in shape[1:4]],
                m["trim"],
            )
    _band("Woven belt", navy, 904, 179, 175, 10)
    for s in SIDES:
        _pauldrons(s, blue, gold)
        _line(
            "Gilt gorget",
            [(0, 820, 200, 4), (24, 802, 198, 9), (83, 789, 174, 10), (143, 777, 132, 7)],
            gold,
            s,
        )
        _line("Coat binding", [(129, 810, 156, 7), (149, 854, 118, 8), (173, 889, 80, 6)], gold, s)
        _line("Sea curl", [(45, 905, 177, 5), (79, 885, 156, 6), (169, 885, 88, 2)], gold, s)
        face = _brocade(
            "Rolling waves",
            sea,
            gold,
            [
                (17, 893, 177, 43, 921, 193),
                (67, 891, 166, 86, 1018, 203),
                (125, 891, 128, 161, 1041, 179),
                (151, 897, 88, 213, 1022, 143),
                (175, 897, 21, 260, 1033, 87),
                (159, 900, -48, 276, 1053, 3),
                (129, 900, -115, 226, 1073, -111),
                (59, 895, -158, 100, 1065, -180),
                (-5, 895, -163, -6, 1064, -203),
            ],
            s,
        )
        _brocade(
            "Short tasset",
            navy,
            gold,
            [
                (52, 895, 172, 61, 918, 199),
                (114, 887, 158, 131, 942, 190),
                (173, 881, 78, 213, 936, 100),
                (153, 884, -72, 193, 946, -97),
                (77, 899, -151, 89, 946, -193),
                (-6, 899, -169, -6, 945, -212),
            ],
            s,
        )
        _cloud(135, 989, face, 1.2, wave, s)
        _cloud(192, 1001, face, 0.80, wave, s)
        _petal("Clasp wing", C, 907, 199, s * 1.47, 90, 20, 15, gold)
    _tabard(904, 92, 224, sea, gold)
    _cloud(-5, 1027, lambda x, y: 220 - 0.0018 * x * x, 0.81, wave, 1)
    _cloud(-15, 1063, lambda x, y: 224 - 0.0018 * x * x, 0.81, wave, 1)
    _diamond(910, 217, gold, m["jewel"])


def _burrower(m):
    rust, leather, gold = m["cloth"], m["dark"], m["gold"]
    hide = material("Saddle hide", "613117", 0.57, texture="leather")
    brass = material("Antique brass", "d18636", 0.46, 0.53, "metal")
    silk = material("Persimmon silk", "f86112", 0.63, texture="cloth")
    _body(leather, leather, 199)
    _band("Leather belt", hide, 964, 205, 185, 19)
    for y in (944, 983):
        _piping("Beaded belt edge", lambda a, y=y: (C + 206 * sin(a), y, 186 * cos(a)), leather, 5, 5)
    for s in SIDES:
        _line("Jacket seam", [(0, 921, 162, 6), (44, 863, 164, 7), (102, 787, 136, 7)], hide, s)
        _plaque(
            "Saffron vest",
            [(53, 786), (79, 932), (193, 936), (184, 890), (144, 803)],
            lambda x, y: 182 - 0.0023 * x * x,
            rust,
            s,
            7,
            7,
        )
        _line(
            "Vest binding",
            [
                (53, 813, 181, 4),
                (74, 920, 173, 6),
                (85, 940, 165, 6),
                (175, 939, 108, 6),
                (203, 945, 54, 3),
            ],
            brass,
            s,
        )
        for y in (866, 914):
            ball("Gold button", (C + 100 * s, y, 172), (13, 13, 9), gold)
        _plaque(
            "Shoulder patch",
            [(93, 775), (174, 756), (251, 785), (214, 824), (145, 821)],
            103,
            hide,
            s,
            9,
            14,
        )
        _line(
            "Shoulder binding",
            [(111, 795, 116, 4), (149, 821, 122, 6), (197, 827, 122, 7), (246, 781, 105, 3)],
            brass,
            s,
        )
        for n in range(3):
            ball("Shoulder stud", (C + s * (166 + n * 20), 814 - n * 5, 129), (4, 4, 4), gold)
        _skirt(
            "Leather tasset",
            rust,
            brass,
            [
                (39, 967, 167, 77, 1087, 187),
                (90, 968, 153, 122, 1064, 169),
                (141, 964, 113, 193, 1025, 105),
                (169, 965, 83, 226, 1013, 58),
                (194, 968, 9, 238, 1028, 2),
                (156, 961, -65, 209, 1060, -110),
                (72, 957, -158, 103, 1069, -177),
                (30, 957, -166, 38, 1071, -197),
                (-5, 957, -168, -6, 1072, -200),
            ],
            s,
        )
        _skirt(
            "Tasset flap",
            hide,
            leather,
            [
                (57, 965, 167, 66, 980, 194),
                (105, 958, 150, 139, 1008, 165),
                (158, 957, 98, 207, 988, 99),
                (168, 950, 44, 228, 993, 47),
                (177, 949, -50, 190, 1002, -113),
                (75, 956, -150, 95, 998, -177),
                (-6, 956, -166, -6, 998, -196),
            ],
            s,
        )
        _line(
            "Earth curl",
            [
                (104, 1038, 185, 2),
                (100, 1032, 185, 5),
                (92, 1032, 187, 6),
                (89, 1043, 188, 6),
                (102, 1051, 184, 7),
                (119, 1041, 174, 5),
                (139, 1031, 155, 1),
            ],
            gold,
            s,
        )
        _line(
            "Bound leather edge", [(47, 981, 178, 7), (68, 1036, 188, 7), (81, 1083, 186, 6)], brass, s
        )
        _petal("Belt tab", C, 962, 181, s * pi / 2, 81, 18, 10, brass)
        ball("Belt stud", (C + 95 * s, 963, 166), (8, 8, 7), gold)
    _cabochon(C, 963, 189, 47, brass, gold)
    _diamond(962, 200, gold, m["jewel"])
    # The same knotted scarf cut as Wukong, swept upward by the swing of the hammer.
    _scarf(silk)
    group("Scarf").rotation_euler.y = -0.082


def build(i, m):
    styles = {1: _nezha, 2: _erlang, 3: _thunder, 4: _sage, 5: _daji, 6: _aobing, 7: _burrower}
    styles[i](m)
    sole = material("Sandal leather", "412524", 0.66, texture="leather")
    shoes = {2: m["silver"], 3: m["gold"], 7: m["dark"]}
    feather = material("Peacock down", "087e9e", 0.76, texture="fuzz") if i == 3 else None
    _legs(i, m, shoes.get(i, m["cloth"]), m["silver"] if i == 2 else sole, feather)
