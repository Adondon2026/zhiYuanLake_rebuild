const skyVS=`#version 300 es
const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 uv;void main(){uv=p[gl_VertexID];gl_Position=vec4(uv,.99999,1.);}`;
const skyFS=`#version 300 es
precision highp float;in vec2 uv;uniform vec3 forward,right,up,sun;uniform float aspect,hdrRotation,halfFov;uniform vec2 sampleJitter;uniform int scannedAssets,directionalLight;uniform highp samplerCube hdrSky;uniform highp sampler2DArray materials;out vec4 color;
vec3 daySky(vec3 source,vec3 ray){
    float horizon=1.-smoothstep(.0,.39,ray.y);
    float glow=pow(max(0.,dot(ray,sun)),12.);
    vec3 sky=10.*source*source*source;
    float clouds=smoothstep(.25,.78,sky.r);
    sky*=mix(vec3(.99,1.18,1.37),vec3(1.59,1.58,1.57),clouds);
    return mix(sky,vec3(.55,.67,.79),horizon*.22)+glow*vec3(.13,.102,.08);
}
void main(){vec3 d=normalize(forward+right*(uv.x+sampleJitter.x)*aspect*halfFov+up*(uv.y+sampleJitter.y)*halfFov);vec2 st=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);if(scannedAssets==1){
        vec3 source=texture(hdrSky,d).rgb;
        vec3 sky=directionalLight==1?daySky(source,d)*1.16:mix(10.*source*source*source,vec3(.35,.46,.50),.115)*1.07;
        sky=sky*(2.51*sky+.03)/(sky*(2.43*sky+.59)+.14);
        color=vec4(pow(clamp(sky,0.,1.),vec3(1./2.2)),1.);
        return;
    }
    vec3 c=texture(materials,vec3(st,7.)).rgb;c+=vec3(.30,.22,.12)*pow(max(dot(d,sun),0.),45.);color=vec4(c,1.);}`;
