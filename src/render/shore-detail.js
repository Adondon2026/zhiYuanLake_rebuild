// Keep the source vertex arrays untouched for baking, shadows, collisions and close-ups.
// The tier stonework beyond the surveyed 35 m section carries its own UV charts.
// Draw that tail with its original VAO, including the baked lighting attribute.
let shoreDetail=null;
function tierWindow(source){
 const first=source.tiersStart,ranges=[];
 for(const r of source.ranges){
   const start=Math.max(first,r.first),count=r.first+r.count-start;
   if(count>0)ranges.push({first:start,count,lo:r.lo,hi:r.hi});
 }
 return {vao:source.vao,first,count:source.count-first,ranges,bounds:source.bounds};
}
function prepareShoreDetail(){
 if(new URLSearchParams(location.search).get('shoreLod')==='0')return;
 const quay=builder(),pontoons=builder();
 buildMeasuredQuay(quay,4,16);
 buildPontoons(pontoons,true);
 shoreDetail={runs:prepareShoreRuns(shoreWorld),quay:quay.finish(true),pontoon:pontoons.finish(true),tiers:tierWindow(quayMeshes[1])};
}
const shorePasses=[{},{}];
function projectedShoreDensity(eye,bounds,focal){
 let squared=0;
 for(let i=0;i<3;i++){
   const gap=Math.max(0,bounds.lo[i]-eye[i],eye[i]-bounds.hi[i]);
   squared+=gap*gap;
 }
 return focal/Math.sqrt(Math.max(.001,squared));
}
function selectShoreDetail(eye,mirror,height){
 const pass=shorePasses[Number(mirror)];
 if(!shoreDetail)return {quay:null,pontoon:floatMesh};
 const focal=height/(2*Math.tan((fov+(mirror?.095:0))*.5));
 // Conservative closest-point distance to each object. Separate hysteresis
 // for the two lenses prevents the mirror from changing the main view LOD.
 const quayPx=projectedShoreDensity(eye,shoreDetail.quay.bounds,focal);
 const pontoonPx=projectedShoreDensity(eye,floatMesh.bounds,focal);
 pass.focal=focal;
 // A 16-sided sphere of radius .215 m differs by 4.13 mm at its rim.
 // Retain the full profile above a projected error of about 0.8 px.
 pass.quay=quayPx<(pass.quay?195:163)?shoreDetail.quay:null;
 pass.tiers=shoreDetail.tiers;
 // Seen from the lake, the lid bevel is foreshortened. The shoulder,
 // waterline and connector centres still use the original elevations.
 const coarse=pass.pontoon===shoreDetail.pontoon;
 const elevation=Math.abs(eye[1]-dockTop-tideOffset)*pontoonPx/focal;
 const oblique=elevation<(coarse?.38:.30);
 const limit=oblique?(coarse?168:145):(coarse?90:74);
 pass.pontoon=pontoonPx<limit?shoreDetail.pontoon:floatMesh;
 return pass;
}

// Only the longitudinal sampling changes. Full and coarse spans reference
// the same source vertices, including stone tones and the uncut end caps.
function simplifyMoulding(joints,tolerance){
 const keep=[0];
 function split(a,b){
   let worst=tolerance,k=-1;
   const lo=joints[a],hi=joints[b],y=bridgeTop(lo),dy=bridgeTop(hi)-y;
   for(let i=a+1;i<b;i++){
     const predicted=y+dy*(joints[i]-lo)/(hi-lo);
     const error=Math.abs(bridgeTop(joints[i])-predicted);
     if(error>worst){worst=error;k=i;}
   }
   if(k!==-1){split(a,k);split(k,b);}
   else keep.push(b);
 }
 split(0,joints.length-1);
 return keep;
}
function prepareShoreRuns(mesh){
 const runs=[],indices=[],v=mesh.sourceVertices;
 function append(first,count){
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
   for(let i=first*10,end=(first+count)*10;i<end;i+=10)for(let j=0;j<3;j++){
     lo[j]=Math.min(lo[j],v[i+j]);hi[j]=Math.max(hi[j],v[i+j]);
   }
   lo[1]-=.2;hi[1]+=.2;
   const run={lo,hi,first,count};
   runs.push(run);
   return run;
 }
 let cursor=0;
 function plain(end){
   while(cursor<end){
     const n=Math.min(768,end-cursor);
     append(cursor,n);cursor+=n;
   }
 }
 for(const {first,sides,joints} of bridgeMouldings){
   plain(first);
   const stride=sides*6,count=(joints.length-1)*stride;
   const run=append(first,count);
   run.simplified=[false,false];
   run.offset=indices.length;
   const stations=simplifyMoulding(joints,.012);
   for(let k=1;k<stations.length;k++)for(let j=0;j<sides;j++){
      const a=first+stride*stations[k-1]+6*j,b=first+stride*(stations[k]-1)+6*j;
      // waterfront.face reverses each quad before emitting the two triangles.
      indices.push(a,b+1,b+2,a,b+2,a+5);
   }
   run.elements=indices.length-run.offset;
   cursor=first+count;
 }
 plain(mesh.count);
 gl.bindVertexArray(mesh.vao);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices),gl.STATIC_DRAW);
 gl.bindVertexArray(null);
 return runs;
}
function drawShoreRuns(p,planes,eye,mirror,focal){
 const pass=Number(mirror);
 v3(p,'shift',zero);gl.bindVertexArray(shoreWorld.vao);
 let start=0,count=0;
 for(const run of shoreDetail.runs){
   if(!rangeVisible(run,planes))continue;
   if(run.simplified){
     const px=projectedShoreDensity(eye,run,focal);
     run.simplified[pass]=px<(run.simplified[pass]?56:47);
     if(run.simplified[pass]){
       if(count)gl.drawArrays(gl.TRIANGLES,start,count);
       count=0;
       gl.drawElements(gl.TRIANGLES,run.elements,gl.UNSIGNED_INT,run.offset*4);
       continue;
     }
   }
   if(count&&start+count!==run.first){
     gl.drawArrays(gl.TRIANGLES,start,count);count=0;
   }
   if(!count)start=run.first;
   count+=run.count;
 }
 if(count)gl.drawArrays(gl.TRIANGLES,start,count);
}
