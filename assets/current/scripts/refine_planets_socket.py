"""Non-destructive detailed planet revision via raw Blender socket."""
import socket,time,json,datetime,struct
from pathlib import Path

base=Path(__file__).resolve().parents[2]
stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
out=base/'design'/('planets-v2-'+stamp);out.mkdir()
public=base/'public'/'models'/('planets-v2-'+stamp);public.mkdir()
code=r'''
import bpy,math,random,os,json
import numpy as np
from mathutils import Vector,noise
random.seed(740)
previous=bpy.context.scene
scene=bpy.data.scenes.new('CYR3S / Detailed planets V2')
bpy.context.window.scene=scene
scene.render.engine='CYCLES';scene.cycles.samples=48
scene.render.resolution_x=960;scene.render.resolution_y=960;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
world=bpy.data.worlds.new('V2 / black camera studio reflections');world.use_nodes=True;scene.world=world
nt=world.node_tree;nt.nodes.clear();bg=nt.nodes.new('ShaderNodeBackground');bg.inputs[0].default_value=(.13,.17,.23,1);bg.inputs[1].default_value=.7
black=nt.nodes.new('ShaderNodeBackground');black.inputs[0].default_value=(0,0,0,1)
lp=nt.nodes.new('ShaderNodeLightPath');mix=nt.nodes.new('ShaderNodeMixShader');wo=nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(lp.outputs['Is Camera Ray'],mix.inputs[0]);nt.links.new(bg.outputs[0],mix.inputs[1]);nt.links.new(black.outputs[0],mix.inputs[2]);nt.links.new(mix.outputs[0],wo.inputs[0])
roots=[];maps={};stats=[]
def material(name,color,metal=0,rough=.3,trans=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough;p.inputs['Transmission Weight'].default_value=trans;p.inputs['IOR'].default_value=1.31 if trans else 1.45;return m
def root(name):
 o=bpy.data.objects.new(name,None);scene.collection.objects.link(o);roots.append(o);return o
def sphere(name,parent,mat,radius=1,segments=192,rings=128):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,radius=radius)
 o=bpy.context.object;o.name=name;o.parent=parent;o.data.materials.append(mat)
 for p in o.data.polygons:p.use_smooth=True
 return o
def image(name,array,noncolor=False):
 h,w=array.shape[:2];im=bpy.data.images.new(name,width=w,height=h)
 if noncolor:im.colorspace_settings.name='Non-Color'
 rgba=np.ones((h,w,4),dtype=np.float32);rgba[:,:,:3]=array if array.ndim==3 else array[:,:,None]
 im.pixels.foreach_set(rgba.ravel());im.update()
 im.filepath_raw=os.path.join(PUBLIC,name+'.png');im.file_format='PNG';im.save();im.pack();return im
def tex(m,im,socket):
 n=m.node_tree.nodes.new('ShaderNodeTexImage');n.image=im;m.node_tree.links.new(n.outputs['Color'],m.node_tree.nodes['Principled BSDF'].inputs[socket]);return n
N=1024
y,x=np.mgrid[0:N,0:N];u=x/N;v=y/N
# Match Blender UV sphere's longitude; seam periodic noise.
theta=(1-v)*np.pi;phi=u*2*np.pi
xyz=np.stack([np.sin(theta)*np.cos(phi),np.sin(theta)*np.sin(phi),np.cos(theta)],axis=-1).astype(np.float32)
height=np.zeros((N,N),np.float32)
for scale,amp in [(9,.55),(28,.25),(87,.13),(210,.055)]:
 a=np.fromiter((noise.noise_vector(Vector(tuple(p*scale)))[0] for p in xyz.reshape(-1,3)),dtype=np.float32,count=N*N).reshape(N,N)
 height+=amp*a
craters=[]
for i in range(135):
 c=Vector((random.uniform(-1,1),random.uniform(-1,1),random.uniform(-1,1))).normalized();r=random.uniform(.012,.13);craters.append((c,r))
 d=np.sqrt(np.maximum(0,2-2*np.sum(xyz*np.array(c),axis=-1)))/r
 height+=(-.8*np.exp(-d*d*4)+.28*np.exp(-((d-.88)/.13)**2))*(r/.1)
dy,dx=np.gradient(height)
normal=np.stack([-dx*24,-dy*24,np.ones_like(height)],axis=-1);normal/=np.linalg.norm(normal,axis=-1)[:,:,None]
normal=normal*.5+.5
normalIm=image('rock-normal-v2',normal,True)
roughIm=image('rock-roughness-v2',np.clip(.67+height*.14,.4,.95),True)
baseIm=image('rock-color-v2',np.clip(np.stack([.052+height*.019,.061+height*.023,.077+height*.029],axis=-1),.012,.18))
rock=material('V2 basalt mapped',(.04,.055,.08),.18,.72)
tex(rock,baseIm,'Base Color');tex(rock,roughIm,'Roughness')
n=rock.node_tree.nodes.new('ShaderNodeTexImage');n.image=normalIm;normalNode=rock.node_tree.nodes.new('ShaderNodeNormalMap');normalNode.inputs['Strength'].default_value=.9;rock.node_tree.links.new(n.outputs['Color'],normalNode.inputs['Color']);rock.node_tree.links.new(normalNode.outputs['Normal'],rock.node_tree.nodes['Principled BSDF'].inputs['Normal'])
maps[rock.name]={'baseColor':baseIm.filepath_raw,'roughness':roughIm.filepath_raw,'normal':normalIm.filepath_raw}
def deform(o):
 for vertex in o.data.vertices:
  n=vertex.co.normalized();h=.008*noise.fractal(n*15,1.1,2.1,4)
  for c,r in craters:
   d=(n-c).length/r
   if d<1.4:h+=r*(-.24*math.exp(-d*d*4)+.08*math.exp(-((d-.88)/.13)**2))
  vertex.co=n*(1+h)
home=root('Home_Planet_V2_Root');o=sphere('Detailed cratered basalt',home,rock);deform(o)
# Reuse chosen logo's actual mesh, isolated copies; never mutate source data.
source=next((o for o in bpy.data.objects if o.type=='EMPTY' and o.name.startswith('CYR3S_Monolith')),None)
if source:
 for child in source.children:
  c=child.copy();c.data=child.data.copy();scene.collection.objects.link(c);c.parent=home;c.location=(0,0,1.015);c.scale=(.28,.28,.28)
iceMat=material('V2 clear water ice',(.86,.94,1),0,.09,.97)
iceRoot=root('Ice_Planet_V2_Root');iceObj=sphere('Continuous ice sphere',iceRoot,iceMat)
frost=np.clip(.055+np.abs(height)*.1,.035,.23)
iceRough=image('ice-roughness-v2',frost,True);tex(iceMat,iceRough,'Roughness');maps[iceMat.name]={'roughness':iceRough.filepath_raw}
crackMat=material('Internal ice fracture faces',(.78,.9,1),0,.23,.6)
crackMat.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=.32
for i in range(46):
 start=Vector((random.uniform(-1,1),random.uniform(-1,1),random.uniform(-1,1))).normalized()*random.uniform(.8,.985)
 direction=Vector((random.uniform(-1,1),random.uniform(-1,1),random.uniform(-1,1))).normalized();points=[start]
 for k in range(random.randint(3,8)):
  p=points[-1]+direction*random.uniform(.025,.065)+Vector((random.uniform(-.012,.012),random.uniform(-.012,.012),random.uniform(-.012,.012)))
  if p.length>.985:p=p.normalized()*.985
  points.append(p)
 curve=bpy.data.curves.new('Branching internal fracture','CURVE');curve.dimensions='3D';curve.bevel_depth=random.uniform(.0007,.0018);curve.bevel_resolution=1
 sp=curve.splines.new('POLY');sp.points.add(len(points)-1)
 for p,co in zip(sp.points,points):p.co=(*co,1)
 ob=bpy.data.objects.new('Ice crack %02d'%i,curve);scene.collection.objects.link(ob);ob.parent=iceRoot;ob.data.materials.append(crackMat)
 bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.convert(target='MESH');ob.select_set(False)
air=material('Trapped air',(.94,.98,1),0,.08,1)
for i in range(95):
 p=Vector((random.uniform(-1,1),random.uniform(-1,1),random.uniform(-1,1)))
 if p.length>.85:p=p.normalized()*random.uniform(.4,.85)
 bubble=sphere('Air inclusion %02d'%i,iceRoot,air,random.uniform(.002,.012),12,8);bubble.location=p
ringRoot=root('Ringed_Planet_V2_Root');o=sphere('Cratered ring world',ringRoot,rock);deform(o)
dustMat=material('Ring dust',(.18,.22,.3),.28,.8)
# Rings tilted to expose front/back occlusion; many radial bands + individual rocks.
def ringpoint(radius,a):return Vector((radius*math.cos(a),radius*math.sin(a)*.53,radius*math.sin(a)*.848))
verts=[];faces=[]
for i in range(34):
 inner=1.19+i*.024;outer=inner+random.uniform(.007,.016);offset=len(verts)
 for k in range(384):
  a=k*2*math.pi/384;verts.extend([ringpoint(inner,a),ringpoint(outer,a)])
 for k in range(384):j=offset+2*k;n=offset+2*((k+1)%384);faces.append((j,j+1,n+1,n))
me=bpy.data.meshes.new('34 granular ring bands');me.from_pydata(verts,[],faces);me.update();ob=bpy.data.objects.new('Ring dust bands',me);scene.collection.objects.link(ob);ob.parent=ringRoot;me.materials.append(dustMat)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1);temp=bpy.context.object;unit=[v.co.copy()for v in temp.data.vertices];unitfaces=[tuple(p.vertices)for p in temp.data.polygons];bpy.data.objects.remove(temp,do_unlink=True)
verts=[];faces=[]
for i in range(2800):
 a=random.random()*2*math.pi;rad=random.uniform(1.18,2.05);p=ringpoint(rad,a);p.z+=random.uniform(-.012,.012);size=random.uniform(.002,.012) if i%15 else random.uniform(.014,.032)
 offset=len(verts);s=Vector((size,size*random.uniform(.55,1.4),size*random.uniform(.7,1.2)))
 verts.extend([tuple(p+Vector((v.x*s.x,v.y*s.y,v.z*s.z)))for v in unit]);faces.extend([tuple(offset+x for x in face)for face in unitfaces])
me=bpy.data.meshes.new('2800 individual rock geometries');me.from_pydata(verts,[],faces);me.update();ob=bpy.data.objects.new('Ring / individual fragments',me);scene.collection.objects.link(ob);ob.parent=ringRoot;me.materials.append(dustMat)
# Export geometry with PBR factors. Client embeds PNGs directly, avoiding Blender temporary-channel packing.
removed=[]
for m in [rock,iceMat]:
 for link in list(m.node_tree.links):
  if link.from_node.type=='TEX_IMAGE':removed.append((m,link.from_node,link.from_socket.name,link.to_node,link.to_socket.name));m.node_tree.links.remove(link)
for r in roots:
 bpy.ops.object.select_all(action='DESELECT');r.select_set(True)
 for o in r.children_recursive:o.select_set(True)
 bpy.context.view_layer.objects.active=r
 path=os.path.join(PUBLIC,r.name.replace('_Root','')+'.glb');bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',use_selection=True,use_active_scene=True,export_animations=False)
 tri=0
 for o in r.children_recursive:
  if o.type=='MESH':o.data.calc_loop_triangles();tri+=len(o.data.loop_triangles)
 stats.append({'name':r.name,'path':path,'triangles':tri})
for m,fn,fs,tn,ts in removed:m.node_tree.links.new(fn.outputs[fs],tn.inputs[ts])
for i,r in enumerate(roots):r.location=(i*5,0,0)
camData=bpy.data.cameras.new('V2 review camera');cam=bpy.data.objects.new('V2 review camera',camData);scene.collection.objects.link(cam);scene.camera=cam;camData.type='ORTHO'
lightObjects=[]
for pos,power,size in [((-3,4,5),280,3),((3,-1,3),180,2),((0,3,-2),350,2)]:
 d=bpy.data.lights.new('V2 studio','AREA');d.energy=power;d.size=size;o=bpy.data.objects.new('V2 studio',d);scene.collection.objects.link(o);lightObjects.append((o,pos))
for i,r in enumerate(roots):
 for rr in roots:
  for o in rr.children_recursive:o.hide_render=rr!=r
 for o,p in lightObjects:o.location=(i*5+p[0],p[1],p[2]);o.rotation_euler=(Vector((i*5,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
 cam.location=(i*5,0,7);cam.rotation_euler=(0,0,0);camData.ortho_scale=4.65 if r==ringRoot else 2.8
 scene.render.filepath=os.path.join(OUT,r.name.replace('_Root','')+'.png');bpy.ops.render.render(write_still=True)
for r in roots:
 for o in r.children_recursive:o.hide_render=False
scene.camera.location=(5,0,15);scene.camera.data.ortho_scale=14
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'CYR3S_planets_v2.blend'),copy=True)
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':area.spaces.active.region_3d.view_location=(5,0,0);area.spaces.active.region_3d.view_distance=15
with open(os.path.join(OUT,'complete.json'),'w')as f:json.dump({'scene':scene.name,'assets':stats,'maps':maps},f,indent=2)
'''
code='OUT='+repr(str(out))+'\nPUBLIC='+repr(str(public))+'\n'+code
payload='import traceback\ntry:\n'+'\n'.join(' '+line for line in code.splitlines())+'\nexcept Exception:\n with open('+repr(str(out/'error.txt'))+',"w") as f:f.write(traceback.format_exc())\n raise\n'
(out/'payload.py').write_text(payload,encoding='utf-8')
print('OUTPUT',out,flush=True)
with socket.create_connection(('127.0.0.1',8181),timeout=10)as s:
 s.sendall(payload.encode());s.shutdown(socket.SHUT_WR);s.settimeout(15)
 try:print('REPLY',s.recv(65536).decode(),flush=True)
 except socket.timeout:pass
