"""Volumetric groom and ornaments in the portrait rig's local X / Y / depth units."""

from math import cos, pi, sin

from base import ball, fur, group, linear, material, mesh, spline, stitch, sweep
from monkey import patch

CENTER = 627


def _side(s, path):
    return [(CENTER + s * dx, *p) for dx, *p in path]


def _wave(name, mat, s, path, comb, nap=15, density=0.105):
    """Loft a tress with flutes following the bend, underneath a soft fiber layer."""
    spine = spline(_side(s, path), 6)
    n = 88
    verts = []
    for i, (x, y, d, width, depth) in enumerate(spine):
        dx, dy = (spine[min(i + 1, len(spine) - 1)] - spine[max(i - 1, 0)])[:2]
        norm = max(0.001, (dx * dx + dy * dy) ** 0.5)
        for j in range(n):
            a = j * 2 * pi / n
            t = a + 0.19 * i / len(spine)
            r = 1 + 0.020 * sin(9 * t) + 0.011 * sin(18 * t + 2.2) + 0.008 * sin(26 * t)
            dist = max(0.2, width) * r * cos(a) / norm
            verts.append((x - dist * dy, y + dist * dx, d + max(0.2, depth) * r * sin(a)))
    obj = mesh(name, verts, stitch(n, len(spine)), mat)
    import finish

    finish.record(obj, n)
    fur(obj, nap * 0.64, density * 0.43, (s * comb[0], comb[1], 0))
    return obj


def _cap(mat, width=349, height=310):
    # The lower back is cut close to the nape, leaving the ears clear.
    cap = ball(
        "Combed nape", (CENTER, 468, -96), (width, height, 251), mat, power=0.91, segments=80, rings=48
    )
    fur(cap, 13, 0.054, (0, 1, 0))


def _part(hair, s, x, y, spread):
    _wave(
        "Lift at part",
        hair,
        s,
        [
            (x, y, 244, 1, 3),
            (x + 35, y - 87, 198, 80, 95),
            (x + 130, y - 139, 133, 94, 117),
            (spread - 52, 313, 49, 95, 112),
            (spread, 462, 27, 53, 90),
            (spread - 28, 567, -14, 6, 22),
        ],
        (0.75, -0.7),
    )
    _wave(
        "Temple",
        hair,
        s,
        [
            (228, 413, 132, 56, 68),
            (252, 519, 151, 36, 47),
            (258, 600, 150, 24, 34),
            (230, 646, 139, 1, 1),
        ],
        (-0.2, 1),
        12,
    )


