"""Wukong's layered silk, tiger pelt, embroidered jacket and cloud boots."""

from math import cos, exp, pi, sin

from base import ball, fur, group, material, mesh, sweep


def _loft(name, rings, mat, sub=2, closed=False):
    """Join transverse sections. Closed lofts form piping around an entire hem."""
    n = len(rings[0])
    verts = [point for row in rings for point in row]
    faces = []
    for i in range(len(rings) if closed else len(rings) - 1):
        a, b = i * n, ((i + 1) % len(rings)) * n
        for j in range(n):
            k = (j + 1) % n
            faces.append((a + j, a + k, b + k, b + j))
    if not closed:
        faces += [tuple(reversed(range(n))), tuple(range(len(verts) - n, len(verts)))]
    return mesh(name, verts, faces, mat, sub=sub)


def _angles(n=80):
    return [2 * pi * j / n for j in range(n)]


def _fit(name, profile, mat):
    # Cross section: centre x, y, depth, lateral and sagittal radii.
    rings = [[(x + w * sin(a), y, d + r * cos(a)) for a in _angles()] for x, y, d, w, r in profile]
    return _loft(name, rings, mat)


def _piping(name, curve, mat, width, height):
    rings = []
    for a in _angles(112):
        x, y, d = curve(a)
        rings.append(
            [
                (x + width * sin(a) * cos(b), y + height * sin(b), d + width * cos(a) * cos(b))
                for b in _angles(12)
            ]
        )
    return _loft(name, rings, mat, sub=1, closed=True)


def _jacket(cloth, gold):
    group('Body')
    _fit(
        'Black silk jacket',
        [
            (633, 692, 0, 114, 110),
            (632, 742, 0, 202, 144),
            (632, 794, 0, 233, 174),
            (635, 869, 0, 230, 177),
            (642, 918, 0, 212, 173),
            (643, 963, 0, 193, 160),
            (643, 982, 0, 179, 142),
        ],
        cloth,
    )
    _fit(
        'Shorts',
        [
            (643, 930, 0, 164, 125),
            (643, 1004, 0, 219, 155),
            (643, 1080, 0, 200, 143),
            (643, 1101, 0, 144, 118),
            (643, 1103, 0, 102, 92),
        ],
        cloth,
    )

    def front(x):
        return 176 * max(0.01, 1 - ((x - 638) / 216) ** 2) ** 0.5

    # Continuous, tapered gold appliqué following the jacket's curvature.
    for s in (-1, 1):
        for name, path in (
            ('Cloud collar', [(113, 823, 7), (86, 854, 11), (67, 895, 13), (51, 942, 17)]),
            (
                'Cloud tip',
                [
                    (45, 931, 13),
                    (72, 921, 11),
                    (90, 900, 10),
                    (110, 890, 7),
                    (126, 891, 4),
                    (134, 896, 0.4),
                ],
            ),
        ):
            sweep(name, [(657 + s * u, y, front(657 + s * u) - 1, r, min(r, 8)) for u, y, r in path], gold)
    sweep('Jacket piping', [(657, y, front(657) - 1, 3) for y in (814, 887, 955)], cloth)


