// Export a private copy of the live layout without changing the runtime or lighting bake.
const fs=require('fs'),path=require('path');
process.chdir(path.resolve(__dirname,'../..'));
const read=p=>fs.readFileSync(p,'utf8'), order=JSON.parse(read('src/order.json'));
const head=read('src/core/context.js');
const files=order.filter(p=>p.startsWith('src/scene/')||['src/assets/dock-shell.js','src/core/polygon.js','src/core/webgl-mesh.js'].includes(p));
const src=["'use strict';const gl=new Proxy({},{get:()=>()=>({})}),registerCollisionTriangles=()=>{};",
 head.slice(head.indexOf('const add=')),...files.map(p=>p==='src/scene/build-lake.js'?read(p).replace('modules.finish(true,false)','modules.finish(true,false,false,true)'):read(p)),
 ...['daylight','shrubs','landscape-cards'].map(n=>read('src/render/'+n+'.js')),
 `[farGround,shoreWorld,floatMesh,water]=makeLake();placeVegetation();
 return {shore:shoreWorld.sourceVertices,quay:quayMeshes[1].sourceVertices,pontoon:floatMesh.sourceVertices,water:water.clipTriangles,posts:bridgePostPositions,
 far:(()=>{const extra=[];seed=412;for(let i=0;i<460;i++){
 const x=145+rand()*104,z=-205+rand()*439;
 if(clearPlantSite(x,z,2)&&!campus.some(b=>inside(b.p,x,z)))extra.push(x,z,6+rand()*10,rand()*6.28);
 }return extra})(),plants:landscapePlacements(),trees:TREE_LOCATIONS.flatMap(([x,z,s,a,h])=>[x,terrainY(x,z),z,s,a,h]),tufts:grassLocations().flatMap(([x,z,s])=>[x,terrainY(x,z),z,s]),
 profile:Array.from({length:281},(_,i)=>{let u=i/8-13;return [u,apronBack(u),lowerEdge(u),quayProfile(u).nose]}).flat()}`].join('\n');
fs.mkdirSync('dist/master',{recursive:true});
for(const [key,v] of Object.entries(new Function(src)())){
 if(!v||!v.length||!v.every(Number.isFinite))throw Error('Invalid '+key);
 fs.writeFileSync('dist/master/'+key+'.bin',Buffer.from(new Float32Array(v).buffer));console.log(key,v.length);
}
