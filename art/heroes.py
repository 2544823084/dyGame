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
scene.cycles.use_adaptive_sampling = not PREVIEW
scene.cycles.adaptive_threshold = .038
scene.cycles.adaptive_min_samples = 32
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 3
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 2
scene.render.film_transparent = True
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.compression = 95
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.view_settings.exposure = .78
scene.world = bpy.data.worlds.new('Sky softbox')
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (.65, .76, 1, 1)
bg.inputs['Strength'].default_value = .32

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

studio('Apricot key',(-1200,-1650,1750), 16100000, 1180, (1,.92,.84))
studio('Ocean fill',(1300,-1400,550), 3700000, 1420, (.67,.81,1))
studio('Sun rim',(980,740,1250), 18100000, 710, (1,.86,.59))
studio('Sea rim',(-1450,700,450), 7800000, 920, (.55,.81,1))
studio('Bounce',(-600,-1300,-1100), 1500000, 1800, (1,.76,.68))
studio('Face lift',(-250,-1900,-80), 1700000, 1740, (1,.94,.91))
camera = bpy.data.cameras.new('Orthographic')
camera.type = 'ORTHO'
camera.clip_end = 5000
scene.camera = obj('Camera', camera, None, (0,-2000,0), (90,0,0))

def material(name, color, rough=.53, metal=0, glow=0):
    def linear(c):
        x = int(c,16)/255
        return x/12.92 if x < .04045 else ((x+.055)/1.055)**2.4
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    s = mat.node_tree.nodes.get('Principled BSDF').inputs
    rgba = tuple(linear(color[i:i+2]) for i in (0,2,4)) + (1,)
    for key, val in [('Base Color', rgba), ('Roughness', rough), ('Metallic', metal),
                     ('Emission Color', rgba), ('Emission Strength', glow),
                     ('Specular IOR Level', .38 if rough < .32 else .18),
                     ('Coat Weight', .22 if metal else 0), ('Coat Roughness', .18)]:
        s[key].default_value = val
    # Tint the turning edges of cloth and hair without dulling gold or gems.
    if not metal and rough >= .36:
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        angle = nodes.new('ShaderNodeLayerWeight')
        ramp = nodes.new('ShaderNodeValToRGB')
        start, end = ramp.color_ramp.elements
        start.position, start.color = .52, rgba
        end.position, end.color = .88, tuple(v*.24 for v in rgba[:3]) + (1,)
        links.new(angle.outputs['Facing'], ramp.inputs['Fac'])
        links.new(ramp.outputs['Color'], s['Base Color'])
    return mat

ink = material('Brush ink','201535',.72)
black = material('Obsidian','100c25',.42)
hair = material('Night plum','322148',.39)
silk = material('Hair lustre','604375',.39)
skin = material('Milk peach','ffbd88',.64,0,.085)
cream = material('Vanilla','fff0cb')
white = material('Porcelain','f8fbff',.23)
shine = material('Catchlight','ffffff',.17,0,2)
gold = material('Gilt','ffb825',.26,.45,.09)
lemon = material('Gold edge','ffe477',.29,.24,.16)
sun = material('Yellow','ffbd02')
honey = material('Copper','df5813')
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
amber = material('Amber','ff8b13',.3,0,.25)
violet = material('Violet silk','6547bc')
irises = (amber, red, aqua, lilac, jade, berry, sea, amber)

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

def plate(parent, mat, points, depth, thickness=4, bevel=1):
    """Bevel a solid cut to an XZ profile, facing the portrait camera."""
    n = len(points)
    verts = [(x,y,z) for y in (depth,depth+thickness) for x,z in points]
    faces = [list(range(n)), list(reversed(range(n,2*n)))]
    for i in range(n):
        j = (i+1) % n
        faces.append((i,i+n,j+n,j))
    mesh = bpy.data.meshes.new('Inlay')
    mesh.from_pydata(verts, [], faces)
    if mesh.polygons[0].normal.y > 0:
        mesh.flip_normals()
    mesh.materials.append(mat)
    piece = obj(mat.name,mesh,parent,(0,0,0))
    if bevel:
        edge = piece.modifiers.new('Rolled edge','BEVEL')
        edge.width, edge.segments = bevel, 3
    return piece

