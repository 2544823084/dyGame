"""Build one of the two articulated toy sprite sheets.
blender --background --factory-startup -t 4 --python-exit-code 1 --python art/heroes.py -- heroes
blender --background --factory-startup -t 4 --python-exit-code 1 --python art/heroes.py -- legends
Append preview to render a quick lineup in the current directory.
Uses ImageMagick to pack the transparent, power-of-two texture.
"""
import argparse
import subprocess
import sys
import tempfile
from math import cos, pi, radians, sin
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
arguments = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('sheet', choices=['heroes','legends'], nargs='?', default='heroes')
PREVIEW = 'preview' in arguments
SHEET = parser.parse_args([a for a in arguments if a != 'preview']).sheet
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 8 if PREVIEW else 108
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 3
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 2
scene.render.film_transparent = True
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.compression = 95
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.view_settings.exposure = .6
scene.world = bpy.data.worlds.new('Sky softbox')
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (.65, .76, 1, 1)
bg.inputs['Strength'].default_value = .46

def obj(name, data, parent, pos, angles=(0, 0, 0)):
    """One rig unit per model unit. Camera looks along +Y, +Z points up."""
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.parent = parent
    o.location = pos
    o.rotation_euler = tuple(map(radians, angles))
    return o

def studio(name, pos, power, size, color):
    light = bpy.data.lights.new(name, 'AREA')
    light.shape = 'DISK'
    light.color, light.energy, light.size = color, power, size
    o = obj(name, light, None, pos)
    o.rotation_euler = (-Vector(pos)).to_track_quat('-Z', 'Y').to_euler()

studio('Apricot key',(-1200,-1650,1900), 15500000, 1210, (1,.92,.82))
studio('Ocean fill',(1300,-1400,550), 3600000, 1550, (.68,.86,1))
studio('Rim',(950,880,1300), 13000000, 850, (1,.91,.71))
studio('Bounce',(-600,-1300,-1100), 1500000, 1800, (1,.76,.68))
studio('Face lift',(-250,-1900,-80), 1700000, 1740, (1,.94,.91))
camera = bpy.data.cameras.new('Orthographic')
camera.type = 'ORTHO'
camera.clip_end = 5000
scene.camera = obj('Camera', camera, None, (0,-2000,0), (90,0,0))

def material(name, color, rough=.33, metal=0, glow=0):
    def linear(c):
        x = int(c,16)/255
        return x/12.92 if x < .04045 else ((x+.055)/1.055)**2.4
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    s = mat.node_tree.nodes.get('Principled BSDF').inputs
    rgba = tuple(linear(color[i:i+2]) for i in (0,2,4)) + (1,)
    for key, val in [('Base Color', rgba), ('Roughness', rough), ('Metallic', metal),
                     ('Emission Color', rgba), ('Emission Strength', glow),
                     ('Coat Weight', .27), ('Coat Roughness', .2)]:
        s[key].default_value = val
    return mat

black = material('Obsidian','101125',.19)
hair = material('Night plum','292046',.29)
skin = material('Milk peach','ffc084',.44)
cream = material('Vanilla','fff0cb')
white = material('Porcelain','f8fbff',.23)
shine = material('Catchlight','ffffff',.17,0,2)
gold = material('Gilt','ffb31a',.24,.52)
sun = material('Yellow','ffbd02')
honey = material('Copper','f37b1a')
coral = material('Coral','ff655e')
rose = material('Red bean','671029')
red = material('Poppy','ed193d')
pink = material('Peony','ff6790')
aqua = material('Aquamarine','09d7ed',.2,.18)
blue = material('Azure','126be8')
navy = material('Indigo','123268')
purple = material('Iris','8e40f7')
lilac = material('Lilac','c892ff')
teal = material('Turquoise','28dee6')
jade = material('Jade','02bc82',.23,.08)
pine = material('Pine','066c61')
mint = material('Celadon','8ffec7')
silver = material('Pearl','c0d5ec')
blossom = material('Sakura','ffb5cf',.27)
berry = material('Rose hip','e51668')
plum = material('Mulberry','8a154b')
pearl = material('Peach','ffd5ad')
ice = material('Frost','82f3ff',.26)
sea = material('Surf','00a4cd')
lake = material('Kingfisher','005798',.25)
earth = material('Chestnut','763818')
clay = material('Ochre','ba5a19')
tan = material('Caramel','ec9a5b')
ember = material('Persimmon','ff4714')
lens = material('Smoky glass','0e485e',.16,.23)
suits = (sun, red, blue, purple, jade, berry, lake, clay)
trims = (red, gold, white, teal, mint, blossom, aqua, ember)
faces = (skin, skin, skin, teal, skin, pearl, ice, tan)
irises = (honey, rose, blue, purple, jade, berry, sea, honey)

