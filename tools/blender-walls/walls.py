"""Run from repository root: blender -b -t 2 --factory-startup -P tools/blender-walls/walls.py"""
import random
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

OUT = Path.cwd() / "previews/cenario"
OUT.mkdir(exist_ok=True, parents=True)
STYLES = [
    ("ardosia", 7, 5, (119, 129, 139), (105, 118, 126)),
    ("calcario", 4, 4, (185, 155, 121), (212, 193, 163)),
    ("musgo", 5, 4, (139, 128, 109), (153, 146, 117)),
    ("basalto", 4, 3, (72, 78, 83), (117, 117, 110)),
]


def texture(name, index, base, cap):
    """Tileable multi-scale stone, a separate coping strip and dark mortar."""
    n = 256
    rng = np.random.default_rng(450 + index)
    v, u = np.mgrid[0:n, 0:n] / n

    def noise(size):
        grid = rng.normal(size=(size, size))
        x, y = u * size, v * size
        i, j = x.astype(int), y.astype(int)
        a, b = (i + 1) % size, (j + 1) % size
        return ((1-x+i) * ((1-y+j)*grid[j, i] + (y-j)*grid[b, i])
                + (x-i) * ((1-y+j)*grid[j, a] + (y-j)*grid[b, a]))

    stains = noise(7) + .5 * noise(21)
    wear = .105 * stains + .08 * noise(45) + .12 * noise(128) + .07 * noise(256)
    rgb = np.full((n, n, 3), base, dtype=float)
    if index == 2:
        moss = np.clip((stains - v * 2 + .4) * .62 + noise(85) * .22, 0, 1)[:, :, None]
        rgb = rgb * (1-moss) + (85, 89, 51) * moss
    rgb[v > .68] = cap
    if index == 2:
        rgb[(v > .68) & (stains + wear > .92)] = (121, 123, 82)
    if index == 3:
        # Faint mineral veins, rubbed stone edging and an antique ochre inlay.
        veins = np.abs(noise(4) + .24 * noise(13) + .08 * noise(41))
        rgb += (np.maximum(0, 1 - veins / .09) * 52)[:, :, None]
        rgb[(v > .68) & (abs(v - .79) > .068)] *= 1.18
        rgb[abs(v - .79) < .008] = (155, 130, 87)
        rgb[abs(v - .61) < .015] = (150, 132, 99)
    rgb[v > .91] = (65, 56, 49)
    rgb *= np.clip(1 + wear, .38, 1.42)[:, :, None]
    image = bpy.data.images.new(name, n, n, alpha=False)
    rgba = np.ones((n, n, 4), np.float32)
    rgba[:, :, :3] = np.clip(rgb / 255, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    stone = nodes.new('ShaderNodeTexImage')
    stone.image = image
    surface = nodes.get("Principled BSDF")
    surface.inputs["Roughness"].default_value = .91
    mat.node_tree.links.new(stone.outputs['Color'], surface.inputs['Base Color'])
    return mat


def make_wall(index, name, courses, count, base, cap):
    rng = random.Random(170 + index)
    jitter = rng.uniform
    verts, faces = [], []

    def block(x0, x1, z0, z1, depth, rough):
        # Vary bevel width and corner heights independently. Flat ends fit adjacent modules.
        start = len(verts)
        for z in (z0, z1):
            for x, y in [(x0, -depth), (x1, -depth), (x1, depth), (x0, depth)]:
                verts.append((x + (jitter(-rough, rough) if abs(x) < 1.23 else 0),
                              y + jitter(-rough, rough), z + (jitter(-rough, rough) if z else 0)))
        for face in [(3,2,1,0), (4,5,6,7), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)]:
            faces.append(tuple(start + i for i in face))

    block(-1.242, 1.242, 0, 1.12, .092, 0)
    for row in range(courses + 1):
        top = row == courses
        num = [7, 4, 6, 5][index] if top else count + (row % 2)
        h = 1.08 / courses
        cuts = [-1.248] + [2.496 * (i + jitter(-.23, .23)) / num - 1.248
                            for i in range(1, num)] + [1.248]
        for left, right in zip(cuts, cuts[1:]):
            z = h * row
            block(left + (.006 if left > -1.24 else 0), right - (.006 if right < 1.24 else 0),
                  z, z + (jitter(.087 if index in (0, 2) else .12, .18) if top else h - .009),
                  .145 if top else jitter(.113, .14), [.012, .009, .023, .006][index])
    if index == 3:
        # Stepped plinth, recessed pilasters and a carved cornice on both faces.
        for x in (-.93, .93):
            block(x-.09, x+.09, .12, 1.04, .158, .003)
            block(x-.135, x+.135, .10, .23, .175, .004)
            block(x-.135, x+.135, .88, .99, .178, .004)
        for i in range(3):
            left = -1.248 + .832 * i
            block(left, left+.829, 0, .14, .166, .002)
            block(left, left+.829, .97, 1.035, .155, .002)
            block(left, left+.829, 1.038, 1.095, .174, .002)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bevel = obj.modifiers.new("Arestas gastas", 'BEVEL')
    bevel.width = [.018, .024, .033, .019][index]
    bevel.segments = 1
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    mesh = obj.data
    uv = mesh.uv_layers.new()
    for poly in mesh.polygons:
        axis = max(range(3), key=lambda i: abs(poly.normal[i]))
        mortar = abs(poly.center.y) < .097 and abs(poly.center.x) < 1.245 and poly.center.z < 1.125 and axis == 1
        for li in poly.loop_indices:
            x, y, z = mesh.vertices[mesh.loops[li].vertex_index].co
            u = (x if axis != 0 else y) * .61 + .5
            v = .96 if mortar else (.79 + y * .59 if axis == 2 else .02 + .59 * z)
            if index == 3 and axis == 1 and abs(poly.center.y) > .152:
                v = .61 if .97 < poly.center.z < 1.035 else .70 + .055 * z
            uv.data[li].uv = u, v
    mesh.materials.append(texture(name, index, base, cap))
    bpy.ops.export_scene.gltf(filepath=str(OUT / f"muralha-{name}.glb"), use_selection=True,
                              export_format='GLB', export_animations=False, export_cameras=False)
    obj.select_set(False)
    obj.location = Vector((3 * (index % 2), -2.2 * (index // 2), 0))


bpy.ops.wm.read_factory_settings(use_empty=True)
for i, style in enumerate(STYLES):
    make_wall(i, *style)
(Path.cwd() / ".cache").mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(Path.cwd() / ".cache/walls.blend"))
