const vs=`#version 300 es
precision highp float;layout(location=6)in vec3 chart;
out vec3 lightUV;
layout(location=0)in vec3 a;layout(location=1)in vec3 n;layout(location=2)in vec3 rgb;layout(location=3)in float mat;layout(location=4)in vec3 instanceShift;uniform mat4 vp;uniform vec3 shift;uniform float tideOffset;uniform vec2 trim;uniform float wakePower;out vec3 P,N,C,L;flat out float M;void main(){lightUV=vec3(chart.xy/32768.,chart.z);L=a;vec3 tilt=vec3(trim.x,0.,trim.y);P=a+cross(tilt,a)+shift+instanceShift;if(mat==23.)P=vec3(a.x+shift.x,a.y*wakePower,a.z+shift.z);N=n+cross(tilt,n);
 if(mat==9.||mat==25.||mat==26.||mat==46.)P.y+=tideOffset;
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
 uniform float photoLayers[6],dockLayer,lakeFirstLayer,waterLightLayer;
 #ifndef PLANT_SHADER
 in vec3 lightUV;
 #else
 in vec4 plantAir;
 in vec3 plantAmbient;
 #endif
 float photoLayer(int slot,float fallback){return photoLayers[slot]<0.?fallback:photoLayers[slot];}

vec3 scannedSky(vec3 ray) {
    vec3 photo=texture(hdrSky,ray).rgb;photo=10.*photo*photo*photo;
    return mix(photo,vec3(.23,.26,.22),.07);
}
${skyIrradianceGLSL}
vec4 shorelineMaterial(vec2 position){
    vec2 uv=(position+vec2(235.,155.))/vec2(440.,385.);
    vec4 field=texture(scanMaps,vec3(clamp(uv,0.,1.),14.));
    if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))field.a=0.;
    return field;
}
 // Alpha is now the baked geometry-edge mask; retain the old broad blend approximately.
 float shorelineBlend(vec4 local){return .93;}
float fieldNoise(vec2 p);
vec3 fieldGrass(vec3 grain,vec4 local){
    vec3 turf=mix(vec3(.048,.083,.019),vec3(.111,.119,.050),smoothstep(.16,.81,local.g));
    // One RGBA layer. Alpha varies at the scale of the worn lawn,
    // independently rotated relative to the individual blades in RGB.
    vec4 broad=texture(scanMaps,vec3(mat2(.065,.041,-.041,.065)*P.xz,photoLayer(3,10.)),-.54);
    float wear=photoLayers[3]>=0.?broad.a-.5:broad.g-.39;
    if(photoLayers[3]>=0.)turf=mix(turf,pow(grain,vec3(2.2))*vec3(.50,.57,.68),.65);
    float coverage=mix(.57,1.29,local.r);
    vec3 grass=turf*coverage*mix(vec3(1.),vec3(.84,.87,.79),smoothstep(.51,.88,local.b));
    grass*=clamp(vec3(1.)+vec3(1.27,1.75,1.26)*wear,.60,1.55);
    float exposed=local.a*smoothstep(.31,.70,1.-grain.g);
    float meadow=fieldNoise(P.xz*.135+local.rg);
    grass*=mix(vec3(.56,.68,.51),vec3(1.36,1.12,.98),meadow);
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
// Scan layer 12 already depicts six slabs per axis. Read the inside of
// one slab per physical block, leaving its photographic joints out. Use
// gradients of the continuous surface so random tile choices stay sharp.
vec4 slabSample(vec2 cell,vec2 continuous){
    vec2 tile=mod(floor(cell)*mat2(1.,3.,5.,2.),6.);
    vec2 uv=(tile+.07+.86*fract(cell))/6.;
    vec2 footprint=fwidth(continuous)*73.4;
    // Let the slab carry colour at centimetre scale. Resolve finer grain
    // through the separate full-size aggregate scan, without magnifying pores.
    float mip=log2(max(3.4,max(footprint.x,footprint.y)));
    return textureLod(scanMaps,vec3(uv,12.),mip);
}
// The granite scan contains decorative lines outside its upper-left stone.
// Mirror only the inner rectangle, with derivatives taken before the fold.
vec3 graniteGrain(vec2 st){
    if(photoLayers[2]<0.)return texture(scanMaps,vec3(st,13.)).rgb;
    vec2 uv=.061+.288*abs(2.*fract(st*1.5)-1.);
    return textureGrad(scanMaps,vec3(uv,photoLayers[2]),dFdx(st)*.864,dFdy(st)*.864).rgb;
}
vec4 pavingScan(vec2 st){
    vec2 q=vec2(st.x*1.5,(st.y+.415)*2.);
    vec2 cell=q+vec2(.5*mod(floor(q.y),2.),0.);
    return slabSample(cell,q);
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
    if(M==12.&&horizontal){
        // Slabs follow the lakeside promenade. Integrate each joint axis
        // separately so a grazing view preserves the lines running away.
        mat2 axis=mat2(.947,.321,-.321,.947);
        vec2 st=axis*p, size=vec2(.80,.50);
        vec2 grid=st/size;
        vec2 footprint=max(fwidth(st),vec2(.0001));
        grid.x+=.5*mod(floor(grid.y),2.);
        vec2 id=floor(grid),edge=(fract(grid+.5)-.5)*size;
        float seed=cellHash(id);
        vec4 scan=slabSample(grid,st/size);
        vec4 grain=texture(scanMaps,vec3(st*1.34,13.),-.34);
        vec4 broad=shorelineMaterial(p);
        float weather=groundFinish==1?smoothstep(.27,.84,broad.b):0.;
        vec2 gap=vec2(.0055+.002*(grain.r-.54));
        vec2 joint=clamp((.5*(footprint+gap)-abs(edge))/footprint,vec2(0.),min(vec2(1.),gap/footprint));
        float seam=max(joint.x,joint.y);
        float visible=1.-smoothstep(.14,.55,max(footprint.x,footprint.y));
        float slab=(seed-.5)*visible;
        float fleck=clamp(1.+.92*(grain.r-.54),.76,1.18);
        vec3 stone=pow(scan.rgb,vec3(2.2))*vec3(.94,1.067,1.218);
        base=stone*fleck*(1.+slab*vec3(.17,.14,.09));
        base*=.90+.17*broad.r;
        if(groundFinish==1)base=weatheredPaving(base,broad);
        vec2 bevel=sign(edge)*(1.-smoothstep(vec2(.002),vec2(.010),abs(edge)));
        bevel*=1.-smoothstep(vec2(.005),vec2(.04),footprint);
        vec2 slope=bevel*.26+vec2(scan.a-.5,grain.r-.54)*.16;
        slope+=vec2(slab,cellHash(id+.71)-.5)*.017*visible;
        vec2 world=slope*axis;
        n=normalize(n-vec3(world.x,0.,world.y));
        rough=clamp(.73+.13*slab-.28*weather+.24*(scan.a-.5),.33,.92);
        ao=(1.-.46*seam)*(.95+.05*scan.a);
        base*=1.-.50*seam;
        return;
    }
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
    if(groundFinish==1&&(M==4.||M==27.))broad=shorelineMaterial(P.xz);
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
    rough=clamp(material.b,.22,1.);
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
${airGLSL}
${filmGLSL}
${domeGLSL}
vec3 tone(vec3 c){
 if(photoTone==0){c=max(c,vec3(0.));return pow(clamp(c/(1.+.22*c),0.,1.),vec3(.454545));}
 return daylightFilm(c);
}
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
float bilinearShadow(sampler2D depthMap,vec3 q,float bias){
    // Interpolate the results of four depth comparisons to avoid quantized shadow blocks.
    vec2 pixel=q.xy*vec2(textureSize(depthMap,0))-.5;
    ivec2 cell=ivec2(floor(pixel));
    vec2 w=fract(pixel),ab,cd;
    float z=q.z-bias;
    ab.x=step(z,dep(texelFetch(depthMap,cell,0).rg));
    ab.y=step(z,dep(texelFetch(depthMap,cell+ivec2(1,0),0).rg));
    cd.x=step(z,dep(texelFetch(depthMap,cell+ivec2(0,1),0).rg));
    cd.y=step(z,dep(texelFetch(depthMap,cell+ivec2(1,1),0).rg));
    return mix(mix(ab.x,ab.y,w.x),mix(cd.x,cd.y,w.x),w.y);
}
float railingSun(vec3 p,vec3 n){
    if(shadows==0)return 1.;
    vec3 q=(lightShip*vec4(p+n*.022,1.)).xyz*.5+.5;
    if(localShadow==0||any(lessThan(q,vec3(.009)))||any(greaterThan(q,vec3(.991))))return sunVis(p,n);
    return bilinearShadow(shadowShip,q,.00052);
}
float lawnSun(vec3 p,vec3 n){
    if(shadows==0)return 1.;
    vec3 q=(lightShip*vec4(p+n*.022,1.)).xyz*.5+.5;
    if(localShadow==1&&all(greaterThan(q,vec3(.009)))&&all(lessThan(q,vec3(.991))))
       return bilinearShadow(shadowShip,q,.00066);
    q=(lightWorld*vec4(p+n*.035,1.)).xyz*.5+.5;
    if(any(lessThan(q,vec3(.002)))||any(greaterThan(q,vec3(.998))))return 1.;
    return bilinearShadow(shadowWorld,q,.00095);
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
${skyVisibilityGLSL}
vec2 parkShadow(vec2 xz){
    vec2 uv=clamp((xz+vec2(256.,200.))/512.,.002,.998);
    float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
    return mix(vec2(1.),texture(scanMaps,vec3(uv,15.),-.64).rg,smoothstep(.005,.04,edge));
}
bool hasLakeLight(){
 #ifdef PLANT_SHADER
    return false;
 #else
    return lakeFirstLayer>=0.&&lightUV.z>.5&&gi==1;
 #endif
}
vec4 lakeDiffuse(){
 #ifdef PLANT_SHADER
    return vec4(0.);
 #else
    // Use only level zero. The short, padded charts store low-frequency illumination.
    vec3 uv=vec3(lightUV.xy,lakeFirstLayer+floor(lightUV.z+.5)-1.);
    vec4 light=textureLod(scanMaps,uv,0.);
    return vec4(light.rgb*light.rgb,clamp((light.a-.25)/.75,0.,1.));
 #endif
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
        if(hasLakeLight()){
           vec4 transport=lakeDiffuse();
           vec3 radiance=transport.rgb*vec3(.68,.68,.63);
           indirect=mix(indirect,radiance,.84);
           if(shadows==1){
              bool stoneStep=M==54.||M==55.;
              bool vertical=M==30.||M==37.||M==28.||M==29.;
              float weight=stoneStep?1.:(vertical?.77:(M==31.?.18:.34));
              // Keep fine leaf silhouettes on grass and direct baluster shadows on the deck.
              float solar=transport.a;
              // Progressively favour the prefiltered tree shadows once the
              // footprint exceeds the local shadow texel at grazing angles.
              if(M==39.||M==27.){
                 float blur=smoothstep(.16,1.12,max(length(dFdx(P)),length(dFdy(P))));
                 weight=mix(.34,.75,blur);
                 solar=min(solar,vis+mix(.16,.40,blur));
              }else if(!stoneStep&&!vertical)solar=min(solar,vis+.16);
              vis=mix(vis,solar,weight);
           }
        }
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
#ifdef LAKE_PASS
 // Only water and satellite ground use this program. No cutout tests,
 // so hidden water fragments can be rejected before ripple shading.
 vec3 n=vec3(0.,1.,0.),v=normalize(eye-P),col;
 float coverage=1.,m=9.;
 const bool rich=true;
#else
 if(mirrorPass==1&&P.y<.102+tideOffset)discard;vec3 n=normalize(N),v=normalize(eye-P),base=C,col;float coverage=1.;if(M==23. && (baking==1 || wake==0 || wakePower<.015))discard;float m=M==23.?9.:M>10.5?3.:M;bool rich=realism>.5;
#endif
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
    if(M==20.){
       float tip=smoothstep(.04,.19,L.y);
       interior=mix(.70,1.,tip);
       albedo=mix(vec3(.078,.112,.034)*C.z,albedo,.38+.22*tip);
    }
    vec3 diffuseSky=skyTint*hemi;
    if(directionalLight==1){
        float crown=leaf?interior:1.;
        float lowerCanopy=.38+.62*crown;
        vec3 indirect=.76*fill*plantAmbient*lowerCanopy+vec3(.019,.023,.014)*crown;
        float front=dot(n,sun);
        float direct=leaf?(.66*max(front,0.)+.30*max(-front,0.)+.16):max(front,0.);
        col=albedo*interior*(indirect+direct*sv*vec3(1.26,1.20,1.02));
    }else col=albedo*interior*(.17+fill*diffuseSky*(.38+.62*skyVis(P))+nl*sv*vec3(1.26,1.20,1.02));
    if(leaf)col+=albedo*vec3(.10,.17,.053)*pow(max(dot(-v,sun),0.),2.)*sv;
}
#else
#ifndef LAKE_PASS
if(M==21.){
    vec4 plant=texture(bankAtlas,C.xy);
    if(plant.a<.36)discard;
    float shade=C.y>.51?mix(.64,1.10,smoothstep(.02,.84,(.981-C.y)*2.13)):1.;
    col=pow(plant.rgb,vec3(2.29))*C.z*shade;
}else if(M==44.||M==45.){
    vec3 grain=texture(scanMaps,vec3(P.xz*.48,M==45.?1.:3.)).rgb;
    vec3 paving=C;
    if(C.z<0.){
       // Integrate a stripe over the pixel footprint, including grazing views.
       vec2 span=max(fwidth(C.xy),vec2(.0001));
       float border=abs(abs(C.y)+C.z+.24);
       vec2 width=vec2(.092,.116);
       vec2 stripe=clamp((.5*(width+span.y)-vec2(border,abs(C.y)))/span.y,vec2(0.),min(width/span.y,vec2(1.)));
       float dx=abs(mod(C.x-1.25+2.6,5.2)-2.6);
       float dash=clamp((.9+.5*span.x-dx)/span.x,0.,1.);
       dash=mix(dash,1.8/5.2,smoothstep(1.8,5.2,span.x));
       vec3 asphalt=vec3(.061,.062,.060);
       float coverage=clamp(stripe.x+dash*stripe.y,0.,1.);
       paving=mix(asphalt,vec3(.44,.419,.358),coverage*(.64+.47*grain.r));
    }
    col=paving*(.65+grain.g)*shadedDiffuse(P,n,1.,shadowAt(P,n,false));
}else
#endif
if(M==24.){
 vec4 im=texture(satelliteMap,vec2((P.x+775.)/1550.,(.5-P.z/760.)));
 vec3 sat=mix(vec3(.081,.125,.041),pow(im.rgb,vec3(2.2))*.78,im.a);
 vec3 turf=texture(scanMaps,vec3(P.xz*.064,10.)).rgb;
 float park=1.-smoothstep(.72,1.04,length((P.xz+vec2(4.,0.))/vec2(248.,238.)));
 vec3 grass=vec3(.109,.155,.050)*(.62+1.1*turf.g);
 col=mix(sat,grass*parkShadow(P.xz).r,park);
 }
#ifndef LAKE_PASS
 else if(M==30.){
 float layer=floor(C.z+.5);
 if(restored==0||layer>=4.||abs(n.y)>.42){
    vec2 slot=vec2(mod(layer,4.),floor(layer/4.));
    vec2 coord=(slot+.007+.986*fract(C.xy))*vec2(.25,.50);
    vec3 facade=pow(textureGrad(campusAtlas,coord,dFdx(C.xy)*vec2(.25,.50),dFdy(C.xy)*vec2(.25,.50)).rgb,vec3(2.2));
    col=facade*(restored==0?vec3(.70+.74*max(0.,dot(n,sun))):shadedDiffuse(P,n,1.,sunVis(P,n)));
 }else{
    // Keep bay IDs fixed over each storey. Projection through a shallow
    // window reveal costs no extra mesh, draw call or interior texture.
    vec2 bay=C.xy*4.,uv=fract(bay)-vec2(.5,.523);
    vec2 w=clamp(fwidth(bay),.001,.45);
    vec2 aperture=layer==2.?vec2(.399,.349):vec2(.358,.313);
    vec3 along=vec3(-n.z,0.,n.x);
    float nv=max(.12,dot(n,v));
    float nearDetail=1.-smoothstep(.055,.25,max(w.x,w.y));
    vec2 plane=uv-vec2(dot(v,along),-v.y)*(.043*nearDetail/nv);
    vec2 outer=1.-smoothstep(aperture-w*.52,aperture+w*.52,abs(uv));
    vec2 inner=1.-smoothstep(aperture-.022-w*.52,aperture-.022+w*.52,abs(plane));
    vec2 id=floor(bay)+floor(n.xz*17.);
    float room=cellHash(id+13.),blind=cellHash(id+53.);
    float vis=sunVis(P,n);
    vec3 light=shadedDiffuse(P,n,1.,vis);
    vec3 scan=texture(scanMaps,vec3(bay*vec2(2.61,3.15),16.)).rgb;
    vec3 clay=scan*scan*vec3(1.04,.70,.54);
    vec3 wall=layer==1.||layer==3.?vec3(.284,.274,.251)*(.68+.77*scan.r):clay;
    float pier=smoothstep(.426-.5*w.x,.449+.5*w.x,abs(uv.x));
    float band=1.-smoothstep(.022,.058+.3*w.y,abs(uv.y+.466));
    wall=mix(wall,vec3(.388,.361,.311),max(.82*pier,band));
    // Directional overhang shadow below the projecting stone floor band.
    float drop=clamp(.051*sun.y/max(.15,dot(n,sun)),.05,.23);
    float occl=(1.-smoothstep(drop-.018,drop+.013+w.y,uv.y+.432))*nearDetail;
    wall*=mix(.53,1.,smoothstep(.15,3.5,P.y))*(1.-.43*occl*vis);
    wall*=.95+.08*cellHash(id+8.);
    vec3 ray=reflect(-v,n);
    ray=normalize(ray+vec3(0.,.023*(room-.5),0.)+.016*(blind-.5)*along);
    vec3 sky=daySky(textureLod(reflectedSky,ray,3.2+2.*w.x).rgb,ray);
    // Attenuate the visible sky below the distant canopy line.
    float horizon=smoothstep(.005,.19,ray.y+.006*P.y+.036*(room-.5));
    vec3 envLight=mix(vec3(.067,.094,.067),sky,horizon);
    float fres=.047+.52*p5(1.-nv);
    float shade=step(.59,blind)*(1.-smoothstep(-.30+.52*room-w.y,-.29+.52*room+w.y,plane.y));
    vec3 glazing=vec3(.006,.010,.012)+envLight*fres*(.68+.44*room);
    glazing+=light*vec3(.068,.064,.051)*shade;
    vec2 bar=1.-smoothstep(vec2(.006,.005)-.47*w,vec2(.015,.013)+.47*w,abs(plane+vec2(.0,.143)));
    glazing=mix(glazing,vec3(.078,.085,.081)*light,max(bar.x,bar.y)*nearDetail);
    float edge=min(aperture.x-abs(plane.x),aperture.y-abs(plane.y));
    glazing*=1.-.49*(1.-smoothstep(.025,.076,edge))*nearDetail;
    vec3 recess=mix(wall*.34,vec3(.20,.193,.172),smoothstep(.225,.30,uv.y))*light;
    col=mix(wall*light,mix(recess,glazing,inner.x*inner.y),outer.x*outer.y);
 }
  }else if(M==39.||M==27.){
  // Same metric sampling and shading on both sides of the eight metre strip.
  vec2 p=P.xz;
  vec4 local=shorelineMaterial(p);
  vec3 grain=texture(scanMaps,vec3(p/1.4,photoLayer(3,0.)),-.37).rgb;
  vec3 patchColor=texture(scanMaps,vec3(mat2(.83,.56,-.56,.83)*p*.067,10.)).rgb;
  float wear=dot(patchColor,vec3(.29,.59,.12));
  vec3 grass=fieldGrass(grain,local);
  vec2 park=parkShadow(p);
  float shade=1.-park.g;
  float dry=smoothstep(.37,.71,wear+.25*(local.r-.5)+.22*(grain.r-.5));
  grass*=mix(vec3(.77,.90,.84),vec3(1.23,1.05,1.02),dry);
  grass*=clamp(.20+1.83*wear,.67,1.27);
  // Fallen leaf litter and exposed soil thin out away from the root flare.
  vec2 litterUV=mat2(.37,.18,-.18,.37)*p+.13*patchColor.rg;
  vec3 leafScan=texture(scanMaps,vec3(litterUV,photoLayer(5,1.))).rgb;
  float bare=smoothstep(.39,.83,shade+.39*(leafScan.r-.45)+.46*(grain.g-.44));
  vec3 litter=pow(leafScan,vec3(2.2))*vec3(.46,.54,.57)+vec3(.018,.014,.008);
  grass=mix(grass,litter,.80*bare);
  if(groundFinish==0)grass=pow(patchColor,vec3(2.2))*.78;
  float vis=lawnSun(P,n);
  col=grass*shadedDiffuse(P,n,1.,vis)*(1.-.35*shade);
}else if(M==38.){
  // At distance each row of stone spindles is a single cutout strip.
  float h=clamp(C.y,0.,1.);
  // Same low bulb and collars as the spun stone close mesh. C.x advances 12
  // periods per bay. Its boundary half-columns are hidden by the square posts.
  float belly=(h-.265)*5.75;
  float width=.199+.158*exp(-belly*belly)
      +.088*(1.-smoothstep(.078,.115,h))+.095*smoothstep(.84,.936,h);
  float profile=abs(fract(C.x)-.5);
  float pixel=min(.14,fwidth(C.x)*.35);
  if(profile>width+pixel*.35||C.x<1.||C.x>12.)discard;
  if(dot(n,v)<0.)n=-n;
  float form=(1.-.30*smoothstep(.18,1.,profile/width))*(.78+.22*smoothstep(.01,.2,min(h,1.-h)));
  float vis=shadows==1?shadowAt(P,n,false):1.;
  col=vec3(.504,.408,.364)*shadedDiffuse(P,n,1.,vis)*form;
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
  vec4 scan=pavingScan(C.xy);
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
  // A continuous granite threshold terminates the patterned deck. The
  // distances are measured along each bridge, including both landings.
  float span=mix(78.116844,79.656397,step(.5,C.z));
  float sill=min(C.x+.065*span,1.065*span-C.x);
  float pad=clamp(fwidth(C.x)*.55,.002,.075);
  float border=1.-smoothstep(.40-pad,.40+pad,sill);
  float groove=1.-smoothstep(.006,.012+pad,abs(sill-.35));
  vec3 threshold=vec3(.166,.178,.180)*(.91+.17*scan.r);
  surface=mix(surface,threshold,border)*(1.-.38*groove);
  if(groundFinish==1)surface=weatheredPaving(surface,shorelineMaterial(P.xz));
  float vis=bakedPenumbra==1&&shadows==1?railingSun(P,n):sunVis(P,n);
  // Aged paving has a broad grazing reflection, broken up by pores and joints.
  float polish=clamp(.35+.42*bake.g+.28*(scan.a-.5),.05,.87);
  float sheen=(.018+.105*p5(1.-clamp(dot(n,v),0.,1.)))*polish;
  float fleck=texture(scanMaps,vec3(C.xy*1.43,13.),-.27).r;
  surface*=clamp(1.+.84*(fleck-.54),.70,1.23);
  col=surface*(restored==1?shadedDiffuse(P,n,1.,vis):vec3(.40+1.52*max(0.,dot(n,sun))*vis));
  col+=sheen*vec3(.64,.77,.91)*(.24+.76*vis)*(1.-grout*panelFade);
 }else if(M==36.&&C.z<0.){
    // West crossings. A projecting ledge, the vertical face and the slab
    // underside see very different amounts of sky and water.
    if(C.z< -2.5){
       col=vec3(.053,.050,.043)*(.78+.41*texture(scanMaps,vec3(P.xz*.62,photoLayer(1,4.))).r);
    }else if(C.z< -1.5){
       vec2 panel=C.xy;
       vec3 cement=texture(scanMaps,vec3(panel*.52,photoLayer(1,4.))).rgb;
       vec3 grit=graniteGrain(panel*1.09);
       float along=panel.x/3.91;
       float seam=.5-abs(fract(along)-.5);
       float width=max(.0002,fwidth(along));
       float joint=clamp((.002+.5*width-seam)/width,0.,min(1.,.004/width));
       float weather=smoothstep(.48,.81,fieldNoise(vec2(panel.x*3.3,panel.y*.85)))*smoothstep(-.08,.31,panel.y);
       vec3 stone=vec3(.296,.278,.251)*(.51+.67*cement.r+.41*grit.r);
       stone*=1.-.43*joint-.26*weather-.21*smoothstep(.40,.57,panel.y);
       stone*=mix(vec3(.39,.44,.36),vec3(1.),smoothstep(.12,.58,P.y-tideOffset+.075*cement.g));
       // Project the 128 mm overhang along the actual solar direction.
       float lip=.128*sun.y/max(.08,dot(n,sun))-.12;
       float lit=smoothstep(lip-.055,lip+.055,panel.y);
       float cavity=.69+.31*smoothstep(-.13,.08,panel.y);
       vec3 reflectedFill=vec3(.079,.112,.098)*(1.-lit)*smoothstep(-.13,.36,panel.y);
       col=stone*(shadedDiffuse(P,n,cavity,lit)+reflectedFill);
    }else{
       vec2 edges=max(vec2(0.),C.y+vec2(-1.,1.)*(P.x-C.x));
       float height=max(.14,P.y-.10-tideOffset);
       vec2 sky=vec2(height)/sqrt(edges*edges+height*height);
       vec3 bounce=vec3(.021,.034,.031)+vec3(.109,.119,.133)*dot(sky,vec2(.68));
       float grit=texture(scanMaps,vec3(P.xz*.50,photoLayer(1,4.))).r;
       col=bounce*(.22+.29*grit)*smoothstep(.03,.66,height);
    }
 }else if(M==36.||M==40.||M==41.||M==43.){
  if((M==40.||M==43.)&&stoneFinish==0){
    vec3 facet=normalize(cross(dFdx(P),dFdy(P)));
    n=dot(n,facet)>=0.?facet:-facet;
  }
  vec2 axis=normalize(vec2(.33,.94));
  vec2 q=vec2(dot(P.xz,axis),abs(n.y)>.6?dot(P.xz,vec2(axis.y,-axis.x)):P.y);
  bool finish=stoneFinish==1&&M!=36.;
  vec3 albedo;
  if(M==43.){
     vec3 baseStone=vec3(.527,.428,.384);
     if(finish){
        // Crop Granite Tile 02 before wrapping it around the turned stone.
        vec2 phase=fract((P-L).xz*.263);
        vec3 grit=graniteGrain(C.xy+phase);
        float patina=(1.-smoothstep(.14,.30,L.y))*.13;
        albedo=baseStone*(1.+(grit-vec3(.374,.31,.26))*.65-patina);
     }else albedo=baseStone*mix(vec3(1.),pow(texture(scanMaps,vec3(q*.82,4.)).rgb,vec3(2.2))*1.6,.31);
  }else{
     vec3 sampleStone=graniteGrain(q*(finish?1.36:.82));
     vec3 stone=pow(sampleStone,vec3(2.2));
     albedo=C*mix(vec3(1.),stone*1.6,.31);
     if(finish){
        float luma=dot(stone,vec3(.30,.59,.11));
        albedo=C*vec3(.89,.94,.96)*(.78+.49*luma);
     }
  }
  float vis=M==36.?sunVis(P,n):railingSun(P,n);
  float seat=M==43.?1.-.24*(1.-smoothstep(.119,.223,L.y))-.11*smoothstep(.743,.807,L.y):1.;
  col=albedo*shadedDiffuse(P,n,seat,vis);

}else if(M==54.){
   // Existing single- and three-tier embankments, with an inset mortar line.
   float s=C.x+.43*C.z;
   vec2 uv=vec2(s,abs(n.y)>.6?C.y:P.y);
   vec4 slab=slabSample(uv,uv);
   vec3 grit=texture(scanMaps,vec3(uv*1.25,13.)).rgb;
   vec3 grey=mix(vec3(.372,.355,.304),pow(slab.rgb,vec3(2.2)),.44);
   float variation=cellHash(vec2(floor(s),C.z));
   float pixel=fwidth(s);
   float seam=.5-abs(fract(s)-.5);
   float joint=(1.-smoothstep(.002,.008+.30*pixel,seam))*(1.-smoothstep(.04,.23,pixel));
   float waterline=P.y-(.10+tideOffset);
   float damp=1.-smoothstep(.015,.18,waterline-.065*fieldNoise(uv*vec2(1.4,4.))-.04*(grit.r-.5));
   float soil=texture(scanMaps,vec3(mat2(.31,.16,-.16,.31)*P.xz,photoLayer(1,4.))).r;
   float patina=smoothstep(.28,.74,.62*soil+.38*slab.r);
   float corner=(1.-smoothstep(.0,.13,C.y))*(1.-step(1.9,C.z));
   grey*=.67+.22*variation-.48*joint+.18*patina;
   grey*=1.-.29*corner*grit.g;
   if(stoneFinish==1){
      grey*=.96+.60*(grit.r-.54)+.20*(slab.a-.49);
      grey*=mix(vec3(1.),vec3(.36,.43,.34),damp);
   }
   float shade=1.-.36*(1.-smoothstep(0.,.085,C.y))*(1.-abs(n.y));
   vec3 lit=shadedDiffuse(P,n,shade,hasLakeLight()?1.:railingSun(P,n));
   if(riserBounce==1)lit+=vec3(.043,.042,.035)*(1.-max(0.,n.y));
   col=grey*lit;


}else if(M==55.){
   vec2 q=vec2(dot(P.xz,normalize(vec2(-n.z,n.x))),P.y);
   vec4 slab=slabSample(q+vec2(.15,0.),q);
   float grain=texture(scanMaps,vec3(q*1.6,13.)).r;
   float gap=.5-abs(fract(q.x+.15)-.5);
   float seam=1.-smoothstep(.002,.006+.27*fwidth(q.x),gap);
   float wet=1.-smoothstep(.10,.30,P.y-tideOffset);
   vec3 stone=mix(vec3(.30,.28,.25),pow(slab.rgb,vec3(2.2)),.48);
   if(stoneFinish==1)stone*=.96+.72*(grain-.54)-.48*wet;
   col=stone*(1.-.50*seam)*shadedDiffuse(P,n,1.,hasLakeLight()?1.:railingSun(P,n));
}else if(M==53.){
   // Triplanar aggregate keeps the close-up bollards free of polar seams.
   vec3 w=pow(abs(n),vec3(4.));w/=max(.001,w.x+w.y+w.z);
   vec3 q=P*2.12;
   float fleck=dot(w,vec3(graniteGrain(q.yz).r,graniteGrain(q.xz).r,graniteGrain(q.xy).r));
   float grain=stoneFinish==1?clamp(.96+1.3*(fleck-.42),.50,1.36):1.;
   vec3 albedo=C*vec3(.82,.83,.83)*grain;
   float occ=.67+.33*smoothstep(-.72,.12,n.y);
   col=albedo*shadedDiffuse(P,n,occ,railingSun(P,n));
   col+=albedo*.033*(1.-abs(n.y));
}else if(M>=49.&&M<=51.){
   // The first two attributes are metres along/across the quay, not colour.
   bool lower=M==51.,under=M==50.;
   bool horizontal=abs(n.y)>.61;
   vec2 st=vec2(C.x,horizontal?C.y:P.y);
   float u=C.x,reach=C.z;
   float wy=.1+tideOffset;
   // Broad weathering comes from the existing photo sample below.
   vec4 scan=slabSample(st+vec2(.47+(lower?.39:0.),0.),st);
   float grain=texture(scanMaps,vec3(st*1.68+vec2(.32,.52),13.),-.12).r;
   vec4 rock=texture(scanMaps,vec3(st*.75,photoLayer(1,4.)));
   vec3 baseStone=pow(scan.rgb,vec3(2.2));
   float fw=max(fwidth(st.x),fwidth(st.y));
   float fade=1.-smoothstep(.025,.20,fw);
   float macro=dot(scan.rgb,vec3(.30,.59,.11));
    float mottled=mix(rock.r,grain,.55);
   vec3 stone;
   float ao=1.,vis=railingSun(P,n),wet=0.;
   {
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
    vec4 slab=slabSample(q,coord*vec2(1.72,abs(n.y)>.5?2.05:4.25));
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
    vec3 ambient=vec3(.19,.22,.20)+vec3(.83,.84,.91)*dot(opening,vec2(.57));
    if(hasLakeLight()){
       vec3 bounce=lakeDiffuse().rgb;
       float reach=smoothstep(.02,.68,height);
       vec3 waterBounce=vec3(.033,.058,.049)*(.65+.35*reach);
       ambient=mix(ambient,waterBounce+vec3(.13,.14,.155)+2.55*bounce,.63);
    }
    col*=ambient;
 }
}else if(M==28.||M==29.){
 vec2 q=vec2(dot(P.xz,normalize(vec2(.32,.95))),P.y);
 vec4 panel=texture(scanMaps,vec3(q*.39,photoLayer(1,4.)));
 float value=dot(panel.rgb,vec3(.30,.59,.11));
 float streak=fieldNoise(vec2(q.x*3.4+value*.28,q.y*.55));
 float runoff=smoothstep(.54,.87,streak)*(.24+.76*value);
 float damp=smoothstep(.10,.57,P.y-tideOffset+.12*(value-.5)+.10*(streak-.5));
 float joint=abs(fract(q.x/2.85)-.5);
 float groove=(1.-smoothstep(.001,.004+fwidth(q.x)*.22,joint))*(1.-smoothstep(.06,.25,fwidth(q.x)));
 vec3 stone=mix(vec3(.415,.423,.399),vec3(.51,.51,.472),float(M==29.));
 stone*=(.61+.80*panel.rgb)*(1.-.20*runoff-.17*groove);
 col=stone*mix(vec3(.38,.42,.32),vec3(1.),damp)
    *(restored==1?shadedDiffuse(P,n,1.,sunVis(P,n)):vec3(.44+1.6*max(0.,dot(n,sun))*sunVis(P,n)));
 }else if(M==25.||M==26.){
  vec2 local=mat2(.994387,.105802,-.105802,.994387)*(L.xz-vec2(-117.,-19.05));
  vec2 cell=local*2.;
  vec2 edge=abs(fract(cell)-.5);
  float rim=max(edge.x,edge.y);
  float wet=1.-smoothstep(.13,.245+.028*fieldNoise(local*4.),L.y);
  float cavity=1.;
  float sunFade=fieldNoise(local*.88);
  if(M==25.){
    vec3 baked=texture(scanMaps,vec3(cell,dockLayer)).rgb;
    vec3 tangent=vec3(.994387,0.,-.105802);
    vec3 bitangent=cross(n,tangent);
    n=normalize(n+.74*(tangent*(baked.x-.5)+bitangent*(baked.y-.5)));
    cavity=mix(.43,1.,baked.z);
    cavity*=1.-.13*max(abs(baked.r-.5),abs(baked.g-.5));
  }else{
    cavity=.64+.36*smoothstep(.08,.23,L.y);
  }
  float wear=smoothstep(.35,.49,rim);
  vec3 tint=mix(vec3(.019,.109,.288),vec3(.064,.22,.438),sunFade)*C.r;
  float variation=texture(scanMaps,vec3(local*.39,13.)).r;
  tint*=(.82+.34*variation)*(1.-.12*wear);
  tint=mix(tint,tint*vec3(.63,.68,.62),wet);
  vec4 micro=texture(scanMaps,vec3(local*1.62,photoLayer(0,13.)));
  float rough=clamp(.51-.21*wet+.075*sunFade+.21*(micro.a-.5),.24,.82);
  if(M==25.&&photoLayers[0]>=0.){
    vec2 slope=micro.gb-.5;
    n=normalize(n+vec3(slope.x,0.,-slope.y)*.22);
  }
  float vis=sunVis(P,n);
  float shine=pow(max(dot(n,normalize(v+sun)),0.),mix(96.,22.,rough))*.045;
  float specF=.033+.16*p5(1.-clamp(dot(n,v),0.,1.));
  col=tint*(shadedDiffuse(P,n,cavity,vis)+vec3(.06,.089,.098)*(1.-max(n.y,0.)));
  if(M==25.){
    // Tile is projected from above with Blender +Y at the top, matching local -Z.
    vec3 relief=texture(scanMaps,vec3(cell,dockLayer+1.)).rgb;
    vec3 diffuse=relief*relief*C.r*mix(.38,1.,vis);
    col=mix(col,diffuse,.82)*(.91+.18*micro.r)*(1.-.11*wear);
  }
  col+=roughEnvironment(reflect(-v,n),rough)*specF*(1.-.75*rough)+vis*shine;
 }else if(M==46.){
    float vis=sunVis(P,n);
    float grain=photoLayers[0]>=0.?texture(scanMaps,vec3(P.xz*2.,photoLayers[0])).r:texture(materials,vec3(P.xz*.83,15.)).b;
    col=C*shadedDiffuse(P,n,1.,vis)*(.77+.38*grain);
    col+=vec3(.026)*vis*pow(max(0.,dot(n,normalize(v+sun))),28.);
 }
#endif
#ifndef SOLID_SHADER
 else if(m>8.5){vec2 q=P.xz,ds=q-ship.xz;if(!rich){col=vec3(.08,.17,.18);}else{
// RG = sky/sun, B = coverage, A = distance to the actual wet mesh boundary.
vec4 transport=vec4(1.,1.,0.,1.);
if(waterLightLayer>=0.){
   vec2 xy=(q-sun.xz*(tideOffset/max(.2,sun.y))+vec2(417.,150.))/vec2(600.,300.);
   float page=step(.5,xy.x);
   vec2 st=vec2((xy.x*1024.-1.-page*510.)/512.,xy.y);
   transport=textureLod(scanMaps,vec3(st,waterLightLayer+page),0.);
}
vec3 depths;
if(transport.b>.5){
   float bankMetres=max(0.,(transport.a-.25)*16.);
   depths=vec3(bankMetres/18.,.24+.66*smoothstep(0.,9.,bankMetres),transport.g);
}else{
   vec2 fieldUV=clamp((q+vec2(182.,140.))/vec2(362.,253.),vec2(.002),vec2(.998));
   depths=texture(bankProfile,vec2(fieldUV.x,(1.+fieldUV.y*255.)/256.)).rgb;
}
float shore=1.-smoothstep(.08,2.5,depths.r*18.);
float range=length(eye-P);
float distanceFade=smoothstep(8.,112.,range);
// Larger wind waves survive minification at grazing angles. Rotate the
// short-wave coordinate system together with its slopes to keep crests coherent.
mat2 turn=mat2(.84,.5426,-.5426,.84);
vec2 mainUV=(q-vec2(.26,.57)*t)/9.43;
vec2 detailUV=turn*(q-vec2(-.09,.30)*t)/4.35;
vec4 band=texture(materials,vec3(mainUV,16.));
vec4 secondary=texture(materials,vec3(detailUV,16.));
vec2 longUV=(q-vec2(.41,.83)*t)/30.1;
vec2 swell=textureLod(materials,vec3(longUV,16.),1.1+distanceFade*2.4).rg-.5;
vec3 w1=band.rgb,w2=secondary.rgb;
float wind=.56+.57*fieldNoise(q*.079+vec2(.02,-.064)*t);
vec2 slope=(band.rg-.5)*.135+(band.ba-.5)*.068;
slope+=transpose(turn)*((secondary.rg-.5)*.09+(secondary.ba-.5)*.066);
slope=(slope*(1.-.33*distanceFade)+swell*.063)*wind*(1.-.46*shore);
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

#ifndef LAKE_PASS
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
#endif
n=normalize(vec3(slope.x,1.,slope.y));
float nv=max(dot(n,v),0.);float fres=.0204+.9796*p5(1.-nv);vec3 rr=reflect(-v,n),ref=vec3(0.);
vec4 planar=vec4(0.);
 float mirrorCoverage=0.;
if(reflection==1){
    if(mirrorAvailable==1){
       vec4 clip=mirrorVP*vec4(P.x,.10+tideOffset,P.z,1.);
       vec2 raw=clip.xy/max(.001,clip.w)*.5+.5;
       // The reflected ray is in world space. Project its difference from
       // the flat-water ray through the same (possibly cached) mirror lens.
       vec3 flatRay=vec3(-v.x,v.y,-v.z);
       vec4 deltaRay=mirrorVP*vec4(rr-flatRay,0.);
       float reach=mix(.64,.22,distanceFade)*(1.-.74*shore)*(.36+.64*lee);
       vec4 perturbed=clip+deltaRay*(range*reach);
       vec2 uv=raw+clamp(perturbed.xy/max(.001,perturbed.w)*.5+.5-raw,vec2(-.064),vec2(.064));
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
float occ=1.-smoothstep(.77,1.60,length(ds/vec2(1.16,2.7)));
float wet=1.-smoothstep(.18,3.0,depths.r*18.);
float vSun=shadows==0?1.:(transport.b>.5?transport.g:shadowAt(P,n,false));
 float crossBridge=dot(q,vec2(.940,-.342));
 float spanBridge=dot(q,vec2(.342,.940));
 float shadowUnder=max(1.-smoothstep(5.4,9.15,abs(crossBridge+23.9)),1.-smoothstep(4.7,8.5,abs(crossBridge+.1)));
 shadowUnder*=smoothstep(-5.,6.,spanBridge)*(1.-smoothstep(64.,79.,spanBridge));
 float sh=mix(.64,1.,vSun)*(1.-.30*shadowUnder);
float rippleL=.30+.98*w1.b+.37*w2.b;float transmission=exp(-1.08*max(0.,depths.g*2.65+tideOffset))*smoothstep(-182.,-174.,q.x);
 vec3 water;
 if(groundFinish==1){
   water=mix(vec3(.019,.055,.047),vec3(.084,.098,.052),transmission*.84)*(.85+.15*rippleL);
 }else{
   water=mix(vec3(.041,.066,.029),vec3(.109,.126,.061),transmission*.83)*(.88+.12*rippleL);
 }
 water*=(1.-occ*.24)*(.66+.34*lee);if(directionalLight==1){
    float waterLight=shadows==1?depths.b:1.;
    float skyAccess=1.-(1.-waterLight)*shadowUnder;
    if(waterLightLayer>=0.&&shadows==1){
       skyAccess=mix(skyAccess,transport.r,transport.b);
       waterLight=mix(waterLight,.31*skyAccess+.69*transport.g,transport.b);
    }else if(q.x< -176.&&shadows==1){
       float westShade=max(1.-smoothstep(5.9,6.9,abs(q.x+179.8)),1.-smoothstep(4.9,5.7,abs(q.x+379.8)));
       waterLight=mix(waterLight,1.-.89*westShade,smoothstep(176.,182.,-q.x));
    }
    float skyOcclusion=1.-(1.-skyAccess)*(1.-planar.a)*.81;
    float visibility=max(waterLight,.16);
    // Sunlit ripples retain colour while occluded water loses sky fill.
    vec3 body=water*visibility*mix(vec3(.57,.67,.72),vec3(1.),skyAccess);
    col=mix(body,ref*skyOcclusion,fres*.975);
 }else col=mix(water,ref*vec3(.94,.98,.92),fres*(restored==1?.86:.70))*sh;
float edgeContact=1.-smoothstep(.04,.88,depths.r*18.);
col*=(1.-.38*underLip)*(1.-.27*edgeContact)*(1.-.20*(1.-lee));
float sunDot=max(dot(rr,sun),0.);col+=vec3(2.43,2.24,1.88)*(pow(sunDot,1600.)*.71+pow(sunDot,120.)*.010)*vSun;
#ifndef LAKE_PASS
float bubbles=smoothstep(.34,.67,.57*w2.b+.43*w1.r);
col=mix(col,vec3(.37,.41,.35)*(.65+.35*vSun),aeration*(.09+.62*bubbles));
if(M==23.)col=mix(col,vec3(.40,.42,.36),C.y*wakePower*smoothstep(.32,.78,.64*w1.b+.36*w2.r)*.52);
#endif
if(wet>.05 && q.x>-65. && q.x<110.){
    float shelter=fieldNoise(q*vec2(.48,.15)+vec2(51.,13.));
    float mask=wet*smoothstep(.35,.64,shelter);
    vec4 pads=texture(materials,vec3(q*.17+.011*w1.rg,11.));
    col=mix(col,pow(pads.rgb,vec3(2.2))*(.43+.50*vSun),pads.a*mask);
}
}}
#endif
#ifndef LAKE_PASS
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
#endif
 #ifdef SURFACE_BAKE
 outColor=vec4(sqrt(clamp(col/4.,0.,1.)),1.);
 return;
 #endif
 if(M==24.&&baking==0){
   float horizon=smoothstep(320.,635.,length(P.xz))*(1.-smoothstep(42.,140.,eye.y));
   col=mix(col,vec3(.385,.448,.529),horizon);
 }
 #ifdef LAKE_PASS
 vec4 lakeAir=airPath(P-eye,sun,0.,false,directionalLight==1);
 if(directionalLight==0&&restored==0)lakeAir.a=.88*(1.-exp(-max(length(P-eye)-48.,0.)*.00077));
 col=mix(col,lakeAir.rgb,lakeAir.a);
 outColor=vec4(daylightFilm(col),temporalScene==1&&M==9.?0.:1.);
 #else
 #ifdef PLANT_SHADER
 if(baking==0)col=mix(col,plantAir.rgb,plantAir.a);
 #else
 if(baking==0||mirrorPass==1){
   vec4 air=airPath(P-eye,sun,P.y-.10-tideOffset,mirrorPass==1,directionalLight==1);
   if(directionalLight==0&&restored==0)air.a=.88*(1.-exp(-max(length(P-eye)-48.,0.)*.00077));
   col=mix(col,air.rgb,air.a);
 }
 #endif
 outColor=vec4(baking==1&&scannedAssets==1?pow(clamp(col*.55,0.,1.),vec3(1./2.2)):tone(col),baking==1?1.:((temporalScene==1&&(M==9.||M==23.||M==5.||M==25.||M==26.))?0.:coverage));
 #endif
}`;
