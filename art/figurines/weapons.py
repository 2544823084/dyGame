"""Seven hand-held props in 1254-unit drawing space. All relief is modeled."""

from math import atan2, cos, pi, sin, sqrt

from base import ball, group, material, mesh, spline, stitch, sweep

TAU = 2 * pi


def build(i, grip, slope, m):
    group("Weapon", grip)
    if i == 1:
        return _cosmic_ring(grip, m["gold"])
    if i == 5:
        return _fox_fan(grip, m["gold"])
    shaft = _Shaft(grip, slope)
    if i == 2:
        _celestial_spear(shaft, m["silver"])
    elif i == 3:
        _thunder_rod(shaft, m["gold"])
    elif i == 4:
        _divine_whip(shaft, m["gold"])
    elif i == 6:
        _dragon_fang(shaft, m["silver"])
    elif i == 7:
        _iron_staff(shaft, m["gold"])
    else:
        raise ValueError(i)


def _loop_mesh(name, verts, sides, rows, mat):
    faces = stitch(sides, rows, False)
    last = sides * (rows - 1)
    faces.extend((last + j, last + (j + 1) % sides, (j + 1) % sides, j) for j in range(sides))
    return mesh(name, verts, faces, mat)


def _cosmic_ring(grip, gold):
    """Qiankun ring with twin rolled edges and three inlaid lotus clusters."""
    x, y, z = grip
    cx, rx, ry = x - 133, 133, 141
    honey = material("Qiankun • honey gold", "d88725", 0.36, 0.57, "metal")
    bright = material("Qiankun • pale gold", "ffcf61", 0.3, 0.56, "metal")

    def point(a, r, d):
        return cx + (rx + r) * cos(a), y + (ry + r) * sin(a), z + d

    profile = [(30 * cos(j * TAU / 36), 29 * sin(j * TAU / 36)) for j in range(36)]
    _loop_mesh(
        "Qiankun • solid hoop",
        [point(j * TAU / 144, r, d) for j in range(144) for r, d in profile],
        36,
        144,
        gold,
    )
    for sign in (1, -1):
        for r in (-22.5, 22.5):
            bead = [
                (r + 3.7 * cos(j * TAU / 12), sign * (18 + 3.6 * sin(j * TAU / 12))) for j in range(12)
            ]
            _loop_mesh(
                "Qiankun • rolled edge",
                [point(j * TAU / 144, u, d) for j in range(144) for u, d in bead],
                12,
                144,
                bright,
            )
        # Curved tongues of fire between the three floral ornaments.
        for start in (-pi / 2, pi / 2):
            for direction in (-1, 1):
                path = []
                for a, r, w in [
                    (0.22, -4, 1),
                    (0.35, -8, 5),
                    (0.47, -6, 9),
                    (0.59, 3, 6),
                    (0.71, 6, 3),
                    (0.84, 3, 3),
                    (0.97, -2, 7),
                    (1.04, 0, 5),
                    (1.15, 7, 0.3),
                ]:
                    path.append((*point(start + direction * a, r, sign * 27.6), w, 0.6 * w))
                sweep("Qiankun • fire scroll", path, bright)
        for a in (-pi / 2, pi / 2, pi):
            ox, oy, _ = point(a, 0, 0)
            axis = 0 if a != pi else -pi * 0.42

            def petal(angle, length, width, lift, mat, ox=ox, oy=oy, axis=axis, sign=sign):
                shape = []
                for f, r in [(0, 0.2), (0.15, 0.68), (0.42, 1), (0.66, 0.83), (0.9, 0.34), (1, 0.025)]:
                    u, v = length * f * sin(angle), 16 - length * f * cos(angle)
                    px, py = ox + u * cos(axis) - v * sin(axis), oy + u * sin(axis) + v * cos(axis)
                    shape.append(
                        (px, py, z + sign * (lift + 3 * sin(pi * f)), width * r, width * 0.65 * r)
                    )
                sweep("Qiankun • chased lotus", shape, mat, 20, 4)

            for direction in (-1, 1):
                petal(direction * 1.18, 51, 10, 25, honey)
                petal(direction * 1.14, 50, 9, 29, gold)
                petal(direction * 0.72, 47, 10.5, 32, bright)
            petal(0, 45, 13, 35, gold)
            ball(
                "Lotus seed",
                (ox - 15 * sin(axis), oy + 15 * cos(axis), z + sign * 32),
                (5, 5, 6),
                bright,
                segments=20,
                rings=12,
            )


