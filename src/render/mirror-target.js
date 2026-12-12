let mirrorTarget=null;
function makeMirrorTarget(width,height){
 const buffer=gl.createFramebuffer(), depth=gl.createRenderbuffer();
 const color=createMap(width,height,gl.LINEAR);
 gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);
 gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,height);
 gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
 const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 if(!complete){gl.deleteFramebuffer(buffer);gl.deleteRenderbuffer(depth);gl.deleteTexture(color);return null;}
 return {buffer,depth,color,width,height,matrix:null};
}
