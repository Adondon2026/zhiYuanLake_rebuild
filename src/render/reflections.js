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
