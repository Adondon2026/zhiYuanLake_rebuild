
// Two precomputed solar states. Geometry, camera, simulation and GL context stay live.
const lightSets=/*SETS*/;
const timeCache=[{},{}];
const startAtNoon=new URLSearchParams(location.search).get('time')==='noon';
// Keep initial buffer and texture allocation order identical for both entry
// points. Install noon through the live path before presenting the first frame.
let noon=false;
let timeBusy=false,originalTint,parkCanvas,timeNoticeTimer;
function willowRows(placements){
 /*WILLOW_ROWS*/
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


