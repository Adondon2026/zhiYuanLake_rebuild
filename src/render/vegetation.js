// The terrain and instance transform are static. Compute once per instance.
const instanceData=new WeakMap();
function packedInstance(row){
    let data=instanceData.get(row);
    if(!data){
        const [x,z,scale,turn,height,tint]=row;
        const y=terrainY(x,z);
        data={y,values:[x,y-.045,z,scale,Math.cos(turn),Math.sin(turn),height,tint]};
        instanceData.set(row,data);
    }
    return data;
}
function instances(locations,buffer=gl.createBuffer()){
    const data=new Float32Array(locations.length*8);
    locations.forEach((row,i)=>data.set(packedInstance(row).values,8*i));
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    return buffer;
}

async function loadPlant(name,instanceBuffer){
    const raw=assetPack.models[name];
    const [vertices,indices]=await Promise.all([unpack(raw.vertices,Float32Array),unpack(raw.indices,Uint16Array)]);
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    for(const [location,count,offset] of [[0,3,0],[1,3,12],[2,2,24]]){
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location,count,gl.FLOAT,false,32,offset);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuffer);
    for(let i=0;i<2;i++){
        gl.enableVertexAttribArray(4+i);
        gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,32,i*16);
        gl.vertexAttribDivisor(4+i,1);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    return {vao,count:indices.length};
}
let scans,plantAtlas,hdrTexture,vegetationProgram,depthProgram,plantDepthProgram,grassModel,treeModels,treeBuffers;
let grassCount=0,drawCalls=4,renderedTriangles=0,grassBuffer,grassGroups,grassKey=null;
let currentLOD=[[],[]],lodKey=null;
let photoLights;

function photographicSun(restored=lightingControls.restored){
    const photoSunYaw=(restored?160.914:212)*Math.PI/180;
    const altitude=restored?47.878*Math.PI/180:assetPack.sky.altitude;
    return [Math.sin(photoSunYaw)*Math.cos(altitude),Math.sin(altitude),Math.cos(photoSunYaw)*Math.cos(altitude)];
}
function plantUniforms(p){
    i1(p,'plantMaps',9);i1(p,'canopyAtlas',12);
    i1(p,'scanMaps',8);
    i1(p,'hdrSky',10);i1(p,'shipViews',13);i1(p,'bankAtlas',14);
    i1(p,'scannedAssets',1);
    f1(p,'hdrRotation',assetPack.sky.rotation);
    v3(p,'skyTint',assetPack.sky.tint);
}
async function prepareVegetation(){
    treeBuffers=[gl.createBuffer(),gl.createBuffer()];
    const groups=new Map();
    for(const row of grassLocations()){
        const key=Math.floor(row[0]/8)+','+Math.floor(row[1]/8);
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(row);
    }
    grassGroups=Array.from(groups.values(),rows=>{
        const center=rows.reduce((v,row)=>add(v,[row[0],terrainY(row[0],row[1]),row[1]]),[0,0,0]);
        return {rows,center:mul(center,1/rows.length)};
    });
    grassBuffer=gl.createBuffer();
    // Populate the cache during initialization, never on the first camera turn.
    for(const row of TREE_LOCATIONS)packedInstance(row);
    for(const group of grassGroups)for(const row of group.rows)packedInstance(row);
    const data=await Promise.all([loadPlant('grass',grassBuffer),
        ...[0,1].map(lod=>Promise.all([0,1,2].map(part=>loadPlant(`tree${part}_${lod}`,treeBuffers[lod]))))]);
    [grassModel,...treeModels]=data;
}
function chooseTrees(eye,forward,aspect=1,halfFov=.52){
    const levels=[[],[]],distant=[];
    const ids=[];
    const halfDiagonal=Math.atan(halfFov*Math.hypot(1,aspect));
    const limit=Math.cos(halfDiagonal);
    for(const [index,tree] of TREE_LOCATIONS.entries()){
        const relative=[tree[0]-eye[0],packedInstance(tree).y+tree[2]*2.0-eye[1],tree[1]-eye[2]];
        const distance=Math.hypot(...relative);
        if(forward&&dot(relative,forward)<distance*limit-6.3)continue;
        if(distance>320)continue;
        const projected=4.55*tree[2]*tree[4]*cv.height/(2*halfFov*Math.max(distance,.1));
        if(forward&&treeCards&&lightingControls.restored&&$('forestLOD').checked&&distance>60&&projected<(distantTrees.has(index)?59:48)){
            distant.push(tree);distantTrees.add(index);ids.push(index+2000);continue;
        }
        distantTrees.delete(index);
        const close=distance<27;
        levels[close?0:1].push(tree);
        ids.push(index+(close?1000:0));
    }
    const key=ids.join(',');
    if(key===lodKey)return;
    lodKey=key;
    currentLOD=levels;
    levels.forEach((trees,lod)=>instances(trees,treeBuffers[lod]));
    if(treeCards){instances(distant,treeCards.buffer);treeCards.count=distant.length;}
}
function chooseGrass(eye,forward,aspect,halfFov=.52){
    const limit=Math.cos(Math.atan(halfFov*Math.hypot(1,aspect)));
    const visible=[];
    for(const [index,group] of grassGroups.entries()){
        const relative=sub(group.center,eye);
        const distance=Math.hypot(...relative);
        if(distance<74&&dot(relative,forward)>distance*limit-7.)visible.push(index);
    }
    const key=visible.join(',');
    if(grassKey===key)return;
    grassKey=key;
    const rows=visible.flatMap(index=>grassGroups[index].rows);
    grassCount=rows.length;
    instances(rows,grassBuffer);
}
function plantDraw(p,model,material,count){
    if(count===0)return;
    f1(p,'plantMaterial',material);
    gl.bindVertexArray(model.vao);
    gl.drawElementsInstanced(gl.TRIANGLES,model.count,gl.UNSIGNED_SHORT,0,count);
    drawCalls++;
    renderedTriangles+=model.count*count/3;
}
function drawPlants(p,grass){
    for(let lod=0;lod<2;lod++){
        for(let part=0;part<3;part++)plantDraw(p,treeModels[lod][part],[17,19,18][part],currentLOD[lod].length);
    }
    if(grass)plantDraw(p,grassModel,20,grassCount);
}