def lock(parent, mat, width, depth, *points):
    """Ribbon-like lock with a convex face. Fourth coordinate controls taper."""
    path = [Vector(p[:3]) for p in points]
    verts, faces = [], []
    sides = 12
    for i,p in enumerate(path):
        tangent = path[min(i+1,len(path)-1)] - path[max(i-1,0)]
        across = Vector((tangent.z,0,-tangent.x)).normalized()
        scale = points[i][3] if len(points[i]) > 3 else 1
        for j in range(sides):
            a = j*2*pi/sides
            verts.append(p+scale*(width*cos(a)*across+Vector((0,depth*sin(a),0))))
            if i:
                k = i*sides+j
                nxt = i*sides+(j+1)%sides
                faces.append((k-sides,nxt-sides,nxt,k))
    faces.extend([list(reversed(range(sides))), list(range(len(verts)-sides,len(verts)))])
    mesh = bpy.data.meshes.new('Lock')
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    piece = obj(mat.name,mesh,parent,(0,0,0))
    piece.modifiers.new('Swept tips','SUBSURF').render_levels = 2
    return piece

def monkey(h):
    # Sweep the mane back like a flame and tuck the sideburns under the band.
    ball(h,honey,(0,0,1),(59,53,50))
    for s in (-1,1):
        ball(h,honey,(s*59,0,-9),(21,15,22))
        ball(h,rose,(s*62,-11,-9),(14,6,15))
        ball(h,coral,(s*62,-13,-11),(11,6,10))
        strand(h,skin,3.3,(s*65,-18,-4,.3),(s*57,-19,-9),(s*63,-20,-15,.7))
        for n in range(2):
            lock(h,honey if n else amber,12,9,(s*42,-25,13-15*n),
                 (s*47,-31,-8-14*n),(s*55,-25,-18-11*n,.62),(s*(68-3*n),-14,-14-14*n,.02))
    lock(h,honey,23,22,(7,4,24),(11,5,48),(0,6,64,.68),(-14,4,73,.02))
    lock(h,amber,18,15,(3,-22,25),(-2,-24,49),(-25,-15,51,.8),(-36,-12,56,.38),(-41,-9,69,.01))
    lock(h,lemon,3.5,2,(-5,-39,41,.06),(-13,-35,51),(-25,-29,51,.08))
    lock(h,sun,15,11,(5,-22,29),(21,-17,43),(32,-10,54,.56),(49,-3,61,.02))
    lock(h,sun,12,8,(-12,-28,25),(-30,-25,36),(-45,-10,35,.65),(-59,-1,44,.03))
    lock(h,sun,6,5,(0,-38,33,.1),(-10,-39,46),(-25,-30,48,.03))
    trim(h,earth,55,51,22,7)
    trim(h,gold,56,54,23,5.8)
    trim(h,lemon,56,58,26,1.3)
    for s in (-1,1):
        strand(h,gold,4.1,(0,-60,14),(s*11,-60,31),(s*22,-56,24),
               (s*15,-59,16),(s*12,-61,22,.57))
    plate(h,rose,[(0,29),(10,19),(0,7),(-10,19)],-65,8,2)
    ball(h,red,(0,-65,19),(6.5,4.5,7))
    ball(h,shine,(-2,-69,22),1.65)

def lotus(h):
    ball(h,hair,(0,3,3),(58,55,52))
    for s in (-1,1):
        bun = obj('Silk knot',None,h,(s*45,5,42),(0,-s*33,0))
        ball(bun,hair,(0,0,0),(23,22,24))
        lock(bun,silk,2.5,1.7,(-13,-17,9,.1),(-4,-19,13),(9,-16,15,.08))
        trim(bun,red,23,22,-10,4)
        trim(bun,gold,23,22,-6,1.7)
        # Ribbon loops and a forked streamer below each golden lotus clasp.
        lock(h,red,10,8,(s*50,-10,28),(s*68,-11,46),(s*78,-7,40),(s*67,-11,27,.32))
        plate(h,red,[(s*x,z) for x,z in [(52,27),(66,23),(83,3),(70,5),(67,-7),(56,5)]],-18,9,2)
        ball(h,gold,(s*58,-23,25),8)
        ball(h,lemon,(s*58,-29,26),4)
        ball(h,skin,(s*50,-10,-14),11)
        ball(h,gold,(s*54,-19,-23),6)
        lock(h,hair,12,12,(s*32,-25,29),(s*45,-28,10),(s*47,-27,-16,.8),
             (s*58,-17,-24,.04))
    # Off-centre parting, with the forehead seal exposed.
    lock(h,hair,18,15,(11,-28,38),(1,-36,34),(-23,-39,23),(-41,-29,25),(-55,-19,8,.03))
    lock(h,silk,2.2,1.2,(2,-51,40,.07),(-9,-54,35),(-24,-52,33,.06))
    lock(h,hair,14,13,(2,-32,33),(21,-39,30),(32,-35,15),(46,-30,18,.03))
    lock(h,hair,8,7,(10,-40,31),(17,-48,21),(16,-49,14,.04))
    for s in (-1,1):
        lock(h,red,3.7,2,(s*2,-57,6,.5),(s*8,-56,9),(s*10,-55,15,.05))
    plate(h,red,[(0,21),(4.2,12),(0,5),(-4.2,12)],-57,5,1)