unit = bpy.data.meshes.new('Unit sphere')
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=28, radius=1)
bm.to_mesh(unit)
bm.free()
for poly in unit.polygons:
    poly.use_smooth=True
balls = {}
def ball(parent, mat, pos, size, angles=(0,0,0)):
    if mat not in balls:
        mesh = unit.copy()
        mesh.materials.append(mat)
        balls[mat] = mesh
    o = obj(mat.name, balls[mat], parent, pos, angles)
    o.scale = (size,)*3 if isinstance(size,(float,int)) else size
    return o

def strand(parent, mat, thick, *points):
    """Swept circular profile with independently tapered tips."""
    c = bpy.data.curves.new(mat.name, 'CURVE')
    c.dimensions = '3D'
    c.resolution_u, c.bevel_resolution, c.bevel_depth = 8, 4, thick
    c.use_fill_caps = True
    sp = c.splines.new('BEZIER')
    sp.bezier_points.add(len(points)-1)
    for p, coord in zip(sp.bezier_points,points):
        p.co = coord[:3]
        p.handle_left_type = p.handle_right_type = 'AUTO'
        p.radius = coord[3] if len(coord) > 3 else 1
    c.materials.append(mat)
    return obj('Sweep',c,parent,(0,0,0))

def trim(h,mat,radius,rz,z,width,depth=0):
    strand(h,mat,width,*[(radius*sin(i*pi/8), depth-rz*cos(i*pi/8), z) for i in range(-6,7)])

def monkey(h):
    ball(h,honey,(0,0,2),(59,53,51))
    for s in (-1,1):
        ball(h,honey,(s*58,-1,-9),(21,15,22))
        ball(h,coral,(s*61,-11,-8),(14,7,15))
        ball(h,skin,(s*61,-17,-13),(9,4,7))
        for j in range(2):
            strand(h,honey,12,(s*40,0,-14*j),(s*52,-6,-5-12*j,.8),(s*66,-6,2-14*j,.04))
    strand(h,honey,20,(0,3,35),(2,-3,52,.88),(-19,-6,73,.04))
    strand(h,sun,13,(-17,1,34),(-27,-9,42),(-39,-4,60,.02))
    strand(h,sun,14,(14,-2,34),(24,-6,48),(44,-1,54,.03))
    trim(h,gold,54,52,24,5)
    for s in (-1,1):
        strand(h,gold,3.8,(0,-59,16),(s*10,-57,32),(s*23,-51,25),(s*16,-55,16),(s*13,-57,22,.55))
    ball(h,gold,(0,-56,18),9)
    ball(h,red,(0,-62,18),6)

def lotus(h):
    ball(h,hair,(0,3,3),(58,55,52))
    for s in (-1,1):
        ball(h,hair,(s*46,6,41),25)
        ball(h,red,(s*45,-3,30),(30,23,10),(12,-s*36,0))
        ball(h,red,(s*65,-9,30),(15,7,8),(0,-s*32,0))
        ball(h,gold,(s*54,-23,21),7)
        ball(h,red,(s*65,-14,11),(20,7,8),(0,s*34,0))
        ball(h,red,(s*59,-16,7),(9,6,22),(0,-s*20,0))
        ball(h,skin,(s*51,-10,-14),11)
        ball(h,gold,(s*54,-19,-24),6)
        ball(h,hair,(s*38,-24,16),(14,17,31),(0,-s*31,0))
    ball(h,hair,(-19,-33,29),(32,20,16),(-7,-23,0))
    ball(h,hair,(24,-30,28),(27,19,16),(0,28,0))
    for s in (-1,1):
        ball(h,red,(s*5,-53,9),(2.5,2,6),(0,s*49,0))
    ball(h,red,(0,-53,13),(3,2,7))

