"""Bake a web copy of Tatooine; do not save the downloaded blend."""
import bpy, json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(root/'assets/downloads/Tatooine.blend'), use_scripts=False)
obj = bpy.data.objects['Sphere']
bpy.ops.object.select_all(action='DESELECT')
obj.hide_set(False)
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
for other in list(bpy.context.scene.objects):
    if other != obj:
        bpy.data.objects.remove(other, do_unlink=True)
for mod in obj.modifiers:
    if mod.type == 'SUBSURF': mod.levels = 2; mod.render_levels = 2
mat = obj.data.materials[0]
output = next(n for n in mat.node_tree.nodes if n.type == 'OUTPUT_MATERIAL')
group = next(n for n in mat.node_tree.nodes if n.type == 'GROUP')
mat.node_tree.links.new(group.outputs['BSDF'], output.inputs['Surface'])
image = bpy.data.images.new('Tatooine baked surface', width=1024, height=1024)
tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image = image
mat.node_tree.nodes.active = tex
assert obj.data.uv_layers, 'Source UVs required'
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 1
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=8)
newmat = bpy.data.materials.new('MAT_Tatooine_web')
newmat.use_nodes = True
bsdf = newmat.node_tree.nodes.get('Principled BSDF')
color = newmat.node_tree.nodes.new('ShaderNodeTexImage'); color.image = image
newmat.node_tree.links.new(color.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = .92
obj.data.materials.clear(); obj.data.materials.append(newmat)
for mod in list(obj.modifiers): bpy.ops.object.modifier_apply(modifier=mod.name)
tri = obj.modifiers.new('Web triangles','TRIANGULATE'); bpy.ops.object.modifier_apply(modifier=tri.name)
if len(obj.data.polygons)>8000:
    dec=obj.modifiers.new('Web budget','DECIMATE'); dec.ratio=8000/len(obj.data.polygons)
    bpy.ops.object.modifier_apply(modifier=dec.name)
from mathutils import Vector
low=Vector(tuple(min(v.co[i] for v in obj.data.vertices) for i in range(3)))
high=Vector(tuple(max(v.co[i] for v in obj.data.vertices) for i in range(3)))
center=(low+high)*.5; radius=max((v.co-center).length for v in obj.data.vertices)
for v in obj.data.vertices: v.co=(v.co-center)/radius
obj.location=(0,0,0); obj.scale=(1,1,1); obj.rotation_euler=(0,0,0)
for poly in obj.data.polygons: poly.use_smooth=True
obj.name='Tatooine'
assert len(obj.data.polygons)<=8100 and len(obj.data.materials)==1
out=root/'public/models/intro/tatooine.glb'
image.filepath_raw=str(root/'design/previews/tatooine-baked.png'); image.file_format='PNG'; image.save()
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_selection=True,export_image_format='JPEG',export_jpeg_quality=90)
print('TATOOINE_EXPORT',json.dumps({'triangles':len(obj.data.polygons),'bytes':out.stat().st_size}))
