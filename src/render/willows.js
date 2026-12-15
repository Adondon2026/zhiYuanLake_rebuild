// Weeping Willow, vinish.dev, CC BY 4.0. See assets/willow/CREDITS.md.
const willowVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec2 uv;
layout(location=2) in vec4 normal;
layout(location=3) in vec4 shade0;
layout(location=4) in vec4 shade1;
layout(location=5) in vec4 root;
layout(location=6) in vec4 shape;
uniform mat4 vp;
uniform vec3 eye,sun;
uniform float level;
uniform mediump int mirror,directionalLight;
out vec2 tex;
out vec3 irradiance;
flat out vec4 air;
flat out float range;
out float altitude;
${airGLSL}
void main(){
 mat2 rot=mat2(shape.z,shape.w,-shape.w,shape.z);
 vec3 local=pos/2048.;
 vec3 p=root.xyz+vec3(0.,local.y*shape.y,0.);
 p.xz+=rot*local.xz*shape.x;
 tex=uv/4096.;
 int id=int(abs(root.w));
 float tint=fract(root.w)*2.;
 float transmission=id<4?shade0[id]:shade1[id-4];
 vec2 nxz=rot*normal.xz;
 vec3 n=normalize(vec3(nxz.x,normal.y*shape.x/shape.y,nxz.y));
 float height=local.y*.103;
 float incidence=dot(n,sun);
 float lit=sqrt(transmission);
 if(normal.w>.5){
   vec2 radial=normalize(p.xz-root.xz+vec2(.001));
   float side=dot(sun.xz,radial);
   float rim=max(0.,dot(normalize(p-eye),sun));
   float direct=.36+.46*abs(incidence)+.28*max(0.,side)+.24*rim*rim;
   vec3 diffuse=vec3(.133,.172,.204)*(.54+.46*height);
   vec3 hue=mix(vec3(.79,.94,1.14),vec3(1.09,1.,.90),.5+.5*shape.z);
   irradiance=tint*hue*(diffuse+vec3(1.14,1.08,.96)*lit*direct);
 }else{
   vec3 sky=vec3(.176,.214,.239)*(.78+.39*n.y);
   float contact=.34+.66*smoothstep(.0,.70,local.y);
   irradiance=tint*contact*(sky+vec3(1.86,1.73,1.46)*max(incidence,0.)*lit);
 }
 altitude=p.y-level;
 range=length(root.xyz-eye);
 vec3 center=root.xyz+vec3(0.,shape.y*5.,0.);
 air=airPath(center-eye,sun,center.y-level,mirror==1,directionalLight==1);
 gl_Position=vp*vec4(p,1.);
}`;
const willowFS=`#version 300 es
precision highp float;
in vec2 tex;
in vec3 irradiance;
in float altitude;
flat in vec4 air;
flat in float range;
uniform sampler2D surface;
uniform int mirror,leaves;
uniform float reach;
out vec4 color;
${shrubDither}
${filmGLSL}
void main(){
 vec4 albedo=texture(surface,tex,leaves==1?.17:0.);
 if(mirror==1&&altitude<0.)discard;
 float fade=smoothstep(.76*reach,reach,range);
 if(mirror==1&&shrubMask()<fade)discard;
 float coverage=1.;
 vec3 base=albedo.rgb;
 if(leaves==1){
   if(albedo.a<.127)discard;
   base/=max(albedo.a,.15);
   base*=vec3(.79,.843,.91);
   base=mix(base,vec3(dot(base,vec3(.21,.72,.07))),.19);
   coverage=smoothstep(.12,.64,albedo.a);
 }
 vec3 col=mix(pow(base,vec3(2.2))*irradiance,air.rgb,air.a);
 if(mirror==1){
   if(coverage<.41)discard;
   color=vec4(pow(clamp(col*.55,0.,1.),vec3(1./2.2)),1.);
 }else color=vec4(daylightFilm(col),coverage*(1.-fade));
}`;
async function prepareWillows(placements){
 if(new URLSearchParams(location.search).get('willows')==='0')return null;
 const [data,barkImage,leafImage]=await Promise.all([
   unpack("assets/willow/tree.deflate",Uint8Array),
   textureImage("assets/willow/bark.jpg"),textureImage("assets/willow/leaves.png")
 ]);
 const [points,wood,leaves,midWood,midLeaves]=new Uint32Array(data.buffer,data.byteOffset,5);
 const split=20+points*24;
 if(data.byteLength!==split+2*(wood+leaves+midWood+midLeaves))throw Error('柳树几何数据长度异常');
 const trees=[];
 for(let i=0;i<placements.length;i+=8){
   const [x,y,z,w,h,species,tint,variant]=placements.slice(i,i+8);
   if(species!==1&&species!==5)continue;
   const id=Math.floor((1+variant)*4)&7,a=id*Math.PI/4;
   const r=w*.68;
   trees.push({x,y,z,lo:[x-r,y-.2,z-r],hi:[x+r,y+h+.2,z+r],
      row:[x,y,z,id+.5*Math.abs(tint),w/(9.4+.64*variant),h/(10.19+.4*variant),Math.cos(a),Math.sin(a)]});
 }
 const p=program(willowVS,willowFS);
 const verts=gl.createBuffer(),indices=gl.createBuffer();
 gl.bindVertexArray(null);
 gl.bindBuffer(gl.ARRAY_BUFFER,verts);
 gl.bufferData(gl.ARRAY_BUFFER,data.subarray(20,split),gl.STATIC_DRAW);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.subarray(split),gl.STATIC_DRAW);
 function level(offset,nWood,nLeaves){
   const vao=gl.createVertexArray(),buffer=gl.createBuffer(),stream=new Float32Array(trees.length*8);
   gl.bindVertexArray(vao);
   gl.bindBuffer(gl.ARRAY_BUFFER,verts);
   for(const [i,n,type,normalize,start] of [[0,3,gl.SHORT,false,0],[1,2,gl.SHORT,false,6],
     [2,4,gl.BYTE,true,10],[3,4,gl.UNSIGNED_BYTE,true,16],[4,4,gl.UNSIGNED_BYTE,true,20]]){
     gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,type,normalize,24,start);
   }
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   gl.bufferData(gl.ARRAY_BUFFER,stream.byteLength,gl.DYNAMIC_DRAW);
   for(let i=5;i<=6;i++){
     gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,(i-5)*16);gl.vertexAttribDivisor(i,1);
   }
   return {vao,buffer,stream,n:0,offset,nWood,nLeaves};
 }
 const levels=[level(0,wood,leaves),level(wood+leaves,midWood,midLeaves)];
 const textures=[barkImage,leafImage].map((image,k)=>{
   const t=gl.createTexture();gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,t);
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,k===1);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image);
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   if(k===1)gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.generateMipmap(gl.TEXTURE_2D);
   return t;
 });
 return {trees,p,levels,textures,visible:[0,0],triangles:[0,0]};
}
function drawWillows(set,vp,eye,mirror,reach){
 const {trees,p,levels,textures}=set,pass=Number(mirror);
 const planes=clipPlanes(vp);
 for(const l of levels)l.n=0;
 for(const tree of trees){
   const d2=(tree.x-eye[0])**2+(tree.y-eye[1])**2+(tree.z-eye[2])**2;
   if(d2>=reach*reach||!rangeVisible(tree,planes))continue;
   if(!mirror)tree.close=d2<(tree.close?400:289);
   const l=levels[!mirror&&tree.close?0:1];
   l.stream.set(tree.row,l.n);l.n+=8;
 }
 set.visible[pass]=set.triangles[pass]=0;
 if(!levels.some(l=>l.n))return;
 gl.useProgram(p);m4(p,'vp',vp);v3(p,'eye',eye);v3(p,'sun',photographicSun());
 i1(p,'directionalLight',Number(useDirectionalSky()));i1(p,'mirror',pass);
 f1(p,'level',waterLevel+tideOffset);f1(p,'reach',reach);i1(p,'surface',14);
 gl.activeTexture(gl.TEXTURE14);
 for(const l of levels)if(l.n){
    gl.bindBuffer(gl.ARRAY_BUFFER,l.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,l.stream,0,l.n);
    set.visible[pass]+=l.n/8;set.triangles[pass]+=(l.n/8)*(l.nWood+l.nLeaves)/3;
 }
 for(let i=0;i<2;i++){
   gl.bindTexture(gl.TEXTURE_2D,textures[i]);i1(p,'leaves',i);
   if(!i&&!mirror){
     gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ZERO);
   }
   for(const l of levels)if(l.n){
     gl.bindVertexArray(l.vao);
     gl.drawElementsInstanced(gl.TRIANGLES,i?l.nLeaves:l.nWood,gl.UNSIGNED_SHORT,
       2*(l.offset+(i?l.nWood:0)),l.n/8);
   }
 }
 if(!mirror)gl.disable(gl.BLEND);
}
