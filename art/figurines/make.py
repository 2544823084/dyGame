"""Build one articulated selection figurine from an empty Blender scene."""

import argparse
import sys
from pathlib import Path

import bpy

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "wukong")]
import base
import build as studio

import faces
import finish

NAMES = ["", "Nezha", "YangJian", "Leizhenzi", "JiangZiya", "Daji", "AoBing", "TuXingsun"]
# hand pivot, shaft lean, free hand
HANDS = [
    None,
    ((353, 847, 271), 0, (805, 804, 264)),
    ((220, 838, 287), 0.104, (829, 926, 223)),
    ((284, 826, 350), 0.27, (843, 798, 264)),
    ((267, 841, 354), 0.13, (865, 862, 296)),
    ((932, 847, 369), 0, (382, 856, 266)),
    ((275, 825, 359), 0.145, (852, 825, 282)),
    ((248, 848, 340), 0.23, (842, 850, 277)),
]
PALETTE = [
    None,
    ("ffc39b", "382536", "cc1020", "ffbe31", "492228", "f12723"),
    ("ffcca6", "302c43", "2448b6", "ebefff", "2c3048", "0049cc"),
    ("17cae8", "9634df", "7737ae", "fbbf26", "2c5395", "2255c9"),
    ("ffc69b", "dad9e7", "00735c", "fae8c0", "154039", "00bd8e"),
    ("ffe2cc", "d51c58", "bc134b", "ffa1ad", "79233d", "ec3873"),
    ("addff9", "2679de", "1c429f", "57acff", "1a2752", "01b4ef"),
    ("aa663e", "9d4018", "f8640b", "ad6227", "48251c", "e69316"),
]


def dyes(i):
    skin, hair, cloth, trim, dark, jewel = PALETTE[i]
    mat = base.material
    gold = mat("Honey gold", "ffb52d", 0.33, 0.61, "metal")
    silver = mat("Moon silver", "d7dded", 0.355, 0.68, "metal", 0.055)
    return {
        "gold": gold,
        "silver": silver,
        "skin": mat("Velvet", skin, 0.73, texture="fuzz"),
        "hair": mat("Silk", hair, 0.59, texture="fuzz"),
        "cloth": mat("Brocade", cloth, 0.72, texture="cloth"),
        "trim": silver if i == 2 else gold if i in (1, 3) else mat("Trim", trim, 0.65, texture="cloth"),
        "dark": mat("Undercoat", dark, 0.72, texture="cloth"),
        "jewel": mat("Hardstone", jewel, 0.22, 0.25, glow=0.07),
    }


def hierarchy(i):
    pivots = base._parts
    root = base.attach(bpy.data.objects.new(NAMES[i], None), None)
    root.empty_display_type = "CIRCLE"
    root.empty_display_size = 1
    for item in pivots.values():
        item.parent = root
    hand = pivots["Fist.R" if i == 5 else "Fist.L"]
    prop = pivots["Weapon"]
    prop.parent = hand
    prop.location = (0, 0, 0)
    for side in "LR":
        fist, arm = pivots["Fist." + side], pivots["Arm." + side]
        fist.parent = arm
        fist.location -= arm.location
    # Sight lines, chin tilt and weight distribution follow the individual poses.
    yaw, tilt, drop = {
        1: (0.068, -0.022, 3),
        2: (0.068, -0.014, 10),
        3: (0.041, 0.007, 0),
        4: (-0.019, 0.021, 3),
        5: (0.063, -0.029, 5),
        6: (0.025, 0.024, 2),
        7: (0.039, -0.041, 1),
    }[i]
    pivots["Head"].rotation_euler.z = yaw
    pivots["Head"].rotation_euler.y = tilt
    pivots["Head"].location.z -= drop / 300
    for side, roll in (("L", -0.10), ("R", 0.12)):
        pivots["Leg." + side].rotation_euler.z = roll
    bpy.context.view_layer.update()


def create(i, fur):
    import arms
    import wardrobe
    import weapons

    m = dyes(i)
    if i == 2:
        silk = m["hair"].node_tree.nodes["Principled BSDF"].inputs
        silk["Specular IOR Level"].default_value = 0.058
        silk["Roughness"].default_value = 0.71
    finish.studio(bpy.context.scene)
    finish.finish_face(i, m["skin"])
    grip, slope, other = HANDS[i]
    depth = faces.head(i, m)
    if i in (1, 2, 4, 5):
        import locks

        locks.build(i, m, depth)
    if i in (3, 5, 6, 7):
        import creatures

        creatures.build(i, m, depth)
    wardrobe.build(i, m)
    arms.build(i, m, grip, slope, other)
    weapons.build(i, grip, slope, m)
    if fur:
        base.groom(fur)
        finish.silk(fur)
    if i == 5:
        finish.fox_tips()
    if i == 7:
        finish.burrower()
    hierarchy(i)


def aim(scene, floor, view, i):
    studio.aim(scene, floor, ("left" if i == 5 and view == "turn" else view))
    scene.camera.data.ortho_scale = 4.39 if view in ("front", "selection") else 4.64
    if i == 5 and view == "turn":
        scene.camera.data.ortho_scale = 4.92
    if view == "back":
        scene.camera.data.ortho_scale = 4.78


def stage():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    floor = studio.studio(scene)
    scene.render.use_freestyle = False
    scene.render.use_persistent_data = True
    scene.cycles.adaptive_min_samples = 5
    scene.cycles.adaptive_threshold = 0.065
    # Cooler reflections in polished silver, with the soft apricot sweep retained.
    scene.objects["Apricot silk"].data.color = (1, 0.95, 0.905)
    scene.objects["Porcelain fill"].data.color = (0.81, 0.89, 1)
    scene.objects["Crown edge"].data.color = (0.91, 0.95, 1)
    return scene, floor


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("hero", type=int, choices=range(1, 8))
    p.add_argument("--out", type=Path, default=Path.cwd() / "preview")
    p.add_argument("--save", action="store_true")
    p.add_argument("--views", nargs="*", default=["front"])
    p.add_argument("--size", type=int, default=1024)
    p.add_argument("--samples", type=int, default=32)
    p.add_argument("--fur", type=float, default=1.02)
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    if a.size < 16 or a.fur < 0 or a.samples < 1:
        p.error("Check resolution, samples and fur density")
    i = a.hero
    out = a.out / NAMES[i]
    out.mkdir(parents=True, exist_ok=True)
    scene, floor = stage()
    create(i, a.fur)
    aim(scene, floor, "front", i)
    if a.save:
        bpy.context.preferences.filepaths.save_version = 0
        for area in bpy.context.screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.region_3d.view_perspective = "CAMERA"
                space.overlay.show_overlays = False
                space.shading.color_type = "MATERIAL"
                space.shading.show_cavity = True
                space.shading.cavity_type = "WORLD"
                space.region_3d.view_location = (0, 0, 1.96)
                space.region_3d.view_distance = 6.5
        bpy.ops.wm.save_as_mainfile(filepath=str(out / (NAMES[i] + ".blend")), compress=True)
    for item in a.views:
        view, *settings = item.split("/")
        size, samples = map(int, settings) if settings else (a.size, a.samples)
        scene.render.resolution_x = scene.render.resolution_y = size
        scene.cycles.samples = samples
        aim(scene, floor, view, i)
        scene.render.filepath = str(out / (view + ".png"))
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