class _Shaft:
    """Right-handed local frame specified by the fist and the prop's inclination."""

    def __init__(self, grip, slope):
        self.x, self.y, self.z = grip
        self.c = 1 / sqrt(1 + slope * slope)
        self.s = slope * self.c
        self.floor = (1199.5 - self.y) / self.c

    def at(self, u, h, d):
        return self.x + u * self.c + h * self.s, self.y + h * self.c - u * self.s, self.z + d

    def polar(self, a, h, r):
        return self.at(r * sin(a), h, r * cos(a))

    def turn(self, name, profile, mat, n=48):
        verts = [self.polar(j * TAU / n, h, r) for h, r in profile for j in range(n)]
        return mesh(name, verts, stitch(n, len(profile)), mat)

    def bead(self, name, y, r, w, mat):
        self.turn(
            name,
            [
                (y + w * f, r - d * w)
                for f, d in [
                    (-0.55, 0.55),
                    (-0.49, 0.31),
                    (-0.37, 0.10),
                    (-0.18, 0.02),
                    (0, 0),
                    (0.18, 0.02),
                    (0.37, 0.10),
                    (0.49, 0.31),
                    (0.55, 0.55),
                ]
            ],
            mat,
        )

    def cord(self, name, a0, h0, h1, r, pitch, width, mat):
        # Rounded cord following a helix. Even at the sides its section stays circular.
        steps = max(3, int(abs((h1 - h0) / pitch) * 48))
        verts = []
        for j in range(steps + 1):
            h = h0 + (h1 - h0) * j / steps
            a = a0 + (h - h0) * TAU / pitch
            for k in range(10):
                t = TAU * k / 10
                verts.append(self.polar(a, h + width * cos(t), r + width * sin(t)))
        mesh(name, verts, stitch(10, steps + 1), mat)

    def grip_wrap(self, start, end, r, mat, seam):
        self.turn("Bound grip", [(start, r), (end, r)], mat)
        for sign in (-1, 1):
            for phase in (0, pi):
                self.cord(
                    "Cross-wound binding",
                    phase + sign * 0.45,
                    start,
                    end,
                    r - 0.65,
                    sign * 82,
                    1.65,
                    seam,
                )


def _blade(name, rails, center, mat, side=None):
    """Loft bevels from the two cutting edges over a raised, forged midrib.

    Stations contain three XY pairs (edge, ridge, edge) and half-thickness.
    Both faces are modeled. The rolling bevel gets narrower near the tips.
    """
    lines = [spline([(p[k], p[k + 1], p[6]) for p in rails], 5) for k in (0, 2, 4)]
    profile = [
        (-1, 0),
        (-0.987, 0.11),
        (-0.91, 0.23),
        (-0.58, 0.54),
        (-0.065, 0.96),
        (0, 1),
        (0.065, 0.96),
        (0.58, 0.54),
        (0.91, 0.23),
        (0.987, 0.11),
        (1, 0),
    ]
    profile += [(t, -z) for t, z in reversed(profile[1:-1])]
    verts = []
    for a, b, c in zip(*lines):
        for t, z in profile:
            p = b.lerp(a if t < 0 else c, abs(t))
            verts.append(center(p.x, p.y, max(0.6, p.z) * z))
    obj = mesh(name, verts, stitch(len(profile), len(lines[0])), mat)
    if side:
        obj.data.materials.append(side)
        for f in obj.data.polygons:
            if f.index % len(profile) in (0, 1, 8, 9, 10, 11, 18, 19):
                f.material_index = 1
    return obj


