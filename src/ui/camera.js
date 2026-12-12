const keys=new Set();
 const bridgeWalkDeck=bridgeDecks[0].p;
 const bridgeWalkStart=.17,bridgeWalkAcross=.28;
 const bridgeEntry=add(mul(bridgeWalkDeck[0],1.-bridgeWalkAcross),mul(bridgeWalkDeck[1],bridgeWalkAcross));
 const bridgeExit=add(mul(bridgeWalkDeck[3],1.-bridgeWalkAcross),mul(bridgeWalkDeck[2],bridgeWalkAcross));
 const [bridgeWalkX,bridgeWalkZ]=add(mul(bridgeEntry,1.-bridgeWalkStart),mul(bridgeExit,bridgeWalkStart));
 const [bridgeWalkDx,bridgeWalkDz]=sub(bridgeExit,bridgeEntry);
 const headStart=add(mul(bridgeWalkDeck[0],.86),mul(bridgeWalkDeck[1],.14));
 const headEnd=add(mul(bridgeWalkDeck[3],.86),mul(bridgeWalkDeck[2],.14));
 const [headDx,headDz]=sub(headEnd,headStart);
 const [headX,headZ]=add(headStart,mul([headDx,headDz],.105));
 const cameraPresets={
  quay:{position:[18.6,3.30],height:.67,yaw:1.11,pitch:-.097,moveOn:'boat'},
  sill:{position:[11.5,1.28],height:.292,yaw:-.80,pitch:.003,moveOn:'boat'},
  rim:{position:[18.45,.62],height:2.19,yaw:1.94,pitch:-.55,moveOn:'walk'},
  west:{world:[-148,1.42,-3],yaw:1.919,pitch:-.025},
  river:{world:[-128,39,32],yaw:1.17,pitch:-.54},
  landing:{world:[-102,13,-4],yaw:.56,pitch:-.62},
  pontoon:{position:[-2.67,1.25],height:dockTop+1.65,yaw:Math.PI-dockAngle+.25,pitch:-.50,moveOn:'walk'},
  park:{world:[78,39,104],yaw:1.03,pitch:-.29},
  lakewide:{world:[67,17,18],yaw:1.94,pitch:-.238},
  bridgehead:{world:[headX,bridgeTop(.105)+1.65,headZ],yaw:Math.atan2(-headDx,-headDz)-.56,pitch:-.43,moveOn:'bridgewalk'},
  docksteps:{position:[.1,1.12],height:dockTop+1.65,yaw:-dockAngle-.2,pitch:-.14,moveOn:'walk'},
 boat:{position:[9.0,17.1],height:1.42,yaw:.56,pitch:-.092},
 walk:{position:[-2.1,-6.35],height:dockPavingHeight+1.65,yaw:Math.PI-dockAngle,pitch:-.27},
 bridge:{world:[-74,2.59,23],yaw:-1.70,pitch:-.027},
  bridgewalk:{world:[bridgeWalkX,bridgeTop(bridgeWalkStart)+1.65,bridgeWalkZ],yaw:Math.atan2(-bridgeWalkDx,-bridgeWalkDz)-.40,pitch:-.135},
  under:{world:[-26,1.30,42],yaw:-1.91,pitch:.008},
 aerial:{world:[-52,200,137],yaw:-.16,pitch:-.90}
};
const defaultFov=.96;
let mode='boat',eye,heading,angle,start=0,drag=null,mapTiles=0;
let flying=false,fov=defaultFov,goalFov=defaultFov,flySpeed=6,velocity=[0,0,0];
function selectView(next){
 if(!cameraPresets[next])return;
  resetExposure();
 const preset=cameraPresets[next];
 mode=next;flying=next==='aerial'||next==='lakewide'||next==='park'||next==='river'||next==='landing';
 if(preset.world)eye=preset.world.slice();
 else{const [x,z]=dockWorld(...preset.position);eye=[x,preset.height,z];}
 syncEye();heading=preset.yaw;angle=preset.pitch;fov=goalFov=defaultFov;velocity=[0,0,0];
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));
 updateControls();
}
function updateControls(){
 $('fly').setAttribute('aria-pressed',String(flying));
 $('fly').textContent=flying?'自由飞行中 · F':'自由飞行 · F';
 $('flySpeed').textContent=flying?flySpeed.toFixed(flySpeed<10?1:0)+' m/s':'';
 $('hint').textContent=flying?'右键拖动环顾 · WASD 飞行 · Q/E 降/升 · 滚轮推进 · Shift＋滚轮变焦 · 右键＋滚轮调速'
   :'右键拖动环顾 · WASD 移动 · 滚轮推进 · Shift＋滚轮变焦 · F 自由飞行';
}
function changeSpeed(factor){flySpeed=clamp(flySpeed*factor,.55,72);updateControls();}
function toggleFly(){
 if(flying&&mode!=='aerial'){selectView(mode);return;}
 if(flying){selectView('boat');return;}
 flying=true;velocity=[0,0,0];updateControls();
}
function placeCamera(offset){
 const p=add(eye,offset);
 if(flying){
   eye=[clamp(p[0],-365,365),clamp(p[1],waterLevel+tideOffset+.10,280),clamp(p[2],-230,210)];
   return;
 }
 const [x,,z]=p,[u,v]=dockLocal(x,z);
 const moveOn=cameraPresets[mode].moveOn||mode;
 if(moveOn==='walk'){
   if((v<bankEdge(u)&&v>=-8.2&&u>=-13&&u<=22)||onFloat(u,v))eye=[x,shoreHeight(v,u)+1.65,z];
  }else if(moveOn==='bridgewalk'){
    for(const {p} of bridgeDecks){
      const {t,side}=bridgeCoordinates(p,x,z),inset=Math.max(.047,approachInset(t)+.015);
      if(t < -bridgeApproach || t > 1+bridgeApproach || side <= inset || side >= 1-inset)continue;
      eye=[x,bridgeTop(t)+1.65,z];
      break;
    }
  }else if(isWater(x,z)&&!onFloat(u,v)&&!behindQuay(u,v)&&boatCanMove(x,z,eye[1]))eye=[x,eye[1],z];
}
function move(dt,right,view){
 const w=Number(keys.has('w'))-Number(keys.has('s')),a=Number(keys.has('d'))-Number(keys.has('a'));
 const h=flying?Number(keys.has('e'))-Number(keys.has('q')):0;
 const direction=flying?view:[-Math.sin(heading),0,-Math.cos(heading)];
 const movement=add(add(mul(direction,w),mul(right,a)),[0,h,0]);
 const speed=(flying?flySpeed:1.75)*(keys.has('shift')?(flying?2.6:2.15):1);
 const desired=mul(movement,speed/Math.max(1,Math.hypot(...movement)));
 if(!flying){if(w||a)placeCamera(mul(desired,dt));return;}
 const blend=1.-Math.exp(-dt*((w||a||h)?18:24));
 velocity=add(velocity,mul(sub(desired,velocity),blend));
 if(Math.hypot(...velocity)>.015)placeCamera(mul(velocity,dt));
}
const motionKeys=new Map([['arrowup','w'],['arrowleft','a'],['arrowdown','s'],['arrowright','d']]);
window.addEventListener('keydown',e=>{
 if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.code==='KeyH'){$('clean').click();return;}
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(/SELECT|INPUT|TEXTAREA/.test(document.activeElement.tagName)&&!['KeyB','KeyF','KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE'].includes(e.code))return;
 const key=motionKeys.get(e.key.toLowerCase())||e.key.toLowerCase();
 if(key==='b'&&!e.repeat){$('compare').click();e.preventDefault();}
 else if(key==='f'&&!e.repeat){toggleFly();e.preventDefault();}
 else if(key==='home'){selectView(mode);e.preventDefault();}
 else if(['w','a','s','d','q','e','shift'].includes(key)){keys.add(key);e.preventDefault();}
});
window.addEventListener('keyup',e=>{const key=e.key.toLowerCase();keys.delete(motionKeys.get(key)||key);});
window.addEventListener('blur',()=>{keys.clear();drag=null;velocity=[0,0,0];});
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
 selectView(b.dataset.view);$('more').open=false;
});
for(const id of ['bakedPenumbra','stoneFinish','riserBounce','directionalLight','groundFinish'])$(id).onchange=()=>{
  if(mirrorTarget)mirrorTarget.matrix=null;
};
$('fly').onclick=toggleFly;
$('resetCamera').onclick=()=>selectView(mode);
$('clean').onclick=()=>{
  const clean=document.body.classList.toggle('clean');
  $('clean').textContent=clean?'显示界面':'隐藏界面';
  $('clean').blur();
};
cv.oncontextmenu=e=>e.preventDefault();
cv.onpointerdown=e=>{
 e.preventDefault();drag={id:e.pointerId,button:e.button,x:e.clientX,y:e.clientY};
 cv.setPointerCapture(e.pointerId);
};
cv.onpointerup=cv.onpointercancel=cv.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null;};
cv.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 drag.x=e.clientX;drag.y=e.clientY;
 if(drag.button===1&&flying){
   const right=[Math.cos(heading),0,-Math.sin(heading)],forward=cameraDirection();
   const size=clamp(flySpeed*.007, .018,.48);
   placeCamera(mul(add(mul(right,-dx),mul(cross(right,forward),dy)),size));
 }else{
   const rate=.0038*fov/defaultFov;
   heading-=dx*rate;angle=clamp(angle-dy*rate,-1.54,1.54);
 }
};
function cameraDirection(){const cp=Math.cos(angle);return [-Math.sin(heading)*cp,Math.sin(angle),-Math.cos(heading)*cp];}
cv.addEventListener('wheel',e=>{
 e.preventDefault();
 const scroll=clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?cv.clientHeight:1),-360,360);
 if(e.shiftKey||e.ctrlKey){goalFov=clamp(goalFov*Math.exp(scroll*.00165),.36,1.37);return;}
 if(flying&&drag?.button===2){changeSpeed(Math.exp(-scroll*.003));return;}
 const distance=-scroll*(flying?Math.max(.013,flySpeed*.013):.014);
 const direction=flying?cameraDirection():[-Math.sin(heading),0,-Math.cos(heading)];
 const count=Math.max(1,Math.ceil(Math.abs(distance)/(flying?4:.20)));
 const offset=mul(direction,distance/count);
 for(let i=0;i<count;i++)placeCamera(offset);
},{passive:false});

