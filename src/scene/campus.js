async function uploadCampus(){
 const image=await textureImage(campusImage);
 const texture=gl.createTexture();
 gl.activeTexture(gl.TEXTURE15);gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
}
function makeCampus(b){
 for(const [id,o] of campus.entries()){
   const p=signed(o.p)<0?o.p.slice().reverse():o.p;
   const roof=p.map(([x,z])=>[x,o.h,z]);
   const base=o.family==='electric'?0:o.family==='gallery'?2:o.family==='admin'?1:3;
   for(const indices of triangulate(p)){
     const points=indices.slice().reverse().map(i=>roof[i]);
     b.texturedTriangle(...points,points.map(([x,y,z])=>[x/19,z/19,4+id%2]),30);
   }
   for(let i=0;i<p.length;i++){
     const a=p[i],c=p[(i+1)%p.length];
     const span=Math.hypot(c[0]-a[0],c[1]-a[1]);
     const tile=o.family==='mech'&&span<10?1:base;
     const [x,z]=a,[xx,zz]=c;
     if(span>2.4&&id!==0){
       const outward=norm([zz-z,0,x-xx]);
       const lip=(point,h,offset)=>add([point[0],h,point[1]],mul(outward,offset));
       function band(y,h,depth,color){
         const top=[lip(a,y+h,0),lip(c,y+h,0),lip(c,y+h,depth),lip(a,y+h,depth)];
         b.face(top,color,36,[0,1,0]);
         b.face([lip(a,y,depth),lip(c,y,depth),top[2],top[3]],color,36,outward);
       }
       band(o.h-.28,.48,.31,'b3aea1');
       if(base===2||span>18)for(let j=1;j<Math.round(o.h/3.5);j++)
          band(o.h*j/Math.round(o.h/3.5)-.12,.18,.21,'b9b4a8');
     }
     const u0=(id*7+i*19)%7*.25,u=u0+Math.max(.25,Math.round(span/3.35)*.25),v=Math.round(o.h/3.5)*.25;
     const p0=[x,.04,z],p1=[xx,.04,zz],p2=roof[(i+1)%p.length],p3=roof[i];
     b.texturedTriangle(p0,p2,p1,[[u0,v,tile],[u,0,tile],[u,v,tile]],id===0?37:30);
     b.texturedTriangle(p0,p3,p2,[[u0,v,tile],[u0,0,tile],[u,0,tile]],id===0?37:30);
   }
 }

 // The clock tower occupies the west end of the surveyed administration block.
 const origin=[-360.1,-42.0],axis=[.936,-.353],normal=[.353,.936];
 const pt=(u,v,h)=>[origin[0]+axis[0]*u+normal[0]*v,h,origin[1]+axis[1]*u+normal[1]*v];
 function hip(u0,u1,v0,v1,y,peak,cut,tones){
   const e=[pt(u0,v0,y),pt(u1,v0,y),pt(u1,v1,y),pt(u0,v1,y)];
   const a=pt(u0+cut,(v0+v1)*.5,peak),c=pt(u1-cut,(v0+v1)*.5,peak);
   b.face([e[0],a,c,e[1]],tones[0],36);b.face([e[1],c,e[2]],tones[1],36);
   b.face([e[2],c,a,e[3]],tones[0],36);b.face([e[3],a,e[0]],tones[1],36);
 }
 function ring(radius,y){return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>pt(u*radius,v*radius,y));}
 function band(width,y,height,hex){
   const lower=ring(width,y),upper=ring(width,y+height);
   for(let i=0;i<4;i++){const j=(i+1)%4;b.face([lower[i],upper[i],upper[j],lower[j]],hex,36);}
 }
 hip(5.0,73.85,12.83,34.05,18.01,21.95,8,['875954','92645e']);
 hip(-8.70,20.39,-5.80,11.86,18.02,20.70,6.1,['875954','92645e']);
 band(4.45,12,22.28,'a26b61');
 band(4.63,29.0,.39,'bbab9b');
 band(4.65,33.36,.62,'b9a293');
 band(4.90,34.16,.55,'b5a299');
 hip(-5.1,5.1,-5.1,5.1,34.71,39.32,5.1,['8b5049','a86558']);
 // Clock faces, rims and hands are part of the static facade mesh.
 for(let face=0;face<4;face++){
    const h=31.38,r=1.18;
    const dial=(x,y,d)=>face===0?pt(x,-d,h+y):face===1?pt(d,x,h+y):face===2?pt(-x,d,h+y):pt(-d,-x,h+y);
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8,c=(j+1)*Math.PI/8,ax=Math.cos(a),ay=Math.sin(a),cx=Math.cos(c),cy=Math.sin(c);
      b.face([dial(0,0,4.48),dial(cx*r,cy*r,4.48),dial(ax*r,ay*r,4.48)],'e8dfc2',36);
      b.face([dial(ax*r,ay*r,4.50),dial(ax*1.29,ay*1.29,4.50),dial(cx*1.29,cy*1.29,4.50),dial(cx*r,cy*r,4.50)],'73594b',36);
    }
    b.face([dial(-.33,.37,4.53),dial(-.27,.42,4.53),dial(.57,-.34,4.53),dial(.51,-.39,4.53)],'503c31',36);
 }
}

