// Static geometry-derived collision index. Coordinates are metres; y is up.
const collisionCells=new Map(),collisionCellSize=3,collisionRadius=.25,stepHeight=.32;
const floorMaterials=new Set([4,11,12,25,26,27,30,31,34,39,42,44,45,47,48,49,52,54,55]);
const nonSolidMaterials=new Set([8,9,21,23,24,38,46,53]);
function cellKey(x,z){return Math.floor(x/collisionCellSize)+','+Math.floor(z/collisionCellSize);}
function registerCollider(item,x0,x1,z0,z1){
 for(let i=Math.floor(x0/collisionCellSize);i<=Math.floor(x1/collisionCellSize);i++)
 for(let j=Math.floor(z0/collisionCellSize);j<=Math.floor(z1/collisionCellSize);j++){
  const key=i+','+j;let cell=collisionCells.get(key);
  if(!cell)collisionCells.set(key,cell={floors:[],walls:[]});
  cell[item.floor?'floors':'walls'].push(item);
 }
}
function registerCollisionTriangles(vertices){
 for(let i=0;i+29<vertices.length;i+=30){
  const m=vertices[i+9];if(nonSolidMaterials.has(m))continue;
  const a=vertices.slice(i,i+3),b=vertices.slice(i+10,i+13),c=vertices.slice(i+20,i+23);
  const n=cross(sub(b,a),sub(c,a)),len=Math.hypot(...n);if(len<1e-9)continue;
  const lo=Math.min(a[1],b[1],c[1]),hi=Math.max(a[1],b[1],c[1]);
  const x0=Math.min(a[0],b[0],c[0]),x1=Math.max(a[0],b[0],c[0]),z0=Math.min(a[2],b[2],c[2]),z1=Math.max(a[2],b[2],c[2]);
  if(Math.abs(n[1])/len>.64){
   registerCollider({floor:true,walkable:floorMaterials.has(m),a,b,c,lo,hi,m,den:(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])},x0,x1,z0,z1);
  }else if(Math.abs(n[1])/len<=.64&&hi-lo>.055){
   registerCollider({floor:false,a,b,c,lo,hi},x0-.3,x1+.3,z0-.3,z1+.3);
  }
 }
}
function registerWall(a,b,lo,hi,r=0){
 const c=b;
 registerCollider({floor:false,a,b,c,lo,hi,r},Math.min(a[0],b[0])-.3-r,Math.max(a[0],b[0])+.3+r,Math.min(a[2],b[2])-.3-r,Math.max(a[2],b[2])+.3+r);
}
function prepareCollisionWorld(){
 // Continuous railing colliders are independent of visual LOD.
 for(const g of bridgeRailGroups)for(const edge of g.edges){
  const a=edge.start,b=add(a,edge.axis);
  registerWall(a,b,Math.min(a[1],b[1])-.49,Math.max(a[1],b[1])+.56);
 }
 for(const [x,z,s] of TREE_LOCATIONS){const y=terrainY(x,z);registerWall([x,y,z],[x,y,z],y,y+Math.max(2,2*s),.15*s);}
 for(let u=-10;u<=21;u+=2){if(Math.abs(u)<4.2)continue;const {wall,top}=quayProfile(u),[x,z]=dockWorld(u,wall-.605);registerWall([x,top,z],[x,top,z],top,top+.47,.215);}
}
function triangleHeight(t,x,z){
 if(Math.abs(t.den)<1e-10)return null;
 const {a,b,c,den}=t;
 const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/den;
 const v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/den;
 if(u<-.00001||v<-.00001||u+v>1.00001)return null;
 return u*a[1]+v*b[1]+(1-u-v)*c[1];
}
function groundAt(x,z,maxY=Infinity){
 if(Math.abs(x)>774||Math.abs(z)>379)return null;
 const wet=isWater(x,z),[u,v]=dockLocal(x,z);
 let best=!wet&&maxY>=-.02?-.02:null;
 // The analytic berth is both the collider and the floor. The individual
 // shells sit below it and never need to enter the walking collision grid.
 if(onFloat(u,v)&&dockTop+tideOffset<=maxY)best=dockTop+tideOffset;
 for(const t of collisionCells.get(cellKey(x,z))?.floors||[]){
  if(!t.walkable||t.lo>maxY)continue;
  const y=triangleHeight(t,x,z);
  if(y===null||y>maxY+.0001)continue;
  // Reject below-water terrain, but preserve elevated bridge, quay and float surfaces.
  if(wet&&([4,27,39].includes(t.m)||y<=waterLevel+.035))continue;
  if(best===null||y>best)best=y;
 }
 return best;
}
function segmentDistance2(x,z,a,b){
 const dx=b[0]-a[0],dz=b[2]-a[2],d=dx*dx+dz*dz;
 const t=d?clamp(((x-a[0])*dx+(z-a[2])*dz)/d,0,1):0;
 return (x-a[0]-dx*t)**2+(z-a[2]-dz*t)**2;
}
function wallDistance2(w,x,z){return Math.min(segmentDistance2(x,z,w.a,w.b),segmentDistance2(x,z,w.b,w.c),segmentDistance2(x,z,w.c,w.a));}
function blockedAt(x,y,z,height,old=null){
 // Building footprints keep map teleports out of solid interiors; roof landings remain valid.
 for(const o of campus)if(y<o.h-.04&&y+height>.05&&inside(o.p,x,z)){
  if(!old||!inside(o.p,old[0],old[2]))return true;
 }
 const cell=collisionCells.get(cellKey(x,z));if(!cell)return false;
 for(const w of cell.walls){
  if(w.hi<=y+.025||w.lo>=y+height-.04)continue;
  const r=collisionRadius+(w.r||0),d=wallDistance2(w,x,z);
  if(d>=r*r)continue;
  // A player already overlapping a proxy may move out, but not deeper into it.
  if(old&&d>wallDistance2(w,old[0],old[2])+1e-8)continue;
  return true;
 }
 return false;
}
function ceilingAt(x,z,from,to){
 let hit=Infinity;
 for(const t of collisionCells.get(cellKey(x,z))?.floors||[]){
  const h=triangleHeight(t,x,z);
  if(h!==null&&h>from+.015&&h<to)hit=Math.min(hit,h);
 }
 return hit;
}
