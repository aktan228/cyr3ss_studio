"""Export the three persistent route fragments from the existing C3 GLB."""
import bpy, math, json, sys, argparse
import numpy as np
from pathlib import Path
from mathutils import Euler, Matrix, Vector

parser=argparse.ArgumentParser()
parser.add_argument('--source',type=Path,required=True)
parser.add_argument('--output',type=Path,required=True)
parser.add_argument('--mobile',action='store_true')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
args.output.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.source))
planet=bpy.data.objects['Imported_Planet']
bpy.ops.object.select_all(action='DESELECT');planet.select_set(True);bpy.context.view_layer.objects.active=planet
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=0.000001);bpy.ops.object.mode_set(mode='OBJECT')
sub=planet.modifiers.new('Fracture sampling','SUBSURF');sub.subdivision_type='SIMPLE';sub.levels=1
bpy.ops.object.modifier_apply(modifier=sub.name)
mesh=planet.data
mesh.calc_loop_triangles()
coords=np.array([v.co[:] for v in mesh.vertices],dtype=np.float64)
radius=float(np.linalg.norm(coords,axis=1).mean())
triangles=np.array([t.vertices[:] for t in mesh.loop_triangles],dtype=np.int32)
uv_data=mesh.uv_layers.active.data
uv=np.array([[uv_data[i].uv[:] for i in t.loops] for t in mesh.loop_triangles],dtype=np.float32)
# Define the cut in the established HOME view, then work on the actual
# exterior triangles. Low-frequency variation gives the contour broken edges.
source_camera = Vector((-0.22156131, 0.46563625, -3.79563856))
source_up = Vector((-0.60443091, 0.78721559, 0.12229037))
back = source_camera.normalized()
right = source_up.cross(back).normalized()
up = back.cross(right)
source_basis = Matrix((right, up, back)).transposed()
gltf_to_blender = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
home_camera = Euler((-0.12, 2.15, 0), 'YXZ').to_matrix()
home_to_mesh = gltf_to_blender @ source_basis @ home_camera
points = coords[triangles].mean(axis=1) @ np.array(home_to_mesh) / radius
x, y, z = points.T

cap_rim = (y + 0.20*x - 0.18*z
           + 0.045*np.sin(12*x + 7*z) + 0.028*np.sin(21*z - 8*x))
sector_rim = (x - 0.34*y + 0.30*z
              + 0.06*np.sin(11*y + 8*z) + 0.024*np.sin(23*z + 5*y))
plates = np.where(cap_rim > 0.24, 0, np.where(sector_rim < 0.20, 1, 2))
# The heroes are local patches in the near hemisphere. The remaining crust
# stays behind until the flash scatters it with the existing dust effect.
rim = z + 0.10*x + 0.07*y + 0.054*np.sin(12*x - 9*y) + 0.028*np.sin(23*y + 8*x)
labels = np.where(rim > 0.19, plates, 3)
shares = np.bincount(labels, minlength=4) / len(labels)
count = 3
wall_steps = 5 if args.mobile else 9
print('PARTITION', shares.tolist(), len(triangles), 'surface triangles', flush=True)

radial = coords / np.linalg.norm(coords, axis=1)[:, None]
nx, ny, nz = radial.T
# Depth follows the curvature of the outer surface, with uneven layers.
# A shared depth field also keeps the facing edges matched at rest.
crust_thickness = radius * (0.30 + 0.045*np.sin(9*nx + 8*ny)
                           + 0.033*np.cos(13*nz - 7*ny) + 0.019*np.sin(27*nx + 14*nz))
crust_bottom = coords - radial * crust_thickness[:, None]
front = np.array(home_to_mesh @ Vector((0, 0, 1)))
# Extrude the inner rock along a shared, gently fanned direction. A purely
# radial contraction funnels every bottom into a thin wedge near the core.
depth_direction = radial * .37 + front * .63
depth_direction /= np.linalg.norm(depth_direction, axis=1)[:, None]

# Off-center masses under each crust patch. Separate width and height
# give each protrusion a distinct silhouette when the shard turns.
interior_masses = (
 ((.01, -.25, .77, .61, .62), (-.37, -.17, .33, .34, .43), (.41, -.20, .30, .31, .46)),
 ((-.25, -.04, .59, .77, .59), (-.32, .37, .37, .38, .41), (-.18, -.40, .35, .38, .52)),
 ((.21, -.14, .65, .74, .62), (.35, .32, .35, .37, .47), (-.18, -.32, .43, .45, .48)),
)

def interior_depth(local, label):
 u, v = local.T
 depth = np.zeros(len(u))
 for x, y, width, length, height in interior_masses[label]:
  du = (u - x) / width
  dv = (v - y) / length
  # A slanted, slightly squared footprint produces broken shoulders.
  metric = (np.abs(du + .21*dv)**2.7 + np.abs(dv)**2.7)**(1/2.7)
  shoulder = np.maximum(0, 1 - metric**2)
  depth = np.maximum(depth, height * shoulder)
 relief = .92 + .15*np.sin(17*u + 13*v + label) + .10*np.cos(30*u - 23*v)
 return radius * np.minimum(.61, depth * relief)

