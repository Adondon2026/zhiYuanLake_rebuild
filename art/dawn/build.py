"""Compile a separate dawn WebGL bundle from the tested master transfer, preserving daylight."""
from pathlib import Path
import base64, hashlib, json, re
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
root=Path(__file__).resolve().parents[2];d=root/'dist/dawn';master=d.parent/'master'
text=(master/'Zhiyuan_RT.html').read_text(encoding='utf8')
def swap(a,b,count=1):
    global text
    if text.count(a)!=count:raise ValueError((a[:70],text.count(a),count))
    text=text.replace(a,b)
def span(a,b,value):
    global text
    i=text.index(a);j=text.index(b,i+len(a));text=text[:i]+value+text[j:]
def file(p):return base64.b64encode(p.read_bytes()).decode('ascii')
def asset(path,repl):
    swap(file(root/path),file(repl))
for name in ['canopy.deflate','water0.png','water1.png']+[f'light{i:02}.png' for i in range(15)]:
    asset('assets/lake/'+name,d/'assets/lake'/name)
for i in range(6):asset(f'assets/display-sky/991-{i+1}.webp',d/f'sky{i}.webp')
asset('assets/specular-data/1122-1.deflate',d/'probe.deflate')
# Linear diffuse render of the embossed tile, never bake camera highlights.
a=np.asarray(Image.open(d/'projection.png'))
ij=distance_transform_edt(a[:,:,3]<240,return_indices=True,return_distances=False)
rgb=a[tuple(ij)][:,:,:3]/255.
Image.fromarray(np.round(np.sqrt(rgb)*255).astype('uint8')).save(d/'deck.png')
swap(file(master/'deck.png'),file(d/'deck.png'))
# One environment for direct sky, water, glass and the diffuse hemisphere.
swap('hdrTexture=await uploadHDR();await uploadHDR(displaySkyFaces,11);','hdrTexture=await uploadHDR(displaySkyFaces,11);')
swap('restored?160.914:212','restored?52.:212')
swap('restored?47.878*Math.PI','restored?9.*Math.PI')
swap('restored:true,fill:.35','restored:true,fill:.93')
swap('ortho(-136,136,-78,78,30,288)','ortho(-136,136,-43,46,12,311)')
swap("i1(p,'bakedPenumbra',Number(!lighting.settings&&settings.restored&&settings.shadow))","i1(p,'bakedPenumbra',0)")
span('vec3 skyIrradiance(vec3 n,float backTransmission){','\n`;', (d/'diffuse.glsl').read_text(encoding='ascii'))
span('vec4 airPath(vec3 delta','`;',"""vec4 airPath(vec3 delta,vec3 light,float aboveWater,bool mirror,bool daylight){
 float d=max(.001,length(delta));
 float mu=clamp(dot(delta,light)/d,0.,1.);
 if(mirror)d*=clamp(aboveWater/max(.001,delta.y),0.,1.);
 float u=mu*mu;u*=u;
 vec3 haze=vec3(.34,.385,.45)+vec3(.56,.375,.24)*u*(.45+.55*u);
 float optical=d*(.00058+.00058*smoothstep(20.,195.,d));
 return vec4(haze,1.-exp(-optical));
}""")
span('vec3 daylightFilm(vec3 c){','`;',"""vec3 daylightFilm(vec3 c){
 // RGB approximation calibrated on a 1024-step linear ramp through the saved
 // master view. No display LUT fetch or additional full-screen pass.
 c=max(c,vec3(0.));
 float Y=dot(c,vec3(.2126,.7152,.0722));
 c=mix(c,vec3(Y),.125+.11*smoothstep(.65,3.,Y));
 return clamp((c*(.277443*c+4.224136)-.009718)/(c*(.238578*c+4.441098)+1.),0.,1.);
}""")
span('vec3 daySky(vec3 source,vec3 ray){','`;',"""vec3 daySky(vec3 source,vec3 ray){
 vec3 sky=20.*source*source*source;
 return mix(vec3(.43,.39,.35),sky,smoothstep(-.04,.055,ray.y));
}""")
# Geometry. At low sun use new chart visibility rather than the day stair pass.
swap('vec3 radiance=transport.rgb*vec3(.68,.68,.63);','vec3 radiance=transport.rgb*vec3(.93,.94,.96);')
swap('vec3(2.08,1.94,1.70)','vec3(1.385,.958,.569)',2)
swap('float weight=stoneStep?1.:(vertical?.77:(M==31.?.18:.34));','float weight=stoneStep?1.:(vertical?.72:(M==31.?.22:.44));')
swap('float vis=bakedPenumbra==1&&tread&&inPatch&&shadows==1?bake.r:sunVis(P,n);','float vis=sunVis(P,n);')
swap('vec3(.020,.023,.019)*wet','vec3(.024,.018,.013)*wet')
swap('float occ=.57+.43*smoothstep(-.72,.12,n.y);','float occ=.49+.51*smoothstep(-.72,.12,n.y);')
# Two-sided plant shaders and the distant canopy atlas share the same key.
swap('vec3(1.26,1.20,1.02)','vec3(1.39,.965,.58)',2)
swap('vec3(.10,.17,.053)','vec3(.21,.137,.037)')
swap('leaf.y*.742','leaf.y*.156434')
swap('crown*=mix(.88,.69+.59*lit+.19*scatter,crownMask);','crown*=mix(.46,.31+.66*lit+.41*scatter,crownMask);')
swap('mix(vec3(.82,.94,1.04),vec3(1.03,1.,.93),lit)','mix(vec3(.73,.81,1.02),vec3(1.11,.855,.584),lit)')
swap('vec3(1.14,1.08,.96)*lit*direct','vec3(.93,.61,.346)*lit*direct')
swap('vec3(1.86,1.73,1.46)','vec3(1.385,.958,.569)')
swap('vec3(1.28,1.23,1.08)','vec3(1.22,.84,.514)')
# Grazing highlights on the floating deck and wet sidewall.
swap('float specF=.039+.43*p5','float specF=.037+.62*p5')
swap('mix(118.,27.,rough))*.154','mix(183.,36.,rough))*.345')

