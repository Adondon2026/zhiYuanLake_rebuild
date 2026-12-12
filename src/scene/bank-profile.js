const shorelineDepth="assets/bank-profile/2308-1.png";
async function makeProfile(){
 const width=512,data=new Uint8Array(width*4);
 for(let i=0;i<width;i++){
   const x=-182+362*(i+.5)/width,hits=[];
   for(const p of lakePolys.slice(0,2))for(let j=0;j<p.length;j++){
     const a=p[j],b=p[(j+1)%p.length];
     if((a[0]>x)!==(b[0]>x))hits.push(a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]));
   }
   const lo=hits.length?Math.min(...hits):-30,hi=hits.length?Math.max(...hits):60;
   data.set([Math.round((lo+140)/240*255),Math.round((hi+140)/240*255),0,255],i*4);
 }
 const image=await textureImage(shorelineDepth);
 const t=createMap(width,image.height+1,gl.LINEAR);
 gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
 gl.texSubImage2D(gl.TEXTURE_2D,0,0,1,gl.RGBA,gl.UNSIGNED_BYTE,image);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,t);
 return t;
}
