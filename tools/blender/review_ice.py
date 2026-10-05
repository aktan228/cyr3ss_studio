import bpy,os
BASE=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT=os.path.join(BASE,'design','blender-assets-v1')
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT,'CYR3S_assets_v1.blend'))
s=bpy.context.scene;r=bpy.data.objects['Ice_Planet_Root'];cx=r.location.x
for o in s.objects:
 if o.type=='MESH':o.hide_render=o not in r.children_recursive
lights=[o for o in s.objects if o.type=='LIGHT']
for o,p in zip(lights,[(-3,4,5),(3,1,3),(0,-3,2)]):o.location=(cx+p[0],p[1],p[2])
nt=s.world.node_tree;nt.nodes.clear()
ambient=nt.nodes.new('ShaderNodeBackground');ambient.inputs[0].default_value=(.2,.25,.32,1);ambient.inputs[1].default_value=.6
black=nt.nodes.new('ShaderNodeBackground');black.inputs[0].default_value=(0,0,0,1)
lp=nt.nodes.new('ShaderNodeLightPath');mix=nt.nodes.new('ShaderNodeMixShader');out=nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(lp.outputs['Is Camera Ray'],mix.inputs[0]);nt.links.new(ambient.outputs[0],mix.inputs[1]);nt.links.new(black.outputs[0],mix.inputs[2]);nt.links.new(mix.outputs[0],out.inputs[0])
s.camera.location=(cx,0,7);s.camera.rotation_euler=(0,0,0);s.camera.data.ortho_scale=3.1
s.render.filepath=os.path.join(OUT,'Ice_Planet.png');bpy.ops.render.render(write_still=True)
for o in s.objects:o.hide_render=False
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'CYR3S_assets_v1.blend'))
