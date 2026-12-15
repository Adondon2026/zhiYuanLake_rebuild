"""Stage a private low-angle bake from exactly the same indexed shore layout."""
from pathlib import Path
import shutil,sys,subprocess
base=Path(__file__).resolve().parents[2]
dest=base/'dist/dawn'
stage=dest/'art/lake'
for path in ('art/lake','dist/lake','assets/lake','src/assets'): (dest/path).mkdir(exist_ok=True,parents=True)
def fork(name,pairs):
    src=(base/'art/lake'/name).read_text(encoding='utf8')
    for a,b in pairs:
        if a not in src:raise ValueError(a)
        src=src.replace(a,b)
    (stage/name).write_text(src,encoding='utf8')
fork('export.js',[("process.chdir(path.join(__dirname,'../..'));","process.chdir(path.join(__dirname,'../../../..'));"),("'dist/lake","'dist/dawn/dist/lake")])
fork('layout.py',[])
fork('bake.py',[('160.914','52.0'),('47.878','9.0'),('sun.data.energy=4.4','sun.data.energy=4.35'),('(1,.93,.81)','(1,.692,.411)'),('sun.data.angle=.027','sun.data.angle=.0183'),('bg.inputs[\'Strength\'].default_value=.49',"""bg.inputs['Strength'].default_value=.52
tree=s.world.node_tree
env=tree.nodes.new('ShaderNodeTexEnvironment')
env.image=bpy.data.images.load(str(root.parent/'master/sky.exr'))
rot=tree.nodes.new('ShaderNodeVectorRotate')
rot.rotation_type='Z_AXIS'
rot.inputs['Angle'].default_value=-.703+radians(38)
tree.links.new(tree.nodes.new('ShaderNodeTexCoord').outputs['Generated'],rot.inputs[0])
tree.links.new(rot.outputs[0],env.inputs[0])
tree.links.new(env.outputs[0],bg.inputs[0])
# The EXR is an intermediate dependency shared by both offline passes.
import os
pixels=np.empty(4096*2048*4,np.float32)
env.image.pixels.foreach_get(pixels)
np.save(root/'sky.npy',pixels.reshape(2048,4096,4)[:,:,:3])
del pixels"""),('s.cycles.samples=16','s.cycles.samples=32')])
fork('water.py',[('direct/.7417','direct/.156434465'),('sky[:,:,1]/.353','sky[:,:,1]/.31')])
fork('pack.py',[('160.914,47.878','52.,9.'),('centres[i],25','centres[i],64')])
fork('pack_water.py',[('.5<solar[valid>.5].mean()', '.15<solar[valid>.5].mean()')])
subprocess.run(['node',str(stage/'export.js')],check=True)
subprocess.run([sys.executable,str(stage/'layout.py')],check=True)
for name in ('shore.deflate','quay.deflate'):
    if (base/'assets/lake'/name).read_bytes()!=(dest/'assets/lake'/name).read_bytes():raise RuntimeError('Geometry differs from the approved baseline')
print('Verified both survey grids')
