const dockOrigin=[-117,-19.05], dockAngle=-.106, dockCos=Math.cos(dockAngle), dockSin=Math.sin(dockAngle);
function dockWorld(u,v){return [dockOrigin[0]+u*dockCos-v*dockSin,dockOrigin[1]+u*dockSin+v*dockCos];}
function dockLocal(x,z){const dx=x-dockOrigin[0],dz=z-dockOrigin[1];return [dx*dockCos+dz*dockSin,-dx*dockSin+dz*dockCos];}
// Local elevations in metres. The road is 4 cm below the walking surface.
const dockPavingHeight=.30,dockTop=dockPavingHeight,dockPitch=.50,waterLevel=.10;
function apronBack(u){
 // Intersect the cross-section with the south kerb of the campus road.
 const a=planPoint(lakeRoad[2]),b=planPoint(lakeRoad[3]),axis=norm(sub(b,a));
 const n=[-axis[1],axis[0]];
 return (3.31-dot(sub(dockWorld(u,0),a),n))/dot([-dockSin,dockCos],n);
}
let tideOffset=0,refined=true;
const deckRuns=[[-4,4,0,2.5],[-4,-1,2.5,6.5],[1,4,2.5,6.5]];
function onFloat(u,v){return deckRuns.some(([a,b,c,d])=>u>=a&&u<=b&&v>=c&&v<=d);}
function dockLip(u){return .0065*Math.max(0,Math.abs(u)-4)**2;}
// Keep the first step one centimetre below the plaza to avoid coplanar faces.
// Use running chainage so stone joints continue around bends.
function stoneTier(mesh,at,lo,hi,inner,outer,tier,dist,len,sign){
  const top=.29+.16*tier;
  function ring(f){
    return [[outer,.005],[outer,top-.007],[outer-.007,top],
            [inner+.014,top],[inner+.004,top-.004],[inner,top-.014],[inner,.005]]
      .map(([d,y])=>{
         const [x,z]=at(f,d);
         return {p:[x,y,z],uv:[dist+len*f,d-inner,tier]};
      });
  }
  const a=ring(lo),b=ring(hi);
  function emit(x,y,z){
    const pts=sign>0?[x,y,z]:[x,z,y];
    mesh.texturedTriangle(...pts.map(o=>o.p),pts.map(o=>o.uv),54);
  }
  for(let k=0;k+1<a.length;k++){
    emit(a[k],a[k+1],b[k+1]);emit(a[k],b[k+1],b[k]);
  }
  for(const [list,facing] of [[a,sign],[b,-sign]]){
    const pts=list.map(o=>o.p);
    mesh.face(facing>0?pts:pts.reverse(),'89867b',55);
  }
}

