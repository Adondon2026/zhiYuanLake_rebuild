"""Write the two offline water light pages, including shoreline proximity."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, distance_transform_edt

def distance_field(vertices):
    # Supersample the triangle union. Shared edges and the interior of each
    # bridge opening must not look like shoreline.
    size=4
    surface=Image.new('L',(1024*size,512*size))
    draw=ImageDraw.Draw(surface)
    uv=(vertices[:,:,[0,2]]+[417.,150.])*(1024*size/600.)
    for triangle in uv:
        draw.polygon([tuple(point) for point in triangle],fill=1)
    mask=np.asarray(surface)
    metres=distance_transform_edt(mask)*(600/(size*1024))
    return metres.reshape(512,size,1024,size).mean((1,3))

def pack_water(work,out):
    fields=np.load(work/'waterlight.npy')
    sky,solar,valid=fields.transpose(2,0,1)
    distance=distance_field(np.fromfile(work/'water.bin','<f4').reshape(-1,3,3))
    if not (.5<solar[valid>.5].mean()<1.1 and sky.max()>.75):
        raise ValueError('Missing water illumination')
    if np.mean(valid[distance>1]>.5)<.995:
        raise ValueError('Misaligned water geometry')
    # Nonzero alpha avoids losing colour precision through browser decoders.
    samples=np.stack((gaussian_filter(sky,.64),gaussian_filter(solar,.52),
                      valid,.25+.75*np.minimum(distance/12,1)),axis=-1)
    for i,start in enumerate([1,511]):
        tile=samples[:,start:start+512].clip(0,1)
        Image.fromarray(np.rint(tile*255).astype('uint8')).save(out/f'water{i}.png',optimize=True)
    print('Water cells',np.sum(distance>0),'near shore',np.sum((distance>0)&(distance<2)))

if __name__=='__main__':
    root=Path(__file__).resolve().parents[2]
    pack_water(root/'dist/lake',root/'assets/lake')
