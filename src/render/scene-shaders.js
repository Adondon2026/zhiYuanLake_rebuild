const vs=`#version 300 es
precision highp float;layout(location=0)in vec3 a;layout(location=1)in vec3 n;layout(location=2)in vec3 rgb;layout(location=3)in float mat;layout(location=4)in vec3 instanceShift;uniform mat4 vp;uniform vec3 shift;uniform float tideOffset;uniform vec2 trim;uniform float wakePower;out vec3 P,N,C,L;flat out float M;void main(){L=a;vec3 tilt=vec3(trim.x,0.,trim.y);P=a+cross(tilt,a)+shift+instanceShift;if(mat==23.)P=vec3(a.x+shift.x,a.y*wakePower,a.z+shift.z);N=n+cross(tilt,n);
 if(mat==9.||mat==25.||mat==26.||mat==46.)P.y+=tideOffset;
 if(mat==52.){
   float along=dot(a.xz-vec2(-117.,-19.05),vec2(.105802,.994387));
   P.y+=tideOffset*clamp(1.+along/1.65,0.,1.);
   N=normalize(vec3(-.105802*(.27+tideOffset),1.65,-.994387*(.27+tideOffset)));
 }
 C=rgb;M=mat;gl_Position=vp*vec4(P,1.);}`;
