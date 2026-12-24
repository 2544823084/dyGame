"""Ruyi Jingu Bang, with an independently adjustable grip and chased gold ends."""

from math import cos, pi, sin

from base import ball, fur, group, material, mesh, spline, stitch
from mathutils import Vector

# All measurements are along the shaft. Both ferrules and the closed hand
# use the same local frame so posing the fist never breaks the grip.
GRIP = Vector((246, 862, 317))
DOWN = Vector((0.235, 1, 0)).normalized()
ACROSS = Vector((DOWN.y, -DOWN.x, 0))
FRONT = Vector((0, 0, 1))


def _point(u, h, d):
    return GRIP + u * ACROSS + h * DOWN + d * FRONT


def _polar(a, h, radius):
    return _point(radius * sin(a), h, radius * cos(a))


def _turn(name, profile, mat):
    n = 48
    verts = [_polar(j * 2 * pi / n, h, radius) for h, radius in profile for j in range(n)]
    return mesh(name, verts, stitch(n, len(profile)), mat)


def _relief(origin, sign, mat):
    """Wrap three raised cloud volutes around a sleeve, on a 38-unit radius."""
    path = spline(
        [
            (-40, -37),
            (-22, -32),
            (2, -16),
            (14, 3),
            (11, 21),
            (-4, 30),
            (-21, 25),
            (-24, 9),
            (-16, 0),
            (-5, 3),
            (-3, 12),
        ],
        5,
    )
    n = 10
    for repeat in range(3):
        verts = []
        for i, pos in enumerate(path):
            tangent = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            r = min(4.3, 1.1 + i * 0.42, 0.8 + (len(path) - 1 - i) * 0.55)
            for j in range(n):
                t = j * 2 * pi / n
                a = (pos.x - tangent.y * r * cos(t)) / 38 + repeat * 2 * pi / 3
                height = origin + sign * (pos.y + tangent.x * r * cos(t))
                verts.append(_polar(a, height, 38 + r * sin(t)))
        mesh('Cloud scroll', verts, stitch(n, len(path)), mat)


def build():
    group('Ruyi Jingu Bang', GRIP)
    cinnabar = material('Cinnabar lacquer', 'b71814', 0.39, 0.15, 'leather')
    gold = material('Staff • sunlight', 'ffbc3e', 0.32, 0.68, 'metal')
    dark = material('Staff • antique gold', 'd48417', 0.42, 0.62, 'metal')
    recess = material('Staff • engraved line', '9d4306', 0.5, 0.45)
    # The gilded ferrule at the foot rests on the same plane as the boots.
    top, bottom = -615, (1200 - GRIP.y - 35 * DOWN.x) / DOWN.y
    _turn('Lacquered shaft', [(top + 21, 28), (bottom - 18, 28)], cinnabar)
    for end, sign in [(top, 1), (bottom, -1)]:

        def band(name, profile, mat, end=end, sign=sign):
            _turn(name, [(end + sign * t, r) for t, r in profile], mat)

        band(
            'Gold socket',
            [(0, 35), (2, 40), (6, 43), (14, 43), (19, 38), (112, 38), (120, 35), (145, 33), (149, 28)],
            dark,
        )
        band('Rounded tip', [(0, 32), (1, 38), (4, 42), (9, 44), (14, 44), (19, 41), (21, 37)], gold)
        for t in (20, 106, 131):
            band('Chased groove', [(t, 37), (t + 1, 39), (t + 5, 39), (t + 6, 36)], recess)
        for t, width in ((25, 8), (111, 10), (136, 10)):
            band(
                'Gilt rib',
                [
                    (t - 2, 35),
                    (t, 40),
                    (t + 3, 42),
                    (t + width - 2, 42),
                    (t + width, 40),
                    (t + width + 2, 33),
                ],
                gold,
            )
        band('Inside fillet', [(123, 34), (125, 37), (128, 37), (130, 34)], gold)
        _relief(end + sign * 70, sign, gold)


def gripping_hand(skin):
    """Thumb crosses the top knuckle and the curled fingers pass over the pole."""

    def pad(name, centre, radii, twist=0):
        def bend(u, v, d):
            x, y, z = centre
            return _point(x + u * cos(twist) - v * sin(twist), y + v * cos(twist) + u * sin(twist), z + d)

        shape = ball(name, (0, 0, 0), radii, skin, power=0.88, segments=36, rings=20, deform=bend)
        fur(shape, 1.7, 0.21)

    pad('Holding palm', (16, 0, -35), (67, 72, 43))
    pad('Thumb base', (42, -11, 0), (29, 51, 33), -0.09)
    for i, y in enumerate((-42, -3, 36)):
        pad('Gripping knuckle', (-36, y, -2), (31, 24, 43))
        pad('Gripping finger', (-14, y + 2, 31), ([47, 52, 43][i], 24, 29), -0.07)
    pad('Crossed thumb', (37, -32, 39), (28, 40, 27), 0.42)
