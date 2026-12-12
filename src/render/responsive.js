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
 let scale=1,idleStart=null,windowStart=0,lastChange=0,intervals=[],blocked=0,ticks=0,good=0;
 return {
  reset(now){scale=1;idleStart=null;windowStart=now;lastChange=now;intervals=[];blocked=0;ticks=0;good=0;},
  observe(now,elapsed,busy,active){
   if(!windowStart)windowStart=now;
   if(!active){
    // Preserve the learned motion budget across stops. Only the actual
    // display resolution returns to full after sustained inactivity.
    if(idleStart===null)idleStart=now;
    windowStart=now;intervals=[];blocked=0;ticks=0;good=0;
    return now-idleStart>=400?1:scale;
   }
   idleStart=null;
   ticks++;if(busy)blocked++;
   if(elapsed>0&&elapsed<250)intervals.push(elapsed);
   if(now-windowStart<600||ticks<8)return scale;
   const values=intervals.slice().sort((a,b)=>a-b);
   const mean=values.length?values.reduce((a,b)=>a+b,0)/values.length:Infinity;
   const p90=values.length?values[Math.ceil(values.length*.9)-1]:Infinity;
   const overload=mean>goal*1.08||p90>goal*1.45||blocked/ticks>.12;
   if(overload&&now-lastChange>=600){
    const next=Math.max(.45,Math.round((scale-.1)*100)/100);
    if(next!==scale){scale=next;lastChange=now;}good=0;
   }else if(mean<goal*.82&&p90<goal*1.08&&blocked===0){
    good++;
    if(good>=3&&now-lastChange>1800){scale=Math.min(1,Math.round((scale+.05)*100)/100);lastChange=now;good=0;}
   }else good=0;
   intervals=[];blocked=0;ticks=0;windowStart=now;return scale;
  },
  get scale(){return scale;}
 };
}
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
 // Use submission intervals rather than refresh callback intervals when a GPU
 // back-pressure event prevented a submission.
 const submittedGap=lastSubmitted?now-lastSubmitted:interval;
 const observed=busy?interval:submittedGap;
 const next=forcedScale!==null?(active?forcedScale:1):responsiveAdaptive?frameBudget.observe(now,observed,busy,active):1;
 if(busy){skippedFrames++;return false;}
 renderScale=next;
 // Reflections remain current every submitted frame, at a matching pixel budget.
 mirrorScale=active?Math.max(.55,next):1;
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
  renderScale,mirrorScale,learnedMotionScale:frameBudget.scale,forcedScale,canvas:[cv.width,cv.height],mirror:mirrorTarget?[mirrorTarget.width,mirrorTarget.height]:null,
  submittedFrames,skippedFrames,completedFrames,pendingGPU:gpuFrames.length,
  callbackMs:metric(callbackIntervals),submittedMs:metric(submittedIntervals),
  fenceObservedMs:metric(fenceLatency),inputToSubmitMs:metric(inputSubmitAge),
  temporal:temporalStats(),voyage:voyageEnabled,baked:!!bakedWorld,bake:bakedWorldStats?JSON.parse(JSON.stringify(bakedWorldStats)):null};
}
window.roamingStatus=()=>responsiveStats();
document.addEventListener('visibilitychange',()=>{
 clearGPUFrames();lastCallback=lastSubmitted=0;lastInputStamp=0;lastActivity=0;
 frameBudget.reset(performance.now());renderScale=mirrorScale=1;
});