def _boot(side, cloth, gold, leather):
    ankle = 643 + side * 143
    group('Foot.L' if side < 0 else 'Foot.R', (ankle, 1118, 10))
    _fit(
        'Gathered trouser leg',
        [
            (ankle, 964, 0, 76, 80),
            (ankle, 1017, 0, 103, 96),
            (ankle + side * 4, 1084, 4, 118, 110),
            (ankle, 1118, 6, 108, 105),
            (ankle, 1148, 6, 89, 96),
            (ankle, 1158, 6, 81, 90),
        ],
        cloth,
    )

    # A waved opening rises across the toe, dipping at the inside ankle.
    x = 645 + side * 161

    def rim(a):
        return x + 98 * sin(a), 1120 - 20 * sin(2.3 * side * sin(a)), 26 + 115 * cos(a)

    rings = []
    for dy, wave, w, r, shift, d in [
        (6, 1, 85, 104, -5, 21),
        (0, 1, 95, 110, 0, 24),
        (3, 1, 99, 115, 0, 26),
        (18, 0.86, 105, 126, 1, 31),
        (38, 0.17, 110, 133, 1, 34),
        (53, 0, 109, 133, 0, 34),
        (58, 0, 105, 129, 0, 34),
    ]:
        rings.append(
            [
                (x + side * shift + w * sin(a), 1120 + dy + wave * (rim(a)[1] - 1120), d + r * cos(a))
                for a in _angles()
            ]
        )
    _loft('Golden cloud boot', rings, gold)
    _piping('Scalloped binding', rim, gold, 6, 6)
    _fit(
        'Leather outsole',
        [
            (x, 1164, 34, 103, 126),
            (x, 1172, 34, 110, 132),
            (x, 1186, 34, 112, 133),
            (x, 1199, 34, 104, 124),
            (x, 1200, 34, 98, 119),
            (x, 1200, 34, 92, 115),
        ],
        leather,
    )
    _piping('Sole welt', lambda a: (x + 107 * sin(a), 1173, 34 + 132 * cos(a)), gold, 3, 4)


def _belt(silk, gold):
    group('Body')
    _fit(
        'Silk waistband',
        [
            (642, 916, 0, 199, 162),
            (642, 919, 0, 217, 182),
            (642, 954, 0, 211, 183),
            (642, 984, 0, 221, 182),
            (642, 988, 0, 210, 171),
        ],
        silk,
    )
    for i, y in enumerate((922, 941, 960)):

        def fold(a, i=i, y=y):
            return (
                642 + (212 + 3 * (i - 1) ** 2) * sin(a),
                y + 15 * cos(a) + 4 * sin(2 * a + i * 0.8),
                (179 + 3 * i) * cos(a),
            )

        _piping('Sash pleat', fold, silk, 10, 12)

    garnet = material('Crimson enamel', 'd40b21', 0.21, 0.09)
    bronze = material('Buckle recess', '78340b', 0.42, 0.36)
    ball('Buckle backing', (659, 958, 195), (53, 51, 16), bronze)
    _loft(
        'Gilt bezel',
        [
            [
                (659 + (43 + 9 * cos(b)) * sin(a), 958 + (42 + 9 * cos(b)) * cos(a), 208 + 10 * sin(b))
                for b in _angles(16)
            ]
            for a in _angles(64)
        ],
        gold,
        sub=1,
        closed=True,
    )
    ball('Enamel cabochon', (659, 958, 210), (34, 33, 17), garnet)


def _pelt():
    group('Body')
    stripe = material('Tiger stripe', '411d0b', 0.75, texture='fuzz')
    amber = material('Ochre pelt', 'f89919', 0.69, texture='fuzz')
    ivory = material('Winter fur', 'ffe4bd', 0.76, texture='fuzz')

    def point(a, t, lift=0):
        # Raised slit under the clasp, curved, slightly asymmetric front panels.
        u = abs(sin(a) - 0.061)
        hem = 1020 + 55 * exp(-(((u - 0.33) / 0.45) ** 2)) - 43 * exp(-((u / 0.093) ** 2)) * max(cos(a), 0)
        w, r = 193 + 69 * t + lift, 165 + (55 - 41 * exp(-((u / 0.19) ** 2))) * t + lift
        return (643 + w * sin(a), 958 + (hem - 958) * t, r * cos(a))

    rings = [
        [point(a, t, lift) for a in _angles(128)]
        for t, lift in ((0, 0), (0.35, 0), (0.74, 0), (1, 0), (1, -12), (0.96, -18))
    ]
    _loft('Split tiger skirt', rings, amber)
    # The tapered stripes bend along the same flaring surface as the cloth.
    for i in range(22):
        a = i * 2 * pi / 22 - 0.09
        direction = 1 if i % 4 < 2 else -1
        end = (0.63, 0.94, 0.75, 0.89)[i % 4]
        rows = []
        for t, w in ((0.1, 0.035), (0.37, 0.072), (0.55, 0.061), (0.77, 0.063), (0.92, 0.034), (1, 0.001)):
            angle = a + 0.10 * direction * sin(4 * t + i)
            rows.append([point(angle + w * sin(b), t * end, 1 + 1.8 * cos(b)) for b in _angles(12)])
        _loft('Tiger stripe', rows, stripe, sub=1)
    binding = _piping('Ivory fur trim', lambda a: point(a, 1), ivory, 16, 17)
    fur(binding, length=10, density=0.55, comb=(0, 1, 0))


