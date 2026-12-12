function useDirectionalSky(settings=lightingControls){
    return settings.restored&&$('directionalLight').checked;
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
    i1(p,'groundFinish',Number(!lighting.settings&&$('groundFinish').checked));
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,directional?specularProbe:hdrTexture);
    i1(p,'bakedPenumbra',Number(!lighting.settings&&settings.restored&&settings.shadow&&$('bakedPenumbra').checked));
    i1(p,'stoneFinish',Number(!lighting.settings&&$('stoneFinish').checked));
    i1(p,'riserBounce',Number(!lighting.settings&&settings.restored&&$('riserBounce').checked));
    f1(p,'fill',settings.fill);i1(p,'restored',Number(settings.restored));i1(p,'localShadow',Number(settings.shadow&&settings.restored));
    f1(p,'realism',1);
    for(const id of ['tex','waves','shadows'])i1(p,id,1);i1(p,'wake',0);i1(p,'gi',Number(settings.ao));
    i1(p,'reflection',Number(!bake));
    i1(p,'photoTone',1);i1(p,'satelliteMap',0);i1(p,'bankProfile',1);i1(p,'campusAtlas',15);
    i1(p,'reflectedSky',11);i1(p,'mirrorMap',13);i1(p,'mirrorPass',0);i1(p,'mirrorAvailable',0);
    i1(p,'materials',2);
    gl.uniform1fv(u(p,'photoLayers[0]'),photoLayers);
    i1(p,'isShip',0);
    i1(p,'baking',bake);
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
function resize(){let d=Math.min(devicePixelRatio||1,1.25)*Number($('scale').value),w=Math.max(1,Math.round(cv.clientWidth*d)),h=Math.max(1,Math.round(cv.clientHeight*d));if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h} }
// Separate, non-overlapping timer queries; no CPU stall to read results.
let reflectionGPU=null,mainGPU=null,timingMode=null;
function pollGPU(){
 if(!timerExt)return;
 function dispose(q){if(q.reflection){gl.deleteQuery(q.reflection);gl.deleteQuery(q.main);}else gl.deleteQuery(q);}
 if(gl.getParameter(timerExt.GPU_DISJOINT_EXT)){
   for(const q of queries)dispose(q);
   queries=[];gpuMs=null;reflectionGPU=null;mainGPU=null;timingMode=null;return;
 }
 while(queries.length){
   const q=queries[0];
   if(!q.reflection){
     if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))break;
     const ms=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
     gpuMs=gpuMs===null?ms:gpuMs*.85+ms*.15;
     queries.shift();dispose(q);continue;
   }
   if(!gl.getQueryParameter(q.reflection,gl.QUERY_RESULT_AVAILABLE)||
      !gl.getQueryParameter(q.main,gl.QUERY_RESULT_AVAILABLE))break;
   queries.shift();
   const r=gl.getQueryParameter(q.reflection,gl.QUERY_RESULT)/1e6,
     m=gl.getQueryParameter(q.main,gl.QUERY_RESULT)/1e6;
   dispose(q);
   if(q.mode!==$('reflectMode').value)continue;
   if(timingMode!==q.mode){reflectionGPU=null;mainGPU=null;gpuMs=null;timingMode=q.mode;}
   reflectionGPU=reflectionGPU===null?r:reflectionGPU*.85+r*.15;
   mainGPU=mainGPU===null?m:mainGPU*.85+m*.15;
   gpuMs=reflectionGPU+mainGPU;
 }
}
let reflectionFrameStats={mode:null,start:0,frames:0,updates:0};
function recordReflectionFrame(now,mode,target,updated){
 const s=reflectionFrameStats,out=$('mirrorStats');
 if(s.mode!==mode){s.mode=mode;s.start=now;s.frames=0;s.updates=0;if(out)out.textContent='计时中…';}
 s.frames++;if(updated)s.updates++;
 if(now-s.start<500)return;
 const dt=(now-s.start)/1000;
 const gpu=timingMode===mode&&reflectionGPU!==null?
   ' · GPU 倒影 '+reflectionGPU.toFixed(1)+' / 总 '+gpuMs.toFixed(1)+' ms':
   ' · GPU 计时'+(timerExt?'等待中':'不可用');
 if(out)out.textContent=(target?target.width+'×'+target.height:'岸景')+
   ' · '+Math.round(s.updates/dt)+' 次/秒 · '+Math.round(s.frames/dt)+' FPS'+gpu;
 s.start=now;s.frames=0;s.updates=0;
}
