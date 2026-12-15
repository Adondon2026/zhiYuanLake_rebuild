const plantVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=4) in vec4 instancePosition;
layout(location=5) in vec4 instanceStyle;
uniform mat4 vp;
uniform float plantMaterial;
uniform vec3 eye,sun,skyTint;
uniform mediump int directionalLight,gi;
uniform lowp sampler2D ambientMap;
const vec2 lightingAtlasSize=vec2(1536.,768.);
${airGLSL}
${skyIrradianceGLSL}
${skyVisibilityGLSL}
out vec4 plantAir;
out vec3 plantAmbient;
out vec3 P,N,C,L;
flat out float M;
void main(){
    vec2 rot=instanceStyle.xy;
    vec3 p=position*instancePosition.w;
    p.y*=instanceStyle.z;
    P=instancePosition.xyz+vec3(rot.x*p.x-rot.y*p.z,p.y,rot.y*p.x+rot.x*p.z);
    N=vec3(rot.x*normal.x-rot.y*normal.z,normal.y/instanceStyle.z,rot.y*normal.x+rot.x*normal.z);
    C=vec3(uv,instanceStyle.w);
    L=position;
    M=plantMaterial;
    gl_Position=vp*vec4(P,1.);
    if(plantMaterial==19.){
        vec3 view=eye-instancePosition.xyz-vec3(0.,2.4*instancePosition.w,0.);
        vec3 localView=abs(vec3(dot(view.xz,rot),view.y/instanceStyle.z,dot(view.xz,vec2(-rot.y,rot.x))));
        float dominant=max(localView.x,max(localView.y,localView.z));
        if(dot(normal,localView)<dominant)gl_Position=vec4(2.,2.,2.,1.);
        vec3 crownNormal=normalize(vec3(position.x-.12,(position.y-2.9)*.60,position.z-.65));
        N=vec3(rot.x*crownNormal.x-rot.y*crownNormal.z,crownNormal.y,rot.y*crownNormal.x+rot.x*crownNormal.z);
    }
    // Low-frequency terms interpolate across leaves. The fragment shader
    // still resolves the cutout, direct visibility, normal and transmission.
    plantAir=airPath(P-eye,sun,0.,false,directionalLight==1);
    plantAmbient=skyIrradiance(normalize(N),plantMaterial>=19.?.27:0.)*skyVis(P);
}`;

const depthFS=`#version 300 es
precision highp float;
in vec3 C;
flat in float M;
uniform highp sampler2DArray plantMaps;uniform highp sampler2D canopyAtlas,bankAtlas;
out vec4 color;
void main(){
    if(M==23.)discard;
    if(M==21. && texture(bankAtlas,C.xy).a<.48)discard;
    if(M==19. && texture(canopyAtlas,C.xy).a<.28)discard;
    if(M==20. && texture(plantMaps,vec3(C.xy,3.)).a<.24)discard;
    float z=gl_FragCoord.z*255.;
    color=vec4(floor(z)/255.,fract(z),0.,1.);
}`;

