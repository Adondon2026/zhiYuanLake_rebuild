// Poly Haven Shrub 04, CC0. Four decimated branches share one indexed mesh.
// The screen mask is complementary to the distant card, including in reflections.
let shrubRange=29;
const shrubDither=`
float shrubMask(){
 return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
}`;
const shrubVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 tex;
layout(location=4) in vec4 root;
layout(location=5) in vec4 scaleYaw;
layout(location=6) in vec4 centre;
uniform mat4 vp;
uniform vec3 eye;uniform float reach;
out vec2 uv;
out vec3 N,world;
out float height,tint;
flat out float fade;
flat out vec4 air;
uniform vec3 sun;uniform mediump int mirror,directionalLight;uniform float level;
${airGLSL}
void main(){
 mat2 spin=mat2(scaleYaw.z,scaleYaw.w,-scaleYaw.w,scaleYaw.z);
 world=root.xyz+vec3(0.,pos.y*scaleYaw.y,0.);
 world.xz+=spin*(pos.xz*scaleYaw.x);
 vec2 side=spin*normal.xz;
 N=vec3(side.x,normal.y*scaleYaw.x/scaleYaw.y,side.y);
 height=clamp((world.y-centre.y)/centre.w,0.,1.);
 tint=root.w;
 air=airPath(centre.xyz-eye,sun,centre.y-level,mirror==1,directionalLight==1);
 fade=smoothstep(reach*.62,reach,distance(eye,centre.xyz));
 uv=tex;
 gl_Position=vp*vec4(world,1.);
}`;
const shrubFS=`#version 300 es
precision highp float;
${filmGLSL}
flat in vec4 air;
uniform sampler2D leaves;
uniform vec3 sun,eye;
uniform int mirror;
uniform float level;
in vec2 uv;
in vec3 N,world;
in float height,tint;
flat in float fade;
out vec4 color;
${shrubDither}
void main(){
 vec4 v=texture(leaves,uv,-.2);
 if(v.a<.35||shrubMask()<fade||(mirror==1&&world.y<level))discard;
 vec3 n=normalize(N+vec3(.0001));
 vec3 view=normalize(eye-world);
 if(dot(view,n)<0.)n=-n;
 float light=dot(n,sun);
 float transmission=max(-light,0.)*(.28+.52*pow(max(dot(-view,sun),0.),3.));
 float outer=smoothstep(.04,.96,height);
 vec3 sky=vec3(.18,.22,.26)*(.65+.35*n.y);
 vec3 direct=vec3(1.28,1.23,1.08)*(max(light,0.)+transmission);
 vec3 base=pow(v.rgb,vec3(2.2))*vec3(.71,1.04,.76);
 vec3 col=base*(sky+direct*(.28+.72*outer))*(.32+.89*outer)*tint;
 col=mix(col,air.rgb,air.a);
 if(mirror==1){color=vec4(pow(clamp(col*.55,0.,1.),vec3(1./2.2)),1.);return;}
 color=vec4(daylightFilm(col),1.);
}`;

function shrubGroups(positions){
 const groups=[];
 for(let i=0;i<positions.length;i+=8){
   let [x,y,z,w,h,type,tint,variant]=positions.slice(i,i+8);
   if(type!==2||distanceToBank(x,z)>21||h>4.3||bridgePlantExclusion(x,z))continue;
   // The mapped eastern hedge touches the coping. Move its anchor inland,
   // keeping both the distant card and the mesh centred on the same soil.
   if(distanceToBank(x,z)<1.65){
     let best=0,anchor=null;
     for(let j=0;j<16;j++){
       const u=x+1.65*Math.cos(j*Math.PI/8),v=z+1.65*Math.sin(j*Math.PI/8);
       if(!pathClear(u,v))continue;
       const d=distanceToBank(u,v);
       if(d>best){best=d;anchor=[u,v];}
     }
     if(!anchor)continue;
     [x,z]=anchor;positions[i]=x;positions[i+2]=z;
   }
   const rows=[];
   const height=Math.min(h*.73,1.86);
   const spread=Math.min(w,5.1);
   for(let j=0;j<10;j++){
     const a=j*2.39996+variant*4.7,r=j===0?0:spread*(j<=5?.204:.327);
     const dx=r*Math.cos(a),dz=r*Math.sin(a);
     if(j&&(!pathClear(x+dx,z+dz)||distanceToBank(x+dx,z+dz)<1.15))continue;
     const yaw=a+variant*j*1.7;
     rows.push(x+dx,y-.10,z+dz,Math.abs(tint)*(.95+.13*Math.sin(a)),
       spread*(j===0?1.78:j<=5?1.44:1.22),height*(j===0?4.9:(j<=5?3.97:2.6)+.61*Math.cos(a*2.)),Math.cos(yaw),Math.sin(yaw),x,y,z,height);
   }
   groups.push({x,y,z,rows,index:i,lo:[x-w*.68,y-.2,z-w*.68],hi:[x+w*.68,y+h*1.1,z+w*.68]});

 }
 return groups;
}
async function prepareShrubs(positions){
 if(new URLSearchParams(location.search).get('shrubs')==='0')return null;
 const [v,indices,vm,mid,im]=await Promise.all([unpack("assets/shrub/v.deflate",Float32Array),
  unpack("assets/shrub/i.deflate",Uint16Array),unpack("assets/shrub/v_mid.deflate",Float32Array),
  unpack("assets/shrub/i_mid.deflate",Uint16Array),textureImage("assets/shrub/leaves.webp")]);
 const p=program(shrubVS,shrubFS);
 const groups=shrubGroups(positions);
 function makeLevel(v,indices){
 const vao=gl.createVertexArray();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);
 for(const [id,n,k] of [[0,3,0],[1,3,12],[2,2,24]]){
   gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,n,gl.FLOAT,false,32,k);
 }
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
 const instances=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,instances);
 for(let i=0;i<3;i++){
   gl.enableVertexAttribArray(4+i);gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,48,16*i);
   gl.vertexAttribDivisor(4+i,1);
 }
 const stream=new Float32Array(groups.length*120);
 gl.bufferData(gl.ARRAY_BUFFER,stream.byteLength,gl.DYNAMIC_DRAW);
 return {vao,stream,instances,count:indices.length,n:0};
 }
 const levels=[makeLevel(v,indices),makeLevel(vm,mid)];
 const texture=gl.createTexture();
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,im);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 return {p,texture,groups,levels,visible:[0,0],triangles:[0,0]};
}
function drawShrubs(s,vp,e,mirror,reach){
 if(!s)return;
 const planes=clipPlanes(vp),pass=Number(mirror);
 s.visible[pass]=s.triangles[pass]=0;
 for(const l of s.levels)l.n=0;
 for(const g of s.groups){
   const d2=(g.x-e[0])**2+(g.y-e[1])**2+(g.z-e[2])**2;
   if(d2>=reach*reach||!rangeVisible(g,planes))continue;
   if(!mirror)g.close=d2<(g.close?100:64);
   const l=s.levels[!mirror&&g.close&&(reach>15||d2<16)?0:1];
   l.stream.set(g.rows,l.n);l.n+=g.rows.length;
 }
 if(!s.levels[0].n&&!s.levels[1].n)return;
 gl.useProgram(s.p);f1(s.p,'reach',reach);m4(s.p,'vp',vp);v3(s.p,'eye',e);v3(s.p,'sun',photographicSun());
 i1(s.p,'directionalLight',Number(useDirectionalSky()));i1(s.p,'mirror',pass);i1(s.p,'leaves',14);f1(s.p,'level',waterLevel+tideOffset);
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,s.texture);
 for(const l of s.levels){
   if(!l.n)continue;
   gl.bindVertexArray(l.vao);gl.bindBuffer(gl.ARRAY_BUFFER,l.instances);
   gl.bufferSubData(gl.ARRAY_BUFFER,0,l.stream,0,l.n);
   gl.drawElementsInstanced(gl.TRIANGLES,l.count,gl.UNSIGNED_SHORT,0,l.n/12);
   s.visible[pass]+=l.n/12;s.triangles[pass]+=l.count*l.n/36;
 }
}
