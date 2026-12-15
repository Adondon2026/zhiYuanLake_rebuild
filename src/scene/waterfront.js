let dockLayer;
const bridgeRailGroups=[],bridgePostPositions=[],bridgeMouldings=[];
let roundBalusterMesh,roundBalusterBuffer;
function buildWaterfront(mesh,modules){

 function face(points,color,mat=6){
   mesh.face(points.slice().reverse(),color,mat===12?25:mat===13?26:mat===6?11:mat===14?31:mat);
 }
 function block(p,base,top,color,side,mat=6){
   const ring=h=>p.map(([x,z])=>[x,h,z]);
   if(signed(p)<0)p=p.slice().reverse();
   const upper=ring(top),lower=ring(base);
   for(let i=0;i<p.length;i++){let j=(i+1)%p.length;face([lower[i],lower[j],upper[j],upper[i]],side,mat);}
   face(upper,color,mat);
 }
 function beam(a,b,width,base,top,color,side=color){
   let dx=b[0]-a[0],dz=b[1]-a[1],scale=width/(2*Math.hypot(dx,dz)),x=-dz*scale,z=dx*scale;
   block([[a[0]+x,a[1]+z],[a[0]-x,a[1]-z],[b[0]-x,b[1]-z],[b[0]+x,b[1]+z]],base,top,color,side);
 }
 const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

 // The two interchangeable meshes share a fixed local origin.
 const commonShore=mesh;
 mesh=builder();
 for(let i=0;i<35;i++){
   const a=-13+i,b=a+1;
   const lip=u=>dockWorld(u,dockLip(u)+.01);
   const back=u=>dockWorld(u,lowerEdge(u)-.415);
   block([back(a),back(b),lip(b),lip(a)],-.04,dockPavingHeight,'c9c8bf','918e87',47);
 }
 for(let u=-10;u<=21;u+=2){
   if(Math.abs(u)<4.2)continue;
   const [x,z]=dockWorld(u,dockLip(u)-.37);
   mesh.cyl(x,dockPavingHeight,z,.182,.078,'898880',36,12);
   mesh.blob(x,dockPavingHeight+.252,z,.215,.426,'bdbbb3',36);
 }
 const originalDock=mesh;
 mesh=builder();
 buildMeasuredQuay(mesh);
 const measuredDock=mesh,tiersStart=mesh.vertexCount();
 mesh=commonShore;
 const fixedMesh=mesh;mesh=modules;
 buildPontoons(mesh);
 mesh=fixedMesh;
 for(const side of [-1,1]){
   for(let j=0;j<6;j++){
     const [x,z]=dockWorld(side*(1.25+j*.5),6.29);
     mesh.cyl(x,dockTop-.002,z,.063,.014,j%2?'c3574c':'d9cfb9',46,16,.056);
   }
   for(let j=0;j<5;j++){
     const [x,z]=dockWorld(side*3.75,.75+j);
     mesh.cyl(x,dockTop-.002,z,.055,.014,j%2?'be5d56':'d8d4c7',46,16,.049);
   }
 }
 // The deck is gently crowned, while the intrados carries the main arch.
 for(const [bridgeIndex,{p}] of bridgeDecks.entries()){
   const [a,b,c,d]=p;
   const point=(t,q,y)=>{const [x,z]=lerp(lerp(a,d,t),lerp(b,c,t),q);return [x,y,z];};
   const span=Math.hypot(...sub(lerp(a,b,.5),lerp(d,c,.5)));
   const width=(Math.hypot(...sub(a,b))+Math.hypot(...sub(d,c)))*.5;
   const joints=[0,1,...bridgeSpans.flatMap(([l,r])=>Array.from({length:29},(_,i)=>l+(r-l)*i/28))].sort((x,y)=>x-y);
   for(let i=1;i<joints.length;i++){
     const l=joints[i-1],r=joints[i],mid=(l+r)/2;
     const open=bridgeSpans.some(([from,to])=>mid>from&&mid<to);
     const y=bridgeTop(l),z=bridgeTop(r),h=open?bridgeClearance(l):-.10,k=open?bridgeClearance(r):-.10;
     const p0=point(l,0,y),p1=point(l,1,y),p2=point(r,1,z),p3=point(r,0,z);
     mesh.texturedTriangle(p0,p2,p1,[[l*span,0,bridgeIndex],[r*span,width,bridgeIndex],[l*span,width,bridgeIndex]],31);
     mesh.texturedTriangle(p0,p3,p2,[[l*span,0,bridgeIndex],[r*span,0,bridgeIndex],[r*span,width,bridgeIndex]],31);
     for(const q of [0,1]){
       const side=[point(l,q,h),point(r,q,k),point(r,q,z),point(l,q,y)];
       face(q===0?side.reverse():side,'a7a598',28);
       if(open){
         const out=q===0?-.014:1.014;
         const rim=[point(l,out,h),point(r,out,k),point(r,out,Math.min(z,k+.27)),point(l,out,Math.min(y,h+.27))];
         face(q===0?rim.reverse():rim,'c8c3b6',29);
         // Turn the edge into the soffit so the voussoir facing has a real thickness.
         const returnFace=[point(l,q,h),point(r,q,k),point(r,out,k),point(l,out,h)];
         face(q===0?returnFace.reverse():returnFace,'9f9c93',36);
       }
     }
     const a=point(l,1,h),b=point(l,0,h),c=point(r,0,k),d=point(r,1,k);
     const tile=6+bridgeIndex;
     mesh.texturedTriangle(a,c,b,[[l,1,tile],[r,0,tile],[l,0,tile]],32);
     mesh.texturedTriangle(a,d,c,[[l,1,tile],[r,1,tile],[r,0,tile]],32);
   }
   // The scanned deck continues over four short landings into the bank paths.
   for(const atEnd of [false,true]){
     const edge=Number(atEnd),direction=atEnd?1:-1,levels=[];
     for(let i=0;i<=5;i++){
       const t=edge+direction*bridgeApproach*i/5,w=approachInset(t),y=bridgeTop(t);
       levels.push([t,w,y]);
     }
     if(!atEnd)levels.reverse();
     for(let i=1;i<levels.length;i++){
       const [l,a,y]=levels[i-1],[r,b,z]=levels[i];
       const p0=point(l,a,y),p1=point(l,1-a,y),p2=point(r,1-b,z),p3=point(r,b,z);
       mesh.texturedTriangle(p0,p2,p1,[[l*span,a*width,bridgeIndex],[r*span,(1-b)*width,bridgeIndex],[l*span,(1-a)*width,bridgeIndex]],31);
       mesh.texturedTriangle(p0,p3,p2,[[l*span,a*width,bridgeIndex],[r*span,b*width,bridgeIndex],[r*span,(1-b)*width,bridgeIndex]],31);
       face([[p0[0],.04,p0[2]],[p3[0],.04,p3[2]],p3,p0].reverse(),'a7a598',28);
       face([[p1[0],.04,p1[2]],[p2[0],.04,p2[2]],p2,p1],'a7a598',28);
     }
     const [t,w,y]=levels[atEnd?levels.length-1:0];
     const endWall=[point(t,w,.04),point(t,1-w,.04),point(t,1-w,y),point(t,w,y)];
     face(atEnd?endWall.reverse():endWall,'a7a598',28);
   }
   function section(t,center,profile){
     return profile.map(([offset,height])=>point(t,center+offset/width,bridgeTop(t)+height));
   }
   function railingStrip(center,profile,tones){
     bridgeMouldings.push({first:mesh.vertexCount(),sides:profile.length,joints});
     for(let i=1;i<joints.length;i++){
       const a=section(joints[i-1],center,profile),b=section(joints[i],center,profile);
       for(let j=0;j<profile.length;j++){
         const k=(j+1)%profile.length;
         face([a[j],b[j],b[k],a[k]],tones[j%tones.length],41);
       }
     }
     face(section(0,center,profile),'aca89e',41);
     face(section(1,center,profile).reverse(),'aca89e',41);
   }
   // Profile runs counterclockwise in the cross-section. The differing tones
   // carry the fine mouldings into the distance without a separate shadow pass.
   const curb=[[-.31,-.23],[.31,-.23],[.31,.055],[.23,.055],[.19,.121],[-.19,.121],[-.23,.055],[-.31,.055]];
   const cap=[[-.112,.802],[.112,.802],[.112,.823],[.136,.829],[.15,.855],[.15,.894],
       [.136,.916],[.109,.925],[-.109,.925],[-.136,.916],[-.15,.894],[-.15,.855],[-.136,.829],[-.112,.823]];
   // SJTU April 2024 bridge photograph. Widths of square posts are diagonals.
   const pillar=[[-.08,.53],[.108,.53],[.136,.47],[.155,.47],[.17,.425],
      [.895,.425],[.923,.49],[.951,.49],[.966,.585],[.996,.585],[1.013,.50],[1.045,.16]];
   const baluster=[[.111,.166],[.185,.166],[.209,.129],[.302,.199],[.359,.181],
                   [.470,.128],[.702,.107],[.731,.149],[.754,.164],[.820,.164]];
   const postAngle=Math.atan2(d[1]-a[1],d[0]-a[0])+Math.PI/4;
   function turnedPiece(t,q,profile,sides,hex,rotation){
     const [x,,z]=point(t,q,0),y=bridgeTop(t),albedo=color(hex),round=sides!==4;
     const directions=Array.from({length:sides},(_,j)=>{
       const angle=rotation+2*Math.PI*j/sides;
       return [Math.cos(angle),Math.sin(angle)];
     });
     const rings=profile.map(([h,diameter],i)=>{
       const below=profile[Math.max(0,i-1)],above=profile[Math.min(profile.length-1,i+1)];
       const slope=.5*(above[1]-below[1])/(above[0]-below[0]);
       return directions.map(([dx,dz])=>{
         const radius=diameter*.5;
         return {p:[x+radius*dx,y+h,z+radius*dz],n:norm([dx,-slope,dz])};
       });
     });
     for(let i=1;i<rings.length;i++)for(let j=0;j<sides;j++){
       const k=(j+1)%sides,a=rings[i-1],b=rings[i];
       if(round){
         for(const tri of [[a[j],b[k],a[k]],[a[j],b[j],b[k]]]){
           mesh.smoothTriangle(tri.map(v=>v.p),tri.map(v=>v.n),albedo,40);
         }
       }else face([a[j].p,a[k].p,b[k].p,b[j].p],hex,41);
     }
     if(!round)face(rings.at(-1).map(v=>v.p),hex,41);
   }
   const bays=Math.round(span/3.30);
   for(const q of [.016,.984]){
     railingStrip(q,curb,['9c988d','b1ada1','c3c0b7','aaa79d','c4c1b7','b6b2a6','c4c0b6','a9a69d']);
     railingStrip(q,cap,['8c7e78','a99890','8d8079','b5a39a','c4b4ac','cdbeb4','d4c5ba','d8cac0','d4c5ba','cdbeb4','c4b4ac','b5a39a','8d8079','a99890']);
     for(let i=0;i<=bays;i++)turnedPiece(i/bays,q,pillar,4,'c8b8af',postAngle);
   }
   for(let i=0;i<bays;i+=4){
     const end=Math.min(i+4,bays),detail=builder(),distant=builder(),edges=[];
     for(const q of [.016,.984]){
       const first=detail.vertexCount(),positionFirst=bridgePostPositions.length/3;
       for(let bay=i;bay<end;bay++){
         const left=bay/bays,right=(bay+1)/bays;
         mesh=detail;
         for(let j=1;j<=11;j++){
           const t=(bay+j/12)/bays;
           turnedPiece(t,q,baluster,5,'c0afa6',0);
           bridgePostPositions.push(...point(t,q,bridgeTop(t)));
         }
         const l0=point(left,q,bridgeTop(left)+.120),l1=point(left,q,bridgeTop(left)+.807);
         const r0=point(right,q,bridgeTop(right)+.120),r1=point(right,q,bridgeTop(right)+.807);
         distant.texturedTriangle(l0,l1,r1,[[.5,0,0],[.5,1,0],[12.5,1,0]],38);
         distant.texturedTriangle(l0,r1,r0,[[.5,0,0],[12.5,1,0],[12.5,0,0]],38);
       }
       const start=point(i/bays,q,bridgeTop(i/bays)+.49);
       const axis=sub(point(end/bays,q,bridgeTop(end/bays)+.49),start);
       edges.push({start,axis,axisSquared:dot(axis,axis),close:false,positionFirst,
          instances:bridgePostPositions.length/3-positionFirst,first,count:detail.vertexCount()-first});
     }
     bridgeRailGroups.push({center:point((i+end)/(2*bays),.5,bridgeTop((i+end)/(2*bays))+.5),
       detail:detail.finish(),distant:distant.finish(),edges,near:false});
     mesh=fixedMesh;
   }
 }
 
 // Split the banks at bridge abutments so steps never cross the channels.
 const east=eastWater,west=westWater;
 for(const [lake,line,tiers] of [[west,westShore,1],[west,west.slice(westShore.length),3],[east,east.slice(0,7),3],[east,eastShore,1]]){
   const sign=Math.sign(signed(lake));
   function normal(a,b){const d=norm([b[0]-a[0],b[1]-a[1]]);return [d[1]*sign,-d[0]*sign];}
   const offsets=line.map((p,i)=>{
     let a=normal(line[Math.max(0,i-1)],line[i||1]),b=normal(line[Math.min(i,line.length-2)],line[Math.min(i+1,line.length-1)]);
     let m=norm([a[0]+b[0],a[1]+b[1]]),k=1/Math.max(.58,m[0]*b[0]+m[1]*b[1]);return m.map(v=>v*k);
   });
   const chain=[0];
   for(let i=1;i<line.length;i++)chain.push(chain[i-1]+Math.hypot(...sub(line[i],line[i-1])));
   const edge=(i,d)=>line[i].map((v,j)=>v+d*offsets[i][j]);
   for(let i=1;i<line.length;i++)for(let t=0;t<tiers;t++){
      const inner=t*.64-.20,outer=inner+(tiers===1?1.0:.64);
      const start=dockLocal(...line[i-1]),end=dockLocal(...line[i]),du=end[0]-start[0];
      let cuts=[0,1];
      if(Math.abs(du)>.001)for(const u of [-13,22]){const f=(u-start[0])/du;if(f>0&&f<1)cuts.push(f);}
      cuts.sort((a,b)=>a-b);
      for(let k=1;k<cuts.length;k++){const lo=cuts[k-1],hi=cuts[k],m=lerp(start,end,(lo+hi)/2);
        if(m[0]>-13&&m[0]<22&&Math.abs(m[1])<6)continue;
        const at=(f,o)=>lerp(edge(i-1,o),edge(i,o),f);
        mesh=originalDock;
        block([at(lo,inner),at(hi,inner),at(hi,outer),at(lo,outer)],.005,.29+.16*t,t===0?'aea895':'c5bdaa','827e71');
        mesh=commonShore;
        stoneTier(measuredDock,at,lo,hi,inner,outer,t,chain[i-1],chain[i]-chain[i-1],sign);
      }
   }
 }
 quayMeshes[0]=originalDock.finish();
 quayMeshes[1]=measuredDock.finish(true,true,false,true);
 quayMeshes[1].tiersStart=tiersStart;
 // Place benches on the paved side of the planting island, tangent to the kerb.
 const island=lakeside[1].p;
 for(const i of [3,5,7,9,11]){
   let a=island[i],b=island[i+1],d=norm([b[0]-a[0],b[1]-a[1]]),m=lerp(a,b,.5),sg=Math.sign(signed(island)),n=[sg*d[1],-sg*d[0]];
   const at=(u,v)=>[m[0]+d[0]*u+n[0]*(1.15+v),m[1]+d[1]*u+n[1]*(1.15+v)];
   for(const x of [-.72,.72])beam(at(x,-.20),at(x,.20),.15,.30,.74,'59594e');
   for(let j=0;j<4;j++)beam(at(-1.12,-.21+j*.14),at(1.12,-.21+j*.14),.12,.72,.81,'987653','705841');
   for(const x of [-.82,.82])beam(at(x,-.20),at(x,-.25),.09,.79,1.14,'58584d');
   beam(at(-1.12,-.25),at(1.12,-.25),.08,1.01,1.20,'977756');
 }
 for(const o of lakeside.filter(o=>o.y===.38)){
   const p=o.p;block(p,.22,.37,'666556','908875');
 }
}

