function makeLake(){
 const sat=builder(), shore=builder(), modules=builder(), wet=builder();
 flat(sat,[[-775,-380],[775,-380],[775,380],[-775,380]],-.02,'80835b',24);
 flat(wet,connectedLake,waterLevel,'344741',9);
 buildWestChannel(shore,wet);
 for(const lake of lakePolys.slice(0,2)){
   const sign=Math.sign(signed(lake));
   const ends=lake===eastWater?[6,6+eastShore.length]:[westShore.length-1,westWater.length-1];
   let delta=lake.map((p,i)=>{
     const a=lake.at(i-1),q=lake[(i+1)%lake.length];
     const n=norm(add(norm([p[1]-a[1],a[0]-p[0]]),norm([q[1]-p[1],p[0]-q[0]])));
     return mul(n,sign);
   });
   for(let i=0;i<lake.length;i++){
     const j=(i+1)%lake.length;
     if(ends.includes(i))continue;
     const at=(k,d,h)=>[lake[k][0]+delta[k][0]*d,h,lake[k][1]+delta[k][1]*d];
     shore.face([at(i,8,.038),at(j,8,.038),at(j,.40,.041),at(i,.40,.041)],'777954',27,[0,1,0]);
     shore.face([at(i,.40,.25),at(j,.40,.25),at(j,.12,.25),at(i,.12,.25)],'989187',11,[0,1,0]);
   }
 }
 for(const o of lakeside){
   if(o.y>=.38)continue;
   if(o===lakeside[0]){
     buildPromenade(shore,o);
     continue;
   }
   flat(shore,o.p,o.y===.24?.32:o.y,o.c,o.y===.24?4:12);
   // Explicit paving/planting polygon boundaries, not a random weather field.
   groundBoundary(o.p);
 }
 const westLawn=[...westShore,[-12,103],[-24,141],[-75,169],[-145,165],[-205,137],[-219,63],[-192,24]];
 flat(shore,westLawn,.030,'757e55',39);
 const softLand=[[-173,-36],[-116,-61],[-51,-81],[14,-98],[86,-123],[99,-149],[-28,-136],[-131,-117],[-180,-82]];
 flat(shore,softLand,.028,'71805b',4);
 const bankLine=[[-168,-45],[-141,-52],[-110,-59],[-79,-70],[-48,-83],[-15,-96],[20,-108],[54,-119],[85,-135]];
 for(let j=0;j<bankLine.length-1;j++){
    const a=bankLine[j],b=bankLine[j+1],h0=.52+.72*Math.sin(j*.87)**2,h1=.52+.72*Math.sin((j+1)*.87)**2;
    const point=(p,offset,y)=>[p[0],y,p[1]-offset];
    const near=[point(a,0,.038),point(b,0,.038),point(b,11,h1),point(a,11,h0)];
    const far=[point(a,11,h0),point(b,11,h1),point(b,26,.041),point(a,26,.041)];
    shore.face(near.slice().reverse(),'67714b',27,[0,1,0]);
    shore.face(far.slice().reverse(),'67714b',27,[0,1,0]);
 }
 buildWaterfront(shore,modules);buildPark(shore);makeCampus(shore);
 return [sat.finish(),shore.finish(true,true,false,true),modules.finish(true,false),wet.finish(false,false,true)];
}
