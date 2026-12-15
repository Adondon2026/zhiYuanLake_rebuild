async function init(){
 if(!gl)throw Error('需要支持 WebGL 2 的浏览器');
 prepareSolidPass();skyP=program(skyVS,skyFS);empty=gl.createVertexArray();
 vegetationProgram=program(plantVS,fs.replace('300 es\n','300 es\n#define PLANT_SHADER\n'));
 depthProgram=program(vs,depthFS);plantDepthProgram=program(plantVS,depthFS);
 [farGround,shoreWorld,floatMesh,water]=makeLake();prepareShoreDetail();prepareRoundBalusters();placeVegetation();prepareCollisionWorld();
 await uploadMaterials();await uploadCampus();
 // Red Brick 03, Poly Haven, CC0. https://polyhaven.com/a/red_brick_03
  assetPack.scans.push(assetPack.scans[0],"assets/main/3156-1.webp");
  registerPhotoMaterials();
  dockLayer=assetPack.scans.length;
  assetPack.scans.push("assets/dock/tread.png", "assets/dock/relief.png");
  await prepareLakeLight();
  scans=await uploadArray(8,assetPack.scans,512);await bakeGroundTransitions();plantAtlas=await uploadArray(9,assetPack.plants,512);hdrTexture=await uploadHDR();await uploadHDR(displaySkyFaces,11);specularProbe=await uploadSpecularProbe();
 gl.activeTexture(gl.TEXTURE12);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,await textureImage(assetPack.canopy));
 gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 await prepareVegetation();gl.enable(gl.DEPTH_TEST);bindPhotoTextures();bankProfile=await makeProfile();
 satellite=createMap(1,1,gl.LINEAR_MIPMAP_LINEAR);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,satellite);
 // Distinct sampler types must never share a texture unit, including optional V11 samplers.
 gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,satellite);
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,satellite);
 [bakedStonePixels,skyVisibilityPixels]=await Promise.all([
    unpack(bakedStoneLighting,Uint8Array),unpack(skyVisibilityData,Uint8Array)]);
 photoLights=bakeLake();bakedStonePixels=null;skyVisibilityPixels=null;bindLighting(photoLights);treeCards=prepareTreeCards();landscapeCards=await prepareLandscapeCards();
 await prepareBakedWorld();
 syncSettings();spawnPlayer();document.body.dataset.renderer='ready';updateHud();
 requestAnimationFrame(render);
 try{mapTiles=await loadSatellite();}catch{mapTiles=0;}
 if(!mapTiles){$('status').textContent='外围卫星图暂不可用';$('status').hidden=false;}
}
init().catch(e=>{document.body.dataset.renderer='error';$('startup').textContent=e.message;$('status').textContent=e.message;console.error(e);});