def _celestial_spear(s, silver):
    """Erlang's double-ground spear. The ridge and hollows are cut on both faces."""
    blue = material("Celestial spear • indigo leather", "303da3", 0.42, 0.12, "leather")
    seam = material("Celestial spear • indigo piping", "1b2364", 0.45, 0.14)
    frost = material("Celestial spear • honed silver", "dedbea", 0.245, 0.63, "metal")
    steel = material("Celestial spear • argent", "b1a9bd", 0.31, 0.65, "metal")
    dusk = material("Celestial spear • satin facet", "968da6", 0.37, 0.57, "metal")
    shade = material("Celestial spear • recessed steel", "6d637c", 0.36, 0.62, "metal")
    s.grip_wrap(-203, 236, 25, blue, seam)
    s.turn(
        "Spear socket",
        [
            (-295, 31),
            (-279, 34),
            (-274, 36),
            (-265, 42),
            (-255, 45),
            (-242, 45),
            (-230, 42),
            (-225, 35),
            (-219, 28),
            (-202, 27),
            (-190, 25),
        ],
        steel,
    )
    for h, r, w in [(-289, 42, 24), (-226, 41, 13), (-195, 34, 20)]:
        s.bead("Spear • silver collar", h, r, w, steel)
        s.bead("Spear • collar highlight", h - w * 0.36, r - 0.85, 3.8, frost)
        s.bead("Spear • turned recess", h + w * 0.45, r - 3, 3.5, shade)
    for sign in (-1, 1):
        for facing in (-1, 1):
            for base_r, mat, radius in [(43, shade, 1.55), (45.5, silver, 1)]:
                path = []
                for u, h, r in [
                    (0, -233, 0.4),
                    (8, -253, 3.8),
                    (13, -261, 4.3),
                    (24, -265, 4.3),
                    (34, -259, 4.5),
                    (38, -250, 4.5),
                    (34, -241, 4.5),
                    (24, -238, 4.5),
                    (17, -244, 4.5),
                    (18, -251, 4.5),
                    (24, -254, 4),
                    (28, -250, 0.9),
                ]:
                    path.append((*s.at(sign * u, h, facing * sqrt(base_r**2 - u * u)), r * radius))
                sweep("Spear • paired cloud volutes", path, mat)
    end = s.floor
    s.turn(
        "Spear • tapered heel",
        [(224, 26), (258, 28), (276, 29), (288, 32), (end - 9, 9), (end - 2, 5), (end, 1)],
        steel,
    )
    for h, r, w in [(233, 33, 22), (264, 36, 24)]:
        s.bead("Spear • heel ring", h, r, w, steel)
        s.bead("Spear • heel fillet", h - w * 0.35, r - 0.8, 3.8, frost)

    def p(x, y, d):
        return s.x + x - 250, s.y + y - 838, s.z + d

    def forge(name, rails, pose, flank=False, taper=False):
        # Two broad, nearly planar facets, a steep crease beside the midrib,
        # and a hollow grind between the crease and each polished cutting edge.
        section = [
            (-1, 0),
            (-0.974, 0.105),
            (-0.895, 0.19),
            (-0.52, 0.425),
            (-0.17, 0.74),
            (-0.065, 0.95),
            (-0.022, 0.993),
            (0, 1),
            (0.022, 0.993),
            (0.065, 0.95),
            (0.17, 0.74),
            (0.52, 0.425),
            (0.895, 0.19),
            (0.974, 0.105),
            (1, 0),
        ]
        section += [(t, -z) for t, z in reversed(section[1:-1])]
        slots = [frost, steel, dusk, shade, silver]
        # Band indices progress along the cross-section, independent of face winding.
        bands = (
            [4, 0, 1, 1, 2, 0, 4, 4, 0, 3, 2, 2, 0, 4]
            if not flank
            else [4, 0, 1, 2, 3, 0, 4, 4, 0, 3, 1, 1, 0, 4]
        )
        bands += bands[::-1]
        count = len(section)
        curves = [spline([(r[k], r[k + 1], r[6]) for r in rails], 1 if taper else 5) for k in (0, 2, 4)]
        verts = []
        for row, (a, b, c) in enumerate(zip(*curves)):
            for t, z in section:
                q = b.lerp(a if t < 0 else c, abs(t))
                # Preserve a true flat ground plane up to the shoulder.
                if taper and row <= 3 and 0.17 <= abs(t) < 0.974:
                    z = (1 if z > 0 else -1) * (1 - 0.93 * abs(t))
                verts.append(pose(q.x, q.y, max(0.35, q.z) * z))
        obj = mesh(name, verts, stitch(count, len(curves[0])), slots[0])
        for mat in slots[1:]:
            obj.data.materials.append(mat)
        for face in obj.data.polygons:
            rings = [v // count for v in face.vertices]
            if min(rings) == max(rings):
                face.use_smooth = False
                continue
            edge = {v % count for v in face.vertices}
            band = count - 1 if count - 1 in edge and 0 in edge else min(edge)
            face.material_index = bands[band]
            if taper and min(rings) < 3:
                face.use_smooth = False
            if taper and min(rings) == 3:
                face.material_index = 3 if band % 14 in (2, 3, 10, 11) else 1
        return obj

    # Tight changes of section establish the two angular shoulders of the head.
    forge(
        "Three-point spear • axial diamond",
        [
            (187.7, 172, 188.5, 170, 189.3, 172, 1.1),
            (180, 210, 190.6, 209, 201, 209, 8.4),
            (165, 285, 194.1, 283, 226, 282, 22.4),
            (150.5, 356, 197.8, 349, 248, 350, 34.8),
            (154, 358, 198.6, 355, 244.5, 353, 31.2),
            (163, 366, 199.5, 366, 237, 361, 24.7),
            (171, 379, 201, 378, 232, 376, 21.5),
            (175, 393, 202, 391, 230, 390, 20.8),
            (177, 414, 203.5, 412, 230, 405, 21.6),
            (174, 434, 205, 430, 236, 428, 23.8),
            (163, 450, 207, 447, 250, 443, 27),
            (157, 468, 210, 466, 261, 462, 29),
            (174, 492, 214, 493, 250, 489, 31),
            (183, 513, 216, 514, 246, 510, 28),
            (187, 550, 220, 546, 249, 544, 25),
        ],
        p,
        taper=True,
    )

    for sign in (-1, 1):

        def wing(x, y, d, sign=sign):
            return p(x, y, d) if sign < 0 else p(408 + 0.14 * (y - 388) - x, y - 0.105 * (208 - x), d)

        forge(
            "Three-point spear • swept crescent",
            [
                (109, 383, 110, 381, 111, 383, 1),
                (98, 407, 108, 411, 116, 410, 8),
                (89, 441, 108, 444, 126, 438, 16),
                (86, 475, 115, 468, 148, 457, 21),
                (88, 495, 116, 483, 149, 502, 21),
                (96, 523, 112, 508, 121, 519, 13),
                (108, 546, 115, 541, 119, 543, 6),
                (118, 559, 119, 560, 120, 557, 1),
            ],
            wing,
            True,
        )
        forge(
            "Three-point spear • hollow-ground wing",
            [
                (110, 424, 108, 466, 111, 522, 12),
                (125, 438, 122, 465, 122, 520, 17),
                (149, 454, 149, 472, 140, 507, 22),
                (168, 447, 170, 471, 161, 508, 25),
                (180, 430, 187, 472, 180, 524, 26),
                (190, 412, 200, 473, 190, 550, 24),
                (202, 447, 209, 486, 214, 547, 24),
            ],
            wing,
            True,
        )
        for facing in (-1, 1):
            # Swept upper and lower flutes turn into the V-shaped plumes over the socket.
            for branch in [
                [
                    (110, 389, 1, 0.4),
                    (111, 420, 11, 2),
                    (122, 451, 17, 4),
                    (146, 467, 23, 4.5),
                    (172, 463, 25, 5),
                    (191, 444, 22, 5),
                    (201, 403, 21, 1.3),
                ],
                [
                    (117, 550, 4, 0.5),
                    (113, 521, 10, 2),
                    (120, 498, 20, 3.8),
                    (144, 483, 22, 4.5),
                    (169, 488, 23, 5),
                    (191, 508, 19, 5),
                    (201, 548, 17, 4),
                ],
                [
                    (215, 548, 26, 3),
                    (207, 514, 30, 6),
                    (198, 493, 31, 8),
                    (189, 480, 29, 8),
                    (188, 472, 26, 2),
                ],
            ]:
                for d0, width, mat in [(-2, 1.48, shade), (1.5, 1, frost)]:
                    sweep(
                        "Spear • chased flute",
                        [
                            (*wing(x, y, facing * (d + d0)), r * width, r * 0.8 * width)
                            for x, y, d, r in branch
                        ],
                        mat,
                    )
    for sign in (-1, 1):
        forge(
            "Spear • central lozenge",
            [
                (205, 428, 206, 424, 207, 427, 1),
                (195, 467, 210, 465, 225, 463, 12),
                (210, 495, 213, 499, 215, 493, 2),
            ],
            lambda x, y, d, sign=sign: p(x, y, sign * (24 + d)),
        )


def _flat_relief(name, outline, project, mat, bevel):
    """A solid raised emblem with a rounded rim and broad planar faces."""
    n = len(outline)
    verts = [project(x, y, d) for d in (0, 1) for x, y in outline]
    obj = mesh(name, verts, stitch(n, 2), mat)
    mod = obj.modifiers.new("Soft cast edges", "BEVEL")
    mod.width = bevel / 300
    mod.segments = 3
    mod.harden_normals = True
    obj.modifiers.new("Polished faces", "WEIGHTED_NORMAL")
    return obj


def _scrolls(s, h, r, scale, mat):
    for facing in (1, -1):
        for side in (1, -1):
            path = []
            for x, y, w in [
                (60, 21, 2),
                (58, 4, 7),
                (47, -16, 8),
                (27, -21, 10),
                (10, -10, 10),
                (9, 7, 10),
                (23, 17, 9),
                (36, 12, 8),
                (36, 1, 7),
                (28, 0, 2),
            ]:
                path.append(
                    (
                        *s.polar(
                            (pi if facing < 0 else 0) + side * x * scale / r, h + y * scale, r - 1
                        ),
                        w * scale,
                    )
                )
            sweep("Thunderbolt • gilt cloud", path, mat)


def _thunder_rod(s, gold):
    """Two differently flared sockets and lightning emblems above cloud bosses."""
    amber = material("Lightning • warm gold", "dc8e20", 0.4, 0.54, "metal")
    sun = material("Lightning • yellow gold", "ffda38", 0.28, 0.54, "metal", 0.11)
    s.turn("Golden baton", [(-365, 27), (201, 27)], gold)
    s.turn(
        "Thunder • flared crown",
        [
            (-570, 3),
            (-568, 30),
            (-561, 51),
            (-550, 62),
            (-531, 63),
            (-512, 61),
            (-410, 47),
            (-383, 45),
            (-367, 33),
            (-339, 32),
            (-331, 25),
        ],
        amber,
    )
    s.turn(
        "Thunder • crown dome",
        [(-571, 2), (-570, 20), (-566, 40), (-558, 54), (-547, 62), (-540, 61)],
        gold,
    )
    for y, r, w in [(-540, 72, 28), (-385, 54, 25), (-341, 42, 21)]:
        s.bead("Thunder • rolled collar", y, r, w, gold)
    end = s.floor - 5.5
    s.turn(
        "Thunder • heel socket",
        [
            (169, 27),
            (184, 36),
            (196, 43),
            (220, 43),
            (end - 55, 51),
            (end - 21, 48),
            (end - 10, 35),
            (end - 2, 16),
            (end, 1),
        ],
        amber,
    )
    s.turn(
        "Thunder • heel dome",
        [(end - 38, 54), (end - 26, 52), (end - 15, 44), (end - 6, 33), (end - 1, 19), (end + 2, 5)],
        gold,
    )
    for y, r, w in [(184, 43, 19), (209, 48, 21), (end - 40, 61, 26)]:
        s.bead("Thunder • heel ring", y, r, w, gold)
    for height, k, depth in [(-523, 1, 62), (205, 0.84, 47)]:
        bolt = [(3, 0), (40, 0), (10, 35), (37, 35), (-25, 99), (-3, 49), (-32, 49)]
        for sign in (1, -1):

            def project(u, v, d, depth=depth, height=height, k=k, sign=sign):
                z = depth + (-0.125 if height < 0 else 0.105) * v + 7 * d - 12 * (1 - d)
                return s.at(k * u, height + k * v, sign * z)

            _flat_relief("Lightning flash", bolt, project, sun, 3.0)
    _scrolls(s, -422, 50, 1, gold)
    _scrolls(s, end - 72, 49, 0.8, gold)


def _tassel(x, y, z, length, radius, color, gold):
    """Silk gathered under a bead cap, flaring into individual strands."""
    silk = material("Silk fringe", color, 0.69, texture="cloth")
    ball("Tassel cap", (x, y, z), (radius * 0.43, 11, radius * 0.43), gold, segments=32, rings=14)
    sweep(
        "Tassel body",
        [
            (x, y + 4, z, radius * 0.3),
            (x, y + length * 0.3, z, radius * 0.57),
            (x - 2, y + length * 0.74, z, radius * 0.82),
            (x - 3, y + length * 0.98, z, radius * 0.86),
        ],
        silk,
        sides=32,
    )
    for i in range(38):
        a = TAU * i / 38
        bend = sin(7 * a) * 0.06
        path = []
        for f, k in [
            (0, 0.22),
            (0.19, 0.48),
            (0.48, 0.71),
            (0.78, 0.87),
            (1 + sin(13 * a) * 0.024, 0.92),
        ]:
            rr = radius * k * (1 + 0.034 * sin(9 * a))
            path.append(
                (
                    x + cos(a + bend * f) * rr - 3 * f,
                    y + length * f,
                    z + sin(a + bend * f) * rr,
                    1.7 + 1.2 * f,
                )
            )
        sweep("Silk strand", path, silk, sides=7, steps=3)


def _divine_whip(s, gold):
    """The ritual wooden baton has five cast scroll collars and a jade pendant."""
    wood = material("Jujube heartwood", "a6552a", 0.53, texture="leather")
    leather = material("Oxhide binding", "512721", 0.64, texture="leather")
    bronze = material("Whip • repoussé ground", "c77620", 0.38, 0.61, "metal")
    jade = material("Whip • green jade", "2bc891", 0.21, 0.12, glow=0.06)
    # Stretch the wood grain parallel to the axis of the handle.
    nodes, links = wood.node_tree.nodes, wood.node_tree.links
    uv = nodes.new("ShaderNodeTexCoord")
    uv.location = (-1060, 440)
    rot = nodes.new("ShaderNodeVectorRotate")
    rot.location = (-850, 440)
    rot.inputs["Axis"].default_value = (0, 1, 0)
    rot.inputs["Angle"].default_value = atan2(s.s, s.c)
    scale = nodes.new("ShaderNodeVectorMath")
    scale.location = (-620, 440)
    scale.operation = "MULTIPLY"
    scale.inputs[1].default_value = (31, 31, 1.6)
    grain = nodes.new("ShaderNodeTexNoise")
    grain.location = (-410, 440)
    grain.inputs["Scale"].default_value = 1
    grain.inputs["Detail"].default_value = 3.5
    dye = nodes.new("ShaderNodeValToRGB")
    dye.location = (-170, 440)
    dye.color_ramp.elements[0].color = (0.135, 0.021, 0.008, 1)
    dye.color_ramp.elements[1].color = (0.61, 0.192, 0.044, 1)
    for a, b in [
        (uv.outputs["Object"], rot.inputs["Vector"]),
        (rot.outputs[0], scale.inputs[0]),
        (scale.outputs[0], grain.inputs[0]),
        (grain.outputs[0], dye.inputs[0]),
        (dye.outputs[0], nodes["Principled BSDF"].inputs["Base Color"]),
    ]:
        links.new(a, b)
    s.turn("Hardwood core", [(-424, 33), (-385, 33), (-73, 30), (-58, 26)], wood)
    s.turn("Whip • dome", [(-459, 2), (-457, 17), (-451, 29), (-443, 36), (-435, 38), (-421, 37)], gold)
    for j, y in enumerate([-407, -318, -235, -150, -68]):
        r = 39 - j * 0.42
        s.turn(
            "Whip • recessed collar",
            [(y - 22, r - 7), (y - 18, r), (y + 18, r), (y + 22, r - 7)],
            bronze,
        )
        for dy in (-17, 17):
            s.bead("Whip • raised border", y + dy, r + 3.3, 10, gold)
        for k in range(6):
            path = []
            for a, v, w in [
                (-0.58, 4, 2),
                (-0.5, -4, 3.8),
                (-0.34, -9, 4),
                (-0.12, -6, 4),
                (0, 4, 4),
                (0.18, 8, 4),
                (0.38, 6, 4),
                (0.4, -2, 3.3),
                (0.28, -5, 3),
                (0.19, -1, 0.5),
            ]:
                path.append((*s.polar(k * TAU / 6 + a, y + v, r - 0.5), w))
            sweep("Whip • chased wave", path, gold, sides=10, steps=3)
    s.turn("Hide grip", [(-65, 25), (130, 23)], leather)
    s.cord("Spiral binding", 0, -52, 126, 23, 19, 2.6, leather)
    s.turn("Whip • knob", [(121, 22), (124, 26), (134, 28), (144, 23), (150, 14), (151, 4)], gold)
    x, y, z = s.at(0, 147, 0)
    ball("Pendant loop", (x, y + 7, z), (9, 13, 9), gold, segments=24, rings=12)
    ball("Pendant • jade bead", (x, y + 34, z), (20, 20, 20), jade)
    _tassel(x, y + 58, z, 86, 34, "059862", gold)


def _fox_fan(grip, gold):
    """Pleated silk, gilt guards, a carved fox and a flowering plum branch."""
    from monkey import patch

    ox, oy, oz = grip
    peach = material("Fan • shell pink", "ffd8bc", 0.66, texture="cloth")
    silk = material("Fan • blush silk", "ffecdb", 0.62, texture="cloth")
    wine = material("Fan • lacquered ribs", "962435", 0.43, 0.15, "leather")
    coral = material("Fan • cinnabar", "dd1646", 0.52, glow=0.06)
    rose = material("Fan • petals", "ff4256", 0.46, glow=0.04)
    bark = material("Fan • plum branch", "713026", 0.55)

    # Interpolate the scallop in polar coordinates from the pivot. The handle
    # stays in the palm even though the open leaf extends farther to the right.
    def angle(x, y):
        return atan2(x - ox, oy - y)

    guide = [
        (791, 774),
        (805, 743),
        (843, 692),
        (891, 650),
        (956, 616),
        (1024, 603),
        (1087, 612),
        (1143, 646),
        (1175, 683),
        (1188, 720),
    ]
    arc = spline(guide, 16)
    angles = [angle(*p) for p in arc]
    a0, a1 = angles[0], angles[-1]
    folds = 14

    def sheet(x, y):
        r = sqrt((x - ox) ** 2 + (y - oy) ** 2)
        a = angle(x, y)
        return oz + 7 + 7 * sin(a + 0.5) + r * 0.011 * cos(TAU * folds * (a - a0) / (a1 - a0))

    def ray(t, fraction, offset=0):
        a = a0 + (a1 - a0) * t
        index = max(1, next((j for j, b in enumerate(angles) if b >= a), len(angles) - 1))
        p = arc[index - 1].lerp(
            arc[index], (a - angles[index - 1]) / (angles[index] - angles[index - 1])
        )
        x, y = ox + fraction * (p.x - ox), oy + fraction * (p.y - oy)
        return x, y, sheet(x, y) + offset

    def panel(name, start, end, inside, outside, thickness, mat, steps, offset=0):
        verts = []
        for j in range(steps + 1):
            t = start + (end - start) * j / steps
            for f, d in [(inside, 0), (outside, 0), (outside, -thickness), (inside, -thickness)]:
                verts.append(ray(t, f, d + offset))
        return mesh(name, verts, stitch(4, steps + 1), mat)

    # The openwork beneath the paper is a separate lacquered backing.
    panel("Fan • red lining", 0, 1, 0.028, 0.42, 9, wine, 112, -6)
    for j in range(folds * 2):
        panel(
            "Fan • silk pleat",
            j / (2 * folds),
            (j + 1) / (2 * folds),
            0.38,
            1,
            5,
            peach if j % 2 == 0 else silk,
            5,
        )
    for j in range(9):
        t = j / 8
        outer = j in (0, 8)
        length = 1 if outer else 0.38
        w = 9 if outer else 5
        points = [
            (*ray(t, f * length, 2 if outer else -4), w, w * 0.85)
            for f in (0.01, 0.06, 0.4, 0.85, 0.98, 1)
        ]
        sweep("Fan • gilt guard" if outer else "Fan • bamboo rib", points, gold, 16, 3)
    for radius, mat in [(1, silk), (0.38, gold)]:
        sweep("Fan • welt", [(*ray(j / 112, radius, -1), 1.8) for j in range(113)], mat, 10, 2)

    # Low relief follows the changing surface of the pleats. The ornament has
    # a solid underside embedded in the paper instead of a transparent decal.
    def stroke(label, coords, mat, lift=0.6, thickness=1.6):
        path = spline(coords, 5)
        sweep(label, [(x, y, sheet(x, y) + lift, r, thickness) for x, y, r in path], mat, 10, 2)

    for twig in [
        [
            (843, 774, 1),
            (873, 753, 5),
            (902, 744, 4),
            (941, 724, 5),
            (958, 691, 4),
            (989, 674, 3),
            (1015, 631, 0.6),
        ],
        [(937, 722, 3), (970, 728, 3), (1002, 726, 2), (1032, 715, 2), (1048, 700, 0.6)],
        [(892, 748, 2), (905, 725, 3), (912, 697, 0.6)],
        [(901, 739, 2), (882, 718, 0.7)],
        [(977, 682, 2), (1001, 678, 0.9)],
        [(997, 661, 2), (987, 645, 0.4)],
        [(998, 659, 2), (1017, 647, 0.8)],
    ]:
        stroke("Fan • plum branch", twig, bark)
    for x, y, k in [(865, 754, 1), (946, 722, 1), (958, 689, 0.8), (1026, 717, 1)]:
        for j in range(5):
            a = j * TAU / 5 - 0.25
            petal = [
                (x + sin(a) * r * k, y - cos(a) * r * k, w * k)
                for r, w in [(0, 1), (7, 5), (13, 7), (18, 5), (20, 0.6)]
            ]
            stroke("Fan • plum blossom", petal, coral if j % 2 else rose, 2.4, 2.55)
        ball("Fan • pollen", (x, y, sheet(x, y) + 4), (4.8, 4.8, 3.8), gold, segments=16, rings=10)
    for x, y in [(884, 718), (912, 699), (987, 645), (1015, 646), (1001, 678), (984, 729)]:
        ball("Fan • plum bud", (x, y, sheet(x, y) + 1), (7.5, 7.5, 4), coral, segments=16, rings=10)

    def motif(label, shape, mat=coral):
        patch("Fan • " + label, shape, sheet, mat, rim=1.5, bulge=1, steps=4, rings=6)

    motif(
        "fox mask",
        [
            (1054, 662),
            (1064, 658),
            (1070, 649),
            (1085, 646),
            (1093, 655),
            (1090, 665),
            (1080, 676),
            (1073, 667),
            (1061, 665),
        ],
    )
    motif("near ear", [(1069, 650), (1074, 634), (1084, 650)])
    motif("far ear", [(1080, 649), (1095, 640), (1091, 656)])
    stroke(
        "Fan • fox body",
        [
            (1080, 662, 6),
            (1081, 675, 10),
            (1088, 688, 15),
            (1106, 686, 12),
            (1120, 681, 9),
            (1126, 694, 8),
            (1119, 709, 3),
            (1109, 714, 0.4),
        ],
        coral,
        1.8,
        2.5,
    )
    stroke(
        "Fan • fox tail",
        [
            (1104, 683, 4),
            (1123, 682, 13),
            (1136, 691, 14),
            (1136, 705, 9),
            (1126, 715, 4),
            (1114, 718, 0.15),
        ],
        rose,
        2.2,
        3.5,
    )
    stroke("Fan • fox paw", [(1090, 687, 6), (1083, 705, 3.4), (1071, 718, 1)], coral, 1.1, 2)
    stroke("Fan • fox eye", [(1070, 659, 0.3), (1073, 657, 1.3), (1076, 659, 0.3)], silk, 3.6, 1.2)
    ball("Fan • hinge", grip, (23, 24, 19), gold, segments=28, rings=16)
    sweep(
        "Fan • pendant cord",
        [(ox, oy, oz, 5), (ox + 4, oy + 35, oz, 4), (ox + 8, oy + 114, oz, 4)],
        gold,
    )
    ball("Fan • pendant bead", (ox + 7, oy + 76, oz), (16, 16, 16), gold)
    _tassel(ox + 8, oy + 111, oz, 96, 29, "d7083f", gold)


def _dragon_fang(s, silver):
    """A curved fang and unequal crescent flukes over a blue steel socket."""
    ocean = material("Halberd • ocean-blue hide", "155790", 0.47, 0.16, "leather")
    seam = material("Halberd • dark binding", "132845", 0.48, 0.1)
    blue = material("Halberd • tempered blue steel", "779cd3", 0.32, 0.57, "metal", 0.04)
    pale = material("Halberd • ice", "badffd", 0.29, 0.47, "metal", 0.07)
    shadow = material("Halberd • folded steel", "6b749d", 0.34, 0.63, "metal", 0.06)
    s.grip_wrap(-288, 233, 24, ocean, seam)
    s.turn(
        "Halberd • neck",
        [(-354, 29), (-338, 33), (-325, 26), (-300, 25), (-276, 28), (-269, 22)],
        silver,
    )
    for y, r, w in [(-341, 39, 22), (-296, 34, 21), (-278, 27, 10)]:
        s.bead("Halberd • upper fillet", y, r, w, silver)
    s.turn(
        "Halberd • foot",
        [
            (219, 22),
            (235, 26),
            (251, 25),
            (264, 20),
            (283, 21),
            (300, 26),
            (s.floor - 9, 8),
            (s.floor - 2, 4),
            (s.floor, 1.2),
        ],
        silver,
    )
    for y, r, w in [(226, 28, 16), (244, 31, 16), (300, 30, 15)]:
        s.bead("Halberd • lower fillet", y, r, w, silver)

    def p(x, y, d):
        return s.x + x - 265, s.y + y - 825, s.z + d

    _blade(
        "Dragon fang • recurved tip",
        [
            (203, 126, 206, 123, 207, 125, 1),
            (176, 182, 195, 173, 203, 175, 10),
            (153, 253, 184, 231, 207, 248, 19),
            (144, 296, 182, 273, 216, 294, 22),
            (157, 295, 188, 303, 243, 345, 22),
            (170, 323, 195, 341, 231, 353, 21),
            (167, 359, 192, 365, 234, 382, 24),
            (151, 386, 192, 382, 255, 401, 26),
            (166, 416, 208, 416, 260, 422, 28),
            (172, 446, 210, 451, 245, 457, 26),
            (185, 491, 217, 488, 244, 483, 20),
        ],
        p,
        blue,
        silver,
    )
    _blade(
        "Dragon fang • swept moon",
        [
            (138, 346, 139, 344, 140, 346, 1),
            (106, 365, 121, 359, 129, 368, 9),
            (84, 395, 105, 385, 127, 392, 15),
            (69, 434, 96, 416, 136, 407, 20),
            (63, 478, 87, 449, 128, 429, 21),
            (69, 516, 89, 490, 113, 482, 17),
            (83, 554, 98, 536, 109, 528, 12),
            (103, 590, 111, 578, 115, 573, 6),
            (123, 610, 124, 610, 124, 608, 1),
        ],
        p,
        pale,
        silver,
    )
    _blade(
        "Dragon fang • moon socket",
        [
            (111, 391, 104, 424, 89, 480, 12),
            (129, 401, 119, 434, 112, 485, 18),
            (146, 410, 143, 433, 141, 463, 22),
            (163, 399, 167, 428, 166, 464, 23),
            (180, 371, 188, 432, 181, 486, 19),
            (205, 401, 201, 457, 205, 488, 18),
        ],
        p,
        blue,
        shadow,
    )
    _blade(
        "Dragon fang • return hook",
        [
            (257, 378, 258, 377, 259, 379, 1),
            (255, 394, 263, 395, 266, 393, 6),
            (239, 410, 255, 415, 279, 419, 14),
            (216, 418, 242, 424, 282, 441, 18),
            (222, 445, 235, 436, 278, 456, 16),
            (240, 474, 235, 452, 247, 453, 9),
            (242, 481, 243, 482, 244, 481, 2),
        ],
        p,
        blue,
        silver,
    )
    # Sculpted ribs on both sides turn back into a miniature breaking wave.
    for side in (-1, 1):
        paths = [
            [
                (153, 384, 3, 0.6),
                (186, 359, 19, 6),
                (194, 322, 23, 5),
                (184, 273, 23, 2),
                (186, 225, 17, 1.5),
                (198, 160, 6, 0.2),
            ],
            [
                (126, 390, 3, 1),
                (132, 407, 15, 4),
                (154, 413, 20, 6),
                (173, 405, 20, 8),
                (175, 392, 21, 5),
                (157, 386, 17, 0.5),
            ],
            [
                (157, 386, 9, 1),
                (181, 384, 21, 7),
                (198, 396, 24, 9),
                (198, 416, 27, 9),
                (187, 428, 24, 8),
                (173, 425, 20, 4),
                (170, 419, 17, 0.6),
            ],
            [
                (237, 343, 4, 0.3),
                (218, 344, 12, 7),
                (211, 362, 19, 7),
                (226, 393, 25, 9),
                (221, 418, 26, 8),
                (216, 437, 26, 6),
                (222, 456, 26, 2),
            ],
            [
                (97, 514, 12, 0.4),
                (101, 476, 19, 3),
                (114, 451, 21, 4),
                (143, 435, 24, 5),
                (176, 441, 25, 7),
                (191, 457, 22, 7),
                (192, 477, 15, 1),
            ],
            [
                (256, 383, 1, 0.5),
                (254, 407, 16, 6),
                (228, 419, 27, 7),
                (219, 443, 28, 9),
                (224, 465, 24, 8),
                (235, 479, 18, 1),
            ],
            [(281, 453, 2, 0.2), (267, 426, 15, 4), (248, 421, 21, 7), (231, 428, 26, 5)],
        ]
        for path in paths:
            sweep("Halberd • wave crest", [(*p(x, y, side * d), r) for x, y, d, r in path], silver)


def _iron_staff(s, gold):
    """Tu Xingsun's forged club, with riveted collars and copper rims."""
    iron = material("Staff • hammered iron", "514c58", 0.45, 0.68, "metal", 0.035)
    brass = material("Staff • burnished brass", "cb894b", 0.4, 0.67, "metal")
    copper = material("Staff • beaten copper", "d07242", 0.34, 0.61, "metal")
    hide = material("Staff • leather", "603223", 0.61, 0.02, "leather")
    seam = material("Staff • leather edge", "412017", 0.68, 0.01, "leather")

    # Staggered, shallow hammer marks across the two visible lengths of iron.
    def forge(start, end, ra, rb):
        n = 24
        rows = 1 + round((end - start) / 11)
        verts = []
        for k in range(rows):
            t = k / (rows - 1)
            h = start + t * (end - start)
            for j in range(n):
                a = TAU * (j + 0.5 * (k % 2)) / n
                radius = (
                    ra + (rb - ra) * t + 0.56 * cos(5 * a + 2.23 * k) + 0.64 * sin(7 * a + 3.31 * k)
                )
                verts.append(s.polar(a, h + 0.75 * sin(3 * a + k), radius))
        mesh("Staff • peened iron", verts, stitch(n, rows), iron)

    forge(-418, -127, 43, 36)
    forge(122, 261, 35, 41)
    s.turn("Staff • bound handle", [(-135, 29), (138, 29)], seam)
    for j in range(10):
        h = -126 + 26 * j
        s.turn(
            "Staff • leather wrap",
            [(h - 1, 28), (h + 0.4, 30), (h + 4, 31), (h + 21, 31), (h + 24, 30), (h + 25, 28)],
            hide,
        )
    for h, r, w in [(-357, 50, 17), (-133, 40, 17), (131, 38, 14)]:
        s.bead("Staff • copper rib", h, r, w, copper)
    for h, direction, k in [(-438, -1, 1), (s.floor - 67, 1, 0.89)]:

        def turned(name, profile, mat, h=h, direction=direction, k=k):
            s.turn(name, [(h + direction * u * k, r * k) for u, r in profile], mat)

        turned(
            "Staff • iron pommel",
            [(-56, 43), (-39, 52), (-30, 64), (-18, 68), (-8, 69), (17, 69), (27, 65), (30, 58)],
            iron,
        )
        turned(
            "Staff • brass crown",
            [(22, 64), (31, 61), (44, 53), (57, 41), (63, 32), (68, 16), (69, 3)],
            brass,
        )
        s.bead("Staff • gold rim", h + direction * k * 25, 66 * k, 12 * k, brass)
        s.bead("Staff • copper rim", h - direction * k * 39, 59 * k, 18 * k, copper)
        for n in range(8):
            a = TAU * n / 8

            def head(u, v, z, h=h, k=k, a=a):
                return s.at(
                    k * ((69 + z) * sin(a) + u * cos(a)),
                    h + v * k,
                    k * ((69 + z) * cos(a) - u * sin(a)),
                )

            ball(
                "Staff • domed rivet",
                (0, 0, 0),
                (11, 11, 7.5),
                gold,
                segments=24,
                rings=14,
                deform=head,
            )
