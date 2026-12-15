"""Project static sunlight and skylight onto the actual water mesh in Transport.blend."""
import bpy
import numpy as np
from pathlib import Path
scene=bpy.context.scene
work=Path(__file__).resolve().parents[2]/'dist/lake'
prefs=bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type=kind
        prefs.refresh_devices()
        for dev in prefs.devices:dev.use=dev.type==kind
        if any(dev.use for dev in prefs.devices):
            scene.cycles.device='GPU'
            break
    except TypeError:pass
o=bpy.data.objects['Water bounce proxy']
bpy.ops.object.select_all(action='DESELECT')
o.select_set(True)
bpy.context.view_layer.objects.active=o
uv=o.data.uv_layers.new(name='Water')
for face in o.data.polygons:
    if face.normal.z<0:face.flip()
    for loop in face.loop_indices:
        p=o.data.vertices[o.data.loops[loop].vertex_index].co
        uv.data[loop].uv=((p.x+417)/600,(150-p.y)/300)
o.data.update()
image=bpy.data.images.new('Water irradiance',1024,512,float_buffer=True,alpha=True)
image.colorspace_settings.name='Non-Color'
for mat in o.data.materials:
    nodes=mat.node_tree.nodes
    target=nodes.new('ShaderNodeTexImage')
    target.image=image
    nodes.active=target
scene.render.bake.margin=5
scene.cycles.samples=32
data=np.empty(1024*512*4,'f')
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
image.pixels.foreach_get(data)
sky=data.reshape(512,1024,4).copy()
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=0
sun=next(o.data for o in scene.objects if o.type=='LIGHT' and o.data.type=='SUN')
strength=sun.node_tree.nodes.get('Emission').inputs['Strength']
sun.node_tree.links.remove(strength.links[0])
strength.default_value=1
sun.energy=np.pi
sun.color=(1,1,1)
sun.angle=.042
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT'})
image.pixels.foreach_get(data)
direct=data.reshape(512,1024,4)[:,:,0]
fields=np.stack([sky[:,:,1]/.353, direct/.7417,sky[:,:,3]],axis=2)
np.save(work/'waterlight.npy',fields)
print('Water lighting',np.percentile(fields[fields[:,:,2]>.5],(5,50,95),axis=0))
