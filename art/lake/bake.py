"""Blender background script for sky visibility and diffuse bounce at the lake."""
import bpy
import numpy as np
from pathlib import Path
from mathutils import Vector
from math import radians, sin, cos
root=Path(__file__).resolve().parents[2]
work=root/'dist/lake'
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=32
s.cycles.max_bounces=4
s.cycles.diffuse_bounces=3
s.cycles.use_adaptive_sampling=True
s.cycles.adaptive_threshold=.035
prefs=bpy.context.preferences.addons['cycles'].preferences
for device_type in ['OPTIX','CUDA']:
    try:
        prefs.compute_device_type=device_type
        prefs.refresh_devices()
        for d in prefs.devices:d.use=d.type==device_type
        if any(d.use for d in prefs.devices):
            s.cycles.device='GPU'
            break
    except TypeError:pass
print('Rendering on',s.cycles.device,flush=True)
s.world=bpy.data.worlds.new('Skylight')
s.world.use_nodes=True
bg=s.world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value=(.55,.72,1,1)
bg.inputs['Strength'].default_value=.49
bpy.ops.object.light_add(type='SUN',location=(0,0,100))
sun=bpy.context.object
sun.data.energy=4.4
sun.data.color=(1,.93,.81)
sun.data.angle=.027
yaw,alt=radians(160.914),radians(47.878)
sun.rotation_euler=Vector((-sin(yaw)*cos(alt),cos(yaw)*cos(alt),-sin(alt))).to_track_quat('-Z','Y').to_euler()
# Camera-independent indirect sun. Direct sunlight and its visibility are evaluated at runtime.
sun.data.use_nodes=True
nodes=sun.data.node_tree.nodes
path=nodes.new('ShaderNodeLightPath')
bounce=nodes.new('ShaderNodeMath')
bounce.operation='GREATER_THAN'
bounce.inputs[1].default_value=.5
links=sun.data.node_tree.links
links.new(path.outputs['Diffuse Depth'],bounce.inputs[0])
links.new(bounce.outputs[0],nodes.get('Emission').inputs['Strength'])
image=bpy.data.images.new('Lake irradiance',2048,2048,float_buffer=True,alpha=True)
image.colorspace_settings.name='Non-Color'
def material(name,c):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    m.diffuse_color=(*c,1)
    tree=m.node_tree
    tree.nodes.clear()
    diffuse=tree.nodes.new('ShaderNodeBsdfDiffuse')
    diffuse.inputs[0].default_value=(*c,1)
    output=tree.nodes.new('ShaderNodeOutputMaterial')
    tree.links.new(diffuse.outputs[0],output.inputs[0])
    target=tree.nodes.new('ShaderNodeTexImage')
    target.image=image
    tree.nodes.active=target
    return m
mats=[material(name,c) for name,c in [
 ('Granite',(.40,.37,.32)),('Brick',(.26,.134,.083)),('Grass',(.093,.145,.035)),
 ('Asphalt',(.084,.085,.084)),('Canopy',(.055,.108,.023)),('Lake',(.075,.193,.166)),('Bark',(.084,.058,.031))]]
def mesh(name,vertices,faces,ids):
    data=bpy.data.meshes.new(name)
    data.from_pydata(vertices.tolist(),[],faces.tolist())
    for m in mats:data.materials.append(m)
    data.polygons.foreach_set('material_index',np.asarray(ids,dtype=np.int32))
    data.update()
    o=bpy.data.objects.new(name,data)
    s.collection.objects.link(o)
    return o
def zup(p):return p[..., [0,2,1]]*[1,-1,1]
def triangles(name,triangles,ids):
    verts=zup(triangles.reshape(-1,3))
    return mesh(name,verts,np.arange(len(verts)).reshape(-1,3),ids)
