// Offline irradiance shares the existing scan array. Layer zero is the uncharted sentinel.
const lakeLightEnabled=new URLSearchParams(location.search).get('lakeLight')!=='0';
let lakeFirstLayer=-1;
let canopyTransmission=null;

function attachLakeUV(mesh,bytes){
  const vertices=mesh.sourceVertices;
  const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let hash=2166136261;
  for(let i=0;i<vertices.length;i+=10){
    for(const component of [0,1,2,9]){
      hash=Math.imul(hash^Math.trunc(vertices[i+component]*1000),16777619);
    }
  }
  if(bytes.length!==4+mesh.count*6||header.getUint32(0,true)!==(hash>>>0)){
    console.warn('Lake geometry changed. Rebuild the lightmaps before using this mesh.');
    return false;
  }
  const buffer=gl.createBuffer();
  gl.bindVertexArray(mesh.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,bytes.subarray(4),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(6);
  gl.vertexAttribPointer(6,3,gl.UNSIGNED_SHORT,false,6,0);
  gl.bindVertexArray(null);
  return true;
}

async function prepareLakeLight(){
  // The optional runtime compiler replaces source VAOs with its own charts.
  if(!lakeLightEnabled||bakedWorldEnabled)return;
  const [shore,quay,trees]=await Promise.all([
    unpack("assets/lake/shore.deflate",Uint8Array),
    unpack("assets/lake/quay.deflate",Uint8Array),
    unpack("assets/lake/canopy.deflate",Uint8Array)
  ]);
  const shoreReady=attachLakeUV(shoreWorld,shore);
  const quayReady=attachLakeUV(quayMeshes[1],quay);
  if(!shoreReady&&!quayReady)return;
  lakeFirstLayer=assetPack.scans.length;
  assetPack.scans.push(...lakePages,"assets/lake/water0.png","assets/lake/water1.png");
  if(shoreReady&&trees.length===landscapePlacements().length/8+TREE_LOCATIONS.length){
    canopyTransmission=trees;
    const offset=trees.length-TREE_LOCATIONS.length;
    TREE_LOCATIONS.forEach((tree,i)=>{tree[5]*=trees[offset+i]/255;});
  }
}
