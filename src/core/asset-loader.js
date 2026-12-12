async function unpack(encoded,Type){
    const bytes=encoded.startsWith('assets/')
      ? new Uint8Array(await fetch(encoded).then(response=>{if(!response.ok)throw Error(`Asset load failed: ${encoded} (${response.status})`);return response.arrayBuffer();}))
      : Uint8Array.from(atob(encoded),letter=>letter.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Type(await new Response(stream).arrayBuffer());
}
const textureImage=async src=>{
    if(Array.isArray(src)){
        const parts=await Promise.all(src.map(async path=>{const response=await fetch(path);if(!response.ok)throw Error(`Asset load failed: ${path}`);return response.arrayBuffer();}));
        const url=URL.createObjectURL(new Blob(parts,{type:'image/png'}));
        try{return await textureImage(url);}finally{URL.revokeObjectURL(url);}
    }
    return new Promise((resolve,reject)=>{
    const im=new Image();
    im.onload=()=>resolve(im);
    im.onerror=()=>reject(Error('内嵌资产图像加载失败'));
    im.src=src;
    });
};
async function uploadArray(unit,sources,size){
    const images=await Promise.all(sources.map(textureImage));
    gl.activeTexture(gl.TEXTURE0+unit);
    const out=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,out);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY,Math.log2(size)+1,gl.RGBA8,size,size,images.length);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    images.forEach((im,i)=>gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,size,size,1,gl.RGBA,gl.UNSIGNED_BYTE,im));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    const filter=gl.getExtension('EXT_texture_filter_anisotropic');
    if(filter)gl.texParameterf(gl.TEXTURE_2D_ARRAY,filter.TEXTURE_MAX_ANISOTROPY_EXT,2);
    return out;
}
async function uploadHDR(sources=assetPack.sky.faces,unit=10){
    const faces=await Promise.all(sources.map(textureImage));
    gl.activeTexture(gl.TEXTURE0+unit);
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,t);
    faces.forEach((image,i)=>gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+i,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,image));
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    return t;
}
// GGX-convolved levels in linear half-float RGB, with the direct sun separated.