def guardian(h):
    ball(h,navy,(0,6,1),(59,51,52))
    ball(h,blue,(0,0,19),(60,54,38))
    for s in (-1,1):
        for n in range(3):
            z = 19-9*n
            lock(h,silver if n else white,10,7,(s*44,0,z-5),(s*(66-n*2),0,z),
                 (s*(76-n*2),-2,z+15-n*3,.8),(s*(81-2*n),-1,z+33-n*5,.03))
        lock(h,navy,11,9,(s*43,-10,14),(s*51,-19,-6),(s*49,-23,-29),(s*63,-19,-32,.04))
        ball(h,gold,(s*52,-30,-12),7)
        ball(h,aqua,(s*52,-34,-12),4.5)
        strand(h,white,6,(s*9,-46,39),(s*32,-39,31),(s*53,-23,19,.5))
        strand(h,aqua,2,(s*5,-48,43),(s*24,-43,40),(s*43,-27,30,.15))
    trim(h,navy,58,52,20,7)
    trim(h,gold,59,53,22,5)
    trim(h,lemon,59,57,24,1.2)
    # A peaked diadem and inset, almond-shaped third eye.
    plate(h,navy,[(0,68),(23,25),(0,1),(-23,25)],-60,19,2)
    plate(h,gold,[(0,65),(20,25),(0,4),(-20,25)],-61,10,2)
    plate(h,lemon,[(0,60),(9,36),(0,42),(-9,36)],-62,3,1)
    plate(h,navy,[(0,44),(14,26),(0,10),(-14,26)],-62,6,1.6)
    ball(h,white,(0,-62,26),(9,4,11))
    ball(h,aqua,(0,-65,26),8)
    ball(h,navy,(0,-69,26),5)
    ball(h,shine,(-2,-74,29),2.2)

def storm(h):
    ball(h,violet,(0,2,3),(58,53,52))
    for s in (-1,1):
        for j in range(2):
            lock(h,purple if j else lilac,12,8,(s*38,-6,4-16*j),(s*54,-12,-12-13*j),
                 (s*70,-6,3-16*j,.05))
        # Flat lightning ear fins catch a different light than the soft plumes.
        plate(h,earth,[(s*x,z) for x,z in [(44,14),(81,47),(73,24),(84,27),(56,-6)]],-19,11,2)
        plate(h,gold,[(s*x,z) for x,z in [(46,14),(79,43),(70,21),(81,25),(55,-3)]],-22,8,1)
        lock(h,lilac,16,10,(s*15,-25,26),(s*33,-18,43),(s*41,-6,63,.03))
        lock(h,purple,14,10,(s*14,-30,27),(s*38,-28,28),(s*56,-9,47,.04))
    lock(h,purple,22,17,(5,-17,22),(1,-12,48),(-22,-6,55,.7),(-27,2,73,.04))
    lock(h,lilac,13,10,(7,-37,25),(4,-32,44),(-18,-21,51,.65),(-29,-15,60,.03))
    plate(h,ink,[(-3,38),(13,38),(4,25),(13,25),(-6,2),(-2,18),(-12,18)],-54,10,1)
    plate(h,lemon,[(-2,36),(10,36),(1,23),(9,23),(-3,8),(0,20),(-9,20)],-56,5,.8)

