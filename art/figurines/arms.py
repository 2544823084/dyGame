"""Carved hands and tailored sleeves. Locations are shared with the weapons."""

from math import atan, cos, sin

from base import ball, fur, group, material, sweep
from mathutils import Vector


def hand(i, s, m, pivot, slope, grip):
    group("Fist." + ("L" if s == -1 else "R"), pivot)
    tone = m["skin"]
    if i in (5, 7):
        tone = material("Warm palm", "ffcca5" if i == 5 else "f8af78", 0.76, texture="fuzz")
    hide = m["dark"] if i == 7 else tone
    size = {1: 0.88, 2: 0.92, 3: 1, 4: 0.91, 5: 0.85, 6: 0.99, 7: 1}.get(i, 1)
    angle = -atan(slope) if grip else (-0.34 if i != 2 else 0.25)

    def pad(name, org, radii, mat=tone, twist=0):
        def pose(x, y, d):
            u, v = org[0] + x * cos(twist) - y * sin(twist), org[1] + y * cos(twist) + x * sin(twist)
            if grip:
                u *= -s
            return (
                pivot
                + Vector((u * cos(angle) - v * sin(angle), u * sin(angle) + v * cos(angle), d + org[2]))
                * size
            )

        piece = ball(name, (0, 0, 0), radii, mat, power=0.9, segments=32, rings=20, deform=pose)
        if i in (3, 6, 7):
            fur(piece, 2.5, 0.11)

    if i == 5 and grip:
        pad("Fan palm", (1, 8, -32), (68, 53, 44))
        pad("Thumb", (31, -11, 16), (24, 42, 28), tone, 0.61)
        for j in range(3):
            pad("Folded fingers", (-42 + 27 * j, -5 + 9 * j, 32), (21, 43, 26), tone, -0.29 - 0.13 * j)
    elif i == 7 and grip:
        pad("Glove back", (10, 0, -43), (76, 76, 54), hide)
        pad("Thumb pad", (48, -8, -3), (28, 61, 40), hide, -0.10)
        for j, y in enumerate((-40, 0, 40)):
            pad("Gloved finger", (-48, y, 7), (32, 25, 55), hide, -0.06)
            pad("Fingertip", (-10, y, 40), ([30, 35, 29][j], 25, 29), tone, -0.07)
        pad("Thumb", (35, -38, 39), (26, 37, 26), tone, 0.42)
    elif grip:
        pad("Palm", (13, 0, -38), (65, 72, 46), hide)
        pad("Thumb pad", (45, -8, -1), (27, 53, 34), hide, -0.10)
        for j, y in enumerate((-41, 0, 40)):
            pad("Grasp", (-43, y, -3), (28, 25, 45), hide)
            pad("Finger", (-17, y, 35), ([49, 54, 48][j], 25, 31), tone, -0.07)
        pad("Thumb", (39, -32, 40), (27, 42, 28), tone, 0.42)
    elif i == 7:
        pad("Gloved palm", (9, 5, 0), (63, 63, 53), hide)
        for j in range(3):
            pad("Fingertip", (-39, (j - 1) * 31 - 7, 19), (33, 20, 30), tone, 0.13)
            pad("Glove", (6, (j - 1) * 32, 37), (38, 23, 30), hide, 0.17)
        pad("Gloved thumb", (37, 9, 32), (27, 49, 34), hide, -0.3)
    elif i == 2:
        pad("Gauntlet palm", (0, 0, 0), (57, 55, 51), tone, 0.34)
        pad("Crook of thumb", (-28, -14, 31), (31, 31, 26), tone, 0.2)
        for j in range(3):
            pad("Folded knuckle", (25 - 22 * j, 24 + 6 * j, 28), (19, 28, 23), tone, -0.49)
    elif i == 4:
        pad("Seal palm", (0, 5, 0), (58, 55, 36))
        for j in [-1, 1]:
            sweep(
                "Seal • finger",
                [
                    (pivot.x + j * 19, pivot.y + v, pivot.z + 15, k)
                    for v, k in [(-8, 21), (-60, 19), (-110, 17), (-120, 12), (-125, 1)]
                ],
                tone,
                24,
            )
        pad("Folded digit", (31, 3, 26), (25, 21, 20))
        pad("Folded digit", (28, 31, 24), (25, 18, 19))
        pad("Thumb", (-22, 11, 35), (39, 21, 19), tone, 0.42)
    elif i == 5:
        pad("Offering palm", (3, 0, 0), (60, 48, 37))
        for x, y, z, k in [
            (-57, -13, 4, 0.34),
            (-52, 17, 8, -0.05),
            (-29, 40, 9, -0.49),
        ]:
            pad("Offering fingers", (x, y, z), (47, 20, 24), tone, k)
        pad("Thumb", (-13, -43, 16), (43, 21, 25), tone, 0.85)
    else:
        pad("Little fist", (0, 0, 0), (64, 65, 54), hide)
        for j in range(3):
            pad("Knuckle", (10, (j - 1) * 36, [35, 41, 34][j]), ([46, 52, 45][j], 24, 31), hide)
        pad("Thumb", (-42, -19, 42), (30, 36, 32), hide)