def broken_wall_point(idx, bottom, t):
 n=radial[idx]
 x,y,z=n
 waves=np.array([
  math.sin(y*9+z*5+t*13)+0.35*math.sin(z*23-x*15-t*19),
  math.sin(z*8-x*6+t*11)+0.35*math.sin(x*21+y*17+t*23),
  math.sin(x*10+y*4-t*12)+0.35*math.sin(y*25-z*16-t*17),
 ])
 tangent=waves-n*np.dot(waves,n)
 return coords[idx]*(1-t)+bottom*t+tangent*(0.040*math.sin(math.pi*t)*(1-0.54*t))

verts, faces, face_uv, face_normals, material_indices = [], [], [], [], []
attributes = {name: [] for name in (
 '_FRACTURE_CENTER', '_FRACTURE_AXIS', '_FRACTURE_PARAMS',
 '_FRACTURE_VIEW', '_FRACTURE_UP', '_FRACTURE_SIGN',
)}
report = []

def gltf_vector(v):
 x, y, z = v
 return [float(x), float(z), -float(y)]

def add_vertex(position, data):
 index = len(verts)
 verts.append(position.tolist())
 for key, value in data.items():
  attributes[key].append(value)
 return index

def add_face(indices, uvs, normals, material):
 faces.append(indices)
 face_uv.extend(uvs)
 face_normals.extend(normals)
 material_indices.append(material)

home_up = np.array(home_to_mesh @ Vector((0, 1, 0)))
for label in range(count):
 selected = np.flatnonzero(labels == label)
 ids = np.unique(triangles[selected])
 midpoints = (coords[ids] + crust_bottom[ids]) / 2
 center = midpoints.mean(axis=0)
 outer_direction = center / np.linalg.norm(center)
 axis = np.array([math.sin(label*13.7+1), math.cos(label*8.1), math.sin(label*4.3-2)])
 axis /= np.linalg.norm(axis)

 # See the raised crown and one layered edge on arrival. Carry the same
 # upright frame into flight so the markings land right side up.
 right = np.cross(home_up, outer_direction)
 right /= np.linalg.norm(right)
 up = np.cross(outer_direction, right)
 view = outer_direction + [0.51, -1.55, 1.23][label]*right + [-4.15, -0.47, -1.27][label]*up
 view /= np.linalg.norm(view)
 sign_direction = outer_direction + .22 * view
 sign_surface = coords[ids[np.argmax(radial[ids] @ sign_direction)]]
 data = {
  '_FRACTURE_CENTER': gltf_vector(center),
  '_FRACTURE_AXIS': gltf_vector(axis),
  '_FRACTURE_PARAMS': [0, 0, label],
  '_FRACTURE_VIEW': gltf_vector(view),
  '_FRACTURE_UP': gltf_vector(up),
  '_FRACTURE_SIGN': gltf_vector(sign_surface + radius * .18 * view),
 }

 outer, inner = {}, {}
 local = (coords[ids] - center) @ np.column_stack((right, up)) / radius
 extra_depth = interior_depth(local, label)
 inner_coords = coords.copy()
 total_depth = crust_thickness[ids] + extra_depth
 local_direction = depth_direction[ids]
 if label == 0:
  # The broad cap sheds rock directly beneath its crown. The deeper lobes
  # follow the cap's own axis, so they extend below the broken lip.
  local_direction = .31 * radial[ids] + .69 * outer_direction
  local_direction /= np.linalg.norm(local_direction, axis=1)[:, None]
 inner_coords[ids] -= local_direction * total_depth[:, None]
 # Smooth the larger rock masses using their displaced geometry normals.
 # The wall uses its own face normals to keep the broken edge sharp.
 inner_normals = np.zeros_like(coords)
 inner_triangles = triangles[selected, ::-1]
 corners = inner_coords[inner_triangles]
 face_normals_inner = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
 for slot in range(3):
  np.add.at(inner_normals, inner_triangles[:, slot], face_normals_inner)
 inner_normals[ids] /= np.linalg.norm(inner_normals[ids], axis=1)[:, None]
 for idx in ids:
  outer[idx] = add_vertex(coords[idx], data)
  inner[idx] = add_vertex(inner_coords[idx], data)

 boundaries = {}
 for i in selected:
  tri = triangles[i]
  normals = [radial[k].tolist() for k in tri]
  add_face([outer[k] for k in tri], uv[i].tolist(), normals, 0)
  add_face([inner[k] for k in tri[::-1]], uv[i][::-1].tolist(), inner_normals[tri[::-1]].tolist(), 1)
  for a, b in zip(tri, np.roll(tri, -1)):
   edge = (min(a, b), max(a, b))
   if edge in boundaries:
    boundaries.pop(edge)
   else:
    boundaries[edge] = (a, b)

 # A single directed contour excludes islands, holes and pinched edges.
 next_edge = dict(boundaries.values())
 assert len(next_edge) == len(boundaries), f'Pinched boundary in plate {label}'
 vertex = start = next(iter(next_edge))
 for _ in boundaries:
  vertex = next_edge.pop(vertex)
 assert vertex == start and not next_edge, f'Plate {label} must have a single boundary'

 walls = {}
 for idx in {vertex for edge in boundaries.values() for vertex in edge}:
  walls[idx] = [outer[idx]]
  for step in range(1, wall_steps):
   position = broken_wall_point(idx, inner_coords[idx], step / wall_steps)
   walls[idx].append(add_vertex(position, data))
  walls[idx].append(inner[idx])
 for a, b in boundaries.values():
  for step in range(wall_steps):
   oa, ia = walls[a][step:step+2]
   ob, ib = walls[b][step:step+2]
   normal = (Vector(verts[oa]) - Vector(verts[ob])).cross(Vector(verts[ia]) - Vector(verts[ob])).normalized()
   row = step / wall_steps
   next_row = (step + 1) / wall_steps
   add_face([ob, oa, ia, ib], [(0, row), (1, row), (1, next_row), (0, next_row)], [list(normal)]*4, 1)

 used = [vertex for column in walls.values() for vertex in column] + list(outer.values()) + list(inner.values())
 part_radius = max(float(np.linalg.norm(np.array(verts[index]) - center)) for index in used)
 thickness = crust_thickness[ids] + extra_depth
 report.append({'id': label, 'surfaceTriangles': len(selected), 'boundaryEdges': len(boundaries),
                'center': center.tolist(), 'radius': part_radius, 'view': view.tolist(),
                'thicknessRange': [float(thickness.min()), float(thickness.max())],
                'interiorRelief': float(extra_depth.max()),
                'meanInteriorRelief': float(extra_depth.mean()),
                'glyph': ['', 'C', '3'][label], 'signAnchor': data['_FRACTURE_SIGN']})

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
# Keep only the exterior triangles of the material that turns to dust.
# This complements the three plates and recreates the entire source surface.
remainder = np.flatnonzero(labels == 3)
rest_vertices = {}
rest_data = {key: [0, 0, 0] for key in attributes}
for idx in np.unique(triangles[remainder]):
 rest_vertices[idx] = add_vertex(coords[idx], rest_data)