deadline=time.monotonic()+600
while time.monotonic()<deadline:
 if (out/'error.txt').exists():raise RuntimeError((out/'error.txt').read_text())
 if (out/'complete.json').exists():break
 time.sleep(2)
else:raise TimeoutError(str(out))
report=json.loads((out/'complete.json').read_text())
# Package PNG texture images into each GLB using glTF buffers and materials.
for asset in report['assets']:
 path=Path(asset['path']);data=path.read_bytes();jl=struct.unpack_from('<I',data,12)[0];g=json.loads(data[20:20+jl]);bl=struct.unpack_from('<I',data,20+jl)[0];binary=bytearray(data[28+jl:28+jl+bl]);g.setdefault('images',[]);g.setdefault('textures',[]);g.setdefault('bufferViews',[])
 for m in g.get('materials',[]):
  mapping=report['maps'].get(m.get('name'),{})
  for role,p in mapping.items():
   png=Path(p).read_bytes();binary.extend(b'\0'*((-len(binary))%4));offset=len(binary);binary.extend(png)
   vi=len(g['bufferViews']);g['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(png)})
   ii=len(g['images']);g['images'].append({'bufferView':vi,'mimeType':'image/png','name':Path(p).stem})
   ti=len(g['textures']);g['textures'].append({'source':ii})
   if role=='normal':m['normalTexture']={'index':ti,'scale':.9}
   elif role=='baseColor':m.setdefault('pbrMetallicRoughness',{})['baseColorTexture']={'index':ti};m['pbrMetallicRoughness']['baseColorFactor']=[1,1,1,1]
   else:m.setdefault('pbrMetallicRoughness',{})['metallicRoughnessTexture']={'index':ti};m['pbrMetallicRoughness']['roughnessFactor']=1
 g['buffers'][0]['byteLength']=len(binary);binary.extend(b'\0'*((-len(binary))%4));j=json.dumps(g,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
 result=struct.pack('<III',0x46546c67,2,28+len(j)+len(binary))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(binary),0x004e4942)+binary
 path.write_bytes(result);asset['bytes']=len(result);asset['embeddedTextures']=len(g['images'])
(out/'verified.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2),flush=True)
