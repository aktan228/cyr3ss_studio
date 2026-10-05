import traceback
try:
 OUT='C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\design\\mechanical-v2-20261001-235616'
 PUBLIC='C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\public\\models\\mechanical-v2-20261001-235616'
 """Socket bpy payload: original industrial sphere without a weapon dish."""
 import bpy, math, random, json, os
 from mathutils import Vector, Quaternion
 random.seed(821)
 scene=bpy.data.scenes.new('CYR3S / Mechanical planet V2 — no dish')
 bpy.context.window.scene=scene
 scene.render.engine='CYCLES';scene.cycles.samples=48
 scene.render.resolution_x=1100;scene.render.resolution_y=1100;scene.render.resolution_percentage=100
 scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='AgX'
 def progress(s):
  with open(os.path.join(OUT,'progress.txt'),'w')as f:f.write(s)
 def material(name,color,metal=.65,rough=.48,emission=0):
  m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
  p.inputs['Base Color'].default_value=(*color,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
  if emission:p.inputs['Emission Color'].default_value=(*color,1);p.inputs['Emission Strength'].default_value=emission
  return m
 mats=[material('M2 titanium '+str(i),(.09+i*.023,.105+i*.025,.12+i*.028),.62,.43+i*.025) for i in range(6)]
 mats += [material('M2 shadow channels',(.013,.018,.026),.45,.58),material('M2 blue signal',(.04,.28,.8),.2,.35,2),material('M2 white windows',(.65,.78,.9),.15,.4,1.2)]
 root=bpy.data.objects.new('Mechanical_Planet_V2_Root',None);scene.collection.objects.link(root)
 batches=[([],[]) for _ in mats]
 panels=0;modules=0
 def point(lat,lon,r):return (r*math.cos(lat)*math.cos(lon),r*math.sin(lat),r*math.cos(lat)*math.sin(lon))
 def patch(a,b,c,d,r,depth,mi):
  # Curved thick armour plate, not a flat decal; outward-wound surface and walls.
  vs,fs=batches[mi];start=len(vs);steps=2
  for radius in (r-depth,r):
   for j in range(steps+1):
    for i in range(steps+1):vs.append(point(a+(b-a)*j/steps,c+(d-c)*i/steps,radius))
  for j in range(2):
   for i in range(2):
    q=start+j*3+i;fs.append((q+9,q+12,q+13,q+10));fs.append((q,q+1,q+4,q+3))
  for i in range(2):
   q=start+i;fs.append((q,q+9,q+10,q+1))
   q=start+6+i;fs.append((q,q+1,q+10,q+9))
  for j in range(2):
   q=start+j*3;fs.append((q,q+3,q+12,q+9))
   q=start+j*3+2;fs.append((q,q+9,q+12,q+3))
 def box(lat,lon,r,w,h,depth,mi):
  vs,fs=batches[mi];k=len(vs)
  n=Vector(point(lat,lon,1));u=Vector((-math.sin(lon),0,math.cos(lon)));v=n.cross(u)
  center=n*r
  for z in (0,depth):
   for x,y in ((-1,-1),(1,-1),(1,1),(-1,1)):vs.append(tuple(center+u*(x*w/2)+v*(y*h/2)+n*z))
  fs.extend(tuple(k+i for i in face)for face in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
 progress('Building thousands of armour panels and mechanical modules')
 bpy.ops.mesh.primitive_uv_sphere_add(segments=128,ring_count=80,radius=.965)
 core=bpy.context.object;core.name='M2 recessed continuous hull';core.parent=root;core.data.materials.append(mats[6])
 for p in core.data.polygons:p.use_smooth=True
 lat=-math.pi/2+.014;row=0
 while lat<math.pi/2-.018:
  height=random.uniform(.025,.047);upper=min(lat+height,math.pi/2-.006);mid=(lat+upper)/2
  if lat<.029 and upper>-.029:
   lat=upper;row+=1;continue
  sectors=max(12,int(180*math.cos(mid)));unit=2*math.pi/sectors;lon=(row%3)*unit*.31
  end=lon+2*math.pi
  while lon<end-1e-5:
   width=unit*random.choice([1,1,1,2,2,3]);right=min(lon+width,end)
   radius=.994+random.uniform(-.003,.006)
   mi=random.choices(range(6),weights=[1,2,4,4,2,1])[0]
   patch(lat+.0014,upper-.0014,lon+.0015,right-.0015,radius,.015,mi);panels+=1
   # Different densities create districts rather than identical chessboard tiles.
   density=.5+.5*math.sin(lon*7+mid*17)**2
   for q in range(random.randint(1,5)):
    la=random.uniform(lat+.003,upper-.003);lo=random.uniform(lon+.004,max(lon+.004,right-.004))
    w=min(random.uniform(.003,.018),(right-lon)*math.cos(mid)*.3);h=min(random.uniform(.002,.008),height*.22)
    if random.random()<density:
     box(la,lo,radius+.0004,w,h,random.uniform(.001,.006),random.choice([0,1,2,3,4,6]));modules+=1
   if random.random()<.17:
    # Parallel radiator fins, strongly smaller than the armour plates.
    lo=(lon+right)/2
    for q in range(4):box(mid+(q-1.5)*.003,lo,radius+.001,min(.018,width*math.cos(mid)*.5),.0012,.002,6);modules+=1
   if random.random()<.12:
    box(mid,(lon+right)/2,radius+.002,.0025,.0012,.0007,7 if random.random()<.25 else 8)
   lon=right
  lat=upper;row+=1
 # A deep equatorial maintenance channel with ribs, conduits and crossing bridges.
 for k in range(360):
  lon=k*math.tau/360
  for edge in (-.034,.034):patch(edge-.002,edge+.002,lon+.001,lon+math.tau/360-.001,1.001,.014,3)
  box(0,lon,.971,.003,.04,.006,2)
  for la in (-.017,.017):box(la,lon,.975,.014,.004,.003,1)
  if k%30==0:box(0,lon,.992,.012,.076,.01,4)
  if k%13==0:box(.008,lon,.979,.007,.0015,.001,8)
 progress('Combining export meshes')
 for i,(verts,faces) in enumerate(batches):
  if not faces:continue
  me=bpy.data.meshes.new('M2 geometry '+str(i));me.from_pydata(verts,[],faces);me.update()
  obj=bpy.data.objects.new('M2 '+mats[i].name,me);scene.collection.objects.link(obj);obj.parent=root;me.materials.append(mats[i])
 root.rotation_euler=(.13,.28,-.13)
 world=bpy.data.worlds.new('M2 black space');world.use_nodes=True;scene.world=world
 world.node_tree.nodes.get('Background').inputs[0].default_value=(0,0,0,1)
 for name,pos,power,size,color in [('M2 key',(-3,4,4),1600,3,(.84,.91,1)),('M2 fill',(3,-1,4),500,4,(.55,.68,.9)),('M2 rim',(2,1,-3),600,2,(.10,.30,1))]:
  d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;d.color=color
  o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
 cd=bpy.data.cameras.new('M2 review camera');cam=bpy.data.objects.new('M2 review camera',cd);scene.collection.objects.link(cam);scene.camera=cam;cd.type='ORTHO';cd.ortho_scale=2.38;cam.location=(0,0,6)
 progress('Rendering mechanical planet')
 scene.render.filepath=os.path.join(OUT,'mechanical-planet-v2.png');bpy.ops.render.render(write_still=True)
 progress('Exporting isolated mechanical GLB')
 bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
 for o in root.children_recursive:o.select_set(True)
 bpy.context.view_layer.objects.active=root
 glb=os.path.join(PUBLIC,'Mechanical_Planet_V2.glb')
 bpy.ops.export_scene.gltf(filepath=glb,export_format='GLB',use_selection=True,use_active_scene=True,export_animations=False)
 triangles=0
 for o in root.children_recursive:
  if o.type=='MESH':o.data.calc_loop_triangles();triangles+=len(o.data.loop_triangles)
 # A separate overview keeps all current worlds visible in the working viewport.
 gallery=bpy.data.scenes.new('CYR3S / All current assets');gallery.world=world
 sources=[bpy.data.objects.get('Home_Planet_Ridges_V3_Root.003'),root,bpy.data.objects.get('Ice_Planet_V2_Root.001'),bpy.data.objects.get('Ringed_Planet_V2_Root.001'),bpy.data.objects.get('Instagram_Beads_Root')]
 positions=[(-5,1.8,0),(-1.7,1.8,0),(1.6,1.8,0),(5.3,1.8,0),(0,-2,0)]
 for src,pos in zip(sources,positions):
  if src is None:raise RuntimeError('An expected existing asset is missing; originals have not been altered')
  mapping={}
  for old in [src]+list(src.children_recursive):
   new=old.copy();new.animation_data_clear();new.hide_viewport=False;new.hide_render=False;gallery.collection.objects.link(new);mapping[old]=new
  for old,new in mapping.items():new.parent=mapping.get(old.parent)
  mapping[src].location=pos
  mapping[src].name=src.name+' / overview'
 bpy.context.window.scene=gallery
 for area in bpy.context.screen.areas:
  if area.type=='VIEW_3D':
   space=area.spaces.active;space.region_3d.view_location=(0,.8,0);space.region_3d.view_distance=15;space.region_3d.view_rotation=Quaternion((1,0,0,0));space.region_3d.view_perspective='ORTHO';space.shading.type='MATERIAL';space.shading.use_scene_world=False
 blend=os.path.join(OUT,'CYR3S_mechanical_v2_all_assets.blend');bpy.ops.wm.save_as_mainfile(filepath=blend,copy=True)
 with open(os.path.join(OUT,'complete.json'),'w')as f:json.dump({'scene':scene.name,'overview':gallery.name,'blend':blend,'glb':glb,'panels':panels,'modules':modules,'triangles':triangles,'meshes':len(root.children_recursive),'weaponDish':False,'unchangedOtherAssets':True},f,indent=2)
 progress('Complete')
except Exception:
 with open('C:\\Users\\lulu\\Documents\\Projects\\cyr3s\\design\\mechanical-v2-20261001-235616\\error.txt',"w")as f:f.write(traceback.format_exc())
 raise