function bindPhotoTextures(){
    gl.activeTexture(gl.TEXTURE8);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,scans);
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,plantAtlas);
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,hdrTexture);
}

// Reflected camera has independent culling and instance buffers; main LOD untouched.
let reflectionTreeBuffers=null,reflectionTreeKey=null,reflectionTreeCounts=[0,0];
function drawReflectionPlants(p,eye,forward,aspect,halfFov){
 if(!reflectionTreeBuffers)reflectionTreeBuffers=[gl.createBuffer(),gl.createBuffer()];
 const levels=[[],[]],ids=[],limit=Math.cos(Math.atan(halfFov*Math.hypot(1,aspect)));
 for(const [index,tree] of TREE_LOCATIONS.entries()){
   const r=[tree[0]-eye[0],packedInstance(tree).y+tree[2]*2-eye[1],tree[1]-eye[2]];
   const d=Math.hypot(...r),radius=Math.max(6.3,4.6*tree[2]);
   if(d>550+radius||dot(r,forward)<d*limit-radius)continue;
   const lod=d<27?0:1;levels[lod].push(tree);ids.push(index+':'+lod);
 }
 const key=ids.join(',');
 if(key!==reflectionTreeKey){
   levels.forEach((trees,lod)=>instances(trees,reflectionTreeBuffers[lod]));
   reflectionTreeCounts=levels.map(t=>t.length);reflectionTreeKey=key;
 }
 function bindInstances(model,buffer){
   gl.bindVertexArray(model.vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   for(let i=0;i<2;i++)gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,32,i*16);
 }
 for(let lod=0;lod<2;lod++)if(reflectionTreeCounts[lod]){
   for(let part=0;part<3;part++){
     const model=treeModels[lod][part];
     bindInstances(model,reflectionTreeBuffers[lod]);
     plantDraw(p,model,[17,19,18][part],reflectionTreeCounts[lod]);
     bindInstances(model,treeBuffers[lod]);
   }
 }
}
