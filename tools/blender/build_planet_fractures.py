"""Create closed, crack-guided shards from the exported planet; never save the source blend."""
import bpy, math, heapq, json, sys, argparse
import numpy as np
from pathlib import Path
from mathutils import Vector

parser=argparse.ArgumentParser()
parser.add_argument('--source',type=Path,required=True)
parser.add_argument('--output',type=Path,required=True)
parser.add_argument('--mobile',action='store_true')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
args.output.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.source))
planet=bpy.data.objects['Imported_Planet']
if not args.mobile:
 bpy.ops.object.select_all(action='DESELECT')
 for name in ['Imported_Planet','Imported_Orbital_Debris']:bpy.data.objects[name].select_set(True)
 bpy.ops.export_scene.gltf(filepath=str(args.output/'planet-runtime.glb'),export_format='GLB',use_selection=True,export_animations=False,export_cameras=False,export_lights=False)

bpy.ops.object.select_all(action='DESELECT');planet.select_set(True);bpy.context.view_layer.objects.active=planet
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=0.000001);bpy.ops.object.mode_set(mode='OBJECT')
sub=planet.modifiers.new('Fracture sampling','SUBSURF');sub.subdivision_type='SIMPLE';sub.levels=1 if args.mobile else 2
bpy.ops.object.modifier_apply(modifier=sub.name)
mesh=planet.data
mesh.calc_loop_triangles()
coords=np.array([v.co[:] for v in mesh.vertices],dtype=np.float64)
radius=float(np.linalg.norm(coords,axis=1).mean())
coords=coords/np.linalg.norm(coords,axis=1)[:,None]*radius
triangles=np.array([t.vertices[:] for t in mesh.loop_triangles],dtype=np.int32)
uv_data=mesh.uv_layers.active.data
uv=np.array([[uv_data[i].uv[:] for i in t.loops] for t in mesh.loop_triangles],dtype=np.float32)
centers=coords[triangles].mean(axis=1)
directions=centers/np.linalg.norm(centers,axis=1)[:,None]
image=next(i for i in bpy.data.images if 'planet-emission' in i.name)
width,height=image.size
pixels=np.array(image.pixels[:],dtype=np.float32).reshape(height,width,4)[:,:,:3]
texcoords=uv.mean(axis=1)
sx=np.clip((texcoords[:,0]*width).astype(int),0,width-1);sy=np.clip((texcoords[:,1]*height).astype(int),0,height-1)
emission=np.max(pixels[sy,sx],axis=1)
threshold=max(float(np.quantile(emission,0.90)),0.0001)
barrier=np.sqrt(np.clip(emission/threshold,0,1))

neighbors=[[] for _ in triangles]
edges={}
for i,tri in enumerate(triangles):
 for a,b in [(tri[0],tri[1]),(tri[1],tri[2]),(tri[2],tri[0])]:
  edge=(min(a,b),max(a,b))
  if edge in edges:
   j=edges.pop(edge)
   cost=float(np.linalg.norm(centers[i]-centers[j]))*(1+160*max(barrier[i],barrier[j]))
   neighbors[i].append((j,cost));neighbors[j].append((i,cost))
  else:edges[edge]=i
assert not edges,'Source surface must be closed'

count=96 if args.mobile else 180
seeds=[]
for i in range(count):
 y=1-2*(i+0.5)/count;angle=i*math.pi*(3-math.sqrt(5));r=math.sqrt(1-y*y)
 direction=np.array([r*math.cos(angle),y,r*math.sin(angle)])
 score=directions@direction
 candidates=np.argpartition(score,-48)[-48:]
 candidates=sorted(candidates,key=lambda k:float((1-score[k])*12+barrier[k]*0.04))
 seed=next(int(k) for k in candidates if int(k) not in seeds)
 seeds.append(seed)
distance=np.full(len(triangles),np.inf);labels=np.full(len(triangles),-1,dtype=np.int32)
heap=[]
for label,seed in enumerate(seeds):distance[seed]=0;labels[seed]=label;heapq.heappush(heap,(0,seed))
while heap:
 dist,i=heapq.heappop(heap)
 if dist!=distance[i]:continue
 for j,cost in neighbors[i]:
  new=dist+cost
  if new<distance[j]:distance[j]=new;labels[j]=labels[i];heapq.heappush(heap,(new,j))
assert (labels>=0).all()
print('PARTITION',count,'shards',len(triangles),'surface triangles',flush=True)

verts=[];faces=[];face_uv=[];face_normals=[];material_indices=[]
attributes={name:[] for name in ['_FRACTURE_CENTER','_FRACTURE_AXIS','_FRACTURE_PARAMS']}
report=[]
def add_face(indices,uvs,normals,material):
 faces.append(indices);face_uv.extend(uvs);face_normals.extend(normals);material_indices.append(material)
