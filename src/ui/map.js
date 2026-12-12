// North-up, metric map. Satellite pixels and scene coordinates share the same extent.
let mapSatellite=null,mapBase=null,mapCenter=[0,0],mapZoom=1,mapTarget=null,mapDrag=null,lastMapDraw=0;
function setMapSatellite(canvas){mapSatellite=canvas;mapBase=null;}
function makeMapBase(){
 const c=document.createElement('canvas');c.width=1550;c.height=760;const g=c.getContext('2d');
 g.fillStyle='#798369';g.fillRect(0,0,c.width,c.height);
 if(mapSatellite)g.drawImage(mapSatellite,0,0,c.width,c.height);
 else{
  g.translate(775,380);
  function poly(p,color){g.fillStyle=color;g.beginPath();p.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.closePath();g.fill();}
  for(const o of lakeside)if(o.y<.38)poly(o.p,o.y===.24?'#849368':'#b9b6a8');
  poly(connectedLake,'#476e77');poly(westChannel,'#476e77');
  for(const {p} of bridgeDecks)poly(p,'#d1cbbd');
  for(const o of campus)poly(o.p,'#9d9487');
  for(const trace of [westDrive,eastDrive,lakeRoad]){g.strokeStyle='#b8b5a9';g.lineWidth=7;g.beginPath();trace.map(planPoint).forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.stroke();}
  for(const [a,b,c,d] of deckRuns)poly([dockWorld(a,c),dockWorld(b,c),dockWorld(b,d),dockWorld(a,d)],'#264c75');
  for(const [x,z,s] of TREE_LOCATIONS){g.fillStyle='#506744';g.beginPath();g.arc(x,z,s*1.7,0,6.283);g.fill();}
 }
 return c;
}
function mapTransform(c,mini){
 const rect=c.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
 if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
 const center=mini?[feet[0],feet[2]]:mapCenter;
 const scale=mini?w/145:Math.min(w/1550,h/760)*mapZoom;
 return {w,h,center,scale,toScreen:(x,z)=>[w/2+(x-center[0])*scale,h/2+(z-center[1])*scale],toWorld:(x,y)=>[center[0]+(x-w/2)/scale,center[1]+(y-h/2)/scale]};
}
function drawMap(c,mini){
 if(!mapBase)mapBase=makeMapBase();
 const {w,h,scale,toScreen}=mapTransform(c,mini),g=c.getContext('2d');
 g.fillStyle='#25302c';g.fillRect(0,0,w,h);
 const [x,z]=toScreen(-775,-380);g.drawImage(mapBase,x,z,1550*scale,760*scale);
 const [px,pz]=toScreen(feet[0],feet[2]);
 g.save();g.translate(px,pz);g.rotate(-heading);g.fillStyle='#fff';g.strokeStyle='#23332e';g.lineWidth=1.5;
 g.beginPath();g.moveTo(0,-10);g.lineTo(6,7);g.lineTo(0,4);g.lineTo(-6,7);g.closePath();g.fill();g.stroke();g.restore();
 if(!mini&&mapTarget){const [tx,tz]=toScreen(...mapTarget);g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.arc(tx,tz,8,0,6.283);g.stroke();g.beginPath();g.moveTo(tx-12,tz);g.lineTo(tx+12,tz);g.moveTo(tx,tz-12);g.lineTo(tx,tz+12);g.stroke();}
 g.font='bold 12px system-ui';g.fillStyle='#fff';g.strokeStyle='#273329';g.lineWidth=3;g.strokeText('N',8,16);g.fillText('N',8,16);
}
function openWorldMap(){mapCenter=[feet[0],feet[2]];mapZoom=2.1;mapTarget=null;$('teleport').disabled=true;$('mapLocation').textContent='点击地图选择地点 · 双击直接传送';drawMap($('worldMap'),false);}
function updateMaps(now){if(now-lastMapDraw<100)return;lastMapDraw=now;if(screen==='map')drawMap($('worldMap'),false);else if(!hudHidden&&!screen)drawMap($('miniMap'),true);}
const worldMap=$('worldMap');
function pickMap(e){const rect=worldMap.getBoundingClientRect(),p=mapTransform(worldMap,false).toWorld(e.clientX-rect.left,e.clientY-rect.top);return [clamp(p[0],-774,774),clamp(p[1],-379,379)];}
worldMap.onpointerdown=e=>{mapDrag={x:e.clientX,y:e.clientY,c:mapCenter.slice(),moved:false};worldMap.setPointerCapture(e.pointerId);};
worldMap.onpointermove=e=>{if(!mapDrag)return;const dx=e.clientX-mapDrag.x,dy=e.clientY-mapDrag.y;if(Math.hypot(dx,dy)>4)mapDrag.moved=true;if(mapDrag.moved){const {scale}=mapTransform(worldMap,false);mapCenter=[mapDrag.c[0]-dx/scale,mapDrag.c[1]-dy/scale];drawMap(worldMap,false);}};
worldMap.onpointerup=e=>{if(mapDrag&&!mapDrag.moved){mapTarget=pickMap(e);$('teleport').disabled=false;$('mapLocation').textContent='X '+Math.round(mapTarget[0])+' · Z '+Math.round(mapTarget[1]);drawMap(worldMap,false);}mapDrag=null;};
worldMap.onpointercancel=()=>mapDrag=null;
worldMap.ondblclick=e=>{mapTarget=pickMap(e);goToMapTarget();};
worldMap.addEventListener('wheel',e=>{e.preventDefault();const before=pickMap(e);mapZoom=clamp(mapZoom*Math.exp(-e.deltaY*.0014),.7,14);const after=pickMap(e);mapCenter=[mapCenter[0]+before[0]-after[0],mapCenter[1]+before[1]-after[1]];drawMap(worldMap,false);},{passive:false});
function goToMapTarget(){if(!mapTarget)return;teleportTo(...mapTarget);setScreen(null,true);}
$('teleport').onclick=goToMapTarget;
$('centerMap').onclick=()=>{mapCenter=[feet[0],feet[2]];drawMap(worldMap,false);};
