// Export the same world geometry and tree placements as the browser, without a GPU.
const fs = require('node:fs');
const path = require('node:path');
process.chdir(path.join(__dirname,'../..'));
const files = JSON.parse(fs.readFileSync('src/order.json','utf8'));
const read = name=>fs.readFileSync(name,'utf8');
const sources = files.filter(name=>name.startsWith('src/scene/') ||
  ['src/assets/dock-shell.js','src/core/polygon.js','src/core/webgl-mesh.js'].includes(name));
const core = read('src/core/context.js');
const mock = 'const gl=new Proxy({},{get:()=>()=>({})}),registerCollisionTriangles=()=>{};';
const source = ["'use strict';", mock,core.slice(core.indexOf('const add=')), ...sources.map(read),
  read('src/render/daylight.js'),read('src/render/shrubs.js'),read('src/render/landscape-cards.js'),
  `[farGround,shoreWorld,floatMesh,water]=makeLake();
   placeVegetation();
   return [shoreWorld.sourceVertices,quayMeshes[1].sourceVertices,water.clipTriangles,
           landscapePlacements(),TREE_LOCATIONS];`].join('\n');
const [shore,quay,water,plants,trees]=new Function(source)();
fs.mkdirSync('dist/lake',{recursive:true});
for(const [name,values] of Object.entries({shore,quay,water,plants,trees:trees.flat()})){
  const floats=new Float32Array(values);
  fs.writeFileSync('dist/lake/'+name+'.bin',Buffer.from(floats.buffer));
  console.log(name, floats.length);
}


