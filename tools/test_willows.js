// Offline checks for the instance layout and the two independent LOD index sets.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const blob=require('node:zlib').inflateSync(fs.readFileSync(path.join(__dirname,'../assets/willow/tree.deflate')));
const [n,wood,leaves,midWood,midLeaves]=Array.from({length:5},(_,i)=>blob.readUInt32LE(4*i));
assert.ok(n>0&&n<=65535);
assert.ok(wood>midWood&&leaves>midLeaves);
let offset=20+n*24;
for(const [size,leaf] of [[wood,false],[leaves,true],[midWood,false],[midLeaves,true]]){
 assert.ok(size>0&&size%3===0);
 for(let i=0;i<size;i++,offset+=2){
  const index=blob.readUInt16LE(offset);
  assert.ok(index<n);
  assert.equal(blob[20+24*index+13],leaf?127:0);
 }
}
assert.equal(offset,blob.length);
console.log('Willow asset OK, triangles per tree:',(wood+leaves)/3,(midWood+midLeaves)/3);
