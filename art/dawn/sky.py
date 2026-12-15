"""Map the actual Cycles world onto WebGL cube axes. Build linear GGX and diffuse lighting offline."""
from pathlib import Path
import numpy as np, zlib
from PIL import Image
from scipy.ndimage import map_coordinates
d=Path(__file__).resolve().parents[2]/'dist/dawn'
sky=np.load(d/'sky.npy',mmap_mode='r')
assert sky.shape==(2048,4096,3)
pi=np.pi
def unit(v):return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-7)
def axes(face,n):
    y,x=np.mgrid[:n,:n].astype('f')
    x=(x+.5)/n*2-1;y=(y+.5)/n*2-1;o=np.ones_like(x)
    return unit(np.stack([(o,-y,-x),(-o,-y,x),(x,o,y),(x,-o,-y),(x,-y,o),(-x,-y,-o)][face],axis=-1))
def sample(v):
    x,y,z=np.moveaxis(v,-1,0)
    u=(.5+(np.arctan2(z,x)+.703-np.radians(38))/(2*pi))%1
    c=np.stack([np.clip((.5+np.arcsin(y.clip(-1,1))/pi)*2048-.5,0,2047),u*4096-.5])
    a=np.stack([map_coordinates(sky[:,:,k],c,order=1,mode='grid-wrap') for k in range(3)],axis=-1)
    a*=.52
    # The HDRI contains no land. The lower hemisphere represents ground bounce.
    return a.clip(0,20)
def ambient(v):
    a=sample(v)
    f=np.clip(.5+v[...,1:2]*6,0,1)
    return a*f+(1-f)*np.array([.047,.054,.042],dtype='f')
for i in range(6):
    a=sample(axes(i,1024))
    Image.fromarray(np.rint((a/20)**(1/3)*255).astype('uint8')).save(d/f'sky{i}.webp',lossless=True,method=4)
print('Display cube complete',flush=True)
rng=np.random.default_rng(113)
raw=bytearray()
for level in range(8):
    size=128>>level
    count=[1,24,64,128,256,384,512,1024][level]
    z=(np.arange(count,dtype='f')+.5)/count
    phi=(np.arange(count,dtype='f')*.61803399%1)*(2*pi)
    cz=np.sqrt((1-z)/(1+((level/7)**4-1)*z))
    sz=np.sqrt(np.clip(1-cz**2,0,1))
    wt=(2*cz**2-1).clip(min=0)
    for face in range(6):
        n=axes(face,size).reshape(-1,1,3)
        if not level:col=ambient(n)[:,0]
        else:
            helper=np.zeros_like(n);helper[...,0]=1
            t=unit(np.cross(helper,n));b=np.cross(n,t)
            l=(2*cz*sz*np.cos(phi))[:,None]*t+(2*cz*sz*np.sin(phi))[:,None]*b+(2*cz**2-1)[:,None]*n
            col=np.sum(ambient(l)*wt[:,None],axis=1)/wt.sum()
        raw.extend(col.astype('<f2').tobytes())
assert len(raw)==sum((128>>l)**2*36 for l in range(8))
(d/'probe.deflate').write_bytes(zlib.compress(raw))
# Irradiance divided by pi. Convolve the first three real SH bands with a cosine.
r=unit(rng.normal(size=(131072,3)).astype('f'))
x,y,z=r.T
basis=np.stack([np.ones_like(x),x,y,z,x*y,y*z,x*z,3*y*y-1,x*x-z*z])
coefs=((basis@ambient(r))/len(r))*np.array([1,2,2,2,3.75,3.75,3.75,.3125,.9375])[:,None]
glsl=['vec3('+','.join(f'{v:.7f}' for v in rgb)+')' for rgb in coefs]
terms=['','*n.x','*n.y','*n.z','*(n.x*n.y)','*(n.y*n.z)','*(n.x*n.z)','*(3.*n.y*n.y-1.)','*(n.x*n.x-n.z*n.z)']
out='vec3 skyIrradiance(vec3 n,float backTransmission){\n return max(vec3(.012),'+glsl[0]+'+(1.-2.*backTransmission)*('+'+'.join(glsl[i]+terms[i] for i in range(1,4))+')+'+'+'.join(glsl[i]+terms[i] for i in range(4,9))+');\n}'
(d/'diffuse.glsl').write_text(out,encoding='ascii')
print('sky DC',coefs[0],'upper',coefs[0]+coefs[2]+2*coefs[7])