def sage(h):
    # Jiang Ziya. A jade comb holds the high knot and an inlaid yin-yang stone.
    ball(h,silver,(0,4,3),(59,53,49))
    ball(h,white,(0,2,51),(23,19,18))
    ball(h,pine,(0,-2,43),(29,25,12))
    trim(h,gold,27,23,49,2)
    for s in (-1,1):
        lock(h,white,17,20,(0,-24,32),(s*35,-24,27),(s*65,-9,0,.03))
        lock(h,white,11,10,(s*11,-43,29),(s*35,-43,17),(s*49,-32,-4,.03))
        lock(h,white,11,9,(s*44,-23,15),(s*51,-20,-5),(s*44,-33,-33,.03))
        lock(h,silver,10,8,(s*45,0,-5),(s*59,-5,-13),(s*72,2,1,.03))
        ball(h,skin,(s*51,-24,-15),(9,7,11))
        ball(h,gold,(s*53,-33,-22),6)
        ball(h,jade,(s*53,-36,-22),4.5)
        strand(h,gold,2.8,(s*7,-22,48),(s*32,-24,49),(s*47,-17,56))
        ball(h,jade,(s*47,-17,56),5.5)
        lock(h,pine,6,4,(s*12,-49,30),(s*31,-44,35),(s*44,-33,46,.05))
        strand(h,gold,1.8,(s*13,-53,30),(s*30,-48,33),(s*42,-36,44,.1))
    # The beard tucks under the smile and sweeps to a fine off-centre point.
    ball(h,silver,(0,-29,-31),(42,22,22))
    for s in (-1,1):
        lock(h,white,12,9,(s*35,-34,-25),(s*25,-42,-41),(s*9,-40,-56,.02))
    lock(h,white,16,11,(0,-45,-35),(-2,-45,-51,.88),(-19,-36,-64,.02))
    plate(h,pine,[(0,55),(22,31),(0,7),(-22,31)],-51,7,2)
    ball(h,gold,(0,-52,30),(16,6,16))
    ball(h,lemon,(0,-56,30),(13,3,13))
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
        lock(h,blossom,7,5,(s*40,-24,32),(s*50,-24,35),(s*51,-23,47,.03))
        lock(h,pink,13,11,(s*37,-20,21),(s*51,-28,-1),(s*43,-27,-31,.03))
        lock(h,berry,12,9,(s*45,0,0),(s*58,-11,-16),(s*74,-6,-4,.04))
        lock(h,pink,9,7,(s*40,0,-11),(s*53,-11,-26),(s*69,-6,-22,.05))
        lock(h,pink,16,18,(s*2,-25,36),(s*28,-32,31),(s*49,-36,1,.02))
        # Five-petal clasps with swinging gold drops.
        for j in range(5):
            a = j*2*pi/5
            ball(h,blossom,(s*49+9*sin(a),-37,18+9*cos(a)),(5,5,8),(0,360*j/5,0))
        ball(h,gold,(s*49,-42,18),7)
        ball(h,berry,(s*49,-47,18),4.5)
        strand(h,gold,1.5,(s*56,-38,15),(s*61,-39,-5),(s*61,-39,-13))
        plate(h,gold,[(s*61,-5),(s*67,-14),(s*61,-24),(s*55,-14)],-42,5,1.3)
        ball(h,lemon,(s*61,-42,-14),(2.3,1.7,4))
        lock(h,berry,2.5,2,(s*1,-57,8,.4),(s*5,-57,11),(s*8,-54,16,.05))
    lock(h,pink,12,12,(-25,-32,36),(-3,-46,33),(23,-50,13,.025))
    strand(h,blossom,2.7,(-28,-45,41,.1),(-10,-56,37),(10,-55,29,.05))
    ball(h,gold,(0,-57,16),(2.5,2,4))

def dragon(h):
    # Ao Bing. Branching antlers, three fin rays per cheek and a wave crest.
    ball(h,lake,(0,4,2),(59,52,50))
    for s in (-1,1):
        for j,colour in enumerate((sea,aqua,ice)):
            lock(h,colour,12,9,(s*44,-5,7-10*j),(s*61,-10,12-16*j,.85),
                 (s*(78-j*4),-3,34-22*j,.02))
        strand(h,gold,7.5,(s*31,2,29),(s*48,0,48),(s*46,9,68,.15))
        strand(h,gold,5.5,(s*45,0,45),(s*60,3,50),(s*70,4,62,.12))
        lock(h,aqua,13,15,(s*6,-33,17),(s*28,-36,27),(s*43,-29,42,.05))
        lock(h,sea,11,10,(s*38,-11,5),(s*44,-24,20),(s*48,-11,36,.05))
        ball(h,gold,(s*51,-25,-9),6)
        strand(h,gold,2.2,(s*6,-51,18),(s*24,-49,20),(s*43,-32,30,.1))
    lock(h,sea,18,17,(-2,-13,34),(-14,-6,49),(-9,2,59,.68),(8,8,68,.02))
    lock(h,aqua,14,11,(-3,-32,25),(2,-30,38),(15,-25,48,.7),(33,-12,57,.03))
    lock(h,ice,10,9,(2,-45,21),(-7,-43,34),(-34,-28,48,.05))
    plate(h,gold,[(0,36),(12,20),(0,5),(-12,20)],-56,6,1.5)
    plate(h,lake,[(0,31),(8,20),(0,10),(-8,20)],-59,4,1)
    ball(h,aqua,(0,-60,20),(4.3,2,6.4))
    ball(h,shine,(-1.5,-62,23),1.65)

