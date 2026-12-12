const landscapeAtlasSource="assets/landscape-cards/2710-1.webp";
const vegetationCardVS=`#version 300 es
precision highp float;
layout(location=4) in vec4 placement;
layout(location=5) in vec4 style;
uniform mat4 vp;uniform vec3 eye;
out vec2 localUV;flat out vec4 cardInfo;flat out float elevationFade;
const vec2 corners[6]=vec2[6](vec2(-1,0),vec2(1,0),vec2(1,1),vec2(-1,0),vec2(1,1),vec2(-1,1));
void main(){
 vec2 a=corners[gl_VertexID];
 vec2 delta=eye.xz-placement.xz;
 vec2 along=normalize(vec2(delta.y,-delta.x)+vec2(.0001));
 float center=style.y==7.?.331:style.y==8.?.407:.5;
  float anchor=style.z<0.?1.-center:center;
  vec2 horizontal=placement.xz+along*((a.x*.5+.5-anchor)*placement.w);
 float altitude=max(0.,eye.y-placement.y);
  float tilt=smoothstep(.48,1.9,altitude/max(1.,length(delta)));
  horizontal-=normalize(delta+vec2(.001))*(a.y-.45)*style.x*tilt;
  vec3 p=vec3(horizontal.x,placement.y+a.y*style.x*(1.-.57*tilt),horizontal.y);
 localUV=vec2(a.x*.5+.5,1.-a.y);
 if(style.z<0.)localUV.x=1.-localUV.x;
 float d=length(eye-placement.xyz);
 cardInfo=vec4(style.y,style.z,style.w,d);
 
 elevationFade=smoothstep(3.,8.,d);
 gl_Position=vp*vec4(p,1.);
}`;
const vegetationCardFS=`#version 300 es
precision highp float;
in vec2 localUV;flat in vec4 cardInfo;flat in float elevationFade;
uniform sampler2D atlas;uniform int mirror,directionalLight;
out vec4 color;
void main(){
 vec2 tile=vec2(mod(cardInfo.x,3.),floor(cardInfo.x/3.));
 vec2 uv=(tile+clamp(localUV,.006,.994))/3.;
 vec4 v=texture(atlas,uv,-.24);
 if(v.a*elevationFade<.28)discard;
 vec3 rgb=v.rgb/max(v.a,.32);
 vec3 radiance=pow(rgb,vec3(2.2))*abs(cardInfo.y);
 vec3 haze=directionalLight==1?vec3(.28,.38,.48):vec3(.35,.39,.39);
 float density=directionalLight==1?.00090:.00148;
 if(directionalLight==1){
    float luma=dot(radiance,vec3(.2126,.7152,.0722));
    float height=1.-localUV.y;
    float crown=.55+.57*smoothstep(.12,.78,height);
    if(cardInfo.x==2.)crown*=.78;
    if(cardInfo.x>=3.){
      float alongLight=clamp(.5+.36*cardInfo.z+.14*height,0.,1.);
      crown*=mix(.52,.81,alongLight);
      radiance*=vec3(.76,.86,.88);
      if(cardInfo.x==5.||cardInfo.x==6.)radiance*=.80;
    }
    vec3 variation=mix(vec3(.78,.97,1.08),vec3(1.08,1.04,.81),.5+.5*cardInfo.z);
    radiance*=variation*crown*mix(.52,1.03,smoothstep(.012,.19,luma));
 }
 radiance=mix(radiance,haze,.88*(1.-exp(-max(0.,cardInfo.w-48.)*density)));
 if(mirror==1){color=vec4(pow(clamp(radiance*.55,0.,1.),vec3(1./2.2)),1.);return;}
 radiance*=1.16;
 vec3 film=(radiance*(2.51*radiance+.03))/(radiance*(2.43*radiance+.59)+.14);
 color=vec4(pow(clamp(film,0.,1.),vec3(1./2.2)),1.);
}`;
// Cache the ground projection of every park cutout in the scan array at load time.
// Red stores sunlight transmittance, green stores short-range ground contact.
function bakeParkShade(image,positions){
  const size=1024,scale=size/512;
  function plane(){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='white';ctx.fillRect(0,0,size,size);
    return ctx;
  }
  const cast=plane(),contact=plane(),sun=photographicSun(true);
  const silhouettes=document.createElement('canvas');
  silhouettes.width=image.width;silhouettes.height=image.height;
  const pen=silhouettes.getContext('2d');
  pen.drawImage(image,0,0);pen.globalCompositeOperation='source-in';
  pen.fillStyle='black';pen.fillRect(0,0,image.width,image.height);
  const side=norm([-sun[2],sun[0]]);
  function stamp(x,z,radius,strength){
    const g=contact.createRadialGradient(x,z,0,x,z,radius);
    g.addColorStop(0,'rgba(0,0,0,'+strength+')');g.addColorStop(1,'rgba(0,0,0,0)');
    contact.fillStyle=g;contact.fillRect(x-radius,z-radius,2*radius,2*radius);
  }
  for(let i=0;i<positions.length;i+=8){
    const x=(positions[i]+256)*scale,z=(positions[i+2]+200)*scale;
    const w=positions[i+3]*scale,h=positions[i+4]*scale,species=positions[i+5];
    cast.setTransform(side[0],side[1],sun[0]/sun[1],sun[2]/sun[1],x,z);
    cast.globalAlpha=species===2?.91:.83;
    const anchor=species===7?.331:species===8?.407:.5;
    const flip=positions[i+6]<0;
    if(flip)cast.scale(-1,1);
    cast.drawImage(silhouettes,(species%3)*512,Math.floor(species/3)*512,512,512,-w*anchor,-h,w,h);
    stamp(x,z,w*.51,.44);stamp(x,z,Math.max(1.6,w*.16),.78);
  }
  const direct=cast.getImageData(0,0,size,size).data;
  const occlusion=contact.getImageData(0,0,size,size).data;
  const data=new Uint8Array(512*512*4);
  for(let z=0;z<512;z++)for(let x=0;x<512;x++){
    const index=4*(z*512+x),q=8*(z*1024+x);
    data[index]=(direct[q]+direct[q+4]+direct[q+4096]+direct[q+4100]+2)>>2;
    data[index+1]=(occlusion[q]+occlusion[q+4]+occlusion[q+4096]+occlusion[q+4100]+2)>>2;
    data[index+3]=255;
  }
  gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D_ARRAY,scans);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,15,512,512,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
}

