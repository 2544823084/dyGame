"""Directional hair and softbox reflections for the collectible portraits."""

import bpy
import numpy as np
from base import SCALE, attach, linear, material

_tresses = []


def record(obj, n):
    """Remember the actual elliptical sections, including their sculpted flutes."""
    _tresses.append((obj, n))


def _silk_material(coat):
    mat = material(coat.name + " • filaments", "302744", 0.51)
    mat.diffuse_color = coat.diffuse_color
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    hair = nodes.new("ShaderNodeHairInfo")
    ramp = nodes.new("ShaderNodeValToRGB")
    hair.location = (-820, 100)
    ramp.location = (-550, 100)
    shade = ramp.color_ramp
    shade.elements[0].color = tuple(v * 0.24 for v in coat.diffuse_color[:3]) + (1,)
    dark = coat.diffuse_color[0] < 0.055
    shade.elements[1].color = tuple(
        v * 2.5 + 0.027 if dark else v * 1.46 for v in coat.diffuse_color[:3]
    ) + (1,)
    shade.elements.new(0.74).color = coat.diffuse_color
    links.new(hair.outputs["Random"], ramp.inputs[0])
    bs = nodes["Principled BSDF"].inputs
    links.new(ramp.outputs[0], bs["Base Color"])
    bs["Specular IOR Level"].default_value = 0.085
    bn = nodes.new("ShaderNodeAttribute")
    bn.attribute_name = "lock_normal"
    bn.location = (-535, -260)
    links.new(bn.outputs["Vector"], bs["Normal"])
    return mat


def silk(amount):
    """Lay true continuous filaments along the comb direction of every wave.

    Each fibre is interpolated between the corresponding angular samples of
    consecutive rings. Density is proportional to maximum lock width.
    """
    rng = np.random.default_rng(374)
    dyes = {}
    for obj, n in _tresses:
        coat = obj.data.materials[0]
        if coat not in dyes:
            dyes[coat] = _silk_material(coat)

        def field(key, obj=obj, n=n):
            buf = np.empty(len(obj.data.vertices) * 3, dtype="f")
            obj.data.vertices.foreach_get(key, buf)
            return buf.reshape(-1, n, 3)

        xyz = field("co")
        normals = field("normal")
        rows = len(xyz)
        width = np.max(np.linalg.norm(xyz - xyz.mean(axis=1, keepdims=True), axis=2)) * SCALE
        count = int(width * amount * 6.1)
        if count < 1:
            continue
        along = np.linspace(0, 1, rows)[None, :]
        theta = rng.uniform(0, n, (count, 1))
        wave = rng.uniform(-0.65, 0.65, (count, 1)) * np.sin(3.15 * along)
        a = theta + wave + along * rng.normal(0, 1.4, (count, 1))
        index = np.floor(a).astype(int)
        f = (a - index)[..., None]
        r = np.arange(rows)

        def sample(array, f=f, index=index, r=r, n=n):
            return (1 - f) * array[r, index % n] + f * array[r, (index + 1) % n]

        normal = sample(normals)
        normal /= np.maximum(1e-5, np.linalg.norm(normal, axis=2, keepdims=True))
        finest = rng.random((count, 1))
        z = rng.uniform(0.15, 1.15, (count, 1)) + (finest > 0.952) * rng.uniform(1, 4, (count, 1))
        z = z * np.sin(np.pi * along) ** 0.5
        coords = sample(xyz) + normal * z[..., None] / SCALE
        strand = bpy.data.hair_curves.new(obj.name + " • flowing strands")
        strand.add_curves([rows] * count)
        strand.position_data.foreach_set("vector", coords.astype("f").ravel())
        radius = strand.attributes.new("radius", "FLOAT", "POINT")
        taper = np.minimum(1, np.minimum(along * 8, (1 - along) * 6)) ** 0.55
        radii = (0.32 + 0.58 * finest) * taper / SCALE
        radius.data.foreach_set("value", radii.astype("f").ravel())
        attr = strand.attributes.new("lock_normal", "FLOAT_VECTOR", "POINT")
        attr.data.foreach_set("vector", normal.astype("f").ravel())
        strand.materials.append(dyes[coat])
        hair = attach(bpy.data.objects.new(strand.name, strand), None)
        hair.parent = obj
        hair.visible_shadow = hair.visible_diffuse = hair.visible_glossy = False


def studio(scene):
    # A narrow pair of reflected softboxes breaks up the bright silver.
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.226
    for name, w, tone in [
        ("Apricot silk", 702, (1, 0.91, 0.84)),
        ("Eye fill", 98, (1, 0.9, 0.85)),
        ("Porcelain fill", 212, (0.84, 0.90, 1)),
        ("Warm bounce", 42, (1, 0.82, 0.71)),
        ("Crown edge", 1190, (0.92, 0.95, 1)),
        ("Velvet rim", 1260, (1, 0.85, 0.73)),
        ("Tuft edge", 215, (1, 0.94, 0.85)),
    ]:
        lamp = scene.objects[name].data
        lamp.energy = w
        lamp.color = tone
    scene.objects["Apricot silk"].data.size = 3.05
    reflector = scene.objects["Porcelain fill"].data
    reflector.shape = "RECTANGLE"
    reflector.size = 1.85
    reflector.size_y = 4.8
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.98, 0.96, 1, 1)
    paper = bpy.data.materials["Vanilla"].node_tree.nodes["Principled BSDF"].inputs
    paper["Emission Strength"].default_value = 0.42
    paper["Emission Color"].default_value = linear("ffded1")


