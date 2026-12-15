// All paths exchange linear light. A reflected ray travels from the surface
// to the water here, then from the water to the eye in the lake shader.
const airGLSL=`
vec4 airPath(vec3 delta,vec3 light,float aboveWater,bool mirror,bool daylight){
 float d=max(.001,length(delta));
 float mu=max(0.,dot(delta,light)/d);
 if(mirror)d*=clamp(aboveWater/max(.001,delta.y),0.,1.);
 if(!daylight)return vec4(vec3(.36,.40,.40),.88*(1.-exp(-max(d-48.,0.)*.00148)));
 // Little veiling in the first few metres. Forward scatter is warmer.
 float mu2=mu*mu;
 float forwardScatter=mu2*mu2*(.46+.54*mu2*mu2);
 vec3 mist=vec3(.319,.412,.524)+vec3(.45,.333,.195)*forwardScatter;
 float depth=d*(.00042+.00094*smoothstep(0.,108.,d));
 return vec4(mist,1.-exp2(-depth));
}`;
const filmGLSL=`
vec3 daylightFilm(vec3 c){
 c=max(c,vec3(0.));
 // Temper saturated shadows before the per-channel shoulder. Keep neutral
 // whites neutral and preserve separation in luminous clouds.
 float y=dot(c,vec3(.2126,.7152,.0722));
 c=mix(c,vec3(y),.10-.065*smoothstep(.03,.40,y))*1.14;
 vec3 mapped=c*(2.51*c+.034)/(c*(2.49*c+.59)+.14);
 return pow(clamp(mapped,0.,1.),vec3(1./2.2));
}`;
const domeGLSL=`
vec3 daySky(vec3 source,vec3 ray){
 float horizon=1.-smoothstep(.0,.39,ray.y);
 float glow=pow(max(0.,dot(ray,sun)),12.);
 vec3 sky=10.*source*source*source;
 float clouds=smoothstep(.25,.87,sky.r);
 sky*=mix(vec3(.96,1.13,1.34),vec3(1.42,1.415,1.39),clouds);
 return mix(sky,vec3(.55,.67,.79),horizon*.22)+glow*vec3(.18,.138,.097);
}`;

const skyIrradianceGLSL=`
// Low-frequency diffuse response projected from the sunless environment cube.
vec3 skyIrradiance(vec3 n,float backTransmission){
    if(directionalLight==0)return skyTint*(.43+.57*max(n.y,0.));
    // Even SH bands are the same on both sides of a leaf. Only the
    // first-order band changes sign when light crosses the leaf.
    float hemisphere=1.-2.*backTransmission;
    vec3 linear=(vec3(0.054371,0.062077,0.065730)*n.x+vec3(0.384713,0.435856,0.509229)*n.y+vec3(-0.168531,-0.202484,-0.231689)*n.z)*hemisphere;
    vec3 sky=vec3(0.368843,0.421207,0.489949)+linear+vec3(0.050676,0.054942,0.057947)*(n.x*n.y)+vec3(-0.149663,-0.176496,-0.205070)*(n.y*n.z)+vec3(-0.061072,-0.065114,-0.066828)*(n.x*n.z)
       +vec3(0.013222,0.011468,0.010411)*(3.*n.y*n.y-1.)+vec3(-0.019763,-0.025533,-0.033210)*(n.x*n.x-n.z*n.z);
    vec3 ground=vec3(.095,.109,.070)*(.5-.5*n.y*hemisphere);
    return max(sky,vec3(.02))+ground;
}
`;
const skyVisibilityGLSL=`
float skyVis(vec3 p){
    if(gi==0)return 1.;
    vec2 uv=(p.xz+vec2(208.,142.))/vec2(400.,260.);
    if(any(lessThanEqual(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.))))return 1.;
    vec2 aoPixels=clamp(uv*vec2(400.,260.),vec2(.5),vec2(399.5,259.5));
    vec2 occlusion=texture(ambientMap,aoPixels/lightingAtlasSize).rg;
    float blend=smoothstep(0.,.032,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
    if(directionalLight==1){
       float diffuseVisibility=min(occlusion.g,.62+.38*occlusion.r);
       return mix(1.,diffuseVisibility,blend*(1.-smoothstep(.31,2.2,p.y)));
    }
    return mix(1.,occlusion.r,blend*(1.-smoothstep(.25,6.5,p.y)));
}
`;
