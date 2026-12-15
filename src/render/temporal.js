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
function motionPixelScale(w,h,budget){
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