def finish_face(i, skin):
    """A subtle warm glancing tint on the outside of each cheek."""
    nodes, links = skin.node_tree.nodes, skin.node_tree.links
    layer = nodes.new("ShaderNodeLayerWeight")
    layer.location = (-735, 400)
    layer.inputs["Blend"].default_value = 0.31
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-468, 460)
    color = skin.diffuse_color
    ramp.color_ramp.elements[0].color = tuple(c * 1.07 for c in color[:3]) + (1,)
    darken = (0.89, 0.58, 0.54, 1) if i in (1, 2, 4, 5) else (0.85, 0.72, 0.7, 1)
    ramp.color_ramp.elements[1].color = tuple(a * b for a, b in zip(color, darken))
    links.new(layer.outputs["Facing"], ramp.inputs[0])
    links.new(ramp.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])


def fox_tips():
    """Colour even the soft guard hairs across each tail's white tip."""
    for mat in bpy.data.materials:
        if not mat.name.startswith("Brush "):
            continue
        j = int(mat.name[6])
        side = -1 if mat.name.startswith(f"Brush {j}L") else 1
        dx, dy, low, high = [
            (0.1, 1, 501, 629),
            (0.51, 0.84, 512, 673),
            (1, 0.35, 506, 657),
            (0.76, -0.6, 174, 325),
            (0, 1, 391, 510),
        ][j]
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        uv = nodes.new("ShaderNodeTexCoord")
        uv.location = (-1320, 820)
        axis = nodes.new("ShaderNodeVectorMath")
        axis.location = (-1060, 820)
        axis.operation = "DOT_PRODUCT"
        axis.inputs[1].default_value = (dx * side, 0, dy)
        links.new(uv.outputs["Object"], axis.inputs[0])
        fade = nodes.new("ShaderNodeMapRange")
        fade.location = (-790, 820)
        fade.interpolation_type = "SMOOTHSTEP"
        fade.inputs["From Min"].default_value = low / SCALE
        fade.inputs["From Max"].default_value = high / SCALE
        links.new(axis.outputs["Value"], fade.inputs[0])
        mix = nodes.new("ShaderNodeMixRGB")
        mix.location = (-370, 760)
        surface = nodes["Principled BSDF"].inputs["Base Color"]
        if surface.is_linked:
            links.new(surface.links[0].from_socket, mix.inputs[1])
        else:
            mix.inputs[1].default_value = surface.default_value
        mix.inputs[2].default_value = linear("fff1e2")
        links.new(fade.outputs[0], mix.inputs[0])
        links.new(mix.outputs[0], surface)


def burrower():
    """A continuous mask for both the fine hairs and the underlying curved face."""
    for mat in bpy.data.materials:
        if mat.name not in ("Velvet", "Velvet • nap"):
            continue
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        coords = nodes.new("ShaderNodeTexCoord")
        coords.location = (-1590, 850)
        shift = nodes.new("ShaderNodeVectorMath")
        shift.location = (-1370, 850)
        shift.operation = "SUBTRACT"
        shift.inputs[1].default_value = (0, -228 / SCALE, 502 / SCALE)
        links.new(coords.outputs["Object"], shift.inputs[0])
        stretch = nodes.new("ShaderNodeVectorMath")
        stretch.location = (-1140, 850)
        stretch.operation = "MULTIPLY"
        stretch.inputs[1].default_value = (SCALE / 374, SCALE / 362, SCALE / 268)
        links.new(shift.outputs[0], stretch.inputs[0])
        rad = nodes.new("ShaderNodeVectorMath")
        rad.location = (-920, 850)
        rad.operation = "LENGTH"
        links.new(stretch.outputs[0], rad.inputs[0])
        shades = nodes.new("ShaderNodeValToRGB")
        shades.location = (-690, 850)
        ramp = shades.color_ramp
        ramp.elements[0].color = linear("ffdfbe")
        ramp.elements[1].color = linear("a3512b")
        for t, tint in [(0.43, "ffe0c0"), (0.72, "edaa7a"), (0.88, "d08757")]:
            ramp.elements.new(t).color = linear(tint)
        ramp.interpolation = "B_SPLINE"
        links.new(rad.outputs["Value"], shades.inputs[0])
        mix = nodes.new("ShaderNodeMixRGB")
        mix.location = (-315, 800)
        surface = nodes["Principled BSDF"].inputs["Base Color"]
        links.new(surface.links[0].from_socket, mix.inputs[1])
        mix.inputs[0].default_value = 0.84 if mat.name == "Velvet" else 0.71
        links.new(shades.outputs[0], mix.inputs[2])
        links.new(mix.outputs[0], surface)