const parkTrees=["assets/landscape-cards/2819-2.png.part0","assets/landscape-cards/2819-2.png.part1"];
// Pack all crowns with their own stem anchor and gutters before building mipmaps.
// Linear filtering uses premultiplied colour to avoid a pale border on the leaf edges.
async function canopySheet(){
  const [base,trees]=await Promise.all([textureImage(landscapeAtlasSource),textureImage(parkTrees)]);
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=1536;
  const ctx=sheet.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(base,0,0);
  const regions=[
    [0,0,531,507],[538,0,490,507],[1031,0,505,507],
    [11,516,444,503],[448,515,675,504],[1133,512,385,507]
  ];
  for(const [i,region] of regions.entries()){
    ctx.drawImage(trees,...region,512*(i%3)+3,512*(1+Math.floor(i/3))+3,506,506);
  }
  const samples=ctx.getImageData(0,512,1536,1024);
  const data=samples.data;
  for(let i=0;i<data.length;i+=4){
    // Discard the faint background left in the alpha channel between fine branches.
    const blue=data[i+2];
    const alpha=Math.min(1,Math.max(0,(data[i+3]-181)/53));
    const density=Math.min(1,Math.max(0,(195-blue)/98));
    const opacity=alpha*density;
    // Undo sky contamination around the smallest leaves before filtering the atlas.
    const light=1.-density;
    const green=data[i+1];
    const energy=.80+.20*density;
    data[i]=Math.max(0,(data[i]-59*light)*energy);
    data[i+1]=Math.max(0,(green-46*light)*energy);
    data[i+2]=Math.max(0,(blue-84*light)*energy);
    data[i+3]=Math.round(255*opacity);
  }
  ctx.putImageData(samples,0,512);
  return sheet;
}