def _bell_sleeve(s, m, start, end, *, sage=False):
    """Open silk sleeve with a hanging fold below the outstretched hand."""
    from costume import _angles, _loft

    def ring(t, inset=0):
        c = start.lerp(end, t)
        # The opening turns out to the side. The biased cut lets the lower
        # edge hang below the forearm without widening the upper arm.
        w = 55 + (47 if sage else 19) * t
        h = 60 + (87 if sage else 75) * t * t
        fall = h - 58
        points = []
        for a in _angles(64):
            u, v = s * sin(a), cos(a)
            fold = sin(4 * a + s * t) * (4 + 6 * t)
            radial = u * (w + fold + inset) * (1 - 0.18 * v)
            x = c.x + 0.64 * radial + s * (t * t * (18 * v + 11 * sin(3 * v)) - 4)
            d = c.z - s * 0.83 * radial - 54 * t * t * v - 12
            y = c.y + fall + (h + inset + fold * 0.35) * v
            if sage:
                x += s * t * (-10 + 35 * (1 - v * v))
                d -= 14 * v * t
            points.append((x, y, d))
        return points

    rows = [ring(t) for t in (0.04, 0.18, 0.37, 0.61, 0.85, 0.93)]
    rows += [ring(t, -10) for t in (0.93, 0.85, 0.61, 0.37, 0.18, 0.04)]
    _loft("Water sleeve • open bell", rows, m["cloth"], sub=1, closed=True)
    if sage:
        _loft(
            "Ivory facing",
            [
                ring(t, w)
                for t, w in [
                    (0.57, -2),
                    (0.58, 2),
                    (0.61, 4),
                    (0.81, 4),
                    (0.91, 4),
                    (0.91, -2),
                    (0.65, -2),
                ]
            ],
            m["trim"],
            sub=1,
            closed=True,
        )
        _loft(
            "Gold braid",
            [ring(t, w) for t, w in [(0.55, 0), (0.56, 6), (0.58, 8), (0.60, 6), (0.61, 0)]],
            m["gold"],
            sub=1,
            closed=True,
        )
    _loft(
        "Gilded lip",
        [
            ring(t, inset)
            for t, inset in [
                (0.859, -3),
                (0.862, 4),
                (0.88, 6),
                (0.93, 6),
                (0.946, 2),
                (0.946, -10),
                (0.93, -13),
                (0.88, -13),
                (0.86, -11),
            ]
        ],
        m["gold"],
        sub=1,
        closed=True,
    )


