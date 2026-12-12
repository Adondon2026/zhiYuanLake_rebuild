// Opt-in diagnostic: ?profile=1. Never synchronously wait for the GPU.
const roamProfile=(()=>{
 if(new URLSearchParams(location.search).get('profile')!=='1')return null;
 let ext=null,pending=[],active=null,rows=[],gpuRows=[],last=0,index=0;
 function poll(){
  if(!ext)return;
  if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
   for(const q of pending)q.ids.forEach(id=>gl.deleteQuery(id));
   pending=[];gpuRows=[];return;
  }
  while(pending.length&&pending[0].ids.every(id=>gl.getQueryParameter(id,gl.QUERY_RESULT_AVAILABLE))){
   const q=pending.shift(),ms=q.ids.map(id=>gl.getQueryParameter(id,gl.QUERY_RESULT)/1e6);
   q.ids.forEach(id=>gl.deleteQuery(id));gpuRows.push({mode:q.mode,reflection:ms[0],main:ms[1],total:ms[0]+ms[1]});
  }
 }
 function summary(list,key){
  const a=list.map(x=>x[key]).filter(Number.isFinite).sort((a,b)=>a-b);
  if(!a.length)return null;
  const round=x=>Math.round(x*100)/100;
  return {n:a.length,median:round(a[Math.floor((a.length-1)*.5)]),p95:round(a[Math.floor((a.length-1)*.95)]),max:round(a.at(-1))};
 }
 function report(){
  const out={};
  for(const mode of ['reuse','full']){
   const r=rows.filter(x=>x.mode===mode),g=gpuRows.filter(x=>x.mode===mode);
   if(!r.length)continue;
   out[mode]={frame:summary(r,'frame'),cameraCPU:summary(r,'camera'),vegetationCPU:summary(r,'vegetation'),reflectionCPU:summary(r,'reflection'),mainCPU:summary(r,'main'),mapCPU:summary(r,'map'),reflectionGPU:summary(g,'reflection'),mainGPU:summary(g,'main'),totalGPU:summary(g,'total')};
  }
  console.log('[Roaming profile] ms',JSON.stringify(out));
  rows=[];gpuRows=[];
 }
 return {
  begin(now,elapsed){
   if(index===0){ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');last=now;console.info('Roaming profile active; GPU timer:',!!ext);}
   index++;poll();active={frame:elapsed*1000,mark:performance.now(),mode:'full',ids:[]};
  },
  camera(){if(active){active.camera=performance.now()-active.mark;active.mark=performance.now();}},
  vegetation(reuse){
   active.mode=reuse?'reuse':'full';active.vegetation=performance.now()-active.mark;active.mark=performance.now();
   if(ext&&pending.length<3&&index%6===0){const id=gl.createQuery();if(id){active.ids.push(id);gl.beginQuery(ext.TIME_ELAPSED_EXT,id);}}
  },
  reflection(){
   if(active.ids.length){gl.endQuery(ext.TIME_ELAPSED_EXT);const id=gl.createQuery();if(id){active.ids.push(id);gl.beginQuery(ext.TIME_ELAPSED_EXT,id);}else{gl.deleteQuery(active.ids[0]);active.ids=[];}}
   active.reflection=performance.now()-active.mark;active.mark=performance.now();
  },
  main(){
   if(active.ids.length===2){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push({ids:active.ids,mode:active.mode});}
   active.main=performance.now()-active.mark;active.mark=performance.now();
  },
  end(now){active.map=performance.now()-active.mark;rows.push(active);active=null;if(now-last>=5000){report();last=now;}}
 };
})();
