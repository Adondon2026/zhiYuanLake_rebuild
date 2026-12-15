// Pure budget policy regression (no WebGL or hardware timing).
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'../src/render/responsive.js'),'utf8');
const begin=src.indexOf('function createFrameBudget('),end=src.indexOf('const sharpMotion=',begin);
const create=new Function(src.slice(begin,end)+';return createFrameBudget;')();
const b=create(60);
let now=100;b.reset(now);
for(let i=0;i<160;i++){now+=30;b.observe(now,30,i%4===0,true);}
assert.ok(b.scale<=.6&&b.scale>=.45);
for(let i=0;i<400;i++){now+=30;b.observe(now,30,true,true);}
assert.equal(b.scale,.45);
let idleScale;
for(let i=0;i<100;i++){now+=12;idleScale=b.observe(now,12,false,false);}
assert.equal(idleScale,1);
assert.equal(b.scale,.45);
now+=12;assert.equal(b.observe(now,12,false,true),.45);
b.reset(now);
for(let i=0;i<1000;i++){now+=12;b.observe(now,12,false,true);}
assert.equal(b.scale,1);
// A 60 Hz locked presentation can recover after a slow turn only if most
// previous frames have actually finished by the next callback.
function sample(count,ms,skip=()=>false,clear=false){
 for(let i=0;i<count;i++){now+=ms;b.observe(now,ms,skip(i),true,clear);}
}
// One expensive load is not sustained overload. Six consecutive slow
// frames should bypass the intermediate allocations at .93 and .83.
sample(1,130);sample(18,1000/60);
assert.equal(b.scale,1);
sample(6,42);
assert.equal(b.scale,.6);
b.reset(now);
sample(145,30);
assert.equal(b.scale,.45);
sample(240,1000/60);
assert.equal(b.scale,.45);
sample(780,1000/60,()=>false,true);
assert.equal(b.scale,1);
b.reset(now);
// Each pair of callbacks produces one frame at 82.5 fps. No overload.
sample(950,1000/165,i=>i%2===0);
assert.equal(b.scale,1);
// One frame per three callbacks at 120 Hz is only 40 fps.
sample(600,1000/120,i=>i%3!==0);
assert.equal(b.scale,.45);
// A failed quality probe must not cause repeated allocation every two seconds.
sample(119,1000/60,()=>false,true);
assert.equal(b.scale,.55);
sample(35,30);
assert.equal(b.scale,.45);
sample(220,1000/60,()=>false,true);
assert.equal(b.scale,.45);
console.log('Frame budget policy regression passed.');
// Sharp motion should keep small windows intact even at the lowest budget.
const temporal=fs.readFileSync(path.join(__dirname,'../src/render/temporal.js'),'utf8');
const policy=temporal.slice(temporal.indexOf('function motionPixelScale'),temporal.indexOf('function prepareEdges'));
const pixelScale=new Function(policy+';return motionPixelScale;')();
assert.equal(pixelScale(1224,765,.45),1);
assert.equal(pixelScale(1920,1080,1),1);
assert.equal(pixelScale(1920,1080,.45),.72);
for(const budget of [.45,.6,.7,.8,.9,1]){
 for(const w of [900,1280,1600,1920,2560,3840]){
  const h=Math.round(w*9/16),scale=pixelScale(w,h,budget);
  assert.ok(scale>=.72&&scale<=1);
  assert.ok(w*h*scale*scale>=Math.min(w*h,1048576)-1);
 }
}
console.log('Motion pixel budget regression passed.');
