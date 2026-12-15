function curveBank(line){
  const smooth=[];
  for(let i=0;i<line.length-1;i++){
    const a=line[Math.max(0,i-1)],b=line[i],c=line[i+1],d=line[Math.min(line.length-1,i+2)];
    const count=Math.max(1,Math.ceil(Math.hypot(...sub(c,b))/4));
    for(let j=0;j<count;j++){
      const t=j/count;
      smooth.push(b.map((x,k)=>x+.5*t*(c[k]-a[k]+t*((2*a[k]-5*x+4*c[k]-d[k])+t*(-a[k]+3*x-3*c[k]+d[k])))));
    }
  }
  return [...smooth,line.at(-1)];
}
const westShore=curveBank(surveyWater[4].slice(0,9)),eastShore=curveBank(surveyWater[3].slice(7,18));
const westWater=[...westShore,...surveyWater[4].slice(9,13),
  [-94.96,-19.40],[-103.05,-20.09],[-113.04,-19.67],[-121.00,-18.82],
  [-129.88,-17.36],[-134.68,-17.71],[-175.24,-3.01]];
const eastWater=[...surveyWater[3].slice(0,7),...eastShore,...surveyWater[3].slice(18)];
const lakePolys=[eastWater,westWater,...surveyWater.slice(5).filter(p=>Math.abs(p[0][0])<75)];
// Union includes both mapped bridge footprints and the narrow central channel.
 const bridgeDecks=lakeside.filter(({y})=>y===.57);
 const bridgeSpans=[[.025,.241],[.263,.737],[.759,.975]];
 const bridgeApproach=.065;
 function approachInset(t){
   return .068*clamp(Math.max(-t,t-1)/bridgeApproach,0,1);
 }
 function bridgeTop(t){
   if(t<0||t>1){
     const a=clamp(Math.max(-t,t-1)/bridgeApproach,0,1);
     const landing=t<0?dockPavingHeight+.004:.214;
     return .57+(landing-.57)*a*a*(3-2*a);
   }
   const ramp=Math.max(0,Math.min(1,t/.15,(1-t)/.15));
   // A continuous crown over the middle span, with eased approaches.
   const crown=4*t*(1-t);
   return .57+1.65*ramp*ramp*(3-2*ramp)+2.06*crown;
 }
 function bridgeClearance(t){
   for(const [left,right] of bridgeSpans){
     if(t<left||t>right)continue;
     const middle=(left+right)*.5,x=(t-middle)*2/(right-left),sq=x*x;
     // Constrain both end arches by the local ramp elevation to keep the
     // stone deck continuous above the intrados throughout the crossing.
     const spring=.16,section=Math.min(bridgeTop(middle),bridgeTop(t))-.51;
     return spring+(section-spring)*(1.-.92*sq-.08*sq*sq);
   }
   return -.10;
 }
 function bridgeCoordinates(p,x,z){
   const start=p[0],across=sub(p[1],start),along=sub(p[3],start);
   const skew=sub(sub(p[2],p[3]),across),delta=sub([x,z],start);
   const det=(a,b)=>a[0]*b[1]-a[1]*b[0];
   const transverse=det(across,along);
   let side=det(delta,along)/transverse,t=det(across,delta)/transverse;
   // Invert the deck's bilinear plan, including its slightly skewed landings.
   for(let i=0;i<3;i++){
     const error=sub(delta,add(add(mul(across,side),mul(along,t)),mul(skew,side*t)));
     const dq=add(across,mul(skew,t)),dt=add(along,mul(skew,side)),d=det(dq,dt);
     side+=det(error,dt)/d;
     t+=det(dq,error)/d;
   }
   return {t,side};
 }
 function boatCanMove(x,z,height){
    for(const [cx,cz,half] of westCrossings){
      const d=z-cz+.365*(x-cx);
      const northEnd=cx===-179?-15.55:-23.52;
      if(Math.abs(x-cx)<half+.2&&d>=northEnd&&d<=23.52&&height+.17>westBridgeDeckHeight(cx,d)-.57)return false;
    }
   for(const {p} of bridgeDecks){
     if(inside(p,x,z)&&bridgeClearance(bridgeCoordinates(p,x,z).t)<height+.14)return false;
   }
   return true;
 }
