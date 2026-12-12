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

// Portable compiled artifact. Geometry/chart layout is deterministic from the
// hashed source; the file contains only the expensive GPU-baked texture pages.
const surfaceArtifactMagic='ZYWORLD2';
function encodeSurfaceArtifact(key,plan,pages){
 if(!validSurfaceCache(pages,plan))throw Error('Invalid surface pages');
 const header=new TextEncoder().encode(JSON.stringify({key,size:plan.size,pages:plan.pages,charts:plan.charts.length}));
 const prefix=new Uint8Array(12);prefix.set(new TextEncoder().encode(surfaceArtifactMagic));new DataView(prefix.buffer).setUint32(8,header.byteLength,true);
 return new Blob([prefix,header,...pages.flat()],{type:'application/octet-stream'});
}
function decodeSurfaceArtifact(buffer,key,plan){
 if(buffer.byteLength<12||new TextDecoder().decode(new Uint8Array(buffer,0,8))!==surfaceArtifactMagic)return null;
 const len=new DataView(buffer).getUint32(8,true);
 if(len>4096||12+len>buffer.byteLength)return null;
 const h=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,12,len))),n=plan.size*plan.size*4;
 if(h.key!==key||h.size!==plan.size||h.pages!==plan.pages||h.charts!==plan.charts.length||buffer.byteLength!==12+len+n*2*plan.pages)return null;
 const pages=[];let offset=12+len;
 for(let p=0;p<plan.pages;p++){pages.push([new Uint8Array(buffer,offset,n),new Uint8Array(buffer,offset+n,n)]);offset+=2*n;}
 return pages;
}
async function readSurfaceArtifact(key,plan){
 if(bakedWorldOptions.get('rebake')==='1'||typeof worldArtifactAvailable==='undefined'||!worldArtifactAvailable||location.protocol==='file:')return null;
 try{
  const res=await fetch('dist/world.bworld',{cache:'no-store'});if(!res.ok)return null;
  return decodeSurfaceArtifact(await res.arrayBuffer(),key,plan);
 }catch(e){console.warn('Portable baked asset skipped',e);return null;}
}
function showSurfaceExport(key,plan,pages){
 if(bakedWorldOptions.get('compile')!=='1')return;
 const button=document.createElement('button');
 button.textContent='导出编译资产 world.bworld';
 Object.assign(button.style,{position:'fixed',top:'12px',left:'12px',zIndex:'10',padding:'10px 14px'});
 button.onclick=()=>{
  const blob=encodeSurfaceArtifact(key,plan,pages),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='world.bworld';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  button.textContent='已生成 world.bworld（保存至 dist/）';
 };
 document.body.appendChild(button);
}
