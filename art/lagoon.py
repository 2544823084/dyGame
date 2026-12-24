"""Build the arena in base map units shared with battlefield.ts.
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/lagoon.py
Pass -- preview to render a quick check into the current directory.
"""
import json
from math import acos, cos, sin, tau, pi
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'art'))
import props
from props import _material as material

layout = json.loads((ROOT / 'src/lagoon.json').read_text())
preview = 'preview' in sys.argv
rng = random.Random(19)
rand = rng.uniform
choice = rng.choice
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
group = bpy.context.collection
scene.render.engine = 'CYCLES'
scene.cycles.samples = 5 if preview else 12
import _cycles
scene.cycles.use_denoising = bool(getattr(_cycles, 'with_openimagedenoise', False))
scene.cycles.max_bounces = 3
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 1
scene.cycles.sample_clamp_indirect = 4
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = .017
scene.view_settings.view_transform = 'Standard'
scene.view_settings.exposure = -.13
scene.render.resolution_percentage = 50 if preview else 100
# The follow camera displays only a small window of this board at once.
scene.render.resolution_x = 2048 if preview else 4096
scene.render.resolution_y = round(scene.render.resolution_x * layout['cameraHeight'] / layout['cameraWidth'])
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 81
scene.render.filepath = str(Path.cwd() / 'preview.jpg' if preview else ROOT / 'assets/lagoon.jpg')

bpy.ops.object.camera_add()
camera = scene.camera = bpy.context.object
camera.data.type = 'ORTHO'
camera.data.ortho_scale = layout['cameraWidth']
pitch = acos(layout['depthScale'])
camera.location = (0, -120 * sin(pitch), 120 * cos(pitch))
camera.rotation_euler = (pitch, 0, 0)
camera.data.clip_end = 300

scene.world = bpy.data.worlds.new('Blue sky')
scene.world.use_nodes = True
sky = scene.world.node_tree.nodes['Background']
sky.inputs[0].default_value = (.77, .86, 1.0, 1)
sky.inputs[1].default_value = .54
bpy.ops.object.light_add(type='SUN', location=(-35, 28, 57))
sun = bpy.context.object
sun.data.energy = 2.65
sun.data.color = (1, .94, .79)
sun.data.angle = .204
sun.rotation_euler = Vector((.68, -.53, -.95)).to_track_quat('-Z', 'Y').to_euler()


def slab(x, y, w, h, low, top, color, radius=.4, bevel=.07, spin=0):
    # Rounded contact silhouettes with independently rolled upper edges.
    r = min(radius, .49 * min(w, h))
    corners = ((1, 1), (-1, 1), (-1, -1), (1, -1))
    pts = []
    for i, (a, b) in enumerate(corners):
        for j in range(6):
            angle = pi / 2 * (i + j / 5)
            pts.append((a * (w / 2 - r) + r * cos(angle), b * (h / 2 - r) + r * sin(angle)))
    obj = props._slab(group, pts, low, top, color, bevel)
    obj.location.x, obj.location.y = x, y
    obj.rotation_euler.z = spin
    return obj


def disc(x, y, z, radius, thickness, color, bevel=.04):
    ring = [(x + cos(tau * i / 80) * radius, y + sin(tau * i / 80) * radius) for i in range(80)]
    return props._slab(group, ring, z - thickness, z, color, bevel)


def texture(color, other, scale, kind='Noise', edge=False):
    mat = material(color)
    tree = mat.node_tree
    base = tree.nodes['Principled BSDF']
    base.inputs['Roughness'].default_value = .65
    coords = tree.nodes.new('ShaderNodeTexCoord')
    tex = tree.nodes.new('ShaderNodeTex' + kind)
    tex.inputs['Scale'].default_value = scale
    if edge:
        tex.feature = 'DISTANCE_TO_EDGE'
    tree.links.new(coords.outputs['Object'], tex.inputs[0])
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    for stop, at, tint in zip(ramp.color_ramp.elements, (0, .045) if edge else (.26, .71), (other, color)):
        stop.position = at
        stop.color = material(tint).diffuse_color
    tree.links.new(tex.outputs[0], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], base.inputs['Base Color'])
    return ramp


def ocean():
    mat = material('16ced3')
    tree = mat.node_tree
    bsdf = tree.nodes['Principled BSDF']
    noise = texture('16ced3', '178ace', .043)
    cells = texture('16ced3', '8bf6f2', .215, 'Voronoi', True)
    mix = tree.nodes.new('ShaderNodeMixRGB')
    mix.inputs[0].default_value = .16
    tree.links.new(noise.outputs[0], mix.inputs[1])
    tree.links.new(cells.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], bsdf.inputs['Base Color'])
    slab(0, 0, 210, 148, -4, -3.6, '16ced3')
    # Tiny catches of light and distant sandbars frame the playable area.
    for _ in range(470):
        x, y = rand(-75, 75), rand(-52, 52)
        if abs(x) < 50 and abs(y) < 30:
            continue
        props._oval(group, (x, y, -3.6), (rand(.11, 1.1), rand(.05, .17), .05),
                    choice(('99fffe', '73e2ff', '5fd7ff')), (0, 0, rand(-.18, .18)))
    for x, y, s in [(-57,-29,.8), (55,30,.75), (66,-13,1.2), (-68,18,1.15)]:
        for i in range(3):
            props.rocks(x + i * 1.45 * s, y - .5 * i, (2.3 - .6 * i) * s).location.z = -3.95
        props.garden(x, y, 1.1 * s).location.z = -2.85


