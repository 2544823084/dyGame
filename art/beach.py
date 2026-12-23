"""Build the tropical lobby backdrop with Blender 4.3.
blender -b --factory-startup -t 1 --python-exit-code 1 -P art/beach.py
Pass -- preview for a smaller proof in the working directory.
"""
from math import cos, sin, tau, pi, radians
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'art'))
import props
from props import _material as material

preview = 'preview' in sys.argv
rng = Random(246)
rand = rng.uniform
choice = rng.choice
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
group = bpy.context.collection
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4 if preview else 32
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 3
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 1
scene.cycles.sample_clamp_indirect = 3.5
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = .024
scene.view_settings.view_transform = 'Standard'
scene.view_settings.exposure = -.12
scene.render.resolution_x = 1600
scene.render.resolution_y = 900
scene.render.resolution_percentage = 60 if preview else 100
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 94
scene.render.filepath = str(Path.cwd() / 'beach-preview.jpg' if preview else ROOT / 'assets/beach.jpg')

# Orthographic theatre. One metre across the set is 50 pixels in the lobby.
pitch = radians(25)
bpy.ops.object.camera_add(location=(0, -90 * cos(pitch), 90 * sin(pitch)))
camera = scene.camera = bpy.context.object
camera.rotation_euler = (pi / 2 - pitch, 0, 0)
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 32
camera.data.clip_end = 200


def level(px, depth):
    return ((450 - px) / 50 - depth * sin(pitch)) / cos(pitch)


def ground(px):
    return (450 - px) / (50 * sin(pitch))


scene.world = bpy.data.worlds.new('Clear morning')
scene.world.use_nodes = True
sky = scene.world.node_tree.nodes['Background']
sky.inputs[0].default_value = (.65, .82, 1.0, 1)
sky.inputs[1].default_value = .7
bpy.ops.object.light_add(type='SUN', location=(-18, -24, 55))
sun = bpy.context.object
sun.data.energy = 2.15
sun.data.color = (1, .935, .78)
sun.data.angle = .22
sun.rotation_euler = Vector((.56, .38, -.94)).to_track_quat('-Z', 'Y').to_euler()


def oval(x, y, z, w, d, h, color, angle=0):
    return props._oval(group, (x, y, z), (w, d, h), color, (0, 0, angle))


def flat(outline, z, color):
    obj = props._mesh(group, 'Coast', [(x, y, z) for x, y in outline],
                      [tuple(range(len(outline)))], color)
    obj.data.polygons[0].use_smooth = False


def glow(color, energy):
    mat = material(color)
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Emission Color'].default_value = mat.diffuse_color
    shader.inputs['Emission Strength'].default_value = energy


def gradient(name, axis, stops, luminous=False):
    mat = material(name)
    tree = mat.node_tree
    pos = tree.nodes.new('ShaderNodeTexCoord')
    split = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(pos.outputs['Generated'], split.inputs[0])
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    first, last = ramp.color_ramp.elements
    ramp.color_ramp.elements.remove(last)
    for i, (at, color) in enumerate(stops):
        point = ramp.color_ramp.elements.new(at) if i else first
        point.position = at
        point.color = material(color).diffuse_color
    tree.links.new(split.outputs[axis], ramp.inputs[0])
    if luminous:
        light = tree.nodes.new('ShaderNodeEmission')
        tree.links.new(ramp.outputs[0], light.inputs[0])
        tree.links.new(light.outputs[0], tree.nodes['Material Output'].inputs[0])
    else:
        shader = tree.nodes['Principled BSDF']
        shader.inputs['Roughness'].default_value = .8
        tree.links.new(ramp.outputs[0], shader.inputs[0])


def cloud(x, pixel, s, depth):
    z = level(pixel, depth)
    for dx, dz, w, h in ((0, .04, 2.6, .31), (-1.39, .34, .96, .59),
                         (-.3, .71, 1.16, 1.02), (.86, .48, .95, .79), (1.75, .2, .66, .45)):
        oval(x + s * dx, depth, z + s * dz, s * w, s * .63, s * h, 'FCFFFF')


