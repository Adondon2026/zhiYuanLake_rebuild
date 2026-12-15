"""Convert Cycles AgX projections to linear-light textures for the WebGL film curve."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

root = Path(__file__).resolve().parents[2]
out = root / 'assets/dock'

def indirect_image(name):
    rgba = np.array(Image.open(root / 'dist/review' / (name + '.png')))
    # Extend opaque edge texels into the mip padding and around chamfers.
    nearest = distance_transform_edt(rgba[:,:,3] < 245, return_distances=False, return_indices=True)
    y = (rgba[tuple(nearest)][:,:,:3].astype(float) / 255) ** 2.2
    a, b = 2.51 - 2.43*y, .03 - .59*y
    rgb = (np.sqrt(b*b + .56*a*y)-b) / (2*a*1.16)
    return Image.fromarray(np.round(np.sqrt(np.clip(rgb,0,1))*255).astype('uint8'))

indirect_image('relief').save(out/'relief.png')
quay = indirect_image('quay')
# Adjacent charts overlap by 16 pixels, so bilinear filtering crosses no hard edge.
for i in range(4):
    left = 8 + 496*i
    tile = quay.crop((left,0,left+512,640)).resize((512,512),Image.Resampling.LANCZOS)
    tile.save(out/f'quay{i}.png')