for i in remainder:
 tri = triangles[i]
 add_face([rest_vertices[k] for k in tri], uv[i].tolist(), [radial[k].tolist() for k in tri], 2)

result = bpy.data.meshes.new('C3_Closed_Crust_Plates')
result.from_pydata(verts, [], faces)
result.update()
layer=result.uv_layers.new(name='UVMap')
for loop,value in zip(layer.data,face_uv):loop.uv=value
for name,values in attributes.items():
 attr=result.attributes.new(name=name,type='FLOAT_VECTOR',domain='POINT')
 attr.data.foreach_set('vector',np.array(values,dtype=np.float32).ravel())
for name in ['Fracture_Outer_Surface', 'Fracture_Rock_Interior', 'Fracture_Remainder']:
 mat=bpy.data.materials.new(name);mat.diffuse_color=(0.3,0.3,0.3,1);result.materials.append(mat)
for face,mat in zip(result.polygons,material_indices):face.material_index=mat;face.use_smooth=True
result.normals_split_custom_set(face_normals)
obj=bpy.data.objects.new('C3_Persistent_Route_Fragments',result);bpy.context.collection.objects.link(obj)
obj.matrix_world=planet.matrix_world.copy()
bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
bpy.ops.export_scene.gltf(filepath=str(args.output/('planet-route-shards-mobile.glb' if args.mobile else 'planet-route-shards.glb')),export_format='GLB',use_selection=True,
 export_animations=False,export_cameras=False,export_lights=False,export_attributes=True)
metadata={
 'shards':count,
 'sourceSurfaceTriangles':len(triangles),
 'remainderTriangles':len(remainder),
 'vertices':len(verts),
 'radius':radius,
 'surfaceShares':shares.tolist(),
 'shapeNames':['broad curved crust plate', 'diagonal angular crust plate', 'compact thick crust plate'],
 'irregularMatchingCuts':True,
 'wallReliefAmplitude':0.040,
 'closedManifold':True,
 'minVolume':float(volumes.min()),
 'volumes':volumes.tolist(),
 'wallSubdivisions':wall_steps,
 'parts':report,
}
(args.output/('planet-route-shards-mobile.json' if args.mobile else 'planet-route-shards.json')).write_text(json.dumps(metadata,indent=2),encoding='utf-8')
print('FRACTURES_COMPLETE',json.dumps({k:v for k,v in metadata.items() if k!='parts'}),flush=True)