const fs=`#version 300 es
precision highp float;in vec3 P,N,C,L;flat in float M;uniform vec3 eye,sun,ship;uniform float t,fill,realism;uniform int materialTrial;uniform int tex,waves,shadows,reflection,wake,gi,photoTone;uniform highp sampler2D bankAtlas,shipViews; uniform float wakePower,trailLength;uniform sampler2D shadowWorld,shadowShip,ambientMap,shoreA,shoreB;uniform mat4 lightWorld,lightShip;uniform int restored,localShadow,mirrorAvailable,mirrorPass;
uniform mat4 mirrorVP;
uniform sampler2D mirrorMap;uniform int isShip,baking;uniform sampler2D detail,ripple;uniform highp sampler2DArray materials;layout(location=0) out vec4 outColor;
uniform float tideOffset;uniform int refined;uniform int temporalScene;
uniform int scannedAssets;
uniform highp sampler2DArray scanMaps, plantMaps;uniform highp sampler2D canopyAtlas;
uniform highp samplerCube hdrSky;
uniform float hdrRotation;
uniform vec3 skyTint;
uniform sampler2D satelliteMap,bankProfile,campusAtlas;
uniform highp samplerCube reflectedSky;
uniform int bakedPenumbra,stoneFinish,riserBounce,directionalLight,groundFinish;
const vec2 lightingAtlasSize=vec2(1536.,768.);
const float PI=3.14159265;
 #ifdef SURFACE_BAKE
layout(location=1) out vec4 bakeAux;
vec2 octEncode(vec3 n){
 n/=max(1e-6,abs(n.x)+abs(n.y)+abs(n.z));
 vec2 p=n.xy;
 if(n.z<0.)p=(1.-abs(p.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),p));
 return p*.5+.5;
}
#endif
 uniform float photoLayers[5];
 float photoLayer(int slot,float fallback){return photoLayers[slot]<0.?fallback:photoLayers[slot];}

vec3 scannedSky(vec3 ray) {
    vec3 photo=texture(hdrSky,ray).rgb;photo=10.*photo*photo*photo;
    return mix(photo,vec3(.23,.26,.22),.07);
}
// Low-frequency diffuse response projected from the sunless environment cube.
vec3 skyIrradiance(vec3 n,float backTransmission){
    if(directionalLight==0)return skyTint*(.43+.57*max(n.y,0.));
    // Even SH bands are the same on both sides of a leaf. Only the
    // first-order band changes sign when light crosses the leaf.
    float hemisphere=1.-2.*backTransmission;
    vec3 linear=(vec3(0.054371,0.062077,0.065730)*n.x+vec3(0.384713,0.435856,0.509229)*n.y+vec3(-0.168531,-0.202484,-0.231689)*n.z)*hemisphere;
    vec3 sky=vec3(0.368843,0.421207,0.489949)+linear+vec3(0.050676,0.054942,0.057947)*(n.x*n.y)+vec3(-0.149663,-0.176496,-0.205070)*(n.y*n.z)+vec3(-0.061072,-0.065114,-0.066828)*(n.x*n.z)
       +vec3(0.013222,0.011468,0.010411)*(3.*n.y*n.y-1.)+vec3(-0.019763,-0.025533,-0.033210)*(n.x*n.x-n.z*n.z);
    vec3 ground=vec3(.095,.109,.070)*(.5-.5*n.y*hemisphere);
    return max(sky,vec3(.02))+ground;
}
vec4 shorelineMaterial(vec2 position){
    vec2 uv=(position+vec2(235.,155.))/vec2(440.,385.);
    vec4 field=texture(scanMaps,vec3(clamp(uv,0.,1.),14.));
    if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))field.a=0.;
    return field;
}
 // Alpha is now the baked geometry-edge mask; retain the old broad blend approximately.
 float shorelineBlend(vec4 local){return .93;}
vec3 fieldGrass(vec3 grain,vec4 local){
    vec3 turf=mix(vec3(.048,.083,.019),vec3(.111,.119,.050),smoothstep(.16,.81,local.g));
    float mottling=texture(scanMaps,vec3(mat2(.035,.027,-.027,.035)*P.xz,photoLayer(3,10.))).g;
    float speckle=grain.r;
    turf*=clamp(.25+1.58*mottling+.86*speckle,.52,1.39);
    float coverage=mix(.48,1.37,local.r);
    float variation=clamp(.67+.99*dot(grain,vec3(.30,.59,.11)),.65,1.21);
    if(photoLayers[3]>=0.)turf=mix(turf,pow(grain,vec3(2.2))*.78,.65);
     vec3 grass=turf*coverage*variation*mix(vec3(1.),vec3(.84,.87,.79),smoothstep(.51,.88,local.b));
    float exposed=local.a*smoothstep(.31,.70,1.-grain.g);
    return mix(grass,vec3(.103,.076,.046)*(.75+.50*grain.r),exposed*.68);
}
vec3 weatheredPaving(vec3 base,vec4 local){
    float weather=max(smoothstep(.31,.68,local.b),local.a*.72);
     if(photoLayers[4]>=0.&&weather>.08){
        vec3 trace=texture(scanMaps,vec3(P.xz*.75,photoLayers[4])).rgb;
        float grain=dot(trace,vec3(.30,.59,.11));
        base*=mix(vec3(1.),vec3(.69,.74,.66)*(.72+.56*grain),weather*.72);
     }
     return base*mix(vec3(1.025,1.025,1.015),vec3(.71,.77,.79),weather);
}
float cellHash(vec2 p){
    vec3 q=fract(vec3(p.xyx)*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
// Shared stone paving: same metre-scale staggered joints and scanned pigment.
vec3 pavingTiles(vec3 stone,vec2 st,float fw){
    vec2 cell=vec2(st.x*1.5,(st.y+.415)*2.);
    cell.x+=.5*mod(floor(cell.y),2.);
    float size=min((.5-abs(fract(cell.x)-.5))/1.5,(.5-abs(fract(cell.y)-.5))*.5);
    float fade=1.-smoothstep(.025,.20,fw);
    float joint=(1.-smoothstep(.001,.005+fw*.36,size))*fade;
    return stone*(.91+.15*cellHash(floor(cell)))*(1.-.40*joint);
}
float fieldNoise(vec2 p){
    vec2 cell=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(cellHash(cell),cellHash(cell+vec2(1,0)),f.x),
               mix(cellHash(cell+vec2(0,1)),cellHash(cell+1.),f.x),f.y);
}
void applyScan(inout vec3 base,inout vec3 n,inout float rough,out float ao){
    bool across=abs(n.x)>abs(n.z);
    bool horizontal=n.y>.45;
    vec2 p=horizontal?P.xz:(across?vec2(P.z,-P.y):vec2(P.x,-P.y));
    float layer=4.;
    float tiling=.28;
    float blend=0.;
    float next=4.;
    vec2 q;
    if(M==4.||M==27.){
        layer=0.; next=1.; tiling=.68;
        float mask=.76*fieldNoise(p*.105)+.24*fieldNoise(p*.28+87.);
        blend=smoothstep(.47,.73,mask)*.92;
    }else if(M==12.){
        layer=3.; next=2.; tiling=.48;
        float edge=fieldNoise(p*.32)+.23;
        blend=smoothstep(.20,.94,edge+.45*(fieldNoise(p*.51)-.5))*.86;
    }else if(horizontal){
        layer=3.; next=3.; tiling=.39;
    }
    vec2 warp=vec2(fieldNoise(p*.14),fieldNoise(p*.12+vec2(93,27)))-.5;
    q=p*tiling+vec2(.17,.49)+warp*((M==4.||M==27.)?.8:.18);
    vec2 uv2=p*((M==4.||M==27.)?.32:.71)+vec2(.6,.2);
    vec3 diffuse=texture(scanMaps,vec3(q,layer),.72).rgb;
    vec4 material=texture(scanMaps,vec3(q,layer+5.),1.45);
    if((M==4.||M==27.) || M>11.5){
        diffuse=mix(diffuse,texture(scanMaps,vec3(uv2,next),.72).rgb,blend);
        material=mix(material,texture(scanMaps,vec3(uv2,next+5.),1.45),blend);
    }
    base=pow(diffuse,vec3(2.2));
    vec4 broad=vec4(0.);
    if(groundFinish==1&&(M==4.||M==27.||(M==12.&&horizontal)))broad=shorelineMaterial(P.xz);
    if(M==4.||M==27.){
        vec2 broadUV=vec2(.91*p.x+.41*p.y,.91*p.y-.41*p.x)*.034;
        vec3 aerial=texture(scanMaps,vec3(broadUV,10.)).rgb;
        vec3 soil=pow(aerial,vec3(2.2));
        float value=dot(soil,vec3(.29,.59,.12));
        base=mix(soil,value*vec3(.80,.95,.70),.58)*(.49+.53*dot(diffuse,vec3(.30,.59,.11)));
    }
    float surfaceVariation=fieldNoise(p*.14+vec2(4,91));
    base*=mix(.76,1.08,surfaceVariation);
    if(groundFinish==1&&(M==4.||M==27.))base=mix(base,fieldGrass(diffuse,broad),shorelineBlend(broad));
    if(M==12.){
        base*=vec3(.66,.76,.87);
        if(groundFinish==1&&horizontal)base=weatheredPaving(base,broad);
    }
     if(M==27.&&restored==0){
         vec4 sat=texture(satelliteMap,vec2((P.x+775.)/1550.,.5-P.z/760.));
         base=mix(base,pow(sat.rgb,vec3(2.2)),sat.a*.38);
     }
    if((M==4.||M==27.))base*=vec3(.93,1.02,.96);
    vec3 tangent=horizontal?normalize(vec3(1.,-n.x/max(n.y,.5),0.)):(across?vec3(0,0,1):vec3(1,0,0));
    vec3 bitangent=horizontal?normalize(vec3(0.,-n.z/max(n.y,.5),1.)):vec3(0,-1,0);
    vec2 slope=(material.rg*2.-1.)*((M==4.||M==27.)?.20:.25);
    n=normalize(n+tangent*slope.x+bitangent*slope.y);
    if((M==12.||(M==27.&&restored==0))&&horizontal){
        float seam=abs(fract((p.y+.24)*.31)-.5);
        base*=mix(1.,.55,smoothstep(.492,.498,seam));
    }
    rough=clamp(material.b,.22,1.);
    if(groundFinish==1&&M==12.&&horizontal)rough=mix(rough,rough*.66,smoothstep(.43,.85,broad.b));
    ao=mix(1.,material.a,.62);
    if(M>10.5 && M<11.5 && !horizontal && abs(n.y)<.25){
        vec2 quayUV=vec2(.006+.988*abs(fract(P.z*.076)*2.-1.),.512+.48*clamp(1.-(P.y-tideOffset)/1.22,0.,1.));
        vec3 stone=texture(materials,vec3(quayUV,12.)).rgb;
        base=mix(base,pow(stone,vec3(2.2)),.18);
        float wetTop=.48+.38*fieldNoise(vec2(P.z*.41,7.));
        float damp=1.-smoothstep(.05,wetTop,P.y-tideOffset);
        base*=mix(vec3(1.),vec3(.43,.57,.47),damp*.82);
        rough=mix(rough,.46,damp*.68);
    }
}

float leafCutoff(float m){return m==19.?.29:.20;}
float p5(float x){float a=x*x;return a*a*x;}
vec2 envUV(vec3 d){return vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);}
vec3 env(vec3 d){
    if(directionalLight==1)return textureLod(hdrSky,d,1.0).rgb;
    if(scannedAssets==1)return scannedSky(d);
    vec3 x=texture(materials,vec3(envUV(d),7.)).rgb;return x*x;
}
vec3 roughEnvironment(vec3 ray,float roughness){
    if(directionalLight==1)return textureLod(hdrSky,ray,7.*clamp(roughness,0.,1.)).rgb;
    return env(ray);
}
vec3 daySky(vec3 source,vec3 ray){
    float horizon=1.-smoothstep(.0,.39,ray.y);
    float glow=pow(max(0.,dot(ray,sun)),12.);
    vec3 sky=10.*source*source*source;
    float clouds=smoothstep(.25,.78,sky.r);
    sky*=mix(vec3(.99,1.18,1.37),vec3(1.59,1.58,1.57),clouds);
    return mix(sky,vec3(.55,.67,.79),horizon*.22)+glow*vec3(.13,.102,.08);
}
vec3 tone(vec3 c){c=max(c,vec3(0.));if(photoTone==0)return pow(clamp(c/(1.+.22*c),0.,1.),vec3(.454545));c*=1.16;vec3 a=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(a,0.,1.),vec3(1./2.2));}
float dep(vec2 x){return x.r+x.g/255.;}
float visibility(sampler2D sm,mat4 light,vec3 p,float bias,float spread){vec4 h=light*vec4(p,1.);vec3 q=h.xyz*.5+.5;if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;vec2 d=spread/vec2(textureSize(sm,0));float z=q.z-bias;float a=step(z,dep(texture(sm,q.xy).rg));a+=step(z,dep(texture(sm,q.xy+vec2(d.x,d.y)).rg));a+=step(z,dep(texture(sm,q.xy+vec2(-d.x,d.y)).rg));a+=step(z,dep(texture(sm,q.xy+vec2(d.x,-d.y)).rg));a+=step(z,dep(texture(sm,q.xy-d).rg));return a*.2;}
float shadowAt(vec3 p,vec3 n,bool filtered){
    vec3 q=(lightShip*vec4(p,1.)).xyz*.5+.5;
    bool local=localShadow==1&&all(greaterThan(q,vec3(.009)))&&all(lessThan(q,vec3(.991)));
    if(local){
       if(filtered){
         float bias=(M==28.||M==29.)?.00125:.00072;
         return visibility(shadowShip,lightShip,p+n*.021,bias,1.35);
       }
       vec2 d=1.25/vec2(textureSize(shadowShip,0));
       float a=step(q.z-.00066,dep(texture(shadowShip,q.xy).rg));
       float b=step(q.z-.00066,dep(texture(shadowShip,q.xy+d).rg));
       float c=step(q.z-.00066,dep(texture(shadowShip,q.xy-d).rg));
       return (a+b+c)/3.;
    }
    if(filtered)return visibility(shadowWorld,lightWorld,p+n*.035,.00095,1.6);
    vec3 w=(lightWorld*vec4(p,1.)).xyz*.5+.5;
    if(any(lessThan(w,vec3(0.)))||any(greaterThan(w,vec3(1.))))return 1.;
    return step(w.z-.0008,dep(texture(shadowWorld,w.xy).rg));
}
float sunVis(vec3 p,vec3 n){return shadows==1?shadowAt(p,n,true):1.;}
float railingSun(vec3 p,vec3 n){
    if(shadows==0)return 1.;
    vec3 q=(lightShip*vec4(p+n*.022,1.)).xyz*.5+.5;
    if(localShadow==0||any(lessThan(q,vec3(.009)))||any(greaterThan(q,vec3(.991))))return sunVis(p,n);
    // Interpolate the results of four depth comparisons to avoid quantized shadow blocks.
    vec2 pixel=q.xy*vec2(textureSize(shadowShip,0))-.5;
    ivec2 cell=ivec2(floor(pixel));
    vec2 w=fract(pixel),ab,cd;
    float z=q.z-.00052;
    ab.x=step(z,dep(texelFetch(shadowShip,cell,0).rg));
    ab.y=step(z,dep(texelFetch(shadowShip,cell+ivec2(1,0),0).rg));
    cd.x=step(z,dep(texelFetch(shadowShip,cell+ivec2(0,1),0).rg));
    cd.y=step(z,dep(texelFetch(shadowShip,cell+ivec2(1,1),0).rg));
    return mix(mix(ab.x,ab.y,w.x),mix(cd.x,cd.y,w.x),w.y);
}
vec2 bridgeLightUV(vec3 panel){
    return (vec2(3.5,259.5+panel.z*256.)+
       clamp((panel.xy+vec2(6.8,.7))/vec2(96.,17.),0.,1.)*vec2(1529.,249.))/lightingAtlasSize;
}
vec2 dockLightUV(vec2 local){
    return (vec2(512.5,3.5)+clamp((local+vec2(9.,8.))/vec2(18.,8.5),0.,1.)*
        vec2(507.,251.))/lightingAtlasSize;
}
vec2 riserLightUV(vec3 receiver){
    return (vec2(1027.5,4.5+49.*receiver.z)+
        clamp(vec2((receiver.x+8.3)/16.9,receiver.y),0.,1.)*vec2(504.,40.))/lightingAtlasSize;
}
float skyVis(vec3 p){
    if(gi==0)return 1.;
    vec2 uv=(p.xz+vec2(208.,142.))/vec2(400.,260.);
    if(any(lessThanEqual(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.))))return 1.;
    vec2 aoPixels=clamp(uv*vec2(400.,260.),vec2(.5),vec2(399.5,259.5));
    vec2 occlusion=texture(ambientMap,aoPixels/lightingAtlasSize).rg;
    float blend=smoothstep(0.,.032,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
    if(directionalLight==1){
       float diffuseVisibility=min(occlusion.g,.62+.38*occlusion.r);
       return mix(1.,diffuseVisibility,blend*(1.-smoothstep(.31,2.2,p.y)));
    }
    return mix(1.,occlusion.r,blend*(1.-smoothstep(.25,6.5,p.y)));
}
vec2 parkShadow(vec2 xz){
    vec2 uv=clamp((xz+vec2(256.,200.))/512.,.002,.998);
    float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
    return mix(vec2(1.),texture(scanMaps,vec3(uv,15.),-.64).rg,smoothstep(.005,.04,edge));
}
vec3 shadedDiffuse(vec3 p,vec3 n,float ao,float vis){
    float visibility=skyVis(p);
    if(directionalLight==1){
        // Linear irradiance. Open shade keeps the colour of the available sky.
        if(p.y<1.5&&(M==39.||M==4.||M==27.||M==12.||M==44.||M==34.||M==24.)){
           vec2 park=parkShadow(p.xz);
           if(shadows==1)vis*=park.r;
           if(gi==1)visibility*=park.g;
        }
        float skyAccess=visibility*(.80+.20*visibility);
        vec3 indirect=fill*skyIrradiance(n,0.)*(.76*skyAccess);
        indirect+=vec3(.012,.013,.010)*(.28+.72*visibility);
        return indirect*ao+max(dot(n,sun),0.)*vis*vec3(2.08,1.94,1.70);
    }
    float diffuseVisibility=mix(.30,1.,visibility);
    return vec3(.028)+fill*skyIrradiance(n,0.)*diffuseVisibility*ao
        +max(dot(n,sun),0.)*vis*vec3(2.08,1.94,1.70);
}
vec3 vesselReflection(vec3 origin,vec3 ray,vec3 center,vec3 background){
    vec3 local=origin-center;
    if(any(greaterThan(abs(local.xz),vec2(13.,17.))))return background;
    vec2 direction=ray.xz+vec2(1e-7);
    vec2 side=-sign(direction)*vec2(1.08,2.52);
    vec2 travel=(side-local.xz)/direction;
    float hit=max(travel.x,travel.y);
    vec3 at=local+hit*ray;
    if(hit<0.||at.y<-.12||at.y>3.37||abs(at.x)>1.09||abs(at.z)>2.53)return background;
    bool flank=travel.x>=travel.y;
    float u=flank?(.5+at.z*(-sign(side.x))/5.4):(.5+at.x*sign(side.y)/2.4);
    vec2 tile=flank?vec2(side.x>0.?0.:1.,0.):vec2(side.y>0.?0.:1.,1.);
    vec2 st=clamp(vec2(u,(at.y+.14)/3.54),.004,.996);
    vec4 shipSample=texture(shipViews,(tile+st)*.5);
    return mix(background,pow(shipSample.rgb,vec3(2.2))/.55,shipSample.a);
}

vec2 bankAt(float x){
 return texture(bankProfile,vec2((x+182.)/362.,.5/256.)).rg*240.-140.;
}
vec3 reflectedShore(vec3 ray,vec2 q,vec3 fallback,float y){
 float nz=ray.z>=0.?max(.017,ray.z):min(-.017,ray.z);
 vec2 limits=bankAt(q.x);float bank=nz>0.?limits.y:limits.x;
 float d=(bank-q.y)/nz;
 limits=bankAt(q.x+d*ray.x);bank=nz>0.?limits.y:limits.x;
 d=(bank-q.y)/nz;
 vec2 uv=vec2((q.x+d*ray.x+182.)/362.,(y+ray.y*d+.6)/19.6);
 if(d<0.||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return fallback;
 vec4 scan=vec4(0.);
 if(nz>0.)scan=texture(shoreB,uv,.6);else scan=texture(shoreA,vec2(1.-uv.x,uv.y),.6);
 float feather=smoothstep(0.,.022,uv.x)*smoothstep(0.,.022,1.-uv.x)
     *smoothstep(0.,.035,uv.y)*smoothstep(0.,.10,1.-uv.y);
 return mix(fallback,pow(scan.rgb,vec3(2.2))/.55,scan.a*feather*.60);
}
void main(){
#ifdef SURFACE_BAKE
 bakeAux=vec4(.5,.5,1.,0.);
#endif
 if(mirrorPass==1&&P.y<.102+tideOffset)discard;vec3 n=normalize(N),v=normalize(eye-P),base=C,col;float coverage=1.;if(M==23. && (baking==1 || wake==0 || wakePower<.015))discard;float m=M==23.?9.:M>10.5?3.:M;bool rich=realism>.5;
#ifdef PLANT_SHADER
{
    vec4 plant=M==19.?texture(canopyAtlas,C.xy):texture(plantMaps,vec3(C.xy,M-17.));
    if(plant.a<(M==20.?.25:leafCutoff(M)))discard;
    bool leaf=M>=19.;
    if(leaf)coverage=smoothstep(.24,.68,plant.a);
    vec3 albedo=pow(plant.rgb,vec3(2.2))*C.z;if(leaf)albedo*=vec3(.82,.92,.77);
    float sv=sunVis(P+n*.035,n);
    float hemi=.48+.52*max(n.y,0.);
    float nl=leaf?abs(dot(n,sun))*.55+.16:max(dot(n,sun),0.);
    float interior=leaf?mix(.61,1.,smoothstep(1.2,4.3,L.y))*(.72+.28*fieldNoise(P.xz*1.8+P.y)):1.;
    if(M==20.)interior=mix(.48,1.,smoothstep(0.,.104,L.y));
    vec3 diffuseSky=skyTint*hemi;
    if(directionalLight==1){
        float access=skyVis(P);
        float crown=leaf?interior:1.;
        diffuseSky=skyIrradiance(n,leaf?.27:0.);
        float lowerCanopy=.38+.62*crown;
        vec3 indirect=.76*fill*diffuseSky*access*lowerCanopy+vec3(.019,.023,.014)*crown;
        float front=dot(n,sun);
        float direct=leaf?(.66*max(front,0.)+.30*max(-front,0.)+.16):max(front,0.);
        col=albedo*interior*(indirect+direct*sv*vec3(1.26,1.20,1.02));
    }else col=albedo*interior*(.17+fill*diffuseSky*(.38+.62*skyVis(P))+nl*sv*vec3(1.26,1.20,1.02));
    if(leaf)col+=albedo*vec3(.10,.17,.053)*pow(max(dot(-v,sun),0.),2.)*sv;
}
#else
if(M==21.){
    vec4 plant=texture(bankAtlas,C.xy);
    if(plant.a<.36)discard;
    float shade=C.y>.51?mix(.64,1.10,smoothstep(.02,.84,(.981-C.y)*2.13)):1.;
    col=pow(plant.rgb,vec3(2.29))*C.z*shade;
}else if(M==44.||M==45.){
    vec3 grain=texture(scanMaps,vec3(P.xz*.48,M==45.?1.:3.)).rgb;
    col=C*(.65+grain.g)*shadedDiffuse(P,n,1.,shadowAt(P,n,false));
}else if(M==24.){
 vec4 im=texture(satelliteMap,vec2((P.x+775.)/1550.,(.5-P.z/760.)));
 vec3 sat=mix(vec3(.081,.125,.041),pow(im.rgb,vec3(2.2))*.78,im.a);
 vec3 turf=texture(scanMaps,vec3(P.xz*.064,10.)).rgb;
 float park=1.-smoothstep(.72,1.04,length((P.xz+vec2(4.,0.))/vec2(248.,238.)));
 vec3 grass=vec3(.109,.155,.050)*(.62+1.1*turf.g);
 col=mix(sat,grass*parkShadow(P.xz).r,park);
 }else if(M==30.){
 float layer=floor(C.z+.5);
 vec2 slot=vec2(mod(layer,4.),floor(layer/4.));
 vec2 texel=vec2(.007)+.986*fract(C.xy);
 vec2 coord=(slot+texel)*vec2(.25,.50);
 vec3 facade=pow(textureGrad(campusAtlas,coord,dFdx(C.xy)*vec2(.25,.50),dFdy(C.xy)*vec2(.25,.50)).rgb,vec3(2.2));
 if(restored==0)col=facade*(.70+.74*max(0.,dot(n,sun)));
 else{
    float vis=sunVis(P,n);
    vec3 light=shadedDiffuse(P,n,1.,vis);
    col=facade*light;
    if(layer<4.&&abs(n.y)<.42){
      vec2 bays=C.xy*4.,f=fract(bays),fw=min(fwidth(bays),vec2(.55));
      vec2 edge=abs(f-vec2(.5,.54));
      vec2 halfPane=layer==2.?vec2(.385,.33):vec2(.355,.302);
      vec2 mask=1.-smoothstep(halfPane-.5*fw,halfPane+.5*fw+.002,edge);
      float room=cellHash(floor(bays)+floor(P.y*.12));
      float glass=mask.x*mask.y;
      float bar=1.-smoothstep(.012,.026+fw.x*.6,edge.x);
      vec3 brick=texture(scanMaps,vec3(bays*1.55,16.)).rgb;
      vec3 wall=layer==0.?vec3(.19,.060,.039)*(.58+brick.r):vec3(.365,.352,.302);
      if(layer==2.)wall=mix(vec3(.242,.097,.060),vec3(.357,.332,.292),step(.78,room));
      float frame=smoothstep(.395,.45,edge.x)+1.-smoothstep(.045,.09,f.y);
      wall=mix(wall,vec3(.48,.46,.41),clamp(frame,0.,1.)*.48);
      vec3 reflected=roughEnvironment(reflect(-v,n),.27);
      vec3 glazing=vec3(.009,.016,.020)+reflected*(.063+.12*room);
      float blinds=step(.78,room)*(1.-smoothstep(.21,.24,f.y-.42*room));
      glazing+=light*vec3(.128,.12,.098)*blinds;
      glazing=mix(glazing,vec3(.105,.116,.115)*light,.65*bar);
      col=mix(wall*light,glazing,glass);
    }
 }
  }else if(M==39.){
  // Distant lawn uses the same scanned colours with a cheaper diffuse material.
  vec2 p=P.xz,uv=mat2(.91,.41,-.41,.91)*p*.033;
  vec3 grain=texture(scanMaps,vec3(p*.55,photoLayer(3,0.))).rgb;
  vec3 tones=pow(texture(scanMaps,vec3(uv,10.)).rgb,vec3(2.2));
  float value=dot(tones,vec3(.29,.59,.12));
  vec3 grass=mix(tones,value*vec3(.80,1.04,.71),.56)*(.48+.56*grain.g);
  if(groundFinish==1){
    vec4 local=shorelineMaterial(P.xz);
    grass=mix(grass,fieldGrass(grain,local),shorelineBlend(local));
  }
  float vis=shadows==1?shadowAt(P,n,false):1.;
  col=grass*shadedDiffuse(P,n,1.,vis);
}else if(M==38.){
  // At distance each row of stone spindles is a single cutout strip.
  float h=clamp(C.y,0.,1.);
  float belly=(h-.52)*5.4;
  float width=.126+.145*exp(-belly*belly)
       +.075*(1.-smoothstep(.11,.24,min(h,1.-h)));
  float profile=abs(fract(C.x)-.5);
  float pixel=min(.16,fwidth(C.x)*.45);
  if(profile>width+pixel*.52)discard;
  if(dot(n,v)<0.)n=-n;
  float form=1.-.29*smoothstep(.058,width,profile);
  float vis=shadows==1?shadowAt(P,n,false):1.;
  col=vec3(.50,.48,.43)*shadedDiffuse(P,n,1.,vis)*form;
}else if(M==37.){
  // Warm brick piers and sills with individually varied recessed glass.
  vec2 panel=C.xy*4.,cell=floor(panel),local=fract(panel);
  vec2 width=fwidth(panel);
  vec2 d=abs(local-vec2(.51,.46));
  vec2 opening=1.-smoothstep(vec2(.289,.301)-width*.18,vec2(.329,.341)+width*.24,d);
  float windowArea=opening.x*opening.y;
  float sill=smoothstep(.104,.132,local.y)*(1.-smoothstep(.170,.195,local.y))*opening.x;
  float pilaster=smoothstep(.38,.49,d.x);
  vec3 brick=vec3(.235,.099,.079)*(1.+.11*fieldNoise(P.xz*1.42+P.y*.77)-.16*pilaster);
  vec3 glazing=mix(vec3(.040,.048,.051),vec3(.11,.134,.138),cellHash(cell+18.));
  glazing+=vec3(.09)* (1.-smoothstep(.012,.030+width.x*.16,d.x));
  float cornice=smoothstep(15.45,15.80,P.y)*(1.-smoothstep(16.10,16.45,P.y));
  vec3 material=mix(mix(brick,glazing,windowArea),vec3(.53,.48,.42),max(sill*.71,cornice));
  col=material*shadedDiffuse(P,n,1.,sunVis(P,n));
}else if(M==31.){
  // Blue-grey stone bands frame the broad pale pavement panels.
  vec2 panel=C.xy/vec2(3.42,3.64);
  vec2 edge=.5-abs(fract(panel)-.5),fw=fwidth(panel);
  float gap=min(edge.x,edge.y),aa=max(fw.x,fw.y);
  float slate=smoothstep(.026-aa,.026+aa,gap)*(1.-smoothstep(.059-aa,.059+aa,gap));
  float grout=1.-smoothstep(.0025,.005+aa*.32,gap);
  float trim=1.-smoothstep(.020,.028+aa*.25,gap);
  float panelFade=1.-smoothstep(.07,.30,aa);
  // Charlotte Baglioni / Poly Haven, Concrete Pavement 02, CC0.
  // https://polyhaven.com/a/concrete_pavement_02
  vec4 scan=texture(scanMaps,vec3(C.xy*vec2(.83,.93)+vec2(.38,.71),12.),-.28);
  vec3 surface=pavingTiles(pow(scan.rgb,vec3(2.2))*vec3(.95,1.05,1.15),C.xy,max(fwidth(C.x),fwidth(C.y)));
  vec2 bake=vec2(1.,0.);
  if(bakedPenumbra==1||stoneFinish==1)bake=texture(ambientMap,bridgeLightUV(C)).rg;
  float slateWear=stoneFinish==1 ? (.89-.24*bake.g) : 1.;
  surface=mix(surface,surface*vec3(1.04,.96,.82),trim*panelFade);
  surface=mix(surface,surface*vec3(.32,.47,.62),slate*panelFade*slateWear);
  surface*=1.-.23*grout*panelFade;
  if(stoneFinish==1){
    float pores=(scan.a-.5)*.36;
    float damp=smoothstep(.11,.57,bake.g);
    float joint=(1.-smoothstep(.006,.016+aa*.54,gap))*panelFade;
    surface*=mix(vec3(1.012),vec3(.61,.67,.66),damp)*(1.+pores-.095*joint);
  }
  if(groundFinish==1)surface=weatheredPaving(surface,shorelineMaterial(P.xz));
  float vis=bakedPenumbra==1&&shadows==1?railingSun(P,n):sunVis(P,n);
  col=surface*(restored==1?shadedDiffuse(P,n,1.,vis):vec3(.40+1.52*max(0.,dot(n,sun))*vis));
 }else if(M==36.||M==52.||M==40.||M==41.||M==43.){
  if((M==40.||M==43.)&&stoneFinish==0){
    vec3 facet=normalize(cross(dFdx(P),dFdy(P)));
    n=dot(n,facet)>=0.?facet:-facet;
  }
  vec2 axis=normalize(vec2(.33,.94));
  vec2 q=vec2(dot(P.xz,axis),abs(n.y)>.6?dot(P.xz,vec2(axis.y,-axis.x)):P.y);
  bool finish=stoneFinish==1&&M!=36.;
  vec3 albedo;
  if(M==43.){
     vec3 baseStone=vec3(.507,.495,.443);
     if(finish){
        // Concrete Pavement 02 (Charlotte Baglioni, Poly Haven, CC0), cropped to aggregate.
        vec2 phase=fract((P-L).xz*.263);
        float grit=texture(scanMaps,vec3(C.xy+phase,photoLayer(2,13.))).r;
        float patina=(1.-smoothstep(.14,.30,L.y))*.13;
        albedo=baseStone*vec3(.89,.93,.94)*(.97+(grit-.58)*.62-patina);
     }else albedo=baseStone*mix(vec3(1.),pow(texture(scanMaps,vec3(q*.82,4.)).rgb,vec3(2.2))*1.6,.31);
  }else{
     vec3 stone=pow(texture(scanMaps,vec3(q*(finish?1.36:.82),photoLayer(2,4.))).rgb,vec3(2.2));
     albedo=C*mix(vec3(1.),stone*1.6,.31);
     if(finish){
        float luma=dot(stone,vec3(.30,.59,.11));
        albedo=C*vec3(.89,.94,.96)*(.78+.49*luma);
     }
  }
  float vis=(M==36.||M==52.)?sunVis(P,n):railingSun(P,n);
  float seat=M==43.?1.-.24*(1.-smoothstep(.119,.223,L.y))-.11*smoothstep(.743,.807,L.y):1.;
  col=albedo*shadedDiffuse(P,n,seat,vis);

}else if(M==54.){
   // Existing single- and three-tier embankments, with an inset mortar line.
   float s=C.x+.43*C.z;
   vec2 uv=vec2(s,abs(n.y)>.6?C.y:P.y);
   vec4 slab=texture(scanMaps,vec3(uv*.67,12.));
   vec3 grit=texture(scanMaps,vec3(uv*1.25,13.)).rgb;
   vec3 grey=mix(vec3(.372,.355,.304),pow(slab.rgb,vec3(2.2)),.44);
   float variation=cellHash(vec2(floor(s),C.z));
   float pixel=fwidth(s);
   float seam=.5-abs(fract(s)-.5);
   float joint=(1.-smoothstep(.002,.008+.30*pixel,seam))*(1.-smoothstep(.04,.23,pixel));
   float waterline=P.y-(.10+tideOffset);
   float damp=1.-smoothstep(.015,.18,waterline-.065*fieldNoise(uv*vec2(1.4,4.))-.04*(grit.r-.5));
   grey*=.87+.19*variation-.44*joint;
   if(stoneFinish==1){
      grey*=.96+.60*(grit.r-.54)+.20*(slab.a-.49);
      grey*=mix(vec3(1.),vec3(.36,.43,.34),damp);
   }
   float shade=1.-.36*(1.-smoothstep(0.,.085,C.y))*(1.-abs(n.y));
   vec3 lit=shadedDiffuse(P,n,shade,railingSun(P,n));
   if(riserBounce==1)lit+=vec3(.043,.042,.035)*(1.-max(0.,n.y));
   col=grey*lit;


}else if(M==55.){
   vec2 q=vec2(dot(P.xz,normalize(vec2(-n.z,n.x))),P.y);
   vec4 slab=texture(scanMaps,vec3(q*.66,12.));
   float grain=texture(scanMaps,vec3(q*1.6,13.)).r;
   float gap=.5-abs(fract(q.x+.15)-.5);
   float seam=1.-smoothstep(.002,.006+.27*fwidth(q.x),gap);
   float wet=1.-smoothstep(.10,.30,P.y-tideOffset);
   vec3 stone=mix(vec3(.30,.28,.25),pow(slab.rgb,vec3(2.2)),.48);
   if(stoneFinish==1)stone*=.96+.72*(grain-.54)-.48*wet;
   col=stone*(1.-.50*seam)*shadedDiffuse(P,n,1.,railingSun(P,n));
}else if(M==53.){
   // Triplanar aggregate keeps the close-up bollards free of polar seams.
   vec3 w=pow(abs(n),vec3(4.));w/=max(.001,w.x+w.y+w.z);
   vec3 q=P*2.12;
   float fleck=dot(w,vec3(texture(scanMaps,vec3(q.yz,photoLayer(2,13.))).r,
                          texture(scanMaps,vec3(q.xz,photoLayer(2,13.))).r,
                          texture(scanMaps,vec3(q.xy,photoLayer(2,13.))).r));
   float grain=stoneFinish==1?clamp(.96+1.3*(fleck-.57),.50,1.36):1.;
   vec3 albedo=C*vec3(.82,.83,.83)*grain;
   float occ=.67+.33*smoothstep(-.72,.12,n.y);
   col=albedo*shadedDiffuse(P,n,occ,railingSun(P,n));
   col+=albedo*.033*(1.-abs(n.y));
}else if(M>=48.&&M<=51.){
   // The first two attributes are metres along/across the quay, not colour.
   bool plaza=M==48.,lower=M==51.,under=M==50.;
   bool horizontal=abs(n.y)>.61;
   vec2 st=vec2(C.x,horizontal?C.y:P.y);
   float u=C.x,reach=C.z;
   float wy=.1+tideOffset;
   // Broad weathering comes from the existing photo sample below.
   vec2 uv=st*vec2(.83,.93)+vec2(.38,.71);
   vec4 scan=texture(scanMaps,vec3(uv,12.),-.28);
   float grain=texture(scanMaps,vec3(st*1.68+vec2(.32,.52),13.),-.12).r;
   vec4 rock=texture(scanMaps,vec3(st*.75,photoLayer(1,4.)));
   vec3 baseStone=pow(scan.rgb,vec3(2.2));
   float fw=max(fwidth(st.x),fwidth(st.y));
   float fade=1.-smoothstep(.025,.20,fw);
   float macro=dot(scan.rgb,vec3(.30,.59,.11));
    float mottled=mix(rock.r,grain,.55);
   vec3 stone;
   float ao=1.,vis=railingSun(P,n),wet=0.;
   if(plaza){
      float band=1.-smoothstep(.238,.251+fw*.24,abs(mod(u+.17,2.)-1.));
      band*=smoothstep(-2.46,-2.43,C.y)*(1.-smoothstep(-.86,-.83,C.y));
      stone=pavingTiles(baseStone*vec3(.95,1.05,1.15),st,fw);
      stone*=mix(vec3(1.),vec3(.42,.47,.51),band);
      if(groundFinish==1)stone=weatheredPaving(stone,shorelineMaterial(P.xz));
   }else{
      float along=u+.47+(lower?.39:0.);
      float id=cellHash(vec2(floor(along),lower?2.:4.));
      float gap=abs(fract(along)-.5);
      gap=.5-gap;
      float seam=(1.-smoothstep(.0016,.0055+fw*.32,gap))*fade;
      float bevel=(1.-smoothstep(.005,.013+fw*.32,gap))*fade;
      float back=horizontal?1.-smoothstep(.003,.010+fw*.3,abs(C.y+.408)):0.;
      float micro=stoneFinish==1?clamp(.99+.9*(grain-.56)+.28*(scan.a-.47),.55,1.45):1.;
      float grit=dot(rock.rgb,vec3(.30,.59,.11));
      stone=mix(vec3(.39,.379,.344),baseStone,.42)*vec3(.94,.99,1.03);
      stone*=micro*(.85+.22*id+.19*(macro-.45)+.49*(grit-.53));
      if(lower)stone*=vec3(.77,.76,.72);
      float stain=rock.g;
      float trace=grain;
      float level=wy+.030+.084*stain+.036*mottled+.024*(trace-.5);
      if(stoneFinish==1){
        wet=1.-smoothstep(level-.034,level+.025,P.y);
        float film=1.-smoothstep(wy+.005,wy+.043+.012*grain,P.y);
        float weep=(1.-smoothstep(.01,.068,gap))*smoothstep(.25,.78,trace)*fade;
        float lichen=smoothstep(.44,.76,.40*trace+.34*mottled+.26*stain);
        stone*=mix(vec3(1.),vec3(.46,.52,.44),wet);
        stone=mix(stone,stone*vec3(.46,.70,.39),wet*lichen*.92);
        float pores=smoothstep(.53,.73,trace*.33+mottled*.37+grain*.3);
        float scale=1.-smoothstep(.002,.013,abs(level-P.y+.010*pores));
        stone*=1.-.22*weep-.26*film;
        stone+=vec3(.065,.062,.051)*scale*pores*fade;
      }
      stone*=1.-.58*max(seam,back)-.11*bevel;
      stone+=vec3(.038)*max(0.,bevel-seam)*(1.-wet);
      if(under||lower){
         float recess=under?1.-smoothstep(.0,.26,C.y):smoothstep(.09,.34,P.y);
         ao=1.-reach*(.18+.42*recess);
         vis*=1.-reach*.98;
      }
   }
   vec2 delta=vec2(mod(u+1.,2.)-1.,C.y+.605);
   float contact=length(delta);
   if(shadows==1&&n.y>.95&&abs(u)>5.05&&u<20.85&&u> -10.85&&contact<.68){
      // Local sphere shadows have finer detail than the lake-wide depth map.
      float slope=.013*sign(u)*max(abs(u)-4.,0.)+reach*.0074*(u-15.);
      vec2 plan=mat2(.994387,-.105802,.105802,.994387)*vec2(-delta.x,-delta.y-slope*delta.x);
      vec3 d=vec3(plan.x,.252,plan.y);
      float r=length(d-sun*max(0.,dot(d,sun)));
      float soft=.008+.5*min(.02,fw);
      float ball=smoothstep(.215-soft,.215+soft,r);
      vis=mix(ball,min(ball,vis),smoothstep(.43,.66,contact));
   }
   if(gi==1&&horizontal&&abs(u)>5.05&&u<20.85&&u> -10.85){
      ao*=.40+.60*smoothstep(.17,.40,contact);
      stone*=.62+.38*smoothstep(.17,.235,contact);
   }
   vec3 light=shadedDiffuse(P,n,ao,vis);
   if(riserBounce==1&&n.y<.45)light+=vec3(.047,.052,.044)*(.6+.4*ao);
   col=stone*light;
   #ifdef SURFACE_BAKE
   bakeAux=vec4(octEncode(n),0.,clamp(wet*ao,0.,1.));
#else
   col+=vec3(.020,.023,.019)*wet*pow(1.-max(0.,dot(n,v)),3.)*ao;
#endif


}else if(M==47.){
   vec2 st=mat2(.9944,.1058,-.1058,.9944)*(P.xz-vec2(-117.,-19.05));
   float arc=st.y+2.28-.0068*(st.x-6.2)*(st.x-6.2);
   vec3 stone=pow(texture(scanMaps,vec3(st*.58,12.)).rgb,vec3(2.2))*vec3(1.02,1.12,1.24);
   if(P.y<.56&&n.y>.5){
     float stripe=1.-smoothstep(.13,.17,abs(fract((st.x+.17)/2.)-.5));
     float inset=smoothstep(.055,.18,arc)*(1.-smoothstep(-.32,-.19,st.y-.0065*pow(max(0.,abs(st.x)-4.),2.)));
     stone*=1.-.65*stripe*inset;
   }
   if(n.y<.5)stone*=.76;
   float vis=shadows==1?railingSun(P,n):1.;
   vec3 illumination=shadedDiffuse(P,n,1.,vis);
   if(n.y<.5&&riserBounce==1)illumination+=vec3(.15,.143,.125);
   col=stone*illumination;
}else if(M==34.||M==42.){
   vec2 st=mat2(.9944,.1058,-.1058,.9944)*(P.xz-vec2(-117.,-19.05));
  bool tread=n.y>.58,inPatch=abs(st.x)<8.98&&st.y>-7.99&&st.y<.49;
  vec2 bake=vec2(1.,0.);
  if(M==42.){
    if(riserBounce==1||stoneFinish==1)bake=texture(ambientMap,riserLightUV(C)).rg;
  }else if(inPatch&&(bakedPenumbra==1||stoneFinish==1)){
    bake=texture(ambientMap,dockLightUV(st)).rg;
  }
  vec2 q=vec2(st.x*1.72,abs(n.y)>.5?st.y*2.05:P.y*4.25);
  q.x+=.5*mod(floor(q.y),2.);
  vec2 fw=fwidth(q),edges=.5-abs(fract(q)-.5);
  float mortar=1.-min(smoothstep(.010,.030+fw.x*.25,edges.x),smoothstep(.011,.029+fw.y*.25,edges.y));
  mortar*=1.-smoothstep(.13,.70,max(fw.x,fw.y));
  vec2 coord=abs(n.y)>.45?st:vec2(st.x,P.y);
  vec3 stone;
  float wet,grain;
  if(stoneFinish==1){
    vec2 scanCoord=coord*vec2(.57,abs(n.y)>.45?.64:.36)+vec2(.23,.41);
    vec4 slab=texture(scanMaps,vec3(scanCoord,12.));
    stone=pow(slab.rgb,vec3(2.2))*vec3(1.29,1.35,1.37);
    grain=slab.a;
    float damp=smoothstep(.16,.60,bake.g);
    wet=max(1.-smoothstep(.17,.60,P.y-tideOffset+.035*(grain-.5)),.74*damp);
    float tone=cellHash(floor(q)+.7)-.5;
    stone*=1.+tone*.21+.24*(grain-.5);
    mortar*=.58-.29*damp;
  }else{
    vec3 closeStone=pow(texture(materials,vec3(coord*.44,14.)).rgb,vec3(2.2));
    stone=mix(closeStone,pow(texture(scanMaps,vec3(st*.42,4.)).rgb,vec3(2.2)),.29);
    wet=1.-smoothstep(.17,.60,P.y-tideOffset+.09*fieldNoise(st*3.));
    grain=fieldNoise(st*1.7);
  }
  float vis=bakedPenumbra==1&&tread&&inPatch&&shadows==1?bake.r:sunVis(P,n);
  vec3 light=restored==1?shadedDiffuse(P,n,1.,vis):vec3(.45+1.33*max(0.,dot(n,sun))*vis);
  if(M==42.&&riserBounce==1)light+=vec3(.43,.42,.38)*bake.r;
  if(groundFinish==1)stone=weatheredPaving(stone,shorelineMaterial(P.xz));
  col=stone*(.80+.16*grain-.28*mortar)*mix(vec3(1.),vec3(.45,.47,.40),wet)*light;
}else if(M==32.){
 vec2 axis=normalize(vec2(.33,.94)),q=vec2(dot(P.xz,axis),dot(P.xz,vec2(axis.y,-axis.x)));
 float row=floor(q.x*.97);
 vec2 seam=abs(fract(vec2(q.x*.97,q.y*1.43+mod(row,2.)*.5))-.5);
 float seamFade=1.-smoothstep(.05,.50,max(fwidth(q.x),fwidth(q.y)));
 vec3 grit=pow(texture(scanMaps,vec3(q*.38,photoLayer(1,4.))).rgb,vec3(2.2));
 float wet=1.-smoothstep(.14,.80,P.y-tideOffset+.22*(dot(grit,vec3(.30,.59,.11))-.35));
 float cell=floor(C.z+.5);
 vec2 uv=(vec2(mod(cell,4.),floor(cell/4.))+mix(vec2(.006),vec2(.994),clamp(C.xy,0.,1.)))*vec2(.25,.50);
 vec3 baked=pow(texture(campusAtlas,uv).rgb,vec3(2.2));
 col=grit*(.86-.22*max(smoothstep(.46,.497,seam.x),smoothstep(.46,.497,seam.y))*seamFade)
     *mix(vec3(1.),vec3(.54,.61,.53),wet)*(restored==1?baked:vec3(.51));
 if(directionalLight==1){
    // Across the soffit, the two openings subtend less space towards the centre.
    float width=C.z<6.5?15.:14.5;
    vec2 sides=max(vec2(C.y,1.-C.y)*width,vec2(0.));
    float height=max(.20,P.y-.10-tideOffset);
    vec2 opening=vec2(height)/sqrt(sides*sides+height*height);
    col*=vec3(.19,.22,.20)+vec3(.83,.84,.91)*dot(opening,vec2(.57));
 }
}else if(M==28.||M==29.){
 vec2 q=vec2(dot(P.xz,normalize(vec2(.32,.95))),P.y);
 vec3 stone=pow(texture(scanMaps,vec3(q*.39,photoLayer(1,4.))).rgb,vec3(2.2));
 float row=floor(q.y/.33),u=q.x/.64+.5*mod(row,2.);
 float seam=max(smoothstep(.473,.490,abs(fract(u)-.5)),smoothstep(.461,.488,abs(fract(q.y/.33)-.5)));
 float mask=1.-smoothstep(.13,.6,max(fwidth(u),fwidth(q.y/.33)));
 float waterline=smoothstep(.12,.42,P.y-tideOffset+.12*(dot(stone,vec3(.30,.59,.11))-.35));
 float arch=M==29.?1.20:.84;
 col=stone*arch*(1.-.31*seam*mask)*mix(vec3(.45,.47,.37),vec3(1.),waterline)
    *(restored==1?shadedDiffuse(P,n,1.,sunVis(P,n)):vec3(.44+1.6*max(0.,dot(n,sun))*sunVis(P,n)));
 }else if(M==25.||M==26.){
  vec2 local=mat2(.9944,.1058,-.1058,.9944)*(P.xz-vec2(-117.,-19.05));
  bool top=n.y>.45;
  vec2 materialUV=top?local*2.:vec2(dot(local,normalize(vec2(-n.z,n.x)+vec2(.001))),L.y)*2.;
  vec2 cell=local*2.,f=fract(cell)-.5;
  float id=cellHash(floor(cell)+5.);
  // Packed luminance, tangent normal XY and roughness in one sample.
  vec4 detail;
  if(photoLayers[0]>=0.)detail=texture(scanMaps,vec3(materialUV,photoLayers[0]));
  else{
     vec3 a=texture(materials,vec3(materialUV*.55,13.)).rgb;
     vec3 b=texture(materials,vec3(materialUV*.42+.1*id,15.)).rgb;
     detail=vec4(clamp(.25+.55*b.b+.20*a.b,0.,1.),a.rg,.58);
  }
  vec3 tangent=top?vec3(.994,0.,-.106):normalize(cross(vec3(0.,1.,0.),n));
  vec3 bitangent=normalize(cross(n,tangent));
  n=normalize(n+.26*(tangent*(detail.g-.5)+bitangent*(detail.b-.5)));
  float rim=max(abs(f.x),abs(f.y)),corner=length(abs(f)-.5);
  float aa=clamp(max(fwidth(cell.x),fwidth(cell.y)),.002,.23);
  float edge=1.-smoothstep(.005,.018+aa,abs(rim-.412));
  float plug=1.-smoothstep(.067-aa*.32,.080+aa*.45,corner);
  float film=1.-smoothstep(.12,.27+.035*(detail.r-.5),L.y);
  float rough=clamp(.48+.44*detail.a-.13*film,.44,.88);
  vec3 tint=mix(vec3(.023,.052,.116),vec3(.034,.074,.153),id);
  tint*=.67+.66*detail.r;
  if(top){
    tint*=1.-.10*edge-.21*plug-.22*smoothstep(.44,.495,rim);
    tint=mix(tint,tint*vec3(.68,.73,.78),smoothstep(.35,.48,rim)*.35);
  }else{
    tint*=.82+.10*smoothstep(.35,.41,L.y);
    tint=mix(tint,tint*vec3(.42,.65,.72),.63*film);
  }
  float vis=sunVis(P,n);
  float shine=pow(max(dot(n,normalize(v+sun)),0.),mix(80.,16.,rough))*.022;
  float specF=.027+.10*p5(1.-clamp(dot(n,v),0.,1.));
  col=tint*shadedDiffuse(P,n,1.,vis);
  col+=roughEnvironment(reflect(-v,n),rough)*specF*(1.-.75*rough)+vis*shine;
 }else if(M==46.){
    float vis=sunVis(P,n);
    float grain=photoLayers[0]>=0.?texture(scanMaps,vec3(P.xz*2.,photoLayers[0])).r:texture(materials,vec3(P.xz*.83,15.)).b;
    col=C*shadedDiffuse(P,n,1.,vis)*(.77+.38*grain);
    col+=vec3(.026)*vis*pow(max(0.,dot(n,normalize(v+sun))),28.);
 }
#ifndef SOLID_SHADER
 else if(m>8.5){vec2 q=P.xz,ds=q-ship.xz;if(!rich){col=vec3(.08,.17,.18);}else{
// Band velocities are in metres per second. The short ripples travel more slowly.
vec2 mainUV=(q-vec2(.26,.57)*t)/9.43;
vec2 detailUV=(q-vec2(-.09,.30)*t)/5.37;
vec4 band=texture(materials,vec3(mainUV,16.));
vec4 secondary=texture(materials,vec3(detailUV,16.));
vec3 w1=band.rgb,w2=secondary.rgb;
float distanceFade=smoothstep(8.,112.,length(eye-P));
float wind=.50+.53*fieldNoise(q*.079+vec2(.02,-.064)*t);
vec2 slope=(band.rg-.502)*.119+(secondary.ba-.502)*.084;
slope+=mat2(.48,.877,-.877,.48)*(secondary.rg-.502)*.058;
slope*=wind*(1.-.40*distanceFade);
if(waves==0)slope=vec2(0.);
vec2 dock=mat2(.9944,.1058,-.1058,.9944)*(q-vec2(-117.,-19.05));
float lee=1.;
if(abs(dock.x)<8.&&abs(dock.y-3.25)<7.5){
   vec2 apron=max(abs(dock-vec2(0.,1.25))-vec2(4.,1.25),0.);
   vec2 left=max(abs(dock-vec2(-2.5,4.5))-vec2(1.5,2.),0.);
   vec2 right=max(abs(dock-vec2(2.5,4.5))-vec2(1.5,2.),0.);
   float edge=min(length(apron),min(length(left),length(right)));
   lee=smoothstep(.025,1.25,edge);
   slope*=.29+.71*lee;
}
float underLip=0.;
if(refined==1&&dock.x>4.3&&dock.x<22.&&abs(dock.y)<4.){
   float s=clamp((dock.x-9.03)/11.73,0.,1.);
   float wall=.01+.0065*(dock.x-4.)*(dock.x-4.)-.131*4.*s*(1.-s);
   float amount=smoothstep(4.35,9.,dock.x)*(1.-smoothstep(21.87,22.,dock.x));
   float d=max(0.,dock.y-wall);
   underLip=amount*(1.-smoothstep(.03,.54-.64*tideOffset,d));
   slope*=1.-.54*underLip;
}

float aeration=0.;
if(wake==1 && abs(ds.x)<12. && ds.y> -3.2 && ds.y<min(32.6,trailLength+2.6)){
    vec2 wakeUV=(ds+vec2(12.,3.25))/vec2(24.,36.);
    vec3 field=texture(materials,vec3(wakeUV,10.)).rgb;
    float history=1.-smoothstep(trailLength+1.,trailLength+2.6,ds.y);
    slope+=(field.rg-128./255.)*(.75+.27*w1.b)*wakePower*history;
    aeration=field.b*wakePower*history;
    slope+=aeration*(w2.gr-.5)*.38;
}
if(M==23.)slope+=N.xz*wakePower;
n=normalize(vec3(slope.x,1.,slope.y));
float nv=max(dot(n,v),0.);float fres=.0204+.9796*p5(1.-nv);vec3 rr=reflect(-v,n),ref=vec3(0.);
vec4 planar=vec4(0.);
 float mirrorCoverage=0.;
if(reflection==1){
    if(mirrorAvailable==1){
       vec4 clip=mirrorVP*vec4(P.x,.10+tideOffset,P.z,1.);
       vec2 raw=clip.xy/max(.001,clip.w)*.5+.5;
       float distortion=mix(.37,.20,distanceFade);
       vec2 uv=raw+slope*vec2(.55,1.4)*distortion;
       if(clip.w>.04&&all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))){
          planar=texture(mirrorMap,uv);
          // Filtering against transparent black weights RGB by coverage.
          if(planar.a>.001)planar.rgb=clamp(planar.rgb/planar.a,0.,1.);
          float edge=smoothstep(0.,.065,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
          mirrorCoverage=edge;planar.a*=edge;
       }
    }
    if(planar.a>.993)ref=pow(planar.rgb,vec3(2.2))/.55;
    else{
       vec3 dome=daySky(textureLod(reflectedSky,rr,3.9+wind).rgb,rr)*vec3(.84,.88,.85);
       if(directionalLight==0)dome=roughEnvironment(rr,.17+.15*wind);
       ref=mirrorCoverage>.99?dome:mix(reflectedShore(rr,q,dome,P.y),dome,mirrorCoverage);
       if(planar.a>.001)ref=mix(ref,pow(planar.rgb,vec3(2.2))/.55,planar.a);
    }
 }else fres=0.;
float occ=1.-smoothstep(.77,1.60,length(ds/vec2(1.16,2.7)));vec2 fieldUV=clamp((q+vec2(182.,140.))/vec2(362.,253.),vec2(.002),vec2(.998));
 vec3 depths=texture(bankProfile,vec2(fieldUV.x,(1.+fieldUV.y*255.)/256.)).rgb;
 float wet=1.-smoothstep(.18,3.0,depths.r*18.);float vSun=shadows==1?shadowAt(P,n,false):1.; float crossBridge=dot(q,vec2(.940,-.342));
 float spanBridge=dot(q,vec2(.342,.940));
 float shadowUnder=max(1.-smoothstep(5.4,9.15,abs(crossBridge+23.9)),1.-smoothstep(4.7,8.5,abs(crossBridge+.1)));
 shadowUnder*=smoothstep(-5.,6.,spanBridge)*(1.-smoothstep(64.,79.,spanBridge));
 float sh=mix(.64,1.,vSun)*(1.-.30*shadowUnder);
float rippleL=.30+.98*w1.b+.37*w2.b;float transmission=exp(-1.08*max(0.,depths.g*2.65+tideOffset))*smoothstep(-182.,-174.,q.x);
 vec3 water;
 if(groundFinish==1){
   water=mix(vec3(.036,.066,.050),vec3(.099,.113,.061),transmission*.83)*(.90+.10*rippleL);
 }else{
   water=mix(vec3(.041,.066,.029),vec3(.109,.126,.061),transmission*.83)*(.88+.12*rippleL);
 }
 water*=(1.-occ*.24)*(.66+.34*lee);if(directionalLight==1){
    // The baked blue channel integrates solar visibility at water level and diffuse sky.
    float waterLight=shadows==1?depths.b:1.;
    if(q.x< -176.){
       float westShade=max(1.-smoothstep(5.9,6.9,abs(q.x+179.8)),1.-smoothstep(4.9,5.7,abs(q.x+379.8)));
       waterLight=mix(waterLight,1.-.89*westShade,smoothstep(176.,182.,-q.x));

    }
    float skyOcclusion=1.-(1.-waterLight)*shadowUnder*(1.-planar.a)*.87;
    col=mix(water*waterLight,ref*skyOcclusion,fres*.89);
 }else col=mix(water,ref*vec3(.94,.98,.92),fres*(restored==1?.86:.70))*sh;
col*=1.-.38*underLip;
float sunDot=max(dot(rr,sun),0.);col+=vec3(2.43,2.24,1.88)*(pow(sunDot,1600.)*.71+pow(sunDot,120.)*.010)*vSun;
float bubbles=smoothstep(.34,.67,.57*w2.b+.43*w1.r);
col=mix(col,vec3(.37,.41,.35)*(.65+.35*vSun),aeration*(.09+.62*bubbles));
if(M==23.)col=mix(col,vec3(.40,.42,.36),C.y*wakePower*smoothstep(.32,.78,.64*w1.b+.36*w2.r)*.52);
if(wet>.05 && q.x>-65. && q.x<110.){
    float shelter=fieldNoise(q*vec2(.48,.15)+vec2(51.,13.));
    float mask=wet*smoothstep(.35,.64,shelter);
    vec4 pads=texture(materials,vec3(q*.17+.011*w1.rg,11.));
    col=mix(col,pow(pads.rgb,vec3(2.2))*(.43+.50*vSun),pads.a*mask);
}
}}
#endif
else if(m>7.5){vec4 tr=texture(materials,vec3(C.xy,C.z));if(tr.a<.50)discard;col=pow(tr.rgb,vec3(2.15))*(rich?vec3(.62,.69,.77)+vec3(.43,.35,.22)*sunVis(P,n):vec3(1.15));}
else{float rough=m<1.5?.86:m<2.5?.83:m<3.5?.96:m<4.5?.99:m<5.5?.22:m<6.5?.58:.98;
float materialAO=1.;
bool coat=materialTrial==1 && tex==1 && isShip==1 && (M==1. || (M==2. && max(C.r,max(C.g,C.b))-min(C.r,min(C.g,C.b))<.20));
bool quay=materialTrial==1 && tex==1 && M==11. && abs(N.y)<.45;
float film=0.;
bool scanned=scannedAssets==1&&(M==4.||M==11.||M==12.||M==27.);
if(coat || quay){
    vec3 face=normalize(N);
    bool top=abs(face.y)>.65, flank=abs(face.x)>abs(face.z);
    vec3 tangent=top?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),face));
    vec3 bitangent=normalize(cross(face,tangent));
    vec3 point=isShip==1?L:P;
    vec2 uv=top?point.xz:vec2(flank?-sign(face.x)*point.z:sign(face.z)*point.x,point.y);
    if(coat){
        vec4 samplePaint=texture(materials,vec3(uv*vec2(.49,.82)+vec2(.21,.31),9.));
        float contactZ=abs(fract((L.z+1.55)/.80+.5)-.5)*.80;
        float scuff=(1.-smoothstep(.10,.22,contactZ))*(1.-smoothstep(.07,.23,abs(L.y-.40)));
        float exposed= M==1.? max(scuff,1.-smoothstep(.09,.21,L.y)) : .16;
        float wear=samplePaint.b*(.19+.81*exposed);
        float chip=smoothstep(.62,.97,wear);
        base=C*mix(1.16,.83,wear);
        base=mix(base,vec3(.113,.063,.034),chip*(M==1.?.48:.25));
        if(M==1. && abs(face.x)>.4 && L.y>.09){
            vec2 signUV=clamp(vec2(.5+sign(face.x)*L.z*.2,1.-L.y/.675),.001,.999);
            vec3 markings=texture(scanMaps,vec3(signUV,11.)).rgb;
            base=mix(base,pow(markings,vec3(2.2)),smoothstep(.40,.61,markings.r));
        }
        film=M==1.?1.-smoothstep(.06,.25+.10*wear,L.y):0.;
        base*=1.-.32*film;
        rough=clamp(.19+.43*samplePaint.a+.17*wear-.17*film,.13,.82);
        n=normalize(face+(tangent*(samplePaint.r-.5)+bitangent*(samplePaint.g-.5))*(.10+.32*exposed));
    }else{
        vec2 stoneUV=vec2(uv.x,-uv.y)*.31+vec2(.37,.19);
        vec3 stone=texture(scanMaps,vec3(stoneUV,4.)).rgb;
        vec4 surface=texture(scanMaps,vec3(stoneUV,9.));
        float stain=fieldNoise(vec2(P.z*.49,13.+sign(P.x)*5.));
        float tide=.28+tideOffset+.24*stain+.085*(stone.g-.45);
        film=1.-smoothstep(tide-.11,tide+.16,P.y);
        float damp=1.-smoothstep(tide+.04,tide+.39,P.y);
        base=pow(stone,vec3(2.2))*vec3(1.09,1.04,.94);
        base*=mix(vec3(1.),vec3(.30,.35,.28),damp);
        rough=mix(clamp(surface.b,.62,.98),.22+.12*surface.b,film);
        n=normalize(face+(tangent*(surface.r-.5)+bitangent*(surface.g-.5))*(.72-.46*film));
        materialAO=mix(1.,surface.a,.58);
    }
}else if(rich&&tex==1&&scanned){applyScan(base,n,rough,materialAO);}
else if(rich&&tex==1){vec3 an=abs(n);vec2 uv=an.y>max(an.x,an.z)?L.xz:an.x>an.z?L.zy:L.xy;float k=m<1.5?.72:m<2.5?1.1:m<3.5?.52:m<4.5?.44:m<5.5?.8:1.25;vec3 d=texture(materials,vec3(uv*k+vec2(.11,.27),floor(m-.5))).rgb*2.;base*=d;rough=clamp(rough+(d.g-1.)*.16,.11,.99);if(m<4.5){vec3 px=dFdx(P),py=dFdy(P),r1=cross(py,n),r2=cross(n,px);float det=dot(px,r1);vec3 grad=sign(det)*(r1*dFdx(d.g)+r2*dFdy(d.g))/max(abs(det),1e-6);n=normalize(n-.018*grad/max(1.,length(grad)*.07));}if(m>2.5&&m<3.5){float wetness=1.-smoothstep(.10,.95,P.y);rough=mix(rough,.55,wetness*.68);}if(M>10.5&&M<11.5){vec3 a=n.y>.7?texture(materials,vec3(L.xz*.34,12.)).rgb:texture(materials,vec3(fract(L.z*.13+.12),clamp(1.-P.y/1.28,.015,.985),11.)).rgb;base=pow(a,vec3(2.0))*.84;}else if(M>11.5&&M<12.5){vec3 a=texture(materials,vec3(L.xz*vec2(.34,.34),12.)).rgb;base=pow(a,vec3(2.0))*.91;}if(m>3.5&&m<4.5){vec3 broad=texture(materials,vec3(L.xz*.015,3.)).rgb;vec3 grass=texture(materials,vec3(L.xz*.42,13.)).rgb;base=mix(base,pow(grass,vec3(1.85))*.85,.22)*(.59+.89*broad);}
if(isShip==1 && m==1. && abs(n.x)>.40 && L.y>.09){
    float horizontal=clamp(.5+sign(n.x)*L.z*.2,.001,.999);
    base=pow(texture(scanMaps,vec3(horizontal,clamp(1.-L.y/.675,.001,.999),11.)).rgb,vec3(2.2));
}
if(m<1.5){float waterline=1.-smoothstep(.09,.33,L.y);base=mix(base,base*vec3(.66,.82,.64),waterline*.75);float lower=1.-smoothstep(.10,.29,L.y);base=mix(base,vec3(.075,.061,.035),lower*.22);}
if(m>2.5&&m<3.5&&M<10.5){float damp=1.-smoothstep(.06,.82,P.y);base=mix(base,base*vec3(.44,.59,.36),damp*.85);base*=.69+.31*smoothstep(.00,.018,min(fract(L.z*.2),1.-fract(L.z*.2)));if(n.y>.8){vec2 slab=abs(fract(vec2(P.x*1.05,P.z*.68))-.5);float joint=smoothstep(.471,.495,max(slab.x,slab.y));base*=1.-joint*.46;float moss=joint*smoothstep(.47,.63,d.g);base=mix(base,base*vec3(.53,.72,.35),moss*.5);}}
}
if(M==3. && abs(P.x-10000.)<.018 && abs(P.z+7.5)<2.71 && P.y>1.22 && P.y<3.74){
    vec2 uv=clamp(vec2((P.z+10.2)/5.4,(3.73-P.y)/2.5),.012,.988)*.5;
    base=pow(texture(materials,vec3(uv,12.)).rgb,vec3(2.2))*1.28;
}
float nl=max(dot(n,sun),0.);if(!rich){col=base*(.65+.35*nl)+vec3(.12)*pow(max(dot(reflect(-sun,n),v),0.),18.);}else{
float sv=sunVis(P,n);float ao=skyVis(P);if(isShip==1)ao=mix(ao,1.,.65);float skyWeight=.43+.57*max(n.y,0.);vec3 diffuse=base*shadedDiffuse(P,n,materialAO,sv);
if(m>4.5&&m<5.5){vec3 reflected=env(reflect(-v,n));float f=.28+.56*p5(1.-max(dot(n,v),0.));float pane=clamp((L.y-.98)*1.9,0.,1.);
col=mix(vec3(.011,.021,.021)+base*.08,reflected*.33,(.29+.55*pane)*f);
if(isShip==1 && abs(n.x)>.85){
        float cell=round((L.z-.156)/.51);
        vec2 local=clamp(vec2((L.z-.156-cell*.51)/.391+.5,(1.63-L.y)/.371),.02,.98);
        if(mod(cell,2.)>.5)local.x=1.-local.x;
        vec3 glass=texture(materials,vec3(vec2(.5,0.)+local*.5,12.)).rgb;
        col=mix(pow(glass,vec3(2.2))*.87,col,.28+.27*f);
    }
    col*=.55+.45*ao;}
else if(coat || quay){
    float nv=max(dot(n,v),.001);
    vec3 reflected=reflect(-v,n);
    vec3 radiance;
    if(directionalLight==1)radiance=roughEnvironment(reflected,rough);
    else{
      vec3 sky=textureLod(hdrSky,reflected,2.+rough*6.).rgb;
      radiance=10.*sky*sky*sky;
    }
    radiance*=mix(.15,1.,smoothstep(-.10,.38,reflected.y));
    float fresnel=.035+.965*p5(1.-nv);
    float gloss=coat?.91:mix(.11,.90,film);
    float power=mix(145.,5.,rough*rough);
    float sunGlint=pow(max(dot(n,normalize(sun+v)),0.),power)*(.016*power)*sv*nl;
    col=diffuse*(1.-fresnel*gloss)+gloss*(radiance*fresnel*(1.-.60*rough)+vec3(.90,.85,.73)*sunGlint);
}
else{
#ifdef SURFACE_BAKE
 col=diffuse;bakeAux=vec4(octEncode(n),rough,clamp(nl*sv*(1.-rough),0.,1.));
#else
 float spec=pow(max(dot(n,normalize(sun+v)),0.),mix(95.,10.,rough));col=diffuse+vec3(.045)*spec*nl*sv*(1.-rough);
#endif
}
}}
#endif
 #ifdef SURFACE_BAKE
 outColor=vec4(sqrt(clamp(col/4.,0.,1.)),1.);
 return;
 #endif
 float haze=baking==1?0.:1.-exp(-max(length(eye-P)-48.,0.)*(directionalLight==1?.00090:restored==1?.00148:.00077));vec3 mist=directionalLight==1?vec3(.28,.38,.48):vec3(.36,.40,.40);float glow=pow(max(dot(normalize(P-eye),sun),0.),8.);
 if(M==24.&&baking==0){
   float horizon=smoothstep(320.,635.,length(P.xz))*(1.-smoothstep(42.,140.,eye.y));
   col=mix(col,vec3(.385,.448,.529),horizon);
 }col=mix(col,mist+vec3(.14,.09,.025)*glow,haze*.88);outColor=vec4(baking==1&&scannedAssets==1?pow(clamp(col*.55,0.,1.),vec3(1./2.2)):tone(col),baking==1?1.:((temporalScene==1&&(M==9.||M==23.||M==5.||M==25.||M==26.))?0.:coverage));}`;