def guardian(h):
    ball(h,navy,(0,6,1),(59,51,52))
    ball(h,blue,(0,0,19),(60,54,38))
    for s in (-1,1):
        for n in range(3):
            x,z = 49+5*n,18-8*n
            strand(h,white,11,(s*x,1,z),(s*(65+n),-2,z+7,.8),(s*(80-2*n),0,z+30-6*n,.06))
        ball(h,blue,(s*51,-17,-4),(9,12,23),(0,-s*10,0))
        ball(h,gold,(s*52,-28,-16),7)
        ball(h,aqua,(s*52,-34,-16),4)
        strand(h,white,5,(s*9,-46,37),(s*32,-39,31),(s*53,-23,19,.5))
    trim(h,gold,57,53,18,5)
    strand(h,gold,10,(0,-10,44),(0,-20,56),(0,-9,69,.08))
    ball(h,gold,(0,-53,24),(14,8,21))
    ball(h,white,(0,-59,23),(10,5,15))
    ball(h,aqua,(0,-63,23),8)
    ball(h,navy,(0,-69,23),5)
    ball(h,shine,(-2,-74,26),2)

def storm(h):
    ball(h,purple,(0,2,3),(58,53,52))
    for s in (-1,1):
        strand(h,lilac,14,(s*11,3,32),(s*24,0,45),(s*32,9,62,.03))
        for n in range(2):
            strand(h,purple,12,(s*39,-6,-14*n),(s*54,-11,-4-14*n,.95),(s*67,-8,3-15*n,.05))
        strand(h,gold,8,(s*51,-13,2),(s*67,-9,18),(s*78,0,43,.03))
        strand(h,sun,7,(s*51,-23,-6),(s*65,-21,5),(s*79,-9,18,.02))
        ball(h,lilac,(s*22,-35,23),(23,11,12),(0,-s*32,0))
    strand(h,purple,18,(0,-13,36),(0,-14,54),(-13,-4,73,.06))
    strand(h,gold,4.6,(-3,-52,8,.2),(2,-53,19),(-3,-52,20),(4,-47,34,.6))

def sage(h):
    # Jiang Ziya. A jade comb holds the high knot and an inlaid yin-yang stone.
    ball(h,silver,(0,4,3),(59,53,49))
    ball(h,white,(0,2,52),(23,19,19))
    ball(h,jade,(0,-2,43),(29,25,13))
    ball(h,gold,(0,-2,49),(29,25,5))
    for s in (-1,1):
        ball(h,white,(s*25,-24,25),(34,27,19),(0,s*22,0))
        strand(h,white,11,(s*42,-20,20),(s*52,-17,-6),(s*45,-30,-32,.38))
        strand(h,white,6,(s*44,0,-7),(s*56,-3,-14),(s*68,2,-6,.04))
        ball(h,skin,(s*51,-24,-15),(9,7,11))
        ball(h,jade,(s*52,-31,-23),5)
        strand(h,gold,3,(s*7,-20,47),(s*30,-20,49),(s*44,-17,54))
        ball(h,jade,(s*43,-17,54),5)
    # The beard tucks under the smile and sweeps to a fine off-centre point.
    ball(h,silver,(0,-29,-31),(42,22,22))
    for s in (-1,1):
        strand(h,white,12,(s*32,-34,-26),(s*24,-41,-40),(s*10,-40,-57,.04))
    strand(h,white,17,(0,-43,-35),(0,-42,-51,.85),(-14,-35,-66,.04))
    trim(h,jade,55,51,24,5)
    trim(h,gold,54,50,28,2)
    ball(h,jade,(0,-48,31),(18,8,19))
    ball(h,gold,(0,-55,30),(14,5,14))
    ball(h,pine,(0,-59,30),(11,3,11))
    strand(h,mint,5.45,(0,-61,35.4),(-5.4,-61,30),(0,-61,24.6))
    ball(h,mint,(0,-62,35.4),5.45)
    ball(h,pine,(0,-62,24.6),5.45)
    ball(h,pine,(0,-67,35.4),2)
    ball(h,mint,(0,-67,24.6),2)

