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
if False: # The intact runtime asset is never replaced by this generator.
 bpy.ops.object.select_all(action='DESELECT')
 for name in ['Imported_Planet','Imported_Orbital_Debris']:bpy.data.objects[name].select_set(True)
 bpy.ops.export_scene.gltf(filepath=str(args.output/'planet-runtime.glb'),export_format='GLB',use_selection=True,export_animations=False,export_cameras=False,export_lights=False)

bpy.ops.object.select_all(action='DESELECT');planet.select_set(True);bpy.context.view_layer.objects.active=planet
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=0.000001);bpy.ops.object.mode_set(mode='OBJECT')
sub=planet.modifiers.new('Fracture sampling','SUBSURF');sub.subdivision_type='SIMPLE';sub.levels=1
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

# Sample the actual shared edge, not just the two face centroids. A narrow
# baked fissure can pass between centroids and otherwise be missed entirely.
edge_barriers=np.zeros((len(triangles),3))
for slot in range(3):
 samples=[]
 for t in [0.12,0.3,0.5,0.7,0.88]:
  point=uv[:,slot]*(1-t)+uv[:,(slot+1)%3]*t
  x=np.clip((point[:,0]*width).astype(int),0,width-1)
  y=np.clip((point[:,1]*height).astype(int),0,height-1)
  samples.append(np.max(pixels[y,x],axis=1))
 edge_barriers[:,slot]=np.sqrt(np.clip(np.max(samples,axis=0)/threshold,0,1))

neighbors=[[] for _ in triangles]
edges={}
for i,tri in enumerate(triangles):
 for slot,(a,b) in enumerate([(tri[0],tri[1]),(tri[1],tri[2]),(tri[2],tri[0])]):
  edge=(min(a,b),max(a,b))
  if edge in edges:
   j,other_slot=edges.pop(edge)
   crack=max(edge_barriers[i,slot],edge_barriers[j,other_slot])
   p=(directions[i]+directions[j])*0.5
   grain=1+0.24*math.sin(p[0]*19+p[1]*11)*math.cos(p[2]*17-p[0]*7)
   cost=float(np.linalg.norm(centers[i]-centers[j]))*grain*(1+300*crack+40*max(barrier[i],barrier[j]))
   neighbors[i].append((j,cost));neighbors[j].append((i,cost))
  else:edges[edge]=(i,slot)
assert not edges,'Source surface must be closed'

count=3
seeds=[]
for i in range(count):
 y=1-2*(i+0.5)/count;angle=i*math.pi*(3-math.sqrt(5));r=math.sqrt(1-y*y)
 direction=np.array([r*math.cos(angle),y,r*math.sin(angle)])
 score=directions@direction
 candidates=np.argpartition(score,-48)[-48:]
 candidates=sorted(candidates,key=lambda k:float((1-score[k])*12+barrier[k]*0.04))
 seed=next(int(k) for k in candidates if int(k) not in seeds)
 seeds.append(seed)
desired=np.array([.50,.30,.20])
speeds=np.ones(count)
best_error=math.inf
for attempt in range(60):
 distance=np.full(len(triangles),np.inf);labels=np.full(len(triangles),-1,dtype=np.int32)
 heap=[]
 for label,seed in enumerate(seeds):distance[seed]=0;labels[seed]=label;heapq.heappush(heap,(0,seed))
 while heap:
  dist,i=heapq.heappop(heap)
  if dist!=distance[i]:continue
  for j,cost in neighbors[i]:
   new=dist+cost*speeds[labels[i]]
   if new<distance[j]:distance[j]=new;labels[j]=labels[i];heapq.heappush(heap,(new,j))
 shares=np.bincount(labels,minlength=count)/len(labels)
 error=float(np.max(np.abs(shares-desired)))
 if error<best_error:best_error=error;best_labels=labels.copy()
 if error<.012:break
 speeds*=np.maximum(shares/desired,.1)**.7
 speeds/=speeds.mean()
labels=best_labels
shares=np.bincount(labels,minlength=count)/len(labels)
assert best_error<.04,f'Asymmetric coverage not reached: {shares}'
print('ASYMMETRIC_COVERAGE',shares.tolist(),flush=True)
assert (labels>=0).all()
print('PARTITION',count,'shards',len(triangles),'surface triangles',flush=True)

