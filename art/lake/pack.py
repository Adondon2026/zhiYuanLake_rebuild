"""Filter Cycles samples only within their original charts. Build canopy visibility."""
from pathlib import Path
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree
from PIL import Image
import zlib
root=Path(__file__).resolve().parents[2]
work=root/'dist/lake'
out=root/'assets/lake'
raw=np.load(work/'radiance.npy')
charts=np.load(work/'rects.npy')
pages=np.zeros((charts[:,1].max()+1,512,512,4),np.float32)
direct=np.load(work/'direct.npy')
yaw,alt=np.radians([160.914,47.878])
sun=np.array([np.sin(yaw)*np.cos(alt),np.sin(alt),np.cos(yaw)*np.cos(alt)])
mesh=np.concatenate([np.fromfile(work/(k+'.bin'),'<f4').reshape(-1,3,10) for k in ['shore','quay']])
for i,page,x,y,w,h in charts:
    a=x+512*(page%4)
    b=y+512*(page//4)
    sample=raw[b:b+h,a:a+w]
    rgb=sample[:,:,:3]
    valid=(sample[:,:,3]>.5)&np.isfinite(rgb).all(axis=2)
    if not valid.any():raise ValueError(f'No samples in chart {i}')
    near=distance_transform_edt(~valid,return_distances=False,return_indices=True)
    padded=rgb[tuple(near)]
    target=pages[page,y:y+h,x:x+w,:3]
    cosine=mesh[i,0,3:6]@sun
    solar=direct[b:b+h,a:a+w][tuple(near)]
    trans=np.clip(solar/max(.08,cosine),0,1)
    pages[page,y:y+h,x:x+w,3]=.25+.75*gaussian_filter(trans,.64)
    target[:]=gaussian_filter(padded,(.83,.83,0))
    # Lower bound prevents coincident ground, sills and the reference water plane
    # from turning individual texels into holes at moving tide levels.
    m=mesh[i,0,9]
    floor=.027 if m in (28,29,32,54,55) else .058
    np.clip(target,floor,.8,out=target)
for i,page in enumerate(pages):
    page[:,:,:3]=np.sqrt(page[:,:,:3])
    image=Image.fromarray(np.rint(page*255).astype('uint8'))
    image.save(out/f'light{i:02}.png',optimize=True)
# Hemisphere and sun visibility per crown. Test nearby neighbours only.
cards=np.fromfile(work/'plants.bin','f').reshape(-1,8)
trees=np.fromfile(work/'trees.bin','f').reshape(-1,6)
centres=np.concatenate([cards[:,[0,2]],trees[:,:2]])
width=np.r_[cards[:,3],trees[:,2]*4.6]
height=np.r_[cards[:,4],trees[:,2]*6.7]
positions=np.column_stack([centres[:,0],height*.68,centres[:,1]])
radius=np.minimum(.36*width,.38*height)
index=cKDTree(centres)
transmission=[]
for i,point in enumerate(positions):
    ids=[j for j in index.query_ball_point(centres[i],25) if j!=i]
    rel=positions[ids]-point
    distance=np.linalg.norm(rel,axis=1)
    projected=rel@sun
    separation=np.sqrt(np.maximum(0,distance**2-projected**2))
    shadow=np.clip((radius[ids]+radius[i]-separation)/(2*radius[i]+.01),0,1)*(projected>0)
    sky=np.minimum(1,radius[ids]**2/(distance**2+.001))*np.clip(1+rel[:,1]/(radius[i]+.01),0,1)
    transmission.append(.43+.36*np.exp(-shadow.sum()*.7)+.21*np.exp(-sky.sum()*.32))
values=np.array(transmission)
print('Canopy transmission',len(values),values.min(),values.mean(),values.max())
(out/'canopy.deflate').write_bytes(zlib.compress(np.rint(values*255).astype('uint8').tobytes(),9))


from pack_water import pack_water
pack_water(work,out)
