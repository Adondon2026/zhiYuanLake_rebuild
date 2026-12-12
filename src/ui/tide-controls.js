// Relative level, shared by the lake, west channel, floating deck and mirrors.
function syncEye(){
  if(!eye||flying)return;
  const moveOn=cameraPresets[mode].moveOn||mode;
  const [u,v]=dockLocal(eye[0],eye[2]);
  if(moveOn==='walk'){
    if(u>=-13&&u<=22&&!onFloat(u,v)&&v>bankEdge(u)){
      const p=dockWorld(u,bankEdge(u)-.05);eye=[p[0],eye[1],p[1]];
    }
    eye[1]=shoreHeight(Math.min(v,bankEdge(u)),u)+1.65;
    if(onFloat(u,v))eye[1]=dockTop+tideOffset+1.65;
  }else if(['boat','west','bridge','under'].includes(moveOn)){
    eye[1]=cameraPresets[mode].height!==undefined?cameraPresets[mode].height+tideOffset:cameraPresets[mode].world[1]+tideOffset;
    if(behindQuay(u,v)){
      const p=dockWorld(u,bankEdge(u)+.125);eye=[p[0],eye[1],p[1]];
    }
  }
}
function refreshView(){
  if(mirrorTarget)mirrorTarget.matrix=null;
  resetExposure();syncEye();
}
function updateTide(){
  const cm=$('tide').valueAsNumber;
  tideOffset=cm/100;
  if(flying&&eye)eye[1]=Math.max(eye[1],waterLevel+tideOffset+.10);
  $('tideValue').textContent=(cm>0?'+':'')+cm+' cm';
  refreshView();
}
function refreshDepth(){
  // Regenerate the shared local depth target only after the slider is released.
  if(bakedLighting.level===tideOffset)return;
  const lit=bakedLighting[1];
  const next=bakeDepth(photographicSun(true),lit.ship,2560,1536,true);
  gl.deleteTexture(lit.textures[1]);
  for(const state of bakedLighting)state.textures[1]=next;
  bakedLighting.level=tideOffset;
  bindLighting(photoLights);
  resetExposure();if(mirrorTarget)mirrorTarget.matrix=null;
}
function enableQuay(){
  for(const id of ['compare','tide','mean'])$(id).disabled=false;
  bakedLighting.level=0;
  $('tide').oninput=updateTide;
  $('tide').onchange=refreshDepth;
  $('tide').addEventListener('pointerup',e=>e.target.blur());
  $('mean').onclick=()=>{$('tide').value=0;updateTide();refreshDepth();};
  $('compare').onclick=()=>{
    refined=!refined;
    const slot=Number(refined);
    if(!lightByBank[slot]){
      bindPhotoTextures();
      bakeLake(bakedLighting[1].textures[2]);
      bakedLighting.level=tideOffset;
      lightByBank[slot]=bakedLighting;
    }
    bakedLighting=lightByBank[slot];photoLights=bakedLighting[Number(lightingControls.restored)];
    refreshDepth();bindLighting(photoLights);refreshView();
    $('compare').setAttribute('aria-pressed',String(refined));
    $('compare').textContent=refined?'雷达岸壁':'原版岸壁';
  };
  updateTide();
}