def burrower(h):
    # Tu Xingsun. Knotted headscarf and brass-rimmed mining goggles.
    ball(h,earth,(0,2,3),(61,54,51))
    ball(h,ember,(0,-1,20),(63,55,35))
    trim(h,gold,61,54,17,2.5)
    trim(h,earth,61,53,29,6)
    lock(h,ember,10,6,(-30,0,33),(-53,0,51),(-76,2,42,.04))
    lock(h,honey,9,6,(-31,0,41),(-40,1,55),(-60,-3,67,.04))
    strand(h,lemon,1.8,(-38,-6,44,.1),(-55,-6,53),(-71,-4,46,.1))
    ball(h,ember,(-36,-8,43),12)
    strand(h,earth,6,(-25,-54,29),(0,-57,32),(25,-54,29))
    for s in (-1,1):
        ball(h,tan,(s*56,-14,-15),(14,10,15))
        ball(h,clay,(s*59,-22,-16),(7,4,8))
        lock(h,earth,10,12,(s*43,-24,13),(s*48,-31,-3),(s*41,-33,-21,.05))
        plate(h,gold,[(s*50,36),(s*63,36),(s*63,20),(s*50,20)],-31,8,2)
        ball(h,earth,(s*56,-31,28),4)
        ball(h,lemon,(s*56,-34,28),2.2)
        g = obj('Goggle',None,h,(s*25,-46,35),(-16,0,s*22))
        ball(g,earth,(0,1,0),(24,12,24))
        ball(g,gold,(0,-6,0),(23,10,23))
        ball(g,ink,(0,-11,0),(19,7,19))
        ball(g,lens,(0,-13,0),(17,7,17))
        ball(g,sea,(0,-16,-6),(14,3.8,9))
        ball(g,ice,(-4,-19,4),(2.8,1.6,11),(-5,36,0))
        ball(g,white,(2,-19.6,2),(1.1,1.3,7),(-5,36,0))
        ball(g,shine,(9,-19,-6),1.8)

def gaze(h,i,s,wink,attack):
    """Curved upper lids, inlaid irises and one shared studio reflection."""
    eye = obj('Eye',None,h,(s*21,-54.5,-10),(0,0,s*20))
    eye.scale.y = .68
    if wink and s == 1:
        strand(eye,ink,2.8,(11,-1,7,.36),(-7,-2,0),(10,-1,-5,.42))
    else:
        # Squint into the throw. The pupil follows the head turn rather than
        # looking out at the viewer during the strike.
        tilt = (5,0,6,9,-4,11,6,-2)[i]
        lens = obj('Lids',None,eye,(0,0,0),(0,-s*(12 if attack else tilt),0))
        lens.scale.z = .74 if attack else (.91,.92,.85,.85,.81,.80,.85,.91)[i]
        lens.scale.x = .95
        ball(lens,ink,(0,0,1),(13.2,5.3,15.7))
        ball(lens,white,(0,-1.6,-.2),(12.2,5,14.2))
        x = 1.8 if attack else -s*1.2
        ball(lens,ink,(x,-4.3,.5),(10.9,4.7,13.7))
        ball(lens,irises[i],(x,-7,-3.3),(9.2,3,8.9))
        ball(lens,black,(x,-8,2.6),(8.8,3.8,10))
        ball(lens,shine,(x-3.7,-11,5.4),3.65)
        ball(lens,shine,(x+4.6,-10,-3.4),1.58)
        ball(lens,white,(x-2.5,-9.3,-9),(2,1,1))
        outer = 19 if i in (1,5) else 15
        strand(lens,ink,2.2,(-s*12,-3,4,.28),(-s*4,-5,13),
               (s*6,-5,13),(s*11,-4,9),(s*outer,-3,12 if i in (1,5) else 5,.04))
    # Heavier and steeper on the warriors, softer and asymmetric on Nezha.
    brow = (earth, hair, ink, cream, white, plum, lake, earth)[i]
    rise = (7,3,7,10,1,4,7,2)[i] + (5 if attack else 0)
    peak = (20,18,19,20,21,20,19,19)[i] + (2 if i == 1 and s < 0 else 0)
    width = (3.7,2.8,3.3,4.6,4.6,2.4,3.6,3.8)[i]
    if i == 4 and not attack:
        strand(eye,white,width,(-s*12,-6,18,.6),(s*1,-5,22),(s*18,-1,17,.08))
    else:
        if i in (3,4):
            strand(eye,ink, width+1,(-s*13,-3,peak-rise,.44),
                   (s*3,-3,peak-2),(s*20,0,peak+4,.06))
        strand(eye,brow,width,(-s*12,-5,peak-rise,.48),
               (s*2,-5,peak-1),(s*9,-3,peak,.75),(s*16,0,peak+(4 if i in (3,4) else 0),.04))

