let bakedStonePixels,skyVisibilityPixels;
function bakeAmbient(){
 const width=400,height=260,x0=-208,z0=-142;
 const values=new Float32Array(width*height).fill(1);
 function stamp(x,z,rx,rz,strength){
   for(let j=Math.max(0,Math.floor(z-z0-3*rz));j<Math.min(height,Math.ceil(z-z0+3*rz));j++){
     for(let i=Math.max(0,Math.floor(x-x0-3*rx));i<Math.min(width,Math.ceil(x-x0+3*rx));i++){
       const dx=(i+x0+.5-x)/rx,dz=(j+z0+.5-z)/rz;
       values[j*width+i]*=1-strength*Math.exp(-.5*(dx*dx+dz*dz));
     }
   }
 }
 for(const [x,z,scale] of TREE_LOCATIONS){
   stamp(x,z,scale*1.68,scale*1.68,.22);
   stamp(x,z,.60*scale,.60*scale,.19);
 }
 for(const o of campus)for(let i=0;i<o.p.length;i++){
   const a=o.p[i],b=o.p[(i+1)%o.p.length],count=Math.max(1,Math.ceil(Math.hypot(...sub(a,b))/4));
   for(let j=0;j<count;j++){const p=add(a,mul(sub(b,a),j/count));stamp(p[0],p[1],2.25,2.25,.15);}
 }
 for(const [u0,u1,v0,v1] of deckRuns)for(let u=u0+.4;u<u1;u+=.9){
   const [x,z]=dockWorld(u,v0+.16);stamp(x,z,.79,.76,.20);
 }
 for(const lake of lakePolys.slice(0,2)){
   const bridgeEdge=lake===eastWater?6:westShore.length-1;
   for(let i=0;i<lake.length;i++){
     if(i===bridgeEdge)continue;
     const a=lake[i],b=lake[(i+1)%lake.length],m=Math.ceil(Math.hypot(...sub(a,b))/2);
     for(let j=0;j<m;j++){const p=add(a,mul(sub(b,a),j/m));stamp(p[0],p[1],.81,.81,.19);}
   }
 }
 const data=Uint8Array.from(values,x=>Math.round(clamp(x,.44,1)*255));
 const t=gl.createTexture();gl.activeTexture(gl.TEXTURE11);gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,1536,768,0,gl.RG,gl.UNSIGNED_BYTE,bakedStonePixels);
 const ao=new Uint8Array(data.length*2);
 for(let i=0;i<data.length;i++){
   ao[i*2]=data[i];
   ao[i*2+1]=skyVisibilityPixels[i];
 }
 gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,height,gl.RG,gl.UNSIGNED_BYTE,ao);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 return t;
}
function bakeDepth(sun,vp,width,height,near){
 return bakeMap(width,height,gl.NEAREST,[1,1,0,1],()=>{
   gl.useProgram(depthProgram);f1(depthProgram,'tideOffset',tideOffset);m4(depthProgram,'vp',vp);i1(depthProgram,'plantMaps',9);i1(depthProgram,'canopyAtlas',12);i1(depthProgram,'bankAtlas',14);
   drawShore(depthProgram);drawBridgeRails(depthProgram,zero,'shadow');
   if(near)meshDraw(depthProgram,floatMesh,zero);
   gl.useProgram(plantDepthProgram);m4(plantDepthProgram,'vp',vp);i1(plantDepthProgram,'plantMaps',9);i1(plantDepthProgram,'bankAtlas',14);
   i1(plantDepthProgram,'canopyAtlas',12);v3(plantDepthProgram,'eye',mul(sun,800));
   drawPlants(plantDepthProgram,false);
 },gl.RG8);
}
function bakeLake(ambient=bakeAmbient()){
 const blank=createMap(1,1,gl.LINEAR);
 chooseTrees([0,200,0]);
 bakedLighting=[referenceLight,v11Light].map(settings=>{
   const sun=photographicSun(settings.restored);
   const base=[-5,0,-12],focus=[-57,0,18];
   const wide=mm(ortho(-220,220,-170,170,1,450),look(add(base,mul(sun,215)),base));
   const close=mm(ortho(-136,136,-78,78,30,288),look(add(focus,mul(sun,160)),focus));
   const wideDepth=bakeDepth(sun,wide,1536,1536,false);
   const localDepth=settings.shadow?bakeDepth(sun,close,2560,1536,true):blank;
   const light={world:wide,ship:close,textures:[wideDepth,localDepth,ambient,blank,blank]};
   bindLighting(light);
    for(const directional of settings.restored?[false,true]:[false]){
      const bakeState={...light,settings,directional},textures=[];
      for(const side of [-1,1]){
        const eye=[-1,0,-side*162],target=[-1,0,0];
        const vp=mm(ortho(-181,181,-.6,19,.2,330),look(eye,target));
        textures.push(bakeMap(1024,128,gl.LINEAR_MIPMAP_LINEAR,[0,0,0,0],()=>{
          sceneUniforms(main,vp,eye,sun,[10000,0,10000],1,bakeState);drawShore(main);drawBridgeRails(main,eye,'reflection');
          sceneUniforms(vegetationProgram,vp,eye,sun,[10000,0,10000],1,bakeState);drawPlants(vegetationProgram,false);
        }));
      }
      if(directional)light.directionalShore=textures;
      else light.textures.splice(3,2,...textures);
    }
   return light;
 });
 // The old preset can use the local target for inspection only after selecting the restored preset.
 bakedLighting[0].textures[1]=bakedLighting[1].textures[1];
 gl.deleteTexture(blank);
 return bakedLighting[Number(lightingControls.restored)];
}
