// Pure scene/compiler regression. No GPU or browser shader validation.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const paths=["src/core/context.js","src/core/webgl-mesh.js","src/scene/survey-geometry.js","src/scene/quay.js","src/assets/dock-shell.js","src/scene/waterfront.js","src/core/polygon.js","src/scene/lake-boundary.js","src/scene/bridge-rails.js","src/scene/park.js","src/scene/build-lake.js","src/scene/campus-data.js","src/scene/campus.js","src/scene/vegetation-layout.js","src/ui/collision.js","src/ui/camera.js","src/compiler/surface-layout.js"];
const code=paths.map(p=>{const s=fs.readFileSync(path.join(root,p),'utf8');return p==="src/core/context.js"?s.slice(s.indexOf("const add=")):s;}).join('\n');
const mock=`'use strict';const gl=new Proxy({},{get:(o,k)=>()=>({})}),cv={addEventListener(){},requestPointerLock(){}},nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',setAttribute(){}});return nodes.get(id)},document={pointerLockElement:cv,body:{dataset:{renderer:'ready'}},addEventListener(){},querySelectorAll(){return[]}},window={addEventListener(){}},localStorage={getItem(){return '{}'},setItem(){}},resetExposure=()=>{};`;
const result=new Function(mock+code+`
[farGround,shoreWorld,floatMesh,water]=makeLake();
const meshes=[shoreWorld,quayMeshes[1]],p=planSurfaceAtlas(meshes),q=planSurfaceAtlas(meshes);
if(JSON.stringify(p)!==JSON.stringify(q))throw Error('Nondeterministic chart packing');
const occupied=Array.from({length:p.pages},()=>new Uint8Array(p.size*p.size));
for(const c of p.charts){
 if(c.x<0||c.y<0||c.x+c.w>p.size||c.y+c.h>p.size)throw Error('Chart overflow');
 const bitmap=occupied[c.page];
 for(let y=c.y;y<c.y+c.h;y++)for(let x=c.x;x<c.x+c.w;x++){const i=y*p.size+x;if(bitmap[i])throw Error('Overlapping charts');bitmap[i]=1;}
 for(let j=0;j<3;j++){
  const uv=surfaceUV(c,j,p.size);
  if(uv[0]<(c.x+.5)/p.size||uv[0]>(c.x+c.w-.5)/p.size||uv[1]<(c.y+.5)/p.size||uv[1]>(c.y+c.h-.5)/p.size||uv[2]!==c.page)throw Error('Invalid chart UV');
  const v=surfaceVertexAt(meshes[c.meshIndex].sourceVertices,c,...c.xy[j]);
  for(let k=0;k<10;k++)if(Math.abs(v[k]-meshes[c.meshIndex].sourceVertices[c.i+j*10+k])>1e-4)throw Error('Attribute interpolation mismatch');
 }
}
let vertices=0;
for(let i=0;i<p.pages;i++){const v=surfaceBakeVertices(meshes,p,i);if(!v.every(Number.isFinite))throw Error('Nonfinite bake vertices');vertices+=v.length/13;}
const splits=meshes.map((m,i)=>splitCompiledSurface(m,i,p));
for(let i=0;i<2;i++){
 const s=splits[i];if(s.baked.length/13+s.live.length/10!==meshes[i].count)throw Error('Lost source triangle');
 if(s.groups.reduce((n,g)=>n+g.count,0)!==s.baked.length/13)throw Error('Group coverage mismatch');
}
const [x,z]=dockWorld(-2.1,-6.35),e=[x,1.85,z],proj=perspective(70*Math.PI/180,1546/796,.09,1000);
let guarded=0,near=0,visible=0,draws=0;
for(let k=0;k<36;k++){
 const a=k*Math.PI/18,v=[Math.sin(a),-.03,Math.cos(a)],vp=mm(proj,look(e,add(e,v))),planes=clipPlanes(vp);
 for(const s of splits){
  const r=selectSurfaceRuns(s.groups,planes,e,796/(2*Math.tan(35*Math.PI/180)),true),fast=selectSurfaceRuns(s.groups,planes,e,796/(2*Math.tan(35*Math.PI/180)),false);
  if(r.bakedCount+r.liveCount!==fast.bakedCount||fast.liveCount)throw Error('LOD lost geometry');
  guarded+=r.bakedCount/3;near+=r.liveCount/3;visible+=fast.bakedCount/3;draws+=r.baked.length+r.live.length;
 }
}
return {pages:p.pages,eligible:p.eligible,charts:p.charts.length,bakeVertices:vertices,meshes:splits.map(s=>({baked:s.baked.length/39,live:s.live.length/30,groups:s.groups.length})),guarded,near,visible,draws};`)();
assert.ok(result.pages<=4&&result.charts>45000&&result.guarded>0&&result.near>0);
console.log(JSON.stringify(result,null,2));
console.log('Scene compiler regression passed.');