def expression(h,i,wink,attack):
    ball(h,faces[i],(0,-21,-9),(51,38,39))
    for s in (-1,1):
        gaze(h,i,s,wink,attack)
        if i in (0,1,2,3,4):
            blush = obj('Cheek',None,h,(s*36,-46,-22),(0,0,s*34))
            ball(blush,coral,(0,0,0),(7,2.6,3.6))
            for d in (-1,1):
                ball(blush,pearl,(d*1.9,-2.6,0),(.59,.7,1.55),(0,24,0))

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
        plate(h,rose,[(-15,-21),(0,-23),(15,-21),(10,-32),(0,-37),(-9,-33)],-60,9,3)
        ball(h,coral,(0,-60,-31),(6,2,3))
        for s in (-1,1):
            ball(h,white,(s*2.45,-61,-25),(2.4,1.8,3.6))
            for j in range(3):
                ball(h,earth,(s*(32+4*j),-51+3*j,-15-3*(j%2)),1.3)
        ball(h,honey,(0,-59,-18),(7,6,5))
    elif i==3:
        plate(h,earth,[(-14,-21),(0,-30),(14,-21),(0,-15)],-63,8,2)
        plate(h,honey,[(-12,-22),(0,-30),(12,-22)],-65,4,1.3)
        plate(h,sun,[(-14,-20),(-6,-15),(4,-14),(14,-20),(0,-23)],-68,11,1.8)
        strand(h,lemon,1.2,(-8,-68,-18,.2),(-2,-69,-16),(3,-68,-16,.1))
    elif i==2 and not attack:
        strand(h,ink,1.8,(-9,-57,-23,.35),(0,-56,-26),(11,-56,-20,.55))
    else:
        if i==0:
            ball(h,cream,(0,-53,-25),(21,7,14))
            ball(h,ink,(0,-60,-17),(5,3,2.9))
        grin = obj('Grin',None,h,(0,-61 if i==0 else -59,-28 if i==0 else -24),
                   (-10,(-7 if i==0 else 5),0))
        grin.scale.x = .71 if attack else .86
        plate(grin,ink,[(-13,6),(0,4),(13,6),(10,-2),(6,-6),(0,-8),
                        (-6,-6),(-10,-2)],-1,6,1.8)
        ball(grin,rose,(0,-1,0),(9,1,5.5))
        ball(grin,coral,(0,-2,-3),(6.2,1,2.7))
        plate(grin,white,[(-10,4),(0,3),(10,4),(7,1),(0,.2),(-7,1)],-3,2,.6)

def head(root,i,cheer=False,tilt=0,attack=False):
    h = obj('Head',None,root,(0,0,14),(-7,tilt,0))
    [monkey,lotus,guardian,storm,sage,fox,dragon,burrower][i](h)
    expression(h,i,cheer,attack)

def boot(parent,i):
    # Turned-up toe, leather sole and a separate cuff. The heel sits just
    # behind the ankle so the sole stays flat in the selection pose.
    ball(parent,navy,(0,1,8),(11,11,12))
    tailored(parent,navy,[(-14,14,15,1,-4),(-13,16,17,1,-4),(-10,16,17,1,-4)])
    tailored(parent,gold,[(-12,16,17,1,-4),(-10,17,18,1,-4),(-8,16,17,1,-4)])
    tailored(parent,suits[i],[(-10,16,17,1,-4),(-6,17,18,1,-4),
                              (-1,15,16,1,-3),(3,12,13,0,-1),(9,12,12,0,0)])
    trim(parent,trims[i],12,12,6,3)
    strand(parent,cream if i==0 else gold,2,(-9,-12,5),(0,-19,-2),(11,-15,3))


