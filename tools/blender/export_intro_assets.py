"""Prepare downloaded intro models; never overwrite the source .blend files.

Run with Blender --background --factory-startup --disable-autoexec --python ...
"""
import bpy
import json
import math
import numpy as np
from pathlib import Path
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/models/intro'
OUT.mkdir(parents=True, exist_ok=True)
META = {'assets': [], 'belt': []}


def select(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.hide_set(False)
    obj.hide_viewport = False
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def normalize(obj):
    # Bake the transform, center the actual vertices, fit a unit sphere.
    select(obj)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    lo = Vector(tuple(min(v.co[i] for v in obj.data.vertices) for i in range(3)))
    hi = Vector(tuple(max(v.co[i] for v in obj.data.vertices) for i in range(3)))
    center = (lo + hi) * .5
    radius = max((v.co - center).length for v in obj.data.vertices)
    for v in obj.data.vertices:
        v.co = (v.co - center) / radius
    obj.location = (0, 0, 0)
    return center, radius


def simplify(obj, target):
    select(obj)
    # Triangulate before ratio calculation: budgets are triangles, not quads.
    tri = obj.modifiers.new('Web triangles', 'TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier=tri.name)
    count = len(obj.data.polygons)
    if count > target:
        dec = obj.modifiers.new('Web silhouette LOD', 'DECIMATE')
        dec.ratio = target / count
        bpy.ops.object.modifier_apply(modifier=dec.name)
    for poly in obj.data.polygons:
        poly.use_smooth = True


def material(name, color=None, normal=None, roughness=None, bump=None):
    mat = bpy.data.materials.new('MAT_' + name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = .9
    bsdf.inputs['Metallic'].default_value = 0
    for image, socket, noncolor in [(color, 'Base Color', False), (roughness, 'Roughness', True)]:
        if image is None:
            continue
        image.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = image
        links.new(tex.outputs['Color'], bsdf.inputs[socket])
    if normal:
        normal.colorspace_settings.name = 'Non-Color'
        tex = nodes.new('ShaderNodeTexImage'); tex.image = normal
        n = nodes.new('ShaderNodeNormalMap')
        links.new(tex.outputs['Color'], n.inputs['Color'])
        links.new(n.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


def image_file(folder, pattern, size=1024):
    path = next(folder.glob(pattern))
    image = bpy.data.images.load(str(path), check_existing=False)
    if max(image.size) > size:
        image.scale(size, size)
    return image


def export(obj, filename):
    select(obj)
    obj.name = 'SM_' + filename
    assert obj.data.uv_layers, 'Missing UVs: ' + filename
    assert len(obj.data.materials) == 1, 'Material budget: ' + filename
    assert len(obj.data.polygons) > 0
    assert all(math.isfinite(c) for v in obj.data.vertices for c in v.co)
    bpy.ops.export_scene.gltf(filepath=str(OUT / (filename + '.glb')),
        export_format='GLB', use_selection=True, export_yup=True,
        export_animations=False, export_cameras=False, export_lights=False,
        export_image_format='AUTO', export_texcoords=True, export_normals=True)
    META['assets'].append({'file': filename + '.glb', 'vertices': len(obj.data.vertices),
        'triangles': sum(len(p.vertices) - 2 for p in obj.data.polygons),
        'bytes': (OUT / (filename + '.glb')).stat().st_size})
    print('EXPORTED', META['assets'][-1], flush=True)


for key in ['1a', '1e', '2a']:
    folder = ROOT / 'assets/downloads' / ('asteroid-' + key)
    bpy.ops.wm.open_mainfile(filepath=str(folder / ('Asteroid_' + key + '.blend')),
                             load_ui=False, use_scripts=False)
    obj = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    normalize(obj)
    simplify(obj, 2200)
    maps = folder / '2K'
    color = image_file(maps, '*Color*')
    normal = image_file(maps, '*Normal*OpenGL*' if key != '2a' else '*NormalGL*')
    roughness = image_file(maps, '*Roughness*')
    obj.data.materials.clear()
    obj.data.materials.append(material('Intro_Asteroid_' + key, color, normal, roughness))
    export(obj, 'asteroid-' + key)

path = ROOT / 'assets/downloads/blendswap-29297/planet_with_asteroid_belt.blend'
bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
scene = bpy.context.scene
scene.frame_set(1)
planet = bpy.data.objects['Sphere']
rock = bpy.data.objects['Cube']
emitter = bpy.data.objects['emitter']
depsgraph = bpy.context.evaluated_depsgraph_get()
# Store the author's particle distribution before removing its legacy scene.
instances = [inst.matrix_world.copy() for inst in depsgraph.object_instances
             if inst.is_instance and inst.object.original == rock]
print('AUTHOR_BELT_INSTANCES', len(instances), flush=True)
assert instances, 'The source particle belt must survive conversion'

planet_center, planet_radius = normalize(planet)
uv = planet.data.uv_layers.new(name='UVMap')
for face in planet.data.polygons:
    values = []
    for li in face.loop_indices:
        v = planet.data.vertices[planet.data.loops[li].vertex_index].co.normalized()
        values.append((li, math.atan2(v.y, v.x) / (2 * math.pi) + .5,
                       math.asin(max(-1, min(1, v.z))) / math.pi + .5))
    seam = max(v[1] for v in values) - min(v[1] for v in values) > .5
    for li, u, v in values:
        uv.data[li].uv = (u + (1 if seam and u < .5 else 0), v)
color = bpy.data.images['Stygia 4096x2048.jpg']
color.scale(2048, 1024)
bump = bpy.data.images['Stygia 4096x2048 Bump.jpg']
bump.scale(1024, 512)
pixels = np.empty(1024 * 512 * 4, dtype=np.float32)
bump.pixels.foreach_get(pixels)
height = pixels.reshape(512, 1024, 4)[:, :, 0]
dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 4
dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 4
vectors = np.stack((-dx, -dy, np.ones_like(height)), axis=-1)
vectors /= np.linalg.norm(vectors, axis=-1, keepdims=True)
normal_pixels = np.ones((512, 1024, 4), dtype=np.float32)
normal_pixels[:, :, :3] = vectors * .5 + .5
normal = bpy.data.images.new('Stygia_Tangent_Normal', width=1024, height=512)
normal.colorspace_settings.name = 'Non-Color'
normal.pixels.foreach_set(normal_pixels.ravel())
normal.pack()
planet.data.materials.clear()
planet.data.materials.append(material('Intro_Stygia', color, normal))
export(planet, 'belt-planet')

# Evaluate the original displace/subdivision rock, then simplify just the copy.
mesh = bpy.data.meshes.new_from_object(rock.evaluated_get(depsgraph))
prototype = bpy.data.objects.new('SM_Author_Belt_Rock', mesh)
scene.collection.objects.link(prototype)
center, radius = normalize(prototype)
simplify(prototype, 220)
select(prototype)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(island_margin=.02)
bpy.ops.object.mode_set(mode='OBJECT')
rock_map = bpy.data.images['RockSmooth0068_2_S.png']
rock_map.scale(512, 512)
prototype.data.materials.clear()
prototype.data.materials.append(material('Intro_Author_Belt_Rock', rock_map))
export(prototype, 'belt-rock')

# glTF converts Blender Z-up to Y-up; apply the same basis to instance matrices.
basis = Matrix(((1,0,0,0), (0,0,1,0), (0,-1,0,0), (0,0,0,1)))
inverse_normalize = Matrix.Translation(center) @ Matrix.Scale(radius, 4)
planet_normalize = Matrix.Scale(1 / planet_radius, 4) @ Matrix.Translation(-planet_center)
# Keep a deterministic spread of the source particles rather than a new ring.
for i in range(min(320, len(instances))):
    m = instances[i * len(instances) // min(320, len(instances))]
    m = basis @ planet_normalize @ m @ inverse_normalize @ basis.inverted()
    META['belt'].append([m[row][col] for col in range(4) for row in range(4)])
META['sourceBeltCount'] = len(instances)
META['credit'] = {'title': 'planet_with_asteroid_belt', 'author': 'spacehead',
                  'license': 'CC BY 3.0', 'url': 'https://blendswap.com/blend/29297',
                  'changes': 'Web LOD, reconstructed PBR materials, instanced particle belt, atmosphere shader'}
(OUT / 'manifest.json').write_text(json.dumps(META, indent=2), encoding='utf-8')
print('INTRO_EXPORT_COMPLETE', flush=True)
