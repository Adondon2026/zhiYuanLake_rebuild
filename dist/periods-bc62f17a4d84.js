
'use strict';
// Two precomputed solar states. Geometry, camera, simulation and GL context stay live.
const lightSets=[{"deck":"assets/periods/8fcb0ac93916bcaf.png","probe":"assets/periods/8f057d2b7ae0e9b2.deflate","sky0":"assets/periods/f864212bdba43f32.webp","sky1":"assets/periods/33e66167cc388a6a.webp","sky2":"assets/periods/3497c025b61f4073.webp","sky3":"assets/periods/ea9d972906539a9f.webp","sky4":"assets/periods/d58da4fbcbf903cc.webp","sky5":"assets/periods/1f8745bc78fd64a7.webp","canopy":"assets/periods/570d02b78a1cc961.deflate","water0":"assets/periods/1ba2981c9551d3df.png","water1":"assets/periods/cef2e326b6014b45.png","light00":"assets/periods/00b7e26b2690128b.png","light01":"assets/periods/a68fe4766f724b3b.png","light02":"assets/periods/b813ecff9d70ffb3.png","light03":"assets/periods/47ce712e9038993a.png","light04":"assets/periods/1c84aeea18b3a94d.png","light05":"assets/periods/a389f113a31cbc19.png","light06":"assets/periods/a9cbcbc5a68d7340.png","light07":"assets/periods/5cc0ed1a36186ef2.png","light08":"assets/periods/660f163aacfdcc0c.png","light09":"assets/periods/9883e7fee3c5ea35.png","light10":"assets/periods/1f6263f22d33baac.png","light11":"assets/periods/f0824b4653f34bc7.png","light12":"assets/periods/7948f3f16d846980.png","light13":"assets/periods/5d580945b2ae458f.png","light14":"assets/periods/bc7acbbd08d66f66.png"},{"deck":"assets/periods/2084d1e4560fcaf5.png","probe":"assets/specular-data/1122-1.deflate","sky0":"assets/display-sky/991-1.webp","sky1":"assets/display-sky/991-2.webp","sky2":"assets/display-sky/991-3.webp","sky3":"assets/display-sky/991-4.webp","sky4":"assets/display-sky/991-5.webp","sky5":"assets/display-sky/991-6.webp","canopy":"assets/lake/canopy.deflate","water0":"assets/lake/water0.png","water1":"assets/lake/water1.png","light00":"assets/lake/light00.png","light01":"assets/lake/light01.png","light02":"assets/lake/light02.png","light03":"assets/lake/light03.png","light04":"assets/lake/light04.png","light05":"assets/lake/light05.png","light06":"assets/lake/light06.png","light07":"assets/lake/light07.png","light08":"assets/lake/light08.png","light09":"assets/lake/light09.png","light10":"assets/lake/light10.png","light11":"assets/lake/light11.png","light12":"assets/lake/light12.png","light13":"assets/lake/light13.png","light14":"assets/lake/light14.png"}];
const timeCache=[{},{}];
const startAtNoon=new URLSearchParams(location.search).get('time')==='noon';
// Keep initial buffer and texture allocation order identical for both entry
// points. Install noon through the live path before presenting the first frame.
let noon=false;
let timeBusy=false,originalTint,parkCanvas,timeNoticeTimer;
function willowRows(placements){
 const trees=[];
 for(let i=0;i<placements.length;i+=8){
   const [x,y,z,w,h,species,tint,variant]=placements.slice(i,i+8);
   if(species!==1&&species!==5)continue;
   const id=Math.floor((1+variant)*4)&7,a=id*Math.PI/4;
   const r=w*.68;
   trees.push({x,y,z,lo:[x-r,y-.2,z-r],hi:[x+r,y+h+.2,z+r],
      row:[x,y,z,id+.5*Math.abs(tint),w/(9.4+.64*variant),h/(10.19+.4*variant),Math.cos(a),Math.sin(a)]});
 }
 
 return trees;
}
const timePrograms=new Map();
function trackTimeProgram(p){
 const loc=gl.getUniformLocation(p,'noonMode');
 if(loc===null)return;
 timePrograms.set(p,loc);
 if(noon){gl.useProgram(p);gl.uniform1i(loc,1);}
}
function setTimeUniforms(){
 for(const [p,loc] of timePrograms){gl.useProgram(p);gl.uniform1i(loc,+noon);}
}
function savePeriod(){
 const state=timeCache[+noon],c=landscapeCards;
 Object.assign(state,{main,solidProgram,solidShaderActive,skyP,vegetationProgram,treeCards,
   photoLights,hdrTexture,specularProbe,canopyTransmission,
   parkProgram:c.programCard,source:c.source,
   shrubs:c.shrubs&&{p:c.shrubs.p,groups:c.shrubs.groups},
   willows:c.willows&&{p:c.willows.p,trees:c.willows.trees}});
}
function switchTrees(bytes){
 canopyTransmission=bytes;
 if(!bytes||!originalTint)return;
 const offset=bytes.length-TREE_LOCATIONS.length;
 TREE_LOCATIONS.forEach((row,i)=>{
    row[5]=originalTint[i]*bytes[offset+i]/255;
    instanceData.delete(row);
 });
}
function setPeriodTextures(state){
 hdrTexture=state.hdrTexture;specularProbe=state.specularProbe;
 bindPhotoTextures();
 gl.activeTexture(gl.TEXTURE11);gl.bindTexture(gl.TEXTURE_CUBE_MAP,hdrTexture);
 gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D_ARRAY,scans);
 for(let i=0;i<state.layers.length;i++)
   gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i?lakeFirstLayer+i-1:dockLayer+1,512,512,1,gl.RGBA,gl.UNSIGNED_BYTE,state.layers[i]);
 if(state.park){
   gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,15,512,512,1,gl.RGBA,gl.UNSIGNED_BYTE,state.park);
   gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
 }
}
function restorePeriod(state){
 const c=landscapeCards;
 ({main,solidProgram,solidShaderActive,skyP,vegetationProgram,photoLights,treeCards}=state);
 c.programCard=state.parkProgram;c.source=state.source;c.origin=null;
 if(c.shrubs)Object.assign(c.shrubs,state.shrubs);
 if(c.willows)Object.assign(c.willows,state.willows);
 switchTrees(state.canopyTransmission);
 setPeriodTextures(state);bindLighting(photoLights);
}
async function decodeTimeAssets(which){
 const set=lightSets[+which],state=timeCache[+which];
 const pages=lakeFirstLayer<0?[]:[...lakePages.map((_,i)=>set['light'+String(i).padStart(2,'0')]),set.water0,set.water1];
 // Decode before touching bindings. Existing frames can still be displayed.
 const [layers,sky,values,trees]=await Promise.all([
  Promise.all([set.deck,...pages].map(textureImage)),
  Promise.all(Array.from({length:6},(_,i)=>textureImage(set['sky'+i]))),
  unpack(set.probe,Uint16Array),
  canopyTransmission?unpack(set.canopy,Uint8Array):null
 ]);
 if(trees&&trees.length!==canopyTransmission.length)throw Error('树冠数据不匹配');
 return {layers,sky,values,trees};
}
function makePeriod(state,data){
 Object.assign(state,{layers:data.layers,hdrTexture:uploadTimeSky(data.sky),specularProbe:uploadTimeProbe(data.values)});
 const c=landscapeCards;
 switchTrees(data.trees);setPeriodTextures(state);
 const positions=landscapePlacements();
 if(canopyTransmission)for(let i=0;i<positions.length;i+=8)positions[i+6]*=canopyTransmission[i/8]/255;
 if(c.shrubs){c.shrubs.groups=shrubGroups(positions);}
 if(c.willows){c.willows.trees=willowRows(positions);}
 bakeParkShade(parkCanvas,positions,c.shrubs);
 c.source=new Float32Array(positions);c.origin=null;
 // Reuse the sky-access atlas, but generate both direct shadow maps and
 // distant shore reflections under the new sun. Never swap VAOs of the lake.
 const treeShader=treeCards.p;treeCards=null;lodKey=null;gl.depthMask(true);gl.enable(gl.DEPTH_TEST);
 photoLights=bakeLake(photoLights.textures[2]);bindLighting(photoLights);
 treeCards=prepareTreeCards(treeShader);
 savePeriod();
 parkCanvas=null;
}
function syncTimeUI(){
 const name=noon?'noon':'dawn';
 document.body.dataset.time=name;
 document.querySelectorAll('[data-sun]').forEach(b=>{
   b.setAttribute('aria-pressed',String(b.dataset.sun===name));b.disabled=timeBusy;
 });
}
function timeNotice(message){
 const el=document.getElementById('period-message');clearTimeout(timeNoticeTimer);
 el.textContent=message;el.hidden=!message;
 if(message&&!timeBusy)timeNoticeTimer=setTimeout(()=>{el.hidden=true},3500);
}
async function changePeriod(next,starting=false){
 if(timeBusy||next===noon||(!starting&&document.body.dataset.renderer!=='ready'))return;
 if(bakedWorld){timeNotice('离线编译测试模式不支持更换时段');return;}
 const previous=noon,state=timeCache[+next];
 timeBusy=true;syncTimeUI();
 let failure='';
 try{
   let data;
   if(!state.main){
     timeNotice(next?'正在准备正午光照…':'正在准备晨光…');
     data=await decodeTimeAssets(next);
   }
   if(!starting)await new Promise(requestAnimationFrame);
   noon=next;setTimeUniforms();lightingControls.fill=noon?.35:.93;
   if(state.main)restorePeriod(state);else makePeriod(state,data);
 }catch(e){
   console.error(e);failure='切换失败，已保留原时段';
   noon=previous;lightingControls.fill=noon?.35:.93;
   setTimeUniforms();restorePeriod(timeCache[+previous]);
 }finally{
   lodKey=null;grassKey=null;distantTrees.clear();
   clearMirrorPose();resetExposure();clearGPUFrames();start=0;
   timeBusy=false;syncTimeUI();timeNotice(failure);
 }
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-sun]');
 if(button){button.blur();changePeriod(button.dataset.sun==='noon');}
});
document.addEventListener('keydown',e=>{
 if(e.code==='KeyT'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing){
   e.preventDefault();changePeriod(!noon);
 }
});




const worldArtifactAvailable = false;
'use strict';
const worldBuildKey = 'cd4cb3589228fa7257196417950d5697975d13fdf0f24c0136ecdbce3a8a4278';
'use strict';const $=id=>document.getElementById(id),cv=$('c'),gl=cv.getContext('webgl2',{antialias:false,alpha:false});
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>mul(a,1/Math.max(Math.hypot(...a),1e-8));
function mm(a,b){let o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o}function look(e,t,u=[0,1,0]){let z=norm(sub(e,t)),x=norm(cross(u,z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])}function perspective(f,a,n,F){let k=1/Math.tan(f/2);return new Float32Array([k/a,0,0,0,0,k,0,0,0,0,(F+n)/(n-F),-1,0,0,2*F*n/(n-F),0])}function ortho(l,r,b,t,n,f){return new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1])}
// All paths exchange linear light. A reflected ray travels from the surface
// to the water here, then from the water to the eye in the lake shader.
const airGLSL=`
#ifndef ZHIYUAN_SOLAR
#define ZHIYUAN_SOLAR
uniform highp int noonMode;
#define atNoon (noonMode==1)
#endif

vec4 airPathMorning(vec3 delta,vec3 light,float aboveWater,bool mirror,bool daylight){
 float d=max(.001,length(delta));
 float mu=clamp(dot(delta,light)/d,0.,1.);
 if(mirror)d*=clamp(aboveWater/max(.001,delta.y),0.,1.);
 float u=mu*mu;u*=u;
 vec3 haze=vec3(.34,.385,.45)+vec3(.56,.375,.24)*u*(.45+.55*u);
 float optical=d*(.00058+.00058*smoothstep(20.,195.,d));
 return vec4(haze,1.-exp(-optical));
}

vec4 airPathMidday(vec3 delta,vec3 light,float aboveWater,bool mirror,bool daylight){
 float d=max(.001,length(delta));
 float mu=max(0.,dot(delta,light)/d);
 if(mirror)d*=clamp(aboveWater/max(.001,delta.y),0.,1.);
 if(!daylight)return vec4(vec3(.36,.40,.40),.88*(1.-exp(-max(d-48.,0.)*.00148)));
 // Little veiling in the first few metres. Forward scatter is warmer.
 float mu2=mu*mu;
 float forwardScatter=mu2*mu2*(.46+.54*mu2*mu2);
 vec3 mist=vec3(.319,.412,.524)+vec3(.45,.333,.195)*forwardScatter;
 float depth=d*(.00042+.00094*smoothstep(0.,108.,d));
 return vec4(mist,1.-exp2(-depth));
}
vec4 airPath(vec3 delta,vec3 light,float aboveWater,bool mirror,bool daylight){if(atNoon)return airPathMidday(delta,light,aboveWater,mirror,daylight);return airPathMorning(delta,light,aboveWater,mirror,daylight);}
`;
const filmGLSL=`
#ifndef ZHIYUAN_SOLAR
#define ZHIYUAN_SOLAR
uniform highp int noonMode;
#define atNoon (noonMode==1)
#endif

vec3 daylightFilmMorning(vec3 c){
 // RGB approximation calibrated on a 1024-step linear ramp through the saved
 // master view. No display LUT fetch or additional full-screen pass.
 c=max(c,vec3(0.));
 float Y=dot(c,vec3(.2126,.7152,.0722));
 c=mix(c,vec3(Y),.125+.11*smoothstep(.65,3.,Y));
 return clamp((c*(.277443*c+4.224136)-.009718)/(c*(.238578*c+4.441098)+1.),0.,1.);
}

vec3 daylightFilmMidday(vec3 c){
 c=max(c,vec3(0.));
 // Temper saturated shadows before the per-channel shoulder. Keep neutral
 // whites neutral and preserve separation in luminous clouds.
 float y=dot(c,vec3(.2126,.7152,.0722));
 c=mix(c,vec3(y),.10-.065*smoothstep(.03,.40,y))*1.14;
 vec3 mapped=c*(2.51*c+.034)/(c*(2.49*c+.59)+.14);
 return pow(clamp(mapped,0.,1.),vec3(1./2.2));
}
vec3 daylightFilm(vec3 c){if(atNoon)return daylightFilmMidday(c);return daylightFilmMorning(c);}
`;
const domeGLSL=`
#ifndef ZHIYUAN_SOLAR
#define ZHIYUAN_SOLAR
uniform highp int noonMode;
#define atNoon (noonMode==1)
#endif

vec3 daySkyMorning(vec3 source,vec3 ray){
 vec3 sky=20.*source*source*source;
 return mix(vec3(.43,.39,.35),sky,smoothstep(-.04,.055,ray.y));
}

vec3 daySkyMidday(vec3 source,vec3 ray){
 float horizon=1.-smoothstep(.0,.39,ray.y);
 float glow=pow(max(0.,dot(ray,sun)),12.);
 vec3 sky=10.*source*source*source;
 float clouds=smoothstep(.25,.87,sky.r);
 sky*=mix(vec3(.96,1.13,1.34),vec3(1.42,1.415,1.39),clouds);
 return mix(sky,vec3(.55,.67,.79),horizon*.22)+glow*vec3(.18,.138,.097);
}
vec3 daySky(vec3 source,vec3 ray){if(atNoon)return daySkyMidday(source,ray);return daySkyMorning(source,ray);}
`;

const skyIrradianceGLSL=`
#ifndef ZHIYUAN_SOLAR
#define ZHIYUAN_SOLAR
uniform highp int noonMode;
#define atNoon (noonMode==1)
#endif

// Low-frequency diffuse response projected from the sunless environment cube.
vec3 skyIrradianceMorning(vec3 n,float backTransmission){
 return max(vec3(.012),vec3(0.2358442,0.2746098,0.3264354)+(1.-2.*backTransmission)*(vec3(0.1167855,0.0949014,0.0625344)*n.x+vec3(0.1474406,0.1872451,0.2645756)*n.y+vec3(0.0538045,0.0444662,0.0322379)*n.z)+vec3(0.0833087,0.0761423,0.0587182)*(n.x*n.y)+vec3(0.0408281,0.0397254,0.0339359)*(n.y*n.z)+vec3(0.0689192,0.0667606,0.0628227)*(n.x*n.z)+vec3(-0.0209286,-0.0188792,-0.0143706)*(3.*n.y*n.y-1.)+vec3(0.0245951,0.0205473,0.0142125)*(n.x*n.x-n.z*n.z));
}


// Low-frequency diffuse response projected from the sunless environment cube.
vec3 skyIrradianceMidday(vec3 n,float backTransmission){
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

vec3 skyIrradiance(vec3 n,float backTransmission){if(atNoon)return skyIrradianceMidday(n,backTransmission);return skyIrradianceMorning(n,backTransmission);}
`;
const skyVisibilityGLSL=`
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
`;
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
    float mip=log2(max(1.4,max(footprint.x,footprint.y)));
    return textureLod(scanMaps,vec3(uv,12.),mip);
}
// The granite scan contains decorative lines outside its upper-left stone.
// Mirror only the inner rectangle, with derivatives taken before the fold.
vec3 graniteGrain(vec2 st){
    if(photoLayers[2]<0.)return texture(scanMaps,vec3(st,13.)).rgb;
    vec2 uv=vec2(.074,.158)+vec2(.257,.258)*abs(2.*fract(st*1.5)-1.);
    return textureGrad(scanMaps,vec3(uv,photoLayers[2]),dFdx(st)*.771,dFdy(st)*.774).rgb;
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
float bollardSun(vec3 wp){
 vec2 st=mat2(.994387,.105802,-.105802,.994387)*(wp.xz-vec2(-117.,-19.05));
 vec2 dir=mat2(.994387,.105802,-.105802,.994387)*sun.xz;
 float u0=st.x+(-.595-st.y)*dir.x/dir.y;
 float radial=max(0.,abs(u0)-4.);
 float u=2.*floor(.5*(u0+.0065*radial*radial*dir.x/dir.y)+.5);
 if(abs(u)<5.||u< -10.1||u>20.1)return 1.;
 float k=max(0.,abs(u)-4.);
 float lip=.0065*k*k+.01;
 float span=(.994387*u+.105802*lip-9.)/12.;
 float ramp=span<0.?smoothstep(5.,9.03,u):1.-smoothstep(20.75,22.,u);
 lip-=.13095*4.*span*(1.-span)*ramp;
 vec3 offset=vec3(u-st.x,.552-wp.y,lip-.605-st.y);
 vec3 l=vec3(dir.x,sun.y,dir.y);
 float t=max(0.,dot(offset,l));
 float r=length(offset-l*t);
 float width=.008+.009*t;
 return smoothstep(.215-width,.215+width,r);
}
vec3 quayContact(vec3 wp){
  vec2 local=mat2(.994387,.105802,-.105802,.994387)*(wp.xz-vec2(-117.,-19.05));
  vec2 pix=vec2(local.x+13.5,local.y-.05)*(512./12.)+vec2(0.,84.);
  if(pix.x<2.||pix.x>1534.||pix.y<.5||pix.y>167.5)return vec3(1.);
  float row=floor(pix.x/512.);
  vec2 uv=vec2(clamp(pix.x-row*512.,.5,511.5),pix.y+2.+170.*row)/512.;
  vec3 occlusion=textureLod(scanMaps,vec3(uv,dockLayer+2.),0.).rgb;
  return mix(vec3(1.),max(occlusion,vec3(.21)),1.-smoothstep(19.,36.,length(wp-eye)));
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
        vec4 grain=texture(scanMaps,vec3(st*.87,13.),-.48);
        vec4 broad=shorelineMaterial(p);
        float weather=groundFinish==1?smoothstep(.27,.84,broad.b):0.;
        vec2 gap=vec2(.0055+.002*(grain.r-.54));
        vec2 joint=clamp((.5*(footprint+gap)-abs(edge))/footprint,vec2(0.),min(vec2(1.),gap/footprint));
        float seam=max(joint.x,joint.y);
        float visible=1.-smoothstep(.14,.55,max(footprint.x,footprint.y));
        float slab=(seed-.5)*visible;
        float fleck=clamp(1.+1.44*(grain.r-.56),.66,1.35);
        vec3 stone=pow(scan.rgb,vec3(2.2))*(atNoon?vec3(.968,1.07,1.17):vec3(1.07,1.119,1.195));
        base=mix(stone,(atNoon?vec3(.29,.29,.273):vec3(.46,.45,.44)),.48)*fleck*(1.+slab*vec3(.22,.19,.16));
        base*=.90+.17*broad.r;
        if(groundFinish==1)base=weatheredPaving(base,broad);
        vec2 bevel=sign(edge)*(1.-smoothstep(vec2(.002),vec2(.010),abs(edge)));
        bevel*=1.-smoothstep(vec2(.005),vec2(.04),footprint);
        vec2 slope=bevel*.26+vec2(scan.a-.5,grain.r-.54)*.16;
        slope+=vec2(slab,cellHash(id+.71)-.5)*.017*visible;
        vec2 world=slope*axis;
        n=normalize(n-vec3(world.x,0.,world.y));
        rough=clamp(.73+.13*slab-.28*weather+.24*(scan.a-.5),.33,.92);
        ao=(1.-.22*seam)*(.95+.05*scan.a);
        base*=1.-.31*seam;
        if(P.x< -93.&&P.x> -133.&&abs(P.z+19.)<5.)base*=quayContact(P);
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
        if(M!=53.&&hasLakeLight()){
           vec4 transport=lakeDiffuse();
           vec3 radiance=transport.rgb*(atNoon?vec3(.68,.68,.63):vec3(.93,.94,.96));
           indirect=mix(indirect,radiance,.84);
           if(shadows==1){
              bool stoneStep=M==54.||M==55.;
              bool vertical=M==30.||M==37.||M==28.||M==29.;
              float weight=stoneStep?1.:(vertical?.72:(M==31.?.22:.44));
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
              if(!atNoon&&(M==12.||M==49.)&&n.y>.8){
                 vis=smoothstep(.06,.86,transport.a);
                 if(abs(p.x+113.)<20.&&abs(p.z+19.)<6.)vis=min(vis,bollardSun(p));
              }
           }
        }
        return indirect*ao+max(dot(n,sun),0.)*vis*(atNoon?vec3(2.08,1.94,1.70):vec3(1.385,.958,.569));
    }
    float diffuseVisibility=mix(.30,1.,visibility);
    return vec3(.028)+fill*skyIrradiance(n,0.)*diffuseVisibility*ao
        +max(dot(n,sun),0.)*vis*(atNoon?vec3(2.08,1.94,1.70):vec3(1.385,.958,.569));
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
        col=albedo*interior*(indirect+direct*sv*(atNoon?vec3(1.26,1.20,1.02):vec3(1.39,.965,.58)));
    }else col=albedo*interior*(.17+fill*diffuseSky*(.38+.62*skyVis(P))+nl*sv*(atNoon?vec3(1.26,1.20,1.02):vec3(1.39,.965,.58)));
    if(leaf)col+=albedo*(atNoon?vec3(.10,.17,.053):vec3(.21,.137,.037))*pow(max(dot(-v,sun),0.),2.)*sv;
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
   vec3 stone=mix(vec3(.34,.34,.33),pow(slab.rgb,vec3(2.2)),.48);
   if(stoneFinish==1)stone*=.96+.72*(grain-.54)-.48*wet;
   col=stone*(1.-.50*seam)*shadedDiffuse(P,n,1.,hasLakeLight()?1.:railingSun(P,n));
}else if(M==53.){
   // Triplanar aggregate keeps the close-up bollards free of polar seams.
   vec3 w=pow(abs(n),vec3(4.));w/=max(.001,w.x+w.y+w.z);
   vec3 q=P*1.62;
   float fleck=dot(w,vec3(graniteGrain(q.yz).r,graniteGrain(q.xz).r,graniteGrain(q.xy).r));
   float grain=stoneFinish==1?clamp(.96+1.3*(fleck-.42),.50,1.36):1.;
   vec3 albedo=C*vec3(.74,.75,.76)*mix(1.,grain,.88);
   float occ=.49+.51*smoothstep(-.72,.12,n.y);
   col=albedo*(skyIrradiance(n,0.)*(atNoon?.274:.78)*occ+max(dot(n,sun),0.)*railingSun(P,n)*(atNoon?vec3(1.88,1.72,1.50):vec3(1.95,1.35,.79)));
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
      stone=mix((atNoon?vec3(.37,.36,.328):vec3(.46,.45,.438)),baseStone,.37)*vec3(.99,1.04,1.11);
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
      ao*=.69+.31*smoothstep(.17,.40,contact);
      stone*=.62+.38*smoothstep(.17,.235,contact);
   }
   vec3 light=shadedDiffuse(P,n,ao,vis);
   if(riserBounce==1&&n.y<.45)light+=vec3(.047,.052,.044)*(.6+.4*ao);
   if(horizontal)stone*=quayContact(P);
   col=stone*light;
   #ifdef SURFACE_BAKE
   bakeAux=vec4(octEncode(n),0.,clamp(wet*ao,0.,1.));
#else
   col+=vec3(.024,.018,.013)*wet*pow(1.-max(0.,dot(n,v)),3.)*ao;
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
    vec2 tile=floor(cell);
    vec2 slope=micro.gb-.5;
    slope+=vec2(cellHash(tile),cellHash(tile+13.1))*.10-.05;
    n=normalize(n+vec3(slope.x,0.,-slope.y)*.22);
  }
  float vis=sunVis(P,n);
  vec3 r=reflect(-v,n);
  float shine=0.;
  if(M==25.){
    vec3 ds=r-sun;
    float lobe=dot(ds.xz,ds.xz)+.265*ds.y*ds.y;
    shine=atNoon?pow(max(dot(n,normalize(v+sun)),0.),mix(125.,32.,rough))*.24:exp2(-lobe*mix(290.,58.,rough))*5.9*(.33+.67*micro.r);
  }
  float specF=.037+.62*p5(1.-clamp(dot(n,v),0.,1.));
  if(M==26.)col=tint*(shadedDiffuse(P,n,cavity,vis*(atNoon?.76:.32))+vec3(.06,.089,.098)*(1.-max(n.y,0.)));
  if(M==25.){
    // Tile is projected from above with Blender +Y at the top, matching local -Z.
    vec3 relief=texture(scanMaps,vec3(cell,dockLayer+1.)).rgb;
    vec3 diffuse=relief*relief*C.r*mix(atNoon?.43:.86,1.,vis);
    col=diffuse*(.86+.14*micro.r)*(.8+.36*sunFade)*(1.-.12*wear);
  }
  col+=roughEnvironment(r,rough)*specF*(1.-.62*rough)*(M==25.?1.:.27)+vis*shine*vec3(1.,.73,.51);
 }else if(M==46.){
    float vis=sunVis(P,n);
    float grain=photoLayers[0]>=0.?texture(scanMaps,vec3(P.xz*2.,photoLayers[0])).r:texture(materials,vec3(P.xz*.83,15.)).b;
    col=C*shadedDiffuse(P,n,1.,vis)*(.77+.38*grain);
    vec3 h=normalize(v+sun);
    float rim=pow(1.-clamp(dot(n,v),0.,1.),4.);
    col+=vec3(.085)*vis*pow(max(0.,dot(n,h)),42.)+roughEnvironment(reflect(-v,n),.43)*(.019+.17*rim)*max(0.,n.y);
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
float footprint=max(length(dFdx(q)),length(dFdy(q)));
float filterFar=smoothstep(.07,1.55,footprint);
float lod=max(0.,log2(max(.001,range*.19)))+filterFar*1.35;
vec4 band=textureLod(materials,vec3(mainUV,16.),lod);
vec4 secondary=textureLod(materials,vec3(detailUV,16.),lod+1.05);
vec2 longUV=(q-vec2(.41,.83)*t)/30.1;
vec2 swell=textureLod(materials,vec3(longUV,16.),1.1+distanceFade*2.4).rg-.5;
vec3 w1=band.rgb,w2=secondary.rgb;
float wind=.56+.57*fieldNoise(q*.079+vec2(.02,-.064)*t);
vec2 slope=(band.rg-.5)*.154+(band.ba-.5)*.087;
slope+=transpose(turn)*((secondary.rg-.5)*.09+(secondary.ba-.5)*.066);
slope=(slope*(1.-.33*distanceFade-.18*filterFar)+swell*.064)*wind*(1.-.46*shore);
if(waves==0)slope=vec2(0.);
vec2 dock=mat2(.9944,.1058,-.1058,.9944)*(q-vec2(-117.,-19.05));
float lee=1.;
if(abs(dock.x)<8.&&abs(dock.y-3.25)<7.5){
   vec2 apron=max(abs(dock-vec2(0.,1.25))-vec2(4.,1.25),0.);
   vec2 left=max(abs(dock-vec2(-2.5,4.5))-vec2(1.5,2.),0.);
   vec2 right=max(abs(dock-vec2(2.5,4.5))-vec2(1.5,2.),0.);
   float edge=min(length(apron),min(length(left),length(right)));
   lee=smoothstep(.025,1.25,edge);
   slope*=.41+.59*lee;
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
       float reach=mix(.64,.22,distanceFade)*(1.-.36*filterFar)*(1.-.74*shore)*(.36+.64*lee);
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
       vec3 dome=daySky(textureLod(reflectedSky,rr,(atNoon?3.4+wind:2.6+wind)).rgb,rr)*(atNoon?vec3(.84,.88,.85):vec3(.99,.986,.97));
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
   water=mix((atNoon?vec3(.019,.055,.047):vec3(.017,.042,.036)),(atNoon?vec3(.084,.098,.052):vec3(.064,.085,.051)),transmission*.84)*(.85+.15*rippleL);
 }else{
   water=mix(vec3(.041,.066,.029),vec3(.109,.126,.061),transmission*.83)*(.88+.12*rippleL);
 }
 water*=(1.-occ*.24)*(.66+.34*lee);if(directionalLight==1){
    float waterLight=shadows==1?depths.b:1.;
    float skyAccess=1.-(1.-waterLight)*shadowUnder;
    if(waterLightLayer>=0.&&shadows==1){
       skyAccess=mix(skyAccess,transport.r,transport.b);
       waterLight=mix(waterLight,(atNoon?.31*skyAccess+.69*transport.g:.66*skyAccess+.34*transport.g),transport.b);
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
float sunDot=clamp(dot(rr,sun),0.,1.);
 if(atNoon){
  col+=vec3(2.43,2.24,1.88)*(pow(sunDot,1600.)*.71+pow(sunDot,120.)*.010)*vSun;
 }else{
 float spread=clamp(lod*.3,0.,1.);
 float solar=pow(sunDot,mix(3720.,1780.,spread))*mix(59.,29.,spread)+pow(sunDot,490.)*.59;
 col+=vec3(1.,.716,.48)*solar*vSun*(.32+.68*fres);}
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
const displaySkyFaces=[lightSets[+noon].sky0, lightSets[+noon].sky1, lightSets[+noon].sky2, lightSets[+noon].sky3, lightSets[+noon].sky4, lightSets[+noon].sky5];
const skyVS=`#version 300 es
const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 uv;void main(){uv=p[gl_VertexID];gl_Position=vec4(uv,.99999,1.);}`;
const skyFS=`#version 300 es
precision highp float;in vec2 uv;uniform vec3 forward,right,up,sun;uniform float aspect,hdrRotation,halfFov;uniform vec2 sampleJitter;uniform int scannedAssets,directionalLight;uniform highp samplerCube hdrSky;uniform highp sampler2DArray materials;out vec4 color;
${domeGLSL}
${filmGLSL}
void main(){vec3 d=normalize(forward+right*(uv.x+sampleJitter.x)*aspect*halfFov+up*(uv.y+sampleJitter.y)*halfFov);vec2 st=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);if(scannedAssets==1){
        vec3 source=texture(hdrSky,d).rgb;
        if(directionalLight==1){color=vec4(daylightFilm(daySky(source,d)),1.);return;}
        vec3 sky=mix(10.*source*source*source,vec3(.35,.46,.50),.115)*1.07;
        sky=sky*(2.51*sky+.03)/(sky*(2.43*sky+.59)+.14);
        color=vec4(pow(clamp(sky,0.,1.),vec3(1./2.2)),1.);
        return;
    }
    vec3 c=texture(materials,vec3(st,7.)).rgb;c+=vec3(.30,.22,.12)*pow(max(dot(d,sun),0.),45.);color=vec4(c,1.);}`;
function program(v,f){let p=gl.createProgram();for(let [type,src]of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));trackTimeProgram(p);return p}
const color=h=>h.match(/../g).map(x=>Math.pow(parseInt(x,16)/255,2.2));let seed=772;function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
function builder(){let v=[];
function smoothTriangle(points,normals,albedo,mat){
   for(const [i,p] of points.entries())v.push(...p,...normals[i],...albedo,mat);
}
function texturedTriangle(a,b,c,attributes,mat,n=norm(cross(sub(b,a),sub(c,a)))){
   for(const [i,p] of [a,b,c].entries())v.push(...p,...n,...attributes[i],mat);
}function tri(a,b,c,col,m,n){n=n||norm(cross(sub(b,a),sub(c,a)));for(let p of [a,b,c])v.push(...p,...n,...col,m)}function face(ps,h,m,n){let col=typeof h==='string'?color(h):h;for(let i=1;i<ps.length-1;i++)tri(ps[0],ps[i],ps[i+1],col,m,n)}function box(x,y,z,w,h,l,top,side=top,m=2){let a=[[x-w/2,y,z-l/2],[x+w/2,y,z-l/2],[x+w/2,y,z+l/2],[x-w/2,y,z+l/2]],b=a.map(p=>[p[0],y+h,p[2]]);for(let i=0;i<4;i++)face([a[i],b[i],b[(i+1)%4],a[(i+1)%4]],side,m);face(b.slice().reverse(),top,m,[0,1,0]);face(a,side,m,[0,-1,0])}function cyl(x,y,z,r,h,hex,m=6,s=12,rt=r){let a=[],b=[];for(let i=0;i<s;i++){let q=i*2*Math.PI/s;a.push([x+r*Math.cos(q),y,z+r*Math.sin(q)]);b.push([x+rt*Math.cos(q),y+h,z+rt*Math.sin(q)])}for(let i=0;i<s;i++)face([a[i],b[i],b[(i+1)%s],a[(i+1)%s]],hex,m);face(b.slice().reverse(),hex,m,[0,1,0])}function blob(x,y,z,r,h,hex,m=7){let rings=6,s=12;function pt(i,j){let a=i*Math.PI/rings,b=j*2*Math.PI/s;return[x+r*Math.sin(a)*Math.cos(b),y+h*.5*Math.cos(a),z+r*Math.sin(a)*Math.sin(b)]}for(let i=0;i<rings;i++)for(let j=0;j<s;j++){let ps=[pt(i,j),pt(i+1,j),pt(i+1,j+1),pt(i,j+1)];let n=norm(sub(ps.reduce((a,b)=>add(a,mul(b,.25)),[0,0,0]),[x,y,z]));face(ps,hex,m,n)}}function tree(x,y,z,w,h,angle){let pick=Math.abs(Math.floor(x*73+z*13))%4,layer=pick===0?9:13+pick,flip=Math.sin(x*19+z*7)>0;for(let j=0;j<2;j++){let a=angle+j*Math.PI/2,dx=Math.cos(a)*w/2,dz=Math.sin(a)*w/2;let ps=[[x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz]],uv=[[0,1],[1,1],[1,0],[0,0]];for(let k of [0,1,2,0,2,3])v.push(...ps[k],0,1,0,flip?1-uv[k][0]:uv[k][0],uv[k][1],layer,8);}}function finish(chunked=false,collidable=false,clipGeometry=false,compileSurface=false){if(collidable)registerCollisionTriangles(v);let vao=gl.createVertexArray();gl.bindVertexArray(vao);let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);for(let [i,n,off]of [[0,3,0],[1,3,3],[2,3,6],[3,1,9]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,40,off*4)}const mesh={vao,count:v.length/10};
 if(compileSurface)mesh.sourceVertices=new Float32Array(v);
 if(mesh.count){
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
   for(let k=0;k<v.length;k+=10)for(let a=0;a<3;a++){
     lo[a]=Math.min(lo[a],v[k+a]);hi[a]=Math.max(hi[a],v[k+a]);
   }
   // Covers the fixed production tide and round railing proxy tolerances.
   mesh.bounds={lo:lo.map(x=>x-.25),hi:hi.map(x=>x+.25)};
 }
 if(clipGeometry){
   mesh.clipTriangles=new Float32Array(mesh.count*3);
   for(let i=0;i<mesh.count;i++)for(let k=0;k<3;k++)mesh.clipTriangles[i*3+k]=v[i*10+k];
 }
 // Contiguous triangle ranges preserve original geometry and drawing order.
 // Only static shoreline meshes request bounds. No duplicate GPU geometry.
 if(chunked){
   mesh.ranges=[];
   const batch=1536;
   for(let first=0;first<mesh.count;first+=batch){
     const count=Math.min(batch,mesh.count-first),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
     for(let k=first*10;k<(first+count)*10;k+=10)for(let a=0;a<3;a++){
       lo[a]=Math.min(lo[a],v[k+a]);hi[a]=Math.max(hi[a],v[k+a]);
     }
     // Account for the permitted tide displacement of ramp vertices.
     lo[1]-=.2;hi[1]+=.2;
     mesh.ranges.push({first,count,lo,hi});
   }
 }
 return mesh}function bankCard(a,b,height,uvA,uvB,top,bottom,shade,capA=1,capB=1){
    const points=[a,b,[b[0],b[1]+height*capB,b[2]],[a[0],a[1]+height*capA,a[2]]];
    const uv=[[uvA,bottom],[uvB,bottom],[uvB,top],[uvA,top]];
    for(const i of [0,1,2,0,2,3])v.push(...points[i],0,1,0,...uv[i],shade,21);
}return{face,box,cyl,blob,tree,bankCard,finish,texturedTriangle,smoothTriangle,vertexCount:()=>v.length/10}}
const locs=new Map();const u=(p,n)=>{if(!locs.has(p))locs.set(p,new Map());const m=locs.get(p);if(!m.has(n))m.set(n,gl.getUniformLocation(p,n));return m.get(n)},m4=(p,n,v)=>gl.uniformMatrix4fv(u(p,n),false,v),v3=(p,n,v)=>gl.uniform3fv(u(p,n),v),f1=(p,n,v)=>gl.uniform1f(u(p,n),v),i1=(p,n,v)=>gl.uniform1i(u(p,n),v);
function meshDraw(p,mesh,shift){v3(p,'shift',shift);gl.bindVertexArray(mesh.vao);gl.drawArrays(gl.TRIANGLES,mesh.first||0,mesh.count)}

// Conservative AABB clip test in homogeneous coordinates. If any plane
// excludes the entire range, none of its triangles can contribute.
function clipPlanes(m){
 const rows=[0,1,2,3].map(i=>[m[i],m[i+4],m[i+8],m[i+12]]);
 return [0,1,2].flatMap(i=>[1,-1].map(s=>rows[3].map((x,j)=>x+s*rows[i][j])));
}
function rangeVisible(range,planes){
 for(const p of planes){
   const x=p[0]>=0?range.hi[0]:range.lo[0],
         y=p[1]>=0?range.hi[1]:range.lo[1],
         z=p[2]>=0?range.hi[2]:range.lo[2];
   if(p[0]*x+p[1]*y+p[2]*z+p[3]<-1e-5)return false;
 }
 return true;
}
function meshDrawVisible(p,mesh,shift,vp,extraPlanes=[]){
 if(!vp){meshDraw(p,mesh,shift);return;}
 const planes=clipPlanes(vp).concat(extraPlanes),runs=[];
 // All current culled meshes are static in world space (shift=zero).
 if(mesh.bounds&&!rangeVisible(mesh.bounds,planes))return;
 if(!mesh.ranges||mesh.ranges.length<2){meshDraw(p,mesh,shift);return;}
 let visible=0;
 for(const range of mesh.ranges){
   if(!rangeVisible(range,planes))continue;
   visible+=range.count;
   const prev=runs.at(-1);
   if(prev&&prev.first+prev.count===range.first)prev.count+=range.count;
   else runs.push({first:range.first,count:range.count});
 }
 // Avoid trading small vertex savings for a large number of JS/WebGL calls.
 if(visible>mesh.count*.75||runs.length>24){meshDraw(p,mesh,shift);return;}
 if(!visible)return;
 v3(p,'shift',shift);gl.bindVertexArray(mesh.vao);
 for(const run of runs)gl.drawArrays(gl.TRIANGLES,run.first,run.count);
}

// Conservative triangle/frustum rejection. A triangle that crosses a plane is
// retained even when all its vertices lie outside different planes.
function clipGeometryVisible(mesh,vp,yOffset=0){
 if(!mesh.clipTriangles)return true;
 const v=mesh.clipTriangles,planes=clipPlanes(vp);
 for(let i=0;i+8<v.length;i+=9){
  let rejected=false;
  for(const [a,b,c,d] of planes){
   const offset=d+b*yOffset;
   if(a*v[i]+b*v[i+1]+c*v[i+2]+offset<-.0001&&
      a*v[i+3]+b*v[i+4]+c*v[i+5]+offset<-.0001&&
      a*v[i+6]+b*v[i+7]+c*v[i+8]+offset<-.0001){rejected=true;break;}
  }
  if(!rejected)return true;
 }
 return false;
}
const bakedImages=["assets/material-data/1028-1.jpg","assets/material-data/1028-2.jpg","assets/material-data/1028-3.jpg","assets/material-data/1028-4.jpg","assets/material-data/1028-5.jpg","assets/material-data/1028-6.jpg","assets/material-data/1028-7.jpg","assets/material-data/1028-8.jpg","assets/material-data/1028-9.png","assets/material-data/1028-10.png","assets/material-data/1028-11.png","assets/material-data/1028-12.webp","assets/material-data/1028-13.webp","assets/material-data/1028-14.webp","assets/material-data/1028-15.webp","assets/material-data/1028-16.webp"];
const windSlopes="assets/material-data/1029-17.deflate";
async function uploadMaterials(){let imgs=await Promise.all(bakedImages.map(src=>new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error("内嵌材质加载失败"));im.src=src})));gl.activeTexture(gl.TEXTURE2);let tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,10,gl.RGBA8,512,512,bakedImages.length+1);imgs.forEach((im,i)=>gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,512,512,1,gl.RGBA,gl.UNSIGNED_BYTE,im));
const slopes=await unpack(windSlopes,Uint8Array);
gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);
gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,16,512,512,1,gl.RGBA,gl.UNSIGNED_BYTE,slopes);
gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.REPEAT);gl.generateMipmap(gl.TEXTURE_2D_ARRAY);const af=gl.getExtension('EXT_texture_filter_anisotropic');if(af)gl.texParameterf(gl.TEXTURE_2D_ARRAY,af.TEXTURE_MAX_ANISOTROPY_EXT,1);}
const assetPack={"scans":["assets/scan-pack/1035-1.webp","assets/scan-pack/1035-2.webp","assets/scan-pack/1035-3.webp","assets/scan-pack/1035-4.webp","assets/scan-pack/1035-5.webp","assets/scan-pack/1035-6.webp","assets/scan-pack/1035-7.webp","assets/scan-pack/1035-8.webp","assets/scan-pack/1035-9.webp","assets/scan-pack/1035-10.webp","assets/scan-pack/1035-11.webp","assets/scan-pack/1035-12.webp","assets/scan-pack/1035-13.webp","assets/scan-pack/1035-14.webp","assets/scan-pack/1035-15.webp"],"plants":["assets/scan-pack/1035-16.webp","assets/scan-pack/1035-17.webp","assets/scan-pack/1035-18.webp","assets/scan-pack/1035-19.webp"],"sky":{"width":2048,"height":1024,"rotation":0.2919487847222222,"altitude":0.8375535101855601,"tint":[0.78,0.88,1.02],"faces":["assets/scan-pack/1035-20.webp","assets/scan-pack/1035-21.webp","assets/scan-pack/1035-22.webp","assets/scan-pack/1035-23.webp","assets/scan-pack/1035-24.webp","assets/scan-pack/1035-25.webp"]},"models":{"grass":{"vertices":"eNoTWee+jwEI3gRa2ILos2fO2J0942P/TSPG7vbPOnuRde522OTT0p7B5PcV2nLZbSjKwNB/8FQiWD82eZB+qDxQf5ddfdYeDP3LZrtA9WPKg/SD5BVsXoDFOW5r7NsZyrUfJL+aRXw/zP22cUZg/5WdPmmLLA9zP/Pv67Yg90XsMsTQD3LfmTorsP+u8uzA0A+SX2u+3BbkPq8IHwz9IPeVPwgC++/zhSYM/SD5ZcWPbUDuM/nkZbed2cceJL8nut8W5n6Bhlqw/248dNqHLA9zf9hqRbD7t//3xtAPct+pHdPA8iFXHDH0g+Q/7J8Bdr+Thj+GfpD7+BffA8ufWm2HoR8kb8sjBw7fhCKmfXzdSmD/Oen9tIO5v/3cSrD79Zqt7JDlYe5/PEMdHL5Cjt/2ousHuc96K8T9rFcdMfSD5K/ZuYDDlzPsFIZ+kPtWXbICu7/zVDiGfpA8AO5uUgI=","indices":"eNoNxAESQDAMRcFXQQUVVLj/Tf3ZmYXCIAXTxijGxExlkYprZxVnY6dxSCN0cEpwcdN5pJM6eSX5+AFGsAIp"},"tree0_0":{"vertices":"assets/scan-pack/1035-26.deflate","indices":"assets/scan-pack/1035-27.deflate"},"tree0_1":{"vertices":"assets/scan-pack/1035-28.deflate","indices":"assets/scan-pack/1035-29.deflate"},"tree1_0":{"vertices":"assets/scan-pack/1035-31.deflate","indices":"eNoNxFkiAgAUAMCxhSKEVAghRCGEEIq0EHL/u3gfM0yYJEyZNiMRJ8yaMy8ZJ6UsWJSO05YsW5GJM1atWZeNszbk5BXigk1bthXjoh279pTikn0HDpXjsiPHTlTiilNnqmpxzbkLl+px3ZVrNxpxw60795px04NHT1pxy7MXr9pxW8ebd92460NP3yAeGPr0ZRSPfPvxaxyP/fkHtW4UWQ=="},"tree1_1":{"vertices":"assets/scan-pack/1035-31.deflate","indices":"eNoNxFkiAgAUAMCxhSKEVAghRCGEEIq0EHL/u3gfM0yYJEyZNiMRJ8yaMy8ZJ6UsWJSO05YsW5GJM1atWZeNszbk5BXigk1bthXjoh279pTikn0HDpXjsiPHTlTiilNnqmpxzbkLl+px3ZVrNxpxw60795px04NHT1pxy7MXr9pxW8ebd92460NP3yAeGPr0ZRSPfPvxaxyP/fkHtW4UWQ=="},"tree2_0":{"vertices":"assets/scan-pack/1035-32.deflate","indices":"assets/scan-pack/1035-33.deflate"},"tree2_1":{"vertices":"assets/scan-pack/1035-34.deflate","indices":"assets/scan-pack/1035-35.deflate"}},"canopy":"assets/scan-pack/1035-36.webp"};
// Generated by tools/fetch_photo_materials.py; empty = bundled fallback.
const photoMaterialSources={"plastic":"assets/materials/plastic.png","concrete":"assets/materials/concrete.png","granite":"assets/materials/granite.png","grass":"assets/materials/grass.png","transition":"assets/materials/transition.png","litter":"assets/materials/litter.png"};
const photoLayers=new Float32Array(6).fill(-1);
function registerPhotoMaterials(){
 for(const [i,key] of ['plastic','concrete','granite','grass','transition','litter'].entries()){
   if(photoMaterialSources[key]){
     photoLayers[i]=assetPack.scans.length;
     assetPack.scans.push(photoMaterialSources[key]);
   }
 }
}
const plantVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=4) in vec4 instancePosition;
layout(location=5) in vec4 instanceStyle;
uniform mat4 vp;
uniform float plantMaterial;
uniform vec3 eye,sun,skyTint;
uniform mediump int directionalLight,gi;
uniform lowp sampler2D ambientMap;
const vec2 lightingAtlasSize=vec2(1536.,768.);
${airGLSL}
${skyIrradianceGLSL}
${skyVisibilityGLSL}
out vec4 plantAir;
out vec3 plantAmbient;
out vec3 P,N,C,L;
flat out float M;
void main(){
    vec2 rot=instanceStyle.xy;
    vec3 p=position*instancePosition.w;
    p.y*=instanceStyle.z;
    P=instancePosition.xyz+vec3(rot.x*p.x-rot.y*p.z,p.y,rot.y*p.x+rot.x*p.z);
    N=vec3(rot.x*normal.x-rot.y*normal.z,normal.y/instanceStyle.z,rot.y*normal.x+rot.x*normal.z);
    C=vec3(uv,instanceStyle.w);
    L=position;
    M=plantMaterial;
    gl_Position=vp*vec4(P,1.);
    if(plantMaterial==19.){
        vec3 view=eye-instancePosition.xyz-vec3(0.,2.4*instancePosition.w,0.);
        vec3 localView=abs(vec3(dot(view.xz,rot),view.y/instanceStyle.z,dot(view.xz,vec2(-rot.y,rot.x))));
        float dominant=max(localView.x,max(localView.y,localView.z));
        if(dot(normal,localView)<dominant)gl_Position=vec4(2.,2.,2.,1.);
        vec3 crownNormal=normalize(vec3(position.x-.12,(position.y-2.9)*.60,position.z-.65));
        N=vec3(rot.x*crownNormal.x-rot.y*crownNormal.z,crownNormal.y,rot.y*crownNormal.x+rot.x*crownNormal.z);
    }
    // Low-frequency terms interpolate across leaves. The fragment shader
    // still resolves the cutout, direct visibility, normal and transmission.
    plantAir=airPath(P-eye,sun,0.,false,directionalLight==1);
    plantAmbient=skyIrradiance(normalize(N),plantMaterial>=19.?.27:0.)*skyVis(P);
}`;

const depthFS=`#version 300 es
precision highp float;
in vec3 C;
flat in float M;
uniform highp sampler2DArray plantMaps;uniform highp sampler2D canopyAtlas,bankAtlas;
out vec4 color;
void main(){
    if(M==23.)discard;
    if(M==21. && texture(bankAtlas,C.xy).a<.48)discard;
    if(M==19. && texture(canopyAtlas,C.xy).a<.28)discard;
    if(M==20. && texture(plantMaps,vec3(C.xy,3.)).a<.24)discard;
    float z=gl_FragCoord.z*255.;
    color=vec4(floor(z)/255.,fract(z),0.,1.);
}`;

async function unpack(encoded,Type){
    const bytes=encoded.startsWith('assets/')
      ? new Uint8Array(await fetch(encoded).then(response=>{if(!response.ok)throw Error(`Asset load failed: ${encoded} (${response.status})`);return response.arrayBuffer();}))
      : Uint8Array.from(atob(encoded),letter=>letter.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Type(await new Response(stream).arrayBuffer());
}
const textureImage=async src=>{
    if(Array.isArray(src)){
        const parts=await Promise.all(src.map(async path=>{const response=await fetch(path);if(!response.ok)throw Error(`Asset load failed: ${path}`);return response.arrayBuffer();}));
        const url=URL.createObjectURL(new Blob(parts,{type:'image/png'}));
        try{return await textureImage(url);}finally{URL.revokeObjectURL(url);}
    }
    return new Promise((resolve,reject)=>{
    const im=new Image();
    im.onload=()=>resolve(im);
    im.onerror=()=>reject(Error('内嵌资产图像加载失败'));
    im.src=src;
    });
};
async function uploadArray(unit,sources,size){
    const images=await Promise.all(sources.map(textureImage));
    if(unit===8)timeCache[+noon].layers=[images[dockLayer+1],...(lakeFirstLayer>=0?images.slice(lakeFirstLayer,lakeFirstLayer+17):[])];
    gl.activeTexture(gl.TEXTURE0+unit);
    const out=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,out);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY,Math.log2(size)+1,gl.RGBA8,size,size,images.length);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    images.forEach((im,i)=>gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,size,size,1,gl.RGBA,gl.UNSIGNED_BYTE,im));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    const filter=gl.getExtension('EXT_texture_filter_anisotropic');
    if(filter)gl.texParameterf(gl.TEXTURE_2D_ARRAY,filter.TEXTURE_MAX_ANISOTROPY_EXT,2);
    return out;
}
async function uploadHDR(sources=assetPack.sky.faces,unit=10){
    return uploadTimeSky(await Promise.all(sources.map(textureImage)),unit);}
function uploadTimeSky(faces,unit=11){
    gl.activeTexture(gl.TEXTURE0+unit);
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,t);
    faces.forEach((image,i)=>gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+i,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,image));
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    return t;
}
// GGX-convolved levels in linear half-float RGB, with the direct sun separated.
const specularProbeData=lightSets[+noon].probe;
let specularProbe;
async function uploadSpecularProbe(){
    return uploadTimeProbe(await unpack(specularProbeData,Uint16Array));}
function uploadTimeProbe(values){
    const texture=gl.createTexture();
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,texture);
    let offset=0;
    for(let level=0;level<8;level++){
      const side=128>>level,count=side*side*3;
      for(let face=0;face<6;face++){
        gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+face,level,gl.RGB16F,side,side,0,
           gl.RGB,gl.HALF_FLOAT,values.subarray(offset,offset+count));
        offset+=count;
      }
    }
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return texture;
}
// The terrain and instance transform are static. Compute once per instance.
const instanceData=new WeakMap();
function packedInstance(row){
    let data=instanceData.get(row);
    if(!data){
        const [x,z,scale,turn,height,tint]=row;
        const y=terrainY(x,z);
        data={y,values:[x,y-.045,z,scale,Math.cos(turn),Math.sin(turn),height,tint]};
        instanceData.set(row,data);
    }
    return data;
}
function instances(locations,buffer=gl.createBuffer()){
    const data=new Float32Array(locations.length*8);
    locations.forEach((row,i)=>data.set(packedInstance(row).values,8*i));
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    return buffer;
}

async function loadPlant(name,instanceBuffer){
    const raw=assetPack.models[name];
    const [vertices,indices]=await Promise.all([unpack(raw.vertices,Float32Array),unpack(raw.indices,Uint16Array)]);
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    for(const [location,count,offset] of [[0,3,0],[1,3,12],[2,2,24]]){
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location,count,gl.FLOAT,false,32,offset);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuffer);
    for(let i=0;i<2;i++){
        gl.enableVertexAttribArray(4+i);
        gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,32,i*16);
        gl.vertexAttribDivisor(4+i,1);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    return {vao,count:indices.length};
}
let scans,plantAtlas,hdrTexture,vegetationProgram,depthProgram,plantDepthProgram,grassModel,treeModels,treeBuffers;
let grassCount=0,drawCalls=4,renderedTriangles=0,grassBuffer,grassGroups,grassKey=null;
let currentLOD=[[],[]],lodKey=null;
let photoLights;

function photographicSun(restored=lightingControls.restored){
    const photoSunYaw=(restored?(noon?160.914:52.):212)*Math.PI/180;
    const altitude=restored?(noon?47.878:9.)*Math.PI/180:assetPack.sky.altitude;
    return [Math.sin(photoSunYaw)*Math.cos(altitude),Math.sin(altitude),Math.cos(photoSunYaw)*Math.cos(altitude)];
}
function plantUniforms(p){
    i1(p,'plantMaps',9);i1(p,'canopyAtlas',12);
    i1(p,'scanMaps',8);
    i1(p,'hdrSky',10);i1(p,'shipViews',13);i1(p,'bankAtlas',14);
    i1(p,'scannedAssets',1);
    f1(p,'hdrRotation',assetPack.sky.rotation);
    v3(p,'skyTint',assetPack.sky.tint);
}
async function prepareVegetation(){
    treeBuffers=[gl.createBuffer(),gl.createBuffer()];
    const groups=new Map();
    for(const row of grassLocations()){
        const key=Math.floor(row[0]/8)+','+Math.floor(row[1]/8);
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(row);
    }
    grassGroups=Array.from(groups.values(),rows=>{
        const center=rows.reduce((v,row)=>add(v,[row[0],terrainY(row[0],row[1]),row[1]]),[0,0,0]);
        return {rows,center:mul(center,1/rows.length)};
    });
    grassBuffer=gl.createBuffer();
    // Populate the cache during initialization, never on the first camera turn.
    for(const row of TREE_LOCATIONS)packedInstance(row);
    for(const group of grassGroups)for(const row of group.rows)packedInstance(row);
    const data=await Promise.all([loadPlant('grass',grassBuffer),
        ...[0,1].map(lod=>Promise.all([0,1,2].map(part=>loadPlant(`tree${part}_${lod}`,treeBuffers[lod]))))]);
    [grassModel,...treeModels]=data;
}
// Conservative box for the union of both meshes and the 24-view card.
// The crown centre is offset along the tree's rotated local +Z axis.
function treeBounds(row){
    const data=packedInstance(row);
    if(!data.bounds){
        const [x,y,z,s,c,r,h]=data.values;
        const cx=x-.55*s*r,cz=z+.55*s*c,cy=y+2.2*s*h;
        // Both billboard axes can project onto any one world coordinate.
        const radius=3.46*s*Math.hypot(1,h);
        data.bounds={lo:[cx-radius,cy-radius,cz-radius],hi:[cx+radius,cy+radius,cz+radius]};
    }
    return data.bounds;
}
function chooseTrees(eye,forward,vp,height=cv.height,halfFov=.52){
    const levels=[[],[]],distant=[];
    const ids=[];
    const planes=vp?clipPlanes(vp):null;
    // A 128px tile contains about 84px of actual tree. Choose LOD using
    // shaded pixels, never CSS size or the dimensions of the upscale target.
    const cardLimit=directMotion?72:48;
    for(const [index,tree] of TREE_LOCATIONS.entries()){
        if(planes&&!rangeVisible(treeBounds(tree),planes))continue;
        const relative=[tree[0]-eye[0],packedInstance(tree).y+tree[2]*2.0-eye[1],tree[1]-eye[2]];
        const distance=Math.hypot(...relative);
        if(distance>320)continue;
        const projected=4.55*tree[2]*tree[4]*height/(2*halfFov*Math.max(distance,.1));
        if(forward&&treeCards&&lightingControls.restored&&distance>60&&projected<(cardLimit+(distantTrees.has(index)?11:0))){
            distant.push(tree);distantTrees.add(index);ids.push(index+2000);continue;
        }
        distantTrees.delete(index);
        const close=distance<27;
        levels[close?0:1].push(tree);
        ids.push(index+(close?1000:0));
    }
    const key=ids.join(',');
    if(key===lodKey)return;
    lodKey=key;
    currentLOD=levels;
    levels.forEach((trees,lod)=>instances(trees,treeBuffers[lod]));
    if(treeCards){instances(distant,treeCards.buffer);treeCards.count=distant.length;}
}
function chooseGrass(eye,forward,aspect,halfFov=.52){
    const limit=Math.cos(Math.atan(halfFov*Math.hypot(1,aspect)));
    const visible=[];
    for(const [index,group] of grassGroups.entries()){
        const relative=sub(group.center,eye);
        const distance=Math.hypot(...relative);
        if(distance<74&&dot(relative,forward)>distance*limit-7.)visible.push(index);
    }
    const key=visible.join(',');
    if(grassKey===key)return;
    grassKey=key;
    const rows=visible.flatMap(index=>grassGroups[index].rows);
    grassCount=rows.length;
    instances(rows,grassBuffer);
}
function plantDraw(p,model,material,count){
    if(count===0)return;
    f1(p,'plantMaterial',material);
    gl.bindVertexArray(model.vao);
    gl.drawElementsInstanced(gl.TRIANGLES,model.count,gl.UNSIGNED_SHORT,0,count);
    drawCalls++;
    renderedTriangles+=model.count*count/3;
}
function drawPlants(p,grass,profile=false){
    if(profile)roamProfile?.phase('treeMeshes');
    for(let lod=0;lod<2;lod++){
        for(let part=0;part<3;part++)plantDraw(p,treeModels[lod][part],[17,19,18][part],currentLOD[lod].length);
    }
    if(grass){if(profile)roamProfile?.phase('grass');plantDraw(p,grassModel,20,grassCount);}
}

function bindPhotoTextures(){
    gl.activeTexture(gl.TEXTURE8);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,scans);
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,plantAtlas);
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,hdrTexture);
}

function useDirectionalSky(settings=lightingControls){
    return settings.restored;
}
function bindLighting(light){
    const directionalShore=useDirectionalSky()?light.directionalShore:null;
    for(const [index,texture] of light.textures.entries()){
        gl.activeTexture(gl.TEXTURE0+3+index);
        gl.bindTexture(gl.TEXTURE_2D,(index>=3&&directionalShore?.[index-3])||texture);
    }
}
function sceneUniforms(p,vp,eye,sun,ship,bake=0,lighting=photoLights){
    gl.useProgram(p);
    m4(p,'vp',vp);
    m4(p,'lightWorld',lighting.world);
    m4(p,'lightShip',lighting.ship);
    v3(p,'eye',eye);
    v3(p,'sun',sun);
    v3(p,'ship',ship);
    f1(p,'tideOffset',tideOffset);i1(p,'refined',Number(refined));
    f1(p,'t',clock);i1(p,'materialTrial',trialB?1:0);f1(p,'trailLength',pos);f1(p,'wakePower',Math.min(1,pos/4,(110-pos)/4));
    const settings=lighting.settings||lightingControls;
    const directional=lighting.directional??useDirectionalSky(settings);
    i1(p,'directionalLight',Number(directional));
    i1(p,'groundFinish',Number(!lighting.settings));
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,directional?specularProbe:hdrTexture);
    i1(p,'bakedPenumbra',Number(noon&&!lighting.settings&&settings.restored&&settings.shadow));
    i1(p,'stoneFinish',Number(!lighting.settings));
    i1(p,'riserBounce',Number(!lighting.settings&&settings.restored));
    f1(p,'fill',settings.fill);i1(p,'restored',Number(settings.restored));i1(p,'localShadow',Number(settings.shadow&&settings.restored));
    f1(p,'realism',1);
    for(const id of ['tex','waves','shadows'])i1(p,id,1);i1(p,'wake',0);i1(p,'gi',Number(settings.ao));
    i1(p,'reflection',Number(!bake));
    i1(p,'photoTone',1);i1(p,'satelliteMap',0);i1(p,'bankProfile',1);i1(p,'campusAtlas',15);
    i1(p,'reflectedSky',11);i1(p,'mirrorMap',13);i1(p,'mirrorPass',0);i1(p,'mirrorAvailable',0);
    i1(p,'materials',2);
    gl.uniform1fv(u(p,'photoLayers[0]'),photoLayers);
    f1(p,'dockLayer',dockLayer);
    f1(p,'lakeFirstLayer',lakeFirstLayer);
    f1(p,'waterLightLayer',lakeFirstLayer<0?-1:lakeFirstLayer+lakePages.length);
    i1(p,'isShip',0);
    i1(p,'baking',bake);i1(p,'temporalScene',Number(temporalDrawing&&!bake));
    for(const [i,k] of ['shadowWorld','shadowShip','ambientMap','shoreA','shoreB'].entries())i1(p,k,3+i);
    plantUniforms(p);
}
function createMap(width,height,filter,format=gl.RGBA8){
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE11);
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texImage2D(gl.TEXTURE_2D,0,format,width,height,0,format===gl.RG8?gl.RG:gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter===gl.NEAREST?gl.NEAREST:gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;
}
function bakeMap(width,height,filter,clear,render,format=gl.RGBA8){
    const texture=createMap(width,height,filter,format);
    const surface=gl.createFramebuffer(), depth=gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,surface);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('静态光照贴图初始化失败');
    gl.viewport(0,0,width,height);
    gl.clearColor(...clear);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    render();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.deleteRenderbuffer(depth);
    gl.deleteFramebuffer(surface);
    if(filter===gl.LINEAR_MIPMAP_LINEAR){
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.generateMipmap(gl.TEXTURE_2D);
    }
    return texture;
}
function resize(){let d=Math.min(devicePixelRatio||1,1.25)*settings.quality*(temporalEnabled()?1:renderScale),w=Math.max(1,Math.round(cv.clientWidth*d)),h=Math.max(1,Math.round(cv.clientHeight*d));if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h} }
const surveyWater=[[[-764.84,194.52],[-762.2,191.29],[-763.09,187.76],[-760.14,184.23],[-760.61,179.43],[-751.7,175.33],[-755.9,164.85],[-761.02,167.52],[-775.0,141.67],[-775.0,198.38]],[[-746.66,-74.5],[-746.39,-78.55],[-746.66,-85.04],[-748.55,-90.73],[-752.88,-98.02],[-756.67,-104.79],[-760.18,-111.82],[-766.13,-116.95],[-772.35,-118.85],[-775.0,-118.85],[-775.0,-73.51],[-773.71,-69.63],[-772.08,-63.94],[-772.62,-58.81],[-774.25,-54.48],[-775.0,-53.26],[-775.0,-43.45],[-773.71,-42.05],[-769.37,-40.69],[-764.24,-41.23],[-760.18,-45.02],[-756.39,-49.88],[-753.42,-54.21],[-749.36,-54.75],[-746.66,-52.59],[-743.14,-51.77],[-737.73,-54.21],[-730.97,-56.11],[-726.44,-58.08],[-723.67,-60.16],[-718.53,-63.41],[-712.86,-64.22],[-706.64,-64.75],[-701.49,-65.03],[-695.54,-62.86],[-692.57,-60.44],[-686.89,-57.45],[-682.84,-55.03],[-677.43,-54.48],[-675.0,-55.97],[-672.55,-59.49],[-670.12,-63.54],[-667.69,-67.33],[-664.71,-68.68],[-660.66,-67.87],[-657.68,-67.33],[-653.89,-66.78],[-648.75,-69.76],[-643.89,-72.74],[-641.19,-76.52],[-637.4,-82.74],[-637.94,-89.78],[-638.48,-94.91],[-642.0,-100.05],[-642.27,-104.65],[-643.89,-111.95],[-650.38,-120.6],[-654.44,-124.12],[-657.41,-127.36],[-659.3,-131.69],[-659.3,-136.29],[-659.04,-140.35],[-656.33,-143.06],[-652.54,-143.86],[-647.94,-146.03],[-643.08,-149.0],[-639.42,-148.02],[-637.2,-143.91],[-636.16,-139.35],[-633.52,-136.68],[-628.4,-136.32],[-621.18,-138.45],[-617.39,-141.43],[-616.03,-145.22],[-614.96,-149.55],[-614.73,-154.08],[-616.0,-159.92],[-620.02,-165.93],[-624.48,-171.08],[-629.11,-176.15],[-633.0,-176.71],[-635.71,-176.32],[-640.1,-173.26],[-641.59,-166.68],[-641.46,-161.16],[-644.08,-159.53],[-648.75,-158.66],[-655.59,-161.85],[-663.82,-163.27],[-666.65,-163.71],[-669.1,-164.73],[-672.11,-166.2],[-675.07,-168.46],[-678.5,-172.37],[-682.97,-178.01],[-689.84,-183.65],[-695.28,-185.1],[-698.72,-186.72],[-702.5,-188.55],[-705.55,-191.52],[-708.46,-195.86],[-712.37,-202.51],[-716.91,-207.38],[-730.44,-208.5],[-739.54,-209.46],[-747.52,-210.15],[-761.53,-204.58],[-768.56,-200.12],[-775.0,-194.27],[-775.0,-187.49],[-770.46,-193.35],[-764.87,-194.98],[-762.16,-191.43],[-758.19,-188.67],[-754.24,-189.28],[-751.78,-190.57],[-750.97,-194.18],[-752.06,-201.26],[-751.75,-203.73],[-750.34,-205.98],[-739.52,-205.16],[-731.51,-204.44],[-719.08,-203.63],[-713.02,-193.73],[-709.98,-187.49],[-706.38,-184.51],[-702.44,-182.89],[-697.16,-182.14],[-690.81,-177.59],[-686.05,-172.64],[-680.89,-165.82],[-676.27,-161.96],[-671.69,-160.18],[-664.61,-160.12],[-659.51,-159.4],[-655.73,-158.35],[-654.02,-154.8],[-654.71,-150.89],[-664.44,-147.38],[-668.23,-143.59],[-674.18,-140.62],[-674.45,-136.02],[-670.93,-130.61],[-663.36,-125.47],[-659.3,-121.15],[-655.52,-113.03],[-656.06,-108.17],[-655.25,-105.19],[-652.82,-100.05],[-649.84,-96.54],[-649.3,-90.86],[-648.75,-85.72],[-650.38,-81.93],[-652.27,-79.49],[-656.87,-76.52],[-660.66,-78.41],[-665.52,-79.77],[-669.31,-79.77],[-673.1,-76.52],[-676.73,-73.0],[-678.6,-69.57],[-680.4,-67.59],[-685.03,-67.26],[-688.78,-67.59],[-693.92,-71.92],[-696.89,-73.24],[-702.31,-73.28],[-707.98,-71.66],[-715.02,-70.58],[-722.05,-68.95],[-727.73,-65.7],[-732.87,-63.27],[-739.36,-60.57],[-745.57,-63.0],[-746.66,-65.7],[-746.93,-69.63]],[[-576.72,-302.52],[-577.74,-285.12],[-585.93,-268.74],[-592.59,-249.8],[-586.96,-225.25],[-564.44,-206.82],[-543.98,-195.56],[-526.58,-171.0],[-521.45,-145.93],[-520.43,-124.95],[-504.52,-105.22],[-480.01,-113.69],[-495.87,-141.32],[-500.99,-163.83],[-508.66,-204.77],[-532.2,-239.06],[-562.4,-317.87],[-580.82,-310.7]],[[64.59,-95.3],[66.34,-90.0],[46.36,-76.49],[34.61,-57.67],[32.25,-41.8],[20.5,-20.65],[5.22,-8.3],[31.67,68.71],[46.36,56.36],[64.59,31.67],[72.23,14.63],[76.93,-4.78],[80.45,-36.51],[86.34,-61.79],[95.73,-73.55],[110.43,-87.06],[124.54,-95.88],[174.51,-111.75],[162.75,-129.98]],[[-177.01,16.98],[-151.73,13.45],[-131.74,18.15],[-108.23,32.85],[-90.59,52.24],[-61.79,72.81],[-36.52,79.87],[-18.89,81.63],[-4.19,80.46],[-31.23,7.57],[-53.56,4.63],[-72.37,-1.84],[-83.54,-11.83],[-98.82,-17.12],[-115.28,-19.47],[-133.51,-12.41],[-134.68,-17.71],[-175.24,-3.01]],[[10.5,76.34],[18.14,73.4],[-7.72,-0.07],[-17.12,2.87]]];
const lakeside=[{"p":[[-119.99,-27.91],[27.31,-86.23],[39.27,-81.19],[31.48,-65.05],[24.81,-43.83],[15.93,-25.0],[6.42,-10.35],[-0.12,-2.57],[-8.22,-1.65],[-18.66,1.66],[-29.71,8.26],[-44.3,6.81],[-59.08,3.27],[-74.78,-3.55],[-83.54,-12.01],[-94.95,-19.65],[-103.05,-20.4],[-113.04,-20.1],[-121,-19.35],[-127.09,-18.87]],"y":0.19,"c":"bcb6a8"},{"p":[[-89.33,-32.17],[10.96,-70.66],[19.82,-71.88],[18.0,-61.43],[9.69,-44.69],[1.47,-30.93],[-7.64,-21.35],[-18.66,-15.65],[-31.64,-12.03],[-41.97,-12.3],[-53.98,-15.85],[-65.69,-20.89],[-77.65,-26.24]],"y":0.24,"c":"85905e"},{"p":[[-5.81,79.85],[30.89,67.21],[70.92,190.99],[31.05,191.1]],"y":0.21,"c":"bbb5a7"},{"p":[[-5.81,79.85],[-3.0,78.64],[-1.37,83.12],[-4.18,84.32]],"y":0.38,"c":"69704f"},{"p":[[-2.13,90.97],[0.68,89.77],[2.32,94.24],[-0.49,95.45]],"y":0.38,"c":"69704f"},{"p":[[1.56,102.1],[4.37,100.9],[6.01,105.37],[3.2,106.57]],"y":0.38,"c":"69704f"},{"p":[[5.25,113.22],[8.06,112.02],[9.69,116.49],[6.88,117.7]],"y":0.38,"c":"69704f"},{"p":[[8.93,124.35],[11.74,123.15],[13.38,127.62],[10.57,128.82]],"y":0.38,"c":"69704f"},{"p":[[12.62,135.47],[15.43,134.27],[17.06,138.75],[14.25,139.95]],"y":0.38,"c":"69704f"},{"p":[[16.31,146.6],[19.12,145.4],[20.75,149.87],[17.94,151.07]],"y":0.38,"c":"69704f"},{"p":[[19.99,157.72],[22.8,156.52],[24.44,161.0],[21.63,162.2]],"y":0.38,"c":"69704f"},{"p":[[23.68,168.85],[26.49,167.65],[28.12,172.12],[25.31,173.32]],"y":0.38,"c":"69704f"},{"p":[[27.36,179.98],[30.17,178.77],[31.81,183.25],[29.0,184.45]],"y":0.38,"c":"69704f"},{"p":[[26.53,69.61],[29.34,68.41],[30.98,72.88],[28.17,74.08]],"y":0.38,"c":"69704f"},{"p":[[30.57,81.75],[33.38,80.54],[35.01,85.02],[32.2,86.22]],"y":0.38,"c":"69704f"},{"p":[[34.6,93.89],[37.41,92.68],[39.05,97.16],[36.24,98.36]],"y":0.38,"c":"69704f"},{"p":[[38.64,106.03],[41.45,104.82],[43.08,109.3],[40.27,110.5]],"y":0.38,"c":"69704f"},{"p":[[42.67,118.16],[45.48,116.96],[47.12,121.44],[44.31,122.64]],"y":0.38,"c":"69704f"},{"p":[[46.71,130.3],[49.52,129.1],[51.15,133.58],[48.34,134.78]],"y":0.38,"c":"69704f"},{"p":[[50.74,142.44],[53.55,141.24],[55.19,145.72],[52.38,146.92]],"y":0.38,"c":"69704f"},{"p":[[54.78,154.58],[57.59,153.38],[59.22,157.85],[56.41,159.06]],"y":0.38,"c":"69704f"},{"p":[[58.81,166.72],[61.62,165.52],[63.26,169.99],[60.45,171.2]],"y":0.38,"c":"69704f"},{"p":[[62.85,178.86],[65.66,177.66],[67.29,182.13],[64.48,183.34]],"y":0.38,"c":"69704f"},{"p":[[-31.23,7.57],[-17.12,2.87],[10.5,76.34],[-4.19,80.46]],"y":0.57,"c":"c8c2b7"},{"p":[[-31.23,7.57],[-30.6,7.36],[-3.53,80.27],[-4.19,80.46]],"y":0.91,"c":"e1d9ca"},{"p":[[-17.75,3.08],[-17.12,2.87],[10.5,76.34],[9.84,76.53]],"y":0.91,"c":"e1d9ca"},{"p":[[-28.59,12.54],[-15.85,8.35],[-15.63,8.94],[-28.37,13.13]],"y":0.59,"c":"a69f90"},{"p":[[-26.66,17.75],[-13.88,13.6],[-13.66,14.18],[-26.44,18.34]],"y":0.59,"c":"a69f90"},{"p":[[-24.72,22.96],[-11.91,18.84],[-11.69,19.43],[-24.51,23.54]],"y":0.59,"c":"a69f90"},{"p":[[-22.79,28.17],[-9.94,24.09],[-9.72,24.68],[-22.57,28.75]],"y":0.59,"c":"a69f90"},{"p":[[-20.86,33.38],[-7.97,29.33],[-7.75,29.92],[-20.64,33.96]],"y":0.59,"c":"a69f90"},{"p":[[-18.92,38.59],[-6.0,34.58],[-5.78,35.17],[-18.71,39.17]],"y":0.59,"c":"a69f90"},{"p":[[-16.99,43.79],[-4.03,39.83],[-3.81,40.41],[-16.77,44.38]],"y":0.59,"c":"a69f90"},{"p":[[-15.06,49.0],[-2.06,45.07],[-1.84,45.66],[-14.84,49.59]],"y":0.59,"c":"a69f90"},{"p":[[-13.12,54.21],[-0.09,50.32],[0.13,50.9],[-12.91,54.79]],"y":0.59,"c":"a69f90"},{"p":[[-11.19,59.42],[1.88,55.56],[2.1,56.15],[-10.97,60.0]],"y":0.59,"c":"a69f90"},{"p":[[-9.26,64.63],[3.85,60.81],[4.07,61.4],[-9.04,65.21]],"y":0.59,"c":"a69f90"},{"p":[[-7.32,69.84],[5.82,66.05],[6.04,66.64],[-7.11,70.42]],"y":0.59,"c":"a69f90"},{"p":[[-5.39,75.05],[7.79,71.3],[8.02,71.89],[-5.17,75.63]],"y":0.59,"c":"a69f90"},{"p":[[-7.72,-0.07],[5.22,-8.3],[31.67,68.71],[18.14,73.4]],"y":0.57,"c":"c8c2b7"},{"p":[[-7.72,-0.07],[-7.14,-0.44],[18.75,73.19],[18.14,73.4]],"y":0.91,"c":"e1d9ca"},{"p":[[4.64,-7.93],[5.22,-8.3],[31.67,68.71],[31.06,68.92]],"y":0.91,"c":"e1d9ca"},{"p":[[-5.22,4.78],[6.46,-2.4],[6.67,-1.79],[-5.02,5.37]],"y":0.59,"c":"a69f90"},{"p":[[-3.37,10.04],[8.35,3.09],[8.56,3.7],[-3.17,10.63]],"y":0.59,"c":"a69f90"},{"p":[[-1.53,15.3],[10.23,8.58],[10.45,9.19],[-1.32,15.89]],"y":0.59,"c":"a69f90"},{"p":[[0.32,20.56],[12.12,14.06],[12.33,14.68],[0.53,21.15]],"y":0.59,"c":"a69f90"},{"p":[[2.17,25.82],[14.01,19.55],[14.22,20.17],[2.38,26.41]],"y":0.59,"c":"a69f90"},{"p":[[4.02,31.08],[15.9,25.04],[16.11,25.65],[4.23,31.67]],"y":0.59,"c":"a69f90"},{"p":[[5.87,36.34],[17.78,30.53],[17.99,31.14],[6.08,36.93]],"y":0.59,"c":"a69f90"},{"p":[[7.72,41.6],[19.67,36.02],[19.88,36.63],[7.93,42.19]],"y":0.59,"c":"a69f90"},{"p":[[9.57,46.86],[21.56,41.5],[21.77,42.12],[9.78,47.45]],"y":0.59,"c":"a69f90"},{"p":[[11.42,52.12],[23.44,46.99],[23.66,47.61],[11.63,52.71]],"y":0.59,"c":"a69f90"},{"p":[[13.27,57.38],[25.33,52.48],[25.54,53.09],[13.48,57.97]],"y":0.59,"c":"a69f90"},{"p":[[15.12,62.64],[27.22,57.97],[27.43,58.58],[15.33,63.23]],"y":0.59,"c":"a69f90"},{"p":[[16.97,67.91],[29.11,63.46],[29.32,64.07],[17.17,68.49]],"y":0.59,"c":"a69f90"}];
const dockOrigin=[-117,-19.05], dockAngle=-.106, dockCos=Math.cos(dockAngle), dockSin=Math.sin(dockAngle);
function dockWorld(u,v){return [dockOrigin[0]+u*dockCos-v*dockSin,dockOrigin[1]+u*dockSin+v*dockCos];}
function dockLocal(x,z){const dx=x-dockOrigin[0],dz=z-dockOrigin[1];return [dx*dockCos+dz*dockSin,-dx*dockSin+dz*dockCos];}
// Local elevations in metres. The road is 4 cm below the walking surface.
const dockPavingHeight=.30,dockTop=dockPavingHeight,dockPitch=.50,waterLevel=.10;
function apronBack(u){
 // Intersect the cross-section with the south kerb of the campus road.
 const a=planPoint(lakeRoad[2]),b=planPoint(lakeRoad[3]),axis=norm(sub(b,a));
 const n=[-axis[1],axis[0]];
 return (3.31-dot(sub(dockWorld(u,0),a),n))/dot([-dockSin,dockCos],n);
}
let tideOffset=0,refined=true;
const deckRuns=[[-4,4,0,2.5],[-4,-1,2.5,6.5],[1,4,2.5,6.5]];
function onFloat(u,v){return deckRuns.some(([a,b,c,d])=>u>=a&&u<=b&&v>=c&&v<=d);}
function dockLip(u){return .0065*Math.max(0,Math.abs(u)-4)**2;}
// Keep the first step one centimetre below the plaza to avoid coplanar faces.
// Use running chainage so stone joints continue around bends.
function stoneTier(mesh,at,lo,hi,inner,outer,tier,dist,len,sign){
  const top=.29+.16*tier;
  function ring(f){
    return [[outer,.005],[outer,top-.007],[outer-.007,top],
            [inner+.014,top],[inner+.004,top-.004],[inner,top-.014],[inner,.005]]
      .map(([d,y])=>{
         const [x,z]=at(f,d);
         return {p:[x,y,z],uv:[dist+len*f,d-inner,tier]};
      });
  }
  const a=ring(lo),b=ring(hi);
  function emit(x,y,z){
    const pts=sign>0?[x,y,z]:[x,z,y];
    mesh.texturedTriangle(...pts.map(o=>o.p),pts.map(o=>o.uv),54);
  }
  for(let k=0;k+1<a.length;k++){
    emit(a[k],a[k+1],b[k+1]);emit(a[k],b[k+1],b[k]);
  }
  for(const [list,facing] of [[a,sign],[b,-sign]]){
    const pts=list.map(o=>o.p);
    mesh.face(facing>0?pts:pts.reverse(),'89867b',55);
  }
}

// 2026-11-29 Mid-360S, runs 143752 & 145327, 128 paired profiles.
// Sag and reach are medians in metres. The cap elevation is a scene datum,
// not an absolute height derived from either run's waterline.
const survey=Object.freeze({"sag": 0.3586, "oldSag": 0.22765, "reach": 0.2445, "faceDepth": 0.19, "soffitRise": 0.024, "capY": 0.54});
const quayMeshes=[],lightByBank=[];
const smooth01=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
function riseAt(u){return smooth01((u-4.35)/4.65);}
function lowerEdge(u){
  const v=dockLip(u)+.01;
  // Keep the surveyed span tied to the two ends of the original quay.
  const t=(dockWorld(u,v)[0]+108)/12;
  const span=t<0?smooth01((u-5)/4.03):t>1?smooth01((22-u)/1.25):1;
  return v-(survey.sag-survey.oldSag)*4*t*(1-t)*span;
}
function quayProfile(u){
  const wall=lowerEdge(u),lift=riseAt(u),slope=(lowerEdge(u+.004)-lowerEdge(u-.004))/.008;
  // Intersect the parallel offset curve with the same transverse station.
  const nose=wall+survey.reach*lift*Math.hypot(1,slope);
  const top=dockPavingHeight;
  return {wall,lift,nose,top};
}
function bankEdge(u){return refined?quayProfile(u).nose:dockLip(u)+.01;}
function behindQuay(u,v){return u>=-13&&u<=22&&v<bankEdge(u)+.115;}
// The plaza and promenade share a single plane and the same world-space
// slab grid. Neither the old rectangular apron nor its ramp sits on top.
let northWalk=null;
function buildPromenade(shore,o){
 const y=dockPavingHeight;
 const back=u=>dockWorld(u,apronBack(u)),front=u=>dockWorld(u,lowerEdge(u)-.415);
 const curb=(a,b)=>{
   const point=(p,h)=>[p[0],h,p[1]];
   shore.face([point(a,.005),point(a,y),point(b,y),point(b,.005)],'968e80',55);
 };
 // Coarse and fine wall sections meet the same stations every half metre.
 for(let i=0;i<70;i++){
   const a=-13+i*.5,b=a+.5;
   flat(shore,[back(a),back(b),front(b),front(a)],y,o.c,12);
 }
 const a=planPoint(lakeRoad[3]),axis=norm(sub(planPoint(lakeRoad[4]),a));
 const end=[o.p[1][0],a[1]+(3.31+(o.p[1][0]-a[0])*axis[1])/axis[0]];
 const bend=add(a,mul([-axis[1],axis[0]],3.31));
 const east=[back(22),bend,end,...o.p.slice(2,15),dockWorld(22,lowerEdge(22)),front(22)];
 northWalk=east;
 flat(shore,east,y,o.c,12);
 curb(front(-13),back(-13));
 curb(back(-13),back(22));curb(back(22),bend);curb(bend,end);
 groundEdge(front(-13),back(-13));groundEdge(back(-13),back(22));
 for(let i=1;i<east.length;i++)groundEdge(east[i-1],east[i]);
}
function drawShore(program,vp=null,extraPlanes=[],cullQuay=false){
   meshDrawVisible(program,shoreWorld,zero,vp,extraPlanes);
   if(cullQuay)meshDrawVisible(program,quayMeshes[Number(refined)],zero,vp,extraPlanes);
   else meshDraw(program,quayMeshes[Number(refined)],zero);
}
function buildMeasuredQuay(mesh,stride=1,steps=32){
  // Sections run from the back of the plaza, over the arris, down the cap,
  // under the soffit, and down the vertical wall to below minimum water.
  function ring(u){
    const {wall,nose,lift,top}=quayProfile(u),pts=[];
    const pt=(v,h,m)=>{
      const [x,z]=dockWorld(u,v);
      pts.push({pos:[x,h,z],uv:[u,v-wall,lift],m});
    };
    pt(wall-.415,top,49);
    pt(wall-.408,top,49);
    pt(wall-.400,top,49);
    const lipBase=top-(.125+(survey.faceDepth-.125)*lift);
    pt(nose-.014,top,49);
    pt(nose-.005,top,49);
    pt(nose,top-.012,49);
    pt(nose,lipBase+.008,49);
    pt(nose-.008*lift,lipBase,50);
    pt(wall,lipBase-survey.soffitRise*lift,51);
    pt(wall,.005,51);
    return pts;
  }
  function tri(a,b,c,m){
    if(Math.hypot(...cross(sub(b.pos,a.pos),sub(c.pos,a.pos)))<1e-10)return;
    mesh.texturedTriangle(a.pos,b.pos,c.pos,[a.uv,b.uv,c.uv],m);
  }
  let prev=ring(-13);
  for(let i=stride;i<=280;i+=stride){
    const curr=ring(-13+i/8);
    for(let j=0;j<curr.length-1;j++){
      const m=prev[j].m;
      tri(prev[j],prev[j+1],curr[j+1],m);
      tri(prev[j],curr[j+1],curr[j],m);
    }
    // Close the coping separately so its eastern end remains undercut.
    if(i===stride||i===280){
      const end=i===stride?prev:curr;
      const inset=end.slice(0,3).map(o=>o.pos);
      const foot=q=>[q[0],.005,q[2]];
      const seal=[...inset,foot(inset[2]),foot(inset[0])];
      mesh.face(i===stride?seal.reverse():seal,'969186',55);
      const [a,b,c,d,e,f,g,h]=end.slice(-8).map(o=>o.pos);
      const bottom=[a[0],.005,a[2]];
      const cap=pts=>mesh.face(i===stride?pts.reverse():pts,'969186',55);
      cap([a,g,h,bottom]);
      cap([a,b,c,d,e,f,g]);
    }
    prev=curr;
  }
  // Lathed granite balls replace the original low-poly placeholders.
  for(let u=-10;u<=21;u+=2){
    if(Math.abs(u)<4.2)continue;
    const {wall,top}=quayProfile(u);
    const [x,z]=dockWorld(u,wall-.605);
    const radius=.215,center=top+.252,rows=steps/2;
    mesh.cyl(x,top-.008,z,.190,.026,'727066',53,steps,.184);
    mesh.cyl(x,top+.018,z,.184,.043,'999488',53,steps,.182);
    mesh.cyl(x,top+.061,z,.182,.014,'aaa698',53,steps,.166);
    mesh.cyl(x,top+.075,z,.166,.009,'8b887d',53,steps,.164);
    const albedo=color('bdbbb3');
    const lat0=Math.asin((.084-.252)/radius);
    function ball(i,j){
      const lon=2*Math.PI*i/steps,lat=lat0+(Math.PI/2-lat0)*j/rows;
      const normal=[Math.cos(lon)*Math.cos(lat),Math.sin(lat),Math.sin(lon)*Math.cos(lat)];
      return {p:add([x,center,z],mul(normal,radius)),n:normal};
    }
    function patch(...verts){mesh.smoothTriangle(verts.map(o=>o.p),verts.map(o=>o.n),albedo,53);}
    for(let i=0;i<steps;i++)for(let j=0;j<rows;j++){
      const a=ball(i,j),b=ball(i,j+1),c=ball(i+1,j+1),d=ball(i+1,j);
      if(j<rows-1)patch(a,b,c);
      patch(a,c,d);
    }
  }
}


function firstView(mode){return mode==='walk'||mode==='boat';}
// Generated from art/dock/lake.py. Local metres, Z up.
const dockShell=[[[-0.1683, -0.229075, -0.025], [0.1683, -0.229075, -0.025], [0.1782, -0.24255, 0.115], [-0.0, -0.9954, -0.095807]],
 [[-0.1683, -0.229075, -0.025], [0.1782, -0.24255, 0.115], [-0.1782, -0.24255, 0.115], [0.0, -0.9954, -0.095807]],
 [[0.1683, -0.229075, -0.025], [0.229075, -0.1683, -0.025], [0.24255, -0.1782, 0.115], [0.70223, -0.70223, -0.117247]],
 [[0.1683, -0.229075, -0.025], [0.24255, -0.1782, 0.115], [0.1782, -0.24255, 0.115], [0.70223, -0.70223, -0.117247]],
 [[0.229075, -0.1683, -0.025], [0.229075, 0.1683, -0.025], [0.24255, 0.1782, 0.115], [0.9954, 0.0, -0.095807]],
 [[0.229075, -0.1683, -0.025], [0.24255, 0.1782, 0.115], [0.24255, -0.1782, 0.115], [0.9954, 0.0, -0.095807]],
 [[0.229075, 0.1683, -0.025], [0.1683, 0.229075, -0.025], [0.1782, 0.24255, 0.115], [0.70223, 0.70223, -0.117247]],
 [[0.229075, 0.1683, -0.025], [0.1782, 0.24255, 0.115], [0.24255, 0.1782, 0.115], [0.70223, 0.70223, -0.117247]],
 [[0.1683, 0.229075, -0.025], [-0.1683, 0.229075, -0.025], [-0.1782, 0.24255, 0.115], [0.0, 0.9954, -0.095807]],
 [[0.1683, 0.229075, -0.025], [-0.1782, 0.24255, 0.115], [0.1782, 0.24255, 0.115], [0.0, 0.9954, -0.095807]],
 [[-0.1683, 0.229075, -0.025], [-0.229075, 0.1683, -0.025], [-0.24255, 0.1782, 0.115], [-0.70223, 0.70223, -0.117247]],
 [[-0.1683, 0.229075, -0.025], [-0.24255, 0.1782, 0.115], [-0.1782, 0.24255, 0.115], [-0.70223, 0.70223, -0.117247]],
 [[-0.229075, 0.1683, -0.025], [-0.229075, -0.1683, -0.025], [-0.24255, -0.1782, 0.115], [-0.9954, 0.0, -0.095807]],
 [[-0.229075, 0.1683, -0.025], [-0.24255, -0.1782, 0.115], [-0.24255, 0.1782, 0.115], [-0.9954, -0.0, -0.095807]],
 [[-0.229075, -0.1683, -0.025], [-0.1683, -0.229075, -0.025], [-0.1782, -0.24255, 0.115], [-0.70223, -0.70223, -0.117247]],
 [[-0.229075, -0.1683, -0.025], [-0.1782, -0.24255, 0.115], [-0.24255, -0.1782, 0.115], [-0.70223, -0.70223, -0.117247]],
 [[-0.1782, -0.24255, 0.115], [0.1782, -0.24255, 0.115], [0.18, -0.245, 0.318], [-0.0, -0.999927, -0.012068]],
 [[-0.1782, -0.24255, 0.115], [0.18, -0.245, 0.318], [-0.18, -0.245, 0.318], [0.0, -0.999927, -0.012068]],
 [[0.1782, -0.24255, 0.115], [0.24255, -0.1782, 0.115], [0.245, -0.18, 0.318], [0.707029, -0.707029, -0.014802]],
 [[0.1782, -0.24255, 0.115], [0.245, -0.18, 0.318], [0.18, -0.245, 0.318], [0.707029, -0.707029, -0.014802]],
 [[0.24255, -0.1782, 0.115], [0.24255, 0.1782, 0.115], [0.245, 0.18, 0.318], [0.999927, 0.0, -0.012068]],
 [[0.24255, -0.1782, 0.115], [0.245, 0.18, 0.318], [0.245, -0.18, 0.318], [0.999927, 0.0, -0.012068]],
 [[0.24255, 0.1782, 0.115], [0.1782, 0.24255, 0.115], [0.18, 0.245, 0.318], [0.707029, 0.707029, -0.014802]],
 [[0.24255, 0.1782, 0.115], [0.18, 0.245, 0.318], [0.245, 0.18, 0.318], [0.707029, 0.707029, -0.014802]],
 [[0.1782, 0.24255, 0.115], [-0.1782, 0.24255, 0.115], [-0.18, 0.245, 0.318], [0.0, 0.999927, -0.012068]],
 [[0.1782, 0.24255, 0.115], [-0.18, 0.245, 0.318], [0.18, 0.245, 0.318], [0.0, 0.999927, -0.012068]],
 [[-0.1782, 0.24255, 0.115], [-0.24255, 0.1782, 0.115], [-0.245, 0.18, 0.318], [-0.707029, 0.707029, -0.014802]],
 [[-0.1782, 0.24255, 0.115], [-0.245, 0.18, 0.318], [-0.18, 0.245, 0.318], [-0.707029, 0.707029, -0.014802]],
 [[-0.24255, 0.1782, 0.115], [-0.24255, -0.1782, 0.115], [-0.245, -0.18, 0.318], [-0.999927, 0.0, -0.012068]],
 [[-0.24255, 0.1782, 0.115], [-0.245, -0.18, 0.318], [-0.245, 0.18, 0.318], [-0.999927, -0.0, -0.012068]],
 [[-0.24255, -0.1782, 0.115], [-0.1782, -0.24255, 0.115], [-0.18, -0.245, 0.318], [-0.707029, -0.707029, -0.014802]],
 [[-0.24255, -0.1782, 0.115], [-0.18, -0.245, 0.318], [-0.245, -0.18, 0.318], [-0.707029, -0.707029, -0.014802]],
 [[-0.18, -0.245, 0.318], [0.18, -0.245, 0.318], [0.17568, -0.23912, 0.337], [0.0, -0.9553, 0.29564]],
 [[-0.18, -0.245, 0.318], [0.17568, -0.23912, 0.337], [-0.17568, -0.23912, 0.337], [0.0, -0.9553, 0.29564]],
 [[0.18, -0.245, 0.318], [0.245, -0.18, 0.318], [0.23912, -0.17568, 0.337], [0.661079, -0.661079, 0.354895]],
 [[0.18, -0.245, 0.318], [0.23912, -0.17568, 0.337], [0.17568, -0.23912, 0.337], [0.661079, -0.661079, 0.354895]],
 [[0.245, -0.18, 0.318], [0.245, 0.18, 0.318], [0.23912, 0.17568, 0.337], [0.9553, 0.0, 0.29564]],
 [[0.245, -0.18, 0.318], [0.23912, 0.17568, 0.337], [0.23912, -0.17568, 0.337], [0.9553, -0.0, 0.29564]],
 [[0.245, 0.18, 0.318], [0.18, 0.245, 0.318], [0.17568, 0.23912, 0.337], [0.661079, 0.661079, 0.354895]],
 [[0.245, 0.18, 0.318], [0.17568, 0.23912, 0.337], [0.23912, 0.17568, 0.337], [0.661079, 0.661079, 0.354895]],
 [[0.18, 0.245, 0.318], [-0.18, 0.245, 0.318], [-0.17568, 0.23912, 0.337], [-0.0, 0.9553, 0.29564]],
 [[0.18, 0.245, 0.318], [-0.17568, 0.23912, 0.337], [0.17568, 0.23912, 0.337], [0.0, 0.9553, 0.29564]],
 [[-0.18, 0.245, 0.318], [-0.245, 0.18, 0.318], [-0.23912, 0.17568, 0.337], [-0.661079, 0.661079, 0.354895]],
 [[-0.18, 0.245, 0.318], [-0.23912, 0.17568, 0.337], [-0.17568, 0.23912, 0.337], [-0.661079, 0.661079, 0.354895]],
 [[-0.245, 0.18, 0.318], [-0.245, -0.18, 0.318], [-0.23912, -0.17568, 0.337], [-0.9553, 0.0, 0.29564]],
 [[-0.245, 0.18, 0.318], [-0.23912, -0.17568, 0.337], [-0.23912, 0.17568, 0.337], [-0.9553, 0.0, 0.29564]],
 [[-0.245, -0.18, 0.318], [-0.18, -0.245, 0.318], [-0.17568, -0.23912, 0.337], [-0.661079, -0.661079, 0.354895]],
 [[-0.245, -0.18, 0.318], [-0.17568, -0.23912, 0.337], [-0.23912, -0.17568, 0.337], [-0.661079, -0.661079, 0.354895]],
 [[-0.17568, -0.23912, 0.337], [0.17568, -0.23912, 0.337], [0.17892, -0.24353, 0.455], [-0.0, -0.999302, -0.037347]],
 [[-0.17568, -0.23912, 0.337], [0.17892, -0.24353, 0.455], [-0.17892, -0.24353, 0.455], [0.0, -0.999302, -0.037347]],
 [[0.17568, -0.23912, 0.337], [0.23912, -0.17568, 0.337], [0.24353, -0.17892, 0.455], [0.706365, -0.706365, -0.045794]],
 [[0.17568, -0.23912, 0.337], [0.24353, -0.17892, 0.455], [0.17892, -0.24353, 0.455], [0.706365, -0.706365, -0.045794]],
 [[0.23912, -0.17568, 0.337], [0.23912, 0.17568, 0.337], [0.24353, 0.17892, 0.455], [0.999302, 0.0, -0.037347]],
 [[0.23912, -0.17568, 0.337], [0.24353, 0.17892, 0.455], [0.24353, -0.17892, 0.455], [0.999302, 0.0, -0.037347]],
 [[0.23912, 0.17568, 0.337], [0.17568, 0.23912, 0.337], [0.17892, 0.24353, 0.455], [0.706365, 0.706365, -0.045794]],
 [[0.23912, 0.17568, 0.337], [0.17892, 0.24353, 0.455], [0.24353, 0.17892, 0.455], [0.706365, 0.706365, -0.045794]],
 [[0.17568, 0.23912, 0.337], [-0.17568, 0.23912, 0.337], [-0.17892, 0.24353, 0.455], [0.0, 0.999302, -0.037347]],
 [[0.17568, 0.23912, 0.337], [-0.17892, 0.24353, 0.455], [0.17892, 0.24353, 0.455], [0.0, 0.999302, -0.037347]],
 [[-0.17568, 0.23912, 0.337], [-0.23912, 0.17568, 0.337], [-0.24353, 0.17892, 0.455], [-0.706365, 0.706365, -0.045794]],
 [[-0.17568, 0.23912, 0.337], [-0.24353, 0.17892, 0.455], [-0.17892, 0.24353, 0.455], [-0.706365, 0.706365, -0.045794]],
 [[-0.23912, 0.17568, 0.337], [-0.23912, -0.17568, 0.337], [-0.24353, -0.17892, 0.455], [-0.999302, 0.0, -0.037347]],
 [[-0.23912, 0.17568, 0.337], [-0.24353, -0.17892, 0.455], [-0.24353, 0.17892, 0.455], [-0.999302, -0.0, -0.037347]],
 [[-0.23912, -0.17568, 0.337], [-0.17568, -0.23912, 0.337], [-0.17892, -0.24353, 0.455], [-0.706365, -0.706365, -0.045794]],
 [[-0.23912, -0.17568, 0.337], [-0.17892, -0.24353, 0.455], [-0.24353, -0.17892, 0.455], [-0.706365, -0.706365, -0.045794]],
 [[-0.17892, -0.24353, 0.455], [0.17892, -0.24353, 0.455], [0.18, -0.245, 0.477], [-0.0, -0.997775, -0.06667]],
 [[-0.17892, -0.24353, 0.455], [0.18, -0.245, 0.477], [-0.18, -0.245, 0.477], [0.0, -0.997775, -0.06667]],
 [[0.17892, -0.24353, 0.455], [0.24353, -0.17892, 0.455], [0.245, -0.18, 0.477], [0.704744, -0.704744, -0.081686]],
 [[0.17892, -0.24353, 0.455], [0.245, -0.18, 0.477], [0.18, -0.245, 0.477], [0.704744, -0.704744, -0.081686]],
 [[0.24353, -0.17892, 0.455], [0.24353, 0.17892, 0.455], [0.245, 0.18, 0.477], [0.997775, 0.0, -0.06667]],
 [[0.24353, -0.17892, 0.455], [0.245, 0.18, 0.477], [0.245, -0.18, 0.477], [0.997775, 0.0, -0.06667]],
 [[0.24353, 0.17892, 0.455], [0.17892, 0.24353, 0.455], [0.18, 0.245, 0.477], [0.704744, 0.704744, -0.081686]],
 [[0.24353, 0.17892, 0.455], [0.18, 0.245, 0.477], [0.245, 0.18, 0.477], [0.704744, 0.704744, -0.081686]],
 [[0.17892, 0.24353, 0.455], [-0.17892, 0.24353, 0.455], [-0.18, 0.245, 0.477], [0.0, 0.997775, -0.06667]],
 [[0.17892, 0.24353, 0.455], [-0.18, 0.245, 0.477], [0.18, 0.245, 0.477], [0.0, 0.997775, -0.06667]],
 [[-0.17892, 0.24353, 0.455], [-0.24353, 0.17892, 0.455], [-0.245, 0.18, 0.477], [-0.704744, 0.704744, -0.081686]],
 [[-0.17892, 0.24353, 0.455], [-0.245, 0.18, 0.477], [-0.18, 0.245, 0.477], [-0.704744, 0.704744, -0.081686]],
 [[-0.24353, 0.17892, 0.455], [-0.24353, -0.17892, 0.455], [-0.245, -0.18, 0.477], [-0.997775, 0.0, -0.06667]],
 [[-0.24353, 0.17892, 0.455], [-0.245, -0.18, 0.477], [-0.245, 0.18, 0.477], [-0.997775, -0.0, -0.06667]],
 [[-0.24353, -0.17892, 0.455], [-0.17892, -0.24353, 0.455], [-0.18, -0.245, 0.477], [-0.704744, -0.704744, -0.081686]],
 [[-0.24353, -0.17892, 0.455], [-0.18, -0.245, 0.477], [-0.245, -0.18, 0.477], [-0.704744, -0.704744, -0.081686]],
 [[-0.18, -0.245, 0.477], [0.18, -0.245, 0.477], [0.17658, -0.240345, 0.518], [0.0, -0.993616, 0.112812]],
 [[-0.18, -0.245, 0.477], [0.17658, -0.240345, 0.518], [-0.17658, -0.240345, 0.518], [0.0, -0.993616, 0.112812]],
 [[0.18, -0.245, 0.477], [0.245, -0.18, 0.477], [0.240345, -0.17658, 0.518], [0.700348, -0.700348, 0.137935]],
 [[0.18, -0.245, 0.477], [0.240345, -0.17658, 0.518], [0.17658, -0.240345, 0.518], [0.700348, -0.700348, 0.137935]],
 [[0.245, -0.18, 0.477], [0.245, 0.18, 0.477], [0.240345, 0.17658, 0.518], [0.993616, 0.0, 0.112812]],
 [[0.245, -0.18, 0.477], [0.240345, 0.17658, 0.518], [0.240345, -0.17658, 0.518], [0.993616, -0.0, 0.112812]],
 [[0.245, 0.18, 0.477], [0.18, 0.245, 0.477], [0.17658, 0.240345, 0.518], [0.700348, 0.700348, 0.137935]],
 [[0.245, 0.18, 0.477], [0.17658, 0.240345, 0.518], [0.240345, 0.17658, 0.518], [0.700348, 0.700348, 0.137935]],
 [[0.18, 0.245, 0.477], [-0.18, 0.245, 0.477], [-0.17658, 0.240345, 0.518], [-0.0, 0.993616, 0.112812]],
 [[0.18, 0.245, 0.477], [-0.17658, 0.240345, 0.518], [0.17658, 0.240345, 0.518], [0.0, 0.993616, 0.112812]],
 [[-0.18, 0.245, 0.477], [-0.245, 0.18, 0.477], [-0.240345, 0.17658, 0.518], [-0.700348, 0.700348, 0.137935]],
 [[-0.18, 0.245, 0.477], [-0.240345, 0.17658, 0.518], [-0.17658, 0.240345, 0.518], [-0.700348, 0.700348, 0.137935]],
 [[-0.245, 0.18, 0.477], [-0.245, -0.18, 0.477], [-0.240345, -0.17658, 0.518], [-0.993616, 0.0, 0.112812]],
 [[-0.245, 0.18, 0.477], [-0.240345, -0.17658, 0.518], [-0.240345, 0.17658, 0.518], [-0.993616, 0.0, 0.112812]],
 [[-0.245, -0.18, 0.477], [-0.18, -0.245, 0.477], [-0.17658, -0.240345, 0.518], [-0.700348, -0.700348, 0.137935]],
 [[-0.245, -0.18, 0.477], [-0.17658, -0.240345, 0.518], [-0.240345, -0.17658, 0.518], [-0.700348, -0.700348, 0.137935]],
 [[-0.17658, -0.240345, 0.518], [0.17658, -0.240345, 0.518], [0.16992, -0.23128, 0.534], [0.0, -0.870061, 0.492945]],
 [[-0.17658, -0.240345, 0.518], [0.16992, -0.23128, 0.534], [-0.16992, -0.23128, 0.534], [0.0, -0.870061, 0.492945]],
 [[0.17658, -0.240345, 0.518], [0.240345, -0.17658, 0.518], [0.23128, -0.16992, 0.534], [0.580657, -0.580657, 0.570678]],
 [[0.17658, -0.240345, 0.518], [0.23128, -0.16992, 0.534], [0.16992, -0.23128, 0.534], [0.580657, -0.580657, 0.570679]],
 [[0.240345, -0.17658, 0.518], [0.240345, 0.17658, 0.518], [0.23128, 0.16992, 0.534], [0.870061, 0.0, 0.492945]],
 [[0.240345, -0.17658, 0.518], [0.23128, 0.16992, 0.534], [0.23128, -0.16992, 0.534], [0.870061, -0.0, 0.492945]],
 [[0.240345, 0.17658, 0.518], [0.17658, 0.240345, 0.518], [0.16992, 0.23128, 0.534], [0.580657, 0.580657, 0.570678]],
 [[0.240345, 0.17658, 0.518], [0.16992, 0.23128, 0.534], [0.23128, 0.16992, 0.534], [0.580657, 0.580657, 0.570679]],
 [[0.17658, 0.240345, 0.518], [-0.17658, 0.240345, 0.518], [-0.16992, 0.23128, 0.534], [-0.0, 0.870061, 0.492945]],
 [[0.17658, 0.240345, 0.518], [-0.16992, 0.23128, 0.534], [0.16992, 0.23128, 0.534], [0.0, 0.870061, 0.492945]],
 [[-0.17658, 0.240345, 0.518], [-0.240345, 0.17658, 0.518], [-0.23128, 0.16992, 0.534], [-0.580657, 0.580657, 0.570678]],
 [[-0.17658, 0.240345, 0.518], [-0.23128, 0.16992, 0.534], [-0.16992, 0.23128, 0.534], [-0.580657, 0.580657, 0.570679]],
 [[-0.240345, 0.17658, 0.518], [-0.240345, -0.17658, 0.518], [-0.23128, -0.16992, 0.534], [-0.870061, 0.0, 0.492945]],
 [[-0.240345, 0.17658, 0.518], [-0.23128, -0.16992, 0.534], [-0.23128, 0.16992, 0.534], [-0.870061, 0.0, 0.492945]],
 [[-0.240345, -0.17658, 0.518], [-0.17658, -0.240345, 0.518], [-0.16992, -0.23128, 0.534], [-0.580657, -0.580657, 0.570678]],
 [[-0.240345, -0.17658, 0.518], [-0.16992, -0.23128, 0.534], [-0.23128, -0.16992, 0.534], [-0.580657, -0.580657, 0.570679]],
 [[-0.16992, -0.23128, 0.534], [0.16992, -0.23128, 0.534], [0.1611, -0.219275, 0.54], [0.0, -0.447067, 0.8945]],
 [[-0.16992, -0.23128, 0.534], [0.1611, -0.219275, 0.54], [-0.1611, -0.219275, 0.54], [0.0, -0.447067, 0.8945]],
 [[0.16992, -0.23128, 0.534], [0.23128, -0.16992, 0.534], [0.219275, -0.1611, 0.54], [0.266818, -0.266818, 0.926076]],
 [[0.16992, -0.23128, 0.534], [0.219275, -0.1611, 0.54], [0.1611, -0.219275, 0.54], [0.266818, -0.266818, 0.926076]],
 [[0.23128, -0.16992, 0.534], [0.23128, 0.16992, 0.534], [0.219275, 0.1611, 0.54], [0.447067, 0.0, 0.8945]],
 [[0.23128, -0.16992, 0.534], [0.219275, 0.1611, 0.54], [0.219275, -0.1611, 0.54], [0.447067, -0.0, 0.8945]],
 [[0.23128, 0.16992, 0.534], [0.16992, 0.23128, 0.534], [0.1611, 0.219275, 0.54], [0.266818, 0.266818, 0.926076]],
 [[0.23128, 0.16992, 0.534], [0.1611, 0.219275, 0.54], [0.219275, 0.1611, 0.54], [0.266818, 0.266818, 0.926076]],
 [[0.16992, 0.23128, 0.534], [-0.16992, 0.23128, 0.534], [-0.1611, 0.219275, 0.54], [-0.0, 0.447067, 0.8945]],
 [[0.16992, 0.23128, 0.534], [-0.1611, 0.219275, 0.54], [0.1611, 0.219275, 0.54], [0.0, 0.447067, 0.8945]],
 [[-0.16992, 0.23128, 0.534], [-0.23128, 0.16992, 0.534], [-0.219275, 0.1611, 0.54], [-0.266818, 0.266818, 0.926076]],
 [[-0.16992, 0.23128, 0.534], [-0.219275, 0.1611, 0.54], [-0.1611, 0.219275, 0.54], [-0.266818, 0.266818, 0.926076]],
 [[-0.23128, 0.16992, 0.534], [-0.23128, -0.16992, 0.534], [-0.219275, -0.1611, 0.54], [-0.447067, 0.0, 0.8945]],
 [[-0.23128, 0.16992, 0.534], [-0.219275, -0.1611, 0.54], [-0.219275, 0.1611, 0.54], [-0.447067, 0.0, 0.8945]],
 [[-0.23128, -0.16992, 0.534], [-0.16992, -0.23128, 0.534], [-0.1611, -0.219275, 0.54], [-0.266818, -0.266818, 0.926076]],
 [[-0.23128, -0.16992, 0.534], [-0.1611, -0.219275, 0.54], [-0.219275, -0.1611, 0.54], [-0.266818, -0.266818, 0.926076]],
 [[-0.219275, -0.1611, 0.54], [-0.1611, -0.219275, 0.54], [0.1611, -0.219275, 0.54], [0.0, 0.0, 1.0]],
 [[0.1611, -0.219275, 0.54], [0.219275, -0.1611, 0.54], [0.219275, 0.1611, 0.54], [0.0, 0.0, 1.0]],
 [[0.219275, 0.1611, 0.54], [0.1611, 0.219275, 0.54], [-0.1611, 0.219275, 0.54], [-0.0, 0.0, 1.0]],
 [[-0.1611, 0.219275, 0.54], [-0.219275, 0.1611, 0.54], [-0.219275, -0.1611, 0.54], [0.0, 0.0, 1.0]],
 [[-0.219275, -0.1611, 0.54], [0.1611, -0.219275, 0.54], [0.219275, 0.1611, 0.54], [0.0, 0.0, 1.0]],
 [[0.219275, 0.1611, 0.54], [-0.1611, 0.219275, 0.54], [-0.219275, -0.1611, 0.54], [-0.0, 0.0, 1.0]]];
let dockLayer;
const bridgeRailGroups=[],bridgePostPositions=[],bridgeMouldings=[];
let roundBalusterMesh,roundBalusterBuffer;
function buildWaterfront(mesh,modules){

 function face(points,color,mat=6){
   mesh.face(points.slice().reverse(),color,mat===12?25:mat===13?26:mat===6?11:mat===14?31:mat);
 }
 function block(p,base,top,color,side,mat=6){
   const ring=h=>p.map(([x,z])=>[x,h,z]);
   if(signed(p)<0)p=p.slice().reverse();
   const upper=ring(top),lower=ring(base);
   for(let i=0;i<p.length;i++){let j=(i+1)%p.length;face([lower[i],lower[j],upper[j],upper[i]],side,mat);}
   face(upper,color,mat);
 }
 function beam(a,b,width,base,top,color,side=color){
   let dx=b[0]-a[0],dz=b[1]-a[1],scale=width/(2*Math.hypot(dx,dz)),x=-dz*scale,z=dx*scale;
   block([[a[0]+x,a[1]+z],[a[0]-x,a[1]-z],[b[0]-x,b[1]-z],[b[0]+x,b[1]+z]],base,top,color,side);
 }
 const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

 // The two interchangeable meshes share a fixed local origin.
 const commonShore=mesh;
 mesh=builder();
 for(let i=0;i<35;i++){
   const a=-13+i,b=a+1;
   const lip=u=>dockWorld(u,dockLip(u)+.01);
   const back=u=>dockWorld(u,lowerEdge(u)-.415);
   block([back(a),back(b),lip(b),lip(a)],-.04,dockPavingHeight,'c9c8bf','918e87',47);
 }
 for(let u=-10;u<=21;u+=2){
   if(Math.abs(u)<4.2)continue;
   const [x,z]=dockWorld(u,dockLip(u)-.37);
   mesh.cyl(x,dockPavingHeight,z,.182,.078,'898880',36,12);
   mesh.blob(x,dockPavingHeight+.252,z,.215,.426,'bdbbb3',36);
 }
 const originalDock=mesh;
 mesh=builder();
 buildMeasuredQuay(mesh);
 const measuredDock=mesh,tiersStart=mesh.vertexCount();
 mesh=commonShore;
 const fixedMesh=mesh;mesh=modules;
 buildPontoons(mesh);
 mesh=fixedMesh;
 for(const side of [-1,1]){
   for(let j=0;j<6;j++){
     const [x,z]=dockWorld(side*(1.25+j*.5),6.29);
     mesh.cyl(x,dockTop-.002,z,.063,.014,j%2?'c3574c':'d9cfb9',46,16,.056);
   }
   for(let j=0;j<5;j++){
     const [x,z]=dockWorld(side*3.75,.75+j);
     mesh.cyl(x,dockTop-.002,z,.055,.014,j%2?'be5d56':'d8d4c7',46,16,.049);
   }
 }
 // The deck is gently crowned, while the intrados carries the main arch.
 for(const [bridgeIndex,{p}] of bridgeDecks.entries()){
   const [a,b,c,d]=p;
   const point=(t,q,y)=>{const [x,z]=lerp(lerp(a,d,t),lerp(b,c,t),q);return [x,y,z];};
   const span=Math.hypot(...sub(lerp(a,b,.5),lerp(d,c,.5)));
   const width=(Math.hypot(...sub(a,b))+Math.hypot(...sub(d,c)))*.5;
   const joints=[0,1,...bridgeSpans.flatMap(([l,r])=>Array.from({length:29},(_,i)=>l+(r-l)*i/28))].sort((x,y)=>x-y);
   for(let i=1;i<joints.length;i++){
     const l=joints[i-1],r=joints[i],mid=(l+r)/2;
     const open=bridgeSpans.some(([from,to])=>mid>from&&mid<to);
     const y=bridgeTop(l),z=bridgeTop(r),h=open?bridgeClearance(l):-.10,k=open?bridgeClearance(r):-.10;
     const p0=point(l,0,y),p1=point(l,1,y),p2=point(r,1,z),p3=point(r,0,z);
     mesh.texturedTriangle(p0,p2,p1,[[l*span,0,bridgeIndex],[r*span,width,bridgeIndex],[l*span,width,bridgeIndex]],31);
     mesh.texturedTriangle(p0,p3,p2,[[l*span,0,bridgeIndex],[r*span,0,bridgeIndex],[r*span,width,bridgeIndex]],31);
     for(const q of [0,1]){
       const side=[point(l,q,h),point(r,q,k),point(r,q,z),point(l,q,y)];
       face(q===0?side.reverse():side,'a7a598',28);
       if(open){
         const out=q===0?-.014:1.014;
         const rim=[point(l,out,h),point(r,out,k),point(r,out,Math.min(z,k+.27)),point(l,out,Math.min(y,h+.27))];
         face(q===0?rim.reverse():rim,'c8c3b6',29);
         // Turn the edge into the soffit so the voussoir facing has a real thickness.
         const returnFace=[point(l,q,h),point(r,q,k),point(r,out,k),point(l,out,h)];
         face(q===0?returnFace.reverse():returnFace,'9f9c93',36);
       }
     }
     const a=point(l,1,h),b=point(l,0,h),c=point(r,0,k),d=point(r,1,k);
     const tile=6+bridgeIndex;
     mesh.texturedTriangle(a,c,b,[[l,1,tile],[r,0,tile],[l,0,tile]],32);
     mesh.texturedTriangle(a,d,c,[[l,1,tile],[r,1,tile],[r,0,tile]],32);
   }
   // The scanned deck continues over four short landings into the bank paths.
   for(const atEnd of [false,true]){
     const edge=Number(atEnd),direction=atEnd?1:-1,levels=[];
     for(let i=0;i<=5;i++){
       const t=edge+direction*bridgeApproach*i/5,w=approachInset(t),y=bridgeTop(t);
       levels.push([t,w,y]);
     }
     if(!atEnd)levels.reverse();
     for(let i=1;i<levels.length;i++){
       const [l,a,y]=levels[i-1],[r,b,z]=levels[i];
       const p0=point(l,a,y),p1=point(l,1-a,y),p2=point(r,1-b,z),p3=point(r,b,z);
       mesh.texturedTriangle(p0,p2,p1,[[l*span,a*width,bridgeIndex],[r*span,(1-b)*width,bridgeIndex],[l*span,(1-a)*width,bridgeIndex]],31);
       mesh.texturedTriangle(p0,p3,p2,[[l*span,a*width,bridgeIndex],[r*span,b*width,bridgeIndex],[r*span,(1-b)*width,bridgeIndex]],31);
       face([[p0[0],.04,p0[2]],[p3[0],.04,p3[2]],p3,p0].reverse(),'a7a598',28);
       face([[p1[0],.04,p1[2]],[p2[0],.04,p2[2]],p2,p1],'a7a598',28);
     }
     const [t,w,y]=levels[atEnd?levels.length-1:0];
     const endWall=[point(t,w,.04),point(t,1-w,.04),point(t,1-w,y),point(t,w,y)];
     face(atEnd?endWall.reverse():endWall,'a7a598',28);
   }
   function section(t,center,profile){
     return profile.map(([offset,height])=>point(t,center+offset/width,bridgeTop(t)+height));
   }
   function railingStrip(center,profile,tones){
     bridgeMouldings.push({first:mesh.vertexCount(),sides:profile.length,joints});
     for(let i=1;i<joints.length;i++){
       const a=section(joints[i-1],center,profile),b=section(joints[i],center,profile);
       for(let j=0;j<profile.length;j++){
         const k=(j+1)%profile.length;
         face([a[j],b[j],b[k],a[k]],tones[j%tones.length],41);
       }
     }
     face(section(0,center,profile),'aca89e',41);
     face(section(1,center,profile).reverse(),'aca89e',41);
   }
   // Profile runs counterclockwise in the cross-section. The differing tones
   // carry the fine mouldings into the distance without a separate shadow pass.
   const curb=[[-.31,-.23],[.31,-.23],[.31,.055],[.23,.055],[.19,.121],[-.19,.121],[-.23,.055],[-.31,.055]];
   const cap=[[-.112,.802],[.112,.802],[.112,.823],[.136,.829],[.15,.855],[.15,.894],
       [.136,.916],[.109,.925],[-.109,.925],[-.136,.916],[-.15,.894],[-.15,.855],[-.136,.829],[-.112,.823]];
   // SJTU April 2024 bridge photograph. Widths of square posts are diagonals.
   const pillar=[[-.08,.53],[.108,.53],[.136,.47],[.155,.47],[.17,.425],
      [.895,.425],[.923,.49],[.951,.49],[.966,.585],[.996,.585],[1.013,.50],[1.045,.16]];
   const baluster=[[.111,.166],[.185,.166],[.209,.129],[.302,.199],[.359,.181],
                   [.470,.128],[.702,.107],[.731,.149],[.754,.164],[.820,.164]];
   const postAngle=Math.atan2(d[1]-a[1],d[0]-a[0])+Math.PI/4;
   function turnedPiece(t,q,profile,sides,hex,rotation){
     const [x,,z]=point(t,q,0),y=bridgeTop(t),albedo=color(hex),round=sides!==4;
     const directions=Array.from({length:sides},(_,j)=>{
       const angle=rotation+2*Math.PI*j/sides;
       return [Math.cos(angle),Math.sin(angle)];
     });
     const rings=profile.map(([h,diameter],i)=>{
       const below=profile[Math.max(0,i-1)],above=profile[Math.min(profile.length-1,i+1)];
       const slope=.5*(above[1]-below[1])/(above[0]-below[0]);
       return directions.map(([dx,dz])=>{
         const radius=diameter*.5;
         return {p:[x+radius*dx,y+h,z+radius*dz],n:norm([dx,-slope,dz])};
       });
     });
     for(let i=1;i<rings.length;i++)for(let j=0;j<sides;j++){
       const k=(j+1)%sides,a=rings[i-1],b=rings[i];
       if(round){
         for(const tri of [[a[j],b[k],a[k]],[a[j],b[j],b[k]]]){
           mesh.smoothTriangle(tri.map(v=>v.p),tri.map(v=>v.n),albedo,40);
         }
       }else face([a[j].p,a[k].p,b[k].p,b[j].p],hex,41);
     }
     if(!round)face(rings.at(-1).map(v=>v.p),hex,41);
   }
   const bays=Math.round(span/3.30);
   for(const q of [.016,.984]){
     railingStrip(q,curb,['9c988d','b1ada1','c3c0b7','aaa79d','c4c1b7','b6b2a6','c4c0b6','a9a69d']);
     railingStrip(q,cap,['8c7e78','a99890','8d8079','b5a39a','c4b4ac','cdbeb4','d4c5ba','d8cac0','d4c5ba','cdbeb4','c4b4ac','b5a39a','8d8079','a99890']);
     for(let i=0;i<=bays;i++)turnedPiece(i/bays,q,pillar,4,'c8b8af',postAngle);
   }
   for(let i=0;i<bays;i+=4){
     const end=Math.min(i+4,bays),detail=builder(),distant=builder(),edges=[];
     for(const q of [.016,.984]){
       const first=detail.vertexCount(),positionFirst=bridgePostPositions.length/3;
       for(let bay=i;bay<end;bay++){
         const left=bay/bays,right=(bay+1)/bays;
         mesh=detail;
         for(let j=1;j<=11;j++){
           const t=(bay+j/12)/bays;
           turnedPiece(t,q,baluster,5,'c0afa6',0);
           bridgePostPositions.push(...point(t,q,bridgeTop(t)));
         }
         const l0=point(left,q,bridgeTop(left)+.120),l1=point(left,q,bridgeTop(left)+.807);
         const r0=point(right,q,bridgeTop(right)+.120),r1=point(right,q,bridgeTop(right)+.807);
         distant.texturedTriangle(l0,l1,r1,[[.5,0,0],[.5,1,0],[12.5,1,0]],38);
         distant.texturedTriangle(l0,r1,r0,[[.5,0,0],[12.5,1,0],[12.5,0,0]],38);
       }
       const start=point(i/bays,q,bridgeTop(i/bays)+.49);
       const axis=sub(point(end/bays,q,bridgeTop(end/bays)+.49),start);
       edges.push({start,axis,axisSquared:dot(axis,axis),close:false,positionFirst,
          instances:bridgePostPositions.length/3-positionFirst,first,count:detail.vertexCount()-first});
     }
     bridgeRailGroups.push({center:point((i+end)/(2*bays),.5,bridgeTop((i+end)/(2*bays))+.5),
       detail:detail.finish(),distant:distant.finish(),edges,near:false});
     mesh=fixedMesh;
   }
 }
 
 // Split the banks at bridge abutments so steps never cross the channels.
 const east=eastWater,west=westWater;
 for(const [lake,line,tiers] of [[west,westShore,1],[west,west.slice(westShore.length),3],[east,east.slice(0,7),3],[east,eastShore,1]]){
   const sign=Math.sign(signed(lake));
   function normal(a,b){const d=norm([b[0]-a[0],b[1]-a[1]]);return [d[1]*sign,-d[0]*sign];}
   const offsets=line.map((p,i)=>{
     let a=normal(line[Math.max(0,i-1)],line[i||1]),b=normal(line[Math.min(i,line.length-2)],line[Math.min(i+1,line.length-1)]);
     let m=norm([a[0]+b[0],a[1]+b[1]]),k=1/Math.max(.58,m[0]*b[0]+m[1]*b[1]);return m.map(v=>v*k);
   });
   const chain=[0];
   for(let i=1;i<line.length;i++)chain.push(chain[i-1]+Math.hypot(...sub(line[i],line[i-1])));
   const edge=(i,d)=>line[i].map((v,j)=>v+d*offsets[i][j]);
   for(let i=1;i<line.length;i++)for(let t=0;t<tiers;t++){
      const inner=t*.64-.20,outer=inner+(tiers===1?1.0:.64);
      const start=dockLocal(...line[i-1]),end=dockLocal(...line[i]),du=end[0]-start[0];
      let cuts=[0,1];
      if(Math.abs(du)>.001)for(const u of [-13,22]){const f=(u-start[0])/du;if(f>0&&f<1)cuts.push(f);}
      cuts.sort((a,b)=>a-b);
      for(let k=1;k<cuts.length;k++){const lo=cuts[k-1],hi=cuts[k],m=lerp(start,end,(lo+hi)/2);
        if(m[0]>-13&&m[0]<22&&Math.abs(m[1])<6)continue;
        const at=(f,o)=>lerp(edge(i-1,o),edge(i,o),f);
        mesh=originalDock;
        block([at(lo,inner),at(hi,inner),at(hi,outer),at(lo,outer)],.005,.29+.16*t,t===0?'aea895':'c5bdaa','827e71');
        mesh=commonShore;
        stoneTier(measuredDock,at,lo,hi,inner,outer,t,chain[i-1],chain[i]-chain[i-1],sign);
      }
   }
 }
 quayMeshes[0]=originalDock.finish();
 quayMeshes[1]=measuredDock.finish(true,true,false,true);
 quayMeshes[1].tiersStart=tiersStart;
 // Place benches on the paved side of the planting island, tangent to the kerb.
 const island=lakeside[1].p;
 for(const i of [3,5,7,9,11]){
   let a=island[i],b=island[i+1],d=norm([b[0]-a[0],b[1]-a[1]]),m=lerp(a,b,.5),sg=Math.sign(signed(island)),n=[sg*d[1],-sg*d[0]];
   const at=(u,v)=>[m[0]+d[0]*u+n[0]*(1.15+v),m[1]+d[1]*u+n[1]*(1.15+v)];
   for(const x of [-.72,.72])beam(at(x,-.20),at(x,.20),.15,.30,.74,'59594e');
   for(let j=0;j<4;j++)beam(at(-1.12,-.21+j*.14),at(1.12,-.21+j*.14),.12,.72,.81,'987653','705841');
   for(const x of [-.82,.82])beam(at(x,-.20),at(x,-.25),.09,.79,1.14,'58584d');
   beam(at(-1.12,-.25),at(1.12,-.25),.08,1.01,1.20,'977756');
 }
 for(const o of lakeside.filter(o=>o.y===.38)){
   const p=o.p;block(p,.22,.37,'666556','908875');
 }
}

function buildPontoons(mesh,distant=false){
 // Blender uses local X along the quay, Y inland and Z up.
 const rotate=([x,y,z])=>[x*dockCos+y*dockSin,z,x*dockSin-y*dockCos];
 for(let j=0;j<13;j++)for(let i=0;i<16;i++){
   const u=-4+(i+.5)*dockPitch,v=(j+.5)*dockPitch;
   if(!onFloat(u,v))continue;
   const [x,z]=dockWorld(u,v);
   const tint=.89+.18*((i*73+j*41+i*j*17)%29)/28;
   if(distant){
     // One top and a bevel on every half-metre module. The shader still
     // reads the original tread, relief, weathering and wetness textures.
     const ring=(r,h)=>{
       const c=r*.735;
       return [[-c,-r],[c,-r],[r,-c],[r,c],[c,r],[-c,r],[-r,c],[-r,-c]]
         .map(([a,b])=>add([x,dockTop+h,z],rotate([a,b,0])));
     };
     // Retain the mould seam on exposed faces. At water level its narrow
     // highlight remains visible long after the underside has disappeared.
     const top=ring(.224,0),rim=ring(.245,-.063);
     const waist=ring(.23912,-.203),lip=ring(.245,-.222),low=ring(.239,-.565);
     const shade=[tint,tint,tint];
     mesh.face(top,shade,25,[0,1,0]);
     for(let k=0;k<8;k++){
       const l=(k+1)%8;
       const outward=norm(sub(add(rim[k],rim[l]),[2*x,2*(dockTop-.063),2*z]));
       mesh.face([rim[k],rim[l],top[l],top[k]],shade,26,norm(add(outward,[0,.59,0])));
       // Corner facets close the gaps in the outside silhouette. Leave the
       // U-shaped berth open and keep its inner walls at all water levels.
       const nx=[0,1,1,1,0,-1,-1,-1][k],ny=[-1,-1,0,1,1,1,0,-1][k];
       if(!onFloat(u+nx*dockPitch,v-ny*dockPitch)){
         mesh.face([low[k],low[l],lip[l],lip[k]],shade,26,outward);
         mesh.face([lip[k],lip[l],waist[l],waist[k]],shade,26,norm(add(outward,[0,.31,0])));
         mesh.face([waist[k],waist[l],rim[l],rim[k]],shade,26,norm(add(outward,[0,-.04,0])));
       }
     }
     continue;
   }
   const interior=[[1,0],[-1,0],[0,1],[0,-1]].every(
     ([du,dv])=>onFloat(u+du*dockPitch,v+dv*dockPitch));
   for(const [a,b,c,n] of dockShell){
     if(interior&&Math.max(a[2],b[2],c[2])<=.477)continue;
     // Adjacent bodies conceal lower side panels below the mould shoulder.
     if(Math.max(a[2],b[2],c[2])<=.455&&Math.max(Math.abs(n[0]),Math.abs(n[1]))>.96){
       if(onFloat(u+n[0]*dockPitch,v-n[1]*dockPitch))continue;
     }
     const vertices=[a,b,c].map(point=>add([x,dockTop-.54,z],rotate(point)));
     mesh.face(vertices,[tint,tint,tint],n[2]>.7?25:26,rotate(n));
   }
 }
 // Low circular connecting pins at shared pontoon corners.
 for(let j=1;j<13;j++)for(let i=1;i<16;i++){
    const u=-4+i*dockPitch,v=j*dockPitch;
    if(![-.2,.2].every(dx=>[-.2,.2].every(dz=>onFloat(u+dx,v+dz))))continue;
    const [x,z]=dockWorld(u,v);
    if(distant){
      mesh.cyl(x,dockTop-.06,z,.059,.062,'377da3',46,6,.053);
      mesh.face(Array.from({length:6},(_,k)=>[x+.029*Math.cos(k*Math.PI/3),
        dockTop+.007,z-.029*Math.sin(k*Math.PI/3)]),'4a95b4',46,[0,1,0]);
      continue;
    }
    mesh.cyl(x,dockTop-.063,z,.059,.065,'377da3',46,10,.053);
    mesh.cyl(x,dockTop+.002,z,.032,.005,'4a95b4',46,8,.021);
 }
}
function signed(p){return p.reduce((s,a,i)=>{let b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0)/2}
function clean(p){let q=p.filter((v,i)=>!i||Math.hypot(v[0]-p[i-1][0],v[1]-p[i-1][1])>.05);if(q.length>2&&Math.hypot(q[0][0]-q.at(-1)[0],q[0][1]-q.at(-1)[1])<.05)q.pop();return q}
function triangulate(p){let idx=p.map((_,i)=>i);if(signed(p)<0)idx.reverse();let out=[],cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);for(let guard=0;idx.length>3&&guard<p.length*p.length;guard++){let found=false;for(let j=0;j<idx.length;j++){let i=idx[(j+idx.length-1)%idx.length],k=idx[j],l=idx[(j+1)%idx.length],a=p[i],b=p[k],c=p[l];if(cr(a,b,c)<=.00001)continue;if(idx.some(h=>h!==i&&h!==k&&h!==l&&cr(a,b,p[h])>=0&&cr(b,c,p[h])>=0&&cr(c,a,p[h])>=0))continue;out.push([i,k,l]);idx.splice(j,1);found=true;break}if(!found)break}if(idx.length===3)out.push(idx);return out}
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){let a=p[i],b=p[j];if((a[1]>z)!=(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit}return hit}
let main,skyP,empty,shoreWorld,farGround,floatMesh,water,satellite,bankProfile;
let treeCards=null,landscapeCards=null;const distantTrees=new Set();
let clock=0,pos=0,timerExt=null,queries=[],gpuMs=null;
const zero=[0,0,0], trialB=true;
function curveBank(line){
  const smooth=[];
  for(let i=0;i<line.length-1;i++){
    const a=line[Math.max(0,i-1)],b=line[i],c=line[i+1],d=line[Math.min(line.length-1,i+2)];
    const count=Math.max(1,Math.ceil(Math.hypot(...sub(c,b))/4));
    for(let j=0;j<count;j++){
      const t=j/count;
      smooth.push(b.map((x,k)=>x+.5*t*(c[k]-a[k]+t*((2*a[k]-5*x+4*c[k]-d[k])+t*(-a[k]+3*x-3*c[k]+d[k])))));
    }
  }
  return [...smooth,line.at(-1)];
}
const westShore=curveBank(surveyWater[4].slice(0,9)),eastShore=curveBank(surveyWater[3].slice(7,18));
const westWater=[...westShore,...surveyWater[4].slice(9,13),
  [-94.96,-19.40],[-103.05,-20.09],[-113.04,-19.67],[-121.00,-18.82],
  [-129.88,-17.36],[-134.68,-17.71],[-175.24,-3.01]];
const eastWater=[...surveyWater[3].slice(0,7),...eastShore,...surveyWater[3].slice(18)];
const lakePolys=[eastWater,westWater,...surveyWater.slice(5).filter(p=>Math.abs(p[0][0])<75)];
// Union includes both mapped bridge footprints and the narrow central channel.
 const bridgeDecks=lakeside.filter(({y})=>y===.57);
 const bridgeSpans=[[.025,.241],[.263,.737],[.759,.975]];
 const bridgeApproach=.065;
 function approachInset(t){
   return .068*clamp(Math.max(-t,t-1)/bridgeApproach,0,1);
 }
 function bridgeTop(t){
   if(t<0||t>1){
     const a=clamp(Math.max(-t,t-1)/bridgeApproach,0,1);
     const landing=t<0?dockPavingHeight+.004:.214;
     return .57+(landing-.57)*a*a*(3-2*a);
   }
   const ramp=Math.max(0,Math.min(1,t/.15,(1-t)/.15));
   // A continuous crown over the middle span, with eased approaches.
   const crown=4*t*(1-t);
   return .57+1.65*ramp*ramp*(3-2*ramp)+2.06*crown;
 }
 function bridgeClearance(t){
   for(const [left,right] of bridgeSpans){
     if(t<left||t>right)continue;
     const middle=(left+right)*.5,x=(t-middle)*2/(right-left),sq=x*x;
     // Constrain both end arches by the local ramp elevation to keep the
     // stone deck continuous above the intrados throughout the crossing.
     const spring=.16,section=Math.min(bridgeTop(middle),bridgeTop(t))-.51;
     return spring+(section-spring)*(1.-.92*sq-.08*sq*sq);
   }
   return -.10;
 }
 function bridgeCoordinates(p,x,z){
   const start=p[0],across=sub(p[1],start),along=sub(p[3],start);
   const skew=sub(sub(p[2],p[3]),across),delta=sub([x,z],start);
   const det=(a,b)=>a[0]*b[1]-a[1]*b[0];
   const transverse=det(across,along);
   let side=det(delta,along)/transverse,t=det(across,delta)/transverse;
   // Invert the deck's bilinear plan, including its slightly skewed landings.
   for(let i=0;i<3;i++){
     const error=sub(delta,add(add(mul(across,side),mul(along,t)),mul(skew,side*t)));
     const dq=add(across,mul(skew,t)),dt=add(along,mul(skew,side)),d=det(dq,dt);
     side+=det(error,dt)/d;
     t+=det(dq,error)/d;
   }
   return {t,side};
 }
 function boatCanMove(x,z,height){
    for(const [cx,cz,half] of westCrossings){
      const d=z-cz+.365*(x-cx);
      const northEnd=cx===-179?-15.55:-23.52;
      if(Math.abs(x-cx)<half+.2&&d>=northEnd&&d<=23.52&&height+.17>westBridgeDeckHeight(cx,d)-.57)return false;
    }
   for(const {p} of bridgeDecks){
     if(inside(p,x,z)&&bridgeClearance(bridgeCoordinates(p,x,z).t)<height+.14)return false;
   }
   return true;
 }
const connectedLake=[
  ...eastWater.slice(2,7),...surveyWater[5].slice(2),
  // Extend only the wet polygon beneath the apron. Keep the original park and step outlines.
  ...westWater.slice(westShore.length).map(p=>{
    const [u,v]=dockLocal(...p);
    return u>-13&&u<21&&Math.abs(v)<4 ? dockWorld(u,v-.42) : p;
  }),...westShore,
  ...surveyWater[5].slice(0,2),...eastWater.slice(7),...eastWater.slice(0,2)
];
// West channel follows the same bank endpoints as the lake. Metres, +z south.
const canalNorth=x=>-3.01+(-175.24-x)*.365;
const canalSouth=x=>16.98+(-177.01-x)*.365;
const westChannel=[[-175.24,-3.01],[-411,canalNorth(-411)],[-411,canalSouth(-411)],[-177.01,16.98]];
const westCrossings=[[-179,8,6.35],[-379,81,5.15]];
function channelClear(x,z,buffer=0){
  return x>=-411-buffer&&x<=-175+buffer&&z>=canalNorth(x)-buffer&&z<=canalSouth(x)+buffer;
}
function westBridgeDeckHeight(cx,d){
  if(cx!==-179)return westDeckHeight(d);
  // The north landing meets the canal-side road at grade.
  const ramp=clamp(Math.min((d+15.55)/6.9,(23.52-d)/12.6),0,1);
  return .26+2.33*ramp*ramp*(3-2*ramp);
}
function westDeckHeight(d){
  const t=clamp((Math.abs(d)-11.5)/12,0,1);
  return 2.59-2.32*t*t*(3-2*t);
}
function buildWestChannel(b,wet){
  flat(wet,westChannel,waterLevel,'344741',9);
  for(const [edge,sign] of [[canalNorth,-1],[canalSouth,1]]){
    const start=sign<0?-175.24:-177.01;
    const point=(x,y,offset=0)=>[x,y,edge(x)+offset*sign];
    for(let i=0;i<60;i++){
      const x=start+(-411-start)*i/60,u=start+(-411-start)*(i+1)/60;
      const wall=[point(x,0),point(u,0),point(u,.78),point(x,.78)];
      b.face(wall,'878479',36,[0,0,-sign]);
      b.face([point(x,.78),point(u,.78),point(u,.78,3.2),point(x,.78,3.2)],'a19f95',12,[0,1,0]);
      b.face([point(x,.78,3.2),point(u,.78,3.2),point(u,.02,4.8),point(x,.02,4.8)],'78764e',39,[0,1,0]);
      if(sign>0||westCrossings.some(([cx])=>Math.abs(x-cx)<10))continue;
      b.box(x,.78,edge(x)-.18,.27,.86,.27,'c1b5ab','b3a69b',36);
      const rail=[point(x,1.46,.19),point(u,1.46,.19),point(u,1.56,.19),point(x,1.56,.19)];
      b.face(rail,'b9aea0',36,[0,0,1]);
    }
  }
  for(const [cx,cz,half] of westCrossings){
    const primary=cx===-179;
    const northEnd=primary?-15.55:-23.52,southEnd=23.52;
    const count=Math.ceil((southEnd-northEnd)/1.47);
    const point=(offset,d,rise=0)=>[cx+offset,westBridgeDeckHeight(cx,d)+rise,cz+d-.365*offset];
    for(let i=0;i<count;i++){
      const d=northEnd+(southEnd-northEnd)*i/count;
      const e=northEnd+(southEnd-northEnd)*(i+1)/count;
      const ribbon=(a,c,h,col)=>b.face([point(a,d,h),point(c,d,h),point(c,e,h),point(a,e,h)],col,44,[0,1,0]);
      ribbon(-half,half,0,'55565a');
      ribbon(-.055,.055,.012,'e1ce9a');
      b.face([point(-half,d,-.57),point(half,d,-.57),point(half,e,-.57),point(-half,e,-.57)],[cx,half,-1],36,[0,-1,0]);
      for(const side of [-1,1]){
        const x=side*half;
        ribbon(x,x-side*1.65,.075,'b38b81');
        ribbon(x-side*1.74,x-side*1.86,.014,'dfdacf');
        // Pass actual height below the deck to the fascia shader. Keep the
        // triangle order of the baked UV charts even on the curved approaches.
        const a0=point(x,d,-.57),a1=point(x,e,-.57),a2=point(x,e,.13),a3=point(x,d,.13);
        const normal=[side,0,0];
        b.texturedTriangle(a0,a1,a2,[[d,.57,-2],[e,.57,-2],[e,-.13,-2]],36,normal);
        b.texturedTriangle(a0,a2,a3,[[d,.57,-2],[e,-.13,-2],[d,-.13,-2]],36,normal);
        const rail=(low,high,radius,color)=>{
          const a=x-radius,c=x+radius;
          b.face([point(a,d,high),point(a,e,high),point(c,e,high),point(c,d,high)],color,36,[0,1,0]);
          b.face([point(a,d,low),point(c,d,low),point(c,e,low),point(a,e,low)],[cx,half,-3],36,[0,-1,0]);
          for(const dir of [-1,1]){
            const edge=x+radius*dir;
            b.face([point(edge,d,low),point(edge,e,low),point(edge,e,high),point(edge,d,high)],color,36,[dir,0,0]);
          }
        };
        rail(.12,.32,.128,'a09d92');
        rail(.984,1.09,.114,'bcb7aa');
        for(let j=0;j<4;j++){
          const [x0,y0,z0]=point(x,d+(e-d)*j/4);
          if(j===0){
            b.box(x0,y0+.11,z0,.216,1.012,.216,'c4beae','aba698',36);
            b.box(x0,y0+1.12,z0,.258,.053,.258,'d1cabb','b2ad9e',36);
          }else{
            b.cyl(x0,y0+.25,z0,.064,.79,'aaa698',36,8,.058);
          }
        }
      }
    }
  }
}

const isWater=(x,z)=>inside(connectedLake,x,z)||inside(westChannel,x,z);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const terrainY=(x,z)=>inside(lakeside[1].p,x,z)?.32:.044;
function flat(b,p,y,color,mat){
 for(const ids of triangulate(p))b.face(ids.map(i=>[p[i][0],y,p[i][1]]),color,mat,[0,1,0]);
}
function strip(b,a,c,width,y,color,mat){
 const d=norm([c[0]-a[0],c[1]-a[1]]),x=-d[1]*width/2,z=d[0]*width/2;
 flat(b,[[a[0]+x,a[1]+z],[c[0]+x,c[1]+z],[c[0]-x,c[1]-z],[a[0]-x,a[1]-z]],y,color,mat);
}
function prepareRoundBalusters(){
 // A single smooth lathe mesh is instanced only on the railing beside the camera.
 // Heights relative to the deck. Low bulb, narrow neck and two turned collars.
 const profile=[[.111,.166],[.181,.166],[.19,.155],[.193,.129],[.207,.129],
    [.223,.146],[.262,.185],[.291,.198],[.316,.198],[.349,.187],[.401,.154],
    [.486,.126],[.584,.111],[.687,.107],[.702,.116],[.707,.142],[.718,.149],
    [.728,.142],[.736,.124],[.75,.124],[.756,.164],[.82,.164]];
 const sides=12,row=sides+1,vertices=[],indices=[];
 for(const [i,[height,diameter]] of profile.entries()){
   const before=profile[Math.max(0,i-1)],after=profile[Math.min(profile.length-1,i+1)];
   const tangent=.5*(after[1]-before[1])/(after[0]-before[0]);
   for(let j=0;j<=sides;j++){
     const angle=2*Math.PI*j/sides,x=Math.cos(angle),z=Math.sin(angle);
     vertices.push(x*diameter*.5,height,z*diameter*.5,...norm([x,-tangent,z]),j/sides*2.,height*3.1,0,43);
     if(i===profile.length-1||j===sides)continue;
     const a=i*row+j,b=a+1;
     indices.push(a,b+row,b,a,a+row,b+row);
   }
 }
 const vao=gl.createVertexArray(),positions=gl.createBuffer(),faces=gl.createBuffer();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,positions);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
 for(const [index,width,offset] of [[0,3,0],[1,3,12],[2,3,24],[3,1,36]]){
   gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,width,gl.FLOAT,false,40,offset);
 }
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
 roundBalusterMesh={vao,count:indices.length};
 roundBalusterBuffer=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,roundBalusterBuffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(bridgePostPositions),gl.STATIC_DRAW);
 gl.bindVertexArray(roundBalusterMesh.vao);
 gl.enableVertexAttribArray(4);gl.vertexAttribDivisor(4,1);
}
function drawBridgeRails(program,eye,pass='main',vp=null,extraPlanes=[]){
 const planes=vp?clipPlanes(vp).concat(extraPlanes):null;
 const useRound=pass==='main';
 for(const rail of bridgeRailGroups){
   // A group is retained if either the full rail or its analytic distant profile
   // might be visible. Bounds include .25 m padding for the close instanced lathe.
   if(planes&&rail.detail.bounds&&rail.distant.bounds&&
      !rangeVisible(rail.detail.bounds,planes)&&!rangeVisible(rail.distant.bounds,planes))continue;
   if(pass==='shadow'){
     meshDraw(program,rail.detail,zero);
     continue;
   }
   if(pass==='main')rail.near=Math.hypot(...sub(eye,rail.center))<(rail.near?19:17);
   if(pass!=='main'||!rail.near){
     meshDraw(program,rail.distant,zero);
     continue;
   }
   for(const edge of rail.edges){
     const relative=sub(eye,edge.start);
     const t=clamp(dot(relative,edge.axis)/edge.axisSquared,0,1);
     edge.close=useRound&&Math.hypot(...sub(relative,mul(edge.axis,t)))<(edge.close?5.4:4.5);
   }
   if(!rail.edges.some(edge=>edge.close)){
     meshDraw(program,rail.detail,zero);
     continue;
   }
   v3(program,'shift',zero);
   for(const edge of rail.edges){
     if(!edge.close){
       gl.bindVertexArray(rail.detail.vao);gl.drawArrays(gl.TRIANGLES,edge.first,edge.count);
       continue;
     }
     gl.bindVertexArray(roundBalusterMesh.vao);
     gl.bindBuffer(gl.ARRAY_BUFFER,roundBalusterBuffer);
     gl.vertexAttribPointer(4,3,gl.FLOAT,false,12,edge.positionFirst*12);
     gl.drawElementsInstanced(gl.TRIANGLES,roundBalusterMesh.count,gl.UNSIGNED_SHORT,0,edge.instances);
   }
 }
}
// Hand-traced on the SJTU Minhang overhead map. The affine fit is local to the lake.
function planPoint([u,v]){
  return [.609174*u-.027671*v-381.6105,.007390*u+.77417*v-333.0993];
}
const westDrive=[[355,415],[350,456],[357,507],[374,559],[398,602],[424,635],[456,665],[501,697],[554,719],[606,735],[658,744],[710,744],[764,738]];
const eastDrive=[[764,738],[808,720],[853,696],[895,664],[938,620],[972,563],[992,511],[1001,461],[1001,397],[990,346],[969,295],[935,252],[904,224]];
const lakeRoad=[[32,498],[189,458],[355,412],[486,369],[695,302],[915,238],[1161,164]];

// Rendering, terrain edges and vegetation all use the very same survey lines.
const roadTraces=[
 [[[348.5,448],...westDrive.slice(1)],6.8],[eastDrive,6.8],[lakeRoad,6.6],
 [[[263,202],[354,412]],6.2],
 [[[904,224],[863,183],[815,151],[737,118],[641,105],[559,109],[489,128],[380,167],[263,202]],6.2]
];
const shoreWalk=[[938,589],[949,539],[947,482],[942,409],[910,360],[868,312]].map(planPoint);
const roadSegments=roadTraces.flatMap(([trace,width])=>{
 const p=trace.map(planPoint);
 return p.slice(1).map((b,i)=>{
   const a=p[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
   return {a,dx:dx/length,dz:dz/length,length,half:width*.5};
 });
});
function roadClear(x,z,margin=.35){
 for(const {a,dx,dz,length,half} of roadSegments){
   const u=x-a[0],v=z-a[1],s=u*dx+v*dz;
   if(s>=-.48-margin&&s<=length+.48+margin&&Math.abs(v*dx-u*dz)<half+1.66+margin)return false;
 }
 return true;
}
function clearPlantSite(x,z,margin=.35){
 if(!roadClear(x,z,margin)||bridgePlantExclusion(x,z)||isWater(x,z))return false;
 for(let i=1;i<shoreWalk.length;i++){
   const a=shoreWalk[i-1],b=shoreWalk[i],dx=b[0]-a[0],dz=b[1]-a[1];
   const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
   if((x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2<(1.15+margin)**2)return false;
 }
 if((inside(lakeside[0].p,x,z)||(northWalk&&inside(northWalk,x,z)))&&!inside(lakeside[1].p,x,z))return false;
 if(inside(lakeside[2].p,x,z)&&!medianBeds.some(([a,b])=>(a-x)**2+(b-z)**2<1.05))return false;
 if(bridgeDecks.some(({p})=>{
   const {t,side}=bridgeCoordinates(p,x,z);
   return side>=-.05&&side<=1.05&&t>=-bridgeApproach&&t<=1+bridgeApproach;
 }))return false;
 const [u,v]=dockLocal(x,z);
 return u< -13-margin||u>22+margin||v>7+margin||v<apronBack(u)-margin;
}
const medianBeds=[],groundTransitionEdges=[];
function groundEdge(a,b){groundTransitionEdges.push([a.slice(),b.slice()]);}
function groundBoundary(p){for(let i=0;i<p.length;i++)groundEdge(p[i],p[(i+1)%p.length]);}
// Bake metric path contacts into the alpha channel of the existing terrain atlas.
// The original RGB weather fields are preserved; no additional terrain sampler.
async function bakeGroundTransitions(){
  const size=512,source=await textureImage(assetPack.scans[14]);
  const c=document.createElement('canvas');c.width=c.height=size;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,size,size);
  const pixels=ctx.getImageData(0,0,size,size);
  const m=document.createElement('canvas');m.width=m.height=size;
  const p=m.getContext('2d',{willReadFrequently:true});
  p.fillStyle='black';p.fillRect(0,0,size,size);
  p.setTransform(size/440,0,0,size/385,235*size/440,155*size/385);
  p.lineCap='round';p.lineJoin='round';
  p.beginPath();
  for(const [a,b] of groundTransitionEdges){p.moveTo(a[0],a[1]);p.lineTo(b[0],b[1]);}
  p.strokeStyle='rgb(65,65,65)';p.lineWidth=2.0;p.stroke();
  p.strokeStyle='rgb(205,205,205)';p.lineWidth=.85;p.stroke();
  const edges=p.getImageData(0,0,size,size).data;
  for(let i=0;i<pixels.data.length;i+=4)pixels.data[i+3]=edges[i];
  gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D_ARRAY,scans);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,14,size,size,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels.data);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
}
function buildPark(b){
  // Extend the coarse turf only into unwalled gaps between the walks and the loop.
  const lawns=[
    [...eastDrive,[944,266],[835,307],[786,350],[786,403],[770,449],[739,491],[702,519]],
    [[352,455],[353,500],[397,610],[514,698],[665,741],[743,740],[674,550],[605,542],[560,534],[480,477],[408,449]],
    [[351,402],[278,217],[548,119],[714,116],[837,169],[896,223]],
    [[294,387],[62,457],[38,488],[351,403],[316,339]]
  ];
  for(const p of lawns)flat(b,p.map(planPoint),.017,'657441',39);
  function road(trace,width){
    const line=trace.map(planPoint);
    for(let i=1;i<line.length;i++){
      const a=line[i-1],c=line[i],t=norm(sub(c,a)),n=[-t[1],t[0]];
      const start=add(a,mul(t,-.48)),end=add(c,mul(t,.48));
      for(const side of [-1,1]){
        const offset=mul(n,side*(width*.5+.82));
        strip(b,add(start,offset),add(end,offset),1.68,.26,'979892',44);
        const outer=mul(n,side*(width*.5+1.66));
        groundEdge(add(start,outer),add(end,outer));
      }
      // One asphalt surface, with metre coordinates for filtered paint.
      // Retain the same triangle order used by the irradiance charts.
      const half=width*.5,side=mul(n,half),length=Math.hypot(...sub(c,a));
      const corners=[add(start,side),add(end,side),sub(end,side),sub(start,side)];
      const uv=[[-.48,half],[length+.48,half],[length+.48,-half],[-.48,-half]];
      for(const ids of triangulate(corners)){
        const points=ids.map(j=>[corners[j][0],.26,corners[j][1]]);
        b.texturedTriangle(...points,ids.map(j=>[...uv[j],-half]),44,[0,1,0]);
      }
    }
  }
  for(const [trace,width] of roadTraces)road(trace,width);
  const walk=shoreWalk;
  for(let i=1;i<walk.length;i++){
    const a=walk[i-1],b0=walk[i],d=norm(sub(b0,a)),n=[-d[1],d[0]];
    strip(b,a,b0,2.3,.12,'895245',44);
    for(const side of [-1,1]){const off=mul(n,side*1.15);groundEdge(add(a,off),add(b0,off));}
  }
  // Twin walks, flanking planting pits and a series of low central hedges.
  const avenue=lakeside[2].p;
  const center=mul(add(avenue[0],avenue[1]),.5);
  const along=norm(sub(avenue[2],avenue[1])),across=[along[1],-along[0]];
  const point=(u,v)=>add(center,add(mul(along,v),mul(across,u)));
  for(const u of [-9.2,-2.25,2.25,9.2])strip(b,point(u,2),point(u,108),.24,.228,'747675',44);
  for(let i=0;i<10;i++){
    const v=3.3+i*10.85;
    strip(b,point(0,v),point(0,v+7.85),3.45,.251,'61574b',44);
    for(let j=0;j<4;j++){
      const [x,z]=point(0,v+1+j*1.86);
      medianBeds.push([x,z]);
      b.box(x,.25,z,1.5,.23,1.5,'283826','28321d',45);
    }
  }
  // Bands across the north walk and curb lines at the water.
  for(const [i,o] of lakeside.entries()){
    if(o.y!==.38)continue;
    const center=mul(o.p.reduce((v,p)=>add(v,p),[0,0]),.25);
    medianBeds.push(center);
  }
  for(const i of [2,4,6,8,10,12]){
    const a=lakeside[1].p[i],d=sub(lakeside[1].p[(i+1)%13],a);
    strip(b,a,add(a,d),.19,.327,'88857c',44);
  }
}
function addMappedVegetation(place){
  const at=(u,v,h,kind=0,w=1)=>{
    const [x,z]=planPoint([u,v]);
    if(!isWater(x,z))place(x,z,h*w,h,kind);
  };
  // Crowns visible on the open lawns, distinct from the dense fringe.
  for(const [x,y,h] of [[407,545,9],[424,524,8],[477,491,6],[484,508,6],[558,560,9],[570,573,7],[608,578,7],[645,574,9],[620,553,6],[564,628,8],[590,655,8],[516,638,11],[492,667,6],[719,518,8],[799,522,8],[808,535,9],[827,549,7],[784,629,10],[831,664,8],[840,617,8],[819,458,8],[866,460,9],[875,445,7],[806,389,7],[919,470,11]])
    at(x,y,h,0,1.06);
  const wooded=[
    [409,473,48,27,30],[425,584,33,44,22],[613,707,51,19,22],
    [866,375,42,51,31],[930,324,45,42,20],[964,471,20,61,14],
    [420,271,81,66,38],[579,168,102,45,44],[750,180,104,54,46],
    [183,418,68,19,20],[277,398,31,18,9],[984,622,23,47,14],[940,696,91,20,32]
  ];
  for(const [u,v,rx,ry,count] of wooded)for(let i=0;i<count;i++){
    const a=rand()*6.283,r=Math.sqrt(rand()),px=u+rx*r*Math.cos(a),py=v+ry*r*Math.sin(a);
    const [x,z]=planPoint([px,py]);
    if(distanceToBank(x,z)<3.4||!pathClear(x,z))continue;
    const h=7.4+rand()*6;
    at(px,py,h,rand()<.12?1:0,.79+.46*rand());
    if(i%4===0)at(px+3,py+2,2.5+rand()*1.5,2,1.6);
  }
  // Close the gaps at eye level with a distant treeline behind the park.
  for(let i=0;i<124;i++){
    const a=6.283*i/124,r=255+rand()*30,h=9+rand()*10;
    place(r*Math.cos(a),r*.84*Math.sin(a),h*1.34,h,0);
  }
  for(let j=0;j<46;j++){
    const [x,z]=lakeside[1].p[j%13],p=lakeside[1].p[(j+1)%13];
    const q=add(mul([x,z],.55),mul(p,.45));
    const pos=add(mul(q,.8),mul([-32,-35],.2));
    place(pos[0]+rand()*4,pos[1]+rand()*4,3.+rand()*3.6,2.3+rand()*1.6,2);
  }
  for(let i=0;i<75;i++){
    const x=-193+rand()*269,z=-92+.04*x-rand()*43;
    if(pathClear(x,z))place(x,z,6+rand()*8,3.6+rand()*5,2);
  }
  for(let i=0;i<medianBeds.length;i++){
    const [x,z]=medianBeds[i];
    if(z>194)continue;
    if(i>=40)place(x,z,4.1+rand()*2,5.3+rand()*2.4,rand()<.19?1:0);
    else{
      place(x,z,3.05,1.85+rand()*.50,2);
      place(x+.45,z+.55,2.25,1.45+rand()*.60,2);
    }
  }
  // Rows of plane trees follow the road. Keep the sight lines to the dock open.
  for(const trace of [westDrive.slice(1),eastDrive,lakeRoad]){
    const path=trace.map(planPoint);
    let next=3.2;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],delta=sub(path[i],a),len=Math.hypot(...delta),d=norm(delta);
      for(;next<len;next+=7.4+rand()*3.2){
        for(const side of [-1,1]){
          if(rand()<.11)continue;
          const [x,z]=add(add(a,mul(d,next)),mul([-d[1],d[0]],side*5.6));
          if(distanceToBank(x,z)<2.8||isWater(x,z))continue;
          if(trace===lakeRoad&&Math.abs(x+117)<23&&rand()<.58)continue;
          const h=5.9+rand()*3.8;
          place(x,z,h*(.58+.27*rand()),h,rand()<.24?1:0);
        }
      }
      next-=len;
    }
  }
}

function makeLake(){
 const sat=builder(), shore=builder(), modules=builder(), wet=builder();
 flat(sat,[[-775,-380],[775,-380],[775,380],[-775,380]],-.02,'80835b',24);
 flat(wet,connectedLake,waterLevel,'344741',9);
 buildWestChannel(shore,wet);
 for(const lake of lakePolys.slice(0,2)){
   const sign=Math.sign(signed(lake));
   const ends=lake===eastWater?[6,6+eastShore.length]:[westShore.length-1,westWater.length-1];
   let delta=lake.map((p,i)=>{
     const a=lake.at(i-1),q=lake[(i+1)%lake.length];
     const n=norm(add(norm([p[1]-a[1],a[0]-p[0]]),norm([q[1]-p[1],p[0]-q[0]])));
     return mul(n,sign);
   });
   for(let i=0;i<lake.length;i++){
     const j=(i+1)%lake.length;
     if(ends.includes(i))continue;
     const at=(k,d,h)=>[lake[k][0]+delta[k][0]*d,h,lake[k][1]+delta[k][1]*d];
     shore.face([at(i,8,.038),at(j,8,.038),at(j,.40,.041),at(i,.40,.041)],'777954',27,[0,1,0]);
     shore.face([at(i,.40,.25),at(j,.40,.25),at(j,.12,.25),at(i,.12,.25)],'989187',11,[0,1,0]);
   }
 }
 for(const o of lakeside){
   if(o.y>=.38)continue;
   if(o===lakeside[0]){
     buildPromenade(shore,o);
     continue;
   }
   flat(shore,o.p,o.y===.24?.32:o.y,o.c,o.y===.24?4:12);
   // Explicit paving/planting polygon boundaries, not a random weather field.
   groundBoundary(o.p);
 }
 const westLawn=[...westShore,[-12,103],[-24,141],[-75,169],[-145,165],[-205,137],[-219,63],[-192,24]];
 flat(shore,westLawn,.030,'757e55',39);
 const softLand=[[-173,-36],[-116,-61],[-51,-81],[14,-98],[86,-123],[99,-149],[-28,-136],[-131,-117],[-180,-82]];
 flat(shore,softLand,.028,'71805b',4);
 const bankLine=[[-168,-45],[-141,-52],[-110,-59],[-79,-70],[-48,-83],[-15,-96],[20,-108],[54,-119],[85,-135]];
 for(let j=0;j<bankLine.length-1;j++){
    const a=bankLine[j],b=bankLine[j+1],h0=.52+.72*Math.sin(j*.87)**2,h1=.52+.72*Math.sin((j+1)*.87)**2;
    const point=(p,offset,y)=>[p[0],y,p[1]-offset];
    const near=[point(a,0,.038),point(b,0,.038),point(b,11,h1),point(a,11,h0)];
    const far=[point(a,11,h0),point(b,11,h1),point(b,26,.041),point(a,26,.041)];
    shore.face(near.slice().reverse(),'67714b',27,[0,1,0]);
    shore.face(far.slice().reverse(),'67714b',27,[0,1,0]);
 }
 buildWaterfront(shore,modules);buildPark(shore);makeCampus(shore);
 return [sat.finish(),shore.finish(true,true,false,true),modules.finish(true,false),wet.finish(false,false,true)];
}
const campus=[{"p":[[-365.12,-27.79],[-355.35,-31.38],[-352.47,-32.09],[-351.15,-32.56],[-343.76,-11.7],[-341.97,-12.33],[-278.76,-36.39],[-286.48,-56.16],[-298.29,-51.52],[-318.6,-44.32],[-336.65,-37.92],[-342.42,-54.95],[-370.34,-44.51],[-366.81,-33.94]],"h":18.0,"family":"admin"},{"p":[[-298.72,-103.15],[-296.86,-98.24],[-294.91,-93.43],[-289.96,-79.98],[-277.83,-84.56],[-279.17,-88.11],[-236.77,-104.13],[-235.51,-100.81],[-224.1,-105.12],[-232.77,-128.06],[-258.42,-118.24],[-260.65,-122.25],[-267.78,-121.36],[-272.24,-116.91],[-270.45,-113.35]],"h":18.0,"family":"admin"},{"p":[[-220.4,54.25],[-222.41,50.55],[-227.64,52.29],[-279.02,71.83],[-332.56,92.48],[-331.19,98.27],[-333.17,101.28],[-331.63,104.55],[-328.7,105.89],[-326.84,108.52],[-326.0,111.42],[-316.54,107.8],[-271.36,90.5],[-218.97,70.44],[-223.07,64.25],[-216.76,61.83],[-218.3,58.61]],"h":21.6,"family":"electric"},{"p":[[-313.56,143.58],[-311.59,147.62],[-312.64,149.94],[-312.85,154.15],[-310.96,155.84],[-308.22,156.89],[-305.69,160.47],[-301.79,159.12],[-298.74,157.99],[-295.43,156.67],[-253.64,138.51],[-255.62,133.99],[-252.05,132.11],[-248.19,130.77],[-247.16,133.15],[-209.46,116.7],[-212.34,110.11],[-206.5,107.98],[-210.59,94.41],[-255.96,115.79],[-257.92,120.4],[-260.6,121.28],[-263.34,119.17]],"h":21.6,"family":"electric"},{"p":[[-176.66,171.91],[-182.91,178.86],[-202.82,207.06],[-215.56,225.11],[-210.75,227.43],[-201.31,226.05],[-193.69,215.92],[-167.64,181.28],[-169.38,174.34]],"h":21.6,"family":"electric"},{"p":[[-321.61,110.56],[-319.83,115.93],[-321.23,117.34],[-318.54,124.24],[-315.72,131.02],[-314.19,132.05],[-312.27,137.42],[-308.31,135.75],[-309.08,133.72],[-307.16,133.33],[-307.66,130.64],[-299.36,126.55],[-299.36,121.82],[-301.15,117.6],[-302.93,113.5],[-305.62,111.71],[-314.06,114.01],[-316.54,107.8]],"h":16.2,"family":"electric"},{"p":[[-300.58,161.36],[-298.53,167.53],[-298.11,169.43],[-297.47,172.38],[-296.0,175.96],[-292.83,181.65],[-289.04,185.02],[-284.2,182.71],[-286.52,179.33],[-285.04,177.86],[-276.61,173.43],[-278.5,166.48],[-282.3,159.53],[-291.78,164.16],[-295.11,158.84]],"h":16.2,"family":"electric"},{"p":[[380.29,75.74],[380.18,83.03],[377.89,96.21],[371.39,109.17],[362.89,119.08],[351.62,124.1],[339.05,128.13],[330.2,127.91],[329.19,143.48],[343.86,143.76],[357.06,140.77],[370.54,135.09],[385.77,123.12],[393.31,108.66],[396.69,95.17],[396.61,82.5],[396.66,70.98]],"h":20,"family":"mech"},{"p":[[336.04,123.4],[339.78,123.1],[339.72,119.79],[343.29,119.43],[345.79,109.62],[349.72,102.12],[361.32,109.08],[365.06,104.44],[354.72,97.13],[359.89,91.42],[357.39,85.88],[353.45,77.47],[345.79,85.7],[347.04,87.32],[337.77,98.73],[335.44,98.02],[332.24,107.48],[329.92,117.64],[336.34,119.08]],"h":25,"family":"mech"},{"p":[[345.26,65.08],[353.45,77.47],[357.39,85.88],[364.48,81.12],[380.29,75.74],[396.66,70.98],[389.9,50.34],[373.22,52.02],[369.03,56.93],[364.38,55.7],[348.45,61.11]],"h":46.8,"family":"mech"},{"p":[[247.75,116.68],[238.83,113.0],[235.26,121.01],[225.78,142.17],[229.37,143.96],[227.71,147.91],[223.48,146.52],[218.17,144.76],[206.95,166.6],[244.36,184.21],[251.01,177.11],[261.22,173.63],[265.95,171.84],[267.23,175.43],[274.78,172.66],[281.12,170.32],[321.77,154.9],[314.08,137.68],[305.61,136.02],[305.36,132.96],[300.75,133.97],[302.03,137.56],[275.16,146.77],[264.16,149.58],[252.14,145.75],[263.67,119.2],[269.71,122.53],[271.22,119.2],[273.04,114.97],[280.59,118.9],[293.28,91.7],[262.99,78.64],[260.95,84.12],[252.32,80.08],[248.45,89.61],[256.89,93.17]],"h":21.6,"family":"electric"},{"p":[[257.37,-110.86],[287.2,-122.14],[292.12,-111.06],[238.1,-92.58],[244.67,-71.85],[328.0,-102.05],[312.52,-142.53],[301.92,-139.17],[300.53,-144.47],[251.96,-125.56]],"h":18.0,"family":"electric"},{"p":[[247.5,-48.9],[251.86,-37.0],[304.9,-56.43],[315.33,-27.95],[263.47,-8.96],[268.34,4.34],[310.97,-11.27],[313.89,-3.28],[357.32,-19.54],[331.16,-90.45],[297.36,-77.13],[299.34,-67.88]],"h":21.6,"family":"electric"},{"p":[[107.69,-393.28],[85.55,-336.89],[97.02,-332.38],[99.67,-339.15],[108.81,-335.57],[128.29,-385.18]],"h":16.2,"family":"electric"},{"p":[[117.65,-317.2],[89.17,-254.5],[97.17,-250.86],[109.1,-245.18],[134.71,-299.01],[138.64,-307.66]],"h":16.2,"family":"electric"},{"p":[[133.04,-242.96],[157.66,-224.2],[160.08,-227.37],[198.17,-274.67],[194.78,-277.41],[196.33,-282.07],[179.87,-294.02],[177.6,-290.9],[172.24,-294.8],[165.95,-286.16]],"h":16.2,"family":"electric"},{"p":[[188.56,-215.58],[183.28,-208.75],[176.76,-207.2],[172.41,-202.85],[175.82,-188.55],[181.73,-185.76],[186.38,-186.38],[189.81,-190.11],[247.93,-211.2],[238.28,-237.83],[225.95,-233.35],[219.7,-250.59],[203.58,-244.75],[207.45,-234.09],[184.83,-225.88]],"h":16.2,"family":"electric"},{"p":[[-220.4,54.25],[-218.3,58.61],[-216.76,61.83],[-215.89,63.62],[-212.76,76.8],[-211.72,90.69],[-210.59,94.41],[-206.5,107.98],[-197.14,138.94],[-194.69,145.72],[-193.34,149.48],[-183.61,176.42],[-176.66,171.91],[-165.56,171.22],[-173.19,167.4],[-178.06,152.13],[-182.22,142.05],[-187.77,131.65],[-194.02,119.85],[-197.84,105.61],[-199.58,91.38],[-200.62,74.03],[-210.34,47.99]],"h":16.2,"family":"gallery"},{"p":[[-94.13,257.69],[-80.81,241.08],[-109.25,229.49],[-118.1,222.12],[-128.84,209.69],[-138.55,202.31],[-153.29,191.57],[-156.45,193.25],[-159.41,189.45],[-164.25,187.77],[-167.41,190.3],[-167.83,193.25],[-165.72,198.3],[-163.19,197.89],[-165.77,202.25],[-150.35,218.96],[-152.45,222.32],[-148.03,225.7],[-141.91,220.64],[-136.86,224.86],[-137.7,226.54],[-133.06,229.49],[-138.34,234.97],[-132.22,240.66],[-130.11,237.3],[-102.51,256.89]],"h":18.0,"family":"electric"},{"p":[[-226.25,177.58],[-210.33,168.79],[-192.84,159.31],[-197.06,151.73],[-193.34,149.48],[-196.0,145.62],[-199.17,148.78],[-199.8,147.09],[-203.58,140.56],[-211.39,144.98],[-236.69,159.85],[-239.62,161.42],[-238.99,163.95],[-243.2,167.53],[-246.16,166.27],[-288.51,190.71],[-289.14,192.39],[-294.19,195.34],[-292.09,198.93],[-293.57,200.62],[-293.15,204.83],[-289.98,206.72],[-287.27,206.82],[-284.29,211.36],[-278.61,208.41],[-275.23,206.45],[-271.21,204.12],[-236.04,183.75],[-235.62,179.33],[-230.98,177.01],[-229.72,179.55]],"h":21.6,"family":"electric"},{"p":[[-275.23,206.45],[-271.76,212.63],[-260.6,233.28],[-252.17,225.91],[-246.69,217.26],[-250.48,211.36],[-253.01,207.15],[-254.9,203.78],[-267.97,210.74],[-271.21,204.12]],"h":16.2,"family":"electric"}];
const campusImage="assets/campus-data/2185-1.webp";
async function uploadCampus(){
 const image=await textureImage(campusImage);
 const texture=gl.createTexture();
 gl.activeTexture(gl.TEXTURE15);gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
}
function makeCampus(b){
 for(const [id,o] of campus.entries()){
   const p=signed(o.p)<0?o.p.slice().reverse():o.p;
   const roof=p.map(([x,z])=>[x,o.h,z]);
   const base=o.family==='electric'?0:o.family==='gallery'?2:o.family==='admin'?1:3;
   for(const indices of triangulate(p)){
     const points=indices.slice().reverse().map(i=>roof[i]);
     b.texturedTriangle(...points,points.map(([x,y,z])=>[x/19,z/19,4+id%2]),30);
   }
   for(let i=0;i<p.length;i++){
     const a=p[i],c=p[(i+1)%p.length];
     const span=Math.hypot(c[0]-a[0],c[1]-a[1]);
     const tile=o.family==='mech'&&span<10?1:base;
     const [x,z]=a,[xx,zz]=c;
     if(span>2.4&&id!==0){
       const outward=norm([zz-z,0,x-xx]);
       const lip=(point,h,offset)=>add([point[0],h,point[1]],mul(outward,offset));
       function band(y,h,depth,color){
         const top=[lip(a,y+h,0),lip(c,y+h,0),lip(c,y+h,depth),lip(a,y+h,depth)];
         b.face(top,color,36,[0,1,0]);
         b.face([lip(a,y,depth),lip(c,y,depth),top[2],top[3]],color,36,outward);
       }
       band(o.h-.28,.48,.31,'b3aea1');
       if(base===2||span>18)for(let j=1;j<Math.round(o.h/3.5);j++)
          band(o.h*j/Math.round(o.h/3.5)-.12,.18,.21,'b9b4a8');
     }
     const u0=(id*7+i*19)%7*.25,u=u0+Math.max(.25,Math.round(span/3.35)*.25),v=Math.round(o.h/3.5)*.25;
     const p0=[x,.04,z],p1=[xx,.04,zz],p2=roof[(i+1)%p.length],p3=roof[i];
     b.texturedTriangle(p0,p2,p1,[[u0,v,tile],[u,0,tile],[u,v,tile]],id===0?37:30);
     b.texturedTriangle(p0,p3,p2,[[u0,v,tile],[u0,0,tile],[u,0,tile]],id===0?37:30);
   }
 }

 // The clock tower occupies the west end of the surveyed administration block.
 const origin=[-360.1,-42.0],axis=[.936,-.353],normal=[.353,.936];
 const pt=(u,v,h)=>[origin[0]+axis[0]*u+normal[0]*v,h,origin[1]+axis[1]*u+normal[1]*v];
 function hip(u0,u1,v0,v1,y,peak,cut,tones){
   const e=[pt(u0,v0,y),pt(u1,v0,y),pt(u1,v1,y),pt(u0,v1,y)];
   const a=pt(u0+cut,(v0+v1)*.5,peak),c=pt(u1-cut,(v0+v1)*.5,peak);
   b.face([e[0],a,c,e[1]],tones[0],36);b.face([e[1],c,e[2]],tones[1],36);
   b.face([e[2],c,a,e[3]],tones[0],36);b.face([e[3],a,e[0]],tones[1],36);
 }
 function ring(radius,y){return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>pt(u*radius,v*radius,y));}
 function band(width,y,height,hex){
   const lower=ring(width,y),upper=ring(width,y+height);
   for(let i=0;i<4;i++){const j=(i+1)%4;b.face([lower[i],upper[i],upper[j],lower[j]],hex,36);}
 }
 hip(5.0,73.85,12.83,34.05,18.01,21.95,8,['875954','92645e']);
 hip(-8.70,20.39,-5.80,11.86,18.02,20.70,6.1,['875954','92645e']);
 band(4.45,12,22.28,'a26b61');
 band(4.63,29.0,.39,'bbab9b');
 band(4.65,33.36,.62,'b9a293');
 band(4.90,34.16,.55,'b5a299');
 hip(-5.1,5.1,-5.1,5.1,34.71,39.32,5.1,['8b5049','a86558']);
 // Clock faces, rims and hands are part of the static facade mesh.
 for(let face=0;face<4;face++){
    const h=31.38,r=1.18;
    const dial=(x,y,d)=>face===0?pt(x,-d,h+y):face===1?pt(d,x,h+y):face===2?pt(-x,d,h+y):pt(-d,-x,h+y);
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8,c=(j+1)*Math.PI/8,ax=Math.cos(a),ay=Math.sin(a),cx=Math.cos(c),cy=Math.sin(c);
      b.face([dial(0,0,4.48),dial(cx*r,cy*r,4.48),dial(ax*r,ay*r,4.48)],'e8dfc2',36);
      b.face([dial(ax*r,ay*r,4.50),dial(ax*1.29,ay*1.29,4.50),dial(cx*1.29,cy*1.29,4.50),dial(cx*r,cy*r,4.50)],'73594b',36);
    }
    b.face([dial(-.33,.37,4.53),dial(-.27,.42,4.53),dial(.57,-.34,4.53),dial(.51,-.39,4.53)],'503c31',36);
 }
}

const TREE_LOCATIONS=[];
function distanceToBank(x,z){
 let dist=1000;
 for(const p of lakePolys.slice(0,2))for(let i=0;i<p.length;i++){
   const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1];
   const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
   dist=Math.min(dist,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));
 }
 return dist;
}
function bridgePlantExclusion(x,z){
 return channelClear(x,z,3.4)||westCrossings.some(([cx,cz,half])=>Math.abs(x-cx)<half+4.4&&Math.abs(z-cz)<29)
   ||(x>-135&&x< -89&&Math.abs(z+19)<12);
}
function pathClear(x,z){return clearPlantSite(x,z)&&!inside(lakeside[2].p,x,z);}
function plantAt(x,z,s){
 const row=[x,z,s,rand()*6.283,.84+.25*rand(),.79+.30*rand()];
 if(clearPlantSite(x,z,.28+.21*s))TREE_LOCATIONS.push(row);
}
function placeVegetation(){
 seed=411;
 const masses=[[-152,25,11,7,11],[-132,31,14,7,14],[-117,40,11,5,12],[-118,52,11,5,10],[64,59,9,7,11],[87,35,14,8,14],[100,7,15,8,12],[111,-51,11,8,11],[145,-88,11,7,11],[-85,-47,12,9,12],[-99,-43,16,8,14],[-68,-49,18,10,14],[-57,-61,14,12,14],[-114,-40,17,9,14],[-20,-77,21,8,16],[11,-93,22,10,13],[-136,-38,13,7,10],[-153,-31,10,8,8],[36,-76,12,9,10],[-35,-71,12,14,11]];
 for(const [cx,cz,rx,rz,n] of masses)for(let i=0;i<n;i++){
   const x=cx+(rand()+rand()-1)*rx,z=cz+(rand()+rand()-1)*rz;
   if(pathClear(x,z)&&distanceToBank(x,z)>5.0&&!(z< -30&&x> -155&&x<20&&i%3!==0))plantAt(x,z,.91+rand()*.88);
 }
 // Larger crowns follow the west lawn edge; leave the lawn centre and approaches clear.
 for(const [x,z,size] of [[-151,24,1.64],[-138,30,2.15],[-126,29,1.82],[-108,46,2.29],
   [-101,57,2.22],[-93,61,1.72],[-82,65,2.38],[-75,75,2.0],[-62,83,1.41],[-47,92,1.55],
   [-152,61,2.2],[-149,81,2.0],[-116,85,1.30],[-98,107,1.53],[-74,116,1.7],
   [-42,113,1.28],[-163,98,1.78],[-186,62,2.15],[-161,114,1.70],[-129,135,1.66],
   [-71,122,2.24],[-48,130,1.75],[-32,144,1.82],[-76,146,1.81],[-100,153,2.20]]){
   if(pathClear(x,z)&&distanceToBank(x,z)>4.)plantAt(x,z,size);
 }
 const island=lakeside[1].p;
 for(let i=0;i<32;i++){
   const x=-90+rand()*118,z=-22-rand()*62;
   if(inside(island,x,z))plantAt(x,z,.40+rand()*.38);
 }
 // Low, widely spaced saplings seen from the twin bridges. The west bend
 // keeps the broad crowns, and the central lawn remains unobstructed.
 for(const [x,z,scale] of [[-86,60,.88],[-69,72,.67],[-54,79,.78],[-41,82,.68],
   [-33,86,.94],[-24,86,.71],[74,24,.83],[82,-9,.76],[90,-38,.96]]){
   if(pathClear(x,z)&&distanceToBank(x,z)>2.6)plantAt(x,z,scale);
 }
}
function grassLocations(){
 // Mown lawn. Leave the open strips clear and grow irregular clumps beside
 // the shaded tree bases, using the existing grass VAO and cell culling.
 const rows=[];seed=3544;
 for(const [cx,cz,scale] of TREE_LOCATIONS){
   if(distanceToBank(cx,cz)>18||scale<.8)continue;
   const phi=rand()*6.283,count=4+Math.floor(rand()*6);
   for(let i=0;i<count;i++){
     const a=phi+(rand()-.5)*3.7,r=.23*scale+.85*rand();
     const x=cx+r*Math.cos(a),z=cz+r*Math.sin(a);
     if(!pathClear(x,z)||distanceToBank(x,z)<1.4)continue;
     rows.push([x,z,.45+.46*rand(),rand()*6.283,.51+.34*rand(),.88+.32*rand()]);
   }
 }
 return rows;
}
const shorelineDepth="assets/bank-profile/2308-1.png";
async function makeProfile(){
 const width=512,data=new Uint8Array(width*4);
 for(let i=0;i<width;i++){
   const x=-182+362*(i+.5)/width,hits=[];
   for(const p of lakePolys.slice(0,2))for(let j=0;j<p.length;j++){
     const a=p[j],b=p[(j+1)%p.length];
     if((a[0]>x)!==(b[0]>x))hits.push(a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]));
   }
   const lo=hits.length?Math.min(...hits):-30,hi=hits.length?Math.max(...hits):60;
   data.set([Math.round((lo+140)/240*255),Math.round((hi+140)/240*255),0,255],i*4);
 }
 const image=await textureImage(shorelineDepth);
 const t=createMap(width,image.height+1,gl.LINEAR);
 gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
 gl.texSubImage2D(gl.TEXTURE_2D,0,0,1,gl.RGBA,gl.UNSIGNED_BYTE,image);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,t);
 return t;
}
// Stable, fixed lighting for the roaming application.
const lightingControls={restored:true,fill:noon?.35:.93,ao:true,shadow:true};
const bakedStoneLighting="assets/lighting-data/2351-1.deflate";
// Receiver-height-aware sky visibility integrated from 33 precomputed directions.
const skyVisibilityData="assets/lighting-data/2353-2.deflate";
let bakedStonePixels,skyVisibilityPixels;
function bakeAmbient(){
 const width=400,height=260,x0=-208,z0=-142;
 const values=new Float32Array(width*height).fill(1);
 function stamp(x,z,rx,rz,strength){
   for(let j=Math.max(0,Math.floor(z-z0-3*rz));j<Math.min(height,Math.ceil(z-z0+3*rz));j++){
     for(let i=Math.max(0,Math.floor(x-x0-3*rx));i<Math.min(width,Math.ceil(x-x0+3*rx));i++){
       const dx=(i+x0+.5-x)/rx,dz=(j+z0+.5-z)/rz;
       values[j*width+i]*=1-strength*Math.exp(-.5*(dx*dx+dz*dz));
     }
   }
 }
 for(const [x,z,scale] of TREE_LOCATIONS){
   stamp(x,z,scale*1.68,scale*1.68,.22);
   stamp(x,z,.60*scale,.60*scale,.19);
 }
 for(const o of campus)for(let i=0;i<o.p.length;i++){
   const a=o.p[i],b=o.p[(i+1)%o.p.length],count=Math.max(1,Math.ceil(Math.hypot(...sub(a,b))/4));
   for(let j=0;j<count;j++){const p=add(a,mul(sub(b,a),j/count));stamp(p[0],p[1],2.25,2.25,.15);}
 }
 for(const [u0,u1,v0,v1] of deckRuns)for(let u=u0+.4;u<u1;u+=.9){
   const [x,z]=dockWorld(u,v0+.16);stamp(x,z,.79,.76,.20);
 }
 for(const lake of lakePolys.slice(0,2)){
   const bridgeEdge=lake===eastWater?6:westShore.length-1;
   for(let i=0;i<lake.length;i++){
     if(i===bridgeEdge)continue;
     const a=lake[i],b=lake[(i+1)%lake.length],m=Math.ceil(Math.hypot(...sub(a,b))/2);
     for(let j=0;j<m;j++){const p=add(a,mul(sub(b,a),j/m));stamp(p[0],p[1],.81,.81,.19);}
   }
 }
 const data=Uint8Array.from(values,x=>Math.round(clamp(x,.44,1)*255));
 const t=gl.createTexture();gl.activeTexture(gl.TEXTURE11);gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,1536,768,0,gl.RG,gl.UNSIGNED_BYTE,bakedStonePixels);
 const ao=new Uint8Array(data.length*2);
 for(let i=0;i<data.length;i++){
   ao[i*2]=data[i];
   ao[i*2+1]=skyVisibilityPixels[i];
 }
 gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,height,gl.RG,gl.UNSIGNED_BYTE,ao);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 return t;
}
function bakeDepth(sun,vp,width,height,near){
 return bakeMap(width,height,gl.NEAREST,[1,1,0,1],()=>{
   gl.useProgram(depthProgram);f1(depthProgram,'tideOffset',tideOffset);m4(depthProgram,'vp',vp);i1(depthProgram,'plantMaps',9);i1(depthProgram,'canopyAtlas',12);i1(depthProgram,'bankAtlas',14);
   drawShore(depthProgram);drawBridgeRails(depthProgram,zero,'shadow');
   if(near)meshDraw(depthProgram,floatMesh,zero);
   gl.useProgram(plantDepthProgram);m4(plantDepthProgram,'vp',vp);i1(plantDepthProgram,'plantMaps',9);i1(plantDepthProgram,'bankAtlas',14);
   i1(plantDepthProgram,'canopyAtlas',12);v3(plantDepthProgram,'eye',mul(sun,800));
   drawPlants(plantDepthProgram,false);
 },gl.RG8);
}
// Bake only the selected production lighting; historical presets remain in Git.
function bakeLake(ambient=bakeAmbient()){
 const blank=createMap(1,1,gl.LINEAR);
 chooseTrees([0,200,0]);
 const settings=lightingControls,sun=photographicSun(true);
 const base=[-5,0,-12],focus=[-57,0,18];
 const wide=mm(ortho(-220,220,-170,170,1,450),look(add(base,mul(sun,215)),base));
 const close=mm((noon?ortho(-136,136,-78,78,30,288):ortho(-136,136,-43,46,12,311)),look(add(focus,mul(sun,160)),focus));
 const wideDepth=bakeDepth(sun,wide,1536,1536,false);
 const localDepth=bakeDepth(sun,close,2560,1536,true);
 const light={world:wide,ship:close,textures:[wideDepth,localDepth,ambient,blank,blank]};
 bindLighting(light);
 const bakeState={...light,settings,directional:true},textures=[];
 for(const side of [-1,1]){
   const eye=[-1,0,-side*162],target=[-1,0,0];
   const vp=mm(ortho(-181,181,-.6,19,.2,330),look(eye,target));
   textures.push(bakeMap(1024,128,gl.LINEAR_MIPMAP_LINEAR,[0,0,0,0],()=>{
     sceneUniforms(solidProgram,vp,eye,sun,[10000,0,10000],1,bakeState);drawShore(solidProgram);drawBridgeRails(solidProgram,eye,'reflection');
     sceneUniforms(vegetationProgram,vp,eye,sun,[10000,0,10000],1,bakeState);drawPlants(vegetationProgram,false);
   }));
 }
 light.textures.splice(3,2,...textures);
 light.directionalShore=textures;
 gl.deleteTexture(blank);
 return light;
}
async function loadSatellite(){
 const radius=6378137,lat=31.02856*Math.PI/180,lon=121.439255*Math.PI/180,k=Math.cos(lat);
 const x0=radius*lon,z0=radius*Math.log(Math.tan(Math.PI/4+lat/2)),world=Math.PI*radius;
 const left=x0-775/k,top=z0+380/k,width=1550/k,height=760/k;
 const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=1004;
 const ctx=canvas.getContext('2d');
 function apply(){
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,satellite);
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.generateMipmap(gl.TEXTURE_2D);
 }
 async function tilesAt(level){
   const tile=2*world/2**level;
   const jobs=[];
   for(let x=Math.floor((left+world)/tile);x<=Math.floor((left+width+world)/tile);x++){
     for(let y=Math.floor((world-top)/tile);y<=Math.floor((world-top+height)/tile);y++){
       jobs.push(new Promise(resolve=>{
         const im=new Image();
         const done=value=>{clearTimeout(timer);im.onload=im.onerror=null;resolve(value);};
         const timer=setTimeout(()=>done(null),level===14?7000:5500);
         im.crossOrigin='anonymous';im.onerror=()=>done(null);im.onload=()=>done({im,x,y});
         im.src='https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'+level+'/'+y+'/'+x;
       }));
     }
   }
   let count=0;
   for(const result of await Promise.all(jobs)){
      if(!result)continue;
      const {im,x,y}=result;
      ctx.drawImage(im,(x*tile-world-left)/width*canvas.width,(top-world+y*tile)/height*canvas.height,
          tile/width*canvas.width+.45,tile/height*canvas.height+.45);
      count++;
   }
   if(count){apply();setMapSatellite(canvas);resetExposure();}
   return {count,total:jobs.length};
 }
 const distant=await tilesAt(14);
 const overview=await tilesAt(16);
 const detail=await tilesAt(18);
 if(distant.count||overview.count||detail.count){
   $('status').textContent=detail.count===detail.total?'湖区局部建模 · 外围卫星影像':
      (overview.count===overview.total||distant.count===distant.total)?'外围卫星影像 · 局部使用低分辨率':
      '外围卫星影像 · 部分瓦片不可用';
 }
 return distant.count+overview.count+detail.count;
}
// Static geometry-derived collision index. Coordinates are metres; y is up.
const collisionCells=new Map(),collisionCellSize=3,collisionRadius=.25,stepHeight=.32;
const floorMaterials=new Set([4,11,12,25,26,27,30,31,34,39,42,44,45,47,48,49,52,54,55]);
const nonSolidMaterials=new Set([8,9,21,23,24,38,46,53]);
function cellKey(x,z){return Math.floor(x/collisionCellSize)+','+Math.floor(z/collisionCellSize);}
function registerCollider(item,x0,x1,z0,z1){
 for(let i=Math.floor(x0/collisionCellSize);i<=Math.floor(x1/collisionCellSize);i++)
 for(let j=Math.floor(z0/collisionCellSize);j<=Math.floor(z1/collisionCellSize);j++){
  const key=i+','+j;let cell=collisionCells.get(key);
  if(!cell)collisionCells.set(key,cell={floors:[],walls:[]});
  cell[item.floor?'floors':'walls'].push(item);
 }
}
function registerCollisionTriangles(vertices){
 for(let i=0;i+29<vertices.length;i+=30){
  const m=vertices[i+9];if(nonSolidMaterials.has(m))continue;
  const a=vertices.slice(i,i+3),b=vertices.slice(i+10,i+13),c=vertices.slice(i+20,i+23);
  const n=cross(sub(b,a),sub(c,a)),len=Math.hypot(...n);if(len<1e-9)continue;
  const lo=Math.min(a[1],b[1],c[1]),hi=Math.max(a[1],b[1],c[1]);
  const x0=Math.min(a[0],b[0],c[0]),x1=Math.max(a[0],b[0],c[0]),z0=Math.min(a[2],b[2],c[2]),z1=Math.max(a[2],b[2],c[2]);
  if(Math.abs(n[1])/len>.64){
   registerCollider({floor:true,walkable:floorMaterials.has(m),a,b,c,lo,hi,m,den:(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])},x0,x1,z0,z1);
  }else if(Math.abs(n[1])/len<=.64&&hi-lo>.055){
   registerCollider({floor:false,a,b,c,lo,hi},x0-.3,x1+.3,z0-.3,z1+.3);
  }
 }
}
function registerWall(a,b,lo,hi,r=0){
 const c=b;
 registerCollider({floor:false,a,b,c,lo,hi,r},Math.min(a[0],b[0])-.3-r,Math.max(a[0],b[0])+.3+r,Math.min(a[2],b[2])-.3-r,Math.max(a[2],b[2])+.3+r);
}
function prepareCollisionWorld(){
 // Continuous railing colliders are independent of visual LOD.
 for(const g of bridgeRailGroups)for(const edge of g.edges){
  const a=edge.start,b=add(a,edge.axis);
  registerWall(a,b,Math.min(a[1],b[1])-.49,Math.max(a[1],b[1])+.56);
 }
 for(const [x,z,s] of TREE_LOCATIONS){const y=terrainY(x,z);registerWall([x,y,z],[x,y,z],y,y+Math.max(2,2*s),.15*s);}
 for(let u=-10;u<=21;u+=2){if(Math.abs(u)<4.2)continue;const {wall,top}=quayProfile(u),[x,z]=dockWorld(u,wall-.605);registerWall([x,top,z],[x,top,z],top,top+.47,.215);}
}
function triangleHeight(t,x,z){
 if(Math.abs(t.den)<1e-10)return null;
 const {a,b,c,den}=t;
 const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/den;
 const v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/den;
 if(u<-.00001||v<-.00001||u+v>1.00001)return null;
 return u*a[1]+v*b[1]+(1-u-v)*c[1];
}
function groundAt(x,z,maxY=Infinity){
 if(Math.abs(x)>774||Math.abs(z)>379)return null;
 const wet=isWater(x,z),[u,v]=dockLocal(x,z);
 let best=!wet&&maxY>=-.02?-.02:null;
 // The analytic berth is both the collider and the floor. The individual
 // shells sit below it and never need to enter the walking collision grid.
 if(onFloat(u,v)&&dockTop+tideOffset<=maxY)best=dockTop+tideOffset;
 for(const t of collisionCells.get(cellKey(x,z))?.floors||[]){
  if(!t.walkable||t.lo>maxY)continue;
  const y=triangleHeight(t,x,z);
  if(y===null||y>maxY+.0001)continue;
  // Reject below-water terrain, but preserve elevated bridge, quay and float surfaces.
  if(wet&&([4,27,39].includes(t.m)||y<=waterLevel+.035))continue;
  if(best===null||y>best)best=y;
 }
 return best;
}
function segmentDistance2(x,z,a,b){
 const dx=b[0]-a[0],dz=b[2]-a[2],d=dx*dx+dz*dz;
 const t=d?clamp(((x-a[0])*dx+(z-a[2])*dz)/d,0,1):0;
 return (x-a[0]-dx*t)**2+(z-a[2]-dz*t)**2;
}
function wallDistance2(w,x,z){return Math.min(segmentDistance2(x,z,w.a,w.b),segmentDistance2(x,z,w.b,w.c),segmentDistance2(x,z,w.c,w.a));}
function blockedAt(x,y,z,height,old=null){
 // Building footprints keep map teleports out of solid interiors; roof landings remain valid.
 for(const o of campus)if(y<o.h-.04&&y+height>.05&&inside(o.p,x,z)){
  if(!old||!inside(o.p,old[0],old[2]))return true;
 }
 const cell=collisionCells.get(cellKey(x,z));if(!cell)return false;
 for(const w of cell.walls){
  if(w.hi<=y+.025||w.lo>=y+height-.04)continue;
  const r=collisionRadius+(w.r||0),d=wallDistance2(w,x,z);
  if(d>=r*r)continue;
  // A player already overlapping a proxy may move out, but not deeper into it.
  if(old&&d>wallDistance2(w,old[0],old[2])+1e-8)continue;
  return true;
 }
 return false;
}
function ceilingAt(x,z,from,to){
 let hit=Infinity;
 for(const t of collisionCells.get(cellKey(x,z))?.floors||[]){
  const h=triangleHeight(t,x,z);
  if(h!==null&&h>from+.015&&h<to)hit=Math.min(hit,h);
 }
 return hit;
}
// Minecraft-style controller. Physical feet, visual eye and input are separate.
const keys=new Set(),physicsStep=1/120,defaultFov=52*Math.PI/180;
let start=0,mapTiles=0,heading=0,angle=0,fov=defaultFov,eye=[0,1.58,0],flying=false;
let feet=[0,0,0],previousFeet=feet.slice(),vy=0,grounded=false,velocity=[0,0],runMode=false,sprinting=false;
let jumpRequested=false,lastSpace=-Infinity,lastW=-Infinity,tapSprint=false,physicsRemainder=0;
let stride=0,bobAmount=0,eyeHeight=1.58,landingDip=0,screen=null,hudHidden=false,shotRequested=false;
const settings={sensitivity:1,fov:52,bob:true,flightSpeed:10,quality:1};
try{const saved=JSON.parse(localStorage.getItem('zhiyuan-roam-dawn-v1')||'{}');
 for(const [k,min,max] of [['sensitivity',.25,2.5],['fov',50,90],['flightSpeed',3,35],['quality',.65,1]])if(Number.isFinite(saved[k]))settings[k]=Math.max(min,Math.min(max,saved[k]));
 if(typeof saved.bob==='boolean')settings.bob=saved.bob;
}catch{}
function cameraDirection(pitch=angle){const cp=Math.cos(pitch);return [-Math.sin(heading)*cp,Math.sin(pitch),-Math.cos(heading)*cp];}
let inspectZoom=1,inspectHeld=false;
function resetMotion(){inspectHeld=false;inspectZoom=1;keys.clear();velocity=[0,0];vy=0;sprinting=false;tapSprint=false;jumpRequested=false;physicsRemainder=0;lastSpace=lastW=-Infinity;}
function requestLock(){
 if(document.pointerLockElement===cv)return;
 const fail=()=>{$('notice').textContent='点击场景重新捕获鼠标';};
 const fallback=()=>{try{const r=cv.requestPointerLock();if(r?.catch)r.catch(fail);}catch{fail();}};
 if(new URLSearchParams(location.search).get('rawMouse')==='0'){fallback();return;}
 try{
  const r=cv.requestPointerLock({unadjustedMovement:true});
  if(r?.catch)r.catch(e=>{if(e?.name==='NotSupportedError')fallback();else fail();});
 }catch{fallback();}
}
function setScreen(next,relock=false){
 screen=next;resetMotion();
 for(const name of ['settings','pause','map'])$(name).hidden=next!==name;
 if(next){if(document.pointerLockElement===cv)document.exitPointerLock();if(next==='map')openWorldMap();}
 else if(relock)requestLock();
 updateHud();
}
function updateHud(){
 const locked=document.pointerLockElement===cv;
 $('hud').hidden=hudHidden||!!screen;
 $('capture').hidden=locked||!!screen;
 $('state').textContent=flying?'飞行':runMode||sprinting?'奔跑':'';
 $('notice').textContent='';
}
function toggleFlight(){flying=!flying;previousFeet=feet.slice();vy=0;velocity=[0,0];jumpRequested=false;grounded=false;bobAmount=0;landingDip=0;updateHud();}
function teleportTo(x,z){
 x=clamp(x,-774,774);z=clamp(z,-379,379);
 let y=groundAt(x,z);
 if(y!==null&&blockedAt(x,y,z,1.75)){
  let found=null;
  for(let r=.5;r<=4&&!found;r+=.5)for(let i=0;i<12;i++){
   const a=i*Math.PI/6,xx=x+r*Math.cos(a),zz=z+r*Math.sin(a),h=groundAt(xx,zz);
   if(h!==null&&!blockedAt(xx,h,zz,1.75)){found=[xx,h,zz];break;}
  }
  if(found)[x,y,z]=found;else y=null;
 }
 flying=y===null;feet=[x,y===null?waterLevel+.15:y,z];previousFeet=feet.slice();
 grounded=!flying;eyeHeight=1.58;bobAmount=landingDip=0;resetMotion();resetExposure();updateHud();
}
function spawnPlayer(){runMode=false;const x=-126.9,z=-19.89;heading=Math.atan2(-10.7,-4.79);angle=-.08;teleportTo(x,z);}
function moveHorizontal(dx,dz,height){
 const before=feet.slice();
 function attempt(x,z){
  if(Math.abs(x)>774||Math.abs(z)>379)return false;
  let y=feet[1],support=groundAt(x,z,y+stepHeight);
  if(grounded&&support!==null&&support>y)y=support;
  if(blockedAt(x,y,z,height,feet))return false;
  feet[0]=x;feet[2]=z;feet[1]=y;return true;
 }
 if(!attempt(feet[0]+dx,feet[2]+dz)){attempt(feet[0]+dx,feet[2]);attempt(feet[0],feet[2]+dz);}
 return Math.hypot(feet[0]-before[0],feet[2]-before[2]);
}
function tickPlayer(dt){
 previousFeet=feet.slice();
 const forward=Number(keys.has('KeyW'))-Number(keys.has('KeyS')),side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
 const mag=Math.max(1,Math.hypot(forward,side));
 sprinting=!!(forward||side)&&((!flying&&runMode)||(forward>0&&tapSprint));
 const speed=flying?settings.flightSpeed*(sprinting?2:1):sprinting?5:2;
 const vx=(-Math.sin(heading)*forward+Math.cos(heading)*side)*speed/mag,
       vz=(-Math.cos(heading)*forward-Math.sin(heading)*side)*speed/mag;
 const blend=1-Math.exp(-dt*(flying?19:grounded?28:9));
 velocity[0]+=(vx-velocity[0])*blend;velocity[1]+=(vz-velocity[1])*blend;
 if(!forward&&!side&&Math.hypot(...velocity)<.015)velocity=[0,0];
 let traveled=0;
 const bodyHeight=1.75;
 const moving=Math.abs(velocity[0])+Math.abs(velocity[1])>0;
 if(flying){
  const rise=Number(keys.has('Space'))-Number(keys.has('ShiftLeft')||keys.has('ShiftRight'));
  if(moving)moveHorizontal(velocity[0]*dt,velocity[1]*dt,bodyHeight);
  const oldY=feet[1],next=clamp(oldY+rise*speed*dt,waterLevel+.05,280);
  if(rise>0){
   const ceiling=ceilingAt(feet[0],feet[2],oldY+bodyHeight,next+bodyHeight);
   if(!Number.isFinite(ceiling)&&!blockedAt(feet[0],next,feet[2],bodyHeight))feet[1]=next;
  }else if(rise<0){
   const floor=groundAt(feet[0],feet[2],oldY+.025);
   const y=floor!==null?Math.max(floor,next):next;
   if(!blockedAt(feet[0],y,feet[2],bodyHeight))feet[1]=y;
  }
  vy=0;grounded=false;
 }else if(moving||!grounded||jumpRequested||vy!==0){
  // Static geometry: a grounded stationary player needs no repeated collision queries.
  if(moving)traveled=moveHorizontal(velocity[0]*dt,velocity[1]*dt,bodyHeight);
  let floor=groundAt(feet[0],feet[2],feet[1]+(grounded?stepHeight:.025));
  if(jumpRequested&&grounded){vy=Math.sqrt(2*12*.65);grounded=false;}
  if(!grounded||floor===null||feet[1]-floor>.08){grounded=false;vy-=12*dt;}
  else if(vy<=0){feet[1]=floor;vy=0;}
  const oldY=feet[1],next=oldY+vy*dt;
  if(vy>0){
   const ceiling=ceilingAt(feet[0],feet[2],oldY+bodyHeight,next+bodyHeight);
   if(Number.isFinite(ceiling)){feet[1]=ceiling-bodyHeight-.015;vy=0;}else feet[1]=next;
  }else{
   floor=groundAt(feet[0],feet[2],oldY+.025);
   if(floor!==null&&next<=floor){if(!grounded&&vy<-1.5)landingDip=Math.min(.07,-vy*.014);feet[1]=floor;grounded=true;vy=0;}
   else feet[1]=next;
  }
  if(feet[1]<waterLevel-.08&&isWater(feet[0],feet[2])){flying=true;feet[1]=waterLevel+.08;vy=0;grounded=false;updateHud();}
  else if(feet[1]<-4){feet[1]=.04;vy=0;flying=true;updateHud();}
 }
 jumpRequested=false;
 if(!flying&&grounded)stride+=traveled/(sprinting?.92:.72)*Math.PI;
 const target=settings.bob&&!flying&&grounded?Math.min(1,traveled/dt/(sprinting?5:2))*(sprinting?1.35:1):0;
 bobAmount+=(target-bobAmount)*(1-Math.exp(-dt*13));if(bobAmount<.0001)bobAmount=0;
 const desiredEye=1.58;
 eyeHeight+=(desiredEye-eyeHeight)*(1-Math.exp(-dt*18));if(Math.abs(eyeHeight-desiredEye)<.0001)eyeHeight=desiredEye;
 landingDip*=Math.exp(-dt*14);if(landingDip<.0001)landingDip=0;
}
function cameraFrame(dt){
 if(document.pointerLockElement===cv&&!screen){
  physicsRemainder+=Math.min(dt,.15);
  while(physicsRemainder>=physicsStep){tickPlayer(physicsStep);physicsRemainder-=physicsStep;}
 }else{previousFeet=feet.slice();bobAmount*=Math.exp(-dt*18);if(bobAmount<.0001)bobAmount=0;}
 const alpha=physicsRemainder/physicsStep;
 const p=previousFeet.map((v,i)=>v+(feet[i]-v)*alpha);
 const right0=[Math.cos(heading),0,-Math.sin(heading)],bob=settings.bob&&!flying?bobAmount:0;
 const lateral=Math.sin(stride)*.018*bob,vertical=(1-Math.cos(stride*2))*.018*bob-landingDip;
 eye=add([p[0],p[1]+eyeHeight+vertical,p[2]],mul(right0,lateral));
 const view=cameraDirection(clamp(angle+Math.sin(stride*2)*.0025*bob,-1.54,1.54));
 const up0=cross(right0,view),roll=Math.sin(stride)*.006*bob;
 const right=add(mul(right0,Math.cos(roll)),mul(up0,Math.sin(roll))),up=cross(right,view);
 const zoom=inspectHeld?Math.max(2.2,inspectZoom):inspectZoom;
 const baseFov=(settings.fov+(sprinting&&!flying&&zoom===1?5:0))*Math.PI/180;
 const targetFov=2*Math.atan(Math.tan(baseFov*.5)/zoom);
 fov+=(targetFov-fov)*(1-Math.exp(-dt*10));if(Math.abs(fov-targetFov)<1e-6)fov=targetFov;
 const state=flying?'飞行':runMode||sprinting?'奔跑':'';
 if($('state').textContent!==state)$('state').textContent=state;
 return {e:eye,view,right,up};
}
cv.addEventListener('click',()=>{if(!screen&&document.body.dataset.renderer==='ready')requestLock();});
document.addEventListener('pointerlockchange',()=>{
 if(document.pointerLockElement!==cv){resetMotion();if(!screen&&document.body.dataset.renderer==='ready')setScreen('pause');}
 updateHud();
});
document.addEventListener('pointerlockerror',()=>{$('notice').textContent='鼠标捕获失败，请重新点击场景';});
document.addEventListener('mousemove',e=>{
 if(document.pointerLockElement!==cv||screen)return;
 markRoamInput(e.timeStamp);
 const gain=.0022*settings.sensitivity*Math.min(1,Math.tan(fov*.5)/Math.tan(settings.fov*Math.PI/360));heading-=e.movementX*gain;angle=clamp(angle-e.movementY*gain,-1.54,1.54);
});
window.addEventListener('keydown',e=>{
 if(document.body.dataset.renderer!=='ready')return;
 const code=e.code;
 if(['KeyE','KeyJ','KeyM','Escape','F1','F2'].includes(code)||(!screen&&document.pointerLockElement===cv&&['Space','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(code)))e.preventDefault();
 if(!e.repeat){
  if(code==='F1'){hudHidden=!hudHidden;updateHud();return;}
  if(code==='F2'&&!screen){shotRequested=true;return;}
  if(code==='KeyE'){setScreen(screen==='settings'?null:'settings',screen==='settings');return;}
  if(code==='KeyJ'||code==='KeyM'){setScreen(screen==='map'?null:'map',screen==='map');return;}
  if(code==='Escape'){if(screen)setScreen(null,true);else setScreen('pause');return;}
 }
 if(screen||document.pointerLockElement!==cv)return;
 keys.add(code);if(e.repeat)return;
 markRoamInput(e.timeStamp);
 if(!flying&&(code==='ShiftLeft'||code==='ShiftRight')){runMode=!runMode;updateHud();return;}
 const now=performance.now();
 if(code==='Space'){
  if(now-lastSpace<260){toggleFlight();lastSpace=-Infinity;}
  else{lastSpace=now;if(!flying)jumpRequested=true;}
 }
 if(code==='KeyW'){if(now-lastW<270)tapSprint=true;lastW=now;}
});
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyW')tapSprint=false;});
window.addEventListener('blur',()=>{resetMotion();});
document.addEventListener('visibilitychange',resetMotion);
cv.oncontextmenu=e=>e.preventDefault();
cv.addEventListener('contextmenu',e=>{if(document.pointerLockElement===cv)e.preventDefault();});
document.addEventListener('mousedown',e=>{
 if(screen||document.pointerLockElement!==cv)return;
 if(e.button===2)inspectHeld=true;
 if(e.button===1)inspectZoom=1;
 markRoamInput(e.timeStamp);
});
document.addEventListener('mouseup',e=>{if(e.button===2){inspectHeld=false;markRoamInput(e.timeStamp);}});
cv.addEventListener('wheel',e=>{
 if(screen||document.pointerLockElement!==cv)return;
 e.preventDefault();markRoamInput(e.timeStamp);
 if(!flying||e.altKey){
   const dy=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?320:1);
   inspectZoom=clamp(inspectZoom*Math.exp(-dy*.0018),1,4);
   return;
 }
 settings.flightSpeed=clamp(settings.flightSpeed*Math.exp(-e.deltaY*.0015),3,35);$('flightSpeed').value=settings.flightSpeed;syncSettings();},{passive:false});
function syncSettings(){
 for(const k of ['sensitivity','fov','flightSpeed','quality']){$(k+'Value').textContent=k==='quality'?Math.round(settings[k]*100)+'%':k==='fov'?Math.round(settings[k])+'°':settings[k].toFixed(1);}
 try{localStorage.setItem('zhiyuan-roam-dawn-v1',JSON.stringify(settings));}catch{}
 resetExposure();
}
for(const k of ['sensitivity','fov','flightSpeed','quality']){$(k).value=settings[k];$(k).oninput=()=>{settings[k]=+$(k).value;syncSettings();};}
$('bob').checked=settings.bob;$('bob').onchange=()=>{settings.bob=$('bob').checked;syncSettings();};
for(const b of document.querySelectorAll('[data-resume]'))b.onclick=()=>setScreen(null,true);
$('pauseSettings').onclick=()=>setScreen('settings');$('pauseMap').onclick=()=>setScreen('map');
$('respawn').onclick=()=>{spawnPlayer();setScreen(null,true);};
$('capture').onclick=()=>requestLock();
$('mini').onclick=()=>setScreen('map');
function finishScreenshot(){
 if(!shotRequested)return;shotRequested=false;
 cv.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='zhiyuan-lake-'+Date.now()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
}
// North-up, metric map. Satellite pixels and scene coordinates share the same extent.
let mapSatellite=null,mapBase=null,mapCenter=[0,0],mapZoom=1,mapTarget=null,mapDrag=null,lastMapDraw=0;
function setMapSatellite(canvas){mapSatellite=canvas;mapBase=null;}
function makeMapBase(){
 const c=document.createElement('canvas');c.width=1550;c.height=760;const g=c.getContext('2d');
 g.fillStyle='#798369';g.fillRect(0,0,c.width,c.height);
 if(mapSatellite)g.drawImage(mapSatellite,0,0,c.width,c.height);
 else{
  g.translate(775,380);
  function poly(p,color){g.fillStyle=color;g.beginPath();p.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.closePath();g.fill();}
  for(const o of lakeside)if(o.y<.38)poly(o.p,o.y===.24?'#849368':'#b9b6a8');
  poly(connectedLake,'#476e77');poly(westChannel,'#476e77');
  for(const {p} of bridgeDecks)poly(p,'#d1cbbd');
  for(const o of campus)poly(o.p,'#9d9487');
  for(const trace of [westDrive,eastDrive,lakeRoad]){g.strokeStyle='#b8b5a9';g.lineWidth=7;g.beginPath();trace.map(planPoint).forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.stroke();}
  for(const [a,b,c,d] of deckRuns)poly([dockWorld(a,c),dockWorld(b,c),dockWorld(b,d),dockWorld(a,d)],'#264c75');
  for(const [x,z,s] of TREE_LOCATIONS){g.fillStyle='#506744';g.beginPath();g.arc(x,z,s*1.7,0,6.283);g.fill();}
 }
 return c;
}
function mapTransform(c,mini){
 const rect=c.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
 if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
 const center=mini?[feet[0],feet[2]]:mapCenter;
 const scale=mini?w/145:Math.min(w/1550,h/760)*mapZoom;
 return {w,h,center,scale,toScreen:(x,z)=>[w/2+(x-center[0])*scale,h/2+(z-center[1])*scale],toWorld:(x,y)=>[center[0]+(x-w/2)/scale,center[1]+(y-h/2)/scale]};
}
function drawMap(c,mini){
 if(!mapBase)mapBase=makeMapBase();
 const {w,h,scale,toScreen}=mapTransform(c,mini),g=c.getContext('2d');
 g.fillStyle='#25302c';g.fillRect(0,0,w,h);
 const [x,z]=toScreen(-775,-380);g.drawImage(mapBase,x,z,1550*scale,760*scale);
 const [px,pz]=toScreen(feet[0],feet[2]);
 g.save();g.translate(px,pz);g.rotate(-heading);g.fillStyle='#fff';g.strokeStyle='#23332e';g.lineWidth=1.5;
 g.beginPath();g.moveTo(0,-10);g.lineTo(6,7);g.lineTo(0,4);g.lineTo(-6,7);g.closePath();g.fill();g.stroke();g.restore();
 if(!mini&&mapTarget){const [tx,tz]=toScreen(...mapTarget);g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.arc(tx,tz,8,0,6.283);g.stroke();g.beginPath();g.moveTo(tx-12,tz);g.lineTo(tx+12,tz);g.moveTo(tx,tz-12);g.lineTo(tx,tz+12);g.stroke();}
 g.font='bold 12px system-ui';g.fillStyle='#fff';g.strokeStyle='#273329';g.lineWidth=3;g.strokeText('N',8,16);g.fillText('N',8,16);
}
function openWorldMap(){mapCenter=[feet[0],feet[2]];mapZoom=2.1;mapTarget=null;$('teleport').disabled=true;$('mapLocation').textContent='点击地图选择地点 · 双击直接传送';drawMap($('worldMap'),false);}
function updateMaps(now){if(now-lastMapDraw<100)return;lastMapDraw=now;if(screen==='map')drawMap($('worldMap'),false);else if(!hudHidden&&!screen)drawMap($('miniMap'),true);}
const worldMap=$('worldMap');
function pickMap(e){const rect=worldMap.getBoundingClientRect(),p=mapTransform(worldMap,false).toWorld(e.clientX-rect.left,e.clientY-rect.top);return [clamp(p[0],-774,774),clamp(p[1],-379,379)];}
worldMap.onpointerdown=e=>{mapDrag={x:e.clientX,y:e.clientY,c:mapCenter.slice(),moved:false};worldMap.setPointerCapture(e.pointerId);};
worldMap.onpointermove=e=>{if(!mapDrag)return;const dx=e.clientX-mapDrag.x,dy=e.clientY-mapDrag.y;if(Math.hypot(dx,dy)>4)mapDrag.moved=true;if(mapDrag.moved){const {scale}=mapTransform(worldMap,false);mapCenter=[mapDrag.c[0]-dx/scale,mapDrag.c[1]-dy/scale];drawMap(worldMap,false);}};
worldMap.onpointerup=e=>{if(mapDrag&&!mapDrag.moved){mapTarget=pickMap(e);$('teleport').disabled=false;$('mapLocation').textContent='X '+Math.round(mapTarget[0])+' · Z '+Math.round(mapTarget[1]);drawMap(worldMap,false);}mapDrag=null;};
worldMap.onpointercancel=()=>mapDrag=null;
worldMap.ondblclick=e=>{mapTarget=pickMap(e);goToMapTarget();};
worldMap.addEventListener('wheel',e=>{e.preventDefault();const before=pickMap(e);mapZoom=clamp(mapZoom*Math.exp(-e.deltaY*.0014),.7,14);const after=pickMap(e);mapCenter=[mapCenter[0]+before[0]-after[0],mapCenter[1]+before[1]-after[1]];drawMap(worldMap,false);},{passive:false});
function goToMapTarget(){if(!mapTarget)return;teleportTo(...mapTarget);setScreen(null,true);}
$('teleport').onclick=goToMapTarget;
$('centerMap').onclick=()=>{mapCenter=[feet[0],feet[2]];drawMap(worldMap,false);};
let mirrorTarget=null;
function makeMirrorTarget(width,height){
 const buffer=gl.createFramebuffer(), depth=gl.createRenderbuffer();
 const color=createMap(width,height,gl.LINEAR);
 gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);
 gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,height);
 gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
 const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 if(!complete){gl.deleteFramebuffer(buffer);gl.deleteRenderbuffer(depth);gl.deleteTexture(color);return null;}
 return {buffer,depth,color,width,height,matrix:null};
}
// Poly Haven Shrub 04, CC0. Four decimated branches share one indexed mesh.
// The screen mask is complementary to the distant card, including in reflections.
let shrubRange=29;
const shrubDither=`
float shrubMask(){
 return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
}`;
const shrubVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 tex;
layout(location=4) in vec4 root;
layout(location=5) in vec4 scaleYaw;
layout(location=6) in vec4 centre;
uniform mat4 vp;
uniform vec3 eye;uniform float reach;
out vec2 uv;
out vec3 N,world;
out float height,tint;
flat out float fade;
flat out vec4 air;
uniform vec3 sun;uniform mediump int mirror,directionalLight;uniform float level;
${airGLSL}
void main(){
 mat2 spin=mat2(scaleYaw.z,scaleYaw.w,-scaleYaw.w,scaleYaw.z);
 world=root.xyz+vec3(0.,pos.y*scaleYaw.y,0.);
 world.xz+=spin*(pos.xz*scaleYaw.x);
 vec2 side=spin*normal.xz;
 N=vec3(side.x,normal.y*scaleYaw.x/scaleYaw.y,side.y);
 height=clamp((world.y-centre.y)/centre.w,0.,1.);
 tint=root.w;
 air=airPath(centre.xyz-eye,sun,centre.y-level,mirror==1,directionalLight==1);
 fade=smoothstep(reach*.62,reach,distance(eye,centre.xyz));
 uv=tex;
 gl_Position=vp*vec4(world,1.);
}`;
const shrubFS=`#version 300 es
precision highp float;
${filmGLSL}
flat in vec4 air;
uniform sampler2D leaves;
uniform vec3 sun,eye;
uniform int mirror;
uniform float level;
in vec2 uv;
in vec3 N,world;
in float height,tint;
flat in float fade;
out vec4 color;
${shrubDither}
void main(){
 vec4 v=texture(leaves,uv,-.2);
 if(v.a<.35||shrubMask()<fade||(mirror==1&&world.y<level))discard;
 vec3 n=normalize(N+vec3(.0001));
 vec3 view=normalize(eye-world);
 if(dot(view,n)<0.)n=-n;
 float light=dot(n,sun);
 float transmission=max(-light,0.)*(.28+.52*pow(max(dot(-view,sun),0.),3.));
 float outer=smoothstep(.04,.96,height);
 vec3 sky=vec3(.18,.22,.26)*(.65+.35*n.y);
 vec3 direct=(atNoon?(vec3(1.28,1.23,1.08)*(max(light,0.)+transmission)):(vec3(1.22,.84,.514)*(max(light,0.)+transmission)));
 vec3 base=pow(v.rgb,vec3(2.2))*vec3(.71,1.04,.76);
 vec3 col=base*(sky+direct*(.28+.72*outer))*(.32+.89*outer)*tint;
 col=mix(col,air.rgb,air.a);
 if(mirror==1){color=vec4(pow(clamp(col*.55,0.,1.),vec3(1./2.2)),1.);return;}
 color=vec4(daylightFilm(col),1.);
}`;

function shrubGroups(positions){
 const groups=[];
 for(let i=0;i<positions.length;i+=8){
   let [x,y,z,w,h,type,tint,variant]=positions.slice(i,i+8);
   if(type!==2||distanceToBank(x,z)>21||h>4.3||bridgePlantExclusion(x,z))continue;
   // The mapped eastern hedge touches the coping. Move its anchor inland,
   // keeping both the distant card and the mesh centred on the same soil.
   if(distanceToBank(x,z)<1.65){
     let best=0,anchor=null;
     for(let j=0;j<16;j++){
       const u=x+1.65*Math.cos(j*Math.PI/8),v=z+1.65*Math.sin(j*Math.PI/8);
       if(!pathClear(u,v))continue;
       const d=distanceToBank(u,v);
       if(d>best){best=d;anchor=[u,v];}
     }
     if(!anchor)continue;
     [x,z]=anchor;positions[i]=x;positions[i+2]=z;
   }
   const rows=[];
   const height=Math.min(h*.73,1.86);
   const spread=Math.min(w,5.1);
   for(let j=0;j<10;j++){
     const a=j*2.39996+variant*4.7,r=j===0?0:spread*(j<=5?.204:.327);
     const dx=r*Math.cos(a),dz=r*Math.sin(a);
     if(j&&(!pathClear(x+dx,z+dz)||distanceToBank(x+dx,z+dz)<1.15))continue;
     const yaw=a+variant*j*1.7;
     rows.push(x+dx,y-.10,z+dz,Math.abs(tint)*(.95+.13*Math.sin(a)),
       spread*(j===0?1.78:j<=5?1.44:1.22),height*(j===0?4.9:(j<=5?3.97:2.6)+.61*Math.cos(a*2.)),Math.cos(yaw),Math.sin(yaw),x,y,z,height);
   }
   groups.push({x,y,z,rows,index:i,lo:[x-w*.68,y-.2,z-w*.68],hi:[x+w*.68,y+h*1.1,z+w*.68]});

 }
 return groups;
}
async function prepareShrubs(positions){
 if(new URLSearchParams(location.search).get('shrubs')==='0')return null;
 const [v,indices,vm,mid,im]=await Promise.all([unpack("assets/shrub/v.deflate",Float32Array),
  unpack("assets/shrub/i.deflate",Uint16Array),unpack("assets/shrub/v_mid.deflate",Float32Array),
  unpack("assets/shrub/i_mid.deflate",Uint16Array),textureImage("assets/shrub/leaves.webp")]);
 const p=program(shrubVS,shrubFS);
 const groups=shrubGroups(positions);
 function makeLevel(v,indices){
 const vao=gl.createVertexArray();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);
 for(const [id,n,k] of [[0,3,0],[1,3,12],[2,2,24]]){
   gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,n,gl.FLOAT,false,32,k);
 }
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
 const instances=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,instances);
 for(let i=0;i<3;i++){
   gl.enableVertexAttribArray(4+i);gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,48,16*i);
   gl.vertexAttribDivisor(4+i,1);
 }
 const stream=new Float32Array(groups.length*120);
 gl.bufferData(gl.ARRAY_BUFFER,stream.byteLength,gl.DYNAMIC_DRAW);
 return {vao,stream,instances,count:indices.length,n:0};
 }
 const levels=[makeLevel(v,indices),makeLevel(vm,mid)];
 const texture=gl.createTexture();
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,im);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 return {p,texture,groups,levels,visible:[0,0],triangles:[0,0]};
}
function drawShrubs(s,vp,e,mirror,reach){
 if(!s)return;
 const planes=clipPlanes(vp),pass=Number(mirror);
 s.visible[pass]=s.triangles[pass]=0;
 for(const l of s.levels)l.n=0;
 for(const g of s.groups){
   const d2=(g.x-e[0])**2+(g.y-e[1])**2+(g.z-e[2])**2;
   if(d2>=reach*reach||!rangeVisible(g,planes))continue;
   if(!mirror)g.close=d2<(g.close?100:64);
   const l=s.levels[!mirror&&g.close&&(reach>15||d2<16)?0:1];
   l.stream.set(g.rows,l.n);l.n+=g.rows.length;
 }
 if(!s.levels[0].n&&!s.levels[1].n)return;
 gl.useProgram(s.p);f1(s.p,'reach',reach);m4(s.p,'vp',vp);v3(s.p,'eye',e);v3(s.p,'sun',photographicSun());
 i1(s.p,'directionalLight',Number(useDirectionalSky()));i1(s.p,'mirror',pass);i1(s.p,'leaves',14);f1(s.p,'level',waterLevel+tideOffset);
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,s.texture);
 for(const l of s.levels){
   if(!l.n)continue;
   gl.bindVertexArray(l.vao);gl.bindBuffer(gl.ARRAY_BUFFER,l.instances);
   gl.bufferSubData(gl.ARRAY_BUFFER,0,l.stream,0,l.n);
   gl.drawElementsInstanced(gl.TRIANGLES,l.count,gl.UNSIGNED_SHORT,0,l.n/12);
   s.visible[pass]+=l.n/12;s.triangles[pass]+=l.count*l.n/36;
 }
}
// Weeping Willow, vinish.dev, CC BY 4.0. See assets/willow/CREDITS.md.
const willowVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec2 uv;
layout(location=2) in vec4 normal;
layout(location=3) in vec4 shade0;
layout(location=4) in vec4 shade1;
layout(location=5) in vec4 root;
layout(location=6) in vec4 shape;
uniform mat4 vp;
uniform vec3 eye,sun;
uniform float level;
uniform mediump int mirror,directionalLight;
out vec2 tex;
out vec3 irradiance;
flat out vec4 air;
flat out float range;
out float altitude;
${airGLSL}
void main(){
 mat2 rot=mat2(shape.z,shape.w,-shape.w,shape.z);
 vec3 local=pos/2048.;
 vec3 p=root.xyz+vec3(0.,local.y*shape.y,0.);
 p.xz+=rot*local.xz*shape.x;
 tex=uv/4096.;
 int id=int(abs(root.w));
 float tint=fract(root.w)*2.;
 float transmission=id<4?shade0[id]:shade1[id-4];
 vec2 nxz=rot*normal.xz;
 vec3 n=normalize(vec3(nxz.x,normal.y*shape.x/shape.y,nxz.y));
 float height=local.y*.103;
 float incidence=dot(n,sun);
 float lit=sqrt(transmission);
 if(normal.w>.5){
   vec2 radial=normalize(p.xz-root.xz+vec2(.001));
   float side=dot(sun.xz,radial);
   float rim=max(0.,dot(normalize(p-eye),sun));
   float direct=.36+.46*abs(incidence)+.28*max(0.,side)+.24*rim*rim;
   vec3 diffuse=vec3(.133,.172,.204)*(.54+.46*height);
   vec3 hue=mix(vec3(.79,.94,1.14),vec3(1.09,1.,.90),.5+.5*shape.z);
   irradiance=(atNoon?(tint*hue*(diffuse+vec3(1.14,1.08,.96)*lit*direct)):(tint*hue*(diffuse+vec3(.93,.61,.346)*lit*direct)));
 }else{
   vec3 sky=vec3(.176,.214,.239)*(.78+.39*n.y);
   float contact=.34+.66*smoothstep(.0,.70,local.y);
   irradiance=(atNoon?(tint*contact*(sky+vec3(1.86,1.73,1.46)*max(incidence,0.)*lit)):(tint*contact*(sky+vec3(1.385,.958,.569)*max(incidence,0.)*lit)));
 }
 altitude=p.y-level;
 range=length(root.xyz-eye);
 vec3 center=root.xyz+vec3(0.,shape.y*5.,0.);
 air=airPath(center-eye,sun,center.y-level,mirror==1,directionalLight==1);
 gl_Position=vp*vec4(p,1.);
}`;
const willowFS=`#version 300 es
precision highp float;
in vec2 tex;
in vec3 irradiance;
in float altitude;
flat in vec4 air;
flat in float range;
uniform sampler2D surface;
uniform int mirror,leaves;
uniform float reach;
out vec4 color;
${shrubDither}
${filmGLSL}
void main(){
 vec4 albedo=texture(surface,tex,leaves==1?.17:0.);
 if(mirror==1&&altitude<0.)discard;
 float fade=smoothstep(.76*reach,reach,range);
 if(mirror==1&&shrubMask()<fade)discard;
 float coverage=1.;
 vec3 base=albedo.rgb;
 if(leaves==1){
   if(albedo.a<.127)discard;
   base/=max(albedo.a,.15);
   base*=vec3(.79,.843,.91);
   base=mix(base,vec3(dot(base,vec3(.21,.72,.07))),.19);
   coverage=smoothstep(.12,.64,albedo.a);
 }
 vec3 col=mix(pow(base,vec3(2.2))*irradiance,air.rgb,air.a);
 if(mirror==1){
   if(coverage<.41)discard;
   color=vec4(pow(clamp(col*.55,0.,1.),vec3(1./2.2)),1.);
 }else color=vec4(daylightFilm(col),coverage*(1.-fade));
}`;
async function prepareWillows(placements){
 if(new URLSearchParams(location.search).get('willows')==='0')return null;
 const [data,barkImage,leafImage]=await Promise.all([
   unpack("assets/willow/tree.deflate",Uint8Array),
   textureImage("assets/willow/bark.jpg"),textureImage("assets/willow/leaves.png")
 ]);
 const [points,wood,leaves,midWood,midLeaves]=new Uint32Array(data.buffer,data.byteOffset,5);
 const split=20+points*24;
 if(data.byteLength!==split+2*(wood+leaves+midWood+midLeaves))throw Error('柳树几何数据长度异常');
 const trees=willowRows(placements);
 const p=program(willowVS,willowFS);
 const verts=gl.createBuffer(),indices=gl.createBuffer();
 gl.bindVertexArray(null);
 gl.bindBuffer(gl.ARRAY_BUFFER,verts);
 gl.bufferData(gl.ARRAY_BUFFER,data.subarray(20,split),gl.STATIC_DRAW);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.subarray(split),gl.STATIC_DRAW);
 function level(offset,nWood,nLeaves){
   const vao=gl.createVertexArray(),buffer=gl.createBuffer(),stream=new Float32Array(trees.length*8);
   gl.bindVertexArray(vao);
   gl.bindBuffer(gl.ARRAY_BUFFER,verts);
   for(const [i,n,type,normalize,start] of [[0,3,gl.SHORT,false,0],[1,2,gl.SHORT,false,6],
     [2,4,gl.BYTE,true,10],[3,4,gl.UNSIGNED_BYTE,true,16],[4,4,gl.UNSIGNED_BYTE,true,20]]){
     gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,type,normalize,24,start);
   }
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   gl.bufferData(gl.ARRAY_BUFFER,stream.byteLength,gl.DYNAMIC_DRAW);
   for(let i=5;i<=6;i++){
     gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,(i-5)*16);gl.vertexAttribDivisor(i,1);
   }
   return {vao,buffer,stream,n:0,offset,nWood,nLeaves};
 }
 const levels=[level(0,wood,leaves),level(wood+leaves,midWood,midLeaves)];
 const textures=[barkImage,leafImage].map((image,k)=>{
   const t=gl.createTexture();gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,t);
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,k===1);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image);
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   if(k===1)gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.generateMipmap(gl.TEXTURE_2D);
   return t;
 });
 return {trees,p,levels,textures,visible:[0,0],triangles:[0,0]};
}
function drawWillows(set,vp,eye,mirror,reach){
 const {trees,p,levels,textures}=set,pass=Number(mirror);
 const planes=clipPlanes(vp);
 for(const l of levels)l.n=0;
 for(const tree of trees){
   const d2=(tree.x-eye[0])**2+(tree.y-eye[1])**2+(tree.z-eye[2])**2;
   if(d2>=reach*reach||!rangeVisible(tree,planes))continue;
   if(!mirror)tree.close=d2<(tree.close?400:289);
   const l=levels[!mirror&&tree.close?0:1];
   l.stream.set(tree.row,l.n);l.n+=8;
 }
 set.visible[pass]=set.triangles[pass]=0;
 if(!levels.some(l=>l.n))return;
 gl.useProgram(p);m4(p,'vp',vp);v3(p,'eye',eye);v3(p,'sun',photographicSun());
 i1(p,'directionalLight',Number(useDirectionalSky()));i1(p,'mirror',pass);
 f1(p,'level',waterLevel+tideOffset);f1(p,'reach',reach);i1(p,'surface',14);
 gl.activeTexture(gl.TEXTURE14);
 for(const l of levels)if(l.n){
    gl.bindBuffer(gl.ARRAY_BUFFER,l.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,l.stream,0,l.n);
    set.visible[pass]+=l.n/8;set.triangles[pass]+=(l.n/8)*(l.nWood+l.nLeaves)/3;
 }
 for(let i=0;i<2;i++){
   gl.bindTexture(gl.TEXTURE_2D,textures[i]);i1(p,'leaves',i);
   if(!i&&!mirror){
     gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ZERO);
   }
   for(const l of levels)if(l.n){
     gl.bindVertexArray(l.vao);
     gl.drawElementsInstanced(gl.TRIANGLES,i?l.nLeaves:l.nWood,gl.UNSIGNED_SHORT,
       2*(l.offset+(i?l.nWood:0)),l.n/8);
   }
 }
 if(!mirror)gl.disable(gl.BLEND);
}
const landscapeAtlasSource="assets/landscape-cards/2710-1.webp";
const vegetationCardVS=`#version 300 es
precision highp float;
layout(location=4) in vec4 placement;
layout(location=5) in vec4 style;
uniform mat4 vp;uniform vec3 eye,sun;flat out vec2 sunFrame;
out vec2 localUV;flat out vec4 cardInfo;flat out float elevationFade;
flat out vec4 air;
uniform mediump int mirror,directionalLight;uniform float level,willowReach;
${airGLSL}
const vec2 corners[6]=vec2[6](vec2(-1,0),vec2(1,0),vec2(1,1),vec2(-1,0),vec2(1,1),vec2(-1,1));
void main(){
 float d=length(eye-placement.xyz);
 // Fully geometric trees need no atlas fragments, even behind translucent leaves.
 if((style.y==1.||style.y==5.)&&d<willowReach*.76){
   gl_Position=vec4(2.,2.,2.,1.);return;
 }
 vec2 a=corners[gl_VertexID];
 vec2 delta=eye.xz-placement.xz;
 vec2 along=normalize(vec2(delta.y,-delta.x)+vec2(.0001));
 sunFrame=vec2(dot(sun.xz,along)*sign(style.z),dot(sun.xz,normalize(delta+vec2(.001))));
 float center=style.y==7.?.331:style.y==8.?.407:.5;
  float anchor=style.z<0.?1.-center:center;
  vec2 horizontal=placement.xz+along*((a.x*.5+.5-anchor)*placement.w);
 float altitude=max(0.,eye.y-placement.y);
  float tilt=smoothstep(.48,1.9,altitude/max(1.,length(delta)));
  horizontal-=normalize(delta+vec2(.001))*(a.y-.45)*style.x*tilt;
  vec3 p=vec3(horizontal.x,placement.y+a.y*style.x*(1.-.57*tilt),horizontal.y);
 localUV=vec2(a.x*.5+.5,1.-a.y);
 if(style.z<0.)localUV.x=1.-localUV.x;
 vec3 midpoint=placement.xyz+vec3(0.,.52*style.x,0.);
 air=airPath(midpoint-eye,sun,midpoint.y-level,mirror==1,directionalLight==1);
 cardInfo=vec4(style.y,style.z,style.w,d);
 
 elevationFade=smoothstep(3.,8.,d);
 gl_Position=vp*vec4(p,1.);
 // Keep the dissolving proxy behind the real crown. Only retreat its depth,
 // so the billboard stays registered to its root in screen space.
 if(mirror==0&&(style.y==1.||style.y==5.)&&d<willowReach&&gl_Position.w>.01){
   float offset=.69*placement.w*(1.-smoothstep(.93*willowReach,willowReach,d));
   vec4 back=vp*vec4(p+normalize(p-eye)*offset,1.);
   gl_Position.z=back.z*gl_Position.w/back.w;
 }
}`;
const vegetationCardFS=`#version 300 es
precision highp float;
${filmGLSL}
flat in vec4 air;
in vec2 localUV;flat in vec4 cardInfo;flat in float elevationFade;
flat in vec2 sunFrame;uniform float reach,willowReach;uniform sampler2D atlas;uniform int mirror,directionalLight;
out vec4 color;
${shrubDither}
void main(){
 float species=cardInfo.x==9.?2.:cardInfo.x;
 vec2 tile=vec2(mod(species,3.),floor(species/3.));
 vec2 uv=(tile+clamp(localUV,.006,.994))/3.;
 vec4 v=texture(atlas,uv,-.24);
 float proxy=1.;
 if((species==1.||species==5.)&&cardInfo.w<willowReach){
   proxy=smoothstep(willowReach*.76,willowReach,cardInfo.w);
   if(mirror==1&&shrubMask()>=proxy)discard;
 }
 // Use subpixel coverage only in the colour pass. Reflection alpha is
 // reserved for the lake's sky/geometry mask.
 float alpha=v.a*(cardInfo.x==9.?1.:elevationFade);
 if(alpha<(mirror==1?.28:.115))discard;
 if(cardInfo.x==9.&&shrubMask()>=smoothstep(reach*.62,reach,cardInfo.w))discard;
 vec3 rgb=v.rgb/max(v.a,.15);
 vec3 radiance=pow(rgb,vec3(2.2))*abs(cardInfo.y);
 if(directionalLight==1){
    float luma=dot(radiance,vec3(.2126,.7152,.0722));
    float height=1.-localUV.y;
    float crown=.55+.57*smoothstep(.12,.78,height);
    // Fit a rounded envelope to the upper foliage only. Keep the original
    // leaf shading and rotate the illumination with the view, including mirrors.
    vec2 leaf=vec2((localUV.x-.5)*2.,(height-.60)*2.24);
    if(species==2.)leaf.y=(height-.43)*1.75;
    float depth=sqrt(max(0.,1.-dot(leaf,leaf)));
    float facing=(atNoon?(leaf.x*sunFrame.x+leaf.y*.742+depth*sunFrame.y):(leaf.x*sunFrame.x+leaf.y*.156434+depth*sunFrame.y));
    float lit=smoothstep(-.47,.81,facing);
    float scatter=smoothstep(.22,.68,-sunFrame.y)*(1.-depth);
    float crownMask=smoothstep(.17,.52,height);
    crown*=(atNoon?(mix(.88,.69+.59*lit+.19*scatter,crownMask)):(mix(.46,.31+.66*lit+.41*scatter,crownMask)));
    radiance*=(atNoon?(mix(vec3(.82,.94,1.04),vec3(1.03,1.,.93),lit)):(mix(vec3(.73,.81,1.02),vec3(1.11,.855,.584),lit)));
    if(species==2.)crown*=.94;
    if(species>=3.){
      float alongLight=clamp(.5+.36*cardInfo.z+.14*height,0.,1.);
      crown*=mix(.52,.81,alongLight);
      radiance*=vec3(.76,.86,.88);
      if(cardInfo.x==5.||cardInfo.x==6.)radiance*=.80;
    }
    vec3 variation=mix(vec3(.78,.97,1.08),vec3(1.08,1.04,.81),.5+.5*cardInfo.z);
    radiance*=variation*crown*mix(.64,.96,smoothstep(.01,.21,luma));
    radiance=mix(radiance,vec3(dot(radiance,vec3(.2126,.7152,.0722))),.09);
    radiance*=mix(vec3(.76,.84,.96),vec3(1.02,1.,.90),smoothstep(.02,.67,height));
 }
 radiance=mix(radiance,air.rgb,air.a);
 if(mirror==1){color=vec4(pow(clamp(radiance*.55,0.,1.),vec3(1./2.2)),1.);return;}
 color=vec4(daylightFilm(radiance),smoothstep(.095,.646,alpha)*proxy);
}`;
// Cache the ground projection of every park cutout in the scan array at load time.
// Red stores sunlight transmittance, green stores short-range ground contact.
function bakeParkShade(image,positions,shrubs){
  const size=1024,scale=size/512;
  function plane(){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='white';ctx.fillRect(0,0,size,size);
    return ctx;
  }
  const cast=plane(),contact=plane(),sun=photographicSun(true);
  const silhouettes=document.createElement('canvas');
  silhouettes.width=image.width;silhouettes.height=image.height;
  const pen=silhouettes.getContext('2d');
  pen.drawImage(image,0,0);pen.globalCompositeOperation='source-in';
  pen.fillStyle='black';pen.fillRect(0,0,image.width,image.height);
  const side=norm([-sun[2],sun[0]]);
  function stamp(x,z,radius,strength){
    const g=contact.createRadialGradient(x,z,0,x,z,radius);
    g.addColorStop(0,'rgba(0,0,0,'+strength+')');g.addColorStop(1,'rgba(0,0,0,0)');
    contact.fillStyle=g;contact.fillRect(x-radius,z-radius,2*radius,2*radius);
  }
  for(let i=0;i<positions.length;i+=8){
    const x=(positions[i]+256)*scale,z=(positions[i+2]+200)*scale;
    const w=positions[i+3]*scale,h=positions[i+4]*scale,species=positions[i+5];
    cast.setTransform(side[0],side[1],sun[0]/sun[1],sun[2]/sun[1],x,z);
    cast.globalAlpha=species===2?.91:.83;
    const anchor=species===7?.331:species===8?.407:.5;
    const flip=positions[i+6]<0;
    if(flip)cast.scale(-1,1);
    cast.drawImage(silhouettes,(species%3)*512,Math.floor(species/3)*512,512,512,-w*anchor,-h,w,h);
    stamp(x,z,w*.51,.44);stamp(x,z,Math.max(1.6,w*.16),.78);
  }
  // Ground contact for the nearby 3D trunks, already shadowed by the depth pass.
  // This only changes the existing green channel, never the cast silhouette.
  for(const [x,z,r] of TREE_LOCATIONS){
    const u=(x+256)*scale,v=(z+200)*scale;
    stamp(u,v,scale*(.66+1.47*r),.46);
    stamp(u,v,scale*(.58+.54*r),.92);
  }
  // Precompute a softened footprint for every near branch cluster.
  cast.setTransform(1,0,0,1,0,0);
  cast.globalAlpha=1;
  for(const g of shrubs?.groups||[]){
    const r=g.rows;
    for(let i=0;i<r.length;i+=12){
      const x=(r[i]+256)*scale,z=(r[i+2]+200)*scale;
      const radius=Math.max(1.55,r[i+4]*scale*.174);
      stamp(x,z,radius,.77);
      const u=x-.095*r[i+5]*scale*sun[0]/sun[1],v=z-.095*r[i+5]*scale*sun[2]/sun[1];
      const gradient=cast.createRadialGradient(u,v,0,u,v,radius);
      gradient.addColorStop(0,'rgba(0,0,0,.96)');
      gradient.addColorStop(.55,'rgba(0,0,0,.84)');
      gradient.addColorStop(1,'rgba(0,0,0,0)');
      cast.fillStyle=gradient;cast.fillRect(u-radius,v-radius,2*radius,2*radius);
    }
    positions[g.index+5]=9;
  }
  const direct=cast.getImageData(0,0,size,size).data;
  const occlusion=contact.getImageData(0,0,size,size).data;
  const data=new Uint8Array(512*512*4);
  for(let z=0;z<512;z++)for(let x=0;x<512;x++){
    const index=4*(z*512+x),q=8*(z*1024+x);
    data[index]=(direct[q]+direct[q+4]+direct[q+4096]+direct[q+4100]+2)>>2;
    data[index+1]=(occlusion[q]+occlusion[q+4]+occlusion[q+4096]+occlusion[q+4100]+2)>>2;
    data[index+3]=255;
  }
  gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D_ARRAY,scans);
  timeCache[+noon].park=data;
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,15,512,512,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
}

const parkTrees=["assets/landscape-cards/2819-2.png.part0", "assets/landscape-cards/2819-2.png.part1"];
// Pack all crowns with their own stem anchor and gutters before building mipmaps.
// Linear filtering uses premultiplied colour to avoid a pale border on the leaf edges.
async function canopySheet(){
  const [base,trees]=await Promise.all([textureImage(landscapeAtlasSource),textureImage(parkTrees)]);
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=1536;
  const ctx=sheet.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(base,0,0);
  const regions=[
    [0,0,531,507],[538,0,490,507],[1031,0,505,507],
    [11,516,444,503],[448,515,675,504],[1133,512,385,507]
  ];
  for(const [i,region] of regions.entries()){
    ctx.drawImage(trees,...region,512*(i%3)+3,512*(1+Math.floor(i/3))+3,506,506);
  }
  const samples=ctx.getImageData(0,512,1536,1024);
  const data=samples.data;
  for(let i=0;i<data.length;i+=4){
    // Discard the faint background left in the alpha channel between fine branches.
    const blue=data[i+2];
    const alpha=Math.min(1,Math.max(0,(data[i+3]-181)/53));
    const density=Math.min(1,Math.max(0,(195-blue)/98));
    const opacity=alpha*density;
    // Undo sky contamination around the smallest leaves before filtering the atlas.
    const light=1.-density;
    const green=data[i+1];
    const energy=.80+.20*density;
    data[i]=Math.max(0,(data[i]-59*light)*energy);
    data[i+1]=Math.max(0,(green-46*light)*energy);
    data[i+2]=Math.max(0,(blue-84*light)*energy);
    data[i+3]=Math.round(255*opacity);
  }
  ctx.putImageData(samples,0,512);
  return sheet;
}

function landscapePlacements(){
 const positions=[];seed=7456;
 function place(x,z,w,h,type){
   if(!clearPlantSite(x,z,type===2?Math.max(.65,w*.48):.48))return;
   const tint=.61+.49*rand();
   const variant=Math.abs(Math.sin(x*7.27+z*3.63)*2347.19)%1;
    if(type!==2){
      if(type===1)type=variant<.80?5:1;
      else if(h<8.3)type=variant<.24?6:variant<.53?4:variant<.79?3:7;
      else type=variant<.28?7:variant<.57?3:variant<.71?4:variant<.82?8:variant<.90?0:6;
      if(type===7)w*=1.24;
      if(type===8)w*=.65;
    }
    const root=terrainY(x,z)-.066;
    positions.push(x,root,z,w,h,type,rand()<.52?-tint:tint,Math.sin(x*.93+z*1.81));
 }
 // Behind the open seating area, overlap irregular vegetation at several depths.
 const groves=[[-160,-49,24,9,15],[-134,-57,17,9,13],[-98,-53,20,10,13],
   [-71,-65,19,13,13],[-40,-72,19,11,12],[0,-102,27,14,16],[60,-106,18,9,11],[-112,-80,24,20,11],[-53,-95,23,17,12],[-17,-116,22,13,10],[34,-128,26,15,14],
   [-135,43,15,7,11],[-95,63,18,12,13],[77,23,14,16,10],[128,-47,13,12,8],
    [-177,53,20,19,12],[-170,110,18,19,14],[-149,146,29,17,14],[-112,152,25,17,14],
    [-78,166,20,13,11],[-201,78,25,33,15],[-209,128,22,36,16],[-226,169,24,19,13],
    [-212,-56,29,20,15],[-225,-83,27,20,14],[-246,-40,31,22,12],[-227,9,25,25,14]];
 for(const [cx,cz,dx,dz,n] of groves)for(let i=0;i<n;i++){
    const x=cx+(rand()+rand()-1)*dx,z=cz+(rand()+rand()-1)*dz;
    if(!pathClear(x,z))continue;
    const species=rand()<.22?1:0;
    if(distanceToBank(x,z)<14){place(x,z,3+rand()*4,1.5+rand()*2.6,2);continue;}
    const h=6.7+rand()*5.0;place(x,z,h*(.86+rand()*.33),h,species);
 }
 for(const [x,z] of [[-145,-26],[-140,-27],[-128,-34],[-114,-37],[-101,-37],[-90,-38],[-81,-37],[-68,-40],[-50,-36],[-59,-54],[-67,-50],[-75,-47],[-108,-45],[-124,-49],[-135,-57],[-30,-62],[83,21],[79,19],[93,-19],[-148,22],[-122,34]]){
    if(pathClear(x,z))place(x,z,3.0+rand()*2.2,1.2+rand()*.80,2);
 }
 addMappedVegetation(place);
 return positions;
}

async function prepareLandscapeCards(){
 const programCard=program(vegetationCardVS,vegetationCardFS);
 const image=await canopySheet();parkCanvas=image;
 gl.activeTexture(gl.TEXTURE14);
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.generateMipmap(gl.TEXTURE_2D);
 const positions=landscapePlacements();
 if(canopyTransmission){
   for(let i=0;i<positions.length;i+=8)positions[i+6]*=canopyTransmission[i/8]/255;
 }
 const [shrubs,willows]=await Promise.all([prepareShrubs(positions),prepareWillows(positions)]);
 bakeParkShade(image,positions,shrubs);
 const vao=gl.createVertexArray(),buffer=gl.createBuffer();gl.bindVertexArray(vao);
 const source=new Float32Array(positions);
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,source,gl.DYNAMIC_DRAW);
 for(let i=0;i<2;i++){
   gl.enableVertexAttribArray(4+i);gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(4+i,1);
 }
 const count=source.length/8;
 return {programCard,texture,vao,shrubs,willows,count,buffer,source,sorted:new Float32Array(source.length),
    distances:new Float32Array(count),order:Uint32Array.from({length:count},(_,i)=>i),origin:null};
}
// These vertical billboards rotate around their root on the ground. Radial
// ordering survives camera turns. Reuse it for nearby poses and the mirror.
function orderLandscapeCards(cards,eye){
 const {origin,distances,order,source,sorted,buffer}=cards;
 if(origin&&(origin[0]-eye[0])**2+(origin[2]-eye[2])**2<9)return;
 for(let i=0;i<order.length;i++){
   const x=source[i*8]-eye[0],z=source[i*8+2]-eye[2];
   distances[i]=x*x+z*z;
 }
 order.sort((a,b)=>distances[b]-distances[a]);
 for(let i=0;i<order.length;i++){
   const from=order[i]*8;
   for(let j=0;j<8;j++)sorted[8*i+j]=source[from+j];
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferSubData(gl.ARRAY_BUFFER,0,sorted);
 cards.origin=eye.slice();
}
function drawLandscapeCards(vp,e,mirror){
 if(!landscapeCards||e[1]>225)return;
 const {programCard,texture,vao,count}=landscapeCards;
 const reach=mirror?Math.max(5.,shrubRange*.51):shrubRange;
 // Follow the smoothed vegetation budget, so a tier switch never pops
 // an entire row of trees into view. Cache reuse already tracks shrubRange.
 const quality=clamp((shrubRange-11)/18,0,1);
 const willowReach=landscapeCards.willows?(mirror?20+22*quality:26+23*quality):0;
 gl.useProgram(programCard);f1(programCard,'willowReach',willowReach);f1(programCard,'reach',reach);m4(programCard,'vp',vp);v3(programCard,'eye',e);
 v3(programCard,'sun',photographicSun());
 f1(programCard,'level',waterLevel+tideOffset);
 i1(programCard,'atlas',14);i1(programCard,'mirror',Number(mirror));
 i1(programCard,'directionalLight',Number(useDirectionalSky()));
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,texture);
 if(!mirror){
   orderLandscapeCards(landscapeCards,e);
   gl.enable(gl.BLEND);
   gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ZERO);
 }
 gl.bindVertexArray(vao);gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);
 if(!mirror)gl.disable(gl.BLEND);
 drawShrubs(landscapeCards.shrubs,vp,e,mirror,reach);
 if(willowReach)drawWillows(landscapeCards.willows,vp,e,mirror,willowReach);
 gl.bindTexture(gl.TEXTURE_2D,texture);
}

// Scene compiler, stage 1: deterministic world-space surface charts.
// Pure CPU code. The source mesh and collision world are not modified.
const surfaceBakeVersion=2;
const bakeMaterials=new Set([4,12,27,28,29,31,32,34,36,37,39,40,41,42,44,45,47,48,49,50,51,52,53,54,55]);
const bakeGutter=2,bakeAlign=2;
const bakeAlignUp=x=>Math.ceil(x/bakeAlign)*bakeAlign;
function surfaceChart(v,i,meshIndex){
 const mat=v[i+9];if(!bakeMaterials.has(mat))return null;
 const pts=[0,10,20].map(j=>Array.from(v.subarray(i+j,i+j+3)));
 const ds=[0,1,2].map(j=>Math.hypot(...sub(pts[(j+1)%3],pts[j])));
 const a=ds.indexOf(Math.max(...ds)),b=(a+1)%3,c=(a+2)%3,len=ds[a];
 if(len<1e-5)return null;
 const tangent=mul(sub(pts[b],pts[a]),1/len),off=sub(pts[c],pts[a]),along=dot(off,tangent),height=Math.hypot(...sub(off,mul(tangent,along)));
 if(height<1e-5)return null;
 const xy=[];xy[a]=[0,0];xy[b]=[len,0];xy[c]=[along,height];
 // High density where close-range stone detail and mortar matter.
 const density=({48:96,49:72,50:72,51:72,53:48,54:24,55:40,41:32,31:48,32:16,36:12,44:10,45:24,4:7,27:8,39:5,12:12,28:32,29:32,37:12,52:64})[mat]||32;
 const x0=Math.min(0,along),x1=Math.max(len,along);
 return {meshIndex,i,mat,xy,x0,span:x1-x0,height,density,priority:[48,49,50,51,53,55,52].includes(mat)?3:[31,41,54,32,28,29].includes(mat)?2:1,area:len*height*.5};
}
function planSurfaceAtlas(meshes,size=2048,maxPages=4){
 const charts=[];
 for(let j=0;j<meshes.length;j++){
  const v=meshes[j].sourceVertices;if(!v)continue;
  for(let i=0;i<v.length;i+=30){const c=surfaceChart(v,i,j);if(c)charts.push(c);}
 }
 // Two RGBA8 arrays, at most 4 pages, 2 mip levels: 160 MiB upper bound.
 // Allocate larger/high-priority surfaces first; oversized or budget-excluded charts
 // remain on the original shader. Never silently stretch a tiny chart over a large face.
 let best=null;
 for(const scale of [1,.8,.65,.5]){
  const candidates=[];
  for(const c of charts){
   const d=Math.min(c.density*scale,(Math.min(size,256)-2*bakeGutter-4)/Math.max(c.span,c.height));
   if(d<.8)continue;
   const iw=Math.max(2,Math.ceil(c.span*d)),ih=Math.max(2,Math.ceil(c.height*d));
   const w=bakeAlignUp(iw+2*bakeGutter),h=bakeAlignUp(ih+2*bakeGutter);
   if(w>size||h>size)continue;
   candidates.push({...c,d,iw,ih,w,h});
  }
  candidates.sort((a,b)=>b.priority-a.priority||b.h-a.h||b.w-a.w||a.meshIndex-b.meshIndex||a.i-b.i);
  const pages=[],placed=[];
  for(const c of candidates){
   let slot=null;
   for(let p=0;p<pages.length&&!slot;p++){
    const page=pages[p];
    for(const s of page.shelves)if(c.h<=s.h&&s.x+c.w<=size){slot={page:p,x:s.x,y:s.y};s.x+=c.w;break;}
    if(!slot&&page.y+c.h<=size){slot={page:p,x:0,y:page.y};page.shelves.push({x:c.w,y:page.y,h:c.h});page.y+=c.h;}
   }
   if(!slot&&pages.length<maxPages){slot={page:pages.length,x:0,y:0};pages.push({y:c.h,shelves:[{x:c.w,y:0,h:c.h}]});}
   if(slot)placed.push({...c,...slot});
  }
  const area=placed.reduce((s,c)=>s+c.area,0),score=placed.reduce((s,c)=>s+c.priority*(1+Math.min(c.area,10)*.25)*(c.d/c.density)**.4,0);
  if(!best||score>best.score){best={size,pages:pages.length,charts:placed,scale,score,eligible:charts.length};}
  if(placed.length===charts.length)break;
 }
 return best||{size,pages:0,charts:[],scale:1,score:0,eligible:0};
}
function surfaceUV(c,j,size){
 const [x,y]=c.xy[j];return [(c.x+bakeGutter+.5+(x-c.x0)*(c.iw-1)/c.span)/size,(c.y+bakeGutter+.5+y*(c.ih-1)/c.height)/size,c.page];
}
function surfaceVertexAt(v,c,x,y){
 const [a,b,d]=c.xy,det=(b[1]-d[1])*(a[0]-d[0])+(d[0]-b[0])*(a[1]-d[1]);
 const u=((b[1]-d[1])*(x-d[0])+(d[0]-b[0])*(y-d[1]))/det;
 const w=((d[1]-a[1])*(x-d[0])+(a[0]-d[0])*(y-d[1]))/det;
 // Affine extrapolation into the gutter keeps filtered samples continuous.
 // Clamp normal/color extrapolation on very thin triangles to avoid NaNs.
 const out=[];
 for(let k=0;k<9;k++)out.push(v[c.i+k]*u+v[c.i+10+k]*w+v[c.i+20+k]*(1-u-w));
 out.push(c.mat);return out;
}
function surfaceBakeVertices(meshes,plan,page){
 const out=[];
 for(const c of plan.charts){if(c.page!==page)continue;
  const v=meshes[c.meshIndex].sourceVertices;
  // Rasterize the entire chart rectangle, including its padding.
  for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
   const px=a*c.w,py=b*c.h;
   const x=c.x0+(px-bakeGutter-.5)*c.span/(c.iw-1),y=(py-bakeGutter-.5)*c.height/(c.ih-1);
   out.push(...surfaceVertexAt(v,c,x,y),(c.x+px)/plan.size,(c.y+py)/plan.size,c.page);
  }
 }
 return new Float32Array(out);
}
// A mesh is split into spatial batches; each batch can use either shader without
// copying vertex data at runtime. Preserve exact original positions and attributes.
function splitCompiledSurface(mesh,index,plan){
 const v=mesh.sourceVertices,byIndex=new Map(plan.charts.filter(c=>c.meshIndex===index).map(c=>[c.i,c])),bins=new Map(),live=[];
 for(let i=0;i<v.length;i+=30){
  const c=byIndex.get(i);
  if(!c){for(let j=0;j<30;j++)live.push(v[i+j]);continue;}
  const pts=[0,10,20].map(j=>Array.from(v.subarray(i+j,i+j+3)));
  const center=mul(add(add(pts[0],pts[1]),pts[2]),1/3);
  const density=Math.min((c.iw-1)/c.span,(c.ih-1)/c.height);
  const tier=Math.floor(Math.log2(Math.max(.25,density)));
  const key=Math.max(c.span,c.height)>24?'large:'+i:[Math.floor(center[0]/12),Math.floor(center[2]/12),Math.floor(center[1]/6),tier].join(',');
  let g=bins.get(key);
  if(!g){g={data:[],lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity],density:Infinity};bins.set(key,g);}
  g.density=Math.min(g.density,density);
  for(let j=0;j<3;j++){
   for(let k=0;k<3;k++){g.lo[k]=Math.min(g.lo[k],pts[j][k]);g.hi[k]=Math.max(g.hi[k],pts[j][k]);}
   g.data.push(...v.subarray(i+j*10,i+j*10+10),...surfaceUV(c,j,plan.size));
  }
 }
 const baked=[],groups=[];
 for(const g of bins.values()){
  groups.push({first:baked.length/13,count:g.data.length/13,lo:g.lo.map(x=>x-.02),hi:g.hi.map(x=>x+.02),density:g.density});
  for(const x of g.data)baked.push(x);
 }
 return {baked:new Float32Array(baked),live:new Float32Array(live),groups};
}
function surfaceDistance(eye,box){
 return Math.hypot(...eye.map((x,i)=>Math.max(0,box.lo[i]-x,x-box.hi[i])));
}
function selectSurfaceRuns(groups,planes,eye,focal,guard=true){
 const result={baked:[],live:[],bakedCount:0,liveCount:0};
 for(const g of groups){
  if(!rangeVisible(g,planes))continue;
  // Projected texel limit is conservative: the closest point of a batch AABB.
  // A small near batch falls back to the original detailed material.
  const live=guard&&focal/(Math.max(.09,surfaceDistance(eye,g))*g.density)>3;
  const key=live?'live':'baked',list=result[key],last=list.at(-1);
  if(last&&last.first+last.count===g.first)last.count+=g.count;
  else list.push({first:g.first,count:g.count});
  result[key+'Count']+=g.count;
 }
 return result;
}
// Scene compiler, stage 3: persistent browser-local artifact cache.
// Cache failure (private mode, quota, file://) is nonfatal.
function surfaceCacheKey(plan){
 return (typeof worldBuildKey==='string'?worldBuildKey:'unversioned')+':surface:'+surfaceBakeVersion+':'+plan.size+':'+plan.pages+':'+plan.scale+':'+plan.charts.length;
}
function openSurfaceCache(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('zhiyuan-baked-world',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('world');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
function validSurfaceCache(value,plan){
 const n=plan.size*plan.size*4;
 return Array.isArray(value)&&value.length===plan.pages&&value.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(a=>a instanceof Uint8Array&&a.byteLength===n));
}
async function readSurfaceCache(key,plan){
 if(bakedWorldOptions.get('rebake')==='1'||key.startsWith('unversioned'))return null;
 try{
  const db=await openSurfaceCache();
  try{
   const value=await new Promise((resolve,reject)=>{const r=db.transaction('world','readonly').objectStore('world').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
   return validSurfaceCache(value,plan)?value:null;
  }finally{db.close();}
 }catch(e){console.warn('Surface cache read skipped',e);return null;}
}
async function writeSurfaceCache(key,plan,pages){
 if(key.startsWith('unversioned')||!validSurfaceCache(pages,plan))return;
 try{
  const db=await openSurfaceCache();
  try{
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('world','readwrite'),store=tx.objectStore('world');
    store.clear();store.put(pages,key);
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
   });
  }finally{db.close();}
 }catch(e){console.warn('Surface cache write skipped',e);}
}

// Portable compiled artifact. Geometry/chart layout is deterministic from the
// hashed source; the file contains only the expensive GPU-baked texture pages.
const surfaceArtifactMagic='ZYWORLD2';
function encodeSurfaceArtifact(key,plan,pages){
 if(!validSurfaceCache(pages,plan))throw Error('Invalid surface pages');
 const header=new TextEncoder().encode(JSON.stringify({key,size:plan.size,pages:plan.pages,charts:plan.charts.length}));
 const prefix=new Uint8Array(12);prefix.set(new TextEncoder().encode(surfaceArtifactMagic));new DataView(prefix.buffer).setUint32(8,header.byteLength,true);
 return new Blob([prefix,header,...pages.flat()],{type:'application/octet-stream'});
}
function decodeSurfaceArtifact(buffer,key,plan){
 if(buffer.byteLength<12||new TextDecoder().decode(new Uint8Array(buffer,0,8))!==surfaceArtifactMagic)return null;
 const len=new DataView(buffer).getUint32(8,true);
 if(len>4096||12+len>buffer.byteLength)return null;
 const h=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,12,len))),n=plan.size*plan.size*4;
 if(h.key!==key||h.size!==plan.size||h.pages!==plan.pages||h.charts!==plan.charts.length||buffer.byteLength!==12+len+n*2*plan.pages)return null;
 const pages=[];let offset=12+len;
 for(let p=0;p<plan.pages;p++){pages.push([new Uint8Array(buffer,offset,n),new Uint8Array(buffer,offset+n,n)]);offset+=2*n;}
 return pages;
}
async function readSurfaceArtifact(key,plan){
 if(bakedWorldOptions.get('rebake')==='1'||typeof worldArtifactAvailable==='undefined'||!worldArtifactAvailable||location.protocol==='file:')return null;
 try{
  const res=await fetch('dist/world.bworld',{cache:'no-store'});if(!res.ok)return null;
  return decodeSurfaceArtifact(await res.arrayBuffer(),key,plan);
 }catch(e){console.warn('Portable baked asset skipped',e);return null;}
}
function showSurfaceExport(key,plan,pages){
 if(bakedWorldOptions.get('compile')!=='1')return;
 const button=document.createElement('button');
 button.textContent='导出编译资产 world.bworld';
 Object.assign(button.style,{position:'fixed',top:'12px',left:'12px',zIndex:'10',padding:'10px 14px'});
 button.onclick=()=>{
  const blob=encodeSurfaceArtifact(key,plan,pages),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='world.bworld';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  button.textContent='已生成 world.bworld（保存至 dist/）';
 };
 document.body.appendChild(button);
}
// Scene compiler, stage 2: rasterize surface radiance into two texture arrays.
// Cache format: encoded linear radiance + octahedral normal/roughness/spec strength.
const bakedWorldOptions=new URLSearchParams(location.search);
const bakedWorldEnabled=['baked','fast'].includes(bakedWorldOptions.get('world'))||bakedWorldOptions.get('compile')==='1';
const bakedQualityGuard=bakedWorldOptions.get('world')!=='fast';
let bakedWorld=null,bakedSurfaceProgram=null,bakedWorldStats=null;
const bakedRuntimeVS=vs.replace('uniform mat4 vp;','layout(location=5) in vec3 atlas;out vec2 bakeUV;flat out float bakeLayer;uniform mat4 vp;').replace('C=rgb;M=mat;','C=rgb;M=mat;bakeUV=atlas.xy;bakeLayer=atlas.z;');
const bakedRuntimeFS=`#version 300 es
precision highp float;
in vec3 P,N;flat in float M;in vec2 bakeUV;flat in float bakeLayer;
uniform highp sampler2DArray bakedColor,bakedSpec;
uniform vec3 eye,sun;uniform int mirrorPass;uniform float tideOffset;
out vec4 result;
vec3 decodeNormal(vec2 f){
 vec2 p=f*2.-1.;vec3 n=vec3(p,1.-abs(p.x)-abs(p.y));
 if(n.z<0.)n.xy=(1.-abs(n.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),n.xy));
 return normalize(n);
}
${airGLSL}
${filmGLSL}
void main(){
 if(mirrorPass==1&&P.y<.102+tideOffset)discard;
 vec3 uv=vec3(bakeUV,bakeLayer),c=texture(bakedColor,uv).rgb;
 c=4.*c*c;
 vec4 s=texture(bakedSpec,uv);
 vec3 v=normalize(eye-P);
 if(s.a>.001){
  vec3 n=decodeNormal(s.rg);
  if(M>=48.&&M<=51.)c+=vec3(.020,.023,.019)*s.a*pow(1.-max(0.,dot(n,v)),3.);
  else c+=vec3(.045)*s.a*pow(max(dot(n,normalize(sun+v)),0.),mix(95.,10.,s.b));
 }
 vec4 air=airPath(P-eye,sun,P.y-.10-tideOffset,mirrorPass==1,true);
 c=mix(c,air.rgb,air.a);
 if(mirrorPass==1)result=vec4(pow(clamp(c*.55,0.,1.),vec3(1./2.2)),1.);
 else result=vec4(daylightFilm(c),1.);
}`;
function compiledMesh(data,stride){
 const vao=gl.createVertexArray(),buffer=gl.createBuffer(),count=data.length/stride;
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
 for(const [i,n,off] of [[0,3,0],[1,3,3],[2,3,6],[3,1,9],...(stride===13?[[5,3,10]]:[])]){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,off*4);
 }
 const mesh={vao,buffer,count,ranges:[]};
 for(let first=0;first<count;first+=1536){
  const n=Math.min(1536,count-first),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let k=first*stride;k<(first+n)*stride;k+=stride)for(let a=0;a<3;a++){
   lo[a]=Math.min(lo[a],data[k+a]);hi[a]=Math.max(hi[a],data[k+a]);
  }
  mesh.ranges.push({first,count:n,lo:lo.map(x=>x-.2),hi:hi.map(x=>x+.2)});
 }
 return mesh;
}
function freeCompiledMesh(mesh){if(mesh){gl.deleteVertexArray(mesh.vao);gl.deleteBuffer(mesh.buffer);}}
function makeBakedArray(unit,plan){
 const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);
 gl.texStorage3D(gl.TEXTURE_2D_ARRAY,2,gl.RGBA8,plan.size,plan.size,plan.pages);
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAX_LEVEL,1);
 return t;
}
function bindBakedArrays(textures){
 textures.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);});
}
function finishBakedMips(textures){
 bindBakedArrays(textures);
 textures.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.generateMipmap(gl.TEXTURE_2D_ARRAY);});
}
function makeBakeWriter(){
 const vertex=vs.replace('uniform mat4 vp;','layout(location=5) in vec3 atlas;uniform mat4 vp;').replace('gl_Position=vp*vec4(P,1.);','gl_Position=vec4(atlas.xy*2.-1.,0.,1.);');
 const fragment=fs.replace('300 es\n','300 es\n#define SOLID_SHADER\n#define SURFACE_BAKE\n');
 return program(vertex,fragment);
}
function attachBakePage(fbo,textures,page){
 gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
 textures.forEach((t,i)=>gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,t,0,page));
 gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('surface bake framebuffer incomplete');
}
function renderBakePage(fbo,textures,page,plan,meshes,writer){
 const mesh=compiledMesh(surfaceBakeVertices(meshes,plan,page),13);
 try{
  attachBakePage(fbo,textures,page);
  gl.viewport(0,0,plan.size,plan.size);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  bindLighting(photoLights);
  sceneUniforms(writer,new Float32Array(16),[0,1000,0],photographicSun(),[10000,0,10000],0);
  v3(writer,'shift',zero);gl.bindVertexArray(mesh.vao);gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  // Readback only during compilation, never during roaming.
  const result=[];
  for(let i=0;i<2;i++){
   const bytes=new Uint8Array(plan.size*plan.size*4);
   gl.readBuffer(gl.COLOR_ATTACHMENT0+i);gl.readPixels(0,0,plan.size,plan.size,gl.RGBA,gl.UNSIGNED_BYTE,bytes);result.push(bytes);
  }
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('surface bake/readback failed');
  return result;
 }finally{freeCompiledMesh(mesh);}
}
function uploadBakedPage(textures,page,plan,data){
 for(let i=0;i<2;i++){
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D_ARRAY,textures[i]);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,page,plan.size,plan.size,1,gl.RGBA,gl.UNSIGNED_BYTE,data[i]);
 }
}
async function prepareBakedWorld(){
 if(!bakedWorldEnabled){shoreWorld.sourceVertices=null;quayMeshes[Number(refined)].sourceVertices=null;return;}
 const started=performance.now(),meshes=[shoreWorld,quayMeshes[Number(refined)]];
 let textures=[],fbo=null,writer=null,compiled=[];
 const oldViewport=gl.getParameter(gl.VIEWPORT),oldDepth=gl.isEnabled(gl.DEPTH_TEST);
 try{
  if(gl.getParameter(gl.MAX_DRAW_BUFFERS)<2||gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS)<4)throw Error('GPU does not support the compiler texture layout');
  const size=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const plan=planSurfaceAtlas(meshes,size,4);
  if(!plan.pages||!plan.charts.length)throw Error('no compatible charts');
  bakedSurfaceProgram=program(bakedRuntimeVS,bakedRuntimeFS);
  textures=[makeBakedArray(0,plan),makeBakedArray(1,plan)];
  const key=surfaceCacheKey(plan);
  let cached=await readSurfaceCache(key,plan),pages=[],cacheSource=cached?'indexeddb':null;
  if(!cached){cached=await readSurfaceArtifact(key,plan);if(cached)cacheSource='artifact';}
  if(cached){
   $('startup').textContent='正在加载已编译场景…';
   for(let p=0;p<plan.pages;p++)uploadBakedPage(textures,p,plan,cached[p]);
  }else{
   writer=makeBakeWriter();fbo=gl.createFramebuffer();
   gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
   for(let p=0;p<plan.pages;p++){
    $('startup').textContent='正在编译静态场景 '+(p+1)+' / '+plan.pages+'（首次运行）';
    await new Promise(resolve=>setTimeout(resolve,0));
    pages.push(renderBakePage(fbo,textures,p,plan,meshes,writer));
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   await writeSurfaceCache(key,plan,pages);
  }
  finishBakedMips(textures);
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('GPU surface texture allocation or bake failed');
  for(const [i,mesh] of meshes.entries()){
   const split=splitCompiledSurface(mesh,i,plan);
   compiled.push({source:mesh,baked:compiledMesh(split.baked,13),live:compiledMesh(split.live,10),groups:split.groups});
  }
  bakedWorld={textures,compiled};
  bakedWorldStats={version:surfaceBakeVersion,pages:plan.pages,size,qualityGuard:bakedQualityGuard,groups:compiled.reduce((s,m)=>s+m.groups.length,0),charts:plan.charts.length,eligible:plan.eligible,scale:plan.scale,bakedTriangles:compiled.reduce((s,m)=>s+m.baked.count/3,0),liveTriangles:compiled.reduce((s,m)=>s+m.live.count/3,0),cacheHit:!!cached,cacheSource:cacheSource||'generated',compileMs:Math.round(performance.now()-started),textureMiB:Math.round(plan.pages*size*size*8*1.25/1048576)};
  showSurfaceExport(key,plan,cached||pages);
  console.info('[Baked world]',JSON.stringify(bakedWorldStats));
 }catch(e){
  console.warn('Baked world unavailable; using original renderer.',e);
  for(const t of textures)gl.deleteTexture(t);
  for(const m of compiled){freeCompiledMesh(m.baked);freeCompiledMesh(m.live);}
  bakedWorld=null;bakedWorldStats={error:String(e)};
 }finally{
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  if(fbo)gl.deleteFramebuffer(fbo);if(writer)gl.deleteProgram(writer);
  if(oldDepth)gl.enable(gl.DEPTH_TEST);else gl.disable(gl.DEPTH_TEST);
  gl.viewport(...oldViewport);bindLighting(photoLights);
  for(const m of meshes)m.sourceVertices=null;
 }
}
function drawSurfaceRuns(program,mesh,runs){
 if(!runs.length)return;
 v3(program,'shift',zero);gl.bindVertexArray(mesh.vao);
 for(const r of runs)gl.drawArrays(gl.TRIANGLES,r.first,r.count);
}
function drawCompiledSurfaces(vp,eye,sun,mirror,extraPlanes,liveProgram){
 const p=bakedSurfaceProgram,planes=clipPlanes(vp).concat(extraPlanes);
 const focal=(mirror?mirrorTarget.height:cv.height)/(2*Math.tan((fov+(mirror?.095:0))*.5));
 const selected=bakedWorld.compiled.map(m=>selectSurfaceRuns(m.groups,planes,eye,focal,bakedQualityGuard));
 gl.useProgram(p);m4(p,'vp',vp);v3(p,'eye',eye);v3(p,'sun',sun);v3(p,'shift',zero);
 f1(p,'tideOffset',tideOffset);i1(p,'mirrorPass',Number(mirror));i1(p,'bakedColor',0);i1(p,'bakedSpec',1);
 bindBakedArrays(bakedWorld.textures);
 for(let i=0;i<bakedWorld.compiled.length;i++)drawSurfaceRuns(p,bakedWorld.compiled[i].baked,selected[i].baked);
 gl.useProgram(liveProgram);
 for(let i=0;i<bakedWorld.compiled.length;i++){
  const m=bakedWorld.compiled[i];
  drawSurfaceRuns(liveProgram,m.baked,selected[i].live);
  if(m.live.count)meshDrawVisible(liveProgram,m.live,zero,vp,extraPlanes);
 }
 if(bakedWorldStats)bakedWorldStats[mirror?'lastMirror':'lastMain']={
  bakedTriangles:selected.reduce((s,m)=>s+m.bakedCount/3,0),
  nearLiveTriangles:selected.reduce((s,m)=>s+m.liveCount/3,0),
  draws:selected.reduce((s,m)=>s+m.baked.length+m.live.length,0)
 };
}
// Keep the source vertex arrays untouched for baking, shadows, collisions and close-ups.
// The tier stonework beyond the surveyed 35 m section carries its own UV charts.
// Draw that tail with its original VAO, including the baked lighting attribute.
let shoreDetail=null;
function tierWindow(source){
 const first=source.tiersStart,ranges=[];
 for(const r of source.ranges){
   const start=Math.max(first,r.first),count=r.first+r.count-start;
   if(count>0)ranges.push({first:start,count,lo:r.lo,hi:r.hi});
 }
 return {vao:source.vao,first,count:source.count-first,ranges,bounds:source.bounds};
}
function prepareShoreDetail(){
 if(new URLSearchParams(location.search).get('shoreLod')==='0')return;
 const quay=builder(),pontoons=builder();
 buildMeasuredQuay(quay,4,16);
 buildPontoons(pontoons,true);
 shoreDetail={runs:prepareShoreRuns(shoreWorld),quay:quay.finish(true),pontoon:pontoons.finish(true),tiers:tierWindow(quayMeshes[1])};
}
const shorePasses=[{},{}];
function projectedShoreDensity(eye,bounds,focal){
 let squared=0;
 for(let i=0;i<3;i++){
   const gap=Math.max(0,bounds.lo[i]-eye[i],eye[i]-bounds.hi[i]);
   squared+=gap*gap;
 }
 return focal/Math.sqrt(Math.max(.001,squared));
}
function selectShoreDetail(eye,mirror,height){
 const pass=shorePasses[Number(mirror)];
 if(!shoreDetail)return {quay:null,pontoon:floatMesh};
 const focal=height/(2*Math.tan((fov+(mirror?.095:0))*.5));
 // Conservative closest-point distance to each object. Separate hysteresis
 // for the two lenses prevents the mirror from changing the main view LOD.
 const quayPx=projectedShoreDensity(eye,shoreDetail.quay.bounds,focal);
 const pontoonPx=projectedShoreDensity(eye,floatMesh.bounds,focal);
 pass.focal=focal;
 // A 16-sided sphere of radius .215 m differs by 4.13 mm at its rim.
 // Retain the full profile above a projected error of about 0.8 px.
 pass.quay=quayPx<(pass.quay?195:163)?shoreDetail.quay:null;
 pass.tiers=shoreDetail.tiers;
 // Seen from the lake, the lid bevel is foreshortened. The shoulder,
 // waterline and connector centres still use the original elevations.
 const coarse=pass.pontoon===shoreDetail.pontoon;
 const elevation=Math.abs(eye[1]-dockTop-tideOffset)*pontoonPx/focal;
 const oblique=elevation<(coarse?.38:.30);
 const limit=oblique?(coarse?168:145):(coarse?90:74);
 pass.pontoon=pontoonPx<limit?shoreDetail.pontoon:floatMesh;
 return pass;
}

// Only the longitudinal sampling changes. Full and coarse spans reference
// the same source vertices, including stone tones and the uncut end caps.
function simplifyMoulding(joints,tolerance){
 const keep=[0];
 function split(a,b){
   let worst=tolerance,k=-1;
   const lo=joints[a],hi=joints[b],y=bridgeTop(lo),dy=bridgeTop(hi)-y;
   for(let i=a+1;i<b;i++){
     const predicted=y+dy*(joints[i]-lo)/(hi-lo);
     const error=Math.abs(bridgeTop(joints[i])-predicted);
     if(error>worst){worst=error;k=i;}
   }
   if(k!==-1){split(a,k);split(k,b);}
   else keep.push(b);
 }
 split(0,joints.length-1);
 return keep;
}
function prepareShoreRuns(mesh){
 const runs=[],indices=[],v=mesh.sourceVertices;
 function append(first,count){
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
   for(let i=first*10,end=(first+count)*10;i<end;i+=10)for(let j=0;j<3;j++){
     lo[j]=Math.min(lo[j],v[i+j]);hi[j]=Math.max(hi[j],v[i+j]);
   }
   lo[1]-=.2;hi[1]+=.2;
   const run={lo,hi,first,count};
   runs.push(run);
   return run;
 }
 let cursor=0;
 function plain(end){
   while(cursor<end){
     const n=Math.min(768,end-cursor);
     append(cursor,n);cursor+=n;
   }
 }
 for(const {first,sides,joints} of bridgeMouldings){
   plain(first);
   const stride=sides*6,count=(joints.length-1)*stride;
   const run=append(first,count);
   run.simplified=[false,false];
   run.offset=indices.length;
   const stations=simplifyMoulding(joints,.012);
   for(let k=1;k<stations.length;k++)for(let j=0;j<sides;j++){
      const a=first+stride*stations[k-1]+6*j,b=first+stride*(stations[k]-1)+6*j;
      // waterfront.face reverses each quad before emitting the two triangles.
      indices.push(a,b+1,b+2,a,b+2,a+5);
   }
   run.elements=indices.length-run.offset;
   cursor=first+count;
 }
 plain(mesh.count);
 gl.bindVertexArray(mesh.vao);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices),gl.STATIC_DRAW);
 gl.bindVertexArray(null);
 return runs;
}
function drawShoreRuns(p,planes,eye,mirror,focal){
 const pass=Number(mirror);
 v3(p,'shift',zero);gl.bindVertexArray(shoreWorld.vao);
 let start=0,count=0;
 for(const run of shoreDetail.runs){
   if(!rangeVisible(run,planes))continue;
   if(run.simplified){
     const px=projectedShoreDensity(eye,run,focal);
     run.simplified[pass]=px<(run.simplified[pass]?56:47);
     if(run.simplified[pass]){
       if(count)gl.drawArrays(gl.TRIANGLES,start,count);
       count=0;
       gl.drawElements(gl.TRIANGLES,run.elements,gl.UNSIGNED_INT,run.offset*4);
       continue;
     }
   }
   if(count&&start+count!==run.first){
     gl.drawArrays(gl.TRIANGLES,start,count);count=0;
   }
   if(!count)start=run.first;
   count+=run.count;
 }
 if(count)gl.drawArrays(gl.TRIANGLES,start,count);
}
// Production solid meshes never contain water (9) or wake (23).
// Specialize the same source, not a separately maintained material model.
const solidOptions=new URLSearchParams(location.search);
let solidProgram=null,solidDepthProgram=null;
const solidSpecialize=solidOptions.get('solidShader')!=='0';
// Depth prepass is an opt-in A/B experiment until tested on the user's GPU.
// It deliberately excludes cutout materials, including the analytic railing profile.
const solidPrepass=solidOptions.get('depthPrepass')==='1';
const solidCull=solidOptions.get('solidCull')!=='0';
let solidShaderActive=false,solidPrepassActive=false;
function prepareSolidPass(){

 if(solidSpecialize){
  try{
   solidProgram=program(vs,fs.replace('300 es\n','300 es\n#define SOLID_SHADER\n'));
   main=program(vs,solidOptions.get('waterShader')==='0'?fs:fs.replace('300 es\n','300 es\n#define LAKE_PASS\n'));
   solidShaderActive=true;
  }catch(e){if(solidProgram)gl.deleteProgram(solidProgram);console.warn('Shader specialization failed; using original shader.',e);}
 }
 if(!solidShaderActive)main=solidProgram=program(vs,fs);
 if(solidPrepass){
  try{
   solidDepthProgram=program(vs,`#version 300 es
precision highp float;
in vec3 P;
flat in float M;
uniform int mirrorPass;
uniform float tideOffset;
out vec4 result;
void main(){
 if(mirrorPass==1&&P.y<.102+tideOffset)discard;
 // Skip all branches with opacity tests. The color pass still draws them.
 if(M==8.||M==9.||M==17.||M==18.||M==19.||M==20.||M==21.||M==23.||M==38.)discard;
 result=vec4(0.);
}`);
   solidPrepassActive=true;
  }catch(e){console.warn('Solid depth shader compilation failed; disabling prepass.',e);}
 }
}
function drawSolidGeometry(p,vp,eye,railEye,mirror,detail,compiled=false){
 const planes=solidCull&&mirror?[[0,1,0,-(.102+tideOffset)]]:[];
 if(compiled&&bakedWorld)drawCompiledSurfaces(vp,eye,photographicSun(),mirror,planes,p);
 else if(shoreDetail&&solidCull){
   drawShoreRuns(p,clipPlanes(vp).concat(planes),eye,mirror,detail.focal);
   if(detail.quay&&refined){
     meshDrawVisible(p,detail.quay,zero,vp,planes);
     meshDrawVisible(p,detail.tiers,zero,vp,planes);
   }else meshDrawVisible(p,quayMeshes[Number(refined)],zero,vp,planes);
 }else drawShore(p,vp,planes,solidCull);
 drawBridgeRails(p,railEye,mirror?'reflection':'main',solidCull?vp:null,planes);
 if(solidCull)meshDrawVisible(p,detail.pontoon,zero,vp,planes);
 else meshDraw(p,detail.pontoon,zero);
}
function renderSolidGeometry(vp,eye,sun,ship,railEye,mirror,height){
 const detail=selectShoreDetail(eye,mirror,height);
 // Same vertex shader, geometry, tide, culling and rail LOD in both passes.
 if(solidPrepassActive){
  roamProfile?.phase(mirror?'mirrorDepth':'solidDepth');
  sceneUniforms(solidDepthProgram,vp,eye,sun,ship,Number(mirror));
  i1(solidDepthProgram,'mirrorPass',Number(mirror));
  gl.colorMask(false,false,false,false);
  try{drawSolidGeometry(solidDepthProgram,vp,eye,railEye,mirror,detail);}
  finally{gl.colorMask(true,true,true,true);}
 }
 roamProfile?.phase(mirror?'mirrorGeometry':'solidGeometry');
 const p=solidProgram||main;
 sceneUniforms(p,vp,eye,sun,ship,Number(mirror));i1(p,'mirrorPass',Number(mirror));
 if(solidPrepassActive)gl.depthFunc(gl.LEQUAL);
 try{drawSolidGeometry(p,vp,eye,railEye,mirror,detail,true);}
 finally{if(solidPrepassActive)gl.depthFunc(gl.LESS);}
}
// Debug A/B: ?profile=1&mirrorCull=0 disables only the offscreen-water test.
const mirrorVisibilityCull=new URLSearchParams(location.search).get('mirrorCull')!=='0';
// The water projects world coordinates through the matrix of the last valid
// mirror. Static shore colour remains usable for small changes in viewpoint.
let mirrorPose=null,mirrorHits=0,mirrorDraws=0;
function clearMirrorPose(){mirrorPose=null;}
document.addEventListener('change',clearMirrorPose);
document.addEventListener('input',clearMirrorPose);
document.addEventListener('visibilitychange',clearMirrorPose);
// Reuse the last motion/idle pair. Each target stores only colour and
// depth, never a second pose. Limit the spare to a normal landscape view.
let spareMirror=null;
function switchMirror(width,height){
 const previous=mirrorTarget;
 const reuse=spareMirror?.width===width&&spareMirror.height===height;
 if(!reuse&&spareMirror){
   gl.deleteFramebuffer(spareMirror.buffer);gl.deleteRenderbuffer(spareMirror.depth);gl.deleteTexture(spareMirror.color);
 }
 mirrorTarget=reuse?spareMirror:makeMirrorTarget(width,height);
 spareMirror=null;
 if(previous){
   if(previous.width*previous.height<=800*800)spareMirror=previous;
   else{gl.deleteFramebuffer(previous.buffer);gl.deleteRenderbuffer(previous.depth);gl.deleteTexture(previous.color);}
 }
 clearMirrorPose();
}
function drawLocalMirror(e,view,sun,aspect,right,up){
 if(e[1]<waterLevel+tideOffset+.025)return null;
 const width=Math.max(320,Math.round(800*mirrorScale/16)*16),height=Math.max(96,Math.round(width/aspect));
 if(!mirrorTarget||mirrorTarget.width!==width||mirrorTarget.height!==height){
   switchMirror(width,height);
 }
 const t=mirrorTarget;if(!t)return null;
 const stamp=performance.now(),prev=mirrorPose;
 const sameCapture=prev&&prev.target===t&&prev.tide===tideOffset&&prev.refined===refined&&
   prev.tiles===mapTiles;
 const exactRange=sameCapture&&prev.range===shrubRange;
 if(exactRange&&prev.fov===fov&&prev.aspect===aspect&&
    view.every((v,i)=>v===prev.view[i])&&up.every((v,i)=>v===prev.up[i])&&e.every((v,i)=>v===prev.eye[i])){
    mirrorHits++;return t;
 }
 // The texture stores a static shore, never the moving water. Reproject
 // while the new lens remains inside the overscan. Be more conservative
 // near the waterline, in portrait mode, and when zoomed in.
 // During a quality transition a small change to the shrub radius
 // affects only faded leaves. Still views always converge to the exact pass.
 if(sharpMotion&&sameCapture&&(exactRange||directMotion&&Math.abs(prev.range-shrubRange)<.85)&&
    Math.abs(fov-prev.fov)<.004&&Math.abs(aspect-prev.aspect)<.001){
   const low=directMotion&&detailBudget<.86;
   const angle=(low?.029:.019)*Math.min(1,aspect);
   const cosine=Math.cos(angle);
   const height=Math.max(.08,Math.min(prev.eye[1],e[1])-waterLevel-tideOffset);
   const travel=Math.min(1,height/1.35,fov/.87)*(low?.115:.06);
   const dx=e[0]-prev.eye[0],dy=e[1]-prev.eye[1],dz=e[2]-prev.eye[2];
   if(dot(view,prev.view)>cosine&&dot(up,prev.up)>cosine&&
      dx*dx+dz*dz+4*dy*dy<travel*travel&&stamp-prev.time<(low?96:24)){
     mirrorHits++;return t;
   }
 }
 mirrorDraws++;
 mirrorPose={target:t,tiles:mapTiles,range:shrubRange,refined,time:stamp,tide:tideOffset,eye:e.slice(),view:view.slice(),up:up.slice(),aspect,fov};
 const pivot=[e[0],2*(waterLevel+tideOffset)-e[1],e[2]],direction=[view[0],-view[1],view[2]];
 t.matrix=mm(perspective(fov+.095,aspect,.09,550),look(pivot,add(pivot,direction),[up[0],-up[1],up[2]]));
 roamProfile?.phase('mirrorSetup');
 gl.bindFramebuffer(gl.FRAMEBUFFER,t.buffer);gl.viewport(0,0,t.width,t.height);
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,satellite);
 renderSolidGeometry(t.matrix,pivot,sun,[10000,0,10000],e,true,height);
 roamProfile?.phase('mirrorVegetation');
 drawLandscapeCards(t.matrix,pivot,true);
 drawTreeCards(t.matrix,pivot,direction,[right[0],-right[1],right[2]],true,true);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 return t;
}
const treeCardVS=`#version 300 es
precision highp float;
layout(location=4) in vec4 instancePosition;
layout(location=5) in vec4 instanceStyle;
uniform mat4 vp;uniform vec3 eye,view,right,up,sun;
out vec2 uv;flat out vec3 frame;flat out float tint;
flat out vec4 air;
uniform mediump int mirror,directionalLight;uniform float level;
${airGLSL}

const vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
void main(){
 vec2 c=corners[gl_VertexID];uv=c*.5+.5;
 float s=instancePosition.w;
 vec3 center=instancePosition.xyz+vec3(-instanceStyle.y*.55,2.2*instanceStyle.z,instanceStyle.x*.55)*s;
 vec3 dir=normalize(eye-center);
 float a=atan(dir.x,dir.z)+atan(instanceStyle.y,instanceStyle.x);
 float column=fract(a/6.283185307)*8.;
 float el=asin(clamp(dir.y,-1.,1.));
 float row=clamp((el-.14)/.48,0.,2.);
 frame=vec3(column,row,instanceStyle.z);tint=instanceStyle.w;
 air=airPath(center-eye,sun,center.y-level,mirror==1,directionalLight==1);
 vec3 pos=center+(c.x*right+c.y*up*instanceStyle.z)*s*3.45;
 gl_Position=vp*vec4(pos,1.);
}`;
const treeCardFS=`#version 300 es
precision highp float;
${filmGLSL}
flat in vec4 air;
in vec2 uv;flat in vec3 frame;flat in float tint;
uniform sampler2D atlas;uniform int directionalLight,mirror;
out vec4 color;
vec4 tile(float x,float y){
 return texture(atlas,(vec2(mod(x,8.),y)+mix(vec2(.020),vec2(.980),uv))/vec2(8.,3.));
}
void main(){
 float a=floor(frame.x),b=floor(frame.y),z=min(b+1.,2.);
 float fx=fract(frame.x),fy=fract(frame.y);
 vec4 k=mix(mix(tile(a,b),tile(a+1.,b),fx),mix(tile(a,z),tile(a+1.,z),fx),fy);
 if(k.a<.27)discard;
 vec3 col=pow(clamp(k.rgb/max(.45,k.a),0.,1.),vec3(2.2))*(tint/.55);
 col=mix(col,air.rgb,air.a);
 if(mirror==1){color=vec4(pow(clamp(col*.55,0.,1.),vec3(1./2.2)),1.);return;}
 color=vec4(daylightFilm(col),1.);
}`;
function prepareTreeCards(previous=null){
 const p=previous||program(treeCardVS,treeCardFS),vao=gl.createVertexArray(),buffer=gl.createBuffer();
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(let i=0;i<2;i++){
   gl.enableVertexAttribArray(4+i);gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(4+i,1);
 }
 const tile=128,sun=photographicSun(true),center=[0,2.20,.55],one=[0,0,1,0,1,1];
 instances([one],treeBuffers[0]);lodKey=null;
 const io=bakeMap(tile*8,tile*3,gl.LINEAR_MIPMAP_LINEAR,[0,0,0,0],()=>{
    const orthoVP=ortho(-3.45,3.45,-3.45,3.45,.1,30);
    for(let row=0;row<3;row++)for(let col=0;col<8;col++){
       const h=.14+row*.48,a=col*Math.PI/4;
       const e=add(center,mul([Math.sin(a)*Math.cos(h),Math.sin(h),Math.cos(a)*Math.cos(h)],12));
       gl.viewport(col*tile,row*tile,tile,tile);
        sceneUniforms(vegetationProgram,mm(orthoVP,look(e,center)),e,sun,[10000,0,10000],1,
          {...photoLights,directional:true});
       i1(vegetationProgram,'shadows',0);i1(vegetationProgram,'gi',0);
       for(let j=0;j<3;j++)plantDraw(vegetationProgram,treeModels[0][j],[17,19,18][j],1);
    }
 });
 // Independent reflection impostors, uploaded once.
 const mirrorVAO=gl.createVertexArray(),mirrorBuffer=instances(TREE_LOCATIONS);
 gl.bindVertexArray(mirrorVAO);gl.bindBuffer(gl.ARRAY_BUFFER,mirrorBuffer);
 for(let i=0;i<2;i++){
   gl.enableVertexAttribArray(4+i);gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(4+i,1);
 }
 return {p,vao,buffer,io,count:0,mirrorVAO,mirrorBuffer,mirrorCount:TREE_LOCATIONS.length};
}
function drawTreeCards(vp,e,view,right,mirror=false,proxyAll=false){
 const tree=treeCards;if(!tree)return;
 const {p,io}=tree;
 const count=proxyAll?tree.mirrorCount:tree.count,vao=proxyAll?tree.mirrorVAO:tree.vao;
 if(!count)return;
 gl.useProgram(p);m4(p,'vp',vp);v3(p,'eye',e);v3(p,'view',view);v3(p,'right',right);v3(p,'up',cross(right,view));
 v3(p,'sun',photographicSun());f1(p,'level',waterLevel+tideOffset);
 i1(p,'atlas',14);i1(p,'mirror',Number(mirror));i1(p,'directionalLight',Number(useDirectionalSky()));
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,io);
 gl.bindVertexArray(vao);gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);
}

// Experimental WebGL2 temporal reconstruction. Native selected-quality output,
// independently sized scene samples. No frame generation, no synchronous reads.
const temporalOptions=new URLSearchParams(location.search);
const temporalRequested=temporalOptions.get('temporal')!=='0';
let temporalFailed=false,temporalDrawing=false,temporalScene=null,temporalHistories=[],temporalIndex=0;
let temporalProgram=null,temporalPrevious=null,temporalFrameNumber=0,temporalFrames=0,temporalResets=0,temporalWasActive=false;
let temporalResetReason='initial';
function temporalEnabled(){return temporalRequested&&!temporalFailed;}
function invalidateTemporal(reason='scene changed'){
 temporalPrevious=null;temporalFrameNumber=0;temporalResets++;temporalResetReason=reason;
}
function inverseMatrix4(a){
 // Gauss-Jordan, column-major input/output. One inverse per submitted scene.
 const r=Array.from({length:4},(_,i)=>Array.from({length:8},(_,j)=>j<4?a[j*4+i]:Number(j-4===i)));
 for(let i=0;i<4;i++){
  let k=i;for(let j=i+1;j<4;j++)if(Math.abs(r[j][i])>Math.abs(r[k][i]))k=j;
  if(Math.abs(r[k][i])<1e-12)throw Error('Singular camera matrix');
  [r[i],r[k]]=[r[k],r[i]];
  const p=r[i][i];for(let j=0;j<8;j++)r[i][j]/=p;
  for(let k=0;k<4;k++)if(k!==i){const q=r[k][i];for(let j=0;j<8;j++)r[k][j]-=q*r[i][j];}
 }
 return new Float32Array(Array.from({length:16},(_,i)=>r[i%4][4+Math.floor(i/4)]));
}
function halton(n,base){let v=0,f=1;while(n>0){f/=base;v+=f*(n%base);n=Math.floor(n/base);}return v;}
function temporalJitter(index,w,h){const i=index%16+1;return [2*(halton(i,2)-.5)/w,2*(halton(i,3)-.5)/h];}
const temporalFS=`#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D currentColor,currentDepth,historyColor,historyMeta;
uniform mat4 inverseCurrentVP,previousVP;
uniform vec2 outputSize,sceneSize,jitter;
uniform float currentNear,previousNear;
uniform int historyValid;
layout(location=0)out vec4 resolved;
layout(location=1)out vec4 metadata;
const float farPlane=1000.;
float linearZ(float z,float n){return n*farPlane/max(.00001,farPlane-z*(farPlane-n));}
vec3 packDepth(float d){
 uint v=uint(min(16777215.,floor(clamp(d,0.,1.)*16777215.+.5)));
 return vec3(float((v>>16u)&255u),float((v>>8u)&255u),float(v&255u))/255.;
}
float unpackDepth(vec3 c){
 vec3 k=floor(c*255.+.5);
 return dot(k,vec3(65536.,256.,1.))/16777215.;
}
ivec2 bounded(ivec2 p){return clamp(p,ivec2(0),ivec2(sceneSize)-1);}
vec4 sampleCurrent(ivec2 p){return texelFetch(currentColor,bounded(p),0);}
float sampleDepth(ivec2 p){return texelFetch(currentDepth,bounded(p),0).r;}
void main(){
 vec2 uv=gl_FragCoord.xy/outputSize;
 // P[8/9] moves projected NDC by minus jitter; sample there to recover
 // the unjittered output ray.
 vec2 suv=clamp(uv-jitter*.5,vec2(.5)/sceneSize,vec2(1.)-vec2(.5)/sceneSize);
 ivec2 p=ivec2(suv*sceneSize);
 vec4 c=texture(currentColor,suv),center=sampleCurrent(p);
 float d=sampleDepth(p),z=linearZ(d,currentNear);
 vec4 l=sampleCurrent(p+ivec2(-1,0)),r=sampleCurrent(p+ivec2(1,0)),u=sampleCurrent(p+ivec2(0,1)),b=sampleCurrent(p+ivec2(0,-1));
 vec3 mn=min(center.rgb,min(min(l.rgb,r.rgb),min(u.rgb,b.rgb)));
 vec3 mx=max(center.rgb,max(max(l.rgb,r.rgb),max(u.rgb,b.rgb)));
 float reactive=1.-min(center.a,min(min(l.a,r.a),min(u.a,b.a)));
 float dx=max(abs(linearZ(sampleDepth(p+ivec2(1,0)),currentNear)-z),abs(linearZ(sampleDepth(p-ivec2(1,0)),currentNear)-z));
 float dy=max(abs(linearZ(sampleDepth(p+ivec2(0,1)),currentNear)-z),abs(linearZ(sampleDepth(p-ivec2(0,1)),currentNear)-z));
 float edge=smoothstep(.025+z*.008,.08+z*.035,max(dx,dy));
 // Modest bounded contrast recovery on fresh samples, never recursively
 // sharpen accumulated history.
 vec3 avg=(l.rgb+r.rgb+u.rgb+b.rgb)*.25;
 // Favor an actual raster sample when jitter places it near this output pixel.
 float sampleConfidence=1.-smoothstep(.10,.65,length(suv*sceneSize-vec2(p)-.5));
 vec3 fresh=clamp(mix(c.rgb,center.rgb,sampleConfidence*.8)+(center.rgb-avg)*.12*(1.-edge),mn,mx);
 float weight=0.;
 vec3 old=fresh;
 bool staticSurface=d<.9999999&&reactive<.1;
 if(historyValid==1&&staticSurface){
  vec4 world=inverseCurrentVP*vec4(suv*2.-1.,d*2.-1.,1.);
  if(abs(world.w)>1e-8){
   vec4 prev=previousVP*vec4(world.xyz/world.w,1.);
   if(prev.w>0.){
    vec3 ndc=prev.xyz/prev.w;
    vec2 huv=ndc.xy*.5+.5;
    float expected=ndc.z*.5+.5;
    if(all(greaterThan(huv,vec2(.5)/outputSize))&&all(lessThan(huv,vec2(1.)-vec2(.5)/outputSize))&&expected>0.&&expected<1.){
     ivec2 hp=clamp(ivec2(huv*outputSize),ivec2(0),ivec2(outputSize)-1);
     vec4 meta=texelFetch(historyMeta,hp,0);
     float ez=linearZ(expected,previousNear),hz=linearZ(unpackDepth(meta.rgb),previousNear);
     float depthError=abs(hz-ez),threshold=.035+ez*.012;
     if(meta.a>.9&&depthError<threshold){
      vec3 h=texture(historyColor,huv).rgb;
      vec3 margin=vec3(.015)+.06*(mx-mn);
      old=clamp(h,mn-margin,mx+margin);
      float colorError=length(h-old);
      float motion=length((huv-uv)*outputSize);
      weight=mix(.92,.68,sampleConfidence)*(1.-.78*edge)*(1.-smoothstep(.03,.22,colorError))*(1.-.55*smoothstep(10.,80.,motion));
      weight*=1.-smoothstep(threshold*.5,threshold,depthError);
      // At full resolution keep fine current-frame detail during turns.
      if(sceneSize.x>=outputSize.x-.5)weight*=mix(.88,.42,smoothstep(.35,4.,motion));
     }
    }
   }
  }
 }
 resolved=vec4(mix(fresh,old,weight),1.);
 metadata=vec4(packDepth(d),staticSurface&&edge<.9?1.:0.);
}`;
function temporalTexture(w,h,format,external,type,filter){
 const t=gl.createTexture();
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,external,type,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 return t;
}
function freeTemporalTarget(t){if(!t)return;gl.deleteFramebuffer(t.buffer);gl.deleteTexture(t.color);gl.deleteTexture(t.depth||t.meta);}
function makeTemporalTarget(w,h,history=false){
 const t={buffer:gl.createFramebuffer(),width:w,height:h};
 try{
  t.color=temporalTexture(w,h,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.LINEAR);
  if(history)t.meta=temporalTexture(w,h,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.NEAREST);
  else t.depth=temporalTexture(w,h,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER,t.buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.color,0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,history?gl.COLOR_ATTACHMENT1:gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,history?t.meta:t.depth,0);
  gl.drawBuffers(history?[gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]:[gl.COLOR_ATTACHMENT0]);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Temporal framebuffer incomplete');
  return t;
 }catch(e){freeTemporalTarget(t);throw e;}
 finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);}
}
function releaseTemporal(){
 freeTemporalTarget(temporalScene);temporalScene=null;
 for(const t of temporalHistories)freeTemporalTarget(t);temporalHistories=[];
}
function prepareTemporalFrame(w,h,projection,e,view,up,near,now){
 const active=!directMotion&&temporalEnabled()&&(responsiveActive(now)||renderScale<.999);
 if(!active){
  if(temporalWasActive){invalidateTemporal('idle transition');phase=0;previousPose=[];}
  temporalWasActive=false;return null;
 }
 try{
  if(!temporalProgram)temporalProgram=program(skyVS,temporalFS);
  const sw=Math.max(1,Math.round(w*renderScale)),sh=Math.max(1,Math.round(h*renderScale));
  if(!temporalScene||temporalScene.width!==sw||temporalScene.height!==sh){
   freeTemporalTarget(temporalScene);temporalScene=null;temporalScene=makeTemporalTarget(sw,sh);
   // Output-size histories remain valid across internal resolution changes.
  }
  if(!temporalHistories.length||temporalHistories[0].width!==w||temporalHistories[0].height!==h){
   for(const t of temporalHistories)freeTemporalTarget(t);temporalHistories=[];
   temporalHistories.push(makeTemporalTarget(w,h,true));temporalHistories.push(makeTemporalTarget(w,h,true));
   temporalIndex=0;invalidateTemporal('output resize');
  }
  if(!temporalWasActive){invalidateTemporal('motion transition');phase=0;previousPose=[];}
  temporalWasActive=true;
  const vm=look(e,add(e,view),up),stableVP=mm(projection,vm);
  if(temporalPrevious&&(Math.hypot(...sub(e,temporalPrevious.eye))>4||dot(view,temporalPrevious.view)<.65||Math.abs(fov-temporalPrevious.fov)>.12))invalidateTemporal('camera discontinuity');
  const jitter=temporalJitter(temporalFrameNumber++,sw,sh);
  if(sharpMotion){jitter[0]*=.58;jitter[1]*=.58;}
  projection[8]=jitter[0];projection[9]=jitter[1];
  const vp=mm(projection,vm);
  return {scene:temporalScene,width:sw,height:sh,w,h,stableVP,inv:inverseMatrix4(vp),jitter,near,eye:e.slice(),view:view.slice(),fov};
 }catch(e){
  console.warn('Temporal reconstruction disabled; using original low-latency path.',e);
  temporalFailed=true;releaseTemporal();invalidateTemporal('fallback');temporalWasActive=false;
  projection[8]=projection[9]=0;bindLighting(photoLights);return null;
 }
}
function resolveTemporal(frame){
 const old=temporalHistories[temporalIndex],next=temporalHistories[1-temporalIndex],p=temporalProgram;
 gl.bindFramebuffer(gl.FRAMEBUFFER,next.buffer);gl.viewport(0,0,frame.w,frame.h);
 gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(p);gl.bindVertexArray(empty);
 // Units 3..6 are restored by bindLighting before the next scene draw.
 for(const [i,[name,tex]] of [['currentColor',frame.scene.color],['currentDepth',frame.scene.depth],['historyColor',old.color],['historyMeta',old.meta]].entries()){
  gl.activeTexture(gl.TEXTURE0+3+i);gl.bindTexture(gl.TEXTURE_2D,tex);i1(p,name,3+i);
 }
 m4(p,'inverseCurrentVP',frame.inv);m4(p,'previousVP',temporalPrevious?.stableVP||frame.stableVP);
 gl.uniform2f(u(p,'outputSize'),frame.w,frame.h);gl.uniform2f(u(p,'sceneSize'),frame.width,frame.height);
 gl.uniform2f(u(p,'jitter'),...frame.jitter);f1(p,'currentNear',frame.near);f1(p,'previousNear',temporalPrevious?.near||frame.near);
 i1(p,'historyValid',Number(!!temporalPrevious));gl.drawArrays(gl.TRIANGLES,0,3);
 gl.bindFramebuffer(gl.READ_FRAMEBUFFER,next.buffer);gl.readBuffer(gl.COLOR_ATTACHMENT0);
 gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
 gl.blitFramebuffer(0,0,frame.w,frame.h,0,0,frame.w,frame.h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.DEPTH_TEST);
 temporalIndex=1-temporalIndex;temporalPrevious=frame;temporalFrames++;
}
function temporalStats(){
 return {requested:temporalRequested,enabled:temporalEnabled(),active:temporalWasActive,frames:temporalFrames,resets:temporalResets,lastReset:temporalResetReason,
  historyValid:!!temporalPrevious,output:[cv.width,cv.height],internal:!temporalWasActive&&!(directMotion&&useMotionEdges&&!edgeFailed&&phase===0)?[cv.width,cv.height]:temporalScene?[temporalScene.width,temporalScene.height]:null};
}

// Native-pixel motion path. Reuse the scene attachment but skip jitter,
// full-size history reads, depth reprojection, metadata writes and final blit.
let edgeProgram=null,edgeFailed=false;
const useMotionEdges=temporalOptions.get('edges')!=='0';
// One bilinear fetch. Shift its weights towards the nearest source sample
// with a monotonic cubic, retaining continuity as thin silhouettes move.
const upscaleFS=`#version 300 es
precision highp float;
uniform highp sampler2D frame;
uniform vec2 outputSize;
out vec4 result;
void main(){
 vec2 sz=vec2(textureSize(frame,0)),uv=gl_FragCoord.xy/outputSize;
 vec2 f=fract(uv*sz-.5);
 vec2 delta=f*(1.-f)*(2.*f-1.);
 result=vec4(texture(frame,uv+.85*delta/sz).rgb,1.);
}`;
let upscaleProgram=null;
const edgeFS=`#version 300 es
precision highp float;
uniform highp sampler2D frame;
uniform vec2 outputSize;
out vec4 result;
float lum(vec3 c){return dot(c,vec3(.25,.63,.12));}
void main(){
 vec2 px=1./vec2(textureSize(frame,0)),uv=gl_FragCoord.xy/outputSize;
 vec3 c=texture(frame,uv).rgb;
 float x=lum(c),a=lum(textureOffset(frame,uv,ivec2(-1,0)).rgb),
 b=lum(textureOffset(frame,uv,ivec2(1,0)).rgb),
 l=lum(textureOffset(frame,uv,ivec2(0,-1)).rgb),
 r=lum(textureOffset(frame,uv,ivec2(0,1)).rgb);
 float hi=max(max(a,b),max(l,r)),lo=min(min(a,b),min(l,r));
 vec2 g=vec2(b-a,r-l);
 float contrast=max(hi,x)-min(lo,x);
 if(contrast<max(.048,.105*hi)||dot(g,g)<.002){result=vec4(c,1.);return;}
 vec2 dir=normalize(vec2(g.y,-g.x));
 vec2 offset=dir*px*.715;
 vec3 along=.5*(texture(frame,uv-offset).rgb+texture(frame,uv+offset).rgb);
 // Preserve one-pixel lines and high frequency surface grain.
 float diagonal=2.*abs(dir.x*dir.y);
 float amount=smoothstep(.052,.205,contrast)*(.12+.72*diagonal);
 result=vec4(mix(c,along,amount),1.);
}`;
const nativeMotion=temporalOptions.get('native')==='1';
function motionPixelScale(w,h,budget){
 if(nativeMotion)return 1;
 if(budget>=.86||w*h<=1048576)return 1;
 // Discrete steps prevent reallocations on normal frame-to-frame fluctuations.
 const floor=Math.max(.72,Math.sqrt(1048576/(w*h)));
 return Math.max(floor,budget<.61?.72:budget<.76?.83:.93);
}
function prepareEdges(w,h){
 if(!directMotion||!useMotionEdges||edgeFailed)return null;
 const scale=motionPixelScale(w,h,detailBudget);
 w=Math.round(w*scale);h=Math.round(h*scale);
 try{
  if(w<cv.width||h<cv.height){
   if(!upscaleProgram)upscaleProgram=program(skyVS,upscaleFS);
  }else if(!edgeProgram)edgeProgram=program(skyVS,edgeFS);
  if(!temporalScene||temporalScene.width!==w||temporalScene.height!==h){
   freeTemporalTarget(temporalScene);temporalScene=null;
   temporalScene=makeTemporalTarget(w,h);
  }
  return temporalScene;
 }catch(err){edgeFailed=true;console.warn('Motion edge filtering unavailable',err);return null;}
}
function resolveEdges(target){
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.disable(gl.DEPTH_TEST);
 gl.viewport(0,0,cv.width,cv.height);
 const resolve=target.width<cv.width||target.height<cv.height?upscaleProgram:edgeProgram;
 gl.useProgram(resolve);gl.bindVertexArray(empty);
 gl.uniform2f(u(resolve,'outputSize'),cv.width,cv.height);
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,target.color);
 i1(resolve,'frame',3);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
}
// Deterministic continuous translation/heading benchmark, not vessel dynamics.
// An open-water path near the dock is selected from the actual lake polygon.
const voyageEnabled=new URLSearchParams(location.search).get('voyage')==='1';
let voyageStart=null,voyageRoute=null;
function voyageCandidate(){
 const center=dockWorld(9,17.1);
 for(const radius of [6,4,2,1]){
  let safe=true;
  for(let i=0;i<96;i++){const a=i*Math.PI/48,x=center[0]+radius*Math.cos(a),z=center[1]+radius*Math.sin(a);const [u,v]=dockLocal(x,z);
   if(!isWater(x,z)||onFloat(u,v)||!boatCanMove(x,z,waterLevel+tideOffset+1.675)){safe=false;break;}
  }
  if(safe)return {center,radius};
 }
 return {center,radius:.25};
}
function voyageCamera(now){
 if(!voyageRoute)voyageRoute=voyageCandidate();
 if(voyageStart===null)voyageStart=now;
 fov=settings.fov*Math.PI/180;
 const {center,radius}=voyageRoute,t=(now-voyageStart)*.001,a=t*1.25/radius;
 const e=[center[0]+radius*Math.cos(a),waterLevel+1.65+.025*Math.sin(t*1.1),center[1]+radius*Math.sin(a)];
 // Look roughly along the shore with a slow heading change, not a teleport.
 const target=dockWorld(0,-4),dx=target[0]-e[0],dz=target[1]-e[2];
 const yaw=Math.atan2(-dx,-dz)+.32*Math.sin(t*.24),pitch=-.035+.012*Math.sin(t*.7);
 const view=[-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
 const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(right,view);
 eye=e;heading=yaw;feet=[e[0],waterLevel,e[2]];
 if(!$('capture').hidden)$('capture').hidden=true;
 return {e,view,right,up};
}
// Eight subpixel samples over consecutive still frames. Navigation bypasses
// the history entirely, so moving the camera cannot drag an old view along.
let stillFrame=null,stillHistory=null,resolveProgram=null,previousPose=[],phase=0;
let waterHeld=false;
function resetExposure(){waterHeld=false;phase=0;previousPose=[];invalidateTemporal();}
function beginSample(w,h,e,view,projection,up){
  const pose=[...e,...view,...up,fov,w,h,mapTiles];
  const stationary=pose.every((x,i)=>Math.abs(x-previousPose[i])<1e-7);
  previousPose=pose;
  if(!stationary){phase=0;return false;}
  if(!stillFrame||!stillHistory||stillFrame.width!==w||stillFrame.height!==h){
    for(const target of [stillFrame,stillHistory])if(target){
      gl.deleteTexture(target.color);gl.deleteFramebuffer(target.buffer);
      if(target.depth)gl.deleteRenderbuffer(target.depth);
    }
    stillFrame=makeMirrorTarget(w,h);
    stillHistory=makeMirrorTarget(w,h);
    if(!stillFrame||!stillHistory){resetExposure();return false;}
    gl.bindFramebuffer(gl.FRAMEBUFFER,stillHistory.buffer);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,null);
    gl.deleteRenderbuffer(stillHistory.depth);stillHistory.depth=null;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(!resolveProgram)resolveProgram=program(skyVS,`#version 300 es
      precision highp float;
      uniform sampler2D frame;uniform float weight;out vec4 result;
      void main(){result=vec4(texelFetch(frame,ivec2(gl_FragCoord.xy),0).rgb,weight);}`);
  }
  const offsets=[[1,-3],[-1,3],[5,1],[-3,-5],[-5,5],[-7,-1],[3,7],[7,-7]];
  const [x,y]=offsets[Math.min(phase,7)];
  projection[8]=x/(8*w);projection[9]=y/(8*h);
  return true;
}
function finishSample(w,h){
  gl.bindFramebuffer(gl.FRAMEBUFFER,stillHistory.buffer);
  gl.disable(gl.DEPTH_TEST);
  gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,stillFrame.color);
  gl.useProgram(resolveProgram);i1(resolveProgram,'frame',13);
  f1(resolveProgram,'weight',1/++phase);
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ZERO);
  gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
  gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
}

document.addEventListener('change',resetExposure);
document.addEventListener('input',resetExposure);
// Opt-in diagnostic: ?profile=1. All timer queries are sequential, never nested.
const roamProfile=(()=>{
 if(new URLSearchParams(location.search).get('profile')!=='1')return null;
 let ext=null,pending=[],active=null,previous=null,rows=[],gpuRows=[],last=0,index=0,history=[];
 const groups={
  mirror:['mirrorSetup','mirrorDepth','mirrorGeometry','mirrorVegetation'],
  main:['mainSetup','solidDepth','solidGeometry','landscapeCards','water','farGround','sky','treeMeshes','grass','treeCards','resolve','temporalResolve']
 };
 function poll(){
  if(!ext)return;
  if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
   for(const q of pending)q.queries.forEach(t=>gl.deleteQuery(t.id));
   pending=[];gpuRows=[];return;
  }
  while(pending.length&&pending[0].queries.every(t=>gl.getQueryParameter(t.id,gl.QUERY_RESULT_AVAILABLE))){
   const q=pending.shift(),r={mode:q.mode,mirrorVisible:q.mirrorVisible};
   for(const {name,id} of q.queries){r[name]=gl.getQueryParameter(id,gl.QUERY_RESULT)/1e6;gl.deleteQuery(id);}
   // Absent phases were not executed, not failed measurements. Incomplete frames are discarded.
   for(const [key,names] of Object.entries(groups))r[key]=names.reduce((sum,n)=>sum+(r[n]||0),0);
   r.total=r.mirror+r.main;gpuRows.push(r);
  }
 }
 function summary(list,key){
  const a=list.map(x=>x[key]).filter(Number.isFinite).sort((a,b)=>a-b);
  if(!a.length)return null;
  const round=x=>Math.round(x*100)/100;
  return {n:a.length,median:round(a[Math.floor((a.length-1)*.5)]),p95:round(a[Math.ceil(a.length*.95)-1]),max:round(a.at(-1))};
 }
 function report(){
  const out={};
  for(const mode of ['reuse','settling','moving']){
   const r=rows.filter(x=>x.mode===mode),g=gpuRows.filter(x=>x.mode===mode);
   if(!r.length&&!g.length)continue;
   const stages={};
   for(const name of [...groups.mirror,...groups.main]){
    const stats=summary(g,name);if(stats)stages[name]=stats;
   }
   out[mode]={
    frames:r.length,frameMs:summary(r,'frame'),fps:r.length?Math.round(1000*r.length/Math.max(1,r.reduce((s,x)=>s+x.frame,0))*10)/10:null,
    mirrorVisiblePct:r.length?Math.round(100*r.filter(x=>x.mirrorVisible).length/r.length):null,
    cpuMs:{camera:summary(r,'camera'),vegetationSelect:summary(r,'vegetation'),reflection:summary(r,'reflection'),main:summary(r,'main'),map:summary(r,'map')},
    gpuMs:{reflection:summary(g,'mirror'),main:summary(g,'main'),total:summary(g,'total'),stages}
   };
  }
  const record={version:6,temporal:temporalStats(),voyage:voyageEnabled,responsiveness:responsiveStats(),bakedWorld:bakedWorldStats?JSON.parse(JSON.stringify(bakedWorldStats)):null,solidShader:solidShaderActive,depthPrepass:solidPrepassActive,solidCull,canvas:[cv.width,cv.height],quality:settings.quality,fov:Math.round(fov*180/Math.PI*10)/10,mirrorCull:mirrorVisibilityCull,report:out};
  history.push(record);if(history.length>60)history.shift();
  console.log('[Roaming profile v6] ms',JSON.stringify(record));
  rows=[];gpuRows=[];
 }
 function closeStage(){
  if(active?.open){gl.endQuery(ext.TIME_ELAPSED_EXT);active.open=false;}
 }
 function phase(name){
  if(!active?.sample)return;
  closeStage();
  if(active.failed)return;
  const id=gl.createQuery();
  if(!id){active.failed=true;return;}
  active.queries.push({name,id});
  gl.beginQuery(ext.TIME_ELAPSED_EXT,id);active.open=true;
 }
 // DevTools: copy(JSON.stringify(roamingProfileReports(),null,2))
 window.roamingProfileReports=()=>history.slice();
 return {
  begin(now,elapsed){
   if(index===0){
    ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');last=now;
    console.info('Roaming profile v6 active; GPU timer:',!!ext,'Export: copy(JSON.stringify(roamingProfileReports()))');
   }
   // rAF interval belongs to the preceding submitted frame, not the new pose.
   if(previous&&elapsed>0&&elapsed<1){previous.frame=elapsed*1000;rows.push(previous);}
   previous=null;index++;poll();
   active={mark:performance.now(),mode:'moving',mirrorVisible:false,queries:[],sample:!!ext&&pending.length<2&&index%8===0,open:false,failed:false};
  },
  camera(){active.camera=performance.now()-active.mark;active.mark=performance.now();},
  vegetation(reuse,accumulate,mirrorVisible){
   active.mode=reuse?'reuse':accumulate?'settling':'moving';active.mirrorVisible=mirrorVisible;
   active.vegetation=performance.now()-active.mark;active.mark=performance.now();
  },
  phase,
  reflection(){closeStage();active.reflection=performance.now()-active.mark;active.mark=performance.now();},
  main(){
   closeStage();
   if(active.failed){active.queries.forEach(t=>gl.deleteQuery(t.id));}
   else if(active.queries.length)pending.push({queries:active.queries,mode:active.mode,mirrorVisible:active.mirrorVisible});
   active.main=performance.now()-active.mark;active.mark=performance.now();
  },
  end(now){
   active.map=performance.now()-active.mark;previous=active;active=null;
   if(now-last>=5000){report();last=now;}
  }
 };
})();
// Deadline-driven rendering for the baked-world experiment.
// Keep the most recent input, bound GPU submissions, never wait synchronously.
const responsiveOptions=new URLSearchParams(location.search);
const responsiveEnabled=responsiveOptions.get('latency')!=='0';
const responsiveQueueEnabled=responsiveEnabled&&responsiveOptions.get('queue')!=='0';
const responsiveAdaptive=responsiveEnabled&&responsiveOptions.get('adaptive')!=='0';
const responsiveTarget=Math.max(30,Math.min(144,Number(responsiveOptions.get('fps'))||60));
const forcedScale=responsiveOptions.has('motionScale')?Math.max(.3,Math.min(1,Number(responsiveOptions.get('motionScale'))||1)):null;
function createFrameBudget(target=60){
 const goal=1000/target;
 let scale=1,idleStart=null,windowStart=0,lastChange=0,intervals=[],ready=0,good=0;
 let gap=0,misses=0,severe=0,lastRaise=-Infinity,retryAfter=0;
 function clearWindow(now){
   windowStart=now;intervals.length=0;ready=0;
 }
 return {
  reset(now){
    scale=1;idleStart=null;lastChange=now;gap=misses=severe=good=retryAfter=0;
    lastRaise=-Infinity;clearWindow(now);
  },
  observe(now,elapsed,busy,active,queueClear=false){
   if(!windowStart)windowStart=now;
   if(!active){
    // Preserve the learned budget for the next gesture.
    if(idleStart===null)idleStart=now;
    clearWindow(now);gap=misses=severe=good=0;
    return now-idleStart>=400?1:scale;
   }
   if(idleStart!==null){idleStart=null;clearWindow(now);return scale;}
   // A skipped callback is already included in the next submitted interval.
   // Counting skips separately would penalize 80 fps on a 165 Hz display.
   if(elapsed>0)gap+=elapsed;
   if(busy)return scale;
   misses=gap>goal*1.52&&gap<250?misses+1:0;
   severe=gap>goal*3&&gap<1000?severe+1:0;
   if(gap>0&&gap<250){
    intervals.push(gap);
    if(queueClear)ready++;
   }
   gap=0;
   // A heavy view can take seconds to descend through six budget steps.
   // Require six consecutive misses so an isolated shader compile or GC
   // cannot switch the renderer. Jump to an existing tier, never below it.
   if(scale>.6&&(misses>=6||severe>=3)){
    if(now-lastRaise<1800)retryAfter=now+6000;
    scale=(severe>=3||scale<=.75)?.6:.75;
    lastChange=now;good=misses=severe=0;clearWindow(now);return scale;
   }
   if(now-windowStart<600||intervals.length<8)return scale;
   const values=intervals.sort((a,b)=>a-b);
   const mean=values.reduce((a,b)=>a+b,0)/values.length;
   const p90=values[Math.ceil(values.length*.9)-1];
   const overload=mean>goal*1.08||p90>goal*1.45;
   // At refresh lock the callback cannot arrive any faster. Use the fences
   // already polled for queue control, without waiting or issuing GPU queries.
   const atRefresh=mean<=goal*1.025&&p90<=goal*1.08&&ready>=values.length*.93;
   const headroom=mean<goal*.83&&p90<goal*1.12;
   if(overload&&now-lastChange>=600){
    if(now-lastRaise<1800)retryAfter=now+6000;
    const next=Math.max(.45,Math.round((scale-.1)*100)/100);
    if(next!==scale){scale=next;lastChange=now;}
    good=0;
   }else if(scale<1&&(headroom||atRefresh)&&now>=retryAfter){
    good++;
    if(good>=3&&now-lastChange>=1800){
     scale=Math.min(1,Math.round((scale+.1)*100)/100);
     lastChange=lastRaise=now;good=0;
    }
   }else good=0;
   clearWindow(now);return scale;
  },
  get scale(){return scale;}
 };
}
// Keep main geometry at the selected resolution. Shed secondary work first.
const sharpMotion=forcedScale===null&&responsiveOptions.get('motion')!=='legacy';
let detailBudget=1,directMotion=false;
const frameBudget=createFrameBudget(responsiveTarget);
const gpuFrames=[];
let queueAvailable=responsiveQueueEnabled,renderScale=1,mirrorScale=1,lastActivity=0,lastInputStamp=0;
let lastCallback=0,lastSubmitted=0,submittedFrames=0,skippedFrames=0,completedFrames=0;
let fenceLatency=[],inputSubmitAge=[],callbackIntervals=[],submittedIntervals=[];
function markRoamInput(stamp=performance.now()){
 lastActivity=performance.now();
 if(Number.isFinite(stamp)&&stamp>=0&&stamp<=lastActivity+1)lastInputStamp=stamp;
}
function responsiveActive(now){
 return voyageEnabled||now-lastActivity<900||(!screen&&document.pointerLockElement===cv&&(
 keys.has('KeyW')||keys.has('KeyA')||keys.has('KeyS')||keys.has('KeyD')||
 keys.has('Space')||flying&&(keys.has('ShiftLeft')||keys.has('ShiftRight'))||
 !flying&&!grounded||Math.hypot(...velocity)>.02));
}
function clearGPUFrames(){
 for(const q of gpuFrames)gl.deleteSync(q.sync);
 gpuFrames.length=0;
}
function pollGPUFrames(now){
 if(!queueAvailable)return;
 while(gpuFrames.length){
  const q=gpuFrames[0],state=gl.clientWaitSync(q.sync,0,0);
  if(state===gl.TIMEOUT_EXPIRED)break;
  if(state===gl.WAIT_FAILED){clearGPUFrames();queueAvailable=false;console.warn('GPU fence unavailable; queue guard disabled');break;}
  if(state!==gl.ALREADY_SIGNALED&&state!==gl.CONDITION_SATISFIED)break;
  gl.deleteSync(q.sync);gpuFrames.shift();completedFrames++;
  fenceLatency.push(Math.max(0,now-q.time));if(fenceLatency.length>240)fenceLatency.shift();
 }
}
function responsiveBegin(now){
 if(!responsiveEnabled)return true;
 const interval=lastCallback?now-lastCallback:0;lastCallback=now;
 if(interval>0&&interval<250){callbackIntervals.push(interval);if(callbackIntervals.length>240)callbackIntervals.shift();}
 pollGPUFrames(now);
 // Two unfinished submissions at most. Do not enqueue a third stale pose.
 const busy=queueAvailable&&gpuFrames.length>=2;
 const active=responsiveActive(now);
 const next=forcedScale!==null?(active?forcedScale:1):responsiveAdaptive?
   frameBudget.observe(now,interval,busy,active,queueAvailable&&gpuFrames.length===0):1;
 if(busy){skippedFrames++;return false;}
 detailBudget=next;
 renderScale=sharpMotion?1:next;
 // Hysteresis prevents switching history on and off at the budget boundary.
 directMotion=sharpMotion&&active&&next<(directMotion?.95:.86);
 // The cached planar pass has an independent resolution budget.
 mirrorScale=active?(sharpMotion?(next<.68?.5:next<.9?.75:1):Math.max(.55,next)):1;
 return true;
}
function responsiveEnd(){
 if(!responsiveEnabled)return;
 const now=performance.now();
 if(lastSubmitted){const gap=now-lastSubmitted;if(gap<500){submittedIntervals.push(gap);if(submittedIntervals.length>240)submittedIntervals.shift();}}
 lastSubmitted=now;submittedFrames++;
 if(lastInputStamp&&now-lastInputStamp<250){inputSubmitAge.push(now-lastInputStamp);if(inputSubmitAge.length>240)inputSubmitAge.shift();lastInputStamp=0;}
 if(queueAvailable){
  const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(sync){gpuFrames.push({sync,time:now});gl.flush();}
  else{clearGPUFrames();queueAvailable=false;}
 }
}
function metric(a){
 if(!a.length)return null;
 const sorted=a.slice().sort((a,b)=>a-b),r=x=>Math.round(x*100)/100;
 return {n:a.length,median:r(sorted[Math.floor((a.length-1)*.5)]),p95:r(sorted[Math.ceil(a.length*.95)-1]),max:r(sorted.at(-1))};
}
function responsiveStats(){
 return {enabled:responsiveEnabled,adaptive:responsiveAdaptive,queue:queueAvailable,targetFPS:responsiveTarget,
  renderScale,detailBudget,directMotion,mirrorScale,learnedMotionScale:frameBudget.scale,forcedScale,canvas:[cv.width,cv.height],mirror:mirrorTarget?[mirrorTarget.width,mirrorTarget.height]:null,
  submittedFrames,skippedFrames,completedFrames,pendingGPU:gpuFrames.length,
  callbackMs:metric(callbackIntervals),submittedMs:metric(submittedIntervals),
  fenceObservedMs:metric(fenceLatency),inputToSubmitMs:metric(inputSubmitAge),
  temporal:temporalStats(),voyage:voyageEnabled,baked:!!bakedWorld,bake:bakedWorldStats?JSON.parse(JSON.stringify(bakedWorldStats)):null};
}
window.roamingStatus=()=>responsiveStats();
document.addEventListener('visibilitychange',()=>{
 clearGPUFrames();lastCallback=lastSubmitted=0;lastInputStamp=0;lastActivity=0;
 frameBudget.reset(performance.now());renderScale=mirrorScale=detailBudget=1;directMotion=false;
});
document.addEventListener('visibilitychange',()=>{start=0;resetExposure();});
function render(now){
 if(!responsiveBegin(now)){requestAnimationFrame(render);return;}
 // Water is an analytic animation, not a numerical integrator. Keep wall-clock
 // phase continuous when a slow frame exceeds the camera integration step.
 const elapsed=start?Math.max(0,(now-start)/1000):0;
 start=now;clock+=elapsed;
 const dt=Math.min(.15,elapsed);
 roamProfile?.begin(now,elapsed);
 resize();
 const outW=cv.width,outH=cv.height,sun=photographicSun();
 const {e,view,right,up}=voyageEnabled?voyageCamera(now):cameraFrame(dt);
 roamProfile?.camera();
 const aspect=outW/outH,near=clamp((e[1]-5.)*.032,.09,3.);
 const projection=perspective(fov,aspect,near,1000);
 const temporal=prepareTemporalFrame(outW,outH,projection,e,view,up,near,now);
 let w=temporal?temporal.width:outW,h=temporal?temporal.height:outH;
 const accumulate=!temporal&&beginSample(w,h,e,view,projection,up);
 const edges=!temporal&&!accumulate?prepareEdges(w,h):null;
 if(edges){w=edges.width;h=edges.height;}
 const vp=mm(projection,look(e,add(e,view),up));
 const halfFov=Math.tan(fov*.5);
 const reuse=accumulate&&phase===8;
 if(!reuse){chooseTrees(e,view,vp,h,halfFov);chooseGrass(e,view,aspect,halfFov);}
 // A planar reflection contributes only where an actual water triangle can
 // intersect the main frustum. No visibility guess based on camera heading.
 const waterVisible=!mirrorVisibilityCull||clipGeometryVisible(water,vp,tideOffset);
 roamProfile?.vegetation(reuse,accumulate,waterVisible);
 bindLighting(photoLights);
 // Preserve full close-ups, reduce subpixel leaves under sustained GPU load.
 const targetReach=detailBudget<.68?11:detailBudget<.84?19:29;
 shrubRange+=clamp(targetReach-shrubRange,-dt*12,dt*8);
 const mirror=waterVisible?drawLocalMirror(e,view,sun,aspect,right,up):null;
 roamProfile?.reflection();
 roamProfile?.phase(reuse?'water':'mainSetup');
 temporalDrawing=!!temporal;
 if(temporal||edges){
   gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,satellite);
   gl.bindFramebuffer(gl.FRAMEBUFFER,edges?edges.buffer:temporal.scene.buffer);
 }else if(accumulate){
    gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,satellite);
    gl.bindFramebuffer(gl.FRAMEBUFFER,stillFrame.buffer);
  }
 gl.viewport(0,0,w,h);
 if(!reuse)waterHeld=false;
 if(reuse&&!waterHeld){
    waterHeld=true;
    // Prime once with the eight-sample image. Only water changes afterward.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,stillHistory.buffer);
    gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,stillFrame.buffer);
 }else if(!reuse){
    gl.clearColor(.49,.59,.65,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 }
 const ship=[10000,0,10000];
 if(!reuse){
 renderSolidGeometry(vp,e,sun,ship,e,false,h);
 }
 sceneUniforms(main,vp,e,sun,ship);
 if(mirror){
    gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,mirror.color);
    i1(main,'mirrorAvailable',1);m4(main,'mirrorVP',mirror.matrix);
 }
 if(!reuse)roamProfile?.phase('water');
 if(reuse){
   gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
   gl.enable(gl.BLEND);
   gl.blendColor(0,0,0,clamp(1-Math.exp(-elapsed*34),.15,1));
   gl.blendFuncSeparate(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA,gl.ONE,gl.ZERO);
   meshDraw(main,water,zero);gl.disable(gl.BLEND);
   gl.depthMask(true);gl.depthFunc(gl.LESS);
   roamProfile?.phase('resolve');
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
   gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
 }else{
 meshDraw(main,water,zero);
 roamProfile?.phase('farGround');meshDraw(main,farGround,zero);
 roamProfile?.phase('sky');
 gl.depthMask(false);gl.useProgram(skyP);gl.bindVertexArray(empty);
 v3(skyP,'forward',view);v3(skyP,'right',right);v3(skyP,'up',up);v3(skyP,'sun',sun);f1(skyP,'aspect',aspect);gl.uniform2f(u(skyP,'sampleJitter'),projection[8],projection[9]);i1(skyP,'materials',2);plantUniforms(skyP);i1(skyP,'hdrSky',11);i1(skyP,'directionalLight',Number(useDirectionalSky()));f1(skyP,'halfFov',halfFov);
 gl.drawArrays(gl.TRIANGLES,0,3);gl.depthMask(true);
 // Fine leaves blend with the actual sky, water or terrain behind them.
 roamProfile?.phase('landscapeCards');
 drawLandscapeCards(vp,e,false);
 sceneUniforms(vegetationProgram,vp,e,sun,ship);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 drawCalls=0;renderedTriangles=0;drawPlants(vegetationProgram,true,true);gl.disable(gl.BLEND);
 roamProfile?.phase('treeCards');drawTreeCards(vp,e,view,right);
  if(temporal){roamProfile?.phase('temporalResolve');resolveTemporal(temporal);}
  else if(edges){roamProfile?.phase('resolve');resolveEdges(edges);}
  else if(accumulate){roamProfile?.phase('resolve');finishSample(w,h);}
 }
 temporalDrawing=false;
 roamProfile?.main();
 updateMaps(now);finishScreenshot();roamProfile?.end(now);
 responsiveEnd();
 requestAnimationFrame(render);
}
// Generated by art/lake/layout.py
const lakePages=[
  lightSets[+noon].light00,
  lightSets[+noon].light01,
  lightSets[+noon].light02,
  lightSets[+noon].light03,
  lightSets[+noon].light04,
  lightSets[+noon].light05,
  lightSets[+noon].light06,
  lightSets[+noon].light07,
  lightSets[+noon].light08,
  lightSets[+noon].light09,
  lightSets[+noon].light10,
  lightSets[+noon].light11,
  lightSets[+noon].light12,
  lightSets[+noon].light13,
  lightSets[+noon].light14
];
// Offline irradiance shares the existing scan array. Layer zero is the uncharted sentinel.
const lakeLightEnabled=new URLSearchParams(location.search).get('lakeLight')!=='0';
let lakeFirstLayer=-1;
let canopyTransmission=null;

function attachLakeUV(mesh,bytes){
  const vertices=mesh.sourceVertices;
  const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let hash=2166136261;
  for(let i=0;i<vertices.length;i+=10){
    for(const component of [0,1,2,9]){
      hash=Math.imul(hash^Math.trunc(vertices[i+component]*1000),16777619);
    }
  }
  if(bytes.length!==4+mesh.count*6||header.getUint32(0,true)!==(hash>>>0)){
    console.warn('Lake geometry changed. Rebuild the lightmaps before using this mesh.');
    return false;
  }
  const buffer=gl.createBuffer();
  gl.bindVertexArray(mesh.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,bytes.subarray(4),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(6);
  gl.vertexAttribPointer(6,3,gl.UNSIGNED_SHORT,false,6,0);
  gl.bindVertexArray(null);
  return true;
}

async function prepareLakeLight(){
  // The optional runtime compiler replaces source VAOs with its own charts.
  if(!lakeLightEnabled||bakedWorldEnabled)return;
  originalTint=TREE_LOCATIONS.map(row=>row[5]);
  const [shore,quay,trees]=await Promise.all([
    unpack("assets/lake/shore.deflate",Uint8Array),
    unpack("assets/lake/quay.deflate",Uint8Array),
    unpack(lightSets[+noon].canopy,Uint8Array)
  ]);
  const shoreReady=attachLakeUV(shoreWorld,shore);
  const quayReady=attachLakeUV(quayMeshes[1],quay);
  if(!shoreReady&&!quayReady)return;
  lakeFirstLayer=assetPack.scans.length;
  assetPack.scans.push(...lakePages,lightSets[+noon].water0,lightSets[+noon].water1);
  if(shoreReady&&trees.length===landscapePlacements().length/8+TREE_LOCATIONS.length){
    canopyTransmission=trees;
    const offset=trees.length-TREE_LOCATIONS.length;
    TREE_LOCATIONS.forEach((tree,i)=>{tree[5]*=trees[offset+i]/255;});
  }
}
async function init(){
 if(!gl)throw Error('需要支持 WebGL 2 的浏览器');
 prepareSolidPass();skyP=program(skyVS,skyFS);empty=gl.createVertexArray();
 vegetationProgram=program(plantVS,fs.replace('300 es\n','300 es\n#define PLANT_SHADER\n'));
 depthProgram=program(vs,depthFS);plantDepthProgram=program(plantVS,depthFS);
 [farGround,shoreWorld,floatMesh,water]=makeLake();prepareShoreDetail();prepareRoundBalusters();placeVegetation();prepareCollisionWorld();
 await uploadMaterials();await uploadCampus();
 // Red Brick 03, Poly Haven, CC0. https://polyhaven.com/a/red_brick_03
  assetPack.scans.push(assetPack.scans[0],"assets/main/3156-1.webp");
  registerPhotoMaterials();
  dockLayer=assetPack.scans.length;
  assetPack.scans.push("assets/dock/tread.png", lightSets[+noon].deck, "assets/periods/8279ef3029f47cc3.png");
  await prepareLakeLight();
  scans=await uploadArray(8,assetPack.scans,512);await bakeGroundTransitions();plantAtlas=await uploadArray(9,assetPack.plants,512);hdrTexture=await uploadHDR(displaySkyFaces,11);specularProbe=await uploadSpecularProbe();
 gl.activeTexture(gl.TEXTURE12);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,await textureImage(assetPack.canopy));
 gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 await prepareVegetation();gl.enable(gl.DEPTH_TEST);bindPhotoTextures();bankProfile=await makeProfile();
 satellite=createMap(1,1,gl.LINEAR_MIPMAP_LINEAR);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,satellite);
 // Distinct sampler types must never share a texture unit, including optional V11 samplers.
 gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,satellite);
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,satellite);
 [bakedStonePixels,skyVisibilityPixels]=await Promise.all([
    unpack(bakedStoneLighting,Uint8Array),unpack(skyVisibilityData,Uint8Array)]);
 photoLights=bakeLake();bakedStonePixels=null;skyVisibilityPixels=null;bindLighting(photoLights);treeCards=prepareTreeCards();landscapeCards=await prepareLandscapeCards();
 await prepareBakedWorld();
 savePeriod();if(startAtNoon){$('startup').textContent='正在准备正午光照…';await changePeriod(true,true);}syncTimeUI();syncSettings();spawnPlayer();document.body.dataset.renderer='ready';updateHud();
 requestAnimationFrame(render);
 try{mapTiles=await loadSatellite();}catch{mapTiles=0;}
 if(!mapTiles){$('status').textContent='外围卫星图暂不可用';$('status').hidden=false;}
}
init().catch(e=>{document.body.dataset.renderer='error';$('startup').textContent=e.message;$('status').textContent=e.message;console.error(e);});
