// Hand-traced on the SJTU Minhang overhead map. The affine fit is local to the lake.
function planPoint([u,v]){
  return [.609174*u-.027671*v-381.6105,.007390*u+.77417*v-333.0993];
}
const westDrive=[[355,415],[350,456],[357,507],[374,559],[398,602],[424,635],[456,665],[501,697],[554,719],[606,735],[658,744],[710,744],[764,738]];
const eastDrive=[[764,738],[808,720],[853,696],[895,664],[938,620],[972,563],[992,511],[1001,461],[1001,397],[990,346],[969,295],[935,252],[904,224]];
const lakeRoad=[[32,498],[189,458],[355,412],[486,369],[695,302],[915,238],[1161,164]];

// Rendering, terrain edges and vegetation all use the very same survey lines.
const roadTraces=[
 [[[348.5,448],...westDrive.slice(1)],6.8],[eastDrive,6.8],[lakeRoad,6.6],
 [[[263,202],[354,412]],6.2],
 [[[904,224],[863,183],[815,151],[737,118],[641,105],[559,109],[489,128],[380,167],[263,202]],6.2]
];
const shoreWalk=[[938,589],[949,539],[947,482],[942,409],[910,360],[868,312]].map(planPoint);
const roadSegments=roadTraces.flatMap(([trace,width])=>{
 const p=trace.map(planPoint);
 return p.slice(1).map((b,i)=>{
   const a=p[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
   return {a,dx:dx/length,dz:dz/length,length,half:width*.5};
 });
});
function roadClear(x,z,margin=.35){
 for(const {a,dx,dz,length,half} of roadSegments){
   const u=x-a[0],v=z-a[1],s=u*dx+v*dz;
   if(s>=-.48-margin&&s<=length+.48+margin&&Math.abs(v*dx-u*dz)<half+1.66+margin)return false;
 }
 return true;
}
function clearPlantSite(x,z,margin=.35){
 if(!roadClear(x,z,margin)||bridgePlantExclusion(x,z)||isWater(x,z))return false;
 for(let i=1;i<shoreWalk.length;i++){
   const a=shoreWalk[i-1],b=shoreWalk[i],dx=b[0]-a[0],dz=b[1]-a[1];
   const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
   if((x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2<(1.15+margin)**2)return false;
 }
 if((inside(lakeside[0].p,x,z)||(northWalk&&inside(northWalk,x,z)))&&!inside(lakeside[1].p,x,z))return false;
 if(inside(lakeside[2].p,x,z)&&!medianBeds.some(([a,b])=>(a-x)**2+(b-z)**2<1.05))return false;
 if(bridgeDecks.some(({p})=>{
   const {t,side}=bridgeCoordinates(p,x,z);
   return side>=-.05&&side<=1.05&&t>=-bridgeApproach&&t<=1+bridgeApproach;
 }))return false;
 const [u,v]=dockLocal(x,z);
 return u< -13-margin||u>22+margin||v>7+margin||v<apronBack(u)-margin;
}
const medianBeds=[],groundTransitionEdges=[];
function groundEdge(a,b){groundTransitionEdges.push([a.slice(),b.slice()]);}
function groundBoundary(p){for(let i=0;i<p.length;i++)groundEdge(p[i],p[(i+1)%p.length]);}
// Bake metric path contacts into the alpha channel of the existing terrain atlas.
// The original RGB weather fields are preserved; no additional terrain sampler.
async function bakeGroundTransitions(){
  const size=512,source=await textureImage(assetPack.scans[14]);
  const c=document.createElement('canvas');c.width=c.height=size;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,size,size);
  const pixels=ctx.getImageData(0,0,size,size);
  const m=document.createElement('canvas');m.width=m.height=size;
  const p=m.getContext('2d',{willReadFrequently:true});
  p.fillStyle='black';p.fillRect(0,0,size,size);
  p.setTransform(size/440,0,0,size/385,235*size/440,155*size/385);
  p.lineCap='round';p.lineJoin='round';
  p.beginPath();
  for(const [a,b] of groundTransitionEdges){p.moveTo(a[0],a[1]);p.lineTo(b[0],b[1]);}
  p.strokeStyle='rgb(65,65,65)';p.lineWidth=2.0;p.stroke();
  p.strokeStyle='rgb(205,205,205)';p.lineWidth=.85;p.stroke();
  const edges=p.getImageData(0,0,size,size).data;
  for(let i=0;i<pixels.data.length;i+=4)pixels.data[i+3]=edges[i];
  gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D_ARRAY,scans);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,14,size,size,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels.data);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
}
function buildPark(b){
  // Extend the coarse turf only into unwalled gaps between the walks and the loop.
  const lawns=[
    [...eastDrive,[944,266],[835,307],[786,350],[786,403],[770,449],[739,491],[702,519]],
    [[352,455],[353,500],[397,610],[514,698],[665,741],[743,740],[674,550],[605,542],[560,534],[480,477],[408,449]],
    [[351,402],[278,217],[548,119],[714,116],[837,169],[896,223]],
    [[294,387],[62,457],[38,488],[351,403],[316,339]]
  ];
  for(const p of lawns)flat(b,p.map(planPoint),.017,'657441',39);
  function road(trace,width){
    const line=trace.map(planPoint);
    for(let i=1;i<line.length;i++){
      const a=line[i-1],c=line[i],t=norm(sub(c,a)),n=[-t[1],t[0]];
      const start=add(a,mul(t,-.48)),end=add(c,mul(t,.48));
      for(const side of [-1,1]){
        const offset=mul(n,side*(width*.5+.82));
        strip(b,add(start,offset),add(end,offset),1.68,.26,'979892',44);
        const outer=mul(n,side*(width*.5+1.66));
        groundEdge(add(start,outer),add(end,outer));
      }
      // One asphalt surface, with metre coordinates for filtered paint.
      // Retain the same triangle order used by the irradiance charts.
      const half=width*.5,side=mul(n,half),length=Math.hypot(...sub(c,a));
      const corners=[add(start,side),add(end,side),sub(end,side),sub(start,side)];
      const uv=[[-.48,half],[length+.48,half],[length+.48,-half],[-.48,-half]];
      for(const ids of triangulate(corners)){
        const points=ids.map(j=>[corners[j][0],.26,corners[j][1]]);
        b.texturedTriangle(...points,ids.map(j=>[...uv[j],-half]),44,[0,1,0]);
      }
    }
  }
  for(const [trace,width] of roadTraces)road(trace,width);
  const walk=shoreWalk;
  for(let i=1;i<walk.length;i++){
    const a=walk[i-1],b0=walk[i],d=norm(sub(b0,a)),n=[-d[1],d[0]];
    strip(b,a,b0,2.3,.12,'895245',44);
    for(const side of [-1,1]){const off=mul(n,side*1.15);groundEdge(add(a,off),add(b0,off));}
  }
  // Twin walks, flanking planting pits and a series of low central hedges.
  const avenue=lakeside[2].p;
  const center=mul(add(avenue[0],avenue[1]),.5);
  const along=norm(sub(avenue[2],avenue[1])),across=[along[1],-along[0]];
  const point=(u,v)=>add(center,add(mul(along,v),mul(across,u)));
  for(const u of [-9.2,-2.25,2.25,9.2])strip(b,point(u,2),point(u,108),.24,.228,'747675',44);
  for(let i=0;i<10;i++){
    const v=3.3+i*10.85;
    strip(b,point(0,v),point(0,v+7.85),3.45,.251,'61574b',44);
    for(let j=0;j<4;j++){
      const [x,z]=point(0,v+1+j*1.86);
      medianBeds.push([x,z]);
      b.box(x,.25,z,1.5,.23,1.5,'283826','28321d',45);
    }
  }
  // Bands across the north walk and curb lines at the water.
  for(const [i,o] of lakeside.entries()){
    if(o.y!==.38)continue;
    const center=mul(o.p.reduce((v,p)=>add(v,p),[0,0]),.25);
    medianBeds.push(center);
  }
  for(const i of [2,4,6,8,10,12]){
    const a=lakeside[1].p[i],d=sub(lakeside[1].p[(i+1)%13],a);
    strip(b,a,add(a,d),.19,.327,'88857c',44);
  }
}
function addMappedVegetation(place){
  const at=(u,v,h,kind=0,w=1)=>{
    const [x,z]=planPoint([u,v]);
    if(!isWater(x,z))place(x,z,h*w,h,kind);
  };
  // Crowns visible on the open lawns, distinct from the dense fringe.
  for(const [x,y,h] of [[407,545,9],[424,524,8],[477,491,6],[484,508,6],[558,560,9],[570,573,7],[608,578,7],[645,574,9],[620,553,6],[564,628,8],[590,655,8],[516,638,11],[492,667,6],[719,518,8],[799,522,8],[808,535,9],[827,549,7],[784,629,10],[831,664,8],[840,617,8],[819,458,8],[866,460,9],[875,445,7],[806,389,7],[919,470,11]])
    at(x,y,h,0,1.06);
  const wooded=[
    [409,473,48,27,30],[425,584,33,44,22],[613,707,51,19,22],
    [866,375,42,51,31],[930,324,45,42,20],[964,471,20,61,14],
    [420,271,81,66,38],[579,168,102,45,44],[750,180,104,54,46],
    [183,418,68,19,20],[277,398,31,18,9],[984,622,23,47,14],[940,696,91,20,32]
  ];
  for(const [u,v,rx,ry,count] of wooded)for(let i=0;i<count;i++){
    const a=rand()*6.283,r=Math.sqrt(rand()),px=u+rx*r*Math.cos(a),py=v+ry*r*Math.sin(a);
    const [x,z]=planPoint([px,py]);
    if(distanceToBank(x,z)<3.4||!pathClear(x,z))continue;
    const h=7.4+rand()*6;
    at(px,py,h,rand()<.12?1:0,.79+.46*rand());
    if(i%4===0)at(px+3,py+2,2.5+rand()*1.5,2,1.6);
  }
  // Close the gaps at eye level with a distant treeline behind the park.
  for(let i=0;i<124;i++){
    const a=6.283*i/124,r=255+rand()*30,h=9+rand()*10;
    place(r*Math.cos(a),r*.84*Math.sin(a),h*1.34,h,0);
  }
  for(let j=0;j<46;j++){
    const [x,z]=lakeside[1].p[j%13],p=lakeside[1].p[(j+1)%13];
    const q=add(mul([x,z],.55),mul(p,.45));
    const pos=add(mul(q,.8),mul([-32,-35],.2));
    place(pos[0]+rand()*4,pos[1]+rand()*4,3.+rand()*3.6,2.3+rand()*1.6,2);
  }
  for(let i=0;i<75;i++){
    const x=-193+rand()*269,z=-92+.04*x-rand()*43;
    if(pathClear(x,z))place(x,z,6+rand()*8,3.6+rand()*5,2);
  }
  for(let i=0;i<medianBeds.length;i++){
    const [x,z]=medianBeds[i];
    if(z>194)continue;
    if(i>=40)place(x,z,4.1+rand()*2,5.3+rand()*2.4,rand()<.19?1:0);
    else{
      place(x,z,3.05,1.85+rand()*.50,2);
      place(x+.45,z+.55,2.25,1.45+rand()*.60,2);
    }
  }
  // Rows of plane trees follow the road. Keep the sight lines to the dock open.
  for(const trace of [westDrive.slice(1),eastDrive,lakeRoad]){
    const path=trace.map(planPoint);
    let next=3.2;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],delta=sub(path[i],a),len=Math.hypot(...delta),d=norm(delta);
      for(;next<len;next+=7.4+rand()*3.2){
        for(const side of [-1,1]){
          if(rand()<.11)continue;
          const [x,z]=add(add(a,mul(d,next)),mul([-d[1],d[0]],side*5.6));
          if(distanceToBank(x,z)<2.8||isWater(x,z))continue;
          if(trace===lakeRoad&&Math.abs(x+117)<23&&rand()<.58)continue;
          const h=5.9+rand()*3.8;
          place(x,z,h*(.58+.27*rand()),h,rand()<.24?1:0);
        }
      }
      next-=len;
    }
  }
}