def fox(h):
    # Su Daji. The nested, tapered ears have a contrasting inner lining.
    ball(h,berry,(0,4,3),(60,54,48))
    for s in (-1,1):
        strand(h,berry,24,(s*35,3,24),(s*52,1,40,.88),(s*66,5,68,.055))
        strand(h,cream,17,(s*39,-11,25),(s*52,-14,38,.83),(s*64,-1,63,.06))
        strand(h,coral,11,(s*42,-21,26),(s*52,-24,36,.8),(s*60,-14,52,.04))
        strand(h,pink,13,(s*37,-20,21),(s*51,-28,-1),(s*56,-20,-23,.23))
        strand(h,berry,12,(s*45,0,0),(s*58,-11,-16),(s*71,-6,-7,.04))
        strand(h,pink,9,(s*40,0,-11),(s*54,-8,-24),(s*65,-6,-19,.05))
        ball(h,pink,(s*21,-31,32),(32,22,16),(0,s*25,0))
        # Five-petal clasps with swinging gold drops.
        for j in range(5):
            a = j*2*pi/5
            ball(h,blossom,(s*49+9*sin(a),-37,18+9*cos(a)),(5,5,8),(0,360*j/5,0))
        ball(h,gold,(s*49,-42,18),7)
        strand(h,gold,1.6,(s*57,-38,15),(s*61,-39,-3),(s*61,-39,-11))
        ball(h,gold,(s*61,-39,-13),(5,5,7))
        ball(h,berry,(s*4,-54,11),(3,2.6,5),(0,s*42,0))
    strand(h,pink,13,(-16,-31,35),(6,-42,32),(18,-50,13,.05))

def dragon(h):
    # Ao Bing. Branching antlers, three fin rays per cheek and a wave crest.
    ball(h,lake,(0,4,2),(59,52,50))
    for s in (-1,1):
        for j in range(3):
            strand(h,[sea,aqua,ice][j],13,(s*44,-5,7-10*j),
                   (s*61,-10,12-16*j,.85),(s*(78-j*4),-3,32-21*j,.03))
        strand(h,gold,8,(s*32,2,32),(s*46,0,48),(s*42,9,69,.35))
        strand(h,gold,6,(s*45,0,46),(s*60,3,51),(s*67,4,61,.38))
        ball(h,gold,(s*42,9,69),2.8)
        ball(h,gold,(s*67,4,61),2.3)
        ball(h,aqua,(s*24,-29,26),(27,18,12),(0,-s*16,0))
        strand(h,sea,11,(s*38,-11,5),(s*44,-24,20),(s*45,-11,36,.05))
        ball(h,gold,(s*51,-25,-9),6)
    strand(h,sea,19,(0,-13,36),(-7,-5,48),(10,10,63,.05))
    strand(h,aqua,15,(0,-34,25),(8,-32,42),(27,-12,53,.05))
    strand(h,ice,10,(0,-45,21),(-6,-40,34),(-28,-28,47,.05))
    ball(h,gold,(0,-53,18),(8,5,12))
    ball(h,blue,(0,-57,18),(5.5,3.5,8.5))

def burrower(h):
    # Tu Xingsun. Knotted headscarf and brass-rimmed mining goggles.
    ball(h,earth,(0,2,3),(61,54,51))
    ball(h,ember,(0,-1,20),(63,55,35))
    trim(h,honey,61,54,14,3)
    trim(h,earth,61,53,26,6)
    strand(h,ember,12,(-30,0,33),(-49,0,52),(-74,2,50,.04))
    strand(h,honey,10,(-31,0,41),(-36,1,57),(-51,-3,68,.04))
    ball(h,ember,(-36,-8,43),13)
    strand(h,earth,6,(-25,-54,25),(0,-57,28),(25,-54,25))
    for s in (-1,1):
        ball(h,tan,(s*56,-14,-15),(14,10,15))
        ball(h,clay,(s*59,-22,-16),(7,4,8))
        ball(h,earth,(s*44,-24,-1),(11,16,16))
        ball(h,gold,(s*56,-25,24),(7,7,10))
        g = obj('Goggle',None,h,(s*25,-48,31),(-16,0,s*22))
        ball(g,earth,(0,1,0),(24,12,24))
        ball(g,gold,(0,-6,0),(23,10,23))
        ball(g,lens,(0,-12,0),(18,8,18))
        ball(g,sea,(0,-14,-4),(16,5,13))
        ball(g,ice,(-4,-19,4),(2.8,1.6,11),(-5,36,0))
        ball(g,white,(2,-19.6,2),(1.1,1.3,7),(-5,36,0))

