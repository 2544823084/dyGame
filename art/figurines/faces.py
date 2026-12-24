"""Parametric superellipsoid heads, with curved porcelain eye inlays."""

from math import cos, pi, sin

from base import ball, fur, group, linear, material, mesh, stitch, sweep
from monkey import oval, patch

# y centre, x/y/depth radii, exponent, eye spacing from midline, eye y, radius
HEADS = {
    1: (512, 304, 263, 294, 0.83, 128, 583, 77),
    2: (510, 306, 265, 294, 0.805, 122, 584, 75),
    3: (493, 355, 275, 307, 0.9, 143, 583, 79),
    4: (525, 295, 250, 291, 0.83, 116, 580, 70),
    5: (512, 304, 263, 294, 0.83, 127, 599, 73),
    6: (497, 313, 257, 292, 0.89, 136, 564, 74),
    7: (498, 341, 269, 298, 0.88, 128, 576, 78),
}
IRIS = {
    1: ("ff961e", "ed3512", "62090d", "290b11"),
    2: ("55ceff", "176bff", "112c97", "0c112c"),
    3: ("f39aff", "922ee8", "42177d", "240f38"),
    4: ("55fac2", "0bad6c", "104538", "0b2124"),
    5: ("ff92b4", "ef1e63", "7d0f34", "390922"),
    6: ("66fcff", "00a5fa", "0736ae", "0b1639"),
    7: ("ffc429", "ef7e00", "893407", "38140d"),
}


def gradient(i):
    mat = material("Iris • enamel", IRIS[i][1], 0.38, glow=0.19)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    coords = nodes.new("ShaderNodeTexCoord")
    axis = nodes.new("ShaderNodeSeparateXYZ")
    ramp = nodes.new("ShaderNodeValToRGB")
    coords.location, axis.location, ramp.location = (-930, 0), (-695, 0), (-460, 0)
    links.new(coords.outputs["Generated"], axis.inputs[0])
    links.new(axis.outputs["Z"], ramp.inputs[0])
    a, b, c, d = IRIS[i]
    r = ramp.color_ramp
    r.elements[0].color = linear(c)
    r.elements[1].color = linear(d)
    for t, color in [(0.04, b), (0.088, a), (0.23, b), (0.42, c), (0.61, d)]:
        r.elements.new(t).color = linear(color)
    r.interpolation = "B_SPLINE"
    shader = nodes["Principled BSDF"].inputs
    shader["Specular IOR Level"].default_value = 0.045
    for name in ["Base Color", "Emission Color"]:
        links.new(ramp.outputs[0], shader[name])
    return mat


def ear(s, skin, burrow):
    x = 627 + s * (315 if burrow else 294)
    y = 565 if burrow else 595
    w, h = (103, 111) if burrow else (61, 77)
    mat = material("Warm ear velvet", "e47b56" if burrow else "ee9274", 0.76, texture="fuzz")
    profile = [
        (0.01, -42),
        (0.81, -33),
        (0.99, -5),
        (1.025, 33),
        (0.88, 52),
        (0.79, 54),
        (0.65, 47),
        (0.56, 26),
        (0.43, 14),
        (0.01, 9),
    ]
    n = 48
    verts = [
        (x + r * w * cos(a), y + r * h * sin(a), (80 if burrow else 52) + d - 24 * s * r * cos(a))
        for r, d in profile
        for a in [2 * pi * j / n for j in range(n)]
    ]
    shell = mesh("Auricle", verts, stitch(n, len(profile)), skin, sub=2)
    shell.data.materials.append(mat)
    for p in shell.data.polygons:
        if p.index >= 6 * n:
            p.material_index = 1
    if burrow:
        fur(shell, 10, 0.21, (s, 0.4, 0))


