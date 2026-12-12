let gpuSampleFrame=0;
document.addEventListener('visibilitychange',()=>{start=0;resetExposure();});
function render(now){
 // Water is an analytic animation, not a numerical integrator. Keep wall-clock
 // phase continuous when a slow frame exceeds the camera integration step.
 const elapsed=start?Math.max(0,(now-start)/1000):0;
 start=now;clock+=elapsed;
 const dt=Math.min(.15,elapsed);
 resize();pollGPU();
 const w=cv.width,h=cv.height,sun=photographicSun();
 fov+=(goalFov-fov)*(1.-Math.exp(-dt*20));
 const view=cameraDirection(),right=[Math.cos(heading),0,-Math.sin(heading)];
 // Bounded substeps keep collision checks reliable without slowing normal navigation.
 const steps=Math.max(1,Math.ceil(dt/.025));
 for(let i=0;i<steps;i++)move(dt/steps,right,view);
 const e=eye;
 const projection=perspective(fov,w/h,clamp((e[1]-5.)*.032,.09,3.),1000);
  const accumulate=beginSample(w,h,e,view,projection);
  const vp=mm(projection,look(e,add(e,view)));
 const halfFov=Math.tan(fov*.5);
 const reuse=accumulate&&phase===8;
 if(!reuse){chooseTrees(e,view,w/h,halfFov);chooseGrass(e,view,w/h,halfFov);}
 bindLighting(photoLights);
 const reflectionMode=$('reflectMode').value;
 const updatesBefore=mirrorUpdates;
 let query=null;
 if(timerExt&&queries.length<3&&++gpuSampleFrame%4===0){
   query={reflection:gl.createQuery(),main:gl.createQuery(),mode:reflectionMode};
   gl.beginQuery(timerExt.TIME_ELAPSED_EXT,query.reflection);
 }
 const mirror=drawLocalMirror(e,view,sun,w/h,now);
 if(query){
   gl.endQuery(timerExt.TIME_ELAPSED_EXT);
   gl.beginQuery(timerExt.TIME_ELAPSED_EXT,query.main);
 }
 recordReflectionFrame(now,reflectionMode,mirror,mirrorUpdates!==updatesBefore);
  if(accumulate){
    gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,satellite);
    gl.bindFramebuffer(gl.FRAMEBUFFER,stillFrame.buffer);
  }
 gl.viewport(0,0,w,h);
 if(reuse){
    // Retain the last jittered depth field, including foreground foliage.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,stillHistory.buffer);
    gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,stillFrame.buffer);
 }else{
    gl.clearColor(.49,.59,.65,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 }
 const ship=[10000,0,10000];
 sceneUniforms(main,vp,e,sun,ship);
 if(!reuse){
 drawShore(main,vp);
 drawBridgeRails(main,e);
 if(Math.hypot(e[0]-dockOrigin[0],e[1],e[2]-dockOrigin[1])<110)meshDraw(main,floatMesh,zero);
 drawLandscapeCards(vp,e,false);
 }
 gl.useProgram(main);
 if(mirror){
    gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,mirror.color);
    i1(main,'mirrorAvailable',1);m4(main,'mirrorVP',mirror.matrix);
 }
 if(reuse){
   gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
   meshDraw(main,water,zero);
   gl.depthMask(true);gl.depthFunc(gl.LESS);
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
   gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
 }else{
 meshDraw(main,water,zero);meshDraw(main,farGround,zero);
 gl.depthMask(false);gl.useProgram(skyP);gl.bindVertexArray(empty);
 v3(skyP,'forward',view);v3(skyP,'right',right);v3(skyP,'up',cross(right,view));v3(skyP,'sun',sun);f1(skyP,'aspect',w/h);i1(skyP,'materials',2);plantUniforms(skyP);i1(skyP,'hdrSky',11);i1(skyP,'directionalLight',Number(useDirectionalSky()));f1(skyP,'halfFov',halfFov);
 gl.drawArrays(gl.TRIANGLES,0,3);gl.depthMask(true);
 sceneUniforms(vegetationProgram,vp,e,sun,ship);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 drawCalls=0;renderedTriangles=0;drawPlants(vegetationProgram,true);gl.disable(gl.BLEND);
 drawTreeCards(vp,e,view,right);
  if(accumulate)finishSample(w,h);
 }
 if(query){gl.endQuery(timerExt.TIME_ELAPSED_EXT);queries.push(query);}
 requestAnimationFrame(render);
}
