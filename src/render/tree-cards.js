const treeCardVS=`#version 300 es
precision highp float;
layout(location=4) in vec4 instancePosition;
layout(location=5) in vec4 instanceStyle;
uniform mat4 vp;uniform vec3 eye,view,right,up,sun;
out vec2 uv;flat out vec3 frame;flat out float tint;
flat out vec4 air;
uniform mediump int mirror,directionalLight;uniform float level;
${airGLSL}

const vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
void main(){
 vec2 c=corners[gl_VertexID];uv=c*.5+.5;
 float s=instancePosition.w;
 vec3 center=instancePosition.xyz+vec3(-instanceStyle.y*.55,2.2*instanceStyle.z,instanceStyle.x*.55)*s;
 vec3 dir=normalize(eye-center);
 float a=atan(dir.x,dir.z)+atan(instanceStyle.y,instanceStyle.x);
 float column=fract(a/6.283185307)*8.;
 float el=asin(clamp(dir.y,-1.,1.));
 float row=clamp((el-.14)/.48,0.,2.);
 frame=vec3(column,row,instanceStyle.z);tint=instanceStyle.w;
 air=airPath(center-eye,sun,center.y-level,mirror==1,directionalLight==1);
 vec3 pos=center+(c.x*right+c.y*up*instanceStyle.z)*s*3.45;
 gl_Position=vp*vec4(pos,1.);
}`;
const treeCardFS=`#version 300 es
precision highp float;
${filmGLSL}
flat in vec4 air;
in vec2 uv;flat in vec3 frame;flat in float tint;
uniform sampler2D atlas;uniform int directionalLight,mirror;
out vec4 color;
vec4 tile(float x,float y){
 return texture(atlas,(vec2(mod(x,8.),y)+mix(vec2(.020),vec2(.980),uv))/vec2(8.,3.));
}
void main(){
 float a=floor(frame.x),b=floor(frame.y),z=min(b+1.,2.);
 float fx=fract(frame.x),fy=fract(frame.y);
 vec4 k=mix(mix(tile(a,b),tile(a+1.,b),fx),mix(tile(a,z),tile(a+1.,z),fx),fy);
 if(k.a<.27)discard;
 vec3 col=pow(clamp(k.rgb/max(.45,k.a),0.,1.),vec3(2.2))*(tint/.55);
 col=mix(col,air.rgb,air.a);
 if(mirror==1){color=vec4(pow(clamp(col*.55,0.,1.),vec3(1./2.2)),1.);return;}
 color=vec4(daylightFilm(col),1.);
}`;
function prepareTreeCards(){
 const p=program(treeCardVS,treeCardFS),vao=gl.createVertexArray(),buffer=gl.createBuffer();
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(let i=0;i<2;i++){
   gl.enableVertexAttribArray(4+i);gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(4+i,1);
 }
 const tile=128,sun=photographicSun(true),center=[0,2.20,.55],one=[0,0,1,0,1,1];
 instances([one],treeBuffers[0]);lodKey=null;
 const io=bakeMap(tile*8,tile*3,gl.LINEAR_MIPMAP_LINEAR,[0,0,0,0],()=>{
    const orthoVP=ortho(-3.45,3.45,-3.45,3.45,.1,30);
    for(let row=0;row<3;row++)for(let col=0;col<8;col++){
       const h=.14+row*.48,a=col*Math.PI/4;
       const e=add(center,mul([Math.sin(a)*Math.cos(h),Math.sin(h),Math.cos(a)*Math.cos(h)],12));
       gl.viewport(col*tile,row*tile,tile,tile);
        sceneUniforms(vegetationProgram,mm(orthoVP,look(e,center)),e,sun,[10000,0,10000],1,
          {...photoLights,directional:true});
       i1(vegetationProgram,'shadows',0);i1(vegetationProgram,'gi',0);
       for(let j=0;j<3;j++)plantDraw(vegetationProgram,treeModels[0][j],[17,19,18][j],1);
    }
 });
 // Independent reflection impostors, uploaded once.
 const mirrorVAO=gl.createVertexArray(),mirrorBuffer=instances(TREE_LOCATIONS);
 gl.bindVertexArray(mirrorVAO);gl.bindBuffer(gl.ARRAY_BUFFER,mirrorBuffer);
 for(let i=0;i<2;i++){
   gl.enableVertexAttribArray(4+i);gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(4+i,1);
 }
 return {p,vao,buffer,io,count:0,mirrorVAO,mirrorBuffer,mirrorCount:TREE_LOCATIONS.length};
}
function drawTreeCards(vp,e,view,right,mirror=false,proxyAll=false){
 const tree=treeCards;if(!tree)return;
 const {p,io}=tree;
 const count=proxyAll?tree.mirrorCount:tree.count,vao=proxyAll?tree.mirrorVAO:tree.vao;
 if(!count)return;
 gl.useProgram(p);m4(p,'vp',vp);v3(p,'eye',e);v3(p,'view',view);v3(p,'right',right);v3(p,'up',cross(right,view));
 v3(p,'sun',photographicSun());f1(p,'level',waterLevel+tideOffset);
 i1(p,'atlas',14);i1(p,'mirror',Number(mirror));i1(p,'directionalLight',Number(useDirectionalSky()));
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,io);
 gl.bindVertexArray(vao);gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);
}