def sunshine():
    # The sun and the little gull silhouettes are moulded in the camera plane.
    x, y = -7.65, 13
    z = level(108, y)
    glow('FFE15B', .52)
    oval(x, y, z, .79, .79, .79, 'FFE15B')
    for i in range(12):
        a = i * tau / 12 + .1
        obj = oval(x + cos(a) * 1.13, y + sin(a) * sin(pitch) * 1.13,
                   z + sin(a) * cos(pitch) * 1.13, .14 + .05 * (i % 2), .058, .058, 'FFE15B')
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = Vector((cos(a), sin(a) * sin(pitch), sin(a) * cos(pitch))).to_track_quat('X', 'Z')
    glow('FFFEEE', .28)
    for x, pixel, s in ((6.71, 223, .68), (8.21, 198, 1), (9.44, 166, .49)):
        for sign in [-1, 1]:
            wing = oval(x + sign * .32 * s, 10, level(pixel, 10), .42 * s,
                        .07 * s, .069 * s, 'FFFEEE')
            wing.rotation_euler.y = -.37 * sign


def skybox():
    # A painted cyclorama lets us light the clouds separately from the sky.
    y = 21
    wall = props._mesh(group, 'Sky', [(x, y, level(v, y)) for x, v in
                      [(-18, 431), (18, 431), (18, -20), (-18, -20)]],
                      [(0, 1, 2, 3)], '6ADDFD')
    wall.visible_shadow = False
    gradient('6ADDFD', 'Z', [(0, 'EFFFF3'), (.18, 'B9F5FF'), (.58, '76E2FF'), (1, '32B6FF')], True)
    glow('FCFFFF', .2)
    # The elevated cloud bank leaves clear sky behind the title.
    for x, y, s in [(-16, 308, 1.42), (-12, 319, 1.1), (-7, 346, 1.72),
                    (-1, 363, 1.1), (4, 338, 1.42), (10, 351, 1.55), (15, 326, 1.9)]:
        cloud(x, y, s, 16 + rand(-.5, .5))
    for x, y, s in [(-14.7, 155, .75), (-8.92, 219, .8), (7.72, 124, .69),
                    (12.26, 219, .83), (15.9, 131, 1.07)]:
        cloud(x, y, s, 12)
    sunshine()


def mountains():
    # Distant stacks are turquoise from aerial perspective.
    for x, radius, h in [(-16, 4.1, 1.5), (-10.9, 2.1, 2.2), (-8.5, 2.6, 1.3),
                         (-6.4, 2.0, 2.05), (-3.25, 1.7, .68), (2.9, 2.4, .86),
                         (4.4, 1.82, 1.76), (7.3, 2.65, 1.21), (11.2, 2.52, 2.31),
                         (14, 2.7, 1.7)]:
        y = rand(5, 6.4)
        z = level(389, y)
        for i in range(3):
            size = radius * (1 - i * .22)
            pos = x + i * radius * .45
            oval(pos, y - i * .1, z, size, .9, h * (1 - i * .23),
                 choice(('70D9CA', '68D1CA', '92E1CC', '55C7C3')))


def shore(x):
    return ground(479 + .132 * x ** 2 + 5 * sin(x * .87) + 2.3 * sin(x * 2.57))


def water():
    horizon = ground(371)
    flat([(-20, -8), (20, -8), (20, horizon), (-20, horizon)], 0, '26CCD6')
    gradient('26CCD6', 'Y', [(0, 'A6FFF2'), (.49, '63EFE0'), (.64, '23DDD4'),
                             (.81, '04C2D4'), (1, '029CE0')])
    for _ in range(200):
        x = rand(-16.1, 16.1)
        y = rand(shore(x), horizon)
        w = rand(.06, .8) * (1 if y < 2 else .66)
        oval(x, y, .002, w, rand(.022, .075), .018, choice(('ACFFFB','55D9EC','70EDE2')), rand(-.1,.1))


def island(x, y, scale, lean):
    def mound(w, h, z, color):
        oval(x, y, z * scale, w * scale, w * scale * .55, h * scale, color)
    mound(4.05, .09, -.046, '88F2EA')
    mound(3.62, .12, -.05, 'F4FFED')
    mound(3.45, .63, -.12, 'FFD47E')
    mound(2.62, .69, .05, '85D74A')
    for dx, size in ((-.62, 1.06), (1, .69)):
        palm = props.palm(x + dx * scale * lean, y, scale * size, 0 if dx > 0 else pi)
        palm.location.z = .56 * scale
    for i in range(6):
        dx = rand(-2.3, 2.3)
        pos = x + dx * scale, y - .67 * scale
        oval(*pos, .51 * scale, .8 * scale, .54 * scale, rand(.33,.77) * scale,
             choice(('54C64A','35B561','7DD93A')))
    props.rocks(x + 2.4 * scale, y - .72 * scale, scale * .6).location.z = .11 * scale
    props.garden(x - 1.57 * scale, y - .88 * scale, scale * .77).location.z = .24 * scale


