"""Cycles captures of the actual tread and the contact around the stones, without changing the saved master."""
import bpy, math
from mathutils import Vector
from pathlib import Path
d=bpy.data
s=bpy.context.scene
out=Path(__file__).resolve().parents[2]/'dist/master'
s.render.engine='CYCLES'
p=bpy.context.preferences.addons['cycles'].preferences
if any(g.type=='OPTIX' for g in p.get_devices_for_type('OPTIX')):
    p.compute_device_type='OPTIX'
    for g in p.devices:g.use=g.type=='OPTIX'
    s.cycles.device='GPU'
s.timeline_markers.clear()
s.cycles.samples=32;s.cycles.use_denoising=True
s.render.film_transparent=True
s.view_settings.view_transform='Raw';s.view_settings.look='None';s.view_settings.exposure=0.
s.render.image_settings.color_mode='RGBA';s.render.image_settings.color_depth='16'
s.render.resolution_percentage=100
cam=s.camera;cam.data.type='ORTHO';cam.data.dof.use_dof=False
def capture(name,x,v,width,n,m):
    cam.location=(-117+x*math.cos(.106)+v*math.sin(.106),19.05+x*math.sin(.106)-v*math.cos(.106),6)
    cam.rotation_euler=(0,0,.106)
    cam.data.ortho_scale=width
    s.render.resolution_x=n;s.render.resolution_y=m
    s.render.filepath=str(out/(name+'.png'));bpy.ops.render.render(write_still=True)
# Re-light for the deployed sun. Only diffuse terms go into this texture.
yaw,alt=map(math.radians,(160.914,47.878))
sun=next(o for o in s.objects if o.type=='LIGHT')
sun.rotation_euler=Vector((-math.sin(yaw)*math.cos(alt),math.cos(yaw)*math.cos(alt),-math.sin(alt))).to_track_quat('-Z','Y').to_euler()
sun.data.color=(1,.935,.835);sun.data.energy=5.6
for m in d.materials:
    if m.node_tree:
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED':n.inputs['Specular IOR Level'].default_value=0
for o in s.objects:
    if o.type=='MESH':
        o.hide_render=not o.name.startswith(('pontoon','Grip','Zhiyuan · water'))
        o.visible_camera=not o.name.startswith('Zhiyuan')
import sys
if '--contacts' not in sys.argv:capture('projection',-2.25,3.25,.5,512,512)
# Contact only. White means fully open, without baking solar shadows twice.
for o in s.objects:
    if o.type!='MESH' or not o.name.startswith(('shore · 01','quay · 02','quay · 03','Scattered leaves','pontoon','Grip','Zhiyuan · water')):continue
    o.hide_render=not o.name.startswith(('shore · 01','quay · 02','quay · 03','Scattered leaves'))
    o.visible_camera=not o.name.startswith('quay · 03')
    if o.hide_render or not o.visible_camera:continue
    nt=o.data.materials[0].node_tree
    output=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL')
    emit=nt.nodes.new('ShaderNodeEmission')
    if o.name.startswith('Scattered'):
        n=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
        c=nt.nodes.new('ShaderNodeMixRGB');c.blend_type='MULTIPLY';c.inputs[0].default_value=1;c.inputs[2].default_value=(2.5,2.5,2.5,1)
        nt.links.new(n.inputs['Base Color'].links[0].from_socket,c.inputs[1]);src=c.outputs[0]
    else:
        ao=nt.nodes.new('ShaderNodeAmbientOcclusion')
        ao.inputs['Distance'].default_value=.68;ao.samples=8;src=ao.outputs['AO']
    nt.links.new(src,emit.inputs['Color']);nt.links.new(emit.outputs[0],output.inputs[0])
s.cycles.device='CPU';s.cycles.samples=6;s.cycles.use_denoising=False
print('Rendering visibility',flush=True)
capture('occlusion',4.5,.05,36,1536,168)
