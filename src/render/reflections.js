// Keep the cached texture and the matching projection matrix together.
const mirrorPool=new Map();
let mirrorPose=null,mirrorMotionAt=-Infinity,mirrorUpdates=0;
function drawLocalMirror(e,view,sun,aspect,now){
 const setting=$('reflectMode').value;
 const realtime=setting==='live'||setting==='proxy';
 if(setting==='bank'||e[1]<waterLevel+tideOffset+.025||
    (!realtime&&(!lightingControls.restored||e[1]>47||
     e[0]<-410||e[0]>98||e[2]<-113||e[2]>105||view[1]>.68))){
   if(mirrorTarget)mirrorTarget.matrix=null;
   mirrorPose=null;return null;
 }
 const live=setting==='live';
 const motion=!mirrorPose||Math.hypot(...sub(e,mirrorPose.eye))>.0001||
   dot(view,mirrorPose.view)<.99999999||Math.abs(fov-mirrorPose.fov)>.00001;
 if(motion)mirrorMotionAt=now;
 mirrorPose={eye:e.slice(),view:view.slice(),fov};
 const moving=now-mirrorMotionAt<180;
 const width=realtime?800:moving?256:480,height=Math.max(96,Math.round(width/aspect));
 const key=width+'x'+height;
 let t=mirrorPool.get(key);
 if(!t){
   for(const [k,old] of mirrorPool)if(old.width===width){
     gl.deleteFramebuffer(old.buffer);gl.deleteRenderbuffer(old.depth);gl.deleteTexture(old.color);
     mirrorPool.delete(k);
   }
   t=makeMirrorTarget(width,height);
   if(!t){mirrorTarget=null;return null;}
   mirrorPool.set(key,t);
 }
 const invalid=mirrorTarget!==t||!t.matrix||t.aspect!==aspect||t.lighting!==photoLights||
   t.tide!==tideOffset||t.refined!==refined||t.directional!==useDirectionalSky();
 const moved=invalid||Math.hypot(...sub(e,t.eye))>(live?.035:.018)||
   dot(t.view,view)<(live?.99998:.999995)||Math.abs(fov-t.fov)>.001;
 mirrorTarget=t;
 const interval=live?0:(gpuMs!=null&&gpuMs>28?66:gpuMs!=null&&gpuMs>19?50:33);
 // Reuse the allocation, never the old image in realtime modes.
 if(!realtime&&(!moved||(!invalid&&moving&&now-t.updated<interval)))return t;
 const pivot=[e[0],2*(waterLevel+tideOffset)-e[1],e[2]],direction=[view[0],-view[1],view[2]];
 t.aspect=aspect;t.eye=e.slice();t.view=view.slice();t.fov=fov;t.lighting=photoLights;
 t.tide=tideOffset;t.refined=refined;t.directional=useDirectionalSky();t.updated=now;
 t.matrix=mm(perspective(fov+.095,aspect,.09,550),look(pivot,add(pivot,direction),[0,-1,0]));
 gl.bindFramebuffer(gl.FRAMEBUFFER,t.buffer);gl.viewport(0,0,t.width,t.height);
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,satellite);
 sceneUniforms(main,t.matrix,pivot,sun,[10000,0,10000],1);i1(main,'mirrorPass',1);
 drawShore(main,t.matrix);drawBridgeRails(main,e,'reflection');
 if(realtime||Math.hypot(e[0]-dockOrigin[0],e[2]-dockOrigin[1])<110)meshDraw(main,floatMesh,zero);
 drawLandscapeCards(t.matrix,realtime?pivot:e,true);
 const right=[Math.cos(heading),0,-Math.sin(heading)];
 if(live){
   sceneUniforms(vegetationProgram,t.matrix,pivot,sun,[10000,0,10000],1);
   i1(vegetationProgram,'mirrorPass',1);
   drawReflectionPlants(vegetationProgram,pivot,direction,aspect,Math.tan((fov+.095)*.5));
 }else{
   drawTreeCards(t.matrix,realtime?pivot:e,realtime?direction:view,right,true,true);
 }
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);mirrorUpdates++;
 return t;
}