def _scarf(silk):
    group('Scarf', (627, 757, 0))
    rings = []
    # The two folds cross asymmetrically below the chin.
    for dy, w, r in [
        (-80, 168, 114),
        (-47, 208, 183),
        (-6, 227, 200),
        (25, 213, 211),
        (52, 197, 196),
        (65, 152, 154),
    ]:
        rings.append(
            [(626 + w * sin(a), 758 + dy + 59 * cos(a) - 12 * sin(a), 4 + r * cos(a)) for a in _angles()]
        )
    _loft('Scarf wrap', rings, silk)
    sweep(
        'Scarf upper fold',
        [
            (409, 785, 45, 8),
            (443, 767, 117, 24),
            (516, 782, 172, 35),
            (616, 790, 196, 39),
            (706, 784, 178, 37),
            (780, 764, 131, 26),
            (828, 750, 62, 12),
        ],
        silk,
    )
    sweep(
        'Scarf diagonal fold',
        [
            (424, 789, 53, 11),
            (481, 803, 156, 20),
            (556, 839, 188, 24),
            (646, 853, 205, 31, 24),
            (716, 838, 190, 34),
            (784, 795, 163, 26),
            (837, 742, 55, 13),
        ],
        silk,
    )
    # Wrap the flying end down from the knot at the nape.
    sweep(
        'Scarf knot',
        [(696, 749, -130, 38), (744, 775, -143, 45), (792, 825, -136, 37), (845, 865, -119, 27)],
        silk,
    )
    # Two lips of a ribbon undulating behind the raised fist. Each transverse
    # section bends toward the camera at the selvage and turns at the tip.
    rows = []
    for x, y, d, h, twist, fold in [
        (771, 813, -94, 32, 10, 0),
        (877, 870, -111, 49, -25, 0.45),
        (944, 904, -98, 48, -46, 0.9),
        (1004, 876, -86, 65, -28, 1),
        (1052, 842, -92, 76, 39, 0.76),
        (1095, 786, -134, 37, 38, 0.24),
        (1131, 784, -169, 12, 16, 0),
        (1158, 799, -181, 1, 2, 0),
    ]:
        cross = []
        for a in _angles(48):
            t = cos(a)
            # Double back at the lower selvage, then unfold toward the tip.
            roll = fold * max(0, t)
            cross.append(
                (
                    x + twist * 0.44 * t,
                    y + h * (t + 0.5 * roll * sin(2 * pi * t)),
                    d + twist * t + min(h, 16) * cos(2 * a) + min(h, 5) * sin(a) + 42 * roll * sin(pi * t),
                )
            )
        rows.append(cross)
    _loft('Flying silk', rows, silk)


def build():
    cloth = material('Midnight brocade', '302022', 0.77, texture='cloth')
    silk = material('Vermilion silk', 'cd0d19', 0.57, texture='cloth')
    gold = material('Burnished gold', 'ffb72d', 0.40, 0.58, texture='metal')
    leather = material('Walnut leather', '432620', 0.62, texture='leather')
    _jacket(cloth, gold)
    for s in (-1, 1):
        _boot(s, cloth, gold, leather)
    _pelt()
    _belt(silk, gold)
    _scarf(silk)