v=np.concatenate([np.fromfile(work/(name+'.bin'),'<f4').reshape(-1,3,10) for name in ('shore','quay')])
grid=np.load(work/'charts.npy').astype(float)
m=v[:,0,9].astype(int)
points=v[:,:,:3].copy()
normals=np.cross(points[:,1]-points[:,0],points[:,2]-points[:,0])
flip=(normals*v[:,0,3:6]).sum(1)<0
points[flip]=points[flip,::-1]
grid[flip]=grid[flip,::-1]
ids=np.select([np.isin(m,[30,37]),np.isin(m,[4,27,39]),m==44],[1,2,3],0)
selected=grid[:,0,2]>0
for mask,name in [(np.isin(m,[30,37]),'Campus'),(np.isin(m,[28,29,31,32]),'Twin bridges'),
                  (np.isin(m,[54,55,11]),'Revetment'),(np.isin(m,[4,27,39]),'Park'),
                  (~np.isin(m,[30,37,28,29,31,32,54,55,11,4,27,39]),'Road and trim')]:
    keep=mask&selected
    o=triangles(name,points[keep],ids[keep])
    uv=o.data.uv_layers.new(name='Lightmap')
    atlas=grid[keep].reshape(-1,3)
    page=atlas[:,2]-1
    xy=(atlas[:,:2]/64+np.column_stack((page%4,page//4))*512)/2048
    uv.data.foreach_set('uv',xy.astype('f').ravel())
    o['receiver']=True
extra=(~selected)&~np.isin(m,[46,52])
triangles('Detail occluders',points[extra],ids[extra])
water=np.fromfile(work/'water.bin','f').reshape(-1,3,3)
triangles('Water bounce proxy',water,np.full(len(water),5))
# Ellipsoids loosely bound the opaque core of each crown. Gaps transmit skylight.
plants=np.fromfile(work/'plants.bin','f').reshape(-1,8)
trees=np.fromfile(work/'trees.bin','f').reshape(-1,6)
plant_rows=[(x,z,w,h) for x,y,z,w,h,*_ in plants]
plant_rows.extend((x,z,4.6*scale,6.7*scale) for x,z,scale,*_ in trees)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1)
ico=bpy.context.object
unit=np.array([tuple(v.co) for v in ico.data.vertices])
indices=np.array([list(p.vertices) for p in ico.data.polygons])
bpy.data.objects.remove(ico,do_unlink=True)
rng=np.random.default_rng(6721)
for kind,mat in [('Crown',4),('Trunk',6)]:
    verts=[]
    for x,z,w,h in plant_rows:
        if kind=='Trunk':
            if h<3:continue
            verts.append(unit*[.018*h,.018*h,h*.39]+[x,-z,h*.35])
        else:
            for dx,dy,dz in [(-.12,0,.59),(.11,.06,.62),(.0,-.06,.79)]:
                verts.append(unit*[.247*w,.233*w,.225*h]*rng.uniform(.78,1.14)+[x+dx*w,-z+dy*w,dz*h])
    faces=(indices+np.arange(len(verts))[:,None,None]*len(unit)).reshape(-1,3)
    mesh(kind,np.vstack(verts),faces,np.full(len(faces),mat))
for o in s.objects:
    o.select_set(bool(o.get('receiver')))
    if o.select_get():bpy.context.view_layer.objects.active=o
s.render.bake.margin=2
s.render.bake.margin_type='EXTEND'
s.render.bake.use_clear=True
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'art/lake/Transport.blend'),compress=True)
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
data=np.empty(2048*2048*4,'f')
image.pixels.foreach_get(data)
np.save(work/'radiance.npy',data.reshape(2048,2048,4))
# Separate soft solar visibility, used only by surfaces with stable occluders.
bg.inputs['Strength'].default_value=0
links.remove(nodes.get('Emission').inputs['Strength'].links[0])
nodes.get('Emission').inputs['Strength'].default_value=1
sun.data.energy=3.141593
sun.data.color=(1,1,1)
sun.data.angle=.038
s.cycles.samples=16
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT'})
image.pixels.foreach_get(data)
np.save(work/'direct.npy',data.reshape(2048,2048,4)[:,:,0])
print('Light transport complete',flush=True)
