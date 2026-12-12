async function loadSatellite(){
 const radius=6378137,lat=31.02856*Math.PI/180,lon=121.439255*Math.PI/180,k=Math.cos(lat);
 const x0=radius*lon,z0=radius*Math.log(Math.tan(Math.PI/4+lat/2)),world=Math.PI*radius;
 const left=x0-775/k,top=z0+380/k,width=1550/k,height=760/k;
 const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=1004;
 const ctx=canvas.getContext('2d');
 function apply(){
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,satellite);
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.generateMipmap(gl.TEXTURE_2D);
 }
 async function tilesAt(level){
   const tile=2*world/2**level;
   const jobs=[];
   for(let x=Math.floor((left+world)/tile);x<=Math.floor((left+width+world)/tile);x++){
     for(let y=Math.floor((world-top)/tile);y<=Math.floor((world-top+height)/tile);y++){
       jobs.push(new Promise(resolve=>{
         const im=new Image();
         const done=value=>{clearTimeout(timer);im.onload=im.onerror=null;resolve(value);};
         const timer=setTimeout(()=>done(null),level===14?7000:5500);
         im.crossOrigin='anonymous';im.onerror=()=>done(null);im.onload=()=>done({im,x,y});
         im.src='https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'+level+'/'+y+'/'+x;
       }));
     }
   }
   let count=0;
   for(const result of await Promise.all(jobs)){
      if(!result)continue;
      const {im,x,y}=result;
      ctx.drawImage(im,(x*tile-world-left)/width*canvas.width,(top-world+y*tile)/height*canvas.height,
          tile/width*canvas.width+.45,tile/height*canvas.height+.45);
      count++;
   }
   if(count){apply();setMapSatellite(canvas);resetExposure();}
   return {count,total:jobs.length};
 }
 const distant=await tilesAt(14);
 const overview=await tilesAt(16);
 const detail=await tilesAt(18);
 if(distant.count||overview.count||detail.count){
   $('status').textContent=detail.count===detail.total?'湖区局部建模 · 外围卫星影像':
      (overview.count===overview.total||distant.count===distant.total)?'外围卫星影像 · 局部使用低分辨率':
      '外围卫星影像 · 部分瓦片不可用';
 }
 return distant.count+overview.count+detail.count;
}
