// Deadline-driven rendering for the baked-world experiment.
// Keep the most recent input, bound GPU submissions, never wait synchronously.
const responsiveOptions=new URLSearchParams(location.search);
const responsiveEnabled=responsiveOptions.get('latency')!=='0';
const responsiveQueueEnabled=responsiveEnabled&&responsiveOptions.get('queue')!=='0';
const responsiveAdaptive=responsiveEnabled&&responsiveOptions.get('adaptive')!=='0';
const responsiveTarget=Math.max(30,Math.min(144,Number(responsiveOptions.get('fps'))||60));
const forcedScale=responsiveOptions.has('motionScale')?Math.max(.3,Math.min(1,Number(responsiveOptions.get('motionScale'))||1)):null;
function createFrameBudget(target=60){
 const goal=1000/target;
 let scale=1,idleStart=null,windowStart=0,lastChange=0,intervals=[],ready=0,good=0;
 let gap=0,misses=0,severe=0,lastRaise=-Infinity,retryAfter=0;
 function clearWindow(now){
   windowStart=now;intervals.length=0;ready=0;
 }
 return {
  reset(now){
    scale=1;idleStart=null;lastChange=now;gap=misses=severe=good=retryAfter=0;
    lastRaise=-Infinity;clearWindow(now);
  },
  observe(now,elapsed,busy,active,queueClear=false){
   if(!windowStart)windowStart=now;
   if(!active){
    // Preserve the learned budget for the next gesture.
    if(idleStart===null)idleStart=now;
    clearWindow(now);gap=misses=severe=good=0;
    return now-idleStart>=400?1:scale;
   }
   if(idleStart!==null){idleStart=null;clearWindow(now);return scale;}
   // A skipped callback is already included in the next submitted interval.
   // Counting skips separately would penalize 80 fps on a 165 Hz display.
   if(elapsed>0)gap+=elapsed;
   if(busy)return scale;
   misses=gap>goal*1.52&&gap<250?misses+1:0;
   severe=gap>goal*2.05&&gap<250?severe+1:0;
   if(gap>0&&gap<250){
    intervals.push(gap);
    if(queueClear)ready++;
   }
   gap=0;
   // A heavy view can take seconds to descend through six budget steps.
   // Require six consecutive misses so an isolated shader compile or GC
   // cannot switch the renderer. Jump to an existing tier, never below it.
   if(scale>.6&&misses>=6){
    if(now-lastRaise<1800)retryAfter=now+6000;
    scale=(severe>=6||scale<=.75)?.6:.75;
    lastChange=now;good=misses=severe=0;clearWindow(now);return scale;
   }
   if(now-windowStart<600||intervals.length<8)return scale;
   const values=intervals.sort((a,b)=>a-b);
   const mean=values.reduce((a,b)=>a+b,0)/values.length;
   const p90=values[Math.ceil(values.length*.9)-1];
   const overload=mean>goal*1.08||p90>goal*1.45;
   // At refresh lock the callback cannot arrive any faster. Use the fences
   // already polled for queue control, without waiting or issuing GPU queries.
   const atRefresh=mean<=goal*1.025&&p90<=goal*1.08&&ready>=values.length*.93;
   const headroom=mean<goal*.83&&p90<goal*1.12;
   if(overload&&now-lastChange>=600){
    if(now-lastRaise<1800)retryAfter=now+6000;
    const next=Math.max(.45,Math.round((scale-.1)*100)/100);
    if(next!==scale){scale=next;lastChange=now;}
    good=0;
   }else if(scale<1&&(headroom||atRefresh)&&now>=retryAfter){
    good++;
    if(good>=3&&now-lastChange>=1800){
     scale=Math.min(1,Math.round((scale+.1)*100)/100);
     lastChange=lastRaise=now;good=0;
    }
   }else good=0;
   clearWindow(now);return scale;
  },
  get scale(){return scale;}
 };
}
// Keep main geometry at the selected resolution. Shed secondary work first.
const sharpMotion=forcedScale===null&&responsiveOptions.get('motion')!=='legacy';
let detailBudget=1,directMotion=false;
const frameBudget=createFrameBudget(responsiveTarget);
const gpuFrames=[];
let queueAvailable=responsiveQueueEnabled,renderScale=1,mirrorScale=1,lastActivity=0,lastInputStamp=0;
let lastCallback=0,lastSubmitted=0,submittedFrames=0,skippedFrames=0,completedFrames=0;
let fenceLatency=[],inputSubmitAge=[],callbackIntervals=[],submittedIntervals=[];
function markRoamInput(stamp=performance.now()){
 lastActivity=performance.now();
 if(Number.isFinite(stamp)&&stamp>=0&&stamp<=lastActivity+1)lastInputStamp=stamp;
}
function responsiveActive(now){
 return voyageEnabled||now-lastActivity<900||(!screen&&document.pointerLockElement===cv&&(
 keys.has('KeyW')||keys.has('KeyA')||keys.has('KeyS')||keys.has('KeyD')||
 keys.has('Space')||flying&&(keys.has('ShiftLeft')||keys.has('ShiftRight'))||
 !flying&&!grounded||Math.hypot(...velocity)>.02));
}
function clearGPUFrames(){
 for(const q of gpuFrames)gl.deleteSync(q.sync);
 gpuFrames.length=0;
}
function pollGPUFrames(now){
 if(!queueAvailable)return;
 while(gpuFrames.length){
  const q=gpuFrames[0],state=gl.clientWaitSync(q.sync,0,0);
  if(state===gl.TIMEOUT_EXPIRED)break;
  if(state===gl.WAIT_FAILED){clearGPUFrames();queueAvailable=false;console.warn('GPU fence unavailable; queue guard disabled');break;}
  if(state!==gl.ALREADY_SIGNALED&&state!==gl.CONDITION_SATISFIED)break;
  gl.deleteSync(q.sync);gpuFrames.shift();completedFrames++;
  fenceLatency.push(Math.max(0,now-q.time));if(fenceLatency.length>240)fenceLatency.shift();
 }
}
function responsiveBegin(now){
 if(!responsiveEnabled)return true;
 const interval=lastCallback?now-lastCallback:0;lastCallback=now;
 if(interval>0&&interval<250){callbackIntervals.push(interval);if(callbackIntervals.length>240)callbackIntervals.shift();}
 pollGPUFrames(now);
 // Two unfinished submissions at most. Do not enqueue a third stale pose.
 const busy=queueAvailable&&gpuFrames.length>=2;
 const active=responsiveActive(now);
 const next=forcedScale!==null?(active?forcedScale:1):responsiveAdaptive?
   frameBudget.observe(now,interval,busy,active,queueAvailable&&gpuFrames.length===0):1;
 if(busy){skippedFrames++;return false;}
 detailBudget=next;
 renderScale=sharpMotion?1:next;
 // Hysteresis prevents switching history on and off at the budget boundary.
 directMotion=sharpMotion&&active&&next<(directMotion?.95:.86);
 // The cached planar pass has an independent resolution budget.
 mirrorScale=active?(sharpMotion?(next<.68?.5:next<.9?.75:1):Math.max(.55,next)):1;
 return true;
}
function responsiveEnd(){
 if(!responsiveEnabled)return;
 const now=performance.now();
 if(lastSubmitted){const gap=now-lastSubmitted;if(gap<500){submittedIntervals.push(gap);if(submittedIntervals.length>240)submittedIntervals.shift();}}
 lastSubmitted=now;submittedFrames++;
 if(lastInputStamp&&now-lastInputStamp<250){inputSubmitAge.push(now-lastInputStamp);if(inputSubmitAge.length>240)inputSubmitAge.shift();lastInputStamp=0;}
 if(queueAvailable){
  const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(sync){gpuFrames.push({sync,time:now});gl.flush();}
  else{clearGPUFrames();queueAvailable=false;}
 }
}
function metric(a){
 if(!a.length)return null;
 const sorted=a.slice().sort((a,b)=>a-b),r=x=>Math.round(x*100)/100;
 return {n:a.length,median:r(sorted[Math.floor((a.length-1)*.5)]),p95:r(sorted[Math.ceil(a.length*.95)-1]),max:r(sorted.at(-1))};
}
function responsiveStats(){
 return {enabled:responsiveEnabled,adaptive:responsiveAdaptive,queue:queueAvailable,targetFPS:responsiveTarget,
  renderScale,detailBudget,directMotion,mirrorScale,learnedMotionScale:frameBudget.scale,forcedScale,canvas:[cv.width,cv.height],mirror:mirrorTarget?[mirrorTarget.width,mirrorTarget.height]:null,
  submittedFrames,skippedFrames,completedFrames,pendingGPU:gpuFrames.length,
  callbackMs:metric(callbackIntervals),submittedMs:metric(submittedIntervals),
  fenceObservedMs:metric(fenceLatency),inputToSubmitMs:metric(inputSubmitAge),
  temporal:temporalStats(),voyage:voyageEnabled,baked:!!bakedWorld,bake:bakedWorldStats?JSON.parse(JSON.stringify(bakedWorldStats)):null};
}
window.roamingStatus=()=>responsiveStats();
document.addEventListener('visibilitychange',()=>{
 clearGPUFrames();lastCallback=lastSubmitted=0;lastInputStamp=0;lastActivity=0;
 frameBudget.reset(performance.now());renderScale=mirrorScale=detailBudget=1;directMotion=false;
});