// 2026-11-29 Mid-360S, runs 143752 & 145327, 128 paired profiles.
// Sag and reach are medians in metres. The cap elevation is a scene datum,
// not an absolute height derived from either run's waterline.
const survey=Object.freeze({"sag": 0.3586, "oldSag": 0.22765, "reach": 0.2445, "faceDepth": 0.19, "soffitRise": 0.024, "capY": 0.54});
const quayMeshes=[],lightByBank=[];
const smooth01=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
function riseAt(u){return smooth01((u-4.35)/4.65);}
function lowerEdge(u){
  const v=dockLip(u)+.01;
  // Keep the surveyed span tied to the two ends of the original quay.
  const t=(dockWorld(u,v)[0]+108)/12;
  const span=t<0?smooth01((u-5)/4.03):t>1?smooth01((22-u)/1.25):1;
  return v-(survey.sag-survey.oldSag)*4*t*(1-t)*span;
}
function quayProfile(u){
  const wall=lowerEdge(u),lift=riseAt(u),slope=(lowerEdge(u+.004)-lowerEdge(u-.004))/.008;
  // Intersect the parallel offset curve with the same transverse station.
  const nose=wall+survey.reach*lift*Math.hypot(1,slope);
  const top=dockPavingHeight;
  return {wall,lift,nose,top};
}
function bankEdge(u){return refined?quayProfile(u).nose:dockLip(u)+.01;}
function behindQuay(u,v){return u>=-13&&u<=22&&v<bankEdge(u)+.115;}
// The plaza and promenade share a single plane and the same world-space
// slab grid. Neither the old rectangular apron nor its ramp sits on top.
let northWalk=null;
function buildPromenade(shore,o){
 const y=dockPavingHeight;
 const back=u=>dockWorld(u,apronBack(u)),front=u=>dockWorld(u,lowerEdge(u)-.415);
 const curb=(a,b)=>{
   const point=(p,h)=>[p[0],h,p[1]];
   shore.face([point(a,.005),point(a,y),point(b,y),point(b,.005)],'968e80',55);
 };
 // Coarse and fine wall sections meet the same stations every half metre.
 for(let i=0;i<70;i++){
   const a=-13+i*.5,b=a+.5;
   flat(shore,[back(a),back(b),front(b),front(a)],y,o.c,12);
 }
 const a=planPoint(lakeRoad[3]),axis=norm(sub(planPoint(lakeRoad[4]),a));
 const end=[o.p[1][0],a[1]+(3.31+(o.p[1][0]-a[0])*axis[1])/axis[0]];
 const bend=add(a,mul([-axis[1],axis[0]],3.31));
 const east=[back(22),bend,end,...o.p.slice(2,15),dockWorld(22,lowerEdge(22)),front(22)];
 northWalk=east;
 flat(shore,east,y,o.c,12);
 curb(front(-13),back(-13));
 curb(back(-13),back(22));curb(back(22),bend);curb(bend,end);
 groundEdge(front(-13),back(-13));groundEdge(back(-13),back(22));
 for(let i=1;i<east.length;i++)groundEdge(east[i-1],east[i]);
}
function drawShore(program,vp=null,extraPlanes=[],cullQuay=false){
   meshDrawVisible(program,shoreWorld,zero,vp,extraPlanes);
   if(cullQuay)meshDrawVisible(program,quayMeshes[Number(refined)],zero,vp,extraPlanes);
   else meshDraw(program,quayMeshes[Number(refined)],zero);
}
function buildMeasuredQuay(mesh,stride=1,steps=32){
  // Sections run from the back of the plaza, over the arris, down the cap,
  // under the soffit, and down the vertical wall to below minimum water.
  function ring(u){
    const {wall,nose,lift,top}=quayProfile(u),pts=[];
    const pt=(v,h,m)=>{
      const [x,z]=dockWorld(u,v);
      pts.push({pos:[x,h,z],uv:[u,v-wall,lift],m});
    };
    pt(wall-.415,top,49);
    pt(wall-.408,top,49);
    pt(wall-.400,top,49);
    const lipBase=top-(.125+(survey.faceDepth-.125)*lift);
    pt(nose-.014,top,49);
    pt(nose-.005,top,49);
    pt(nose,top-.012,49);
    pt(nose,lipBase+.008,49);
    pt(nose-.008*lift,lipBase,50);
    pt(wall,lipBase-survey.soffitRise*lift,51);
    pt(wall,.005,51);
    return pts;
  }
  function tri(a,b,c,m){
    if(Math.hypot(...cross(sub(b.pos,a.pos),sub(c.pos,a.pos)))<1e-10)return;
    mesh.texturedTriangle(a.pos,b.pos,c.pos,[a.uv,b.uv,c.uv],m);
  }
  let prev=ring(-13);
  for(let i=stride;i<=280;i+=stride){
    const curr=ring(-13+i/8);
    for(let j=0;j<curr.length-1;j++){
      const m=prev[j].m;
      tri(prev[j],prev[j+1],curr[j+1],m);
      tri(prev[j],curr[j+1],curr[j],m);
    }
    // Close the coping separately so its eastern end remains undercut.
    if(i===stride||i===280){
      const end=i===stride?prev:curr;
      const inset=end.slice(0,3).map(o=>o.pos);
      const foot=q=>[q[0],.005,q[2]];
      const seal=[...inset,foot(inset[2]),foot(inset[0])];
      mesh.face(i===stride?seal.reverse():seal,'969186',55);
      const [a,b,c,d,e,f,g,h]=end.slice(-8).map(o=>o.pos);
      const bottom=[a[0],.005,a[2]];
      const cap=pts=>mesh.face(i===stride?pts.reverse():pts,'969186',55);
      cap([a,g,h,bottom]);
      cap([a,b,c,d,e,f,g]);
    }
    prev=curr;
  }
  // Lathed granite balls replace the original low-poly placeholders.
  for(let u=-10;u<=21;u+=2){
    if(Math.abs(u)<4.2)continue;
    const {wall,top}=quayProfile(u);
    const [x,z]=dockWorld(u,wall-.605);
    const radius=.215,center=top+.252,rows=steps/2;
    mesh.cyl(x,top-.008,z,.190,.026,'727066',53,steps,.184);
    mesh.cyl(x,top+.018,z,.184,.043,'999488',53,steps,.182);
    mesh.cyl(x,top+.061,z,.182,.014,'aaa698',53,steps,.166);
    mesh.cyl(x,top+.075,z,.166,.009,'8b887d',53,steps,.164);
    const albedo=color('bdbbb3');
    const lat0=Math.asin((.084-.252)/radius);
    function ball(i,j){
      const lon=2*Math.PI*i/steps,lat=lat0+(Math.PI/2-lat0)*j/rows;
      const normal=[Math.cos(lon)*Math.cos(lat),Math.sin(lat),Math.sin(lon)*Math.cos(lat)];
      return {p:add([x,center,z],mul(normal,radius)),n:normal};
    }
    function patch(...verts){mesh.smoothTriangle(verts.map(o=>o.p),verts.map(o=>o.n),albedo,53);}
    for(let i=0;i<steps;i++)for(let j=0;j<rows;j++){
      const a=ball(i,j),b=ball(i,j+1),c=ball(i+1,j+1),d=ball(i+1,j);
      if(j<rows-1)patch(a,b,c);
      patch(a,c,d);
    }
  }
}


function firstView(mode){return mode==='walk'||mode==='boat';}
