import traceback
try:
 OUT='C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\design\\home-ridges-v3-20261001-234326'
 PUBLIC='C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\public\\models\\home-ridges-v3-20261001-234326'
 """bpy payload. OUT and PUBLIC are supplied by the socket runner.
 
 Art-directed tectonic plates follow the supplied front-view reference. The
 back hemisphere is procedural. This is real displacement plus micro-normal
 detail; the reference lighting is not painted into an albedo texture.
 """
 import bpy, math, json, os
 import numpy as np
 from mathutils import Vector
 
 scene=bpy.data.scenes.new('CYR3S / Home — sculpted ridges V3')
 bpy.context.window.scene=scene
 scene.render.engine='CYCLES';scene.cycles.samples=64
 scene.render.resolution_x=1024;scene.render.resolution_y=1024;scene.render.resolution_percentage=100
 scene.view_settings.view_transform='AgX'
 scene.render.image_settings.file_format='PNG'
 rng=np.random.default_rng(193)
 def progress(message):
  with open(os.path.join(OUT,'progress.txt'),'w') as f:f.write(message)
 progress('Building spherical terrain')
 def smooth(x):
  x=np.clip(x,0,1);return x*x*(3-2*x)
 def lattice(x,y,z):
  # Deterministic, continuous trilinear value noise, independent of mesh density.
  return np.mod(np.sin(x*127.1+y*311.7+z*74.7)*43758.5453123,1)
 def noise(p,scale):
  q=p*scale;i=np.floor(q);f=q-i;f=f*f*(3-2*f);result=np.zeros(p.shape[:-1],np.float64)
  for a in (0,1):
   for b in (0,1):
    for c in (0,1):
     w=(f[...,0] if a else 1-f[...,0])*(f[...,1] if b else 1-f[...,1])*(f[...,2] if c else 1-f[...,2])
     result+=w*lattice(i[...,0]+a,i[...,1]+b,i[...,2]+c)
  return result
 def segment_distance(x,y,a,b):
  vx=b[0]-a[0];vy=b[1]-a[1];t=np.clip(((x-a[0])*vx+(y-a[1])*vy)/(vx*vx+vy*vy),0,1)
  return np.hypot(x-a[0]-t*vx,y-a[1]-t*vy)
 def polygon_distance(x,y,points):
  inside=np.zeros_like(x,dtype=bool);distance=np.full_like(x,4.)
  for a,b in zip(points,points[1:]+points[:1]):
   distance=np.minimum(distance,segment_distance(x,y,a,b))
   cross=((a[1]>y)!=(b[1]>y)) & (x < (b[0]-a[0])*(y-a[1])/(b[1]-a[1]+1e-12)+a[0])
   inside^=cross
  return np.where(inside,distance,-distance)
 plates=[
  ([(-.84,.39),(-.66,.65),(-.39,.62),(-.20,.43),(-.29,.23),(-.49,.12),(-.73,.23)],.037),
  ([(-.74,.22),(-.49,.12),(-.34,-.07),(-.48,-.25),(-.73,-.17),(-.85,.02)],-.014),
  ([(-.82,-.18),(-.49,-.25),(-.33,-.39),(-.46,-.60),(-.62,-.70),(-.78,-.42)],.030),
  ([(-.42,-.22),(-.23,-.17),(.07,-.33),(.36,-.47),(.46,-.70),(.13,-.80),(-.19,-.60)],.031),
  ([(-.31,.79),(-.04,.91),(.31,.81),(.44,.64),(.21,.53),(-.13,.61)],.025),
  ([(-.17,.44),(.08,.56),(.38,.50),(.64,.31),(.52,.10),(.14,.05),(-.20,.21)],.009),
  ([(-.05,-.72),(.26,-.79),(.58,-.60),(.67,-.35),(.44,-.25),(.20,-.43)],-.012),
 ]
 faults=[
  [(-.65,.71),(-.56,.53),(-.61,.36),(-.50,.24),(-.42,.06),(-.40,-.13),(-.25,-.33),(-.02,-.49),(.22,-.60)],
  [(-.76,.26),(-.49,.18),(-.31,.19),(-.16,.33),(.07,.51),(.24,.56)],
  [(-.49,-.28),(-.27,-.22),(-.06,-.31),(.22,-.38),(.39,-.55)],
 ]
 craters=[]
 # Reference-like small craters scattered across the calmer front-right terrain.
 for x,y,r in [(.03,.66,.05),(.33,.41,.068),(.25,.27,.045),(.48,.22,.038),(.18,-.08,.025),(.45,-.27,.051),(.39,-.45,.03),(.0,.48,.026),(-.29,.76,.026),(.11,-.52,.033)]:
  craters.append((np.array([x,y,math.sqrt(1-x*x-y*y)]),r))
 for i in range(80):
  c=rng.normal(size=3);c/=np.linalg.norm(c);craters.append((c,float(rng.uniform(.008,.043))))
 def terrain(p,detail=False):
  low=noise(p,6.2);medium=noise(p+3.7,19)
  ridge=(1-np.abs(medium*2-1))**5
  height=.006*(low-.5)+.003*(ridge-.3)
  # Nested angular stone beds: broad structure must contain medium-scale relief.
  strata=(1-np.abs(noise(p*np.array([1.,2.1,.8])+8.3,33)*2-1))**7
  height+=.002*(strata-.2)
  # Discrete stratification produces crisp rock ledges instead of soft wrinkles.
  bed=noise(p*np.array([1.,2.7,1.])+12.7,22)
  height+=.014*(np.floor(bed*6)/6-.4)
  front=smooth((p[...,2]-.08)/.35)
  x=p[...,0]+.036*(noise(p+6.4,24)-.5);y=p[...,1]+.036*(noise(p-4.2,29)-.5)
  boundary=np.full_like(x,4.)
  for i,(poly,level) in enumerate(plates):
   d=polygon_distance(x,y,poly);boundary=np.minimum(boundary,np.abs(d))
   shoulder=smooth((d+.010)/.014)
   # Flat broad beds and narrow, steep broken escarpments; avoid uniform noise.
   tilt=(x-poly[0][0])*.009+(y-poly[0][1])*(-.008 if i%2 else .007)
   height+=front*shoulder*(level*.48+tilt)
   height+=front*.004*np.exp(-((d+.010)/.007)**2)
   # Several eroded ledges inside each slab, with irregular spacing and ends.
   for ledge in (.029,.054,.083):
    height+=front*.0035*np.exp(-((d-ledge)/.006)**2)*(noise(p+i,47)>.37)
  distance=np.full_like(x,4.)
  for line in faults:
   for a,b in zip(line,line[1:]):distance=np.minimum(distance,segment_distance(x,y,a,b))
  height+=front*(-.014*np.exp(-(distance/.006)**2)+.005*np.exp(-((distance-.015)/.008)**2))
  # Large broken ridges continue around the unseen hemisphere.
  height+=(1-front)*.024*((1-np.abs(noise(p-9,4.5)*2-1))**8-.2)
  for c,r in craters:
   d=np.sqrt(np.maximum(0,2-2*np.sum(p*c,axis=-1)))/r
   height+=r*(-.17*np.exp(-d*d*4)+.045*np.exp(-((d-.95)/.13)**2))
  if not detail:return height
  fine=noise(p+17,84);grain=noise(p-11,225)
  # Small sharp chips nested along large plate edges, rather than crater-only relief.
  chips=(1-np.abs(noise(p+1.8,48)*2-1))**10
  edge=np.exp(-(boundary/.055)**2)*front
  micro=.0018*(fine-.5)+.0012*(grain-.5)+.0013*chips*(.25+edge)
  fracture=np.exp(-((noise(p+23,34)-.5)/.017)**2)
  micro-=.001*fracture
  return height,micro,fine,grain,edge,fracture
 def make_image(name,values,noncolor=False):
  h,w=values.shape[:2];im=bpy.data.images.new(name,width=w,height=h)
  if noncolor:im.colorspace_settings.name='Non-Color'
  rgba=np.ones((h,w,4),np.float32);rgba[:,:,:3]=values if values.ndim==3 else values[:,:,None]
  im.pixels.foreach_set(rgba.ravel());im.update();im.filepath_raw=os.path.join(PUBLIC,name+'.png');im.file_format='PNG';im.save();im.pack();return im
 TW,TH=2048,1024
 yy,xx=np.mgrid[0:TH,0:TW];u=(xx+.5)/TW;v=(yy+.5)/TH
 phi=u*2*np.pi;lat=(v-.5)*np.pi
 p=np.stack([np.cos(phi)*np.cos(lat),np.sin(lat),np.sin(phi)*np.cos(lat)],axis=-1)
 progress('Creating 2K PBR maps')
 h,micro,fine,grain,edge,fracture=terrain(p,True)
 du=(np.roll(micro,-1,axis=1)-np.roll(micro,1,axis=1))/(4*np.pi/TW*np.maximum(np.cos(lat),.08))
 dv=np.gradient(micro,axis=0)/(np.pi/TH)
 normal=np.stack([-du,-dv,np.ones_like(du)],axis=-1);normal/=np.linalg.norm(normal,axis=-1)[...,None]
 tone=np.clip(.068+.025*(fine-.5)+.012*(grain-.5)+.018*edge-.014*fracture,.026,.12)
 color=np.stack([tone*.85,tone*.94,tone],axis=-1)
 rough=np.clip(.62+.20*(fine-.5)+.08*fracture-.08*edge,.44,.85)
 orm=np.stack([np.ones_like(rough),rough,np.ones_like(rough)],axis=-1)
 color_image=make_image('home-ridges-color-v3',color)
 normal_image=make_image('home-ridges-normal-v3',normal*.5+.5,True)
 orm_image=make_image('home-ridges-orm-v3',orm,True)
 mat=bpy.data.materials.new('V3 stratified dark basalt');mat.use_nodes=True
 nodes=mat.node_tree.nodes;links=mat.node_tree.links;bsdf=nodes.get('Principled BSDF');bsdf.inputs['Metallic'].default_value=.12;bsdf.inputs['Roughness'].default_value=.72
 def texture(im):
  n=nodes.new('ShaderNodeTexImage');n.image=im;return n
 co=texture(color_image);links.new(co.outputs['Color'],bsdf.inputs['Base Color'])
 nm=texture(normal_image);normal_node=nodes.new('ShaderNodeNormalMap');links.new(nm.outputs['Color'],normal_node.inputs['Color']);links.new(normal_node.outputs['Normal'],bsdf.inputs['Normal'])
 orm_node=texture(orm_image);split=nodes.new('ShaderNodeSeparateColor');links.new(orm_node.outputs['Color'],split.inputs[0]);links.new(split.outputs['Green'],bsdf.inputs['Roughness'])
 progress('Displacing actual terrain geometry')
 # UV pole is world Y, keeping the front-view ridge network away from the poles.
 SEG,RINGS=512,256
 j,i=np.mgrid[0:RINGS+1,0:SEG+1];uu=i/SEG;vv=j/RINGS;ph=uu*2*np.pi;la=(vv-.5)*np.pi
 directions=np.stack([np.cos(ph)*np.cos(la),np.sin(la),np.sin(ph)*np.cos(la)],axis=-1)
 displacement=terrain(directions);coords=directions*(1+displacement)[...,None]
 faces=[];uvs=[];stride=SEG+1
 for row in range(RINGS):
  for col in range(SEG):
   a=row*stride+col;b=a+1;c=a+stride+1;d=a+stride
   face=(a,d,c) if row==0 else ((a,d,b) if row==RINGS-1 else (a,d,c,b))
   faces.append(face)
   for idx in face:uvs.append((float(uu.flat[idx]),float(vv.flat[idx])))
 me=bpy.data.meshes.new('V3 real plate cliffs / 512x256');me.from_pydata(coords.reshape(-1,3).tolist(),[],faces);me.update();uv=me.uv_layers.new(name='UVMap')
 uv.data.foreach_set('uv',np.array(uvs,dtype=np.float32).ravel())
 for poly in me.polygons:poly.use_smooth=True
 root=bpy.data.objects.new('Home_Planet_Ridges_V3_Root',None);scene.collection.objects.link(root)
 body=bpy.data.objects.new('Stratified tectonic surface',me);scene.collection.objects.link(body);body.parent=root;me.materials.append(mat)
 source=next((o for o in bpy.data.objects if o.type=='EMPTY' and o.name.startswith('CYR3S_Monolith')),None)
 if not source:raise RuntimeError('Existing monolith logo not found; refusing to invent replacement')
 for child in source.children:
  c=child.copy();c.data=child.data.copy();scene.collection.objects.link(c);c.parent=root;c.location=(0,0,1.063);c.scale=(.21,.21,.21)
  for idx,m in enumerate(c.data.materials):
   m=m.copy();c.data.materials[idx]=m
   shader=m.node_tree.nodes.get('Principled BSDF');shader.inputs['Roughness'].default_value=.38;shader.inputs['Metallic'].default_value=.05
   col=shader.inputs['Base Color'].default_value;shader.inputs['Emission Color'].default_value=col;shader.inputs['Emission Strength'].default_value=.3
 world=bpy.data.worlds.new('V3 black space');world.use_nodes=True;scene.world=world
 wn=world.node_tree.nodes;wl=world.node_tree.links;wn.clear()
 ambient=wn.new('ShaderNodeBackground');ambient.inputs[0].default_value=(.18,.21,.27,1);ambient.inputs[1].default_value=.035
 black=wn.new('ShaderNodeBackground');black.inputs[0].default_value=(0,0,0,1)
 path=wn.new('ShaderNodeLightPath');mix=wn.new('ShaderNodeMixShader');worldout=wn.new('ShaderNodeOutputWorld')
 wl.new(path.outputs['Is Camera Ray'],mix.inputs[0]);wl.new(ambient.outputs[0],mix.inputs[1]);wl.new(black.outputs[0],mix.inputs[2]);wl.new(mix.outputs[0],worldout.inputs[0])
 for name,pos,power,size,color in [('Cold upper-left',(-3.5,4,2.5),1000,1.4,(.91,.95,1)),('Blue rim right',(2,.4,-4),240,.8,(.035,.17,1)),('White rim left',(-2.5,1,-3),320,1.1,(.52,.70,1)),('Front soft fill',(0,-1,4),30,4,(.6,.7,1))]:
  d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;d.color=color;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
 camdata=bpy.data.cameras.new('Reference camera');cam=bpy.data.objects.new('Reference camera',camdata);scene.collection.objects.link(cam);scene.camera=cam;camdata.type='ORTHO';camdata.ortho_scale=2.22;cam.location=(0,0,7);cam.rotation_euler=(0,0,0)
 progress('Rendering front reference view')
 scene.render.filepath=os.path.join(OUT,'home-ridges-front.png');bpy.ops.render.render(write_still=True)
 progress('Rendering real relief at oblique angle')
 cam.location=(2.7,.6,6);cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=os.path.join(OUT,'home-ridges-oblique.png');bpy.ops.render.render(write_still=True)
 cam.location=(0,0,7);cam.rotation_euler=(0,0,0)
 progress('Exporting isolated GLB')
 removed=[]
 for link in list(links):
  if link.from_node.type=='TEX_IMAGE':removed.append((link.from_node,link.from_socket.name,link.to_node,link.to_socket.name));links.remove(link)
 bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
 for o in root.children_recursive:o.select_set(True)
 bpy.context.view_layer.objects.active=root
 glb=os.path.join(PUBLIC,'Home_Planet_Ridges_V3.geometry.glb')
 bpy.ops.export_scene.gltf(filepath=glb,export_format='GLB',use_selection=True,use_active_scene=True,export_animations=False)
 for fn,fs,tn,ts in removed:links.new(fn.outputs[fs],tn.inputs[ts])
 blend=os.path.join(OUT,'CYR3S_home_ridges_v3.blend');bpy.ops.wm.save_as_mainfile(filepath=blend,copy=True)
 for area in bpy.context.screen.areas:
  if area.type=='VIEW_3D':
   area.spaces.active.region_3d.view_location=(0,0,0);area.spaces.active.region_3d.view_distance=3.3
   area.spaces.active.shading.type='MATERIAL';area.spaces.active.shading.use_scene_world=False
 me.calc_loop_triangles()
 with open(os.path.join(OUT,'complete.json'),'w')as f:json.dump({'scene':scene.name,'blend':blend,'geometry':glb,'material':mat.name,'triangles':len(me.loop_triangles),'heightRange':[float(displacement.min()),float(displacement.max())],'maps':{'color':color_image.filepath_raw,'normal':normal_image.filepath_raw,'orm':orm_image.filepath_raw},'reference':'design/references/home-planet-ridges-reference.png'},f,indent=2)
 progress('Complete')
except Exception:
 with open('C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\design\\home-ridges-v3-20261001-234326\\error.txt',"w")as f:f.write(traceback.format_exc())
 raise
