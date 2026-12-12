// Scene compiler, stage 2: rasterize surface radiance into two texture arrays.
// Cache format: encoded linear radiance + octahedral normal/roughness/spec strength.
const bakedWorldOptions=new URLSearchParams(location.search);
const bakedWorldEnabled=['baked','fast'].includes(bakedWorldOptions.get('world'))||bakedWorldOptions.get('compile')==='1';
const bakedQualityGuard=bakedWorldOptions.get('world')!=='fast';
let bakedWorld=null,bakedSurfaceProgram=null,bakedWorldStats=null;
const bakedRuntimeVS=vs.replace('uniform mat4 vp;','layout(location=5) in vec3 atlas;out vec2 bakeUV;flat out float bakeLayer;uniform mat4 vp;').replace('C=rgb;M=mat;','C=rgb;M=mat;bakeUV=atlas.xy;bakeLayer=atlas.z;');
const bakedRuntimeFS=`#version 300 es
precision highp float;
in vec3 P,N;flat in float M;in vec2 bakeUV;flat in float bakeLayer;
uniform highp sampler2DArray bakedColor,bakedSpec;
uniform vec3 eye,sun;uniform int mirrorPass;uniform float tideOffset;
out vec4 result;
vec3 decodeNormal(vec2 f){
 vec2 p=f*2.-1.;vec3 n=vec3(p,1.-abs(p.x)-abs(p.y));
 if(n.z<0.)n.xy=(1.-abs(n.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),n.xy));
 return normalize(n);
}
vec3 toneBaked(vec3 c){
 c=max(c,vec3(0.))*1.16;
 return pow(clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.),vec3(1./2.2));
}
void main(){
 if(mirrorPass==1&&P.y<.102+tideOffset)discard;
 vec3 uv=vec3(bakeUV,bakeLayer),c=texture(bakedColor,uv).rgb;
 c=4.*c*c;
 vec4 s=texture(bakedSpec,uv);
 vec3 v=normalize(eye-P);
 if(s.a>.001){
  vec3 n=decodeNormal(s.rg);
  if(M>=48.&&M<=51.)c+=vec3(.020,.023,.019)*s.a*pow(1.-max(0.,dot(n,v)),3.);
  else c+=vec3(.045)*s.a*pow(max(dot(n,normalize(sun+v)),0.),mix(95.,10.,s.b));
 }
 if(mirrorPass==1)result=vec4(pow(clamp(c*.55,0.,1.),vec3(1./2.2)),1.);
 else{
  float haze=1.-exp(-max(length(eye-P)-48.,0.)*.00090);
  float glow=pow(max(dot(normalize(P-eye),sun),0.),8.);
  c=mix(c,vec3(.28,.38,.48)+vec3(.14,.09,.025)*glow,haze*.88);
  result=vec4(toneBaked(c),1.);
 }
}`;
function compiledMesh(data,stride){
 const vao=gl.createVertexArray(),buffer=gl.createBuffer(),count=data.length/stride;
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
 for(const [i,n,off] of [[0,3,0],[1,3,3],[2,3,6],[3,1,9],...(stride===13?[[5,3,10]]:[])]){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,off*4);
 }
 const mesh={vao,buffer,count,ranges:[]};
 for(let first=0;first<count;first+=1536){
  const n=Math.min(1536,count-first),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let k=first*stride;k<(first+n)*stride;k+=stride)for(let a=0;a<3;a++){
   lo[a]=Math.min(lo[a],data[k+a]);hi[a]=Math.max(hi[a],data[k+a]);
  }
  mesh.ranges.push({first,count:n,lo:lo.map(x=>x-.2),hi:hi.map(x=>x+.2)});
 }
 return mesh;
}
function freeCompiledMesh(mesh){if(mesh){gl.deleteVertexArray(mesh.vao);gl.deleteBuffer(mesh.buffer);}}
function makeBakedArray(unit,plan){
 const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);
 gl.texStorage3D(gl.TEXTURE_2D_ARRAY,2,gl.RGBA8,plan.size,plan.size,plan.pages);
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAX_LEVEL,1);
 return t;
}
function bindBakedArrays(textures){
 textures.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);});
}
function finishBakedMips(textures){
 bindBakedArrays(textures);
 textures.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.generateMipmap(gl.TEXTURE_2D_ARRAY);});
}
function makeBakeWriter(){
 const vertex=vs.replace('uniform mat4 vp;','layout(location=5) in vec3 atlas;uniform mat4 vp;').replace('gl_Position=vp*vec4(P,1.);','gl_Position=vec4(atlas.xy*2.-1.,0.,1.);');
 const fragment=fs.replace('300 es\n','300 es\n#define SOLID_SHADER\n#define SURFACE_BAKE\n');
 return program(vertex,fragment);
}
function attachBakePage(fbo,textures,page){
 gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
 textures.forEach((t,i)=>gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,t,0,page));
 gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('surface bake framebuffer incomplete');
}
function renderBakePage(fbo,textures,page,plan,meshes,writer){
 const mesh=compiledMesh(surfaceBakeVertices(meshes,plan,page),13);
 try{
  attachBakePage(fbo,textures,page);
  gl.viewport(0,0,plan.size,plan.size);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  bindLighting(photoLights);
  sceneUniforms(writer,new Float32Array(16),[0,1000,0],photographicSun(),[10000,0,10000],0);
  v3(writer,'shift',zero);gl.bindVertexArray(mesh.vao);gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  // Readback only during compilation, never during roaming.
  const result=[];
  for(let i=0;i<2;i++){
   const bytes=new Uint8Array(plan.size*plan.size*4);
   gl.readBuffer(gl.COLOR_ATTACHMENT0+i);gl.readPixels(0,0,plan.size,plan.size,gl.RGBA,gl.UNSIGNED_BYTE,bytes);result.push(bytes);
  }
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('surface bake/readback failed');
  return result;
 }finally{freeCompiledMesh(mesh);}
}
function uploadBakedPage(textures,page,plan,data){
 for(let i=0;i<2;i++){
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D_ARRAY,textures[i]);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,page,plan.size,plan.size,1,gl.RGBA,gl.UNSIGNED_BYTE,data[i]);
 }
}
async function prepareBakedWorld(){
 if(!bakedWorldEnabled){shoreWorld.sourceVertices=null;quayMeshes[Number(refined)].sourceVertices=null;return;}
 const started=performance.now(),meshes=[shoreWorld,quayMeshes[Number(refined)]];
 let textures=[],fbo=null,writer=null,compiled=[];
 const oldViewport=gl.getParameter(gl.VIEWPORT),oldDepth=gl.isEnabled(gl.DEPTH_TEST);
 try{
  if(gl.getParameter(gl.MAX_DRAW_BUFFERS)<2||gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS)<4)throw Error('GPU does not support the compiler texture layout');
  const size=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const plan=planSurfaceAtlas(meshes,size,4);
  if(!plan.pages||!plan.charts.length)throw Error('no compatible charts');
  bakedSurfaceProgram=program(bakedRuntimeVS,bakedRuntimeFS);
  textures=[makeBakedArray(0,plan),makeBakedArray(1,plan)];
  const key=surfaceCacheKey(plan);
  let cached=await readSurfaceCache(key,plan),pages=[],cacheSource=cached?'indexeddb':null;
  if(!cached){cached=await readSurfaceArtifact(key,plan);if(cached)cacheSource='artifact';}
  if(cached){
   $('startup').textContent='正在加载已编译场景…';
   for(let p=0;p<plan.pages;p++)uploadBakedPage(textures,p,plan,cached[p]);
  }else{
   writer=makeBakeWriter();fbo=gl.createFramebuffer();
   gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
   for(let p=0;p<plan.pages;p++){
    $('startup').textContent='正在编译静态场景 '+(p+1)+' / '+plan.pages+'（首次运行）';
    await new Promise(resolve=>setTimeout(resolve,0));
    pages.push(renderBakePage(fbo,textures,p,plan,meshes,writer));
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   await writeSurfaceCache(key,plan,pages);
  }
  finishBakedMips(textures);
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('GPU surface texture allocation or bake failed');
  for(const [i,mesh] of meshes.entries()){
   const split=splitCompiledSurface(mesh,i,plan);
   compiled.push({source:mesh,baked:compiledMesh(split.baked,13),live:compiledMesh(split.live,10),groups:split.groups});
  }
  bakedWorld={textures,compiled};
  bakedWorldStats={version:surfaceBakeVersion,pages:plan.pages,size,qualityGuard:bakedQualityGuard,groups:compiled.reduce((s,m)=>s+m.groups.length,0),charts:plan.charts.length,eligible:plan.eligible,scale:plan.scale,bakedTriangles:compiled.reduce((s,m)=>s+m.baked.count/3,0),liveTriangles:compiled.reduce((s,m)=>s+m.live.count/3,0),cacheHit:!!cached,cacheSource:cacheSource||'generated',compileMs:Math.round(performance.now()-started),textureMiB:Math.round(plan.pages*size*size*8*1.25/1048576)};
  showSurfaceExport(key,plan,cached||pages);
  console.info('[Baked world]',JSON.stringify(bakedWorldStats));
 }catch(e){
  console.warn('Baked world unavailable; using original renderer.',e);
  for(const t of textures)gl.deleteTexture(t);
  for(const m of compiled){freeCompiledMesh(m.baked);freeCompiledMesh(m.live);}
  bakedWorld=null;bakedWorldStats={error:String(e)};
 }finally{
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  if(fbo)gl.deleteFramebuffer(fbo);if(writer)gl.deleteProgram(writer);
  if(oldDepth)gl.enable(gl.DEPTH_TEST);else gl.disable(gl.DEPTH_TEST);
  gl.viewport(...oldViewport);bindLighting(photoLights);
  for(const m of meshes)m.sourceVertices=null;
 }
}
function drawSurfaceRuns(program,mesh,runs){
 if(!runs.length)return;
 v3(program,'shift',zero);gl.bindVertexArray(mesh.vao);
 for(const r of runs)gl.drawArrays(gl.TRIANGLES,r.first,r.count);
}
function drawCompiledSurfaces(vp,eye,sun,mirror,extraPlanes,liveProgram){
 const p=bakedSurfaceProgram,planes=clipPlanes(vp).concat(extraPlanes);
 const focal=(mirror?mirrorTarget.height:cv.height)/(2*Math.tan((fov+(mirror?.095:0))*.5));
 const selected=bakedWorld.compiled.map(m=>selectSurfaceRuns(m.groups,planes,eye,focal,bakedQualityGuard));
 gl.useProgram(p);m4(p,'vp',vp);v3(p,'eye',eye);v3(p,'sun',sun);v3(p,'shift',zero);
 f1(p,'tideOffset',tideOffset);i1(p,'mirrorPass',Number(mirror));i1(p,'bakedColor',0);i1(p,'bakedSpec',1);
 bindBakedArrays(bakedWorld.textures);
 for(let i=0;i<bakedWorld.compiled.length;i++)drawSurfaceRuns(p,bakedWorld.compiled[i].baked,selected[i].baked);
 gl.useProgram(liveProgram);
 for(let i=0;i<bakedWorld.compiled.length;i++){
  const m=bakedWorld.compiled[i];
  drawSurfaceRuns(liveProgram,m.baked,selected[i].live);
  if(m.live.count)meshDrawVisible(liveProgram,m.live,zero,vp,extraPlanes);
 }
 if(bakedWorldStats)bakedWorldStats[mirror?'lastMirror':'lastMain']={
  bakedTriangles:selected.reduce((s,m)=>s+m.bakedCount/3,0),
  nearLiveTriangles:selected.reduce((s,m)=>s+m.liveCount/3,0),
  draws:selected.reduce((s,m)=>s+m.baked.length+m.live.length,0)
 };
}