def _nezha(m):
    hair, gold = m["hair"], m["gold"]
    red = material("Lotus-red silk", "e61625", 0.63, texture="cloth")
    _cap(hair, 308, 281)
    for s in (-1, 1):
        # Tilt the coiled buns toward the centre part. The ribbons wrap the necks.
        def twist(x, y, d, s=s):
            return CENTER + s * (292 + 0.84 * x - 0.54 * y), 180 + 0.54 * x + 0.84 * y, d - 22

        _wave(
            "Chignon • rolled silk",
            hair,
            s,
            [
                (292 - 0.54 * y, 180 + 0.84 * y, -22, w, r)
                for y, w, r in [
                    (117, 36, 43),
                    (86, 119, 105),
                    (53, 147, 123),
                    (0, 163, 137),
                    (-49, 152, 125),
                    (-91, 120, 101),
                    (-117, 73, 63),
                    (-126, 37, 31),
                    (-129, 0.2, 0.2),
                ]
            ],
            (0.54, -0.84),
            7,
            0.067,
        )
        ring = [
            (*twist(129 * cos(a), 82, 22 + 172 * sin(a)), 24) for a in (j * pi / 12 for j in range(25))
        ]
        sweep("Silk bun tie", ring, red, sides=24)
        scroll = [
            (-97, 95, 42, 6),
            (-66, 93, 94, 10),
            (-25, 94, 119, 11),
            (-8, 83, 125, 10),
            (-18, 69, 123, 9),
            (-30, 74, 120, 8),
            (-25, 84, 121, 3),
        ]
        for flip in (-1, 1):
            sweep(
                "Twin cloud clasp",
                [(*twist(flip * x, y - 1, z + 94), w + 3) for x, y, z, w in scroll],
                gold,
            )
        sweep(
            "Bow • returning loop",
            _side(
                s,
                [
                    (296, 298, 4, 14, 48),
                    (409, 327, -2, 36, 71),
                    (480, 356, -5, 30, 64),
                    (468, 423, -49, 15, 55),
                    (393, 440, -63, 20, 53),
                    (323, 374, -55, 8, 38),
                ],
            ),
            red,
            sides=32,
        )
        sweep(
            "Bow • silk streamer",
            _side(
                s,
                [
                    (299, 299, 19, 21, 19),
                    (370, 389, 22, 30, 16),
                    (412, 478, 29, 40, 14),
                    (470, 529, 32, 47, 8),
                ],
            ),
            red,
            sides=28,
        )

        sweep(
            "Bow • cinch",
            _side(s, [(315, 314, -85, 14), (325, 312, -31, 36), (322, 312, 23, 33), (314, 308, 57, 8)]),
            red,
            sides=28,
        )
        # The rear locks converge at the bun. Leave the ears exposed below the tips.
        _wave(
            "Chignon • gathered nape",
            hair,
            s,
            [
                (192, 233, -116, 49, 83),
                (134, 325, -219, 123, 114),
                (102, 460, -236, 127, 131),
                (81, 598, -215, 105, 107),
                (57, 706, -131, 67, 77),
                (23, 745, -59, 4, 6),
            ],
            (-0.2, 1),
            8,
            0.047,
        )
        _wave(
            "Chignon • side gather",
            hair,
            s,
            [
                (257, 251, -42, 36, 62),
                (261, 362, -127, 85, 107),
                (258, 517, -143, 92, 120),
                (224, 652, -120, 75, 80),
                (152, 724, -65, 29, 38),
                (99, 739, -31, 0.25, 0.3),
            ],
            (-0.2, 1),
            8,
            0.05,
        )
        _wave(
            "Crown • rising banks",
            hair,
            s,
            [
                (24 * s, 391, 276, 2, 2),
                (24 * s + 16, 300, 206, 85, 75),
                (115, 242, 99, 83, 112),
                (243, 314, 56, 69, 116),
                (290, 454, 19, 65, 103),
                (292, 531, -15, 29, 36),
                (301, 569, -29, 1, 1),
            ],
            (0.83, -0.5),
            8,
            0.065,
        )
        _wave(
            "Ear • tapered sidelock",
            hair,
            s,
            [
                (237, 390, 150, 12, 23),
                (270, 480, 176, 37, 59),
                (269, 557, 174, 26, 47),
                (255, 610, 177, 16, 22),
                (230, 646, 188, 0.2, 0.2),
            ],
            (-0.16, 1),
            7,
            0.059,
        )
        _wave(
            "Windblown temple wisp",
            hair,
            s,
            [
                (291, 398, 36, 23, 46),
                (333, 476, 18, 38, 43),
                (377, 574, 21, 21, 28),
                (381, 627, 27, 11, 15),
                (358, 664, 30, 0.2, 0.2),
            ],
            (0.35, 1),
            7,
            0.07,
        )
        _wave(
            "Fringe • lifted tip",
            hair,
            s,
            [
                (25 * s, 389, 277, 1, 2),
                (45 + 23 * s, 293, 237, 63, 74),
                (148, 294, 197, 59, 89),
                (245, 390, 165, 61, 77),
                (303, 476, 138, 40, 60),
                (366, 497, 113, 19, 29),
                (396, 468, 93, 0.2, 0.2),
            ],
            (0.93, 0.55),
            8,
            0.06,
        )

    # Stagger each ribbon of the fringe in depth to cast shadows over the next.
    for name, sign, path in [
        (
            "Crown twist",
            -1,
            [
                (-47, 318, 172, 37, 44),
                (-3, 219, 137, 54, 65),
                (83, 204, 102, 41, 74),
                (166, 237, 84, 18, 42),
                (200, 224, 54, 0.3, 0.4),
            ],
        ),
        (
            "Raised wave",
            -1,
            [
                (-25, 379, 286, 1, 1),
                (2, 309, 284, 36, 48),
                (75, 275, 267, 44, 62),
                (151, 304, 253, 40, 60),
                (219, 371, 228, 42, 49),
                (318, 436, 190, 31, 41),
                (358, 443, 170, 16, 21),
                (383, 419, 148, 0.2, 0.3),
            ],
        ),
        (
            "Countercurl",
            -1,
            [
                (-24, 384, 282, 2, 3),
                (14, 336, 290, 23, 38),
                (76, 332, 289, 34, 58),
                (144, 392, 280, 43, 52),
                (210, 436, 266, 31, 35),
                (259, 451, 231, 13, 18),
                (297, 440, 212, 0.2, 0.3),
            ],
        ),
        (
            "Temple split",
            -1,
            [
                (43, 322, 269, 4, 9),
                (105, 362, 269, 31, 45),
                (157, 436, 252, 22, 34),
                (198, 479, 241, 11, 18),
                (232, 495, 221, 0.2, 0.2),
            ],
        ),
        (
            "Brow arch",
            1,
            [
                (24, 383, 287, 1, 1),
                (69, 303, 283, 34, 47),
                (133, 297, 255, 38, 51),
                (215, 361, 230, 39, 63),
                (305, 439, 196, 36, 44),
                (358, 453, 174, 17, 27),
                (386, 431, 145, 0.2, 0.2),
            ],
        ),
        (
            "Brow tendril",
            1,
            [
                (24, 387, 286, 1, 1),
                (65, 338, 290, 23, 34),
                (121, 338, 281, 34, 49),
                (184, 405, 255, 42, 55),
                (217, 484, 232, 30, 39),
                (215, 538, 222, 16, 26),
                (192, 578, 230, 0.2, 0.3),
            ],
        ),
    ]:
        _wave("Fringe • " + name, hair, sign, path, (0.82, 0.57), 7, 0.083)
    _wave(
        "Crescent cowlick",
        hair,
        1,
        [
            (63, 204, 46, 16, 23),
            (-2, 153, 64, 24, 31),
            (-27, 107, 68, 24, 27),
            (4, 55, 57, 11, 13),
            (42, 42, 57, 4, 7),
            (70, 50, 50, 0.3, 0.4),
        ],
        (0.2, -1),
        11,
        0.14,
    )