def expression(h,i,wink,attack):
    ball(h,faces[i],(0,-21,-9),(50,38,39))
    for s in (-1,1):
        eye = obj('Eye',None,h,(s*21,-55,-10),(0,0,s*19))
        if wink and s==1:
            strand(eye,black,2.7,(9,0,7,.47),(-6,-1,0),(9,0,-5,.47))
        else:
            ball(eye,white,(0,0,-.35),(12.5,6.8,15.4))
            ball(eye,black,(0,-2,0),(10,7,13))
            ball(eye,irises[i],(0,-6,-5),(7,3,6))
            ball(eye,black,(0,-6,1),(7.9,4.6,9))
            ball(eye,shine,(-3.5,-10.3,4),3.05)
            ball(eye,shine,(3,-10,-3),1.6)
        if i==4:
            strand(eye,white,5,(-s*12,-4,10 if attack else 14,.75),(s*2,-2,18),(s*19,0,22,.08))
        elif i==5:
            strand(eye,plum,2.1,(-s*9,-3,13 if attack else 16),(s*1,0,19),(s*10,3,17,.06))
            if not wink or s<0:
                strand(eye,hair,2.7,(0,-3,12),(s*9,-3,9),(s*17,-3,12,.08))
        elif i==6:
            strand(eye,lake,3.4,(-s*12,-3,11 if attack else 16),(s*2,0,19),(s*16,3,23,.06))
        elif i==7:
            strand(eye,earth,3,(-s*9,-5,11 if attack else 14),(0,-5,16),(s*10,1,14,.15))
        elif attack:
            strand(eye,cream if i==3 else hair,3,(-s*12,-2,10,.7),(0,-1,16),(s*11,3,17,.05))
        elif i==3:
            strand(eye,cream,4,(-11,-.6,12,.5),(1,0,17),(18,6,20,.15))
        else:
            strand(eye,hair,2.4,(-s*8,-.8,14,.62),(0,0,17),(s*8,4,17,.15))
        ball(h,coral,(s*35,-46,-21),(8,3,4),(0,0,s*33))
        for d in (-1,1):
            ball(h,skin,(s*(35+2*d),-49+1.36*d,-21),(.8,1,1.6),(0,20,0))
    if i==4:
        ball(h,rose,(0,-57,-30),(9,5,7))
        ball(h,coral,(0,-61,-32),(5,2,3))
        for s in (-1,1):
            strand(h,white,6,(0,-60,-22),(s*13,-60,-24),(s*29,-54,-20,.05))
        ball(h,skin,(0,-60,-18),(7,6,5.5))
    elif i==5:
        for s in (-1,1):
            strand(h,plum,1.65,(0,-59,-23),(s*5,-58.5,-26),(s*11,-57,-21,.25))
            for j in range(2):
                strand(h,berry,1.6,(s*31,-48,-18-5*j,.15),(s*39,-44,-16-6*j),(s*46,-34,-11-8*j,.1))
        ball(h,plum,(0,-59,-19),(4.5,3,3.4))
    elif i==6:
        ball(h,rose,(0,-57,-30),(13,6,8))
        ball(h,coral,(0,-61,-33),(7,2,3))
        ball(h,ice,(0,-57,-21),(20,12,10))
        for s in (-1,1):
            ball(h,lake,(s*7,-68,-18),(2,1.6,2.8),(0,s*23,0))
            strand(h,white,3,(s*9,-63,-26),(s*9,-63,-30,.7),(s*8,-63,-33,.1))
            strand(h,gold,2.1,(s*15,-61,-24),(s*29,-57,-32),(s*47,-43,-28),(s*50,-41,-19,.1))
    elif i==7:
        ball(h,rose,(0,-56,-28),(13,5,8))
        ball(h,coral,(0,-60,-31),(6,2,3))
        for s in (-1,1):
            ball(h,white,(s*2.45,-61,-25),(2.4,1.8,3.6))
            for j in range(3):
                ball(h,earth,(s*(32+4*j),-51+3*j,-15-3*(j%2)),1.3)
        ball(h,honey,(0,-59,-18),(7,6,5))
    elif i==3:
        ball(h,honey,(0,-57,-26),(10,7,6))
        ball(h,sun,(0,-59,-20),(13,11,7))
    elif i==2 and not attack:
        strand(h,black,1.65,(-7,-56,-23,.55),(0,-55,-26),(8,-56,-21,.55))
    else:
        if i==0:
            ball(h,cream,(0,-53,-25),(20,7,14))
            ball(h,hair,(0,-60,-17),(5,3,3))
        depth = -59.5 if i==0 else -56.4
        z = -27 if i==0 else -22
        ball(h,rose,(0,depth,z),(8 if attack else 10,3.5,9 if attack else 7),(-16,0,0))
        ball(h,coral,(0,depth-2.4,z-3),(5,2,2.4))
        ball(h,white,(0,depth-3.3,z+3.2),(6.5,1.4,1.5))

