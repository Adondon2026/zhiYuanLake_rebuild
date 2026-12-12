// Pure budget policy regression (no WebGL or hardware timing).
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'../src/render/responsive.js'),'utf8');
const begin=src.indexOf('function createFrameBudget('),end=src.indexOf('const frameBudget=',begin);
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
console.log('Frame budget policy regression passed.');
