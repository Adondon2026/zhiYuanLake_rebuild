// Headless regression of actual scene geometry and the fixed-step controller.
// WebGL and DOM calls are stubbed; this is not a browser or rendering test.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const paths=["src/core/context.js","src/core/webgl-mesh.js","src/scene/survey-geometry.js","src/scene/quay.js","src/assets/dock-shell.js","src/scene/waterfront.js","src/core/polygon.js","src/scene/lake-boundary.js","src/scene/bridge-rails.js","src/scene/park.js","src/scene/build-lake.js","src/scene/campus-data.js","src/scene/campus.js","src/scene/vegetation-layout.js","src/render/daylight.js","src/render/shrubs.js","src/render/landscape-cards.js","src/ui/collision.js","src/ui/camera.js"];
const code=paths.map(p=>{const s=fs.readFileSync(path.join(root,p),'utf8');return p==="src/core/context.js"?s.slice(s.indexOf("const add=")):s;}).join('\n');
const mock=`'use strict';const gl=new Proxy({},{get:(o,k)=>()=>({})}),cv={addEventListener(){},requestPointerLock(){}},nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',setAttribute(){}});return nodes.get(id)},document={pointerLockElement:cv,body:{dataset:{renderer:'ready'}},addEventListener(){},querySelectorAll(){return[]}},window={addEventListener(){}},localStorage={getItem(){return '{}'},setItem(){}},resetExposure=()=>{};`;
const result=new Function(mock+code+`
[farGround,shoreWorld,floatMesh,water]=makeLake();placeVegetation();prepareCollisionWorld();
// Check shoreline planting against navigable water and the shore exclusion band.
const tufts=grassLocations();
if(!tufts.length || tufts.some(([x,z])=>!pathClear(x,z)||distanceToBank(x,z)<1.4))
  throw new Error('Invalid ground cover on the shoreline');
if(TREE_LOCATIONS.some(([x,z])=>isWater(x,z)))
  throw new Error('Tree trunk inside the lake');
const shrubs=shrubGroups(landscapePlacements());
if(!shrubs.length)throw new Error('No shoreline shrubs');
for(const g of shrubs){
  if(g.rows.length>120||!g.rows.length||g.rows.length%12||!g.rows.every(Number.isFinite))
    throw new Error('Invalid shrub instances');
  for(let i=0;i<g.rows.length;i+=12){
    const x=g.rows[i],z=g.rows[i+2];
    if(isWater(x,z)||distanceToBank(x,z)<1.14)throw new Error('Shrub in water or stone coping: '+[x,z]);
  }
}
// Validate the rendered road and paving, including canopies and understory.
{
 const rows=landscapePlacements();
 const roots=[...TREE_LOCATIONS,...tufts,
  ...Array.from({length:rows.length/8},(_,i)=>[rows[8*i],rows[8*i+2]]),
  ...shrubs.flatMap(g=>Array.from({length:g.rows.length/12},(_,i)=>[g.rows[i*12],g.rows[i*12+2]]))];
 for(const [x,z] of roots){
  const y=groundAt(x,z);
  if(!roadClear(x,z,0)||(collisionCells.get(cellKey(x,z))?.floors||[]).some(t=>
   [12,31,44,49].includes(t.m)&&triangleHeight(t,x,z)!==null&&t.hi>=y-.001))
    throw new Error('Plant on hardscape: '+[x,z]);
 }
 for(let u=-12.5;u<22;u++)for(let v=apronBack(u)+.05;v<lowerEdge(u)-.02;v+=.15){
  const y=groundAt(...dockWorld(u,v));
  if(Math.abs(y-dockPavingHeight)>.001)throw new Error('Uneven paving: '+[u,v,y]);
 }
 teleportTo(...dockWorld(0,-6));heading=Math.PI-dockAngle;keys.add('KeyW');
 for(let i=0;i<455;i++)tickPlayer(physicsStep);
 keys.clear();
 if(flying||!grounded||dockLocal(feet[0],feet[2])[1]<1||Math.abs(feet[1]-dockPavingHeight)>.001)
  throw new Error('Cannot walk onto the pontoon: '+feet);
}
// Each bay has two triangles per distant strip and eleven turned stones.
for(const group of bridgeRailGroups){
  if(group.edges.length!==2 || group.edges.some(edge=>edge.instances*12!==group.distant.count*11)){
    throw new Error('Inconsistent twin bridge railing levels of detail');
  }
}
const surfaces={dock:groundAt(...dockWorld(-2.1,-6.35)),float:groundAt(...dockWorld(-2.67,1.25)),water:groundAt(...dockWorld(9,17.1))};
spawnPlayer();const spawn=feet.slice();keys.add('KeyW');for(let i=0;i<120;i++)tickPlayer(physicsStep);const walked=Math.hypot(feet[0]-spawn[0],feet[2]-spawn[2]);
keys.clear();spawnPlayer();jumpRequested=true;let apex=feet[1],bottom=feet[1];for(let i=0;i<180;i++){tickPlayer(physicsStep);apex=Math.max(apex,feet[1]);}const landed=grounded&&Math.abs(feet[1]-bottom)<.001;
const crossings=[];
for(const {p} of bridgeDecks){const a=mul(add(p[0],p[1]),.5),b=mul(add(p[2],p[3]),.5),d=sub(b,a),q=add(a,mul(d,-.055)),end=add(a,mul(d,1.045));teleportTo(...q);heading=Math.atan2(-d[0],-d[1]);keys.add('KeyW');runMode=true;for(let i=0;i<Math.ceil(Math.hypot(...sub(end,q))/4.9*120);i++)tickPlayer(physicsStep);crossings.push({remaining:Math.hypot(feet[0]-end[0],feet[2]-end[1]),flight:flying});keys.clear();}
spawnPlayer();const before=feet.slice();toggleFlight();const flightNoJump=JSON.stringify(feet)===JSON.stringify(before);toggleFlight();for(let i=0;i<120;i++)tickPlayer(physicsStep);
const afterFlight=grounded;
spawnPlayer();runMode=true;keys.add('KeyW');tickPlayer(physicsStep);const persistentRun=sprinting;keys.clear();tickPlayer(physicsStep);keys.add('KeyW');tickPlayer(physicsStep);const runAfterRelease=sprinting;
spawnPlayer();tapSprint=true;keys.add('KeyW');tickPlayer(physicsStep);const temporaryRun=sprinting;keys.clear();tapSprint=false;tickPlayer(physicsStep);keys.add('KeyW');tickPlayer(physicsStep);const walkedAfterTap=!sprinting;
spawnPlayer();const savedGround=groundAt,savedBlocked=blockedAt;let idleQueries=0;groundAt=(...args)=>{idleQueries++;return savedGround(...args);};blockedAt=(...args)=>{idleQueries++;return savedBlocked(...args);};for(let i=0;i<120;i++){heading+=.01;tickPlayer(physicsStep);}groundAt=savedGround;blockedAt=savedBlocked;
return {surfaces,walked,apex:apex-bottom,landed,crossings,flightNoJump,landedAfterFlight:afterFlight,persistentRun,runAfterRelease,temporaryRun,walkedAfterTap,idleQueries};`)();
console.log(JSON.stringify(result,null,2));
assert.ok(Math.abs(result.surfaces.dock-.30)<.001);
assert.ok(Math.abs(result.surfaces.float-result.surfaces.dock)<.001);
assert.equal(result.surfaces.water,null);
assert.ok(result.walked>1.8&&result.walked<2.05);
assert.ok(result.apex>.60&&result.apex<.69&&result.landed);
assert.ok(result.crossings.every(c=>c.remaining<2.5&&!c.flight));
assert.ok(result.flightNoJump&&result.landedAfterFlight);
assert.ok(result.persistentRun&&result.runAfterRelease&&result.temporaryRun&&result.walkedAfterTap);
assert.equal(result.idleQueries,0);
console.log('Roaming geometry and movement regression passed.');