def head(root,i,cheer=False,tilt=0,attack=False):
    h = obj('Head',None,root,(0,0,14),(-7,tilt,0))
    [monkey,lotus,guardian,storm,sage,fox,dragon,burrower][i](h)
    expression(h,i,cheer,attack)

def boot(parent,i):
    ball(parent,navy,(0,3,7),(12,11,14))
    ball(parent,suits[i],(3,-4,-4),(18,20,12))
    ball(parent,gold,(3,-4,-11),(17,19,5))
    ball(parent,trims[i],(0,-1,4),(15,14,6))

def glove(parent,i):
    ball(parent,gold,(-10,1,0),(7,13,13))
    ball(parent,faces[i],(1,-4,0),(14,13,13))
    ball(parent,faces[i],(-4,-14,3),6)

def body(parent,i):
    ball(parent,suits[i],(0,0,-40),(32,26,30))
    ball(parent,navy,(0,-1,-51),(33,26,9))
    ball(parent,gold,(0,-25,-52),(11,6,10))
    ball(parent,trims[i],(0,-30,-52),6)
    ball(parent,trims[i],(0,-5,-32),(36,30,12))
    for s in (-1,1):
        strand(parent,gold,1.7,(s*26,-13,-36),(s*15,-24,-43),(0,-27,-49))
        ball(parent,gold,(s*20,-21,-52),2.2)
    if i==4:
        ball(parent,pine,(0,0,-58),(35,27,12))
        trim(parent,gold,32,25,-63,2)
    elif i==5:
        for s in (-1,1):
            ball(parent,plum,(s*15,-25,-53),(14,6,9),(0,-s*15,0))
    elif i==7:
        ball(parent,gold,(0,-35,-52),3)

def sleeve(parent,i):
    ball(parent,suits[i],(0,0,0),(23,12,12))

def cape(parent,i):
    if i==0:
        strand(parent,honey,7,(-18,10,-51),(-54,12,-68),(-77,8,-48),(-68,9,-32),(-58,8,-43,.6))
        strand(parent,red,10,(-7,0,-29),(-36,5,-21),(-68,0,-14,.08))
    elif i==3:
        for s in (-1,1):
            for n in range(3):
                strand(parent,[teal,blue,lilac][n],11,(s*22,12,-35),
                    (s*48,9,-30-9*n),(s*(82-6*n),10,-2-20*n,.05))
    elif i==4:
        for s in (-1,1):
            strand(parent,pine,11,(s*9,8,-32),(s*51,9,-57),(s*78,11,-48,.12))
            strand(parent,jade,9,(s*11,11,-29),(s*52,11,-37),(s*77,12,-18,.05))
            strand(parent,mint,4,(s*13,1,-29),(s*52,1,-37),(s*77,7,-18,.05))
    elif i==5:
        # Nine plumes share one pivot, with the central tail behind the fan.
        strand(parent,berry,16,(0,21,-55),(-6,24,-32),(0,23,-14,.12))
        for s in (-1,1):
            for j,(x,z,dx,dz) in enumerate(((61,-18,13,11),(70,-36,14,11),
                                            (67,-56,16,8),(53,-70,15,1))):
                y = 18-j*4
                start = (s*12,y,-48,.65)
                mid = (s*(x-22),y,(z-48)*.5-6)
                end = (s*x,y,z)
                strand(parent,[pink,berry][j%2],13,start,mid,(*end,.66))
                ball(parent,cream,end,8.6)
                strand(parent,cream,8.6,end,(s*(x+dx*.6),y,z+dz*.3,.65),
                       (s*(x+dx),y,z+dz,.03))
    elif i==6:
        for s in (-1,1):
            strand(parent,lake,13,(s*19,13,-28),(s*48,16,-55),(s*67,20,-45,.04))
            strand(parent,sea,11,(s*14,15,-30),(s*56,16,-42),(s*81,14,-21,.04))
            strand(parent,ice,5,(s*16,5,-28),(s*55,6,-41),(s*78,8,-20,.04))
    elif i==7:
        strand(parent,ember,10,(-12,3,-32),(-53,4,-35),(-78,6,-15,.12))
        strand(parent,honey,9,(-15,9,-38),(-50,7,-54),(-69,9,-47,.08))
    else:
        for s in (-1,1):
            strand(parent,red if i==1 else blue,12,(s*12,13,-38),
                (s*52,5,-48),(s*75,12,-25,.04))
            strand(parent,pink if i==1 else white,5,(s*13,12,-35),
                (s*53,-5,-47),(s*75,9,-26,.04))

