document.addEventListener('visibilitychange',()=>{start=0;resetExposure();});
function render(now){
 if(!responsiveBegin(now)){requestAnimationFrame(render);return;}
 // Water is an analytic animation, not a numerical integrator. Keep wall-clock
 // phase continuous when a slow frame exceeds the camera integration step.
 const elapsed=start?Math.max(0,(now-start)/1000):0;
 start=now;clock+=elapsed;
 const dt=Math.min(.15,elapsed);
 roamProfile?.begin(now,elapsed);
 resize();
 const outW=cv.width,outH=cv.height,sun=photographicSun();
 const {e,view,right,up}=voyageEnabled?voyageCamera(now):cameraFrame(dt);
 roamProfile?.camera();
 const aspect=outW/outH,near=clamp((e[1]-5.)*.032,.09,3.);
 const projection=perspective(fov,aspect,near,1000);
 const temporal=prepareTemporalFrame(outW,outH,projection,e,view,up,near,now);
 let w=temporal?temporal.width:outW,h=temporal?temporal.height:outH;
 const accumulate=!temporal&&beginSample(w,h,e,view,projection,up);
 const edges=!temporal&&!accumulate?prepareEdges(w,h):null;
 if(edges){w=edges.width;h=edges.height;}
 const vp=mm(projection,look(e,add(e,view),up));
 const halfFov=Math.tan(fov*.5);
 const reuse=accumulate&&phase===8;
 if(!reuse){chooseTrees(e,view,vp,h,halfFov);chooseGrass(e,view,aspect,halfFov);}
 // A planar reflection contributes only where an actual water triangle can
 // intersect the main frustum. No visibility guess based on camera heading.
 const waterVisible=!mirrorVisibilityCull||clipGeometryVisible(water,vp,tideOffset);
 roamProfile?.vegetation(reuse,accumulate,waterVisible);
 bindLighting(photoLights);
 // Preserve full close-ups, reduce subpixel leaves under sustained GPU load.
 const targetReach=detailBudget<.68?11:detailBudget<.84?19:29;
 shrubRange+=clamp(targetReach-shrubRange,-dt*12,dt*8);
 const mirror=waterVisible?drawLocalMirror(e,view,sun,aspect,right,up):null;
 roamProfile?.reflection();
 roamProfile?.phase(reuse?'water':'mainSetup');
 temporalDrawing=!!temporal;
 if(temporal||edges){
   gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,satellite);
   gl.bindFramebuffer(gl.FRAMEBUFFER,edges?edges.buffer:temporal.scene.buffer);
 }else if(accumulate){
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
 if(!reuse){
 renderSolidGeometry(vp,e,sun,ship,e,false,h);
 }
 sceneUniforms(main,vp,e,sun,ship);
 if(mirror){
    gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,mirror.color);
    i1(main,'mirrorAvailable',1);m4(main,'mirrorVP',mirror.matrix);
 }
 if(!reuse)roamProfile?.phase('water');
 if(reuse){
   gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
   meshDraw(main,water,zero);
   gl.depthMask(true);gl.depthFunc(gl.LESS);
   roamProfile?.phase('resolve');
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
   gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
 }else{
 meshDraw(main,water,zero);
 roamProfile?.phase('farGround');meshDraw(main,farGround,zero);
 roamProfile?.phase('sky');
 gl.depthMask(false);gl.useProgram(skyP);gl.bindVertexArray(empty);
 v3(skyP,'forward',view);v3(skyP,'right',right);v3(skyP,'up',up);v3(skyP,'sun',sun);f1(skyP,'aspect',aspect);gl.uniform2f(u(skyP,'sampleJitter'),projection[8],projection[9]);i1(skyP,'materials',2);plantUniforms(skyP);i1(skyP,'hdrSky',11);i1(skyP,'directionalLight',Number(useDirectionalSky()));f1(skyP,'halfFov',halfFov);
 gl.drawArrays(gl.TRIANGLES,0,3);gl.depthMask(true);
 // Fine leaves blend with the actual sky, water or terrain behind them.
 roamProfile?.phase('landscapeCards');
 drawLandscapeCards(vp,e,false);
 sceneUniforms(vegetationProgram,vp,e,sun,ship);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 drawCalls=0;renderedTriangles=0;drawPlants(vegetationProgram,true,true);gl.disable(gl.BLEND);
 roamProfile?.phase('treeCards');drawTreeCards(vp,e,view,right);
  if(temporal){roamProfile?.phase('temporalResolve');resolveTemporal(temporal);}
  else if(edges){roamProfile?.phase('resolve');resolveEdges(edges);}
  else if(accumulate){roamProfile?.phase('resolve');finishSample(w,h);}
 }
 temporalDrawing=false;
 roamProfile?.main();
 updateMaps(now);finishScreenshot();roamProfile?.end(now);
 responsiveEnd();
 requestAnimationFrame(render);
}
