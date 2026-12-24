"""Bake transparent battle sprites directly from the saved figurines.

blender -b -t 3 --factory-startup --python-exit-code 1 -P art/figurines/sprites.py -- /path/to/deliverables /tmp/sprites
"""

import argparse
import sys
from math import cos, sin, radians
from pathlib import Path

import bpy
from mathutils import Vector

HEROES = ("Wukong", "Nezha", "YangJian", "Leizhenzi", "JiangZiya", "Daji", "AoBing", "TuXingsun")


def render(scene, path, group, angle, elevation, target, width, size, visible):
    included = set(scene.objects[group].children_recursive)
    if not included:
        raise RuntimeError(f"{path} has no geometry attached to {group}")
    if group.startswith("Fist"):
        for weapon in ("Weapon", "Ruyi Jingu Bang"):
            if weapon in scene.objects:
                included.difference_update(scene.objects[weapon].children_recursive)
    for obj in visible:
        obj.hide_render = obj not in included
    # Rotate the studio and orthographic camera together to keep the same soft
    # key and highlights as the selection art throughout the throw.
    yaw, pitch = radians(angle), radians(elevation)
    direction = Vector((sin(yaw) * cos(pitch), -cos(yaw) * cos(pitch), sin(pitch)))
    scene.objects["Lighting rig"].rotation_euler.z = yaw
    scene.camera.location = Vector(target) + 21 * direction
    scene.camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    scene.camera.data.ortho_scale = width
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def bake(root, out, hero, samples, poses):
    folder = root / "Wukong-v2" if hero == "Wukong" else root / "神将公仔模型" / hero
    bpy.ops.wm.open_mainfile(filepath=str(folder / (hero + ".blend")), load_ui=False)
    scene = bpy.context.scene
    visible = [
        obj
        for obj in scene.objects
        if obj.type not in {"CAMERA", "LIGHT", "EMPTY"} and not obj.hide_render
    ]
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.use_freestyle = False
    scene.render.use_persistent_data = True
    scene.cycles.samples = samples
    scene.cycles.adaptive_min_samples = 4
    scene.render.resolution_percentage = 100
    if "heads" in poses:
        render(scene, out / (hero + "-face.png"), "Head", -11, 5, (0, 0, 2.46), 4.18, 352, visible)
        render(scene, out / (hero + "-attack.png"), "Head", -29, 8, (0, 0, 2.46), 4.18, 352, visible)
    if "parts" in poses:
        torso, leg = ("Body", "Foot.R") if hero == "Wukong" else ("Torso", "Leg.R")
        hand = "Fist.R" if hero == "Daji" else "Fist.L"
        render(scene, out / (hero + "-body.png"), torso, -12, 8, (0, 0, 1), 2.8, 240, visible)
        render(scene, out / (hero + "-boot.png"), leg, -16, 9, (0.46, 0, 0.46), 1.48, 160, visible)
        render(
            scene,
            out / (hero + "-fist.png"),
            hand,
            0,
            3,
            scene.objects[hand].matrix_world.translation,
            0.76,
            128,
            visible,
        )


def accessories(out):
    # The procedural sleeves and cape shapes were sized to the original
    # animation pivots. Bake the source row without the old outline pass.
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    sys.argv = sys.argv[: sys.argv.index("--")]
    import heroes

    heroes.scene.cycles.samples = 32
    for page in ("heroes", "legends"):
        heroes.SHEET = page
        heroes.row(out / (page + "-parts.png"), 3)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--heroes", choices=HEROES, nargs="+", default=HEROES)
    parser.add_argument("--samples", type=int, default=12)
    parser.add_argument(
        "--poses",
        choices=["heads", "parts", "accessories"],
        nargs="+",
        default=["heads", "parts", "accessories"],
    )
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    args.out.mkdir(exist_ok=True, parents=True)
    if "heads" in args.poses or "parts" in args.poses:
        for hero in args.heroes:
            bake(args.models.resolve(), args.out.resolve(), hero, args.samples, args.poses)
    if "accessories" in args.poses:
        accessories(args.out.resolve())


if __name__ == "__main__":
    main()
