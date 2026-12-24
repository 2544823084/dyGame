"""Build the editable, separate Wukong selection maquette, camera and groom.
blender -b -t 4 --factory-startup --python-exit-code 1 -P art/wukong/build.py -- --out /tmp/wukong --save --views front turn back selection
"""

import argparse
import sys
from math import cos, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import base
import costume
import monkey


def studio(scene):
    scene.render.engine = 'CYCLES'
    # Some Linux distributions ship Cycles without the optional denoiser.
    import _cycles

    scene.cycles.use_denoising = bool(getattr(_cycles, 'with_openimagedenoise', False))
    scene.cycles.samples = 48
    scene.cycles.max_bounces = 2
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 2
    scene.cycles.sample_clamp_indirect = 3
    scene.cycles.adaptive_threshold = 0.055
    scene.cycles.adaptive_min_samples = 8
    scene.render.resolution_x = scene.render.resolution_y = 1280
    scene.render.resolution_percentage = 100
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    scene.view_settings.exposure = -0.27
    scene.world = bpy.data.worlds.new('Cream studio')
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (1, 0.96, 0.94, 1)
    bg.inputs[1].default_value = 0.32
    target = Vector((0, 0, 1.9))
    rig = base.attach(bpy.data.objects.new('Lighting rig', None), None)

    def light(name, loc, power, size, color):
        data = bpy.data.lights.new(name, 'AREA')
        data.shape, data.size, data.energy, data.color = 'DISK', size, power, color
        obj = base.attach(bpy.data.objects.new(name, data), None)
        obj.parent = rig
        obj.location = loc
        obj.rotation_euler = (target - obj.location).to_track_quat('-Z', 'Y').to_euler()

    light('Apricot silk', (-4.2, -4.4, 8.1), 820, 3.4, (1, 0.90, 0.79))
    light('Porcelain fill', (4.6, -4.2, 4.8), 275, 5.2, (0.85, 0.91, 1))
    light('Velvet rim', (-3.6, 3.6, 5.1), 1560, 2.5, (1, 0.79, 0.52))
    light('Crown edge', (3.6, 3.6, 6.5), 1580, 2.2, (1, 0.89, 0.66))
    light('Eye fill', (0, -5.3, 1.7), 157, 3.9, (1, 0.9, 0.84))
    light('Warm bounce', (0, -4.0, -0.5), 68, 3.5, (1, 0.75, 0.60))
    light('Tuft edge', (-0.3, 1.4, 6.7), 282, 2.2, (1, 0.91, 0.77))
    camera = bpy.data.cameras.new('Portrait')
    camera.type = 'ORTHO'
    scene.camera = base.attach(bpy.data.objects.new('Portrait', camera), None)
    # A seamless sweep of paper, with just enough emission to soften the horizon.
    paper = base.material('Vanilla', 'f0e5df', 0.95, glow=0.24)
    path = (
        [(-30, 0), (3, 0)]
        + [(3 + 3 * sin(radians(a)), 3 - 3 * cos(radians(a))) for a in range(5, 91, 5)]
        + [(6, 18)]
    )
    verts = [(627 + x * 300, 1200 - z * 300, -y * 300) for y, z in path for x in (-40, 40)]
    floor = base.mesh(
        'Cyclorama', verts, [(i, i + 1, i + 3, i + 2) for i in range(0, len(verts) - 2, 2)], paper
    )
    floor.hide_select = True
    floor.visible_diffuse = floor.visible_glossy = False
    paper.cycles.emission_sampling = 'NONE'
    return floor


def aim(scene, floor, view):
    angle, elevation = {
        'front': (0, 1.0),
        'turn': (34, 6),
        'left': (-30, 6),
        'right': (45, 6),
        'back': (198, 6),
        'side': (90, 4),
        'selection': (0, 1.0),
    }[view]
    floor.hide_render = scene.render.film_transparent = view == 'selection'
    floor.rotation_euler.z = radians(angle)
    scene.objects['Lighting rig'].rotation_euler.z = radians(angle)
    scene.camera.data.ortho_scale = 4.39 if view in ('front', 'selection') else 4.55
    if view == 'turn':
        # Leave room for the end of the staff as it swings out in projection.
        scene.camera.data.ortho_scale = 4.68
    direction = Vector((sin(radians(angle)), -cos(radians(angle)), 0)) * cos(radians(elevation))
    direction.z = sin(radians(elevation))
    scene.camera.location = Vector((0, 0, 1.96)) + 21 * direction
    scene.camera.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--out', type=Path, default=Path.cwd())
    p.add_argument('--save', action='store_true')
    p.add_argument('--views', nargs='*', default=['front'])
    p.add_argument('--size', type=int, default=1280)
    p.add_argument('--samples', type=int, default=48)
    p.add_argument('--fur', type=float, default=0.82)
    args = p.parse_args(sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else [])
    if args.size < 16 or args.samples < 1 or args.fur < 0:
        p.error('Require size >= 16, samples >= 1 and a non-negative coat density.')
    args.out.mkdir(exist_ok=True, parents=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    floor = studio(scene)
    monkey.build()
    costume.build()
    if args.fur:
        base.groom(args.fur)
    base.assemble()
    aim(scene, floor, 'front')
    if args.save:
        bpy.context.preferences.filepaths.save_version = 0
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active
                view.region_3d.view_perspective = 'CAMERA'
                view.overlay.show_overlays = False
                view.shading.color_type = 'MATERIAL'
                view.shading.show_cavity = True
                view.shading.cavity_type = 'WORLD'
                view.region_3d.view_location = (0, 0, 1.96)
                view.region_3d.view_distance = 6.5
        bpy.ops.wm.save_as_mainfile(filepath=str(args.out / 'Wukong.blend'), compress=True)
    scene.render.resolution_x = scene.render.resolution_y = args.size
    scene.cycles.samples = args.samples
    scene.render.use_persistent_data = True
    for view in args.views:
        aim(scene, floor, view)
        scene.render.filepath = str(args.out / (view + '.png'))
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