def build(i, m, grip, slope, other):
    for s in (-1, 1):
        holding = s == (1 if i == 5 else -1)
        end = Vector(grip if holding else other)
        start = Vector((627 + s * (164 if i in (1, 2, 5) else 179), 828, 14))
        group("Arm." + ("L" if s == -1 else "R"), start)
        elbow = start.lerp(end, 0.44) + Vector((s * 34, 24, -20))

        if i == 2 and not holding:
            elbow = Vector((895, 847, 99))
        if i == 2 and holding:
            elbow = Vector((364, 870, 97))
        # Keep a common centreline for the rolled lip, silk edge and sleeve
        # so adjacent lofts share the same frame even when the wrist faces camera.
        if i in (4, 5):
            elbow = start.lerp(end, 0.44)

        def sew(name, mat, profile, start=start, end=end, elbow=elbow):
            def at(t):
                return start.lerp(end, t) + (elbow - start.lerp(end, 0.44)) * (4 * t * (1 - t))

            sweep(name, [(*at(t), r) for t, r in profile], mat, 36, 4)

        arm = {1: "skin", 2: "dark", 3: "skin", 4: "cloth", 5: "cloth", 6: "dark", 7: "dark"}[i]
        sew("Elbow", m[arm], [(-0.13, 41), (0.07, 66), (0.27, 68), (0.56, 59), (0.88, 48), (1, 41)])
        if i in (1, 3):
            sew("Sleeve top", m["cloth"], [(-0.05, 51), (0.07, 70), (0.21, 69), (0.28, 61)])
            sew("Shoulder band", m["gold"], [(0.21, 63), (0.226, 71), (0.26, 71), (0.27, 65)])
        if i == 5:
            _bell_sleeve(s, m, start, end)
            sew("Lotus cap", m["trim"], [(0, 53), (0.09, 74), (0.22, 76), (0.31, 63)])
            for u in (0.1, 0.27):
                sew(
                    "Gold braid",
                    m["gold"],
                    [(u - 0.048, 63), (u - 0.02, 76), (u, 77), (u + 0.021, 76), (u + 0.05, 62)],
                )
            sew("Inner cuff", m["dark"], [(0.61, 50), (0.74, 61), (0.9, 54), (0.95, 38)])
        elif i == 4:
            _bell_sleeve(s, m, start, end, sage=True)
            sew("Inner cuff", m["dark"], [(0.66, 46), (0.78, 65), (0.89, 58), (0.97, 40)])
            sew("Jade piping", m["gold"], [(0.83, 57), (0.852, 65), (0.875, 63), (0.89, 54)])
        elif i == 2:
            seam = material("Silver • recess", "676e88", 0.4, 0.58)
            sew("Azure mail", m["dark"], [(0.12, 61), (0.22, 66), (0.43, 66), (0.54, 51)])
            sew(
                "Bright bracer",
                m["silver"],
                [(0.33, 52), (0.36, 61), (0.48, 66), (0.64, 63), (0.78, 68), (0.92, 49)],
            )
            for t in (0.4, 0.76):
                sew("Recess", seam, [(t - 0.06, 61), (t - 0.025, 70), (t, 72), (t + 0.02, 62)])
                sew(
                    "Raised edge",
                    m["silver"],
                    [(t - 0.032, 64), (t, 73), (t + 0.047, 74), (t + 0.074, 61)],
                )
        else:
            steel = m["gold"]
            if i == 7:
                steel = material("Old brass", "da8e40", 0.4, 0.6, texture="metal")
            sew(
                "Vambrace",
                m["dark"],
                [(0.43, 53), (0.465, 66), (0.68, 64), (0.79, 66), (0.86, 47)],
            )
            for t in (0.48, 0.78):
                sew(
                    "Cuff",
                    steel,
                    [(t - 0.05, 63), (t - 0.035, 69), (t, 71), (t + 0.035, 69), (t + 0.048, 61)],
                )
        hand(i, s, m, end, slope, holding)
