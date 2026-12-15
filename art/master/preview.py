"""Generate a standalone pilot from a frozen build without replacing any shipping assets."""
from pathlib import Path
from PIL import Image
import numpy as np,base64
from scipy.ndimage import distance_transform_edt
root=Path(__file__).resolve().parents[2]
d=root/'dist/master'
a=np.array(Image.open(d/'projection.png'))
nearest=distance_transform_edt(a[:,:,3]<240,return_indices=True,return_distances=False)
# Match the sunny WebGL lighting budget. Invert the runtime's square encoding.
rgb=a[tuple(nearest)][:,:,:3]/255.
print('Deck centre',rgb[256,256],flush=True)
rgb=np.sqrt(np.clip(rgb*[.91,.46,.55],0,1))
Image.fromarray(np.round(rgb*255).astype('uint8')).save(d/'deck.png')
a=np.array(Image.open(d/'occlusion.png').convert('RGBA'))
assert a.shape==(168,1536,4)
a=np.where(a[:,:,3:4]>225,a[:,:,:3],255)
atlas=np.full((512,512,3),255,'uint8')
for i in range(3):atlas[2+170*i:170+170*i]=a[:,i*512:512+i*512]
Image.fromarray(atlas).save(d/'contacts.png')
def uri(path):return 'data:image/png;base64,'+base64.b64encode(path.read_bytes()).decode()
doc=(d/'baseline.html').read_text(encoding='utf8')
def patch(a,b):
    global doc
    if doc.count(a)!=1:raise ValueError((a[:60],doc.count(a)))
    doc=doc.replace(a,b)
patch(uri(root/'assets/dock/relief.png'),uri(d/'deck.png')+'", "'+uri(d/'contacts.png'))
patch('void applyScan(','''vec3 quayContact(vec3 wp){
  vec2 local=mat2(.994387,.105802,-.105802,.994387)*(wp.xz-vec2(-117.,-19.05));
  vec2 pix=vec2(local.x+13.5,local.y-.05)*(512./12.)+vec2(0.,84.);
  if(pix.x<2.||pix.x>1534.||pix.y<.5||pix.y>167.5)return vec3(1.);
  float row=floor(pix.x/512.);
  vec2 uv=vec2(clamp(pix.x-row*512.,.5,511.5),pix.y+2.+170.*row)/512.;
  vec3 occlusion=textureLod(scanMaps,vec3(uv,dockLayer+2.),0.).rgb;
  return mix(vec3(1.),max(occlusion,vec3(.21)),1.-smoothstep(19.,36.,length(wp-eye)));
}
void applyScan(''')
patch('base*=1.-.50*seam;', '''base*=1.-.50*seam;
        if(P.x< -93.&&P.x> -133.&&abs(P.z+19.)<5.)base*=quayContact(P);''')
patch('ao*=.40+.60*smoothstep(.17,.40,contact);','ao*=.69+.31*smoothstep(.17,.40,contact);')
patch('col=stone*light;', 'if(horizontal)stone*=quayContact(P);\n   col=stone*light;')
patch('float specF=.033+.16*p5','float specF=.039+.43*p5')
patch('mix(96.,22.,rough))*.045','mix(118.,27.,rough))*.154')
# The top face has a full diffuse bake. Avoid running the generic GI path
# and then discarding most of it. Side walls still require the live diffuse.
patch('col=tint*(shadedDiffuse(P,n,cavity,vis)+vec3(.06,.089,.098)*(1.-max(n.y,0.)));','if(M==26.)col=tint*(shadedDiffuse(P,n,cavity,vis)+vec3(.06,.089,.098)*(1.-max(n.y,0.)));')
patch('col=mix(col,diffuse,.82)*(.91+.18*micro.r)*(1.-.11*wear);','col=diffuse*(.86+.14*micro.r)*(.8+.36*sunFade)*(1.-.12*wear);')
patch('vec3 albedo=C*vec3(.82,.83,.83)*grain;', 'vec3 albedo=C*vec3(.68,.69,.69)*grain;')
patch('float occ=.67+.33*smoothstep(-.72,.12,n.y);','float occ=.57+.43*smoothstep(-.72,.12,n.y);')
(d/'Zhiyuan_RT.html').write_text(doc,encoding='utf8')
