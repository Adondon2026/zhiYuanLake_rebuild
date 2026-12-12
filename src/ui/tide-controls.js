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
