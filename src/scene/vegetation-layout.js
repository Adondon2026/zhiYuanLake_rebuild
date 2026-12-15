const TREE_LOCATIONS=[];
function distanceToBank(x,z){
 let dist=1000;
 for(const p of lakePolys.slice(0,2))for(let i=0;i<p.length;i++){
   const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1];
   const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
   dist=Math.min(dist,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));
 }
 return dist;
}
function bridgePlantExclusion(x,z){
 return channelClear(x,z,3.4)||westCrossings.some(([cx,cz,half])=>Math.abs(x-cx)<half+4.4&&Math.abs(z-cz)<29)
   ||(x>-135&&x< -89&&Math.abs(z+19)<12);
}
function pathClear(x,z){return clearPlantSite(x,z)&&!inside(lakeside[2].p,x,z);}
function plantAt(x,z,s){
 const row=[x,z,s,rand()*6.283,.84+.25*rand(),.79+.30*rand()];
 if(clearPlantSite(x,z,.28+.21*s))TREE_LOCATIONS.push(row);
}
function placeVegetation(){
 seed=411;
 const masses=[[-152,25,11,7,11],[-132,31,14,7,14],[-117,40,11,5,12],[-118,52,11,5,10],[64,59,9,7,11],[87,35,14,8,14],[100,7,15,8,12],[111,-51,11,8,11],[145,-88,11,7,11],[-85,-47,12,9,12],[-99,-43,16,8,14],[-68,-49,18,10,14],[-57,-61,14,12,14],[-114,-40,17,9,14],[-20,-77,21,8,16],[11,-93,22,10,13],[-136,-38,13,7,10],[-153,-31,10,8,8],[36,-76,12,9,10],[-35,-71,12,14,11]];
 for(const [cx,cz,rx,rz,n] of masses)for(let i=0;i<n;i++){
   const x=cx+(rand()+rand()-1)*rx,z=cz+(rand()+rand()-1)*rz;
   if(pathClear(x,z)&&distanceToBank(x,z)>5.0&&!(z< -30&&x> -155&&x<20&&i%3!==0))plantAt(x,z,.91+rand()*.88);
 }
 // Larger crowns follow the west lawn edge; leave the lawn centre and approaches clear.
 for(const [x,z,size] of [[-151,24,1.64],[-138,30,2.15],[-126,29,1.82],[-108,46,2.29],
   [-101,57,2.22],[-93,61,1.72],[-82,65,2.38],[-75,75,2.0],[-62,83,1.41],[-47,92,1.55],
   [-152,61,2.2],[-149,81,2.0],[-116,85,1.30],[-98,107,1.53],[-74,116,1.7],
   [-42,113,1.28],[-163,98,1.78],[-186,62,2.15],[-161,114,1.70],[-129,135,1.66],
   [-71,122,2.24],[-48,130,1.75],[-32,144,1.82],[-76,146,1.81],[-100,153,2.20]]){
   if(pathClear(x,z)&&distanceToBank(x,z)>4.)plantAt(x,z,size);
 }
 const island=lakeside[1].p;
 for(let i=0;i<32;i++){
   const x=-90+rand()*118,z=-22-rand()*62;
   if(inside(island,x,z))plantAt(x,z,.40+rand()*.38);
 }
 // Low, widely spaced saplings seen from the twin bridges. The west bend
 // keeps the broad crowns, and the central lawn remains unobstructed.
 for(const [x,z,scale] of [[-86,60,.88],[-69,72,.67],[-54,79,.78],[-41,82,.68],
   [-33,86,.94],[-24,86,.71],[74,24,.83],[82,-9,.76],[90,-38,.96]]){
   if(pathClear(x,z)&&distanceToBank(x,z)>2.6)plantAt(x,z,scale);
 }
}
function grassLocations(){
 // Mown lawn. Leave the open strips clear and grow irregular clumps beside
 // the shaded tree bases, using the existing grass VAO and cell culling.
 const rows=[];seed=3544;
 for(const [cx,cz,scale] of TREE_LOCATIONS){
   if(distanceToBank(cx,cz)>18||scale<.8)continue;
   const phi=rand()*6.283,count=4+Math.floor(rand()*6);
   for(let i=0;i<count;i++){
     const a=phi+(rand()-.5)*3.7,r=.23*scale+.85*rand();
     const x=cx+r*Math.cos(a),z=cz+r*Math.sin(a);
     if(!pathClear(x,z)||distanceToBank(x,z)<1.4)continue;
     rows.push([x,z,.45+.46*rand(),rand()*6.283,.51+.34*rand(),.88+.32*rand()]);
   }
 }
 return rows;
}
