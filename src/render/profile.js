// Opt-in diagnostic: ?profile=1. All timer queries are sequential, never nested.
const roamProfile=(()=>{
 if(new URLSearchParams(location.search).get('profile')!=='1')return null;
 let ext=null,pending=[],active=null,previous=null,rows=[],gpuRows=[],last=0,index=0,history=[];
 const groups={
  mirror:['mirrorSetup','mirrorDepth','mirrorGeometry','mirrorVegetation'],
  main:['mainSetup','solidDepth','solidGeometry','landscapeCards','water','farGround','sky','treeMeshes','grass','treeCards','resolve','temporalResolve']
 };
 function poll(){
  if(!ext)return;
  if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
   for(const q of pending)q.queries.forEach(t=>gl.deleteQuery(t.id));
   pending=[];gpuRows=[];return;
  }
  while(pending.length&&pending[0].queries.every(t=>gl.getQueryParameter(t.id,gl.QUERY_RESULT_AVAILABLE))){
   const q=pending.shift(),r={mode:q.mode,mirrorVisible:q.mirrorVisible};
   for(const {name,id} of q.queries){r[name]=gl.getQueryParameter(id,gl.QUERY_RESULT)/1e6;gl.deleteQuery(id);}
   // Absent phases were not executed, not failed measurements. Incomplete frames are discarded.
   for(const [key,names] of Object.entries(groups))r[key]=names.reduce((sum,n)=>sum+(r[n]||0),0);
   r.total=r.mirror+r.main;gpuRows.push(r);
  }
 }
 function summary(list,key){
  const a=list.map(x=>x[key]).filter(Number.isFinite).sort((a,b)=>a-b);
  if(!a.length)return null;
  const round=x=>Math.round(x*100)/100;
  return {n:a.length,median:round(a[Math.floor((a.length-1)*.5)]),p95:round(a[Math.ceil(a.length*.95)-1]),max:round(a.at(-1))};
 }
 function report(){
  const out={};
  for(const mode of ['reuse','settling','moving']){
   const r=rows.filter(x=>x.mode===mode),g=gpuRows.filter(x=>x.mode===mode);
   if(!r.length&&!g.length)continue;
   const stages={};
   for(const name of [...groups.mirror,...groups.main]){
    const stats=summary(g,name);if(stats)stages[name]=stats;
   }
   out[mode]={
    frames:r.length,frameMs:summary(r,'frame'),fps:r.length?Math.round(1000*r.length/Math.max(1,r.reduce((s,x)=>s+x.frame,0))*10)/10:null,
    mirrorVisiblePct:r.length?Math.round(100*r.filter(x=>x.mirrorVisible).length/r.length):null,
    cpuMs:{camera:summary(r,'camera'),vegetationSelect:summary(r,'vegetation'),reflection:summary(r,'reflection'),main:summary(r,'main'),map:summary(r,'map')},
    gpuMs:{reflection:summary(g,'mirror'),main:summary(g,'main'),total:summary(g,'total'),stages}
   };
  }
  const record={version:6,temporal:temporalStats(),voyage:voyageEnabled,responsiveness:responsiveStats(),bakedWorld:bakedWorldStats?JSON.parse(JSON.stringify(bakedWorldStats)):null,solidShader:solidShaderActive,depthPrepass:solidPrepassActive,solidCull,canvas:[cv.width,cv.height],quality:settings.quality,fov:Math.round(fov*180/Math.PI*10)/10,mirrorCull:mirrorVisibilityCull,report:out};
  history.push(record);if(history.length>60)history.shift();
  console.log('[Roaming profile v6] ms',JSON.stringify(record));
  rows=[];gpuRows=[];
 }
 function closeStage(){
  if(active?.open){gl.endQuery(ext.TIME_ELAPSED_EXT);active.open=false;}
 }
 function phase(name){
  if(!active?.sample)return;
  closeStage();
  if(active.failed)return;
  const id=gl.createQuery();
  if(!id){active.failed=true;return;}
  active.queries.push({name,id});
  gl.beginQuery(ext.TIME_ELAPSED_EXT,id);active.open=true;
 }
 // DevTools: copy(JSON.stringify(roamingProfileReports(),null,2))
 window.roamingProfileReports=()=>history.slice();
 return {
  begin(now,elapsed){
   if(index===0){
    ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');last=now;
    console.info('Roaming profile v6 active; GPU timer:',!!ext,'Export: copy(JSON.stringify(roamingProfileReports()))');
   }
   // rAF interval belongs to the preceding submitted frame, not the new pose.
   if(previous&&elapsed>0&&elapsed<1){previous.frame=elapsed*1000;rows.push(previous);}
   previous=null;index++;poll();
   active={mark:performance.now(),mode:'moving',mirrorVisible:false,queries:[],sample:!!ext&&pending.length<2&&index%8===0,open:false,failed:false};
  },
  camera(){active.camera=performance.now()-active.mark;active.mark=performance.now();},
  vegetation(reuse,accumulate,mirrorVisible){
   active.mode=reuse?'reuse':accumulate?'settling':'moving';active.mirrorVisible=mirrorVisible;
   active.vegetation=performance.now()-active.mark;active.mark=performance.now();
  },
  phase,
  reflection(){closeStage();active.reflection=performance.now()-active.mark;active.mark=performance.now();},
  main(){
   closeStage();
   if(active.failed){active.queries.forEach(t=>gl.deleteQuery(t.id));}
   else if(active.queries.length)pending.push({queries:active.queries,mode:active.mode,mirrorVisible:active.mirrorVisible});
   active.main=performance.now()-active.mark;active.mark=performance.now();
  },
  end(now){
   active.map=performance.now()-active.mark;previous=active;active=null;
   if(now-last>=5000){report();last=now;}
  }
 };
})();