def tailored(parent,mat,profile):
    """Make a fitted garment from a stack of elliptical cross-sections."""
    steps = 32
    vertices = [(x+rx*sin(2*pi*j/steps),y-ry*cos(2*pi*j/steps),z)
                for z,rx,ry,x,y in profile for j in range(steps)]
    faces = []
    for k in range(0,len(vertices)-steps,steps):
        for j in range(steps):
            a,b = k+j,k+(j+1)%steps
            faces.append((a,b,b+steps,a+steps))
    faces += [list(reversed(range(steps))),list(range(len(vertices)-steps,len(vertices)))]
    mesh = bpy.data.meshes.new('Tailored '+mat.name)
    mesh.from_pydata(vertices,[],faces)
    mesh.materials.append(mat)
    for poly in mesh.polygons[:-2]:
        poly.use_smooth = True
    return obj(mesh.name,mesh,parent,(0,0,0))


def glove(parent,i):
    # The outer cuff and thumb stay on the near side when mirrored.
    ball(parent,navy,(-10,1,0),(8,13,13))
    ball(parent,gold,(-10,-1,0),(5,15,15))
    ball(parent,faces[i],(3,-5,0),(13,14,13))
    for z in (-5,1,7):
        ball(parent,faces[i],(8,-10,z),(8,8,5))
    ball(parent,faces[i],(-2,-17,4),(6,5,8),(0,34,0))


def body(parent,i):
    under = (rose,rose,navy,navy,pine,plum,lake,earth)[i]
    stone = (red,berry,aqua,lilac,jade,blossom,ice,honey)[i]
    # Flared hem, cinched waist and broad shoulders.
    tailored(parent,suits[i],[(-67,30,23,0,0),(-64,35,25,0,0),(-53,27,21,0,0),
                              (-37,34,26,0,0),(-31,34,24,0,0),(-21,19,19,0,0)])
    trim(parent,gold,33,24,-65,1.8)
    # A raised collar and a contrasting V of silk below the chin.
    trim(parent,trims[i],29,26,-31,6,-3)
    for side in (-1,1):
        strand(parent,under,5,(side*29,-14,-32),(side*17,-26,-41),(0,-29,-49))
        strand(parent,gold,1.8,(side*27,-20,-37),(side*15,-30,-44),(0,-33,-50))
    tailored(parent,under,[(-58,29,24,0,0),(-56,31,26,0,0),(-49,31,26,0,0),(-47,29,24,0,0)])
    for s in (-1,1):
        ball(parent,gold,(s*20,-20,-52),2.7)
    # Diamond, petal or round belt clasps with a contrasting cabochon.
    if i in (2,3,6):
        plate(parent,gold,[(-13,-52),(0,-40),(13,-52),(0,-65)],-32,8,2)
    elif i in (1,5):
        for s in (-1,1):
            ball(parent,trims[i],(s*8,-25,-52),(6,6,12),(0,s*45,0))
        ball(parent,gold,(0,-28,-52),(9,5,10))
    else:
        ball(parent,gold,(0,-27,-52),(12,6,11))
    ball(parent,stone,(0,-32,-52),(6.5,4,7))


def sleeve(parent,i):
    ball(parent,suits[i],(0,0,0),(23,12,12))


def cape(parent,i):
    if i==0:
        strand(parent,honey,7,(-18,10,-52),(-57,10,-72),(-80,8,-51),(-71,9,-35),(-61,8,-47,.4))
        # Forked scarf trails above the tail.
        plate(parent,red,[(-12,-35),(-41,-12),(-84,-14),(-69,-23),
                          (-75,-34),(-45,-28),(-23,-43)],4,8,2)
        strand(parent,gold,1.4,(-26,3,-37),(-45,3,-25),(-69,3,-30,.3))
    elif i==3:
        for s in (-1,1):
            for n in reversed(range(3)):
                x,z = 87-7*n,-5-21*n
                plate(parent,[teal,blue,lilac][n],[(s*a,b) for a,b in [
                    (15,-28),(55,z-11),(x,z),(x-8,z-24),(46,z-33),(23,-51)]],
                    3+6*n,9,2.5)
                strand(parent,ice,2,(s*36,2+6*n,-40),(s*62,2+6*n,z-22),
                       (s*(x-5),2+6*n,z-8,.1))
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
        # A long red sash for Nezha, a shorter double cape for Erlang.
        for s in (-1,1):
            if i==1:
                strand(parent,red,10,(s*10,15,-30),(s*52,12,-61),
                       (s*76,12,-47,.8),(s*84,8,-15,.04))
                strand(parent,pink,2.8,(s*19,6,-34),(s*52,1,-61),
                       (s*73,3,-47,.9),(s*84,7,-15,.05))
            else:
                plate(parent,blue,[(s*a,b) for a,b in [(10,-32),(42,-42),
                      (78,-25),(67,-51),(78,-57),(45,-70),(18,-64)]],10,10,3)
                strand(parent,white,3,(s*26,8,-62),(s*48,8,-65),(s*72,8,-57,.15))

