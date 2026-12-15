"""Run with Blender in background on Zhiyuan.blend. Leave the master untouched."""
import bpy
from pathlib import Path
from mathutils import Vector
from math import radians, sin, cos

scene = bpy.context.scene
output = Path(__file__).resolve().parents[2] / 'dist/review'
output.mkdir(parents=True, exist_ok=True)
devices = bpy.context.preferences.addons['cycles'].preferences
devices.compute_device_type = 'OPTIX'
devices.refresh_devices()
for device in devices.devices:
    device.use = device.type == 'OPTIX'
scene.cycles.device = 'GPU' if any(d.use for d in devices.devices) else 'CPU'
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.color_depth = '16'
scene.render.resolution_percentage = 100
camera = scene.camera
camera.data.type = 'ORTHO'
# Project only diffuse light onto horizontal surfaces. Runtime supplies the gloss.
for mat in bpy.data.materials:
    if mat.use_nodes:
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        if bsdf and not mat.name.startswith('Lake'):
            bsdf.inputs['Specular IOR Level'].default_value = 0
yaw, altitude = radians(160.914) - .106, radians(47.878)
sun = next(o for o in scene.objects if o.type == 'LIGHT' and o.data.type == 'SUN')
sun.rotation_euler = Vector((-sin(yaw)*cos(altitude),cos(yaw)*cos(altitude),-sin(altitude))).to_track_quat('-Z','Y').to_euler()
for o in scene.objects:
    if o.type == 'MESH':
        o.visible_camera = False
        if o.name.startswith(('Stone bollard','Gangway','Grip bar','End insert','Side insert')):
            o.hide_render = True

def capture(name, center, width, height, metres, prefixes):
    for o in scene.objects:
        if o.type == 'MESH':
            o.visible_camera = o.name.startswith(prefixes)
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    camera.data.ortho_scale = metres
    camera.location = (*center, 10)
    camera.rotation_euler = (0,0,0)
    scene.render.filepath = str(output/(name+'.png'))
    bpy.ops.render.render(write_still=True)

capture('relief',(-2.25,-3.25),512,512,.5,('Floating cube','Moulded grip'))
capture('quay',(4.5,3),2048,640,36,('Stone','Bed','Coping'))

