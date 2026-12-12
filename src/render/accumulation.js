// Eight subpixel samples over consecutive still frames. Navigation bypasses
// the history entirely, so moving the camera cannot drag an old view along.
let stillFrame=null,stillHistory=null,resolveProgram=null,previousPose=[],phase=0;
function resetExposure(){phase=0;previousPose=[];invalidateTemporal();}
function beginSample(w,h,e,view,projection,up){
  const pose=[...e,...view,...up,fov,w,h,mapTiles];
  const stationary=pose.every((x,i)=>Math.abs(x-previousPose[i])<1e-7);
  previousPose=pose;
  if(!stationary){phase=0;return false;}
  if(!stillFrame||!stillHistory||stillFrame.width!==w||stillFrame.height!==h){
    for(const target of [stillFrame,stillHistory])if(target){
      gl.deleteTexture(target.color);gl.deleteFramebuffer(target.buffer);
      if(target.depth)gl.deleteRenderbuffer(target.depth);
    }
    stillFrame=makeMirrorTarget(w,h);
    stillHistory=makeMirrorTarget(w,h);
    if(!stillFrame||!stillHistory){resetExposure();return false;}
    gl.bindFramebuffer(gl.FRAMEBUFFER,stillHistory.buffer);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,null);
    gl.deleteRenderbuffer(stillHistory.depth);stillHistory.depth=null;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(!resolveProgram)resolveProgram=program(skyVS,`#version 300 es
      precision highp float;
      uniform sampler2D frame;uniform float weight;out vec4 result;
      void main(){result=vec4(texelFetch(frame,ivec2(gl_FragCoord.xy),0).rgb,weight);}`);
  }
  const offsets=[[1,-3],[-1,3],[5,1],[-3,-5],[-5,5],[-7,-1],[3,7],[7,-7]];
  const [x,y]=offsets[Math.min(phase,7)];
  projection[8]=x/(8*w);projection[9]=y/(8*h);
  return true;
}
function finishSample(w,h){
  gl.bindFramebuffer(gl.FRAMEBUFFER,stillHistory.buffer);
  gl.disable(gl.DEPTH_TEST);
  gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,stillFrame.color);
  gl.useProgram(resolveProgram);i1(resolveProgram,'frame',13);
  f1(resolveProgram,'weight',1/++phase);
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ZERO);
  gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
  gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
}

document.addEventListener('change',resetExposure);
document.addEventListener('input',resetExposure);