def assembled(root,i,cheer):
    # Offset the guard and the leading fist independently. Keep the fist in
    # front of the cheek when the player punches up on selection.
    guards = [(-44,-42),(-48,-25),(-39,-46),(-55,-34),
              (-45,-43),(-38,-39),(-49,-44),(-48,-32)]
    leads = [(46,-23),(40,-37),(45,-28),(56,-34),
             (49,-24),(40,-24),(47,-30),(43,-46)]
    stance = (24,21,25,22,22,21,25,24)[i]
    cape(root,i)
    body(root,i)
    for s in (-1,1):
        up = s==1 and cheer
        foot = obj('Boot',None,root,(s*stance,-7-3*s,-68+int(up)*12),(0,-16*int(up),s*22))
        foot.scale.x = s
        boot(foot,i)
        x,z = (59,-6) if up else leads[i] if s==1 else guards[i]
        hand = Vector((x,-49 if z>-34 else -35,z))
        shoulder = Vector((s*22,-9,-35))
        arm = obj('Arm',None,root,(shoulder+hand)/2)
        arm.rotation_euler = (hand-shoulder).to_track_quat('X','Z').to_euler()
        arm.scale.x = ((hand-shoulder).length+12)/46
        sleeve(arm,i)
        fist = obj('Fist',None,root,hand,(0,-s*(45 if z>-34 else 12),-s*20))
        fist.scale.x = s
        glove(fist,i)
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
            pose = (6,0,[6,-8,5,-6][slot])
            assembled(obj('Hero',None,None,(x,0,0),pose),i,index==1)
        elif index in (2,4):
            # Looking up toward the arena camera; chin angled toward the throw.
            attack = index == 4
            head(obj('Head pose',None,None,(x,0,-23),(21,0,29 if attack else 15)),i,attack=attack)
        else:
            # The centres below correspond to the regions in src/mascots.ts.
            cape(obj('Cape',None,None,(x,0,87),(20,0,10)),i)
            body(obj('Body',None,None,(x-52,0,-6),(22,0,10)),i)
            boot(obj('Boot',None,None,(x+19,0,-28),(25,0,24)),i)
            glove(obj('Glove',None,None,(x+67,0,-28),(21,0,0)),i)
            sleeve(obj('Arm',None,None,(x+42,0,-72)),i)
    render(path,768,192,2 if index==0 else 4/3)
    bpy.data.batch_remove([o for o in scene.objects if o.type not in ('CAMERA','LIGHT')])

def pack_atlas(files, result):
    # Layout matches src/mascots.ts. Ink the silhouettes at baking time.
    # Keep more colour precision for portraits and thinner edges at joints.
    # (offset, outline width in pixels, significant bits per channel)
    layout = [
        ('+0+0',      4, 7),  # selection
        ('+0+384',    3, 6),  # cheer
        ('+1024+384', 3, 6),  # idle head
        ('+0+640',    1, 6),  # moving parts
        ('+1024+640', 3, 6),  # attack head
    ]
    pack = ['convert', '-size', '2048x1024', 'xc:none']
    for path, (offset, radius, bits) in zip(files,layout,strict=True):
        pack += ['(', path, '-selective-blur', '0x0.85+9%',
                 '(', '+clone', '-channel', 'A', '-blur', '0x0.65',
                 '-morphology', 'Dilate', f'Disk:{radius}',
                 '-level', '16%,84%',
                 '+channel', '-fill', '#251637', '-colorize', '100', ')',
                 '+swap', '-composite', '-depth', str(bits), '-depth', '8', ')',
                 '-geometry', offset, '-composite']
    subprocess.run(pack+['-define','png:compression-level=9','-strip',str(result)],check=True)

if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        files = [str(Path(tmp) / f'row{i}.png') for i in range(5)]
        for i,path in enumerate(files):
            row(path,i)
        preview = 'preview-legends.png' if SHEET=='legends' else 'preview-dolls.png'
        result = Path.cwd()/preview if PREVIEW else ROOT/'assets'/f'{SHEET}.png'
        pack_atlas(files,result)
