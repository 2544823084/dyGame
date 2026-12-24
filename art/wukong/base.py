"""Shared modeling helpers for the Wukong maquette (Blender 4.3+).

Layout space is a 1254-unit square, with depth positive toward the viewer.
Meshes live in Blender space, Z up, with the soles on the XY plane.
"""

from math import copysign, cos, pi, sin

import bmesh
import bpy
import numpy as np
from mathutils import Vector

SCALE = 300
_parts = {}
_parent = None
_grooms = []


def point(p):
    x, y, d = p
    return Vector(((x - 627) / SCALE, -d / SCALE, (1200 - y) / SCALE))


def group(name, center=None):
    """Select the part and its local pivot for all following pieces."""
    global _parent
    if name not in _parts:
        pivot = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(pivot)
        pivot.empty_display_size = 0.07
        pivot.location = point(center or (627, 920, 0))
        _parts[name] = pivot
    _parent = _parts[name]
    return _parent


def attach(obj, parent):
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
        obj.location = -parent.location
    return obj


def linear(color):
    def channel(pair):
        v = int(pair, 16) / 255
        return v / 12.92 if v < 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    return tuple(channel(color[i : i + 2]) for i in (0, 2, 4)) + (1,)


def root_shade(mat, tint, base, crest):
    """Tint a lock by local height, independently of the studio lights."""
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    coords = nodes.new('ShaderNodeTexCoord')
    axis = nodes.new('ShaderNodeSeparateXYZ')
    gradient = nodes.new('ShaderNodeMapRange')
    coords.location, axis.location = (-960, 510), (-760, 510)
    gradient.location = (-540, 520)
    gradient.inputs['From Min'].default_value = (1200 - base) / SCALE
    gradient.inputs['From Max'].default_value = (1200 - crest) / SCALE
    gradient.inputs['To Min'].default_value = 0.53 if mat.name.startswith('Golden') else 0.39
    gradient.inputs['To Max'].default_value = 1.02 if mat.name.startswith('Golden') else 1.15
    gradient.interpolation_type = 'SMOOTHSTEP'
    dye = nodes.new('ShaderNodeVectorMath')
    dye.operation = 'SCALE'
    dye.location = (-270, 420)
    links.new(coords.outputs['Object'], axis.inputs[0])
    links.new(axis.outputs['Z'], gradient.inputs['Value'])
    links.new(gradient.outputs['Result'], dye.inputs['Scale'])
    if isinstance(tint, tuple):
        dye.inputs[0].default_value = tint[:3]
    else:
        links.new(tint, dye.inputs[0])
    links.new(dye.outputs[0], nodes['Principled BSDF'].inputs['Base Color'])


def coat_shading(mat, tint):
    if mat.name.startswith('Crown • burnt orange'):
        root_shade(mat, tint, 237, 38)
    elif mat.name.startswith('Crown • apricot'):
        root_shade(mat, tint, 271, 102)
    elif mat.name.startswith('Crown • fringe'):
        root_shade(mat, tint, 385, 202)
    elif mat.name.startswith('Golden ginger'):
        root_shade(mat, tint, 387, 535)


def material(name, color, rough=0.56, metal=0, texture=None, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = linear(color)
    mat.metallic, mat.roughness = metal, rough
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    s = nodes['Principled BSDF'].inputs
    s['Base Color'].default_value = mat.diffuse_color
    s['Metallic'].default_value = metal
    s['Roughness'].default_value = rough
    s['Emission Color'].default_value = mat.diffuse_color
    s['Emission Strength'].default_value = glow
    s['Specular IOR Level'].default_value = 0.18 if rough > 0.4 else 0.33
    if texture:
        # World-size grain, independent of how small a lock or cuff is.
        scale, strength, sheen = {
            'fuzz': (180, 0.33, 0.15),
            'cloth': (120, 0.45, 0.10),
            'metal': (155, 0.23, 0),
            'leather': (105, 0.25, 0.02),
        }[texture]
        s['Sheen Weight'].default_value = sheen
        s['Sheen Tint'].default_value = mat.diffuse_color
        coords = nodes.new('ShaderNodeTexCoord')
        noise = nodes.new('ShaderNodeTexNoise')
        bump = nodes.new('ShaderNodeBump')
        coords.location, noise.location, bump.location = (-910, 50), (-690, 50), (-400, 50)
        noise.inputs['Scale'].default_value = scale
        noise.inputs['Detail'].default_value = 2
        bump.inputs['Strength'].default_value = strength
        bump.inputs['Distance'].default_value = 0.002
        links.new(coords.outputs['Object'], noise.inputs['Vector'])
        links.new(noise.outputs['Fac'], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], s['Normal'])
    coat_shading(mat, tuple(mat.diffuse_color))
    return mat


