// Debug A/B: ?profile=1&mirrorCull=0 disables only the offscreen-water test.
const mirrorVisibilityCull=new URLSearchParams(location.search).get('mirrorCull')!=='0';
// Fixed-resolution planar reflection: reuse only the render target, never its image.
function drawLocalMirror(e,view,sun,aspect,right,up){
 if(e[1]<waterLevel+tideOffset+.025)return null;
 const width=800,height=Math.max(96,Math.round(width/aspect));
 if(!mirrorTarget||mirrorTarget.width!==width||mirrorTarget.height!==height){
   if(mirrorTarget){
     gl.deleteFramebuffer(mirrorTarget.buffer);gl.deleteRenderbuffer(mirrorTarget.depth);gl.deleteTexture(mirrorTarget.color);
   }
   mirrorTarget=makeMirrorTarget(width,height);
 }
 const t=mirrorTarget;if(!t)return null;
 const pivot=[e[0],2*(waterLevel+tideOffset)-e[1],e[2]],direction=[view[0],-view[1],view[2]];
 t.matrix=mm(perspective(fov+.095,aspect,.09,550),look(pivot,add(pivot,direction),[up[0],-up[1],up[2]]));
 roamProfile?.phase('mirrorGeometry');
 gl.bindFramebuffer(gl.FRAMEBUFFER,t.buffer);gl.viewport(0,0,t.width,t.height);
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,satellite);
 sceneUniforms(main,t.matrix,pivot,sun,[10000,0,10000],1);i1(main,'mirrorPass',1);
 drawShore(main,t.matrix);drawBridgeRails(main,e,'reflection');
 meshDraw(main,floatMesh,zero);
 roamProfile?.phase('mirrorVegetation');
 drawLandscapeCards(t.matrix,pivot,true);
 drawTreeCards(t.matrix,pivot,direction,[right[0],-right[1],right[2]],true,true);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 return t;
}
