// Run the real capture policy with a simulated clock. Stop before any GPU draw.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../src/render/reflections.js'),'utf8');
const stale=src.indexOf(' mirrorDraws++;');
assert.ok(stale>0);
const check=new Function('args',`
 const {x=0,dy=0,y=1.55,age=50,yaw=.01,aspect=1.78,fov=.87,changed=false,directMotion=true,range=11}=args;
 const mirrorScale=.5,mirrorTarget={width:400,height:Math.round(400/aspect)};
 const performance={now:()=>age},waterLevel=.10,tideOffset=0,mapTiles=1,refined=true,shrubRange=11;
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),detailBudget=.45,sharpMotion=true;
 let mirrorHits=0,mirrorPose={target:mirrorTarget,tiles:changed?0:1,tide:0,refined,range,
   fov,aspect,time:0,eye:[0,y,0],view:[0,0,-1],up:[0,1,0]};
 ${src.slice(src.indexOf('function drawLocalMirror('),stale)}
 return null;}
 return !!drawLocalMirror([x,y+dy,0],[Math.sin(yaw),0,-Math.cos(yaw)],null,aspect,null,[0,1,0]);
`);
assert.ok(check({x:.05}));
assert.ok(check({x:.05,range:11.45}));
assert.ok(!check({x:.05,range:13}));
assert.ok(!check({yaw:0,age:10000,range:11.1}));
assert.ok(check({yaw:0,age:10000}));
for(const p of [{changed:true},{x:.12},{dy:.06},{age:97},{yaw:.035},
 {x:.05,y:.22},{x:.05,fov:.21},{aspect:.5,yaw:.02},{directMotion:false}]){
 assert.ok(!check(p),JSON.stringify(p));
}
// Alternating idle and motion reuses both attachments. A new size
// retires the previous spare and never reuses its captured pose.
{
 const exercise=new Function(src.slice(src.indexOf('let spareMirror='),src.indexOf('function drawLocalMirror('))+`
 let mirrorTarget=null,created=0,disposed=0,resets=0;
 const makeMirrorTarget=(width,height)=>({width,height,id:++created});
 const gl={deleteFramebuffer(){disposed++},deleteTexture(){},deleteRenderbuffer(){}};
 const clearMirrorPose=()=>resets++;
 for(const w of [800,400,800,400,600,400])switchMirror(w,w*.56);
 return [created,disposed,resets,mirrorTarget.id];`);
 assert.deepEqual(exercise(),[3,1,6,2]);
}
console.log('Mirror pose regression passed.');