def mesh(name, verts, faces, mat, sub=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata([point(p) for p in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(data)
    bm.free()
    data.materials.append(mat)
    data.polygons.foreach_set('use_smooth', np.ones(len(data.polygons), dtype=bool))
    obj = attach(bpy.data.objects.new(name, data), _parent)
    if sub:
        mod = obj.modifiers.new('Silhouette', 'SUBSURF')
        mod.levels = mod.render_levels = sub
    return obj


def stitch(n, count, caps=True):
    faces = [
        (a + j, a + (j + 1) % n, a + (j + 1) % n + n, a + j + n)
        for a in range(0, (count - 1) * n, n)
        for j in range(n)
    ]
    if caps:
        faces += [tuple(reversed(range(n))), tuple(range((count - 1) * n, count * n))]
    return faces


def spow(t, exp):
    return copysign(abs(t) ** exp, t)


def ball(name, center, radii, mat, power=1.0, segments=48, rings=28, deform=None):
    verts = []
    for i in range(rings + 1):
        v = (i / rings - 0.5) * (pi - 0.006)
        for j in range(segments):
            u = 2 * pi * j / segments
            p = tuple(
                c + r * spow(t, power)
                for c, r, t in zip(center, radii, (cos(v) * cos(u), sin(v), cos(v) * sin(u)))
            )
            verts.append(deform(*p) if deform else p)
    return mesh(name, verts, stitch(segments, rings + 1), mat)


def spline(path, steps=5, loop=False):
    pts = [Vector(p) for p in path]
    if loop:
        pts = pts[-1:] + pts + pts[:2]
    else:
        pts = pts[:1] + pts + pts[-1:]
    result = []
    for a, b, c, d in zip(pts, pts[1:], pts[2:], pts[3:]):
        for j in range(steps):
            t = j / steps
            result.append(
                b + 0.5 * t * ((c - a) + t * ((2 * a - 5 * b + 4 * c - d) + t * (3 * (b - c) + d - a)))
            )
    if not loop:
        result.append(pts[-2])
    return result


def sweep(name, path, mat, sides=16, steps=5):
    """Sweep an elliptical section; use the optional fifth value for its depth."""
    samples = spline([(*p, p[3]) if len(p) == 4 else p for p in path], steps)
    verts = []
    for i, p in enumerate(samples):
        t = (samples[min(i + 1, len(samples) - 1)] - samples[max(0, i - 1)]).to_3d().normalized()
        u = Vector((-t.y, t.x, 0)).normalized()
        v = t.cross(u)
        for j in range(sides):
            a = 2 * pi * j / sides
            verts.append(p.to_3d() + u * (max(0.08, p[3]) * cos(a)) + v * (max(0.08, p[4]) * sin(a)))
    return mesh(name, verts, stitch(sides, len(samples)), mat)


def fur(obj, length=6, density=0.3, comb=(0, 1, 0)):
    """Queue grooming until after all subdivision surfaces have been evaluated."""
    _grooms.append((obj, length, density, comb))
    return obj


def _fiber_material(mat):
    """Subtly vary the tint of individual strands from root to tip."""
    name = mat.name + ' • nap'
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    fiber = bpy.data.materials.new(name)
    fiber.use_nodes = True
    fiber.diffuse_color = mat.diffuse_color
    nodes, links = fiber.node_tree.nodes, fiber.node_tree.links
    hair = nodes.new('ShaderNodeHairInfo')
    hair.location = (-760, 60)
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.location = (-510, 120)
    for elem, scale in zip(ramp.color_ramp.elements, (0.27, 1.62)):
        elem.color = tuple(v * scale for v in mat.diffuse_color[:3]) + (1,)
    links.new(hair.outputs['Random'], ramp.inputs['Fac'])
    bsdf = nodes['Principled BSDF'].inputs
    # Gild the tips of the orange coat. Dark, warm roots are visible
    # between the longer guard hairs when seen obliquely.
    if mat.name.startswith(('Crown', 'Golden ginger')):
        tip = nodes.new('ShaderNodeValToRGB')
        tip.location = (-500, -150)
        dark, bright = tip.color_ramp.elements
        dark.color, bright.color = (0.46, 0.41, 0.37, 1), (1.32, 1.78, 1.95, 1)
        links.new(hair.outputs['Intercept'], tip.inputs[0])
        dye = nodes.new('ShaderNodeMixRGB')
        dye.location = (-175, -120)
        dye.blend_type = 'MULTIPLY'
        dye.inputs[0].default_value = 1
        links.new(ramp.outputs[0], dye.inputs[1])
        links.new(tip.outputs[0], dye.inputs[2])
        coat_shading(fiber, dye.outputs[0])
    else:
        links.new(ramp.outputs[0], bsdf['Base Color'])
    if mat.name.startswith(('Crown', 'Golden ginger', 'Warm sideburns')):
        # Hair ribbons turn with the camera. Use the underlying scalp normal,
        # so grazing light catches strands on the rolls and tips of each lock.
        roots = nodes.new('ShaderNodeAttribute')
        roots.attribute_name = 'nap_normal'
        view = nodes.new('ShaderNodeVectorTransform')
        view.vector_type = 'NORMAL'
        view.convert_from, view.convert_to = 'OBJECT', 'CAMERA'
        axis = nodes.new('ShaderNodeSeparateXYZ')
        angle = nodes.new('ShaderNodeMath')
        angle.operation = 'ABSOLUTE'
        edge = nodes.new('ShaderNodeMapRange')
        edge.interpolation_type = 'SMOOTHSTEP'
        edge.inputs['From Min'].default_value = 0.01
        edge.inputs['From Max'].default_value = 0.58
        edge.inputs['To Min'].default_value = 0.62
        edge.inputs['To Max'].default_value = 0
        for i, node in enumerate((roots, view, axis, angle, edge)):
            node.location = (-1150 + 206 * i, -560)
        links.new(roots.outputs['Vector'], view.inputs[0])
        links.new(view.outputs[0], axis.inputs[0])
        links.new(axis.outputs['Z'], angle.inputs[0])
        links.new(angle.outputs[0], edge.inputs[0])
        links.new(edge.outputs['Result'], bsdf['Emission Strength'])
        bsdf['Emission Color'].default_value = (1, 0.45, 0.1, 1)
    bsdf['Sheen Weight'].default_value = 0.08
    bsdf['Sheen Tint'].default_value = mat.diffuse_color
    bsdf['Roughness'].default_value = 0.68
    bsdf['Specular IOR Level'].default_value = 0.035
    return fiber


def _field(data, prop, dim, dtype=np.float32):
    out = np.empty(len(data) * dim, dtype=dtype)
    data.foreach_get(prop, out)
    return out.reshape(-1, dim)


def _unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1.0e-7)


def _roots(data, density, rng):
    """Sample surface area, not vertex indices, to avoid pole concentrations."""
    data.calc_loop_triangles()
    faces = data.loop_triangles
    area = _field(faces, 'area', 1)[:, 0].astype(float)
    if len(data.materials) > 1:
        area[_field(faces, 'material_index', 1, np.int32)[:, 0] != 0] = 0
    total = area.sum()
    n = int(total * density * SCALE * SCALE)
    indices = rng.choice(len(area), n, p=area / total)
    tri = _field(faces, 'vertices', 3, np.int32)[indices]
    uv = rng.random((n, 2))
    uv[uv.sum(1) > 1] = 1 - uv[uv.sum(1) > 1]
    weights = np.column_stack((uv, 1 - uv.sum(1))).astype(np.float32)

    def interp(prop):
        return np.einsum('ij,ijk->ik', weights, _field(data.vertices, prop, 3)[tri])

    return interp('co'), _unit(interp('normal'))


def groom(amount=1):
    """Native Blender hair curves, with a comb field and fine flyaways."""
    graph = bpy.context.evaluated_depsgraph_get()
    rng = np.random.default_rng(168)
    # Read evaluated meshes before attaching any new geometry to the scene.
    attachments = []
    for obj, length, density, comb in _grooms:
        surface = obj.evaluated_get(graph).data
        root, normal = _roots(surface, density * amount, rng)
        n = len(root)
        if not n:
            continue
        x, y = root[:, 0:1] * SCALE, 1200 - root[:, 2:3] * SCALE
        direction = np.tile((comb[0], -comb[2], -comb[1]), (n, 1)).astype(float)
        if obj.name == 'Head coat':
            direction[:, 0:1] = (x - 34) / 195
            direction[:, 2:3] = (423 - y) / 141
            direction[:, 1:2] = 0.25
        if obj.name == 'Crown • left wave':
            direction[:, 0:1] = -0.93
            direction[:, 2:3] = 0.20 + 1.35 * np.exp(-(((x + 290) / 82) ** 2))
        if obj.name == 'Crown • middle':
            # Curve the strand field into the point instead of combing all
            # the way up. x is signed distance from the centre of the head.
            direction[:, 0:1] = -0.28 - 2.55 * np.exp(-(((y - 52) / 54) ** 2))
            direction[:, 2:3] = 1.0 - 0.97 * np.exp(-(((y - 53) / 24) ** 2))
        elif obj.name == 'Crown • right wave':
            direction[:, 0:1] = 0.45 + 2.8 * np.exp(-(((y - 145) / 45) ** 2))
            direction[:, 2:3] = 1 - np.clip((x - 200) / 88, 0, 1.3)
        elif obj.name.startswith('Brow'):
            sign = -1 if obj.name.endswith('left') else 1
            direction[:, 0:1] = sign * 0.88
            direction[:, 2:3] = 0.6 - (x - 20) * sign * 0.0048
        if obj.name.startswith('Round auricle'):
            direction[:, 0:1] = 0.58 * np.sign(x)
            direction[:, 2:3] = (546 - y) / 80
        if obj.name == 'Cloud curl':
            direction[:, 0:1] = np.where(x < -280, 916 - y, -180)
            direction[:, 2:3] = np.where(x < -280, -x - 352, 0)
        direction = _unit(direction) + 0.056 * rng.normal(size=(n, 3))
        tangent = _unit(direction - (direction * normal).sum(1, keepdims=True) * normal)
        size = length / SCALE * rng.uniform(0.67, 1.41, (n, 1))
        lift = rng.uniform(0.13, 0.55, (n, 1))
        if obj.name.startswith('Crown'):
            # Only the sparse outer guard hairs break the sculpted tip.
            size *= 1 + 0.48 * (rng.random((n, 1)) < 0.026)
        tip = root + size * (lift * normal + tangent)
        mid = root + size * ((0.75 * lift + 0.08) * normal + 0.47 * tangent)
        points = np.stack((root - 0.16 / SCALE * normal, mid, tip), axis=1)
        radii = rng.uniform(0.74, 1.15, (n, 1)) * np.array([0.58, 0.415, 0.028]) / SCALE
        if length <= 3:
            radii *= 0.57
        curves = bpy.data.hair_curves.new(obj.name + ' • fibers')
        curves.add_curves([3] * n)
        curves.position_data.foreach_set('vector', points.astype(np.float32).ravel())
        attr = curves.attributes.new('radius', 'FLOAT', 'POINT')
        attr.data.foreach_set('value', radii.astype(np.float32).ravel())
        if obj.data.materials[0].name.startswith(('Crown', 'Golden ginger', 'Warm sideburns')):
            roots = curves.attributes.new('nap_normal', 'FLOAT_VECTOR', 'CURVE')
            roots.data.foreach_set('vector', normal.astype(np.float32).ravel())
        curves.materials.append(_fiber_material(obj.data.materials[0]))
        attachments.append((curves, obj))
    for curves, surface in attachments:
        hair = attach(bpy.data.objects.new(curves.name, curves), None)
        hair.parent = surface
        hair.visible_shadow = hair.visible_diffuse = hair.visible_glossy = False
    print('Groomed', sum(len(c.curves) for c, o in attachments), 'strands', flush=True)


def assemble():
    """Give the doll a single transform and articulate each fist with its sleeve."""
    root = attach(bpy.data.objects.new('Wukong', None), None)
    root.empty_display_type = 'CIRCLE'
    root.empty_display_size = 1.05
    for name, pivot in _parts.items():
        if name == 'Ruyi Jingu Bang':
            pivot.parent = _parts['Fist.L']
            pivot.location = (0, 0, 0)
        elif name.startswith('Fist.'):
            arm = _parts[name.replace('Fist.', 'Arm.')]
            pivot.parent = arm
            pivot.location -= arm.location
        else:
            pivot.parent = root
