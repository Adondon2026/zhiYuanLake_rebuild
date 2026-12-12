// Scene compiler, stage 3: persistent browser-local artifact cache.
// Cache failure (private mode, quota, file://) is nonfatal.
function surfaceCacheKey(plan){
 return (typeof worldBuildKey==='string'?worldBuildKey:'unversioned')+':surface:'+surfaceBakeVersion+':'+plan.size+':'+plan.pages+':'+plan.scale+':'+plan.charts.length;
}
function openSurfaceCache(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('zhiyuan-baked-world',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('world');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
function validSurfaceCache(value,plan){
 const n=plan.size*plan.size*4;
 return Array.isArray(value)&&value.length===plan.pages&&value.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(a=>a instanceof Uint8Array&&a.byteLength===n));
}
async function readSurfaceCache(key,plan){
 if(bakedWorldOptions.get('rebake')==='1'||key.startsWith('unversioned'))return null;
 try{
  const db=await openSurfaceCache();
  try{
   const value=await new Promise((resolve,reject)=>{const r=db.transaction('world','readonly').objectStore('world').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
   return validSurfaceCache(value,plan)?value:null;
  }finally{db.close();}
 }catch(e){console.warn('Surface cache read skipped',e);return null;}
}
async function writeSurfaceCache(key,plan,pages){
 if(key.startsWith('unversioned')||!validSurfaceCache(pages,plan))return;
 try{
  const db=await openSurfaceCache();
  try{
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('world','readwrite'),store=tx.objectStore('world');
    store.clear();store.put(pages,key);
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
   });
  }finally{db.close();}
 }catch(e){console.warn('Surface cache write skipped',e);}
}