swap('col+=roughEnvironment(reflect(-v,n),rough)*specF*(1.-.75*rough)+vis*shine;', '''col+=roughEnvironment(reflect(-v,n),rough)*specF*(1.-.62*rough)+vis*shine*vec3(1.,.70,.42);''')
swap('mix(.38,1.,vis)','mix(.68,1.,vis)')
# Cross-wind slopes disperse the glint. Reuse the existing three water fetches.
swap('vec2 slope=(band.rg-.5)*.135+(band.ba-.5)*.068;', 'vec2 slope=(band.rg-.5)*.154+(band.ba-.5)*.087;')
swap('swell*.063','swell*.094')
swap('slope*=.29+.71*lee;', 'slope*=.41+.59*lee;')
swap('3.9+wind).rgb,rr)*vec3(.84,.88,.85)','2.6+wind).rgb,rr)*vec3(.99,.986,.97)')
swap('vec3(.019,.055,.047),vec3(.084,.098,.052)','vec3(.010,.027,.021),vec3(.047,.067,.037)')
swap('waterLight=mix(waterLight,.31*skyAccess+.69*transport.g,transport.b);','waterLight=mix(waterLight,.66*skyAccess+.34*transport.g,transport.b);')
swap('float sunDot=max(dot(rr,sun),0.);col+=vec3(2.43,2.24,1.88)*(pow(sunDot,1600.)*.71+pow(sunDot,120.)*.010)*vSun;', '''float sunDot=clamp(dot(rr,sun),0.,1.);
 float solar=pow(sunDot,2100.)*8.+pow(sunDot,155.)*.091;
 col+=vec3(1.,.716,.48)*solar*vSun*(.32+.68*fres);''')
exec((root/'art/dawn/look.py').read_text(encoding='utf-8-sig'))
# Optional full-size motion, retaining adaptive foliage and mirror quality.
swap('function motionPixelScale(w,h,budget){',"""const nativeMotion=temporalOptions.get('native')==='1';
function motionPixelScale(w,h,budget){
 if(nativeMotion)return 1;""")
# First-person launch on solid ground on the north bank. Remain free to roam.
swap('const [x,z]=dockWorld(-2.1,-6.35);heading=Math.PI-dockAngle;angle=-.035;teleportTo(x,z);','const x=-126.9,z=-19.89;heading=Math.atan2(-10.7,-4.79);angle=-.08;teleportTo(x,z);')
swap('defaultFov=70*Math.PI/180','defaultFov=52*Math.PI/180')
swap('sensitivity:1,fov:70','sensitivity:1,fov:52')
text=text.replace('zhiyuan-roam-v1','zhiyuan-roam-dawn-v1')
text=re.sub(r'<title>.*?</title>', '<title>致远湖 · 北岸晨光 | WebGL 2</title>',text,count=1)
from periods import combine
text=combine(text,root,d,master)
text=re.sub(r"const worldBuildKey = [^;]+;", "const worldBuildKey = '"+hashlib.sha256(text.encode()).hexdigest()+"';",text,count=1)
(d/'Zhiyuan_Dawn.html').write_text(text,encoding='utf8')
(d/'gallery.html').write_bytes((root/'art/dawn/gallery.html').read_bytes())
print('Dawn build',len(text))
