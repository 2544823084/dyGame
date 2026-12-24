"""Reopen finished Blender files and check their geometry, grip hierarchy and camera bounds."""

import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from make import NAMES, aim


def verify(path):
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    objects = scene.objects
    assert not bpy.data.libraries
    assert not any(img.filepath for img in bpy.data.images)
    assert scene.camera.data.type == "ORTHO"
    assert not scene.render.use_freestyle
    i = NAMES.index(path.stem)
    root = objects[path.stem]
    prop = objects["Weapon"]
    hand = objects["Fist.R" if i == 5 else "Fist.L"]
    assert hand.parent.parent == root and prop.parent == hand
    assert prop.location.length < 1e-6 and len(prop.children) >= 3
    assert objects["Head"].parent == root
    assert objects["Torso"].parent == root
    meshes = [o for o in objects if o.type == "MESH" and o.name != "Cyclorama"]
    parts = set(root.children_recursive)
    for obj in meshes:
        assert obj.parent and len(obj.data.polygons) and len(obj.data.materials)
        assert not obj.data.validate(), obj.name
        assert obj in parts, obj.name
    hair = sum(len(c.curves) for c in bpy.data.hair_curves)
    assert hair > 0
    # The orthographic projection of a convex bounding box contains the projection of its mesh.
    boxes = [(o.matrix_world @ Vector(c)) for o in meshes for c in o.bound_box]
    bounds = np.array(boxes)
    assert np.isfinite(bounds).all()
    assert bounds[:, 2].min() > -0.02, bounds.min(axis=0)
    floor = objects["Cyclorama"]
    for view in ["front", "turn", "back"]:
        aim(scene, floor, view, i)
        bpy.context.view_layer.update()
        camera = scene.camera
        inv = camera.matrix_world.inverted()
        projected = np.array([inv @ point for point in boxes])[:, :2] / camera.data.ortho_scale
        assert np.abs(projected).max() < 0.5, (path, view, projected.min(axis=0), projected.max(axis=0))
    # Rotate the wrist and check both the moving grip and an off-axis weapon tip.
    part = max(prop.children, key=lambda o: len(o.data.vertices))
    at = part.data.vertices[0].co
    before = part.matrix_world @ at
    hand.rotation_euler.y += 0.23
    bpy.context.view_layer.update()
    assert (prop.matrix_world.translation - hand.matrix_world.translation).length < 1e-5
    assert ((part.matrix_world @ at) - before).length > 1e-5
    print(
        f"OK {path.stem}: {len(meshes)} meshes, {hair} strands, {len(prop.children)} weapon parts",
        flush=True,
    )


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    directory = Path(args[0]).resolve()
    for hero in args[1:] or NAMES[1:]:
        verify(directory / hero / (hero + ".blend"))
