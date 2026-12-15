"""Bake vinish.dev Weeping Willow (CC BY 4.0) for the lake.
Usage: python tools/pack_willow.py path/to/weeping-willow.glb
Dependencies: numpy, scipy. See assets/willow/CREDITS.md.
"""
import hashlib
import json
from pathlib import Path
import struct
import sys
import zlib
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

OUT = Path(__file__).resolve().parents[1] / 'assets/willow'
SHA = 'eccfb72cb50bd2ff17b1f5adb4cb46e647d48c1b606b0d3f83880bc969ea5d39'


def load(data):
    if hashlib.sha256(data).hexdigest() != SHA:
        raise ValueError('Source mesh has changed. Check strip layout and attribution.')
    size = struct.unpack_from('<I', data, 12)[0]
    header = json.loads(data[20:20+size])
    blob = data[28+size:]

    def view(i):
        v = header['bufferViews'][i]
        start = v.get('byteOffset', 0)
        return blob[start:start+v['byteLength']]

    def array(index):
        a = header['accessors'][index]
        v = header['bufferViews'][a['bufferView']]
        dim = {'VEC3': 3, 'VEC2': 2, 'SCALAR': 1}[a['type']]
        code = {5123: '<u2', 5126: '<f4'}[a['componentType']]
        step = np.dtype(code).itemsize
        return np.ndarray((a['count'], dim), code, view(a['bufferView']),
                          a.get('byteOffset', 0), (v.get('byteStride', step*dim), step)).copy()

    for key, index in [('bark.jpg', 0), ('leaves.png', 2)]:
        (OUT / key).write_bytes(view(header['images'][index]['bufferView']))
    return array


def visibility(xyz, tris):
    # Integrate the density of hanging sprays along the actual scene sun
    # for eight trunk rotations. The voxels are an offline work buffer.
    width = 80
    grid = np.zeros((width,)*3, np.float32)
    sample = (xyz + [6, 1, 6]) * (width/12)
    a, b, c = xyz[tris].transpose(1, 0, 2)
    area = np.linalg.norm(np.cross(b-a, c-a), axis=1)*.5
    rng = np.random.default_rng(275)
    for _ in range(12):
        u, v = rng.random((2, len(a), 1))
        point = a + np.sqrt(u)*((1-v)*(b-a)+v*(c-a))
        loc = np.floor((point+[6, 1, 6])*(width/12)).astype(int).clip(0,width-1)
        np.add.at(grid, tuple(loc.T), area/12)
    grid = gaussian_filter(grid, 1.55)*(width/12)**3
    result = []
    for yaw in np.arange(8)*np.pi/4:
        az = np.deg2rad(160.914)+yaw
        ray = np.array([np.sin(az)*.671, .742, np.cos(az)*.671])
        density = np.zeros(len(xyz))
        for t in np.arange(.18, 10, .27):
            density += map_coordinates(grid, (sample-.5+ray*t*width/12).T, order=1)*.27
        result.append(np.exp(-.22*density))
    return np.stack(result, axis=1)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    data = load(Path(sys.argv[1]).read_bytes())
    wood = data(0)
    xyz = np.vstack((wood, data(6)))
    normals = np.vstack((data(1), data(7)))
    uv = np.vstack((data(2), data(8)))
    n = len(wood)
    trunk = data(4).reshape(-1, 3)
    # The original asset has both windings. WebGL already draws both sides.
    leaves = data(5).reshape(-1, 3)
    keep = np.unique(np.sort(leaves, axis=1), axis=0, return_index=True)[1]
    leaves = leaves[np.sort(keep)]+n
    # Keep the attachment at each branch. Thin hanging sheets in irregular
    # patches and vary tip length so there is daylight under the crown.
    rng = np.random.default_rng(421)
    sprays = xyz[n:].reshape(-1, 16, 3)
    angle = np.arctan2(sprays[:, 8, 2], sprays[:, 8, 0])
    ratio = .52 + .17*np.sin(5*angle) + .09*np.cos(9*angle+sprays[:, 8, 1])
    active = rng.random(len(sprays)) < ratio
    y0 = sprays[:, 8:9, 1].copy()
    tail = sprays[:, 10:, 1]
    tail[:] = y0 + (tail-y0)*rng.uniform(.51, 1.05, (len(sprays), 1))
    leaves = leaves[active[(leaves[:, 0]-n)//16]]
    sun = visibility(xyz, leaves)
    print('Transmission percentiles', np.percentile(sun,[5,25,50,75,95]).round(3))
    vertices = np.zeros((len(xyz), 24), 'u1')
    vertices[:, :6] = np.rint(xyz*2048).astype('<i2').view('u1')
    vertices[:, 6:10] = np.rint(uv*4096).astype('<i2').view('u1')
    vertices[:, 10:13] = np.rint(normals*127).astype('i1').view('u1')
    vertices[n:, 13] = 127
    vertices[:, 16:] = np.rint(sun*255).astype('u1')
    # Collapse tiny branch rings only in the mid-range buffer. Preserve the
    # bend of each willow spray, then simplify its long fall.
    _, first, lookup = np.unique(np.rint(wood/.13), axis=0, return_index=True, return_inverse=True)
    mid = first[lookup.ravel()[trunk]]
    mid = mid[(np.diff(np.sort(mid, axis=1), axis=1)!=0).all(1)]
    rows = np.arange(n,len(xyz)).reshape(-1,16)[active][:,[0,2,4,5,8,9,12,13,14,15]].reshape(-1,5,2)
    left,right = rows[:,:-1],rows[:,1:]
    reduced = np.stack((left[:,:,0],right[:,:,0],left[:,:,1],
                        right[:,:,0],right[:,:,1],left[:,:,1]),axis=-1).reshape(-1,3)
    indices = np.vstack((trunk,leaves,mid,reduced)).astype('<u2')
    used, remap = np.unique(indices, return_inverse=True)
    vertices = vertices[used]
    indices = remap.reshape(-1,3).astype('<u2')
    sizes = np.array([len(vertices),trunk.size,leaves.size,mid.size,reduced.size],'<u4')
    (OUT/'tree.deflate').write_bytes(zlib.compress(sizes.tobytes()+vertices.tobytes()+indices.tobytes(),9))
    print('vertices and index counts', sizes)


if __name__ == '__main__':
    main()
