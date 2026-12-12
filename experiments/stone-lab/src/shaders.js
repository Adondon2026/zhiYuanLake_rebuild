const vs=`#version 300 es
precision highp float; layout(location=0) in vec3 a;layout(location=1) in vec3 normal;layout(location=2) in float id;uniform mat4 vp;out vec3 p,n;flat out float kind;void main(){p=a;n=normal;kind=id;gl_Position=vp*vec4(a,1.);}`;
const fs=`#version 300 es
precision highp float;in vec3 p,n;flat in float kind;out vec4 frag;
uniform sampler2D tex,pave,grass;uniform vec3 eye,sun;uniform float cloud,wear;uniform int mode,wire,env; uniform int singlePave;
float hash(vec3 a){return fract(sin(dot(a,vec3(127.1,311.7,74.7)))*43758.5453);}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 x){return noise(x)*.57+noise(x*2.07)*.27+noise(x*4.13)*.11+noise(x*8.22)*.05;}
vec3 tri(vec3 q,vec3 nor){vec3 w=pow(abs(nor),vec3(5.));w/=max(dot(w,vec3(1.)),.001);return texture(tex,q.zy+vec2(.13,.33)).rgb*w.x+texture(tex,q.xz+vec2(.42,.17)).rgb*w.y+texture(tex,q.xy).rgb*w.z;}
float lum(vec3 x){return dot(x,vec3(.299,.587,.114));}
vec3 bump(vec3 N,float h){vec3 dx=dFdx(p),dy=dFdy(p),r1=cross(dy,N),r2=cross(N,dx);float d=dot(dx,r1);return normalize(abs(d)*N-sign(d)*(dFdx(h)*r1+dFdy(h)*r2)+vec3(0,0,1e-10));}
// Signed distance from a light ray to the spherical blocker; broaden the penumbra with distance.
float sphereVis(vec3 q,vec3 l,float spread){vec3 d=vec3(0,.716,0)-q;float t=dot(d,l);if(t<=0.)return 1.;float sd=length(d-l*t)-.38;return smoothstep(-.012-spread*t,.012+spread*t,sd);}
// Base approximated as two finite cylinders; soft edge for area-light penumbra.
float cylVis(vec3 q,vec3 l,float rad,float bottom,float top,float spread){float a=dot(l.xz,l.xz);float t=clamp(-dot(q.xz,l.xz)/max(a,.0001),max(0.,(bottom-q.y)/max(l.y,.001)),max(0.,(top-q.y)/max(l.y,.001)));if(q.y>=top||l.y<=0.)return 1.;float sd=length(q.xz+t*l.xz)-rad;return smoothstep(-.012-spread*t,.012+spread*t,sd);}
float vis(vec3 q,vec3 l,float spread){return min(sphereVis(q,l,spread),min(cylVis(q,l,.344,0.,.115,spread),cylVis(q,l,.247,.115,.35,spread)));}
// Projected solid angle of the stone against the sky, plus local grounding occlusion.
float skyVis(vec3 q){float r=length(q.xz);float d2=r*r+.716*.716;float sphereOcc=.38*.38/d2*.716/sqrt(d2);float baseOcc=.57*exp(-pow(max(r-.335,0.)/.095,1.55));return clamp(1.-sphereOcc-baseOcc,.12,1.);}
vec3 toLinear(vec3 c){return pow(max(c,vec3(.001)),vec3(2.2));}
vec3 toDisplay(vec3 c){c=max(c,vec3(0));c=c/(1.+.18*c);return pow(c,vec3(1./2.2));}
void main(){vec3 N=normalize(n),V=normalize(eye-p);if(wire==1){frag=vec4(.21,.25,.23,1);return;}vec3 rgb=vec3(.62,.61,.59);float occ=1.,rough=.9;bool isGround=kind<.5;bool lawn=false;
if(isGround){vec2 g=p.xz;float edge=1.32;float d=abs(g.x)-edge; lawn=d>.12;
float row=floor(g.y/.43);vec2 cell=vec2(g.x/.64+mod(row,2.)*.5,g.y/.43);vec2 f=fract(cell);vec3 tile=vec3(floor(cell),2.);float seed=hash(tile);float warp=(noise(p*42.)-.5)*.006;float joint=min(min(f.x,1.-f.x)*.64,min(f.y,1.-f.y)*.43)+warp;float j=smoothstep(.001,.010,joint);
float idx=floor(seed*7.999);vec2 uv=clamp(f,.015,.985);if(hash(tile+8.)>.5)uv.x=1.-uv.x;if(hash(tile+19.)>.5)uv.y=1.-uv.y;
vec2 at=singlePave==1?uv:vec2((idx+uv.x)/8.,uv.y);vec2 gx=dFdx(g)/vec2(.64,.43),gy=dFdy(g)/vec2(.64,.43);if(singlePave==0){gx.x/=8.;gy.x/=8.;}
vec3 a=textureGrad(pave,at,gx,gy).rgb;float broad=fb(p*2.2+vec3(3,0,1));a*=.92+.16*seed+.15*(broad-.5);vec3 grout=vec3(.32,.29,.245)*(.75+.32*noise(p*95.));vec3 stone=mix(grout,a,j);float h=j*.004+lum(a)*.005;
// straight masonry edging with independent joints
if(d>-.025){float k=smoothstep(.001,.009,abs(fract(g.y/.71)-.5)*.71);stone=mix(grout,a*.96,k);h=k*.004+lum(a)*.003;}
// grass, exposed soil and low-height transition vegetation share a continuous world-space material
vec3 lawnCol=texture(grass,g*.85+vec2(.17,.43)).rgb;vec3 lawn2=texture(grass,g*.31+vec2(.61,.27)).rgb; lawnCol*=.91+.18*lum(lawn2);float patchiness=fb(p*7.+vec3(2,0,5));float soilMask=(1.-smoothstep(.10,.33,d))*smoothstep(.35,.70,patchiness);float gray=lum(lawnCol);vec3 dirt=vec3(gray*1.03+.08,gray*.88+.045,gray*.68+.025);lawnCol=mix(lawnCol,dirt,soilMask*.8);
float boundary=env==1?smoothstep(.10,.18,d+(fb(p*18.)-.5)*.085):step(.14,d);rgb=mix(stone,lawnCol,boundary);h=mix(h,lum(lawnCol)*.008,boundary);N=bump(N,h);
// windblown sediment and retained moisture in the first centimeters near objects and grass
float baseD=length(g)-.345;float dirtRing=(1.-smoothstep(.01,.13,baseD))*smoothstep(.30,.62,fb(p*26.));float edgeDust=(1.-smoothstep(.02,.12,abs(d-.10)))*smoothstep(.41,.72,patchiness);if(env==1)rgb=mix(rgb,rgb*vec3(.77,.73,.64),clamp(dirtRing*.44+edgeDust*.28,0.,.62));occ=skyVis(p);}
else if(kind>3.5){rgb=texture(grass,p.xz*.85+vec2(.17,.43)).rgb;rgb*=.86+.30*hash(floor(p*80.));N=normalize(mix(vec3(0,1,0),faceforward(N,-V,N),.36));occ=mix(.72,1.,clamp(p.y*35.,0.,1.));rough=1.;}
else{if(mode>0){vec3 mineral=tri(p*2.0,N);rgb=mineral;if(mode==2){float mott=fb(p*6.7+vec3(9,3,4));float stains=smoothstep(.50,.72,fb(p*13.+vec3(4,1,9)));float bottom=(1.-smoothstep(.03,.30,p.y))*wear;float collar=exp(-pow((p.y-.355)/.067,2.))*wear;rgb*=.96+.14*mott;rgb=mix(rgb,rgb*vec3(.63,.60,.52),stains*wear*.30+clamp(bottom*.92+collar*.52,0.,.85)*.78);float h=lum(mineral)*.0018+fb(p*69.)*.0002;N=bump(N,h);rough=.85;}}
if(kind>1.5)occ*=mix(.60,1.,smoothstep(.34,.53,p.y));else{occ*=mix(.58,1.,smoothstep(.008,.09,p.y));occ*=1.-.35*exp(-pow((p.y-.34)/.045,2.))*smoothstep(.09,.24,length(p.xz));}}
// Outdoor light model: diffuse sky + directional sun + ground bounce, in linear light.
float hemi=.5+.5*N.y;vec3 sky=vec3(.96,.98,1.)*(.47+.45*cloud)*hemi;vec3 bounce=vec3(.88,.87,.79)*(.25+.22*cloud)*(1.-hemi);float horizon=max(0.,1.-abs(N.y));sky+=vec3(.86,.92,.96)*.09*horizon;
float ndl=max(dot(N,sun),0.);float softness=mix(.018,.43,cloud);float visibility=1.;if(isGround)visibility=vis(p+vec3(0,.007,0),sun,softness);else if(kind<1.5)visibility=sphereVis(p+N*.006,sun,softness);
vec3 direct=mix(vec3(1.,.91,.79),vec3(1.,.98,.94),cloud)*mix(1.22,.13,cloud)*ndl*visibility;vec3 H=normalize(sun+V);float spec=pow(max(dot(N,H),0.),14.)*.018*(1.-cloud*.7)*visibility;
vec3 linear=toLinear(rgb)*((sky+bounce)*occ+direct)+vec3(spec*occ);frag=vec4(clamp(toDisplay(linear*1.16),0.,1.),1.);}
`;