def beach():
    # Foam traces the shore at three slightly different levels.
    points = [i / 12 for i in range(-216, 217)]
    for dy, z, color in ((.72, .017, 'B2FFF4'), (.44, .043, 'FCFFF1'),
                          (.11, .054, 'F5C66C'), (0, .082, 'FFDC88')):
        outline = [(-18, -23), (18, -23)] + [(x, shore(x) + dy) for x in reversed(points)]
        flat(outline, z, color)
    gradient('FFDC88', 'Y', [(0, 'FFB958'), (.48, 'FFD77A'), (.95, 'FFE39B'), (1, 'FFDB8A')])
    for _ in range(80):
        x = rand(-16, 16)
        oval(x, shore(x) + rand(.33, .74), .043, rand(.045,.32), rand(.085,.26), .034, 'FCFFF1')
    for _ in range(580):
        x, y = rand(-16, 16), rand(-22, -2.9)
        if y > shore(x) or abs(x) < 12 and rng.random() < .55:
            continue
        s = rand(.02, .106)
        oval(x, y, .075, 1.55*s, s, .28*s, choice(('E8AA57','FFEEB3','FFE9AC','FFCA6D')), rand(-.7,.7))


def beach_ball(x, y, r):
    # Six vinyl panels; the inset cap points up and towards the viewer.
    rows = [props._circle(sin(a), cos(a), n=72) for a in
            (pi * (i / 36 - .5) for i in range(1, 36))]
    ball = props._layers(group, 'Beach ball', rows, 'FFFAEC', gloss=True)
    ball.scale = (r,) * 3
    ball.rotation_euler = (.72, -.54, .15)
    ball.location = (x, y, r + .07)
    for tint in ('FF4237', 'FFC80D', '1BC6F1'):
        ball.data.materials.append(material(tint, True))
    for face in list(ball.data.polygons)[2:]:
        face.material_index = (1, 0, 2, 0, 3, 0)[(face.index - 2) % 72 // 12]
    for z in (-.99, .99):
        cap = oval(0, 0, z, .18, .18, .048, 'FFF7E6')
        cap.parent = ball


def foreground():
    beach_ball(14.54, ground(697), .85)
    for side in (-1, 1):
        palm = props.palm(side * 15, ground(565), 1.37 if side < 0 else 1.45, pi if side > 0 else .32)
        palm.rotation_euler.y = .16 if side > 0 else .085
        for x, y, s in ((15.9, 563, 1.31), (14.79, 582, .98), (13.7, 561, .74)):
            props.garden(side*x, ground(y), s, rand(0, tau))
        props.rocks(side*14.9, ground(589), .96)
        stars = [(14.37, 654, 1.52), (12.54, 691, .81)] if side < 0 else [(12.77, 701, .95)]
        for x, y, s in stars:
            obj = props.starfish(side*x, ground(y), s)
            obj.location.z = .065
            obj.rotation_euler.z = rand(0, tau)
        for j in range(7):
            angle = .1 + j * .435
            props._leaf(group, (14.25*side, ground(884), .13), angle,
                        3.52 + .46 * sin(j), .72, 2.25 + .81 * sin(j * 2), .72,
                        ('108E63','19B961','69D24A')[j % 3])
        for x, y, s in ((15.66, 906, 2.24), (13.36, 954, 2.16), (10.98, 966, 1.52)):
            obj = props.garden(side*x, ground(y), s, rand(-.35, .35))
            obj.rotation_euler.x = radians(24)


skybox()
mountains()
water()
island(-11.4, 1.65, .5, 1)
island(15.93, 2.15, .64, -1)
island(-4.5, 3.15, .22, -1)
island(6.5, 2.97, .31, 1)
beach()
foreground()
bpy.ops.render.render(write_still=True)
