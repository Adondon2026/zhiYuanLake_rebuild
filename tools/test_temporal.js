// Actual geometry + camera math regression, no GPU timings.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const paths=["src/core/context.js","src/core/webgl-mesh.js","src/scene/survey-geometry.js","src/scene/quay.js","src/assets/dock-shell.js","src/scene/waterfront.js","src/core/polygon.js","src/scene/lake-boundary.js","src/scene/bridge-rails.js","src/scene/park.js","src/scene/build-lake.js","src/scene/campus-data.js","src/scene/campus.js","src/scene/vegetation-layout.js","src/ui/collision.js","src/ui/camera.js"];
const code=paths.map(p=>{const s=read(p);return p==="src/core/context.js"?s.slice(s.indexOf("const add=")):s;}).join('\n');
const mock=`'use strict';const gl=new Proxy({},{get:(o,k)=>()=>({})}),cv={addEventListener(){},requestPointerLock(){}},nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',setAttribute(){}});return nodes.get(id)},document={pointerLockElement:cv,body:{dataset:{renderer:'ready'}},addEventListener(){},querySelectorAll(){return[]}},window={addEventListener(){}},localStorage={getItem(){return '{}'},setItem(){}},resetExposure=()=>{};`;
const t=read('src/render/temporal.js'),v=read('src/render/voyage.js');
const pure=t.slice(t.indexOf('function inverseMatrix4('),t.indexOf('const temporalFS='));
const routeCode=v.slice(v.indexOf('function voyageCandidate('),v.indexOf('function voyageCamera('));
const r=new Function(mock+code+pure+routeCode+`
[farGround,shoreWorld,floatMesh,water]=makeLake();const route=voyageCandidate();let safe=0;
for(let i=0;i<360;i++){const a=i*Math.PI/180,x=route.center[0]+route.radius*Math.cos(a),z=route.center[1]+route.radius*Math.sin(a);if(isWater(x,z)&&boatCanMove(x,z))safe++;}
function mul4(m,v){return Array.from({length:4},(_,r)=>v.reduce((s,x,c)=>s+m[c*4+r]*x,0));}
let maxError=0,shiftError=0;
for(let i=0;i<16;i++){const e=[-110,1.75,-8],dir=norm([Math.sin(i*.1),-.03,Math.cos(i*.1)]),vm=look(e,add(e,dir));const stable=perspective(70*Math.PI/180,1.8,.09,1000),p=stable.slice(),j=temporalJitter(i,900,500);p[8]=j[0];p[9]=j[1];const vp=mm(p,vm),base=mm(stable,vm),iv=inverseMatrix4(vp),pt=[...add(e,mul(dir,20)),1],a=mul4(vp,pt),b=mul4(base,pt),back=mul4(iv,a);maxError=Math.max(maxError,...back.map((v,k)=>Math.abs(v/back[3]-pt[k])));shiftError=Math.max(shiftError,Math.abs(a[0]/a[3]-b[0]/b[3]+j[0]),Math.abs(a[1]/a[3]-b[1]/b[3]+j[1]));}
return {route,safe,total:360,maxError,shiftError};`)();
assert.equal(r.safe,r.total);assert.ok(r.route.radius>=2);assert.ok(r.maxError<.003&&r.shiftError<1e-5);console.log(r);
console.log('Temporal camera math and voyage route regression passed.');