def _sky_crown(m):
    silver = m["silver"]

    # Hollow out the lance between two turned ribs. Keep the centre accessible
    # to the stone and the wing tips clear of the raised ponytail.
    def seat(x, y):
        return 242 - 0.0019 * (x - CENTER) ** 2 - 0.00093 * (239 - y) ** 2

    ball("Tiara • saddle", (627, 215, 162), (91, 28, 92), silver, 0.81)
    patch(
        "Lance • back",
        [
            (627, 20),
            (644, 77),
            (662, 109),
            (686, 127),
            (675, 148),
            (676, 183),
            (703, 199),
            (654, 225),
            (627, 254),
            (600, 225),
            (551, 199),
            (578, 183),
            (579, 148),
            (568, 127),
            (592, 109),
            (610, 77),
        ],
        seat,
        silver,
        middle=(627, 159),
        rim=6,
        bulge=9,
        rings=25,
    )
    for s in (-1, 1):
        sweep(
            "Lance • bevel",
            _side(
                s,
                [
                    (0, 21, 199, 1),
                    (11, 67, 218, 6),
                    (29, 102, 231, 8),
                    (51, 128, 238, 9),
                    (43, 145, 240, 8),
                    (42, 176, 244, 6),
                    (57, 205, 243, 1),
                ],
            ),
            silver,
            sides=28,
        )
        sweep(
            "Crown • wing",
            _side(
                s,
                [
                    (0, 248, 224, 10),
                    (35, 211, 220, 25),
                    (76, 176, 207, 29),
                    (116, 155, 185, 24),
                    (136, 132, 169, 15),
                    (136, 86, 149, 0.4),
                ],
            ),
            silver,
            sides=32,
        )
        sweep(
            "Crown • raised lip",
            _side(
                s,
                [
                    (3, 245, 240, 2),
                    (47, 192, 238, 8),
                    (78, 163, 229, 9),
                    (111, 149, 210, 8),
                    (130, 129, 184, 7),
                    (136, 86, 150, 1),
                ],
            ),
            silver,
            sides=24,
        )
        sweep(
            "Crown • coiled cloud",
            _side(
                s,
                [
                    (0, 250, 255, 3),
                    (31, 222, 256, 9),
                    (61, 212, 250, 10),
                    (97, 214, 239, 12),
                    (108, 198, 235, 11),
                    (102, 185, 236, 10),
                    (88, 182, 239, 9),
                    (82, 191, 243, 8),
                    (89, 197, 245, 8),
                    (95, 191, 246, 3),
                ],
            ),
            silver,
            sides=28,
        )
    # The girdle follows the lobes, with an inset cutout inside the silver rim.
    contour = [
        (0, -44),
        (11, -27),
        (22, -11),
        (26, 2),
        (22, 17),
        (12, 30),
        (0, 43),
        (-12, 30),
        (-22, 17),
        (-26, 2),
        (-22, -11),
        (-11, -27),
    ]
    bezel = [(627 + 1.29 * x, 175 + 1.2 * y) for x, y in contour]
    patch("Crown • collet", bezel, lambda x, y: seat(x, y) + 10, silver, rim=9, bulge=8)
    sweep(
        "Crown • mount", [(x, y, seat(x, y) + 16, 4.7) for x, y in bezel + [bezel[0]]], silver, sides=24
    )
    # Real cut facets around a raised, narrow table. The bright cap reflects
    # the softbox while the lower pavilion returns a more saturated blue.
    verts = [
        (627 + x * r, 175 + y * r + dy, d + y * 0.12)
        for r, dy, d in [(1, 0, 260), (0.78, 1, 276), (0.42, 0, 285)]
        for x, y in contour
    ]
    n = len(contour)
    faces = []
    for a in (0, n):
        for j in range(n):
            x, y = a + j, a + (j + 1) % n
            faces.extend([(x, y, x + n), (x + n, y, y + n)])
    faces.extend([tuple(reversed(range(n))), tuple(range(2 * n, 3 * n))])
    stone = mesh("Crown • twelve-cut sapphire", verts, faces, m["jewel"])
    for tint, hexcode in [("Cornflower", "1479ef"), ("Azure", "43beff"), ("Cobalt", "112e91")]:
        stone.data.materials.append(material(tint, hexcode, 0.2, 0.23, glow=0.1))
    for f in stone.data.polygons:
        f.use_smooth = False
        if f.index < 4 * n:
            j = (f.index // 2) % n
            if j in (11, 0):
                f.material_index = 2 if f.index >= 2 * n else 1
            elif j in (2, 3, 8, 9) and f.index < 2 * n:
                f.material_index = 3
            elif j in (4, 5, 6, 7) and f.index % 2:
                f.material_index = 1


def _high_tail(hair):
    # Each lock emerges from the knot with its own arc. Split the right outline
    # into four curls and carry a fifth lock behind the head toward the nape.
    layers = [
        (
            "Top split",
            [
                (9, 215, -223, 27, 45),
                (39, 113, -229, 44, 64),
                (85, 58, -244, 26, 39),
                (142, 29, -241, 9, 15),
                (186, 32, -231, 0.25, 0.3),
            ],
        ),
        (
            "Top flick",
            [
                (4, 238, -228, 55, 61),
                (53, 122, -226, 64, 71),
                (140, 77, -240, 45, 70),
                (249, 80, -251, 32, 60),
                (339, 124, -245, 17, 27),
                (373, 171, -237, 0.3, 0.3),
            ],
        ),
        (
            "Turned tip",
            [
                (8, 208, -173, 36, 55),
                (82, 129, -202, 66, 85),
                (181, 108, -186, 53, 65),
                (293, 150, -141, 47, 62),
                (364, 257, -93, 40, 52),
                (413, 327, -82, 35, 45),
                (467, 347, -71, 28, 32),
                (502, 319, -63, 16, 18),
                (501, 267, -55, 0.3, 0.4),
            ],
        ),
        (
            "Outer curl",
            [
                (67, 195, -210, 68, 75),
                (169, 159, -245, 70, 91),
                (288, 207, -242, 69, 75),
                (378, 309, -223, 51, 64),
                (457, 408, -215, 40, 53),
                (520, 465, -211, 26, 38),
                (534, 539, -201, 13, 22),
                (506, 600, -190, 0.2, 0.3),
            ],
        ),
        (
            "Under curl",
            [
                (45, 260, -243, 49, 81),
                (169, 221, -284, 78, 102),
                (306, 302, -272, 74, 87),
                (397, 416, -251, 62, 63),
                (462, 548, -225, 48, 58),
                (469, 625, -214, 29, 37),
                (447, 681, -194, 13, 20),
                (412, 715, -166, 0.2, 0.2),
            ],
        ),
        (
            "Long curl",
            [
                (114, 191, -152, 51, 66),
                (245, 232, -135, 89, 101),
                (337, 365, -135, 75, 91),
                (391, 526, -105, 58, 72),
                (404, 653, -82, 43, 57),
                (377, 738, -72, 27, 36),
                (326, 784, -62, 12, 17),
                (286, 790, -51, 0.2, 0.2),
            ],
        ),
        (
            "Nape return",
            [
                (172, 353, -178, 51, 65),
                (222, 472, -182, 118, 100),
                (280, 580, -169, 105, 95),
                (301, 675, -156, 54, 60),
                (251, 732, -127, 19, 23),
                (185, 754, -117, 0.2, 0.2),
            ],
        ),
    ]
    for j, (name, path) in enumerate(layers):
        _wave("Ponytail • " + name, hair, 1, path, (1, -0.4) if j < 2 else (0.59, 1), 8, 0.055)


def _yang(m):
    hair = m["hair"]
    _cap(hair, 325, 287)
    _high_tail(hair)
    for s in (-1, 1):
        # The gathering on the back converges below the high knot, covering
        # the smooth under-cap with locks following the curve of the skull.
        _wave(
            "Drawn-up nape",
            hair,
            s,
            [
                (7, 215, -209, 40, 70),
                (91, 253, -263, 82, 71),
                (144, 377, -287, 95, 67),
                (149, 520, -269, 96, 70),
                (116, 638, -232, 80, 77),
                (78, 700, -191, 53, 53),
                (12, 739, -165, 1, 2),
            ],
            (0.23, 1),
            7,
            0.04,
        )
        _wave(
            "Lateral gathering",
            hair,
            s,
            [
                (44, 217, -176, 30, 34),
                (171, 265, -219, 69, 72),
                (254, 366, -211, 68, 64),
                (265, 526, -169, 73, 83),
                (238, 638, -132, 66, 71),
                (174, 721, -84, 31, 44),
                (120, 746, -61, 0.3, 0.3),
            ],
            (0.48, 1),
            8,
            0.044,
        )
        # Swept crown separated from the bangs by a deep change of direction.
        _wave(
            "Crown roll",
            hair,
            s,
            [
                (0, 402, 282, 0.5, 0.5),
                (26, 343, 228, 57, 81),
                (80, 282, 166, 83, 112),
                (118, 250, 74, 58, 82),
                (124, 238, -26, 55, 83),
                (78, 224, -99, 31, 49),
                (25, 221, -164, 13, 23),
            ],
            (0.7, -1),
            8,
            0.09,
        )
        _wave(
            "Side roll",
            hair,
            s,
            [
                (91, 244, -105, 22, 44),
                (176, 281, 11, 72, 136),
                (243, 336, 57, 78, 126),
                (281, 421, 83, 65, 109),
                (297, 511, 42, 55, 86),
                (281, 587, -50, 22, 42),
                (239, 638, -64, 0.5, 0.5),
            ],
            (0.62, 1),
            8,
            0.065,
        )
        _wave(
            "Crown • swept temple roll",
            hair,
            s,
            [
                # Start behind the band, fan out over the brow and tuck
                # underneath the feathers above the ear.
                (65, 215, -73, 18, 39),
                (112, 225, 27, 47, 102),
                (152, 262, 117, 59, 125),
                (183, 310, 166, 62, 105),
                (223, 368, 164, 57, 92),
                (268, 417, 143, 38, 56),
                (299, 462, 108, 21, 32),
                (315, 504, 71, 1, 2),
            ],
            (0.62, 1),
            7,
            0.074,
        )
        _wave(
            "Temple curl",
            hair,
            s,
            [
                (209, 393, 109, 47, 68),
                (252, 486, 152, 44, 60),
                (275, 565, 146, 28, 47),
                (271, 634, 127, 21, 30),
                (235, 707, 108, 0.3, 0.4),
            ],
            (-0.14, 1),
            8,
            0.094,
        )
        _wave(
            "Fringe lining",
            hair,
            s,
            [
                (0, 402, 252, 2, 6),
                (79, 344, 208, 49, 88),
                (151, 367, 191, 66, 85),
                (211, 426, 202, 47, 61),
                (240, 506, 201, 30, 44),
                (250, 572, 160, 7, 19),
            ],
            (0.57, 0.83),
            7,
            0.067,
        )
        # Three diminishing swept tips above the ears. Step the roots back
        # in depth so the leading arch casts a narrow shadow across each.
        for j in (2, 1, 0):
            _wave(
                "Temple feather",
                hair,
                s,
                [
                    (71, 339, 206 - j * 28, 24, 45),
                    (154, 343 + j * 44, 197 - j * 25, 47, 57),
                    (238, 405 + j * 43, 170 - j * 31, 49, 62),
                    (310, 444 + j * 49, 124 - j * 23, 37, 43),
                    (348, 449 + j * 55, 112 - j * 21, 18, 24),
                    (370 + j * 4, 419 + j * 65, 99 - j * 23, 0.3, 0.3),
                ],
                (1, 0.5),
                6,
                0.058,
            )
        _wave(
            "Leading arch",
            hair,
            s,
            [
                (0, 400, 281, 0.4, 0.4),
                (38, 349, 298, 20, 31),
                (106, 328, 295, 29, 43),
                (167, 369, 269, 36, 46),
                (209, 438, 259, 32, 40),
                (237, 507, 248, 23, 29),
                (244, 565, 223, 13, 18),
                (230, 621, 199, 0.2, 0.3),
            ],
            (0.66, 0.8),
            7,
            0.116,
        )
    _sky_crown(m)


def build(i, m, depth):
    group("Head")
    if i == 1:
        _nezha(m)
    elif i == 2:
        _yang(m)
    elif i == 4:
        _sage(m, depth)
    elif i == 5:
        _fox(m)


def _taiji(m):
    """Rotate the two semicircles through asin(radius) to make the curved S seam."""
    gold = m["gold"]
    white = material("Porcelain white", "fff4e9", 0.37)
    black = material("Black onyx", "231a26", 0.35)
    ball("Medallion backing", (CENTER, 320, 296), (85, 85, 56), gold, 0.85)
    n = 96
    verts = []
    for row in range(35):
        v = 0.001 + (pi / 2 - 0.001) * row / 34
        for j in range(n):
            a = j * 2 * pi / n - v
            verts.append((CENTER + 68 * sin(v) * cos(a), 320 + 68 * sin(v) * sin(a), 344 + 33 * cos(v)))
    coin = mesh("Supreme Ultimate", verts, stitch(n, 35), black)
    coin.data.materials.append(white)
    for f in coin.data.polygons:
        f.material_index = int(f.index % n >= n // 2)
    for s, mat in [(-1, black), (1, white)]:
        ball("Enamel inlay", (CENTER, 320 + s * 34, 372), (13, 13, 4.5), mat)
    sweep(
        "Medallion collar",
        [(CENTER + 73 * cos(a), 320 + 73 * sin(a), 342, 9) for a in (j * pi / 16 for j in range(33))],
        gold,
        sides=24,
    )


def _sage(m, depth):
    hair, gold = m["hair"], m["gold"]
    _cap(hair, 340, 305)
    # Loop each side of the bun up through a narrow circular clasp.
    fur(ball("Topknot • heart", (CENTER, 145, -68), (149, 117, 112), hair, 0.86), 16, 0.05)
    _wave(
        "Topknot • pearl",
        hair,
        1,
        [
            (-36, 224, -37, 91, 116),
            (-90, 124, -48, 75, 104),
            (-33, 75, -37, 54, 92),
            (45, 72, -18, 42, 65),
            (123, 104, -34, 1, 2),
        ],
        (0.25, -1),
        20,
        0.095,
    )
    for s in (-1, 1):
        _wave(
            "Topknot • fluted",
            hair,
            s,
            [
                (41, 249, -48, 83, 110),
                (125, 186, -72, 78, 101),
                (134, 132, -83, 68, 92),
                (89, 78, -110, 47, 70),
                (16, 45, -96, 21, 43),
                (-50, 56, -86, 0.8, 1),
            ],
            (-0.25, -1),
            18,
            0.066,
        )
        _wave(
            "White mane",
            hair,
            s,
            [
                (231, 491, -156, 111, 125),
                (268, 624, -165, 88, 109),
                (251, 763, -174, 75, 97),
                (211, 831, -146, 32, 71),
                (135, 833, -120, 1, 1),
            ],
            (-0.22, 1),
            21,
            0.051,
        )
        _wave(
            "White mane • low curl",
            hair,
            s,
            [
                (245, 482, -106, 91, 101),
                (316, 598, -89, 84, 98),
                (411, 710, -80, 46, 74),
                (415, 782, -66, 30, 42),
                (382, 826, -45, 16, 27),
                (331, 838, -21, 0.4, 0.4),
            ],
            (0.4, 1),
            19,
            0.067,
        )
        _wave(
            "White mane • middle curl",
            hair,
            s,
            [
                (218, 387, -15, 64, 72),
                (306, 485, -8, 81, 98),
                (417, 547, 14, 56, 66),
                (467, 604, 20, 31, 41),
                (462, 656, 11, 17, 26),
                (441, 676, 8, 0.3, 0.3),
            ],
            (1, 0.34),
            20,
            0.07,
        )
        _wave(
            "White mane • split tip",
            hair,
            s,
            [
                (226, 393, 29, 43, 55),
                (286, 492, 54, 65, 68),
                (358, 526, 64, 33, 51),
                (410, 492, 51, 0.2, 0.2),
            ],
            (1, 0.33),
            17,
            0.092,
        )
        _wave(
            "Cheek silver",
            hair,
            s,
            [
                (268, 464, 71, 49, 74),
                (265, 551, 126, 34, 44),
                (258, 631, 98, 16, 31),
                (242, 693, 103, 21, 27),
                (249, 742, 69, 1, 1),
            ],
            (-0.2, 1),
            13,
        )
        _wave(
            "Snow • centre part",
            hair,
            s,
            [
                (0, 444, 290, 1, 1),
                (59, 356, 226, 83, 99),
                (160, 341, 150, 97, 119),
                (260, 384, 92, 60, 79),
                (307, 459, 72, 14, 21),
            ],
            (0.8, -0.55),
            16,
            0.092,
        )
        _wave(
            "Temple tuft",
            hair,
            s,
            [
                (92, 342, 163, 44, 65),
                (184, 366, 203, 48, 48),
                (271, 384, 178, 36, 56),
                (306, 362, 149, 17, 19),
                (311, 328, 124, 0.2, 0.3),
            ],
            (1, 0.28),
            16,
            0.115,
        )

        # The arch is above the convex iris and wraps back onto the temple.
        def arch(name, guides, s=s):
            path = [
                (x, y - 11, max(183, depth(CENTER + s * x, y)) + 42, 0.87 * w, d)
                for x, y, w, d in guides
            ]
            _wave(name, hair, s, path, (1, -0.37), 12, 0.205)

        arch(
            "Brow • left" if s < 0 else "Brow • right",
            [
                (31, 547, 1, 1),
                (54, 528, 19, 21),
                (133, 487, 33, 33),
                (220, 464, 35, 44),
                (294, 440, 24, 31),
                (333, 398, 12, 16),
                (342, 365, 0.3, 0.3),
            ],
        )
        arch(
            "Silver brow • high tip",
            [(38, 541, 3, 8), (94, 494, 19, 28), (157, 443, 15, 19), (211, 405, 0.3, 0.3)],
        )
        arch(
            "Silver brow • outer tip",
            [(114, 501, 6, 12), (184, 458, 17, 27), (245, 436, 11, 18), (280, 404, 0.3, 0.3)],
        )
        _wave(
            "Beard • wisp",
            hair,
            s,
            [
                (65, 726, 148, 19, 32),
                (96, 783, 205, 47, 55),
                (100, 844, 201, 37, 46),
                (70, 895, 176, 0.2, 0.2),
            ],
            (-0.23, 1),
            16,
            0.145,
        )
        _wave(
            "Whisker • moustache",
            hair,
            s,
            [
                (39, 690, 230, 1, 1),
                (84, 705, 236, 28, 34),
                (143, 734, 211, 22, 27),
                (190, 734, 168, 13, 19),
                (216, 712, 138, 0.3, 0.3),
            ],
            (1, 0.22),
            14,
            0.15,
        )
    _wave(
        "Beard • central fall",
        hair,
        1,
        [
            (0, 723, 156, 21, 17),
            (0, 759, 214, 67, 60),
            (0, 826, 229, 82, 63),
            (0, 889, 225, 41, 38),
            (0, 917, 211, 4, 7),
        ],
        (0, 1),
        16,
        0.16,
    )

    band = material("Evergreen silk", "087554", 0.7, texture="cloth")

    # The arc of the headband rises in front and passes behind the knot.
    def hoop(y, width):
        return [
            (CENTER + 128 * sin(a), y - 53 * cos(a), 230 * cos(a) + 28, width)
            for a in (j * pi / 20 for j in range(-20, 21))
        ]

    sweep("Knot • silk band", hoop(262, 37), band, sides=32)
    for y in (228, 296):
        sweep("Knot • hem", hoop(y, 9), gold, sides=24)
    # A single hairpin with two jade beads.
    sweep("Knot • pin", [(334, 246, 4, 13), (920, 246, 4, 13)], gold, sides=32)
    for s in (-1, 1):
        ball("Jade finial", (CENTER + 291 * s, 246, 4), (38, 38, 38), m["jewel"])
        ball("Pin • stop", (CENTER + 255 * s, 246, 4), (11, 25, 25), gold)
        sweep(
            "Silk band • scroll",
            _side(
                s,
                [
                    (100, 241, 219, 1),
                    (91, 222, 245, 4),
                    (72, 235, 262, 5),
                    (47, 229, 282, 6),
                    (41, 207, 284, 7),
                    (21, 210, 293, 7),
                    (20, 221, 295, 5),
                    (29, 221, 294, 1),
                ],
            ),
            gold,
        )
    _taiji(m)


def _ear(s, hair, lining):
    # The concha is recessed into a closed shell, with a soft, forward-curving lip.
    outline = spline(
        [
            (321, 25),
            (269, 82),
            (143, 161),
            (100, 251),
            (131, 384),
            (276, 416),
            (399, 344),
            (418, 245),
            (393, 147),
        ],
        6,
        True,
    )
    n = len(outline)
    rings = [
        (0.002, -123),
        (0.53, -111),
        (0.86, -77),
        (1, -31),
        (1.01, 18),
        (0.94, 60),
        (0.84, 81),
        (0.74, 78),
        (0.62, 53),
        (0.43, 37),
        (0.01, 27),
    ]
    verts = []
    for f, d in rings:
        for u, v in outline:
            x, y = 297 + f * (u - 297), 254 + f * (v - 254)
            verts.append((CENTER + s * x, y, d + 0.12 * (x - 280) - 0.15 * (254 - y)))
    shell = mesh("Fox ear • rim", verts, stitch(n, len(rings)), hair, sub=1)
    shell.data.materials.append(lining)
    for face in shell.data.polygons:
        if 6 * n <= face.index < (len(rings) - 1) * n or face.index == len(shell.data.polygons) - 1:
            face.material_index = 1
    fur(shell, 18, 0.12, (s * 0.24, -1, 0))
    _wave(
        "Ear • vanilla down",
        lining,
        s,
        [
            (271, 328, 40, 29, 22),
            (314, 273, 51, 75, 32),
            (338, 206, 49, 40, 27),
            (330, 131, 49, 0.5, 0.5),
        ],
        (0.2, -1),
        18,
        0.17,
    )
    for j in (0, 1):
        _wave(
            "Ear • outer tuft",
            lining,
            s,
            [
                (285, 342 + j * 36, 56, 56, 43),
                (378, 345 + j * 49, 52, 50 - j * 9, 39),
                (431, 314 + j * 62, 47, 25 - j * 4, 19),
                (449, 269 + j * 77, 32, 0.3, 0.3),
            ],
            (1, -0.45),
            14,
            0.135,
        )


def _silk():
    petals = material("Peony silk", "ff8090", 0.64, texture="cloth")
    nodes, links = petals.node_tree.nodes, petals.node_tree.links
    grad = nodes.new("ShaderNodeAttribute")
    grad.attribute_name = "petal_tip"
    tint = nodes.new("ShaderNodeValToRGB")
    grad.location, tint.location = (-750, 430), (-520, 430)
    tint.color_ramp.elements[0].color = linear("d20937")
    tint.color_ramp.elements[1].color = linear("fff1e3")
    tint.color_ramp.elements.new(0.46).color = linear("ff5574")
    links.new(grad.outputs["Fac"], tint.inputs[0])
    links.new(tint.outputs[0], nodes["Principled BSDF"].inputs["Base Color"])
    return petals


def _flower(s, silk, gold):
    x, y, scale = (302, 393, 1) if s < 0 else (317, 400, 0.88)
    d = 300
    # Seat the flower in the temple lock. Its pin also carries the hanging chain.
    sweep(
        "Rosette • hairpin",
        _side(s, [(x - 40, y + 25, 102, 4), (x - 7, y + 4, 249, 12), (x, y, d, 22)]),
        gold,
        sides=24,
    )
    sweep(
        "Rosette • bail",
        _side(s, [(x, y, d - 14, 6), (x + 15, y + 18, 282, 7), (x + 17, y + 42, 280, 5)]),
        gold,
    )
    for j in range(6):
        a = j * pi / 3 + 0.14 * s
        path = [
            (
                CENTER + s * (x + offset * scale * sin(a)),
                y + offset * scale * cos(a),
                d + lift - 28 * sin(a),
                width * scale,
                rod,
            )
            for offset, lift, width, rod in [
                (4, 0, 10, 10),
                (32, -4, 24, 16),
                (64, 4, 33, 20),
                (91, 18, 19, 14),
                (111, 33, 0.6, 1),
            ]
        ]
        petal = sweep("Rosette • silk petal", path, silk, sides=28, steps=6)
        for drift in (-1, 0, 1):
            veins = [
                (
                    px + s * drift * w * 0.34 * cos(a),
                    py - drift * w * 0.34 * sin(a),
                    pz + r * (1 - 0.06 * drift**2),
                    q,
                )
                for (px, py, pz, w, r), q in zip(path, [0.2, 1.35, 1.04, 0.63, 0.1])
            ]
            vein = sweep("Rosette • petal vein", veins, silk, sides=12, steps=6)
            pigment = vein.data.attributes.new("petal_tip", "FLOAT", "POINT")
            pigment.data.foreach_set(
                "value", [min(1, k / 24 + 0.09) for k in range(25) for _ in range(12)]
            )
        attr = petal.data.attributes.new("petal_tip", "FLOAT", "POINT")
        attr.data.foreach_set("value", [k / 24 for k in range(25) for _ in range(28)])
    ball("Rosette clasp", (CENTER + s * x, y, d + 15), (24, 24, 21), gold)
    ball("Rosette cabochon", (CENTER + s * x, y, d + 29), (17, 17, 12), gold)
    for direction in (-1, 1):

        def pt(dx, dy, dz, r, direction=direction):
            return CENTER + s * (x + direction * dx), y + direction * dy, d + dz, r

        sweep(
            "Gold willow leaf",
            [pt(28, 22, -29, 5), pt(86, 67, -26, 21), pt(118, 85, -25, 15), pt(145, 91, -22, 0.4)],
            gold,
            sides=28,
        )
        sweep("Midrib", [pt(45, 36, -12, 2), pt(85, 67, -7, 3), pt(142, 89, -22, 0.2)], gold)
    px = CENTER + s * (x + 17)
    tip = 640 if s < 0 else 581
    sweep("Fine chain", [(px, y + 39, 280, 5), (px, tip - 67, 274, 5)], gold)
    for yy in (y + 95, tip - 84):
        ball("Filigree bead", (px, yy, 276), (14, 15, 15), gold)
    sweep(
        "Teardrop pendant",
        [
            (px, tip - 77, 276, 7),
            (px, tip - 55, 277, 16),
            (px, tip - 28, 278, 27),
            (px, tip - 8, 279, 19),
            (px, tip, 279, 1),
        ],
        gold,
        sides=32,
    )


def _fox(m):
    hair, gold = m["hair"], m["gold"]
    _cap(hair, 294, 265)
    lining = material("Pale fox down", "ffdfcf", 0.7, texture="fuzz")
    silk = _silk()
    _wave(
        "Rose • turned forelock",
        hair,
        1,
        [
            (38, 254, 44, 44, 41),
            (50, 180, 48, 27, 33),
            (9, 132, 72, 22, 29),
            (-56, 116, 65, 13, 24),
            (-105, 128, 59, 6, 12),
            (-122, 155, 47, 0.2, 0.2),
        ],
        (-0.94, -0.45),
        14,
        0.12,
    )

    _wave(
        "Rose • crown roll",
        hair,
        1,
        [
            (56, 296, 102, 18, 43),
            (28, 231, 145, 49, 64),
            (-31, 210, 102, 46, 74),
            (-104, 238, 74, 31, 55),
            (-141, 280, 50, 0.2, 0.2),
        ],
        (-0.94, 0.5),
        8,
        0.063,
    )
    for s in (-1, 1):
        _ear(s, hair, lining)
        # The inner tresses sit under the fan and tails. Keep the alternating
        # negative spaces between the three outward flicks open in silhouette.
        for name, path in [
            (
                "Nape",
                [
                    (22, 238, -42, 18, 22),
                    (55, 300, -166, 93, 139),
                    (91, 462, -229, 135, 139),
                    (85, 603, -211, 117, 139),
                    (91, 743, -154, 85, 114),
                    (145, 834, -120, 30, 39),
                    (193, 858, -94, 0.25, 0.25),
                ],
            ),
            (
                "Undercurl",
                [
                    (127, 285, -74, 37, 41),
                    (199, 398, -174, 123, 135),
                    (246, 546, -175, 115, 132),
                    (247, 703, -163, 91, 116),
                    (189, 807, -121, 71, 85),
                    (211, 901, -117, 37, 46),
                    (271, 928, -121, 0.2, 0.2),
                ],
            ),
            (
                "Nectar curl",
                [
                    (290, 402, 42, 26, 33),
                    (372, 474, 48, 42, 51),
                    (430, 516, 69, 28, 35),
                    (442, 559, 83, 16, 21),
                    (421, 593, 92, 0.2, 0.3),
                ],
            ),
            (
                "Loop",
                [
                    (293, 449, 68, 30, 39),
                    (339, 523, 83, 46, 59),
                    (392, 581, 108, 31, 34),
                    (401, 627, 121, 22, 28),
                    (386, 663, 130, 14, 18),
                    (361, 679, 131, 0.2, 0.2),
                ],
            ),
            (
                "S curl",
                [
                    (251, 414, 56, 46, 54),
                    (316, 508, 90, 65, 73),
                    (348, 600, 113, 48, 61),
                    (309, 681, 124, 46, 56),
                    (329, 741, 128, 28, 40),
                    (373, 744, 136, 0.2, 0.2),
                ],
            ),
            (
                "Turned ends",
                [
                    (277, 434, 107, 37, 40),
                    (316, 532, 138, 48, 71),
                    (308, 608, 156, 44, 64),
                    (276, 682, 178, 39, 48),
                    (285, 742, 191, 38, 55),
                    (329, 773, 203, 33, 42),
                    (373, 768, 210, 21, 25),
                    (387, 737, 204, 0.3, 0.3),
                ],
            ),
            (
                "Cheek",
                [
                    (271, 404, 155, 33, 49),
                    (271, 496, 185, 41, 52),
                    (256, 560, 197, 30, 40),
                    (258, 611, 207, 24, 36),
                    (234, 647, 209, 13, 19),
                    (207, 646, 206, 0.3, 0.4),
                ],
            ),
        ]:
            _wave("Rose • " + name, hair, s, path, (-0.2, 1), 8, 0.06)
        for name, path in [
            (
                "Crest",
                [
                    (6 * s, 408, 284, 1, 2),
                    (66, 311, 208, 85, 86),
                    (151, 282, 129, 78, 103),
                    (249, 350, 98, 79, 90),
                    (307, 466, 89, 59, 69),
                    (344, 501, 49, 0.3, 0.4),
                ],
            ),
            (
                "Arch",
                [
                    (6 * s, 402, 284, 1, 2),
                    (42, 293, 248, 49, 60),
                    (108, 268, 211, 46, 63),
                    (193, 315, 195, 45, 61),
                    (268, 368, 175, 37, 42),
                    (320, 361, 168, 0.25, 0.3),
                ],
            ),
            (
                "Fringe",
                [
                    (6 * s, 405, 282, 2, 3),
                    (47, 327, 280, 34, 46),
                    (115, 334, 264, 47, 59),
                    (177, 419, 236, 50, 66),
                    (242, 476, 206, 44, 62),
                    (315, 480, 160, 25, 44),
                    (364, 448, 142, 0.2, 0.3),
                ],
            ),
            (
                "Silk scallop",
                [
                    (6 * s, 397, 283, 0.3, 0.3),
                    (59, 312, 296, 24, 41),
                    (118, 324, 291, 31, 47),
                    (183, 408, 273, 31, 40),
                    (229, 446, 254, 23, 28),
                    (282, 448, 227, 12, 15),
                    (324, 422, 214, 0.2, 0.3),
                ],
            ),
        ]:
            _wave("Rose • " + name, hair, s, path, (0.76, 0.62), 7, 0.08)
        _flower(s, silk, gold)
