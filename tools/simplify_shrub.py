"""Run in Blender after pack_shrub.py. Preserve per-loop UVs across decimation."""
from pathlib import Path
import bpy, numpy as np,zlib
root=Path(__file__).resolve().parents[1]
pack=np.load(root/'dist/shrub/branches.npz')
out=root/'assets/shrub'
bpy.ops.wm.read_factory_settings(use_empty=True)
m=bpy.data.meshes.new('Shrub 04')
m.from_pydata(pack['xyz'].tolist(),[],pack['t'].tolist())
m.update()
layer=m.uv_layers.new()
layer.data.foreach_set('uv',pack['uv'][pack['t'].ravel()].flatten())
plant=bpy.data.objects.new('Shrub 04',m)
bpy.context.collection.objects.link(plant)
mod=plant.modifiers.new('Branch reduction','DECIMATE')
import sys
medium="--medium" in sys.argv
mod.ratio=.065 if medium else .19
mod.use_collapse_triangulate=True
g=bpy.context.evaluated_depsgraph_get()
obj=plant.evaluated_get(g)
mesh=obj.to_mesh()
mesh.calc_loop_triangles()
vs=[];idx=[];unique={}
for face in mesh.loop_triangles:
    for k in face.loops:
        v=mesh.vertices[mesh.loops[k].vertex_index]
        key=(v.index,*mesh.uv_layers.active.data[k].uv)
        if key not in unique:
            unique[key]=len(vs)
            vs.append((*v.co,*v.normal,*key[1:]))
        idx.append(unique[key])
assert len(vs)<65536
print(len(vs),'vertices',len(idx)//3,'triangles')
for name,d in [('v',np.array(vs,'<f4')),('i',np.array(idx,'<u2'))]:
    assert np.isfinite(d).all()
    (out/(name+('_mid' if medium else '')+'.deflate')).write_bytes(zlib.compress(d.tobytes(),9))
