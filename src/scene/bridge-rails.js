function prepareRoundBalusters(){
 // A single smooth lathe mesh is instanced only on the railing beside the camera.
 // Heights relative to the deck. Low bulb, narrow neck and two turned collars.
 const profile=[[.111,.166],[.181,.166],[.19,.155],[.193,.129],[.207,.129],
    [.223,.146],[.262,.185],[.291,.198],[.316,.198],[.349,.187],[.401,.154],
    [.486,.126],[.584,.111],[.687,.107],[.702,.116],[.707,.142],[.718,.149],
    [.728,.142],[.736,.124],[.75,.124],[.756,.164],[.82,.164]];
 const sides=12,row=sides+1,vertices=[],indices=[];
 for(const [i,[height,diameter]] of profile.entries()){
   const before=profile[Math.max(0,i-1)],after=profile[Math.min(profile.length-1,i+1)];
   const tangent=.5*(after[1]-before[1])/(after[0]-before[0]);
   for(let j=0;j<=sides;j++){
     const angle=2*Math.PI*j/sides,x=Math.cos(angle),z=Math.sin(angle);
     vertices.push(x*diameter*.5,height,z*diameter*.5,...norm([x,-tangent,z]),j/sides*2.,height*3.1,0,43);
     if(i===profile.length-1||j===sides)continue;
     const a=i*row+j,b=a+1;
     indices.push(a,b+row,b,a,a+row,b+row);
   }
 }
 const vao=gl.createVertexArray(),positions=gl.createBuffer(),faces=gl.createBuffer();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,positions);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
 for(const [index,width,offset] of [[0,3,0],[1,3,12],[2,3,24],[3,1,36]]){
   gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,width,gl.FLOAT,false,40,offset);
 }
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
 roundBalusterMesh={vao,count:indices.length};
 roundBalusterBuffer=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,roundBalusterBuffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(bridgePostPositions),gl.STATIC_DRAW);
 gl.bindVertexArray(roundBalusterMesh.vao);
 gl.enableVertexAttribArray(4);gl.vertexAttribDivisor(4,1);
}
function drawBridgeRails(program,eye,pass='main',vp=null,extraPlanes=[]){
 const planes=vp?clipPlanes(vp).concat(extraPlanes):null;
 const useRound=pass==='main';
 for(const rail of bridgeRailGroups){
   // A group is retained if either the full rail or its analytic distant profile
   // might be visible. Bounds include .25 m padding for the close instanced lathe.
   if(planes&&rail.detail.bounds&&rail.distant.bounds&&
      !rangeVisible(rail.detail.bounds,planes)&&!rangeVisible(rail.distant.bounds,planes))continue;
   if(pass==='shadow'){
     meshDraw(program,rail.detail,zero);
     continue;
   }
   if(pass==='main')rail.near=Math.hypot(...sub(eye,rail.center))<(rail.near?19:17);
   if(pass!=='main'||!rail.near){
     meshDraw(program,rail.distant,zero);
     continue;
   }
   for(const edge of rail.edges){
     const relative=sub(eye,edge.start);
     const t=clamp(dot(relative,edge.axis)/edge.axisSquared,0,1);
     edge.close=useRound&&Math.hypot(...sub(relative,mul(edge.axis,t)))<(edge.close?5.4:4.5);
   }
   if(!rail.edges.some(edge=>edge.close)){
     meshDraw(program,rail.detail,zero);
     continue;
   }
   v3(program,'shift',zero);
   for(const edge of rail.edges){
     if(!edge.close){
       gl.bindVertexArray(rail.detail.vao);gl.drawArrays(gl.TRIANGLES,edge.first,edge.count);
       continue;
     }
     gl.bindVertexArray(roundBalusterMesh.vao);
     gl.bindBuffer(gl.ARRAY_BUFFER,roundBalusterBuffer);
     gl.vertexAttribPointer(4,3,gl.FLOAT,false,12,edge.positionFirst*12);
     gl.drawElementsInstanced(gl.TRIANGLES,roundBalusterMesh.count,gl.UNSIGNED_SHORT,0,edge.instances);
   }
 }
}
