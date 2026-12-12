function drawLocalMirror(e,view,sun,aspect){
 const setting=$('reflectMode').value;
 if(setting==='bank'||!lightingControls.restored||e[1]>47||e[1]<waterLevel+tideOffset+.025||
     e[0]<-410||e[0]>98||e[2]<-113||e[2]>105||view[1]>.68)return null;
 const live=setting==='live',width=live?800:480;
 const height=Math.max(120,Math.round(width/aspect));
 if(!mirrorTarget||mirrorTarget.width!==width||mirrorTarget.height!==height){
   if(mirrorTarget){
     gl.deleteFramebuffer(mirrorTarget.buffer);gl.deleteRenderbuffer(mirrorTarget.depth);gl.deleteTexture(mirrorTarget.color);
   }
   mirrorTarget=makeMirrorTarget(width,height);
   if(!mirrorTarget)return null;
 }
 const t=mirrorTarget;
 const moved=!t.matrix||t.aspect!==aspect||Math.hypot(...sub(e,t.eye))>(live?.035:.64)||
      dot(t.view,view)<(live?.99998:.9969)||Math.abs(fov-t.fov)>.008||t.lighting!==photoLights;
 if(!moved)return t;
 const pivot=[e[0],2*(waterLevel+tideOffset)-e[1],e[2]],direction=[view[0],-view[1],view[2]];
 t.aspect=aspect;t.eye=e.slice();t.view=view.slice();t.fov=fov;t.lighting=photoLights;
 t.matrix=mm(perspective(fov+.095,aspect,.09,550),look(pivot,add(pivot,direction),[0,-1,0]));
 gl.bindFramebuffer(gl.FRAMEBUFFER,t.buffer);gl.viewport(0,0,t.width,t.height);
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 // Avoid a read/write feedback loop on the framebuffer color.
 gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,satellite);
 sceneUniforms(main,t.matrix,pivot,sun,[10000,0,10000],1);
 i1(main,'mirrorPass',1);
 drawShore(main);
 drawBridgeRails(main,e,'reflection');
 if(Math.hypot(e[0]-dockOrigin[0],e[2]-dockOrigin[1])<110)meshDraw(main,floatMesh,zero);
 drawLandscapeCards(t.matrix,e,true);
  sceneUniforms(vegetationProgram,t.matrix,e,sun,[10000,0,10000],1);
  i1(vegetationProgram,'mirrorPass',1);
  drawPlants(vegetationProgram,false);
  drawTreeCards(t.matrix,e,view,[Math.cos(heading),0,-Math.sin(heading)],true);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 return t;
}