function buildPontoons(mesh,distant=false){
 // Blender uses local X along the quay, Y inland and Z up.
 const rotate=([x,y,z])=>[x*dockCos+y*dockSin,z,x*dockSin-y*dockCos];
 for(let j=0;j<13;j++)for(let i=0;i<16;i++){
   const u=-4+(i+.5)*dockPitch,v=(j+.5)*dockPitch;
   if(!onFloat(u,v))continue;
   const [x,z]=dockWorld(u,v);
   const tint=.89+.18*((i*73+j*41+i*j*17)%29)/28;
   if(distant){
     // One top and a bevel on every half-metre module. The shader still
     // reads the original tread, relief, weathering and wetness textures.
     const ring=(r,h)=>{
       const c=r*.735;
       return [[-c,-r],[c,-r],[r,-c],[r,c],[c,r],[-c,r],[-r,c],[-r,-c]]
         .map(([a,b])=>add([x,dockTop+h,z],rotate([a,b,0])));
     };
     // Retain the mould seam on exposed faces. At water level its narrow
     // highlight remains visible long after the underside has disappeared.
     const top=ring(.224,0),rim=ring(.245,-.063);
     const waist=ring(.23912,-.203),lip=ring(.245,-.222),low=ring(.239,-.565);
     const shade=[tint,tint,tint];
     mesh.face(top,shade,25,[0,1,0]);
     for(let k=0;k<8;k++){
       const l=(k+1)%8;
       const outward=norm(sub(add(rim[k],rim[l]),[2*x,2*(dockTop-.063),2*z]));
       mesh.face([rim[k],rim[l],top[l],top[k]],shade,26,norm(add(outward,[0,.59,0])));
       // Corner facets close the gaps in the outside silhouette. Leave the
       // U-shaped berth open and keep its inner walls at all water levels.
       const nx=[0,1,1,1,0,-1,-1,-1][k],ny=[-1,-1,0,1,1,1,0,-1][k];
       if(!onFloat(u+nx*dockPitch,v-ny*dockPitch)){
         mesh.face([low[k],low[l],lip[l],lip[k]],shade,26,outward);
         mesh.face([lip[k],lip[l],waist[l],waist[k]],shade,26,norm(add(outward,[0,.31,0])));
         mesh.face([waist[k],waist[l],rim[l],rim[k]],shade,26,norm(add(outward,[0,-.04,0])));
       }
     }
     continue;
   }
   const interior=[[1,0],[-1,0],[0,1],[0,-1]].every(
     ([du,dv])=>onFloat(u+du*dockPitch,v+dv*dockPitch));
   for(const [a,b,c,n] of dockShell){
     if(interior&&Math.max(a[2],b[2],c[2])<=.477)continue;
     // Adjacent bodies conceal lower side panels below the mould shoulder.
     if(Math.max(a[2],b[2],c[2])<=.455&&Math.max(Math.abs(n[0]),Math.abs(n[1]))>.96){
       if(onFloat(u+n[0]*dockPitch,v-n[1]*dockPitch))continue;
     }
     const vertices=[a,b,c].map(point=>add([x,dockTop-.54,z],rotate(point)));
     mesh.face(vertices,[tint,tint,tint],n[2]>.7?25:26,rotate(n));
   }
 }
 // Low circular connecting pins at shared pontoon corners.
 for(let j=1;j<13;j++)for(let i=1;i<16;i++){
    const u=-4+i*dockPitch,v=j*dockPitch;
    if(![-.2,.2].every(dx=>[-.2,.2].every(dz=>onFloat(u+dx,v+dz))))continue;
    const [x,z]=dockWorld(u,v);
    if(distant){
      mesh.cyl(x,dockTop-.06,z,.059,.062,'377da3',46,6,.053);
      mesh.face(Array.from({length:6},(_,k)=>[x+.029*Math.cos(k*Math.PI/3),
        dockTop+.007,z-.029*Math.sin(k*Math.PI/3)]),'4a95b4',46,[0,1,0]);
      continue;
    }
    mesh.cyl(x,dockTop-.063,z,.059,.065,'377da3',46,10,.053);
    mesh.cyl(x,dockTop+.002,z,.032,.005,'4a95b4',46,8,.021);
 }
}
