"""Export the supplied Mercury for the intro without saving the source blend."""
import bpy
import json
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(
    filepath=str(ROOT / 'assets/downloads/planets/Planet_01_Mercury.blend'),
    use_scripts=False,
)
obj = bpy.data.objects['Mesh_Planet_01_Mercury']
bpy.ops.object.select_all(action='DESELECT')
obj.hide_set(False)
obj.select_set(True)
bpy.context.view_layer.objects.active = obj

# Normalize to the radius expected by FlightScenery; preserve the supplied UVs
# and Principled material with its packed 2048 x 1024 Mercury color map.
low = Vector(tuple(min(v.co[i] for v in obj.data.vertices) for i in range(3)))
high = Vector(tuple(max(v.co[i] for v in obj.data.vertices) for i in range(3)))
center = (low + high) * .5
radius = max((v.co - center).length for v in obj.data.vertices)
for vertex in obj.data.vertices:
    vertex.co = (vertex.co - center) / radius
obj.location = (0, 0, 0)
obj.rotation_euler = (0, 0, 0)
obj.scale = (1, 1, 1)
obj.name = 'SM_Intro_Mercury'
obj.data.materials[0].name = 'MAT_Intro_Mercury'
for face in obj.data.polygons:
    face.use_smooth = True
triangles = sum(len(face.vertices) - 2 for face in obj.data.polygons)
assert triangles <= 8000
assert len(obj.data.materials) == 1 and obj.data.uv_layers
assert all(image.packed_file for image in bpy.data.images)
path = ROOT / 'public/models/intro/planet_mercury.glb'
bpy.ops.export_scene.gltf(
    filepath=str(path), export_format='GLB', use_selection=True,
    export_image_format='AUTO', export_animations=False,
)
assert path.stat().st_size < 2500000
print('MERCURY_EXPORT', json.dumps({'triangles': triangles, 'bytes': path.stat().st_size}))
