import traceback
try:
 import bpy, math, random, json, os, tempfile, shutil
 from mathutils import Vector
 from mathutils.geometry import tessellate_polygon
 from mathutils import noise
 
 BASE='C:\\Users\\lulu\\Documents\\Projects\\cyr3s'
 OUT='C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\design\\blender-socket-20261001-225435'
 PUBLIC='C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\public\\models\\socket-20261001-225435'
 os.makedirs(OUT,exist_ok=True);os.makedirs(PUBLIC,exist_ok=True)
 tempfile.tempdir=os.path.join(OUT,'tmp');os.makedirs(tempfile.tempdir,exist_ok=True)
 random.seed(43)
 scene=bpy.data.scenes.new('CYR3S / Socket 20261001-225435')
 bpy.context.window.scene=scene
 scene.render.engine='CYCLES';scene.cycles.samples=24
 scene.render.resolution_x=720;scene.render.resolution_y=720;scene.render.resolution_percentage=100
 scene.world=bpy.data.worlds.new('Black space');scene.world.use_nodes=True
 scene.world.node_tree.nodes['Background'].inputs[0].default_value=(0,0,0,1)
 scene.view_settings.view_transform='AgX'
 roots=[];stats=[]
 def mat(name,color,metal=0,rough=.3,trans=0):
  m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
  p.inputs['Base Color'].default_value=(*color,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
  p.inputs['Transmission Weight'].default_value=trans;p.inputs['IOR'].default_value=1.31 if trans else 1.45
  return m
 rock=mat('Basalt',(0.025,.032,.048),.25,.65)
 steel=[mat('Titanium %s'%i,(.12+i*.018,.14+i*.018,.18+i*.018),.8,.32) for i in range(5)]
 blue=mat('Electric blue',(.025,.13,.95),.3,.22)
 white=mat('White ceramic',(.88,.92,.99),.1,.22)
 ice=mat('Water ice',(.77,.9,1),0,.16,.92)
 dark=mat('Deep recess',(.008,.012,.021),.6,.4)
 def root(name):
  r=bpy.data.objects.new(name,None);scene.collection.objects.link(r);roots.append(r);return r
 def mesh(name,verts,faces,material,parent):
  me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
  o=bpy.data.objects.new(name,me);scene.collection.objects.link(o);o.data.materials.append(material);o.parent=parent
  for p in me.polygons:p.use_smooth=True
  return o
 def sphere(name,r,parent,material,seg=96,rings=64):
  bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=rings,radius=r)
  o=bpy.context.object;o.name=name;o.parent=parent;o.data.materials.append(material)
  for p in o.data.polygons:p.use_smooth=True
  return o
 craters=[]
 for i in range(65):
  c=Vector((random.uniform(-1,1),random.uniform(-1,1),random.uniform(-1,1))).normalized();craters.append((c,random.uniform(.035,.16)))
 def terrain(v):
  n=v.normalized();h=1+.043*noise.fractal(n*8,1.1,2.1,5)
  for c,r in craters:
   d=(n-c).length/r
   if d<1.5:h+=r*(-.28*math.exp(-d*d*3)+.11*math.exp(-((d-.95)/.16)**2))
  return h
 def extrude(name,points,parent,material,depth=.14):
  vs=[(x,y,-depth/2) for x,y in points]+[(x,y,depth/2) for x,y in points];n=len(points)
  faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n)for i in range(n)]
  o=mesh(name,vs,faces,material,parent);mod=o.modifiers.new('Machined edge','BEVEL');mod.width=.012;mod.segments=3
  bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.modifier_apply(modifier=mod.name);o.select_set(False);return o
 logo=root('CYR3S_Monolith_Root')
 C=[(-.85,.62),(.05,.62),(-.2,.37),(-.65,.37),(-1.02,0),(-.65,-.37),(.43,-.37),(.16,-.62),(-.85,-.62),(-1.4,-.07),(-1.4,.07)]
 T=[(.19,.62),(.89,.62),(1.27,.25),(1.04,.02),(1.31,-.25),(.94,-.62),(.52,-.62),(.97,-.18),(.15,-.18),(.39,.07),(.84,.07),(.99,.24),(-.03,.24)]
 extrude('C / monolith',C,logo,white);extrude('3 / monolith',T,logo,blue)
 home=root('Home_Planet_Root');body=sphere('Basalt surface',1,home,rock,128,96)
 for v in body.data.vertices:v.co*=terrain(v.co)
 for child in logo.children:
  c=child.copy();c.data=child.data.copy();scene.collection.objects.link(c);c.parent=home;c.scale=(.28,.28,.28);c.location=(0,0,1.015)
 fragments=root('Home_Fragments_Root')
 # Thick spherical shell patches; separate objects permit assembly from offscreen.
 for band in range(6):
  for sector in range(12):
   verts=[];faces=[];steps=5
   for layer in range(2):
    for y in range(steps+1):
     th=.02+(math.pi-.04)*(band+y/steps)/6
     for x in range(steps+1):
      ph=2*math.pi*(sector+x/steps)/12;n=Vector((math.sin(th)*math.cos(ph),math.sin(th)*math.sin(ph),math.cos(th)))
      verts.append(tuple(n*(terrain(n)-layer*.07)))
   stride=steps+1;count=stride*stride
   for y in range(steps):
    for x in range(steps):
     i=y*stride+x;faces.extend([(i,i+1,i+stride+1,i+stride),(i+count,i+stride+count,i+stride+1+count,i+1+count)])
   for y in range(steps):
    for x in [0,steps]:
     i=y*stride+x;faces.append((i,i+stride,i+stride+count,i+count))
   for x in range(steps):
    for y in [0,steps]:
     i=y*stride+x;faces.append((i,i+1,i+1+count,i+count))
   mesh('Shell_%02d_%02d'%(band,sector),verts,faces,rock,fragments)
 mech=root('Mechanical_Planet_Root');sphere('Trench sphere',.976,mech,dark)
 # Shared mesh batches of spherical panel tiles; narrow gaps and a wide equator trench.
 for variant in range(5):
  vs=[];fs=[]
  for lat in range(40):
   if lat in [19,20]:continue
   for lon in range(80):
    if (lat*80+lon)%5!=variant:continue
    t0=(lat+.1)*math.pi/40;t1=(lat+.9)*math.pi/40;p0=(lon+.08)*2*math.pi/80;p1=(lon+.92)*2*math.pi/80
    rad=1+random.random()*.008;idx=len(vs)
    for t,p in [(t0,p0),(t0,p1),(t1,p1),(t1,p0)]:vs.append((rad*math.sin(t)*math.cos(p),rad*math.sin(t)*math.sin(p),rad*math.cos(t)))
    fs.append((idx,idx+1,idx+2,idx+3))
  mesh('Panel batch '+str(variant),vs,fs,steel[variant],mech)
 # Recessed instrument dish faces forward, upper right. Layered concentric depression.
 dishCenter=Vector((.35,.38,.82));normal=dishCenter.normalized()
 for i in range(7):
  bpy.ops.mesh.primitive_torus_add(major_segments=80,minor_segments=8,major_radius=.27-i*.033,minor_radius=.008,location=dishCenter+normal*(.1-i*.007))
  o=bpy.context.object;o.name='Dish recessed contour %s'%i;o.rotation_euler=normal.to_track_quat('Z','Y').to_euler();o.parent=mech;o.data.materials.append(steel[2])
 ip=root('Ice_Planet_Root');sphere('Solid translucent water ice',1,ip,ice,128,96)
 # Exportable roughness texture: sparse fine fractures, no core or rocky coating.
 im=bpy.data.images.new('Ice fracture roughness',width=512,height=512)
 pixels=[]
 for y in range(512):
  for x in range(512):
   ridge=abs(math.sin(x*.065+math.sin(y*.04)*2.8)*math.sin(y*.074+math.sin(x*.024)*3))
   a=.62 if ridge<.015 else .14
   pixels.extend((a,a,a,1))
 im.pixels=pixels;im.filepath_raw=os.path.join(OUT,'ice-roughness.png');im.file_format='PNG';im.save();im.pack()
 shutil.copyfile(im.filepath_raw,os.path.join(PUBLIC,'ice-roughness.png'))
 node=ice.node_tree.nodes.new('ShaderNodeTexImage');node.image=im;im.colorspace_settings.name='Non-Color';ice.node_tree.links.new(node.outputs['Color'],ice.node_tree.nodes['Principled BSDF'].inputs['Roughness'])
 ring=root('Ringed_Planet_Root');b=sphere('Mineral surface',1,ring,rock,128,96)
 for v in b.data.vertices:v.co*=terrain(v.co)
 for i in range(14):
  inner=1.22+i*.057;outer=inner+.025+random.random()*.015;vs=[];fs=[]
  for k in range(256):
   a=k*2*math.pi/256
   for r in [inner,outer]:vs.append((r*math.cos(a),r*math.sin(a)*.38,r*math.sin(a)*.925))
  for k in range(256):j=2*k;nextj=2*((k+1)%256);fs.append((j,j+1,nextj+1,nextj))
  mesh('Dust ring %02d'%i,vs,fs,steel[i%5],ring)
 insta=root('Instagram_Beads_Root');positions=[]
 for layer in [-.055,.055]:
  for yi in range(-29,30):
   for xi in range(-29,30):
    x=xi*.036;y=yi*.036;r=math.hypot(max(abs(x)-.57,0),max(abs(y)-.57,0))
    if (.28<r<.43) or abs(math.hypot(x,y)-.47)<.062 or math.hypot(x-.52,y-.52)<.1:
     positions.append([x,y,layer])
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.019)
 unit=bpy.context.object;bv=[v.co.copy()for v in unit.data.vertices];bf=[tuple(p.vertices)for p in unit.data.polygons];bpy.data.objects.remove(unit,do_unlink=True)
 vs=[];fs=[]
 for pos in positions:
  idx=len(vs);vs.extend([tuple(v+Vector(pos))for v in bv]);fs.extend([tuple(idx+i for i in f)for f in bf])
 mesh('Static preview / bead sculpture',vs,fs,white,insta)
 with open(os.path.join(PUBLIC,'instagram-beads.json'),'w')as f:json.dump({'radius':.019,'positions':positions,'rotationRadiansPerSecond':.15},f)
 insta.rotation_euler=(0,0,0);insta.keyframe_insert(data_path='rotation_euler',frame=1)
 insta.rotation_euler=(0,2*math.pi,0);insta.keyframe_insert(data_path='rotation_euler',frame=241)
 if insta.animation_data and insta.animation_data.action:
  try:
   for fc in insta.animation_data.action.fcurves:
    for key in fc.keyframe_points:key.interpolation='LINEAR'
  except AttributeError:pass
 scene.frame_end=241;scene.frame_set(1)
 def children(r):return [r]+list(r.children_recursive)
 for r in roots:
  bpy.ops.object.select_all(action='DESELECT')
  for o in children(r):o.select_set(True)
  bpy.context.view_layer.objects.active=r
  name=r.name.replace('_Root','')
  if r==ip:
   for link in list(ice.node_tree.links):
    if link.from_node==node:ice.node_tree.links.remove(link)
  bpy.ops.export_scene.gltf(filepath=os.path.join(PUBLIC,name+'.glb'),export_format='GLB',use_selection=True,export_animations=True)
  if r==ip:ice.node_tree.links.new(node.outputs['Color'],ice.node_tree.nodes['Principled BSDF'].inputs['Roughness'])
  stats.append({'asset':name,'meshCount':len(r.children_recursive),'triangles':sum(len(o.data.polygons) for o in r.children_recursive if o.type=='MESH'),'bytes':os.path.getsize(os.path.join(PUBLIC,name+'.glb'))})
 # Save a review scene with every asset separate and original user file untouched.
 for i,r in enumerate(roots):r.location=(i*5,0,0)
 camdata=bpy.data.cameras.new('Review camera');cam=bpy.data.objects.new('Review camera',camdata);scene.collection.objects.link(cam);scene.camera=cam;camdata.type='ORTHO';camdata.ortho_scale=5
 for pos,power,size in [((-3,4,5),750,4),((3,1,3),450,3),((0,-3,2),200,2)]:
  d=bpy.data.lights.new('Studio','AREA');d.energy=power;d.shape='DISK';d.size=size;o=bpy.data.objects.new('Studio',d);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
 for i,r in enumerate(roots):
  for rr in roots:rr.hide_render=rr!=r
  for o in scene.objects:
   if o.type=='LIGHT':o.location.x+=i*5 if i==0 else 5
  cam.location=(i*5,0,7);cam.rotation_euler=(0,0,0)
  camdata.ortho_scale=5 if r==ring else 3.1
  scene.render.filepath=os.path.join(OUT,r.name.replace('_Root','')+'.png')
 for r in roots:r.hide_render=False
 bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'CYR3S_assets_v1.blend'),copy=True)
 with open(os.path.join(OUT,'manifest.json'),'w')as f:json.dump(stats,f,indent=2)
 print('CYR3S_ASSETS_COMPLETE',json.dumps(stats))
 
 for a in bpy.context.screen.areas:
  if a.type=='VIEW_3D':
   a.spaces.active.region_3d.view_distance=35
   a.spaces.active.region_3d.view_location=(15,0,0)
 
 with open(os.path.join(OUT,'complete.json'),'w') as f:json.dump({'scene':scene.name,'blend':os.path.join(OUT,'CYR3S_assets_v1.blend'),'assets':stats,'originalFilePreserved':True},f,indent=2)
except Exception:
 with open('C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\design\\blender-socket-20261001-225435\\error.txt', 'w') as f:f.write(traceback.format_exc())
 raise
