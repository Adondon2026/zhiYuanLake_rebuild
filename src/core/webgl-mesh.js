function program(v,f){let p=gl.createProgram();for(let [type,src]of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
const color=h=>h.match(/../g).map(x=>Math.pow(parseInt(x,16)/255,2.2));let seed=772;function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
function builder(){let v=[];
function smoothTriangle(points,normals,albedo,mat){
   for(const [i,p] of points.entries())v.push(...p,...normals[i],...albedo,mat);
}
function texturedTriangle(a,b,c,attributes,mat,n=norm(cross(sub(b,a),sub(c,a)))){
   for(const [i,p] of [a,b,c].entries())v.push(...p,...n,...attributes[i],mat);
}function tri(a,b,c,col,m,n){n=n||norm(cross(sub(b,a),sub(c,a)));for(let p of [a,b,c])v.push(...p,...n,...col,m)}function face(ps,h,m,n){let col=typeof h==='string'?color(h):h;for(let i=1;i<ps.length-1;i++)tri(ps[0],ps[i],ps[i+1],col,m,n)}function box(x,y,z,w,h,l,top,side=top,m=2){let a=[[x-w/2,y,z-l/2],[x+w/2,y,z-l/2],[x+w/2,y,z+l/2],[x-w/2,y,z+l/2]],b=a.map(p=>[p[0],y+h,p[2]]);for(let i=0;i<4;i++)face([a[i],b[i],b[(i+1)%4],a[(i+1)%4]],side,m);face(b.slice().reverse(),top,m,[0,1,0]);face(a,side,m,[0,-1,0])}function cyl(x,y,z,r,h,hex,m=6,s=12,rt=r){let a=[],b=[];for(let i=0;i<s;i++){let q=i*2*Math.PI/s;a.push([x+r*Math.cos(q),y,z+r*Math.sin(q)]);b.push([x+rt*Math.cos(q),y+h,z+rt*Math.sin(q)])}for(let i=0;i<s;i++)face([a[i],b[i],b[(i+1)%s],a[(i+1)%s]],hex,m);face(b.slice().reverse(),hex,m,[0,1,0])}function blob(x,y,z,r,h,hex,m=7){let rings=6,s=12;function pt(i,j){let a=i*Math.PI/rings,b=j*2*Math.PI/s;return[x+r*Math.sin(a)*Math.cos(b),y+h*.5*Math.cos(a),z+r*Math.sin(a)*Math.sin(b)]}for(let i=0;i<rings;i++)for(let j=0;j<s;j++){let ps=[pt(i,j),pt(i+1,j),pt(i+1,j+1),pt(i,j+1)];let n=norm(sub(ps.reduce((a,b)=>add(a,mul(b,.25)),[0,0,0]),[x,y,z]));face(ps,hex,m,n)}}function tree(x,y,z,w,h,angle){let pick=Math.abs(Math.floor(x*73+z*13))%4,layer=pick===0?9:13+pick,flip=Math.sin(x*19+z*7)>0;for(let j=0;j<2;j++){let a=angle+j*Math.PI/2,dx=Math.cos(a)*w/2,dz=Math.sin(a)*w/2;let ps=[[x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz]],uv=[[0,1],[1,1],[1,0],[0,0]];for(let k of [0,1,2,0,2,3])v.push(...ps[k],0,1,0,flip?1-uv[k][0]:uv[k][0],uv[k][1],layer,8);}}function finish(chunked=false,collidable=false,clipGeometry=false,compileSurface=false){if(collidable)registerCollisionTriangles(v);let vao=gl.createVertexArray();gl.bindVertexArray(vao);let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);for(let [i,n,off]of [[0,3,0],[1,3,3],[2,3,6],[3,1,9]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,40,off*4)}const mesh={vao,count:v.length/10};
 if(compileSurface)mesh.sourceVertices=new Float32Array(v);
 if(mesh.count){
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
   for(let k=0;k<v.length;k+=10)for(let a=0;a<3;a++){
     lo[a]=Math.min(lo[a],v[k+a]);hi[a]=Math.max(hi[a],v[k+a]);
   }
   // Covers the fixed production tide and round railing proxy tolerances.
   mesh.bounds={lo:lo.map(x=>x-.25),hi:hi.map(x=>x+.25)};
 }
 if(clipGeometry){
   mesh.clipTriangles=new Float32Array(mesh.count*3);
   for(let i=0;i<mesh.count;i++)for(let k=0;k<3;k++)mesh.clipTriangles[i*3+k]=v[i*10+k];
 }
 // Contiguous triangle ranges preserve original geometry and drawing order.
 // Only static shoreline meshes request bounds. No duplicate GPU geometry.
 if(chunked){
   mesh.ranges=[];
   const batch=1536;
   for(let first=0;first<mesh.count;first+=batch){
     const count=Math.min(batch,mesh.count-first),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
     for(let k=first*10;k<(first+count)*10;k+=10)for(let a=0;a<3;a++){
       lo[a]=Math.min(lo[a],v[k+a]);hi[a]=Math.max(hi[a],v[k+a]);
     }
     // Account for the permitted tide displacement of ramp vertices.
     lo[1]-=.2;hi[1]+=.2;
     mesh.ranges.push({first,count,lo,hi});
   }
 }
 return mesh}function bankCard(a,b,height,uvA,uvB,top,bottom,shade,capA=1,capB=1){
    const points=[a,b,[b[0],b[1]+height*capB,b[2]],[a[0],a[1]+height*capA,a[2]]];
    const uv=[[uvA,bottom],[uvB,bottom],[uvB,top],[uvA,top]];
    for(const i of [0,1,2,0,2,3])v.push(...points[i],0,1,0,...uv[i],shade,21);
}return{face,box,cyl,blob,tree,bankCard,finish,texturedTriangle,smoothTriangle,vertexCount:()=>v.length/10}}
const locs=new Map();const u=(p,n)=>{if(!locs.has(p))locs.set(p,new Map());const m=locs.get(p);if(!m.has(n))m.set(n,gl.getUniformLocation(p,n));return m.get(n)},m4=(p,n,v)=>gl.uniformMatrix4fv(u(p,n),false,v),v3=(p,n,v)=>gl.uniform3fv(u(p,n),v),f1=(p,n,v)=>gl.uniform1f(u(p,n),v),i1=(p,n,v)=>gl.uniform1i(u(p,n),v);
function meshDraw(p,mesh,shift){v3(p,'shift',shift);gl.bindVertexArray(mesh.vao);gl.drawArrays(gl.TRIANGLES,mesh.first||0,mesh.count)}

// Conservative AABB clip test in homogeneous coordinates. If any plane
// excludes the entire range, none of its triangles can contribute.
function clipPlanes(m){
 const rows=[0,1,2,3].map(i=>[m[i],m[i+4],m[i+8],m[i+12]]);
 return [0,1,2].flatMap(i=>[1,-1].map(s=>rows[3].map((x,j)=>x+s*rows[i][j])));
}
function rangeVisible(range,planes){
 for(const p of planes){
   const x=p[0]>=0?range.hi[0]:range.lo[0],
         y=p[1]>=0?range.hi[1]:range.lo[1],
         z=p[2]>=0?range.hi[2]:range.lo[2];
   if(p[0]*x+p[1]*y+p[2]*z+p[3]<-1e-5)return false;
 }
 return true;
}
function meshDrawVisible(p,mesh,shift,vp,extraPlanes=[]){
 if(!vp){meshDraw(p,mesh,shift);return;}
 const planes=clipPlanes(vp).concat(extraPlanes),runs=[];
 // All current culled meshes are static in world space (shift=zero).
 if(mesh.bounds&&!rangeVisible(mesh.bounds,planes))return;
 if(!mesh.ranges||mesh.ranges.length<2){meshDraw(p,mesh,shift);return;}
 let visible=0;
 for(const range of mesh.ranges){
   if(!rangeVisible(range,planes))continue;
   visible+=range.count;
   const prev=runs.at(-1);
   if(prev&&prev.first+prev.count===range.first)prev.count+=range.count;
   else runs.push({first:range.first,count:range.count});
 }
 // Avoid trading small vertex savings for a large number of JS/WebGL calls.
 if(visible>mesh.count*.75||runs.length>24){meshDraw(p,mesh,shift);return;}
 if(!visible)return;
 v3(p,'shift',shift);gl.bindVertexArray(mesh.vao);
 for(const run of runs)gl.drawArrays(gl.TRIANGLES,run.first,run.count);
}

// Conservative triangle/frustum rejection. A triangle that crosses a plane is
// retained even when all its vertices lie outside different planes.
function clipGeometryVisible(mesh,vp,yOffset=0){
 if(!mesh.clipTriangles)return true;
 const v=mesh.clipTriangles,planes=clipPlanes(vp);
 for(let i=0;i+8<v.length;i+=9){
  let rejected=false;
  for(const [a,b,c,d] of planes){
   const offset=d+b*yOffset;
   if(a*v[i]+b*v[i+1]+c*v[i+2]+offset<-.0001&&
      a*v[i+3]+b*v[i+4]+c*v[i+5]+offset<-.0001&&
      a*v[i+6]+b*v[i+7]+c*v[i+8]+offset<-.0001){rejected=true;break;}
  }
  if(!rejected)return true;
 }
 return false;
}