for label in range(count):
 selected=np.where(labels==label)[0]
 ids=np.unique(triangles[selected].flatten())
 center=coords[ids].mean(axis=0)
 axis=np.array([math.sin(label*13.7+1),math.cos(label*8.1),math.sin(label*4.3-2)])
 axis/=np.linalg.norm(axis)
 params=[0.45+(label*0.61803398875)%1*1.1,(label*0.381966)%1*0.12,float(label)]
 depth=0.16+0.075*((label*0.754877666)%1)
 lookup={}
 for inner in [False,True]:
  for idx in ids:
   normal=coords[idx]/radius
   position=coords[idx] if not inner else coords[idx]*(1-depth/radius)
   lookup[(int(idx),inner)]=len(verts);verts.append(position.tolist())
   for key,value in [('_FRACTURE_CENTER',center),('_FRACTURE_AXIS',axis),('_FRACTURE_PARAMS',params)]:attributes[key].append([float(value[0]),float(value[2]),-float(value[1])] if key!='_FRACTURE_PARAMS' else list(value))
 boundaries={}
 for i in selected:
  tri=triangles[i];outer=[lookup[(int(k),False)] for k in tri];inside=[lookup[(int(k),True)] for k in tri]
  normals=[(coords[k]/radius).tolist() for k in tri]
  add_face(outer,uv[i].tolist(),normals,0)
  add_face(inside[::-1],uv[i][::-1].tolist(),[(-np.array(n)).tolist() for n in normals[::-1]],1)
  for slot in range(3):
   a=int(tri[slot]);b=int(tri[(slot+1)%3]);edge=(min(a,b),max(a,b))
   if edge in boundaries:boundaries.pop(edge)
   else:boundaries[edge]=(a,b)
 for a,b in boundaries.values():
  oa,ob,ia,ib=lookup[(a,False)],lookup[(b,False)],lookup[(a,True)],lookup[(b,True)]
  wall=[ob,oa,ia,ib]
  normal=(Vector(verts[oa])-Vector(verts[ob])).cross(Vector(verts[ia])-Vector(verts[ob])).normalized()
  add_face(wall,[(0,0),(1,0),(1,1),(0,1)],[list(normal)]*4,1)
 report.append({'id':label,'surfaceTriangles':len(selected),'boundaryEdges':len(boundaries),'center':center.tolist()})

edge_counts={};volumes=np.zeros(count)
for face in faces:
 for i,a in enumerate(face):
  b=face[(i+1)%len(face)];e=(min(a,b),max(a,b));edge_counts[e]=edge_counts.get(e,0)+1
 label=int(attributes['_FRACTURE_PARAMS'][face[0]][2])
 a=np.array(verts[face[0]])
 for i in range(1,len(face)-1):volumes[label]+=np.dot(a,np.cross(verts[face[i]],verts[face[i+1]]))/6
assert all(n==2 for n in edge_counts.values()),'Shards must be closed manifolds'
assert (volumes>0).all(),'Every shard must have positive volume'
print('VALIDATED closed solids; min volume',float(volumes.min()),flush=True)
result=bpy.data.meshes.new('Crack_Guided_Closed_Shards');result.from_pydata(verts,[],faces);result.update()
layer=result.uv_layers.new(name='UVMap')
for loop,value in zip(layer.data,face_uv):loop.uv=value
for name,values in attributes.items():
 attr=result.attributes.new(name=name,type='FLOAT_VECTOR',domain='POINT')
 attr.data.foreach_set('vector',np.array(values,dtype=np.float32).ravel())
for name in ['Fracture_Outer_Surface','Fracture_Rock_Interior']:
 mat=bpy.data.materials.new(name);mat.diffuse_color=(0.3,0.3,0.3,1);result.materials.append(mat)
for face,mat in zip(result.polygons,material_indices):face.material_index=mat;face.use_smooth=True
result.normals_split_custom_set(face_normals)
obj=bpy.data.objects.new('Crack_Guided_Planet_Shards',result);bpy.context.collection.objects.link(obj)
obj.matrix_world=planet.matrix_world.copy()
bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
bpy.ops.export_scene.gltf(filepath=str(args.output/('planet-fractures-mobile.glb' if args.mobile else 'planet-fractures.glb')),export_format='GLB',use_selection=True,
 export_animations=False,export_cameras=False,export_lights=False,export_attributes=True)
metadata={'shards':count,'sourceSurfaceTriangles':len(triangles),'vertices':len(verts),'radius':radius,'crackGuidance':'emission-weighted geodesic watershed','closedManifold':True,'minVolume':float(volumes.min()),'parts':report}
(args.output/('planet-fractures-mobile.json' if args.mobile else 'planet-fractures.json')).write_text(json.dumps(metadata,indent=2),encoding='utf-8')
print('FRACTURES_COMPLETE',json.dumps({k:v for k,v in metadata.items() if k!='parts'}),flush=True)
