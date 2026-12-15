// Deterministic continuous translation/heading benchmark, not vessel dynamics.
// An open-water path near the dock is selected from the actual lake polygon.
const voyageEnabled=new URLSearchParams(location.search).get('voyage')==='1';
let voyageStart=null,voyageRoute=null;
function voyageCandidate(){
 const center=dockWorld(9,17.1);
 for(const radius of [6,4,2,1]){
  let safe=true;
  for(let i=0;i<96;i++){const a=i*Math.PI/48,x=center[0]+radius*Math.cos(a),z=center[1]+radius*Math.sin(a);const [u,v]=dockLocal(x,z);
   if(!isWater(x,z)||onFloat(u,v)||!boatCanMove(x,z,waterLevel+tideOffset+1.675)){safe=false;break;}
  }
  if(safe)return {center,radius};
 }
 return {center,radius:.25};
}
function voyageCamera(now){
 if(!voyageRoute)voyageRoute=voyageCandidate();
 if(voyageStart===null)voyageStart=now;
 fov=settings.fov*Math.PI/180;
 const {center,radius}=voyageRoute,t=(now-voyageStart)*.001,a=t*1.25/radius;
 const e=[center[0]+radius*Math.cos(a),waterLevel+1.65+.025*Math.sin(t*1.1),center[1]+radius*Math.sin(a)];
 // Look roughly along the shore with a slow heading change, not a teleport.
 const target=dockWorld(0,-4),dx=target[0]-e[0],dz=target[1]-e[2];
 const yaw=Math.atan2(-dx,-dz)+.32*Math.sin(t*.24),pitch=-.035+.012*Math.sin(t*.7);
 const view=[-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
 const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(right,view);
 eye=e;heading=yaw;feet=[e[0],waterLevel,e[2]];
 if(!$('capture').hidden)$('capture').hidden=true;
 return {e,view,right,up};
}
