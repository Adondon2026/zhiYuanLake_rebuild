// Production solid meshes never contain water (9) or wake (23).
// Specialize the same source, not a separately maintained material model.
const solidOptions=new URLSearchParams(location.search);
let solidProgram=null,solidDepthProgram=null;
const solidSpecialize=solidOptions.get('solidShader')!=='0';
// Depth prepass is an opt-in A/B experiment until tested on the user's GPU.
// It deliberately excludes cutout materials, including the analytic railing profile.
const solidPrepass=solidOptions.get('depthPrepass')==='1';
const solidCull=solidOptions.get('solidCull')!=='0';
let solidShaderActive=false,solidPrepassActive=false;
function prepareSolidPass(){

 if(solidSpecialize){
  try{
   solidProgram=program(vs,fs.replace('300 es\n','300 es\n#define SOLID_SHADER\n'));
   main=program(vs,solidOptions.get('waterShader')==='0'?fs:fs.replace('300 es\n','300 es\n#define LAKE_PASS\n'));
   solidShaderActive=true;
  }catch(e){if(solidProgram)gl.deleteProgram(solidProgram);console.warn('Shader specialization failed; using original shader.',e);}
 }
 if(!solidShaderActive)main=solidProgram=program(vs,fs);
 if(solidPrepass){
  try{
   solidDepthProgram=program(vs,`#version 300 es
precision highp float;
in vec3 P;
flat in float M;
uniform int mirrorPass;
uniform float tideOffset;
out vec4 result;
void main(){
 if(mirrorPass==1&&P.y<.102+tideOffset)discard;
 // Skip all branches with opacity tests. The color pass still draws them.
 if(M==8.||M==9.||M==17.||M==18.||M==19.||M==20.||M==21.||M==23.||M==38.)discard;
 result=vec4(0.);
}`);
   solidPrepassActive=true;
  }catch(e){console.warn('Solid depth shader compilation failed; disabling prepass.',e);}
 }
}
function drawSolidGeometry(p,vp,eye,railEye,mirror,detail,compiled=false){
 const planes=solidCull&&mirror?[[0,1,0,-(.102+tideOffset)]]:[];
 if(compiled&&bakedWorld)drawCompiledSurfaces(vp,eye,photographicSun(),mirror,planes,p);
 else if(shoreDetail&&solidCull){
   drawShoreRuns(p,clipPlanes(vp).concat(planes),eye,mirror,detail.focal);
   if(detail.quay&&refined){
     meshDrawVisible(p,detail.quay,zero,vp,planes);
     meshDrawVisible(p,detail.tiers,zero,vp,planes);
   }else meshDrawVisible(p,quayMeshes[Number(refined)],zero,vp,planes);
 }else drawShore(p,vp,planes,solidCull);
 drawBridgeRails(p,railEye,mirror?'reflection':'main',solidCull?vp:null,planes);
 if(solidCull)meshDrawVisible(p,detail.pontoon,zero,vp,planes);
 else meshDraw(p,detail.pontoon,zero);
}
function renderSolidGeometry(vp,eye,sun,ship,railEye,mirror,height){
 const detail=selectShoreDetail(eye,mirror,height);
 // Same vertex shader, geometry, tide, culling and rail LOD in both passes.
 if(solidPrepassActive){
  roamProfile?.phase(mirror?'mirrorDepth':'solidDepth');
  sceneUniforms(solidDepthProgram,vp,eye,sun,ship,Number(mirror));
  i1(solidDepthProgram,'mirrorPass',Number(mirror));
  gl.colorMask(false,false,false,false);
  try{drawSolidGeometry(solidDepthProgram,vp,eye,railEye,mirror,detail);}
  finally{gl.colorMask(true,true,true,true);}
 }
 roamProfile?.phase(mirror?'mirrorGeometry':'solidGeometry');
 const p=solidProgram||main;
 sceneUniforms(p,vp,eye,sun,ship,Number(mirror));i1(p,'mirrorPass',Number(mirror));
 if(solidPrepassActive)gl.depthFunc(gl.LEQUAL);
 try{drawSolidGeometry(p,vp,eye,railEye,mirror,detail,true);}
 finally{if(solidPrepassActive)gl.depthFunc(gl.LESS);}
}