def assembled(root,i,cheer):
    cape(root,i)
    body(root,i)
    for s in (-1,1):
        boot(obj('Boot',None,root,(s*19,0,-67+int(cheer and s==1)*10),(0,-10*s,17*s)),i)
        up = s==1 and cheer
        pos = (s*(58 if up else 45),-29,-8 if up else -42+(s*6))
        sleeve(obj('Sleeve',None,root,(s*29,-15,-30),(0,-s*22,s*-35)),i)
        if up:
            sleeve(obj('Raised arm',None,root,(43,-24,-23),(0,-41,0)),i)
        glove(obj('Fist',None,root,pos,(0,-38 if up else -20*s,0 if s==1 else 180)),i)
    head(root,i,cheer,[-5,4,-3,6,-3,3,-1,4][i] - int(cheer)*7)

def render(path,w,h,pixels):
    camera.ortho_scale = max(w,h)
    scene.render.resolution_x = round(w*pixels)
    scene.render.resolution_y = round(h*pixels)
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)

def row(path, index):
    for slot in range(4):
        i = slot + (4 if SHEET=='legends' else 0)
        x = (slot-1.5)*192
        if index < 2:
            pose = (10,0,[10,-11,6,8][slot])
            assembled(obj('Hero',None,None,(x,0,0),pose),i,index==1)
        elif index in (2,4):
            # Looking up toward the arena camera; chin angled toward the throw.
            attack = index == 4
            head(obj('Head pose',None,None,(x,0,-23),(21,0,35 if attack else 15)),i,attack=attack)
        else:
            # The centres below correspond to the regions in src/mascots.ts.
            cape(obj('Cape',None,None,(x,0,87),(20,0,10)),i)
            body(obj('Body',None,None,(x-52,0,-6),(22,0,10)),i)
            boot(obj('Boot',None,None,(x+19,0,-28),(25,0,24)),i)
            glove(obj('Glove',None,None,(x+67,0,-28),(21,0,0)),i)
            sleeve(obj('Arm',None,None,(x+42,0,-72)),i)
    render(path,768,192,2 if index==0 else 4/3)
    bpy.data.batch_remove([o for o in scene.objects if o.type not in ('CAMERA','LIGHT')])

with tempfile.TemporaryDirectory() as tmp:
    files = [str(Path(tmp) / f'row{i}.png') for i in range(5)]
    for i,path in enumerate(files):
        row(path,i)
    preview = 'preview-legends.png' if SHEET=='legends' else 'preview-dolls.png'
    result = Path.cwd()/preview if PREVIEW else ROOT/'assets'/f'{SHEET}.png'
    # Round off the lowest bit of sampling noise for the denser second atlas.
    packing = ['-depth', '7', '-define', 'png:compression-level=9'] if SHEET=='legends' else []
    subprocess.run(['convert', '-size', '2048x1024', 'xc:none', files[0], '-composite',
        files[1], '-geometry', '+0+384', '-composite',
        files[2], '-geometry', '+1024+384', '-composite',
        files[3], '-geometry', '+0+640', '-composite',
        files[4], '-geometry', '+1024+640', '-composite',
        '-selective-blur', '0x0.9+8%', *packing, '-depth', '8', '-strip', str(result)],check=True)
