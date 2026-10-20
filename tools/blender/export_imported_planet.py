import bpy,json,math,sys,argparse
from pathlib import Path
from mathutils import Vector

parser=argparse.ArgumentParser(description='Bake and export assets/planet.blend without saving the blend file')
parser.add_argument('--output',type=Path,default=Path(__file__).resolve().parents[2]/'assets'/'planet-web-export')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
OUT=args.output.resolve()
OUT.mkdir(parents=True,exist_ok=True)
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=1
scene.render.bake.margin=12
scene.render.bake.use_selected_to_active=False
scene.frame_set(1)
camera=scene.camera
meta={'source':'assets/planet.blend','cameraPosition':[camera.location.x,camera.location.z,-camera.location.y],
 'cameraUp':list(camera.rotation_euler.to_quaternion() @ Vector((0,1,0))),'objects':[]}
meta['cameraUp']=[meta['cameraUp'][0],meta['cameraUp'][2],-meta['cameraUp'][1]]

# Evaluate the author's Geometry Nodes in a background process only.
for obj in [bpy.data.objects['Vert'],bpy.data.objects['Vert.001']]:
 for mod in obj.modifiers:
  if mod.type!='NODES':continue
  mod.node_group=mod.node_group.copy()
  g=mod.node_group
  for n in g.nodes:
   if n.bl_idname=='GeometryNodeCurvePrimitiveCircle': n.inputs['Resolution'].default_value=6
   if n.bl_idname=='GeometryNodeMeshIcoSphere' and obj.name=='Vert':n.inputs['Subdivisions'].default_value=1
  output=next(n for n in g.nodes if n.type=='GROUP_OUTPUT')
  link=output.inputs['Geometry'].links[0]
  source=link.from_socket
  g.links.remove(link)
  realize=g.nodes.new('GeometryNodeRealizeInstances')
  g.links.new(source,realize.inputs['Geometry']);g.links.new(realize.outputs['Geometry'],output.inputs['Geometry'])
 bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
 bpy.ops.object.convert(target='MESH')
 print('REALIZED',obj.name,len(obj.data.vertices),len(obj.data.polygons),flush=True)

# Exclude the author's enclosing volume from surface export and baking rays.
bpy.data.objects['Cube'].hide_render=True
planet=bpy.data.objects['Icosphere']
bpy.ops.object.select_all(action='DESELECT');planet.select_set(True);bpy.context.view_layer.objects.active=planet
source_mat=planet.data.materials[0]
nodes=source_mat.node_tree.nodes;links=source_mat.node_tree.links
bsdf=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
output=next(n for n in nodes if n.type=='OUTPUT_MATERIAL')
original_surface=output.inputs['Surface'].links[0].from_socket
emission=nodes.new('ShaderNodeEmission');emission.inputs['Strength'].default_value=1
images={}
for label,socket_name,size in [('base','Base Color',2048),('emission','Emission Color',1024),('normal','Normal',2048)]:
 image=bpy.data.images.new('Planet_'+label,width=size,height=size,alpha=False)
 image.colorspace_settings.name='Non-Color' if label=='normal' else 'sRGB'
 target=nodes.new('ShaderNodeTexImage');target.image=image
 for n in nodes:n.select=False
 target.select=True;nodes.active=target
 if label=='normal':
  links.new(original_surface,output.inputs['Surface'])
  bpy.ops.object.bake(type='NORMAL',normal_space='TANGENT')
 else:
  socket=bsdf.inputs[socket_name]
  if socket.is_linked:links.new(socket.links[0].from_socket,emission.inputs['Color'])
  else:emission.inputs['Color'].default_value=socket.default_value
  links.new(emission.outputs[0],output.inputs['Surface'])
  bpy.ops.object.bake(type='EMIT')
 image.filepath_raw=str(OUT/('planet-'+label+'.png'));image.file_format='PNG';image.save();image.pack()
 images[label]=image
 print('BAKED',label,flush=True)
links.new(original_surface,output.inputs['Surface'])

mat=bpy.data.materials.new('Planet_Baked_PBR');mat.use_nodes=True
n=mat.node_tree.nodes;l=mat.node_tree.links;p=n.get('Principled BSDF')
p.inputs['Roughness'].default_value=1;p.inputs['Metallic'].default_value=0
p.inputs['Emission Strength'].default_value=30
for label,socket in [('base','Base Color'),('emission','Emission Color')]:
 t=n.new('ShaderNodeTexImage');t.image=images[label];l.new(t.outputs['Color'],p.inputs[socket])
t=n.new('ShaderNodeTexImage');t.image=images['normal'];normal=n.new('ShaderNodeNormalMap')
l.new(t.outputs['Color'],normal.inputs['Color']);l.new(normal.outputs['Normal'],p.inputs['Normal'])
planet.data.materials.clear();planet.data.materials.append(mat)
planet.name='Imported_Planet'

# Bake the procedural emission field into vertex colours on the actual rings.
# This retains the bright flecks without evaluating noise per browser pixel.
ring=bpy.data.objects['Vert']
bpy.ops.object.select_all(action='DESELECT');ring.select_set(True);bpy.context.view_layer.objects.active=ring
attribute=ring.data.color_attributes.new(name='Baked_Emission',type='FLOAT_COLOR',domain='CORNER')
ring.data.color_attributes.active_color=attribute
for m in ring.data.materials:
 if not m:continue
 ns=m.node_tree.nodes;ls=m.node_tree.links
 p=next(n for n in ns if n.type=='BSDF_PRINCIPLED')
 out=next(n for n in ns if n.type=='OUTPUT_MATERIAL')
 emit=ns.new('ShaderNodeEmission');emit.inputs['Strength'].default_value=1
 if p.inputs['Emission Color'].is_linked:ls.new(p.inputs['Emission Color'].links[0].from_socket,emit.inputs['Color'])
 else:emit.inputs['Color'].default_value=p.inputs['Emission Color'].default_value
 ls.new(emit.outputs[0],out.inputs['Surface'])
bpy.ops.object.bake(type='EMIT',target='VERTEX_COLORS')
ringmat=bpy.data.materials.new('Orbital_Vertex_Emission');ringmat.use_nodes=True
ns=ringmat.node_tree.nodes;ls=ringmat.node_tree.links;p=ns.get('Principled BSDF')
vc=ns.new('ShaderNodeVertexColor');vc.layer_name='Baked_Emission';ls.new(vc.outputs['Color'],p.inputs['Base Color'])
p.inputs['Roughness'].default_value=0.5
ring.data.materials.clear();ring.data.materials.append(ringmat)
for face in ring.data.polygons:face.material_index=0
ring.name='Imported_Orbital_Rings'
dust=bpy.data.objects['Vert.001'];dust.name='Imported_Orbital_Debris'

objects=[planet,ring,dust]
bpy.ops.object.select_all(action='DESELECT')
for obj in objects:
 obj.select_set(True)
 obj.data.calc_loop_triangles()
 meta['objects'].append({'name':obj.name,'vertices':len(obj.data.vertices),'triangles':len(obj.data.loop_triangles)})
bpy.context.view_layer.objects.active=planet
bpy.ops.export_scene.gltf(filepath=str(OUT/'planet-imported.glb'),export_format='GLB',use_selection=True,
 export_apply=True,export_animations=False,export_cameras=False,export_lights=False,export_materials='EXPORT')
meta['bytes']=(OUT/'planet-imported.glb').stat().st_size
(OUT/'planet-imported.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')
print('EXPORT_COMPLETE',json.dumps(meta),flush=True)
