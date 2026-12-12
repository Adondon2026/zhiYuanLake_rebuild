let specularProbe;
async function uploadSpecularProbe(){
    const values=await unpack(specularProbeData,Uint16Array);
    const texture=gl.createTexture();
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,texture);
    let offset=0;
    for(let level=0;level<8;level++){
      const side=128>>level,count=side*side*3;
      for(let face=0;face<6;face++){
        gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+face,level,gl.RGB16F,side,side,0,
           gl.RGB,gl.HALF_FLOAT,values.subarray(offset,offset+count));
        offset+=count;
      }
    }
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return texture;
}