def head(i, m):
    group("Head", (627, 700, 0))
    cy, w, h, z, power, spacing, eye_y, r = HEADS[i]

    def depth(x, y):
        return z * max(
            0.001, 1 - abs((x - 627) / w) ** (2 / power) - abs((y - cy) / h) ** (2 / power)
        ) ** (power / 2)

    scalp = ball("Cheeks", (627, cy, 0), (w, h, z), m["skin"], power, 120, 84)
    if i in (1, 2, 4):
        fur(scalp, 1.6, 0.052, (0, 1, 0))
    if i in (3, 5, 6, 7):
        fur(scalp, {3: 9, 5: 1.9, 6: 2, 7: 7}[i], 0.14, (0, 1, 0.2))
    if i in (1, 2, 4, 7):
        for s in (-1, 1):
            ear(s, m["skin"], i == 7)
    white = material("Pearl white", "fff9fc", 0.48, glow=0.14)
    shine = material("Catchlights", "ffffff", 0.25, glow=1.6)
    rim = material("Lids", IRIS[i][-1], 0.68)
    pupil = material("Pupil", IRIS[i][-1], 0.49)
    pupil.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.028
    iris = gradient(i)
    relief = {3: 9, 7: 8}.get(i, 4)
    blush = material("Peach rouge", "f67566", 0.79, texture="fuzz")
    fleck = material("Tiny fleck", "ffc0aa", 0.74, glow=0.22)
    brow = (
        material("Vermilion brow", "8f042f", 0.75)
        if i == 5
        else m["hair"]
        if i not in (3, 6, 7)
        else material("Brow tufts", "54241b" if i == 7 else "f1f6ff", 0.7, texture="fuzz")
    )
    for s in (-1, 1):
        x, y = 627 + s * spacing, eye_y
        ix = x - 7 * s

        def lens(a, b, x=x, y=y):
            return depth(a, b) + relief + 8 + 24 * (1 - ((a - x) / r) ** 2 - ((b - y) / r) ** 2)

        def glass(a, b, ix=ix, y=y):
            return lens(a, b) + 4 + 5 * (1 - ((a - ix) / (0.85 * r)) ** 2 - ((b - y) / (0.96 * r)) ** 2)

        oval("Eyelid", x, y - 5, r + 6, r + 6, lambda a, b: depth(a, b) + relief, rim, rim=2, bulge=24)
        oval("Sclera", x, y, r, r, lens, white, rim=1)
        oval("Limbus", ix, y, 0.85 * r + 2, 0.96 * r + 2, lambda a, b: lens(a, b) + 2, rim, bulge=5)
        oval("Iris", ix, y, 0.85 * r, 0.96 * r, glass, iris)
        oval("Pupil", ix, y - 0.21 * r, 0.73 * r, 0.72 * r, lambda a, b: glass(a, b) + 1.6, pupil)
        for dx, dy, ra in [(-0.30, -0.41, 0.218), (0.36, 0.25, 0.102)]:
            dot = oval(
                "Reflected light",
                ix + dx * r,
                y + dy * r,
                ra * r,
                ra * r,
                lambda a, b: glass(a, b) + 4,
                shine,
                rings=7,
            )
            dot.visible_shadow = False
        xx = 627 + s * {1: 189, 2: 191, 3: 206, 4: 177, 5: 190, 6: 191, 7: 192}[i]
        yy = {1: 677, 2: 670, 3: 679, 4: 666, 5: 684, 6: 659, 7: 666}[i]
        oval("Rose", xx, yy, 39, 26, lambda a, b: depth(a, b) + relief + 1, blush, tilt=-4, bulge=1)
        for d in [-10, 10]:
            oval(
                "Peach glimmer",
                xx + d,
                yy - 2,
                5.5,
                8.7,
                lambda a, b: depth(a, b) + relief + 4.4,
                fleck,
                tilt=-4,
                rings=5,
            )

        def traced(name, path, mat, offset=32, s=s):
            sweep(
                name,
                [(627 + s * u, v, depth(627 + s * u, v) + offset, rr, rr * 0.96) for u, v, rr in path],
                mat,
                24,
                6,
            )

        if i in (1, 2, 5, 7):
            inset = 31 if i == 5 else 22
            lift = 10 if i == 5 else 18
            bb = y - r + 21
            if i in (2, 7):
                brow_line = [
                    (21, 538),
                    (41, 516),
                    (93, 473),
                    (141, 449),
                    (161, 451),
                    (175, 462),
                    (174, 468),
                    (150, 475),
                    (105, 499),
                    (60, 527),
                    (35, 540),
                ]
                fur(
                    patch(
                        "Saber brow",
                        [(627 + s * u, y) for u, y in brow_line],
                        lambda a, b: depth(a, b) + 19,
                        brow,
                        rim=5,
                        bulge=8,
                    ),
                    5,
                    0.48,
                    (s, -0.55, 0.04),
                )
            else:
                traced(
                    "Fierce brow",
                    [
                        (inset, bb, 1),
                        (50, bb - 14, lift * 0.78),
                        (105, bb - 50, lift),
                        (151, bb - 62, lift * 0.8),
                        (175, bb - 55, 1),
                    ],
                    brow,
                    13,
                )
        if i == 5:
            traced(
                "Winged lashes",
                [(140, 523, 5), (181, 531, 12), (209, 533, 9), (226, 522, 0.3)],
                rim,
                27,
            )
            traced("Lash tip", [(181, 544, 7), (210, 558, 8), (234, 548, 0.2)], rim, 26)
            for n in range(2):
                traced(
                    "Fox stripes",
                    [(200, 648 + n * 12, 1), (225, 644 + n * 9, 4), (250, 634 + n * 6, 1)],
                    m["hair"],
                    13,
                )
        if i in (3, 6):
            for j in range(3):
                xx0 = 54 + j * 66
                yy0 = y - r + 9 - j * 23
                path = [
                    (xx0, yy0, 2),
                    (xx0 + 41, yy0 - 22, 23 - j * 3),
                    (xx0 + 94, yy0 - 44, 24 - j * 3),
                    (xx0 + 127, yy0 - 63, 15),
                    (xx0 + 155, yy0 - 97, 1),
                ]
                plume = sweep(
                    "Rime",
                    [
                        (627 + s * a, b, max(190 - j * 24, depth(627 + s * a, b)) + 32, k, k * 0.68)
                        for a, b, k in path
                    ],
                    brow,
                    30,
                    7,
                )
                fur(plume, 7, 0.16, (s, -0.5, 0))
        if i == 7:
            cinnamon = material("Cinnamon", "aa5d39", 0.68)
            for u, v in [(208, 623), (218, 641), (235, 627)]:
                oval(
                    "Hazel freckles",
                    627 + s * u,
                    v,
                    6,
                    4,
                    lambda a, b: depth(a, b) + 11,
                    cinnamon,
                    tilt=s * 3,
                )
    mouth(i, depth, white)
    if i == 2:

        def forehead(x, y):
            return depth(x, y) + 4

        third = [(627, 413), (649, 453), (646, 487), (627, 523), (608, 487), (605, 453)]
        patch("Celestial eye rim", third, forehead, rim, bulge=6, rim=3)
        patch(
            "Celestial eye",
            [(627 + (x - 627) * 0.83, 471 + (y - 471) * 0.85) for x, y in third],
            lambda x, y: forehead(x, y) + 6,
            white,
            bulge=7,
        )
        oval("Heavenly blue", 627, 471, 20, 24, lambda x, y: forehead(x, y) + 14, iris, bulge=3)
        oval("Third pupil", 627, 470, 11, 13, lambda x, y: forehead(x, y) + 19, pupil)
        oval("Divine light", 625, 459, 4, 4, lambda x, y: forehead(x, y) + 21, shine)
    if i in (1, 5):
        red = material("Lotus seal", "d51639" if i == 1 else "e33275", 0.69)
        for s in (-1, 0, 1):
            petal = [(0, -42), (15, -13), (14, 3), (0, 26), (-14, 3), (-15, -13)]
            angle = 0.92 * s
            path = [
                (
                    627 + s * 31 + (x * cos(angle) - y * sin(angle)) * (0.82 if s else 1),
                    460 + 21 * abs(s) + (x * sin(angle) + y * cos(angle)) * (0.8 if s else 1),
                )
                for x, y in petal
            ]
            patch("Lotus seal", path, lambda x, y: depth(x, y) + 5, red, bulge=1)
        if i == 5:
            oval("Dewdrop", 627, 498, 6, 10, lambda x, y: depth(x, y) + 6, red)
    return depth


