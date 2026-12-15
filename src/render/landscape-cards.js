const landscapeAtlasSource="assets/landscape-cards/2710-1.webp";
const vegetationCardVS=`#version 300 es
precision highp float;
layout(location=4) in vec4 placement;
layout(location=5) in vec4 style;
uniform mat4 vp;uniform vec3 eye,sun;flat out vec2 sunFrame;
out vec2 localUV;flat out vec4 cardInfo;flat out float elevationFade;
flat out vec4 air;
uniform mediump int mirror,directionalLight;uniform float level,willowReach;
${airGLSL}
const vec2 corners[6]=vec2[6](vec2(-1,0),vec2(1,0),vec2(1,1),vec2(-1,0),vec2(1,1),vec2(-1,1));
void main(){
 float d=length(eye-placement.xyz);
 // Fully geometric trees need no atlas fragments, even behind translucent leaves.
 if((style.y==1.||style.y==5.)&&d<willowReach*.76){
   gl_Position=vec4(2.,2.,2.,1.);return;
 }
 vec2 a=corners[gl_VertexID];
 vec2 delta=eye.xz-placement.xz;
 vec2 along=normalize(vec2(delta.y,-delta.x)+vec2(.0001));
 sunFrame=vec2(dot(sun.xz,along)*sign(style.z),dot(sun.xz,normalize(delta+vec2(.001))));
 float center=style.y==7.?.331:style.y==8.?.407:.5;
  float anchor=style.z<0.?1.-center:center;
  vec2 horizontal=placement.xz+along*((a.x*.5+.5-anchor)*placement.w);
 float altitude=max(0.,eye.y-placement.y);
  float tilt=smoothstep(.48,1.9,altitude/max(1.,length(delta)));
  horizontal-=normalize(delta+vec2(.001))*(a.y-.45)*style.x*tilt;
  vec3 p=vec3(horizontal.x,placement.y+a.y*style.x*(1.-.57*tilt),horizontal.y);
 localUV=vec2(a.x*.5+.5,1.-a.y);
 if(style.z<0.)localUV.x=1.-localUV.x;
 vec3 midpoint=placement.xyz+vec3(0.,.52*style.x,0.);
 air=airPath(midpoint-eye,sun,midpoint.y-level,mirror==1,directionalLight==1);
 cardInfo=vec4(style.y,style.z,style.w,d);
 
 elevationFade=smoothstep(3.,8.,d);
 gl_Position=vp*vec4(p,1.);
 // Keep the dissolving proxy behind the real crown. Only retreat its depth,
 // so the billboard stays registered to its root in screen space.
 if(mirror==0&&(style.y==1.||style.y==5.)&&d<willowReach&&gl_Position.w>.01){
   float offset=.69*placement.w*(1.-smoothstep(.93*willowReach,willowReach,d));
   vec4 back=vp*vec4(p+normalize(p-eye)*offset,1.);
   gl_Position.z=back.z*gl_Position.w/back.w;
 }
}`;
const vegetationCardFS=`#version 300 es
precision highp float;
${filmGLSL}
flat in vec4 air;
in vec2 localUV;flat in vec4 cardInfo;flat in float elevationFade;
flat in vec2 sunFrame;uniform float reach,willowReach;uniform sampler2D atlas;uniform int mirror,directionalLight;
out vec4 color;
${shrubDither}
void main(){
 float species=cardInfo.x==9.?2.:cardInfo.x;
 vec2 tile=vec2(mod(species,3.),floor(species/3.));
 vec2 uv=(tile+clamp(localUV,.006,.994))/3.;
 vec4 v=texture(atlas,uv,-.24);
 float proxy=1.;
 if((species==1.||species==5.)&&cardInfo.w<willowReach){
   proxy=smoothstep(willowReach*.76,willowReach,cardInfo.w);
   if(mirror==1&&shrubMask()>=proxy)discard;
 }
 // Use subpixel coverage only in the colour pass. Reflection alpha is
 // reserved for the lake's sky/geometry mask.
 float alpha=v.a*(cardInfo.x==9.?1.:elevationFade);
 if(alpha<(mirror==1?.28:.115))discard;
 if(cardInfo.x==9.&&shrubMask()>=smoothstep(reach*.62,reach,cardInfo.w))discard;
 vec3 rgb=v.rgb/max(v.a,.15);
 vec3 radiance=pow(rgb,vec3(2.2))*abs(cardInfo.y);
 if(directionalLight==1){
    float luma=dot(radiance,vec3(.2126,.7152,.0722));
    float height=1.-localUV.y;
    float crown=.55+.57*smoothstep(.12,.78,height);
    // Fit a rounded envelope to the upper foliage only. Keep the original
    // leaf shading and rotate the illumination with the view, including mirrors.
    vec2 leaf=vec2((localUV.x-.5)*2.,(height-.60)*2.24);
    if(species==2.)leaf.y=(height-.43)*1.75;
    float depth=sqrt(max(0.,1.-dot(leaf,leaf)));
    float facing=leaf.x*sunFrame.x+leaf.y*.742+depth*sunFrame.y;
    float lit=smoothstep(-.47,.81,facing);
    float scatter=smoothstep(.22,.68,-sunFrame.y)*(1.-depth);
    float crownMask=smoothstep(.17,.52,height);
    crown*=mix(.88,.69+.59*lit+.19*scatter,crownMask);
    radiance*=mix(vec3(.82,.94,1.04),vec3(1.03,1.,.93),lit);
    if(species==2.)crown*=.94;
    if(species>=3.){
      float alongLight=clamp(.5+.36*cardInfo.z+.14*height,0.,1.);
      crown*=mix(.52,.81,alongLight);
      radiance*=vec3(.76,.86,.88);
      if(cardInfo.x==5.||cardInfo.x==6.)radiance*=.80;
    }
    vec3 variation=mix(vec3(.78,.97,1.08),vec3(1.08,1.04,.81),.5+.5*cardInfo.z);
    radiance*=variation*crown*mix(.64,.96,smoothstep(.01,.21,luma));
    radiance=mix(radiance,vec3(dot(radiance,vec3(.2126,.7152,.0722))),.09);
    radiance*=mix(vec3(.76,.84,.96),vec3(1.02,1.,.90),smoothstep(.02,.67,height));
 }
 radiance=mix(radiance,air.rgb,air.a);
 if(mirror==1){color=vec4(pow(clamp(radiance*.55,0.,1.),vec3(1./2.2)),1.);return;}
 color=vec4(daylightFilm(radiance),smoothstep(.095,.646,alpha)*proxy);
}`;
// Cache the ground projection of every park cutout in the scan array at load time.
// Red stores sunlight transmittance, green stores short-range ground contact.
function bakeParkShade(image,positions,shrubs){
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
  // Ground contact for the nearby 3D trunks, already shadowed by the depth pass.
  // This only changes the existing green channel, never the cast silhouette.
  for(const [x,z,r] of TREE_LOCATIONS){
    const u=(x+256)*scale,v=(z+200)*scale;
    stamp(u,v,scale*(.66+1.47*r),.46);
    stamp(u,v,scale*(.58+.54*r),.92);
  }
  // Precompute a softened footprint for every near branch cluster.
  cast.setTransform(1,0,0,1,0,0);
  cast.globalAlpha=1;
  for(const g of shrubs?.groups||[]){
    const r=g.rows;
    for(let i=0;i<r.length;i+=12){
      const x=(r[i]+256)*scale,z=(r[i+2]+200)*scale;
      const radius=Math.max(1.55,r[i+4]*scale*.174);
      stamp(x,z,radius,.77);
      const u=x-.095*r[i+5]*scale*sun[0]/sun[1],v=z-.095*r[i+5]*scale*sun[2]/sun[1];
      const gradient=cast.createRadialGradient(u,v,0,u,v,radius);
      gradient.addColorStop(0,'rgba(0,0,0,.96)');
      gradient.addColorStop(.55,'rgba(0,0,0,.84)');
      gradient.addColorStop(1,'rgba(0,0,0,0)');
      cast.fillStyle=gradient;cast.fillRect(u-radius,v-radius,2*radius,2*radius);
    }
    positions[g.index+5]=9;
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

function landscapePlacements(){
 const positions=[];seed=7456;
 function place(x,z,w,h,type){
   if(!clearPlantSite(x,z,type===2?Math.max(.65,w*.48):.48))return;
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
 return positions;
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
 const positions=landscapePlacements();
 if(canopyTransmission){
   for(let i=0;i<positions.length;i+=8)positions[i+6]*=canopyTransmission[i/8]/255;
 }
 const [shrubs,willows]=await Promise.all([prepareShrubs(positions),prepareWillows(positions)]);
 bakeParkShade(image,positions,shrubs);
 const vao=gl.createVertexArray(),buffer=gl.createBuffer();gl.bindVertexArray(vao);
 const source=new Float32Array(positions);
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,source,gl.DYNAMIC_DRAW);
 for(let i=0;i<2;i++){
   gl.enableVertexAttribArray(4+i);gl.vertexAttribPointer(4+i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(4+i,1);
 }
 const count=source.length/8;
 return {programCard,texture,vao,shrubs,willows,count,buffer,source,sorted:new Float32Array(source.length),
    distances:new Float32Array(count),order:Uint32Array.from({length:count},(_,i)=>i),origin:null};
}
// These vertical billboards rotate around their root on the ground. Radial
// ordering survives camera turns. Reuse it for nearby poses and the mirror.
function orderLandscapeCards(cards,eye){
 const {origin,distances,order,source,sorted,buffer}=cards;
 if(origin&&(origin[0]-eye[0])**2+(origin[2]-eye[2])**2<9)return;
 for(let i=0;i<order.length;i++){
   const x=source[i*8]-eye[0],z=source[i*8+2]-eye[2];
   distances[i]=x*x+z*z;
 }
 order.sort((a,b)=>distances[b]-distances[a]);
 for(let i=0;i<order.length;i++){
   const from=order[i]*8;
   for(let j=0;j<8;j++)sorted[8*i+j]=source[from+j];
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferSubData(gl.ARRAY_BUFFER,0,sorted);
 cards.origin=eye.slice();
}
function drawLandscapeCards(vp,e,mirror){
 if(!landscapeCards||e[1]>225)return;
 const {programCard,texture,vao,count}=landscapeCards;
 const reach=mirror?Math.max(5.,shrubRange*.51):shrubRange;
 // Follow the smoothed vegetation budget, so a tier switch never pops
 // an entire row of trees into view. Cache reuse already tracks shrubRange.
 const quality=clamp((shrubRange-11)/18,0,1);
 const willowReach=landscapeCards.willows?(mirror?20+22*quality:26+23*quality):0;
 gl.useProgram(programCard);f1(programCard,'willowReach',willowReach);f1(programCard,'reach',reach);m4(programCard,'vp',vp);v3(programCard,'eye',e);
 v3(programCard,'sun',photographicSun());
 f1(programCard,'level',waterLevel+tideOffset);
 i1(programCard,'atlas',14);i1(programCard,'mirror',Number(mirror));
 i1(programCard,'directionalLight',Number(useDirectionalSky()));
 gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,texture);
 if(!mirror){
   orderLandscapeCards(landscapeCards,e);
   gl.enable(gl.BLEND);
   gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ZERO);
 }
 gl.bindVertexArray(vao);gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);
 if(!mirror)gl.disable(gl.BLEND);
 drawShrubs(landscapeCards.shrubs,vp,e,mirror,reach);
 if(willowReach)drawWillows(landscapeCards.willows,vp,e,mirror,willowReach);
 gl.bindTexture(gl.TEXTURE_2D,texture);
}

