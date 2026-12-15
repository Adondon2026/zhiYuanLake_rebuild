"""Pack Poly Haven's CC0 Shrub 04 glTF. Powered by Poly Haven."""
import json, hashlib, zlib
from pathlib import Path
from urllib.request import Request, urlopen
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[1]
work=root/'dist/shrub'
work.mkdir(exist_ok=True,parents=True)
out=root/'assets/shrub'
out.mkdir(exist_ok=True,parents=True)
def fetch(url):
    with urlopen(Request(url,headers={'User-Agent':'ZhiyuanLakeRebuild/1.0 (offline model packer)'}),timeout=40) as r:
        return r.read()

meta=work/'shrub_04.json'
if not meta.exists():meta.write_bytes(fetch('https://api.polyhaven.com/files/shrub_04'))
files=json.loads(meta.read_bytes())
model=files['gltf']['1k']['gltf']
def get(entry):
    path=work/entry['url'].split('/')[-1]
    if not path.exists():path.write_bytes(fetch(entry['url']))
    if hashlib.md5(path.read_bytes()).hexdigest()!=entry['md5']:
        raise ValueError('Checksum mismatch: '+str(path))
    return path

with ThreadPoolExecutor(4) as pool:
    gltf,binary,base,alpha=pool.map(get,[model,model['include']['shrub_04.bin'],
        model['include']['textures/shrub_04_diff_1k.jpg'],files['Alpha']['1k']['png']])
doc=json.loads(gltf.read_bytes())
data=binary.read_bytes()
def read(index):
    a=doc['accessors'][index]
    v=doc['bufferViews'][a['bufferView']]
    dtype={5126:'<f4',5123:'<u2',5125:'<u4'}[a['componentType']]
    n={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
    return np.frombuffer(data,dtype,count=n*a['count'],offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)


# Keep UV islands intact when assigning leaves to stems in the nursery row.
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
prim=doc['meshes'][0]['primitives'][0]
xyz=read(prim['attributes']['POSITION'])
uv=read(prim['attributes']['TEXCOORD_0'])
t=read(prim['indices']).reshape(-1,3)
graph=coo_matrix((np.ones(t.size),(t.ravel(),np.roll(t,1,axis=1).ravel())),shape=(len(xyz),)*2)
n,islands=connected_components(graph,directed=False)
cx=np.bincount(islands,xyz[:,0])/np.bincount(islands)
stem=np.clip(np.rint(cx[islands]/.17)+3,0,3)
# Each branch is arranged around a common base, leaning out towards the light.
xyz=xyz.copy()
xyz[:,0]-=(stem-3)*.17
a=stem*1.5707963
x,y,z=xyz.T.copy()
xyz[:,0]=(x*.86+y*.34)*np.cos(a)-z*np.sin(a)
xyz[:,2]=(x*.86+y*.34)*np.sin(a)+z*np.cos(a)
np.savez(work/'branches.npz',xyz=xyz,uv=uv,t=t)
im=Image.open(base).convert('RGBA')
im.putalpha(Image.fromarray((np.asarray(Image.open(alpha),dtype=np.float32)/257).astype('uint8')))
im.save(out/'leaves.webp',quality=94,method=6)