def mouth(i, depth, white):
    if i == 3:
        return
    lip = material("Cranberry", "6c1628", 0.71)
    nose = material("Button nose", "e52d63" if i == 5 else ("17487d" if i == 6 else "84341e"), 0.47)

    def surface(x, y):
        return depth(x, y) + (10 if i == 7 else 4)

    if i == 6:
        for s in [-1, 1]:
            oval("Nostril", 627 + s * 28, 610, 7, 6, surface, nose, tilt=-4 * s)
    else:
        cy = {1: 625, 2: 625, 4: 630, 5: 654, 7: 615}[i]
        scale = 1.38 if i == 7 else 1
        path = [
            (627 + x * scale, cy + y * scale)
            for x, y in [(-19, -3), (-12, -11), (12, -11), (19, -3), (12, 7), (0, 13), (-12, 7)]
        ]
        patch("Little nose", path, surface, nose, bulge=13, rim=4)
    if i in (2, 5):
        curve = (
            [
                (-43, 667, 1.6),
                (-27, 674, 2.8),
                (6, 674, 2.8),
                (36, 664, 3.1),
                (50, 650, 3.6),
                (55, 654, 1.1),
            ]
            if i == 2
            else [
                (-48, 675, 2),
                (-34, 692, 3),
                (-15, 692, 3),
                (0, 684, 3),
                (15, 692, 3),
                (34, 692, 3),
                (48, 675, 2),
            ]
        )
        sweep("Little smirk", [(627 + x, y, surface(627 + x, y) + 2, r) for x, y, r in curve], lip)
        if i == 5:
            sweep("Philtrum", [(627, y, surface(627, y) + 2, 1.5) for y in (663, 674, 685)], lip)
        return
    y0 = {1: 657, 4: 654, 6: 647, 7: 644}[i]
    scale = {1: 0.92, 4: 0.87, 6: 1, 7: 1.12}[i]

    def inlay(name, path, mat, d, bulge):
        patch(
            name,
            [(627 + u * scale, y0 + v * scale) for u, v in path],
            lambda a, b: surface(a, b) + d,
            mat,
            rim=1.7,
            bulge=bulge,
        )

    smile = [
        (-67, -4),
        (-42, 1),
        (0, 3),
        (43, 0),
        (67, -5),
        (57, 33),
        (32, 64),
        (0, 76),
        (-32, 64),
        (-57, 33),
    ]
    inlay("Happy smile", smile, lip, 0, 1)
    inlay(
        "Inside smile",
        [(u * 0.94, v * 0.9 + 4) for u, v in smile],
        material("Cherry", "511126", 0.76),
        3,
        1,
    )
    inlay(
        "Tongue",
        [(-41, 49), (-25, 36), (0, 34), (25, 38), (40, 49), (23, 66), (0, 71), (-23, 65)],
        material("Rose", "ff646b", 0.72),
        6,
        3,
    )
    if i in (1, 4):
        inlay("Smile", [(-57, 4), (0, 8), (55, 3), (41, 16), (0, 21), (-41, 17)], white, 7, 3)
    if i in (1, 6):
        for s in [1] if i == 1 else [-1, 1]:
            inlay("Fang", [(x * s, y) for x, y in [(30, 7), (52, 4), (46, 23), (39, 26)]], white, 10, 4)
    if i == 7:
        for s in [-1, 1]:
            inlay(
                "Incisor",
                [(x * s, y) for x, y in [(2, 5), (28, 3), (22, 39), (6, 43), (1, 36)]],
                white,
                10,
                6,
            )
        sweep("Whisker seam", [(627, b, surface(627, b) + 3, 1.7) for b in (625, 638, 648)], nose)