const connectedLake=[
  ...eastWater.slice(2,7),...surveyWater[5].slice(2),
  // Extend only the wet polygon beneath the apron. Keep the original park and step outlines.
  ...westWater.slice(westShore.length).map(p=>{
    const [u,v]=dockLocal(...p);
    return u>-13&&u<21&&Math.abs(v)<4 ? dockWorld(u,v-.42) : p;
  }),...westShore,
  ...surveyWater[5].slice(0,2),...eastWater.slice(7),...eastWater.slice(0,2)
];
// West channel follows the same bank endpoints as the lake. Metres, +z south.
const canalNorth=x=>-3.01+(-175.24-x)*.365;
const canalSouth=x=>16.98+(-177.01-x)*.365;
const westChannel=[[-175.24,-3.01],[-411,canalNorth(-411)],[-411,canalSouth(-411)],[-177.01,16.98]];
const westCrossings=[[-179,8,6.35],[-379,81,5.15]];
function channelClear(x,z,buffer=0){
  return x>=-411-buffer&&x<=-175+buffer&&z>=canalNorth(x)-buffer&&z<=canalSouth(x)+buffer;
}
function westBridgeDeckHeight(cx,d){
  if(cx!==-179)return westDeckHeight(d);
  // The north landing meets the canal-side road at grade.
  const ramp=clamp(Math.min((d+15.55)/6.9,(23.52-d)/12.6),0,1);
  return .26+2.33*ramp*ramp*(3-2*ramp);
}
function westDeckHeight(d){
  const t=clamp((Math.abs(d)-11.5)/12,0,1);
  return 2.59-2.32*t*t*(3-2*t);
}
function buildWestChannel(b,wet){
  flat(wet,westChannel,waterLevel,'344741',9);
  for(const [edge,sign] of [[canalNorth,-1],[canalSouth,1]]){
    const start=sign<0?-175.24:-177.01;
    const point=(x,y,offset=0)=>[x,y,edge(x)+offset*sign];
    for(let i=0;i<60;i++){
      const x=start+(-411-start)*i/60,u=start+(-411-start)*(i+1)/60;
      const wall=[point(x,0),point(u,0),point(u,.78),point(x,.78)];
      b.face(wall,'878479',36,[0,0,-sign]);
      b.face([point(x,.78),point(u,.78),point(u,.78,3.2),point(x,.78,3.2)],'a19f95',12,[0,1,0]);
      b.face([point(x,.78,3.2),point(u,.78,3.2),point(u,.02,4.8),point(x,.02,4.8)],'78764e',39,[0,1,0]);
      if(sign>0||westCrossings.some(([cx])=>Math.abs(x-cx)<10))continue;
      b.box(x,.78,edge(x)-.18,.27,.86,.27,'c1b5ab','b3a69b',36);
      const rail=[point(x,1.46,.19),point(u,1.46,.19),point(u,1.56,.19),point(x,1.56,.19)];
      b.face(rail,'b9aea0',36,[0,0,1]);
    }
  }
  for(const [cx,cz,half] of westCrossings){
    const primary=cx===-179;
    const northEnd=primary?-15.55:-23.52,southEnd=23.52;
    const count=Math.ceil((southEnd-northEnd)/1.47);
    const point=(offset,d,rise=0)=>[cx+offset,westBridgeDeckHeight(cx,d)+rise,cz+d-.365*offset];
    for(let i=0;i<count;i++){
      const d=northEnd+(southEnd-northEnd)*i/count;
      const e=northEnd+(southEnd-northEnd)*(i+1)/count;
      const ribbon=(a,c,h,col)=>b.face([point(a,d,h),point(c,d,h),point(c,e,h),point(a,e,h)],col,44,[0,1,0]);
      ribbon(-half,half,0,'55565a');
      ribbon(-.055,.055,.012,'e1ce9a');
      b.face([point(-half,d,-.57),point(half,d,-.57),point(half,e,-.57),point(-half,e,-.57)],[cx,half,-1],36,[0,-1,0]);
      for(const side of [-1,1]){
        const x=side*half;
        ribbon(x,x-side*1.65,.075,'b38b81');
        ribbon(x-side*1.74,x-side*1.86,.014,'dfdacf');
        // Pass actual height below the deck to the fascia shader. Keep the
        // triangle order of the baked UV charts even on the curved approaches.
        const a0=point(x,d,-.57),a1=point(x,e,-.57),a2=point(x,e,.13),a3=point(x,d,.13);
        const normal=[side,0,0];
        b.texturedTriangle(a0,a1,a2,[[d,.57,-2],[e,.57,-2],[e,-.13,-2]],36,normal);
        b.texturedTriangle(a0,a2,a3,[[d,.57,-2],[e,-.13,-2],[d,-.13,-2]],36,normal);
        const rail=(low,high,radius,color)=>{
          const a=x-radius,c=x+radius;
          b.face([point(a,d,high),point(a,e,high),point(c,e,high),point(c,d,high)],color,36,[0,1,0]);
          b.face([point(a,d,low),point(c,d,low),point(c,e,low),point(a,e,low)],[cx,half,-3],36,[0,-1,0]);
          for(const dir of [-1,1]){
            const edge=x+radius*dir;
            b.face([point(edge,d,low),point(edge,e,low),point(edge,e,high),point(edge,d,high)],color,36,[dir,0,0]);
          }
        };
        rail(.12,.32,.128,'a09d92');
        rail(.984,1.09,.114,'bcb7aa');
        for(let j=0;j<4;j++){
          const [x0,y0,z0]=point(x,d+(e-d)*j/4);
          if(j===0){
            b.box(x0,y0+.11,z0,.216,1.012,.216,'c4beae','aba698',36);
            b.box(x0,y0+1.12,z0,.258,.053,.258,'d1cabb','b2ad9e',36);
          }else{
            b.cyl(x0,y0+.25,z0,.064,.79,'aaa698',36,8,.058);
          }
        }
      }
    }
  }
}

const isWater=(x,z)=>inside(connectedLake,x,z)||inside(westChannel,x,z);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const terrainY=(x,z)=>inside(lakeside[1].p,x,z)?.32:.044;
function flat(b,p,y,color,mat){
 for(const ids of triangulate(p))b.face(ids.map(i=>[p[i][0],y,p[i][1]]),color,mat,[0,1,0]);
}
function strip(b,a,c,width,y,color,mat){
 const d=norm([c[0]-a[0],c[1]-a[1]]),x=-d[1]*width/2,z=d[0]*width/2;
 flat(b,[[a[0]+x,a[1]+z],[c[0]+x,c[1]+z],[c[0]-x,c[1]-z],[a[0]-x,a[1]-z]],y,color,mat);
}
