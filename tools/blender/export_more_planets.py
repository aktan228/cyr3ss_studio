"""Web copies of downloaded legacy planets. Never save the source blends."""
import bpy, math, numpy as np, json
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/models/intro'
TMP=ROOT/'.migration-backups/planet-export-maps'
TMP.mkdir(parents=True,exist_ok=True)
specs=[('ice_planet_blink','planet_blink_.png','blink_bump.png'),('planet_arnessk','planet_Arnessk.png','arnessk_bump.png'),('planet_commerce','planet_Commerce_One.p','commerce_one_bump_map')]
for name,colorname,heightname in specs:
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/f'assets/downloads/planets/{name}.blend'),use_scripts=False)
    obj=bpy.data.objects['Sphere']
    bpy.ops.object.select_all(action='DESELECT'); obj.hide_set(False); obj.select_set(True); bpy.context.view_layer.objects.active=obj
    # Old Blender Internal node trees have dependency cycles. Reconstruct PBR
    # from the author's packed color and height images, not those node trees.
    color=bpy.data.images[colorname].copy(); color.scale(2048,1024)
    color.filepath_raw=str(TMP/f'{name}.jpg'); color.file_format='JPEG'; color.save()
    color=bpy.data.images.load(color.filepath_raw,check_existing=False)
    height=bpy.data.images[heightname];height.scale(1024,512)
    data=np.empty(1024*512*4,dtype=np.float32);height.pixels.foreach_get(data)
    h=data.reshape(512,1024,4)[:,:,0]
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*4;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*4
    n=np.stack((-dx,-dy,np.ones_like(h)),axis=-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
    pixels=np.ones((512,1024,4),dtype=np.float32);pixels[:,:,:3]=n*.5+.5
    normal=bpy.data.images.new(name+'_normal',width=1024,height=512);normal.colorspace_settings.name='Non-Color';normal.pixels.foreach_set(pixels.ravel());normal.pack()
    mat=bpy.data.materials.new('MAT_'+name);mat.use_nodes=True
    bsdf=mat.node_tree.nodes.get('Principled BSDF');bsdf.inputs['Roughness'].default_value=.86
    tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=color;mat.node_tree.links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
    tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=normal
    nm=mat.node_tree.nodes.new('ShaderNodeNormalMap');nm.inputs['Strength'].default_value=.5
    mat.node_tree.links.new(tex.outputs['Color'],nm.inputs['Color']);mat.node_tree.links.new(nm.outputs['Normal'],bsdf.inputs['Normal'])
    obj.data.materials.clear();obj.data.materials.append(mat)
    obj.modifiers.clear()
    low=Vector(tuple(min(v.co[i] for v in obj.data.vertices) for i in range(3)))
    high=Vector(tuple(max(v.co[i] for v in obj.data.vertices) for i in range(3)))
    center=(low+high)*.5;radius=max((v.co-center).length for v in obj.data.vertices)
    for v in obj.data.vertices:v.co=(v.co-center)/radius
    obj.location=(0,0,0);obj.rotation_euler=(0,0,0);obj.scale=(1,1,1)
    for uv in list(obj.data.uv_layers):obj.data.uv_layers.remove(uv)
    uv=obj.data.uv_layers.new(name='UVMap')
    for face in obj.data.polygons:
        values=[]
        for li in face.loop_indices:
            v=obj.data.vertices[obj.data.loops[li].vertex_index].co.normalized()
            values.append((li,math.atan2(v.y,v.x)/(2*math.pi)+.5,math.asin(max(-1,min(1,v.z)))/math.pi+.5))
        seam=max(v[1] for v in values)-min(v[1] for v in values)>.5
        for li,u,v in values:uv.data[li].uv=(u+(1 if seam and u<.5 else 0),v)
        face.use_smooth=True
    tris=sum(len(p.vertices)-2 for p in obj.data.polygons)
    assert tris<=8000 and len(obj.data.materials)==1 and obj.data.uv_layers
    obj.name=name
    path=OUT/(name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_image_format='AUTO')
    print('PLANET_EXPORT',json.dumps({'name':name,'triangles':tris,'bytes':path.stat().st_size}),flush=True)