def island(cx, width, h):
    for z, top, delta, rad, shade, bevel in [
        (-3.75,-3.55,2.9,4,'58dfdc',.08), (-3.65,-3.50,1.7,3.6,'acfff3',.07),
        (-3.62,-3.44,1.2,3.4,'fffde4',.09), (-3.55,-2.85,.9,3.1,'f6c261',.24),
        (-3.40,-.68,.20,2.6,'c57236',.25), (-1.29,-.4,.56,2.9,'ffca66',.26),
        (-.72,-.18,.32,2.6,'65b437',.19), (-.60,-.045,.18,2.5,'d8ed69',.22),
        (-.43,0,-.20,2.4,'9cde46',.20)
    ]:
        slab(cx, 0, width + delta, h + delta, z, top, shade, rad, bevel)
    # Sandstone cliff strata, tinted by the cyan reflected sky.
    for side in [-1, 1]:
        for k in range(int(width // 2.6)):
            x = -width / 2 + 2 + k * 2.57
            if x > width / 2 - 1.8:
                break
            slab(cx+x, side * h / 2, 2.65, .84, -3.19, rand(-1.7,-.94),
                 choice(('dda15b','ffb152','ffcb73')), .36, .11)
        for k in range(22):
            slab(cx + side * width / 2, -27+k*2.56, .74, 2.65, -3.19, -1.1,
                 choice(('dda15b','ffb152','ffcb73')), .28, .11)
    for _ in range(round(width*h*.28)):
        x, y = rand(-width/2+.8,width/2-.8), rand(-h/2+.8,h/2-.8)
        r = rand(.04,.19)
        props._oval(group, (cx+x, y, -.012), (r*1.6, r, .028),
                    choice(('88cf48','baed54','cbef6a','83c43c')), (0,0,rand(-.45,.45)))


def bridge(x, y, w, h):
    n = 9
    for i in range(n):
        u = (i + .5) / n - .5
        z = .10 + .32 * cos(pi * u)
        slab(x + w*u, y, w/n - .04, h + rand(-.1,.1), z-.5, z,
             choice(('ec9950','f2ac65','ffc27b')), .12,.095)
        for sign in [-1, 1]:
            disc(x+w*u, y+sign*(h/2-.48), z+.032, .069, .042, '93432c', .02)
    for s in [-1, 1]:
        ly = y + s*(h/2+.06)
        slab(x, ly, w + .52, .32, -.34, .42, 'a2542a', .11, .08)
        slab(x, ly, w+.5, .35,.25,.54,'ffd388',.17,.095)
        for side in [-1,1]:
            xp = x + side*(w/2-.35)
            disc(xp,ly,.8,.47,3.7,'984727')
            disc(xp,ly,.56,.51,.26,'ffac43')
            disc(xp,ly,.9,.49,.21,'ffda8f')
            disc(xp,ly,.94,.32,.09,'c57c47')


def paving():
    # Light, slightly irregular stone insets form three cross-island lanes.
    for row in layout['lanes']:
        for side in (-1,1):
            for ix in range(9):
                x = 29.1 - ix * 2.26
                if row != 0 and x < 12:
                    continue
                for j in range(-1, 2):
                    sx, sy = x*side, row + j * 1.54
                    if ix > 5 and j != 0 and (ix+j) % 3 == 0:
                        continue
                    slab(sx,sy,2.19,1.45,-.14,.055,choice(('ffe29a','ffecb3','fbdd9a')), .25,.08)
            for j in range(3):
                for ix in range(-1,2):
                    slab(side*(38.32 + 2.1*j),row+ix*1.54,2.03,1.45,-.13,.055,
                         choice(('ffedb5','ffe5a1','fbdb92')),.27,.08)
    for side in (-1, 1):
        for i in range(5):
            x = (i % 2 - .5) * 1.35
            slab(x, side*(9+i*2.15), 2.28-i*.095, 1.78, -.10, .09,
                 choice(('ffe9b1', 'fff3c2')), .65, .09, rand(-.38,.38))
        for j in (-1,1):
            for i in range(4):
                slab(side*(8.3+i*1.68),j*(6.5+i*2.41),rand(1.8,2.4),rand(1.24,1.82),-.09,.11,
                     choice(('f8e8ad','ffefb0')),.57,.09,rand(-.35,.35)+side*j*.92)
    # The centre court is flush with the turf, leaving clean sightlines.
    disc(0,0,.07,7.62,.32,'dda453')
    disc(0,0,.12,7.40,.23,'ffedb2')
    disc(0,0,.14,5.94,.12,'efa873')
    disc(0,0,.18,5.7,.13,'ffe19a')
    for i in range(32):
        a = tau*i/32
        slab(6.66*cos(a), 6.66*sin(a), 1.24,1.21,.10,.22,
             ['fff2c1','ffe5a1','ffebb1','ffe7b0'][i % 4],.12,.05,a)
    disc(0,0,.217,2.80,.09,'ffac4b')
    disc(0,0,.265,2.52,.10,'ffcc44')
    for j in range(12):
        a = tau * j / 12
        slab(3.93*cos(a), 3.93*sin(a), 1.29,.50,.16,.25,'ffb041', .24,.04,a)
    for sign in [-1,1]:
        props._oval(group,(.98*sign,.32,.268),(.26,.43,.08),'c57132')
        props._oval(group,(1.62*sign,-.38,.268),(.39,.26,.064),'f88b42')
    for i in range(15):
        a = 3.7 + i * .145
        props._oval(group,(.78*cos(a),.78*sin(a)-.18,.269),(.14,.125,.072),'c57132')


def populate():
    half = layout['height']/2
    flank = (layout['width']/2 + layout['wing'])/2
    inner, outer = layout['innerWall'], layout['outerWall']
    for side in [-1,1]:
        props.wall(side*inner['x'],0,inner['width'],inner['length'],-side)
        for y in layout['lanes']:
            bridge(side*(half+layout['wing'])/2,y,layout['wing']-half+.8,layout['bridgeHalf']*2)
        for sign in [-1,1]:
            props.wall(side*outer['x'],sign*outer['y'],outer['width'],outer['length'],side)
            for cover in layout['cover']:
                x, y = side*cover['x'], sign*cover['y']
                if cover['model'] == 'palm':
                    props.palm(x,y,1.33,(pi if side < 0 else 0)+side*sign*.34)
                    props.garden(x+.48,y-.67,.84)
                elif cover['model'] == 'tree':
                    props.tree(x,y,1.3,side==1)
                    props.garden(x-.54,y-.80,.72)
                else:
                    props.rocks(x,y,1.67)
                    props.garden(x+.68,y+.37,.82)
            for pad in layout['boosts']:
                if pad['x'] or side > 0:
                    props.pad(side*pad['x'], sign*pad['y'], pad['radius']).location.z=.08
            for x in (28.25, 39.3, 49.1):
                props.garden(side*x,sign*28.1,1.47,rand(0,tau))
                props.garden(side*(x-.90),sign*28.96,.91,rand(0,tau))
                props.garden(side*(x+.71),sign*26.60,.73,rand(0,tau))
                props.rocks(side*(x+rand(-1.5,1.5)),sign*27.6,.83)
                props.starfish(side*(x-1.2),sign*26.6,.72)
            for x,y in [(28.6,15.8),(39,5.6),(50,14),(29,4.4),(49,25),(20,29),(5,29)]:
                props.garden(side*x,sign*y,rand(.54,.95),rand(0,tau))
            for x,y in [(6,14),(20,4),(21,17),(14,25),(5,6),(15,6),(24,27),(47,18),(41,14),(47,6)]:
                for i in range(8):
                    sx, sy = x*side+rand(-1.9,1.9), y*sign+rand(-1.2,1.2)
                    if i == 0:
                        props._flower(group, sx, sy, .12, .31, choice(('fff8bb', 'fffaf9','ff9787')))
                    else:
                        for j in [-1,1]:
                            props._oval(group,(sx+.09*j,sy,.07),(.081,.087,rand(.15,.26)),
                                        choice(('8bc344','70bf41','b8f03a')), (0,.60*j,0))


ocean()
# Blend two greens, then introduce very faint diagonal mowing stripes.
turf = texture('9cde46', '59c879', .071)
grass = material('9cde46').node_tree
axis = grass.nodes.new('ShaderNodeTexCoord')
stripe = grass.nodes.new('ShaderNodeTexWave')
stripe.bands_direction = 'DIAGONAL'
stripe.inputs['Scale'].default_value = .060
grass.links.new(axis.outputs['Object'], stripe.inputs[0])
tone = grass.nodes.new('ShaderNodeValToRGB')
tone.color_ramp.elements[0].position = .48
tone.color_ramp.elements[1].position = .52
tone.color_ramp.elements[0].color = (.89,.94,.97,1)
grass.links.new(stripe.outputs[0], tone.inputs[0])
mix = grass.nodes.new('ShaderNodeMixRGB')
mix.blend_type = 'MULTIPLY'
mix.inputs[0].default_value = 1
grass.links.new(turf.outputs[0], mix.inputs[1])
grass.links.new(tone.outputs[0], mix.inputs[2])
grass.links.new(mix.outputs[0], grass.nodes['Principled BSDF'].inputs['Base Color'])
h, w = layout['height'], layout['width']
island(0,h,h)
for side in (-1,1):
    island(side*(w/2 + layout['wing'])/2, w/2-layout['wing'],h)
paving()
populate()
bpy.ops.render.render(write_still=True)