def broken_wall_point(idx,t):
 # The same 3D field is shared by both sides of every fracture: matching
 # uneven cuts close back together exactly, instead of intersecting.
 n=coords[idx]/radius
 x,y,z=n
 waves=np.array([
  math.sin(y*9+z*5+t*13)+0.35*math.sin(z*23-x*15-t*19),
  math.sin(z*8-x*6+t*11)+0.35*math.sin(x*21+y*17+t*23),
  math.sin(x*10+y*4-t*12)+0.35*math.sin(y*25-z*16-t*17),
 ])
 tangent=waves-n*np.dot(waves,n)
 return coords[idx]*(1-t*(radius-0.055)/radius)+tangent*(0.052*math.sin(math.pi*t)*(1-0.65*t))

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
 depth=radius-0.055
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
 wall_steps=6 if args.mobile else 12
 boundary_ids={v for edge in boundaries.values() for v in edge}
 for idx in boundary_ids:
  for step in range(1,wall_steps):
   t=step/wall_steps
   position=broken_wall_point(idx,t)
   lookup[(idx,'wall',step)]=len(verts);verts.append(position.tolist())
   for key,value in [('_FRACTURE_CENTER',center),('_FRACTURE_AXIS',axis),('_FRACTURE_PARAMS',params)]:attributes[key].append([float(value[0]),float(value[2]),-float(value[1])] if key!='_FRACTURE_PARAMS' else list(value))
 def wall_vertex(idx,step):
  return lookup[(idx,False)] if step==0 else lookup[(idx,True)] if step==wall_steps else lookup[(idx,'wall',step)]
 for a,b in boundaries.values():
  for step in range(wall_steps):
   oa,ob,ia,ib=wall_vertex(a,step),wall_vertex(b,step),wall_vertex(a,step+1),wall_vertex(b,step+1)
   wall=[ob,oa,ia,ib]
   normal=(Vector(verts[oa])-Vector(verts[ob])).cross(Vector(verts[ia])-Vector(verts[ob])).normalized()
   add_face(wall,[(0,step/wall_steps),(1,step/wall_steps),(1,(step+1)/wall_steps),(0,(step+1)/wall_steps)],[list(normal)]*4,1)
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
# Erode each closed wedge into a rough boulder about its own pivot.
asteroid_positions=[]
for index,vertex in enumerate(verts):
 label=int(attributes['_FRACTURE_PARAMS'][index][2])
 raw_center=attributes['_FRACTURE_CENTER'][index]
 center=np.array([raw_center[0],-raw_center[2],raw_center[1]])
 n=np.array(vertex)-center;n/=np.linalg.norm(n)
 x,y,z=n
 broad=0.10*math.sin(x*4.1+y*2.7+label)*math.cos(z*3.8-x)+0.055*math.sin(y*7.2-z*3.6+label*3)
 ridge=0.025*abs(math.sin(x*18+z*11)*math.cos(y*15-x*6))
 grain=0.008*math.sin(x*47+y*31)*math.cos(z*43-x*27)
 # Massive body, long flattened slab, small angular splinter. These are
 # complementary source pieces with distinct closed target morphs.
 dent=0.09*max(0,float(n@np.array([[.7,.2,.6],[-.3,.8,.5],[.5,-.7,.4]][label])))**8
 facet=0.028*(abs(x)+abs(y)+abs(z)-1.4) if label==2 else 0
 rock_radius=[0.43,0.39,0.32][label]*(1+broad+ridge+grain-dent-facet)
 shaped=n*rock_radius*np.array([[1.05,0.95,1.0],[1.3,0.67,0.93],[0.85,1.15,0.82]][label])
 asteroid_positions.append(center+shaped)
asteroid_positions=np.array(asteroid_positions)
asteroid_normals=np.zeros_like(asteroid_positions);target_volumes=np.zeros(count)
for face in faces:
 a=asteroid_positions[face[0]]
 label=int(attributes['_FRACTURE_PARAMS'][face[0]][2])
 for j in range(1,len(face)-1):
  ids=[face[0],face[j],face[j+1]]
  b,c=asteroid_positions[ids[1]],asteroid_positions[ids[2]]
  normal=np.cross(b-a,c-a)
  for idx in ids:asteroid_normals[idx]+=normal
  target_volumes[label]+=np.dot(a,np.cross(b,c))/6
lengths=np.linalg.norm(asteroid_normals,axis=1)
assert (lengths>1e-14).all(),'Final asteroid normals must be valid'
asteroid_normals/=lengths[:,None]
assert (target_volumes>0).all(),'Final asteroids must retain positive volume'
attributes['_ASTEROID_POSITION']=[[float(v[0]),float(v[2]),-float(v[1])] for v in asteroid_positions]
attributes['_ASTEROID_NORMAL']=[[float(v[0]),float(v[2]),-float(v[1])] for v in asteroid_normals]
print('ASTEROIDS_VALIDATED',target_volumes.tolist(),flush=True)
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
bpy.ops.export_scene.gltf(filepath=str(args.output/('planet-eroding-shards-mobile.glb' if args.mobile else 'planet-eroding-shards.glb')),export_format='GLB',use_selection=True,
 export_animations=False,export_cameras=False,export_lights=False,export_attributes=True)
metadata={'shards':count,'sourceSurfaceTriangles':len(triangles),'vertices':len(verts),'radius':radius,'crackGuidance':'weighted five-sample edge emission watershed','surfaceShares':shares.tolist(),'desiredShares':desired.tolist(),'shapeNames':['massive','elongated slab','angular splinter'],'irregularMatchingCuts':True,'wallReliefAmplitude':0.052,'closedManifold':True,'minVolume':float(volumes.min()),'asteroidMorph':True,'wallSubdivisions':wall_steps,'asteroidVolumes':target_volumes.tolist(),'parts':report}
(args.output/('planet-eroding-shards-mobile.json' if args.mobile else 'planet-eroding-shards.json')).write_text(json.dumps(metadata,indent=2),encoding='utf-8')
print('FRACTURES_COMPLETE',json.dumps({k:v for k,v in metadata.items() if k!='parts'}),flush=True)
