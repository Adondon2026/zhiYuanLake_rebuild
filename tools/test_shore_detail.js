// Run the actual lake and LOD builders without a browser. Preserve chart topology,
// rail end points and the physical boundary of the U-shaped floating dock.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const files=JSON.parse(read('src/order.json')).filter(p=>p.startsWith('src/scene/')||
 ['src/core/webgl-mesh.js','src/core/polygon.js','src/assets/dock-shell.js','src/render/shore-detail.js'].includes(p));
const core=read('src/core/context.js');
const test=new Function('assert','URLSearchParams',[`'use strict';
 const fov=.87, location={search:''}, registerCollisionTriangles=()=>{};
 let indices=null;
 const gl=new Proxy({bufferData:(target,data)=>{if(data instanceof Uint32Array)indices=data;}},{get:(o,k)=>o[k]||(()=>{})});
`,core.slice(core.indexOf('const add=')),...files.map(read),
`[farGround,shoreWorld,floatMesh,water]=makeLake();
const source=shoreWorld.sourceVertices;
prepareShoreDetail();
const {runs,tiers,quay,pontoon}=shoreDetail;
assert.equal(tiers.first+tiers.count,quayMeshes[1].count);
assert.ok(tiers.ranges.every(r=>r.first>=tiers.first&&r.first+r.count<=quayMeshes[1].count));
assert.equal(tiers.ranges.reduce((n,r)=>n+r.count,0),tiers.count);
assert.ok(quay.count<tiers.first*.4);
assert.ok(pontoon.count<floatMesh.count*.4);
assert.equal(bridgeMouldings.length,8);
let end=0;
for(const run of runs){
 assert.equal(run.first,end);
 end+=run.count;
 if(!run.simplified)continue;
 assert.ok(run.elements<run.count);
 for(const index of indices.subarray(run.offset,run.offset+run.elements)){
    assert.ok(index>=run.first&&index<end);
    assert.equal(source[index*10+9],41);
 }
}
assert.equal(end,shoreWorld.count);
for(const {joints} of bridgeMouldings){
 const stations=simplifyMoulding(joints,.012);
 assert.equal(stations[0],0);
 assert.equal(stations.at(-1),joints.length-1);
 for(let i=1;i<stations.length;i++){
   const a=stations[i-1],b=stations[i];
   for(let j=a+1;j<b;j++){
     const t=(joints[j]-joints[a])/(joints[b]-joints[a]);
     const estimate=bridgeTop(joints[a])*(1-t)+bridgeTop(joints[b])*t;
     assert.ok(Math.abs(estimate-bridgeTop(joints[j]))<=.0120001);
   }
 }
}
const dock=builder();
buildPontoons(dock,true);
const v=dock.finish(false,false,false,true).sourceVertices;
const cells=new Set();
for(let i=0;i<v.length;i+=30){
 const center=[0,1,2].map(j=>(v[i+j]+v[i+10+j]+v[i+20+j])/3);
 const [u,w]=dockLocal(center[0],center[2]);
 assert.ok(onFloat(u,w));
 if(v[i+9]===25){
   cells.add(Math.floor(2*u)+','+Math.floor(2*w));
   assert.ok(Math.abs(center[1]-dockTop)<1e-5);
 }
}
assert.equal(cells.size,176);
assert.equal(selectShoreDetail([-109,1.53,-6],false,778).pontoon,pontoon);
assert.equal(selectShoreDetail([-117,7.2,-15],false,778).pontoon,floatMesh);
const near=selectShoreDetail([-117,1.4,-16],false,778);
assert.equal(near.pontoon,floatMesh);
const distant=selectShoreDetail([-9,6,18],true,225);
assert.equal(distant.pontoon,pontoon);
assert.equal(distant.quay,quay);
assert.equal(near.pontoon,floatMesh);
console.log('Shore detail OK, modules',cells.size,'coarse rail triangles',indices.length/3,'pontoon',pontoon.count/3);`].join('\n'));
test(assert,URLSearchParams);
