"""Render the eight saved figurines' props in the weapon socket's local frame.

Requires Pillow with libimagequant for the indexed atlas.
blender -b -t 3 --factory-startup --python-exit-code 1 -P art/figurines/weapon_atlas.py -- /path/to/deliverables /tmp/weapon-atlas
"""

import argparse
import sys
from pathlib import Path

# Shaft slopes in drawing space, matching staff.py and the hand poses in make.py.
# The ring is held at its rim and the open fan points up and to the right.
PROPS = [
    ("Wukong", 0.235, 1.52),
    ("Nezha", None, 1),
    ("YangJian", 0.104, 1.27),
    ("Leizhenzi", 0.27, 1.48),
    ("JiangZiya", 0.13, 1.26),
    ("Daji", -0.33, 1),
    ("AoBing", 0.145, 1.23),
    ("TuXingsun", 0.23, 1.41),
]
W, H = 256, 128


def bake(root, out, name, slope, thickness, samples):
    import bpy
    from mathutils import Matrix, Vector

    folder = root / "Wukong-v2" if name == "Wukong" else root / "神将公仔模型" / name
    bpy.ops.wm.open_mainfile(filepath=str(folder / (name + ".blend")), load_ui=False)
    scene = bpy.context.scene
    group = scene.objects["Ruyi Jingu Bang" if name == "Wukong" else "Weapon"]
    grip = group.matrix_world.translation
    keep = set(group.children_recursive)
    for obj in scene.objects:
        if obj.type not in {"LIGHT", "CAMERA", "EMPTY"} and obj not in keep:
            obj.hide_render = True

    # Align the blade along +X in texture space; the handle centreline passes
    # through the middle of the frame even for asymmetric blades and tassels.
    right = Vector((-1, 0, 0)) if slope is None else Vector((-slope, 0, 1)).normalized()
    back = Vector((0, -1, 0))
    up = back.cross(right)
    lo, hi, cross = 0, 0, 0
    for obj in keep:
        if obj.type != "MESH" or obj.hide_render:
            continue
        matrix = obj.matrix_world
        for v in obj.data.vertices:
            local = matrix @ v.co - grip
            lo = min(lo, local.dot(right))
            hi = max(hi, local.dot(right))
            cross = max(cross, abs(local.dot(up)))
    # Display a 3:2 rect from each 2:1 tile, with enough samples on the shafts
    # for rotated minification. Keep at least four transparent pixels per edge.
    span = max((hi - lo) * 1.059, 3 * cross * thickness * 1.09)
    mid = (lo + hi) / 2
    camera = scene.camera
    camera.rotation_euler = Matrix((right, up, back)).transposed().to_euler()
    camera.location = grip + right * mid + back * 18
    camera.data.sensor_fit = "HORIZONTAL"
    camera.data.ortho_scale = span
    scene.render.pixel_aspect_x = 1.5 * thickness
    scene.render.pixel_aspect_y = W / H
    scene.render.resolution_x = W
    scene.render.resolution_y = H
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.use_freestyle = False
    scene.cycles.samples = samples
    scene.cycles.adaptive_min_samples = 4
    path = out / (name + ".png")
    scene.render.filepath = str(path)
    print(
        "Socket",
        name,
        "offset",
        round(mid / span, 4),
        "span",
        round(span, 4),
        "left",
        round(lo, 4),
        "right",
        round(hi, 4),
        "cross",
        round(cross, 4),
        flush=True,
    )
    bpy.ops.render.render(write_still=True)
    return path


def pack(paths, out):
    # Index the whole page, including coverage. A shared palette preserves
    # soft edges and metallic highlights within the mini host's byte budget.
    from PIL import Image

    atlas = Image.new("RGBA", (4 * W, 2 * H))
    for i, path in enumerate(paths):
        with Image.open(path) as image:
            bounds = image.getbbox()
            if not bounds or min(bounds[:2]) < 2 or bounds[2] > W - 2 or bounds[3] > H - 2:
                raise RuntimeError(f"Empty or clipped weapon {path}")
            atlas.paste(image, ((i % 4) * W, (i // 4) * H))
    indexed = atlas.quantize(colors=256, method=Image.Quantize.LIBIMAGEQUANT)
    indexed.save(out / "weapons.png", optimize=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--samples", type=int, default=20)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    out = args.out.resolve()
    out.mkdir(exist_ok=True, parents=True)
    paths = [bake(args.models.resolve(), out, *prop, args.samples) for prop in PROPS]
    pack(paths, out)


if __name__ == "__main__":
    main()
