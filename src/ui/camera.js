// Minecraft-style controller. Physical feet, visual eye and input are separate.
const keys=new Set(),physicsStep=1/120,defaultFov=70*Math.PI/180;
let start=0,mapTiles=0,heading=0,angle=0,fov=defaultFov,eye=[0,1.58,0],flying=false;
let feet=[0,0,0],previousFeet=feet.slice(),vy=0,grounded=false,velocity=[0,0],runMode=false,sprinting=false;
let jumpRequested=false,lastSpace=-Infinity,lastW=-Infinity,tapSprint=false,physicsRemainder=0;
let stride=0,bobAmount=0,eyeHeight=1.58,landingDip=0,screen=null,hudHidden=false,shotRequested=false;
const settings={sensitivity:1,fov:70,bob:true,flightSpeed:10,quality:1};
try{const saved=JSON.parse(localStorage.getItem('zhiyuan-roam-v1')||'{}');
 for(const [k,min,max] of [['sensitivity',.25,2.5],['fov',50,90],['flightSpeed',3,35],['quality',.65,1]])if(Number.isFinite(saved[k]))settings[k]=Math.max(min,Math.min(max,saved[k]));
 if(typeof saved.bob==='boolean')settings.bob=saved.bob;
}catch{}
function cameraDirection(pitch=angle){const cp=Math.cos(pitch);return [-Math.sin(heading)*cp,Math.sin(pitch),-Math.cos(heading)*cp];}
let inspectZoom=1,inspectHeld=false;
function resetMotion(){inspectHeld=false;inspectZoom=1;keys.clear();velocity=[0,0];vy=0;sprinting=false;tapSprint=false;jumpRequested=false;physicsRemainder=0;lastSpace=lastW=-Infinity;}
function requestLock(){
 if(document.pointerLockElement===cv)return;
 const fail=()=>{$('notice').textContent='点击场景重新捕获鼠标';};
 const fallback=()=>{try{const r=cv.requestPointerLock();if(r?.catch)r.catch(fail);}catch{fail();}};
 if(new URLSearchParams(location.search).get('rawMouse')==='0'){fallback();return;}
 try{
  const r=cv.requestPointerLock({unadjustedMovement:true});
  if(r?.catch)r.catch(e=>{if(e?.name==='NotSupportedError')fallback();else fail();});
 }catch{fallback();}
}
function setScreen(next,relock=false){
 screen=next;resetMotion();
 for(const name of ['settings','pause','map'])$(name).hidden=next!==name;
 if(next){if(document.pointerLockElement===cv)document.exitPointerLock();if(next==='map')openWorldMap();}
 else if(relock)requestLock();
 updateHud();
}
function updateHud(){
 const locked=document.pointerLockElement===cv;
 $('hud').hidden=hudHidden||!!screen;
 $('capture').hidden=locked||!!screen;
 $('state').textContent=flying?'飞行':runMode||sprinting?'奔跑':'';
 $('notice').textContent='';
}
function toggleFlight(){flying=!flying;previousFeet=feet.slice();vy=0;velocity=[0,0];jumpRequested=false;grounded=false;bobAmount=0;landingDip=0;updateHud();}
function teleportTo(x,z){
 x=clamp(x,-774,774);z=clamp(z,-379,379);
 let y=groundAt(x,z);
 if(y!==null&&blockedAt(x,y,z,1.75)){
  let found=null;
  for(let r=.5;r<=4&&!found;r+=.5)for(let i=0;i<12;i++){
   const a=i*Math.PI/6,xx=x+r*Math.cos(a),zz=z+r*Math.sin(a),h=groundAt(xx,zz);
   if(h!==null&&!blockedAt(xx,h,zz,1.75)){found=[xx,h,zz];break;}
  }
  if(found)[x,y,z]=found;else y=null;
 }
 flying=y===null;feet=[x,y===null?waterLevel+.15:y,z];previousFeet=feet.slice();
 grounded=!flying;eyeHeight=1.58;bobAmount=landingDip=0;resetMotion();resetExposure();updateHud();
}
function spawnPlayer(){runMode=false;const [x,z]=dockWorld(-2.1,-6.35);heading=Math.PI-dockAngle;angle=-.035;teleportTo(x,z);}
function moveHorizontal(dx,dz,height){
 const before=feet.slice();
 function attempt(x,z){
  if(Math.abs(x)>774||Math.abs(z)>379)return false;
  let y=feet[1],support=groundAt(x,z,y+stepHeight);
  if(grounded&&support!==null&&support>y)y=support;
  if(blockedAt(x,y,z,height,feet))return false;
  feet[0]=x;feet[2]=z;feet[1]=y;return true;
 }
 if(!attempt(feet[0]+dx,feet[2]+dz)){attempt(feet[0]+dx,feet[2]);attempt(feet[0],feet[2]+dz);}
 return Math.hypot(feet[0]-before[0],feet[2]-before[2]);
}
function tickPlayer(dt){
 previousFeet=feet.slice();
 const forward=Number(keys.has('KeyW'))-Number(keys.has('KeyS')),side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
 const mag=Math.max(1,Math.hypot(forward,side));
 sprinting=!!(forward||side)&&((!flying&&runMode)||(forward>0&&tapSprint));
 const speed=flying?settings.flightSpeed*(sprinting?2:1):sprinting?5:2;
 const vx=(-Math.sin(heading)*forward+Math.cos(heading)*side)*speed/mag,
       vz=(-Math.cos(heading)*forward-Math.sin(heading)*side)*speed/mag;
 const blend=1-Math.exp(-dt*(flying?19:grounded?28:9));
 velocity[0]+=(vx-velocity[0])*blend;velocity[1]+=(vz-velocity[1])*blend;
 if(!forward&&!side&&Math.hypot(...velocity)<.015)velocity=[0,0];
 let traveled=0;
 const bodyHeight=1.75;
 const moving=Math.abs(velocity[0])+Math.abs(velocity[1])>0;
 if(flying){
  const rise=Number(keys.has('Space'))-Number(keys.has('ShiftLeft')||keys.has('ShiftRight'));
  if(moving)moveHorizontal(velocity[0]*dt,velocity[1]*dt,bodyHeight);
  const oldY=feet[1],next=clamp(oldY+rise*speed*dt,waterLevel+.05,280);
  if(rise>0){
   const ceiling=ceilingAt(feet[0],feet[2],oldY+bodyHeight,next+bodyHeight);
   if(!Number.isFinite(ceiling)&&!blockedAt(feet[0],next,feet[2],bodyHeight))feet[1]=next;
  }else if(rise<0){
   const floor=groundAt(feet[0],feet[2],oldY+.025);
   const y=floor!==null?Math.max(floor,next):next;
   if(!blockedAt(feet[0],y,feet[2],bodyHeight))feet[1]=y;
  }
  vy=0;grounded=false;
 }else if(moving||!grounded||jumpRequested||vy!==0){
  // Static geometry: a grounded stationary player needs no repeated collision queries.
  if(moving)traveled=moveHorizontal(velocity[0]*dt,velocity[1]*dt,bodyHeight);
  let floor=groundAt(feet[0],feet[2],feet[1]+(grounded?stepHeight:.025));
  if(jumpRequested&&grounded){vy=Math.sqrt(2*12*.65);grounded=false;}
  if(!grounded||floor===null||feet[1]-floor>.08){grounded=false;vy-=12*dt;}
  else if(vy<=0){feet[1]=floor;vy=0;}
  const oldY=feet[1],next=oldY+vy*dt;
  if(vy>0){
   const ceiling=ceilingAt(feet[0],feet[2],oldY+bodyHeight,next+bodyHeight);
   if(Number.isFinite(ceiling)){feet[1]=ceiling-bodyHeight-.015;vy=0;}else feet[1]=next;
  }else{
   floor=groundAt(feet[0],feet[2],oldY+.025);
   if(floor!==null&&next<=floor){if(!grounded&&vy<-1.5)landingDip=Math.min(.07,-vy*.014);feet[1]=floor;grounded=true;vy=0;}
   else feet[1]=next;
  }
  if(feet[1]<waterLevel-.08&&isWater(feet[0],feet[2])){flying=true;feet[1]=waterLevel+.08;vy=0;grounded=false;updateHud();}
  else if(feet[1]<-4){feet[1]=.04;vy=0;flying=true;updateHud();}
 }
 jumpRequested=false;
 if(!flying&&grounded)stride+=traveled/(sprinting?.92:.72)*Math.PI;
 const target=settings.bob&&!flying&&grounded?Math.min(1,traveled/dt/(sprinting?5:2))*(sprinting?1.35:1):0;
 bobAmount+=(target-bobAmount)*(1-Math.exp(-dt*13));if(bobAmount<.0001)bobAmount=0;
 const desiredEye=1.58;
 eyeHeight+=(desiredEye-eyeHeight)*(1-Math.exp(-dt*18));if(Math.abs(eyeHeight-desiredEye)<.0001)eyeHeight=desiredEye;
 landingDip*=Math.exp(-dt*14);if(landingDip<.0001)landingDip=0;
}
function cameraFrame(dt){
 if(document.pointerLockElement===cv&&!screen){
  physicsRemainder+=Math.min(dt,.15);
  while(physicsRemainder>=physicsStep){tickPlayer(physicsStep);physicsRemainder-=physicsStep;}
 }else{previousFeet=feet.slice();bobAmount*=Math.exp(-dt*18);if(bobAmount<.0001)bobAmount=0;}
 const alpha=physicsRemainder/physicsStep;
 const p=previousFeet.map((v,i)=>v+(feet[i]-v)*alpha);
 const right0=[Math.cos(heading),0,-Math.sin(heading)],bob=settings.bob&&!flying?bobAmount:0;
 const lateral=Math.sin(stride)*.018*bob,vertical=(1-Math.cos(stride*2))*.018*bob-landingDip;
 eye=add([p[0],p[1]+eyeHeight+vertical,p[2]],mul(right0,lateral));
 const view=cameraDirection(clamp(angle+Math.sin(stride*2)*.0025*bob,-1.54,1.54));
 const up0=cross(right0,view),roll=Math.sin(stride)*.006*bob;
 const right=add(mul(right0,Math.cos(roll)),mul(up0,Math.sin(roll))),up=cross(right,view);
 const zoom=inspectHeld?Math.max(2.2,inspectZoom):inspectZoom;
 const baseFov=(settings.fov+(sprinting&&!flying&&zoom===1?5:0))*Math.PI/180;
 const targetFov=2*Math.atan(Math.tan(baseFov*.5)/zoom);
 fov+=(targetFov-fov)*(1-Math.exp(-dt*10));if(Math.abs(fov-targetFov)<1e-6)fov=targetFov;
 const state=flying?'飞行':runMode||sprinting?'奔跑':'';
 if($('state').textContent!==state)$('state').textContent=state;
 return {e:eye,view,right,up};
}
cv.addEventListener('click',()=>{if(!screen&&document.body.dataset.renderer==='ready')requestLock();});
document.addEventListener('pointerlockchange',()=>{
 if(document.pointerLockElement!==cv){resetMotion();if(!screen&&document.body.dataset.renderer==='ready')setScreen('pause');}
 updateHud();
});
document.addEventListener('pointerlockerror',()=>{$('notice').textContent='鼠标捕获失败，请重新点击场景';});
document.addEventListener('mousemove',e=>{
 if(document.pointerLockElement!==cv||screen)return;
 markRoamInput(e.timeStamp);
 const gain=.0022*settings.sensitivity*Math.min(1,Math.tan(fov*.5)/Math.tan(settings.fov*Math.PI/360));heading-=e.movementX*gain;angle=clamp(angle-e.movementY*gain,-1.54,1.54);
});
window.addEventListener('keydown',e=>{
 if(document.body.dataset.renderer!=='ready')return;
 const code=e.code;
 if(['KeyE','KeyJ','KeyM','Escape','F1','F2'].includes(code)||(!screen&&document.pointerLockElement===cv&&['Space','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(code)))e.preventDefault();
 if(!e.repeat){
  if(code==='F1'){hudHidden=!hudHidden;updateHud();return;}
  if(code==='F2'&&!screen){shotRequested=true;return;}
  if(code==='KeyE'){setScreen(screen==='settings'?null:'settings',screen==='settings');return;}
  if(code==='KeyJ'||code==='KeyM'){setScreen(screen==='map'?null:'map',screen==='map');return;}
  if(code==='Escape'){if(screen)setScreen(null,true);else setScreen('pause');return;}
 }
 if(screen||document.pointerLockElement!==cv)return;
 keys.add(code);if(e.repeat)return;
 markRoamInput(e.timeStamp);
 if(!flying&&(code==='ShiftLeft'||code==='ShiftRight')){runMode=!runMode;updateHud();return;}
 const now=performance.now();
 if(code==='Space'){
  if(now-lastSpace<260){toggleFlight();lastSpace=-Infinity;}
  else{lastSpace=now;if(!flying)jumpRequested=true;}
 }
 if(code==='KeyW'){if(now-lastW<270)tapSprint=true;lastW=now;}
});
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyW')tapSprint=false;});
window.addEventListener('blur',()=>{resetMotion();});
document.addEventListener('visibilitychange',resetMotion);
cv.oncontextmenu=e=>e.preventDefault();
cv.addEventListener('contextmenu',e=>{if(document.pointerLockElement===cv)e.preventDefault();});
document.addEventListener('mousedown',e=>{
 if(screen||document.pointerLockElement!==cv)return;
 if(e.button===2)inspectHeld=true;
 if(e.button===1)inspectZoom=1;
 markRoamInput(e.timeStamp);
});
document.addEventListener('mouseup',e=>{if(e.button===2){inspectHeld=false;markRoamInput(e.timeStamp);}});
cv.addEventListener('wheel',e=>{
 if(screen||document.pointerLockElement!==cv)return;
 e.preventDefault();markRoamInput(e.timeStamp);
 if(!flying||e.altKey){
   const dy=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?320:1);
   inspectZoom=clamp(inspectZoom*Math.exp(-dy*.0018),1,4);
   return;
 }
 settings.flightSpeed=clamp(settings.flightSpeed*Math.exp(-e.deltaY*.0015),3,35);$('flightSpeed').value=settings.flightSpeed;syncSettings();},{passive:false});
function syncSettings(){
 for(const k of ['sensitivity','fov','flightSpeed','quality']){$(k+'Value').textContent=k==='quality'?Math.round(settings[k]*100)+'%':k==='fov'?Math.round(settings[k])+'°':settings[k].toFixed(1);}
 try{localStorage.setItem('zhiyuan-roam-v1',JSON.stringify(settings));}catch{}
 resetExposure();
}
for(const k of ['sensitivity','fov','flightSpeed','quality']){$(k).value=settings[k];$(k).oninput=()=>{settings[k]=+$(k).value;syncSettings();};}
$('bob').checked=settings.bob;$('bob').onchange=()=>{settings.bob=$('bob').checked;syncSettings();};
for(const b of document.querySelectorAll('[data-resume]'))b.onclick=()=>setScreen(null,true);
$('pauseSettings').onclick=()=>setScreen('settings');$('pauseMap').onclick=()=>setScreen('map');
$('respawn').onclick=()=>{spawnPlayer();setScreen(null,true);};
$('capture').onclick=()=>requestLock();
$('mini').onclick=()=>setScreen('map');
function finishScreenshot(){
 if(!shotRequested)return;shotRequested=false;
 cv.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='zhiyuan-lake-'+Date.now()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
}
