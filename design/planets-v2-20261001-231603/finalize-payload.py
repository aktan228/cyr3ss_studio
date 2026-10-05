import traceback
try:
 OUT='C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\design\\planets-v2-20261001-231603'
 PUBLIC='C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\public\\models\\planets-v2-20261001-231603'
 TARGET='CYR3S / Detailed planets V2.001'
 
 import bpy,math,json,os
 from mathutils import Vector
 scene=bpy.data.scenes[TARGET];bpy.context.window.scene=scene
 roots=[o for o in scene.objects if o.type=='EMPTY' and o.name.startswith(('Home_Planet_V2','Ice_Planet_V2','Ringed_Planet_V2'))]
 ice=next(r for r in roots if r.name.startswith('Ice'))
 # Batch internal inclusions by material to avoid 140 separate draw calls.
 for prefix in ['Ice crack','Air inclusion']:
  objects=[o for o in ice.children_recursive if o.type=='MESH' and o.name.startswith(prefix)]
  if objects:
   bpy.ops.object.select_all(action='DESELECT')
   for o in objects:o.select_set(True)
   bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();objects[0].name=prefix+' / joined detail'
 home=next(r for r in roots if r.name.startswith('Home'))
 body=next(o for o in home.children_recursive if o.type=='MESH' and o.name.startswith('Detailed cratered'))
 parts=bpy.data.objects.new('Home_Fragments_V2_Root',None);scene.collection.objects.link(parts)
 regions={}
 for p in body.data.polygons:
  center=sum((body.data.vertices[i].co for i in p.vertices),Vector())/len(p.vertices);n=center.normalized()
  band=min(5,int(math.acos(max(-1,min(1,n.z)))/math.pi*6));sector=int((math.atan2(n.y,n.x)%(2*math.pi))/(2*math.pi)*12)
  regions.setdefault((band,sector),[]).append(p)
 for key,polys in regions.items():
  verts=[];faces=[];lookup={};uvs=[]
  for p in polys:
   face=[]
   for vi,li in zip(p.vertices,p.loop_indices):
    if vi not in lookup:lookup[vi]=len(verts);verts.append(tuple(body.data.vertices[vi].co))
    face.append(lookup[vi]);uvs.append(tuple(body.data.uv_layers.active.data[li].uv))
   faces.append(face)
  me=bpy.data.meshes.new('Mapped shell');me.from_pydata(verts,[],faces);me.update();uv=me.uv_layers.new(name='UVMap')
  for loop,co in zip(uv.data,uvs):loop.uv=co
  ob=bpy.data.objects.new('V2 shell %02d-%02d'%key,me);scene.collection.objects.link(ob);ob.parent=parts;me.materials.append(body.data.materials[0])
  for p in me.polygons:p.use_smooth=True
  bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
  mod=ob.modifiers.new('Solid shell depth','SOLIDIFY');mod.thickness=.045;mod.offset=-1;bpy.ops.object.modifier_apply(modifier=mod.name)
 roots.append(parts)
 removed=[]
 materials={m for r in roots for o in r.children_recursive if o.type=='MESH' for m in o.data.materials if m and m.use_nodes}
 for m in materials:
  for link in list(m.node_tree.links):
   if link.from_node.type=='TEX_IMAGE':removed.append((m,link.from_node,link.from_socket.name,link.to_node,link.to_socket.name));m.node_tree.links.remove(link)
 assets=[]
 for r in roots:
  old=r.location.copy();r.location=(0,0,0);bpy.ops.object.select_all(action='DESELECT');r.select_set(True)
  for o in r.children_recursive:o.select_set(True)
  bpy.context.view_layer.objects.active=r
  name=r.name.split('_Root')[0];path=os.path.join(PUBLIC,name+'.glb')
  bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',use_selection=True,use_active_scene=True,export_animations=False)
  tri=0
  for o in r.children_recursive:
   if o.type=='MESH':o.data.calc_loop_triangles();tri+=len(o.data.loop_triangles)
  assets.append({'name':name,'path':path,'triangles':tri,'meshCount':len(r.children_recursive)});r.location=old
 for m,fn,fs,tn,ts in removed:m.node_tree.links.new(fn.outputs[fs],tn.inputs[ts])
 parts.location=(15,0,0)
 bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'CYR3S_planets_v2.blend'),copy=True)
 with open(os.path.join(OUT,'final-exports.json'),'w')as f:json.dump({'assets':assets,'fragmentCount':len(parts.children)},f)
except Exception:
 with open('C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\design\\planets-v2-20261001-231603\\finalize-error.txt',"w")as f:f.write(traceback.format_exc())
 raise