async function prepareLandscapeCards(){
 const programCard=program(vegetationCardVS,vegetationCardFS);
 const image=await canopySheet();
 gl.activeTexture(gl.TEXTURE14);
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.generateMipmap(gl.TEXTURE_2D);
 const positions=[];seed=7456;
 function place(x,z,w,h,type){
   if(isWater(x,z)||bridgePlantExclusion(x,z))return;
   if(x<-78&&x>-158&&type===2){
     for(let k=1;k<lakeRoad.length;k++){
       const a=planPoint(lakeRoad[k-1]),d=sub(planPoint(lakeRoad[k]),a);
       const t=clamp(((x-a[0])*d[0]+(z-a[1])*d[1])/(d[0]*d[0]+d[1]*d[1]),0,1);
       if(Math.hypot(x-a[0]-t*d[0],z-a[1]-t*d[1])<4.3)return;
     }
   }
   const tint=.61+.49*rand();
   const variant=Math.abs(Math.sin(x*7.27+z*3.63)*2347.19)%1;
    if(type!==2){
      if(type===1)type=variant<.80?5:1;
      else if(h<8.3)type=variant<.24?6:variant<.53?4:variant<.79?3:7;
      else type=variant<.28?7:variant<.57?3:variant<.71?4:variant<.82?8:variant<.90?0:6;
      if(type===7)w*=1.24;
      if(type===8)w*=.65;
    }
    const root=terrainY(x,z)-.066;
    positions.push(x,root,z,w,h,type,rand()<.52?-tint:tint,Math.sin(x*.93+z*1.81));
 }
 // Behind the open seating area, overlap irregular vegetation at several depths.
 const groves=[[-160,-49,24,9,15],[-134,-57,17,9,13],[-98,-53,20,10,13],
   [-71,-65,19,13,13],[-40,-72,19,11,12],[0,-102,27,14,16],[60,-106,18,9,11],[-112,-80,24,20,11],[-53,-95,23,17,12],[-17,-116,22,13,10],[34,-128,26,15,14],
   [-135,43,15,7,11],[-95,63,18,12,13],[77,23,14,16,10],[128,-47,13,12,8],
    [-177,53,20,19,12],[-170,110,18,19,14],[-149,146,29,17,14],[-112,152,25,17,14],
    [-78,166,20,13,11],[-201,78,25,33,15],[-209,128,22,36,16],[-226,169,24,19,13],
    [-212,-56,29,20,15],[-225,-83,27,20,14],[-246,-40,31,22,12],[-227,9,25,25,14]];
 for(const [cx,cz,dx,dz,n] of groves)for(let i=0;i<n;i++){
    const x=cx+(rand()+rand()-1)*dx,z=cz+(rand()+rand()-1)*dz;
    if(!pathClear(x,z))continue;
    const species=rand()<.22?1:0;
    if(distanceToBank(x,z)<14){place(x,z,3+rand()*4,1.5+rand()*2.6,2);continue;}
    const h=6.7+rand()*5.0;place(x,z,h*(.86+rand()*.33),h,species);
 }
 for(const [x,z] of [[-145,-26],[-140,-27],[-128,-34],[-114,-37],[-101,-37],[-90,-38],[-81,-37],[-68,-40],[-50,-36],[-59,-54],[-67,-50],[-75,-47],[-108,-45],[-124,-49],[-135,-57],[-30,-62],[83,21],[79,19],[93,-19],[-148,22],[-122,34]]){
    if(pathClear(x,z))place(x,z,3.0+rand()*2.2,1.2+rand()*.80,2);
 }
 addMappedVegetation(place);
  bakeParkShade(image,positions);
 const vao=gl.createVertexArray(),buffer=gl.createBuffer();gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(positions),gl.STATIC_DRAW);
 for(let i=0;i<2;i++){
   gl.enableVertexAttribArray(4+i);gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(4+i,1);
 }
 return {programCard,texture,vao,count:positions.length/8};
}
function drawLandscapeCards(vp,e,mirror){
 if(!landscapeCards||e[1]>225)return;
 const {programCard,texture,vao,count}=landscapeCards;
 gl.useProgram(programCard);m4(programCard,'vp',vp);v3(programCard,'eye',e);
 i1(programCard,'atlas',14);i1(programCard,'mirror',Number(mirror));
 i1(programCard,'directionalLight',Number(useDirectionalSky()));
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.bindVertexArray(vao);gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);
}

