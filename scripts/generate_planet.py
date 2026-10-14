import bpy
import math
import os

# 1. Clean existing scene
bpy.ops.wm.read_factory_settings(use_empty=True)

# Helper: Create Material
def create_pbr_material(name, color, metallic=0.0, roughness=0.5, emissive=(0,0,0,1), emissive_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs['Base Color'].default_value = color
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness
        bsdf.inputs['Emission Color'].default_value = emissive
        bsdf.inputs['Emission Strength'].default_value = emissive_strength
    return mat

# Materials
mat_obsidian = create_pbr_material("Mat_Obsidian", (0.04, 0.06, 0.09, 1), metallic=0.88, roughness=0.25)
mat_core = create_pbr_material("Mat_Core", (0.0, 0.45, 1.0, 1), emissive=(0.0, 0.6, 1.0, 1), emissive_strength=1.5)

# 2. Inner Glowing Core (compact, contained inside plates)
bpy.ops.mesh.primitive_uv_sphere_add(radius=1.2, location=(0, 0, 0), segments=32, ring_count=24)
core = bpy.context.active_object
core.name = "Planet_Core"
core.data.materials.append(mat_core)
bpy.ops.object.shade_smooth()

# 3. Create Fractured Tectonic Plates
plate_count = 14
radius = 1.65

for i in range(plate_count):
    phi = math.acos(1 - 2 * (i + 0.5) / plate_count)
    theta = math.pi * (1 + 5**0.5) * (i + 0.5)
    
    x = radius * math.sin(phi) * math.cos(theta)
    y = radius * math.sin(phi) * math.sin(theta)
    z = radius * math.cos(phi)
    
    bpy.ops.mesh.primitive_circle_add(vertices=6, radius=0.62, location=(x, y, z))
    plate = bpy.context.active_object
    plate.name = f"Plate_{i+1:02d}"
    
    # Orient towards normal from center
    direction = plate.location.normalized()
    rot_quat = direction.to_track_quat('Z', 'Y')
    plate.rotation_euler = rot_quat.to_euler()
    
    # Fill face and project onto spherical surface
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.fill()
    bpy.ops.mesh.subdivide(number_cuts=2)
    bpy.ops.object.mode_set(mode='OBJECT')
    
    # Project vertices onto sphere
    for v in plate.data.vertices:
        world_coord = plate.matrix_world @ v.co
        spherical_coord = world_coord.normalized() * radius
        v.co = plate.matrix_world.inverted() @ spherical_coord
    
    # Solidify modifier for stone thickness
    sol = plate.modifiers.new(name="Solidify", type='SOLIDIFY')
    sol.thickness = 0.12
    sol.offset = -1
    
    # Bevel modifier for specular edge catch
    bev = plate.modifiers.new(name="Bevel", type='BEVEL')
    bev.width = 0.02
    bev.segments = 2
    
    plate.data.materials.append(mat_obsidian)
    bpy.ops.object.shade_smooth()
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='MEDIAN')

# Export to GLB
output_dir = r"c:\Users\Cyr3ss\Desktop\Projects\Cyr3s-studio\our version\public\models"
os.makedirs(output_dir, exist_ok=True)
output_path = os.path.join(output_dir, "planet_cyr3s.glb")

bpy.ops.export_scene.gltf(
    filepath=output_path,
    export_format='GLB',
    export_apply=True
)

print(f"SUCCESS: Exported clean planet to {output_path}")
