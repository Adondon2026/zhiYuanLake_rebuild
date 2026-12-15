# Executed by build.py in the patch namespace.
# Reuse the sphere positions and the surveyed crown of the quay to extend the
# analytical shadow onto the promenade. The sun is low enough to span two slabs.
swap("vec3 quayContact(vec3 wp){", """float bollardSun(vec3 wp){
 vec2 st=mat2(.994387,.105802,-.105802,.994387)*(wp.xz-vec2(-117.,-19.05));
 vec2 dir=mat2(.994387,.105802,-.105802,.994387)*sun.xz;
 float u0=st.x+(-.595-st.y)*dir.x/dir.y;
 float radial=max(0.,abs(u0)-4.);
 float u=2.*floor(.5*(u0+.0065*radial*radial*dir.x/dir.y)+.5);
 if(abs(u)<5.||u< -10.1||u>20.1)return 1.;
 float k=max(0.,abs(u)-4.);
 float lip=.0065*k*k+.01;
 float span=(.994387*u+.105802*lip-9.)/12.;
 float ramp=span<0.?smoothstep(5.,9.03,u):1.-smoothstep(20.75,22.,u);
 lip-=.13095*4.*span*(1.-span)*ramp;
 vec3 offset=vec3(u-st.x,.552-wp.y,lip-.605-st.y);
 vec3 l=vec3(dir.x,sun.y,dir.y);
 float t=max(0.,dot(offset,l));
 float r=length(offset-l*t);
 float width=.008+.009*t;
 return smoothstep(.215-width,.215+width,r);
}
vec3 quayContact(vec3 wp){""")
swap("if(hasLakeLight()){\n           vec4 transport", "if(M!=53.&&hasLakeLight()){\n           vec4 transport")
swap("vis=mix(vis,solar,weight);","""vis=mix(vis,solar,weight);
              if((M==12.||M==49.)&&n.y>.8){
                 vis=smoothstep(.06,.86,transport.a);
                 if(abs(p.x+113.)<20.&&abs(p.z+19.)<6.)vis=min(vis,bollardSun(p));
              }""")
swap("vec3(.94,1.067,1.218)","vec3(1.07,1.119,1.195)")
swap("base=stone*fleck*(1.+slab*vec3(.17,.14,.09));","base=mix(stone,vec3(.46,.45,.44),.48)*fleck*(1.+slab*vec3(.22,.19,.16));")
swap("base*=1.-.50*seam;", "base*=1.-.31*seam;")
swap("ao=(1.-.46*seam)", "ao=(1.-.22*seam)")
swap("vec3 q=P*2.12;", "vec3 q=P*4.86;")
swap("vec3 albedo=C*vec3(.68,.69,.69)*grain;", "vec3 albedo=C*vec3(.74,.75,.76)*mix(1.,grain,.63);")
swap("col=albedo*shadedDiffuse(P,n,occ,railingSun(P,n));", """col=albedo*(skyIrradiance(n,0.)*.78*occ+max(dot(n,sun),0.)*railingSun(P,n)*vec3(1.95,1.35,.79));""")
# Correct grazing-angle rough plastic under the cloud gap. The anisotropic
# lobe widens with the projected solar disk on the roughly horizontal tops.
swap("float shine=pow(max(dot(n,normalize(v+sun)),0.),mix(183.,36.,rough))*.345;", """vec3 r=reflect(-v,n);
  float shine=0.;
  if(M==25.){
    vec3 ds=r-sun;
    float lobe=dot(ds.xz,ds.xz)+.265*ds.y*ds.y;
    shine=exp2(-lobe*mix(290.,58.,rough))*5.9*(.33+.67*micro.r);
  }""")
swap("mix(.68,1.,vis)", "mix(.86,1.,vis)")
swap("roughEnvironment(reflect(-v,n),rough)*specF*(1.-.62*rough)+vis*shine*vec3(1.,.70,.42)", """roughEnvironment(r,rough)*specF*(1.-.62*rough)*(M==25.?1.:.27)+vis*shine*vec3(1.,.73,.51)""")
swap("shadedDiffuse(P,n,cavity,vis)+vec3(.06,.089,.098)","shadedDiffuse(P,n,cavity,vis*.32)+vec3(.06,.089,.098)")
# Keep capillary detail even when the along-view derivative covers metres.
swap("vec4 band=texture(materials,vec3(mainUV,16.));", """float lod=max(0.,log2(max(.001,range*.19)));
vec4 band=textureLod(materials,vec3(mainUV,16.),lod);""")
swap("vec4 secondary=texture(materials,vec3(detailUV,16.));", "vec4 secondary=textureLod(materials,vec3(detailUV,16.),lod+1.05);")
swap("pow(sunDot,2100.)*8.+pow(sunDot,155.)*.091", "pow(sunDot,2590.)*59.+pow(sunDot,490.)*.59")
swap("swell*.094","swell*.064")
swap("vec3(.010,.027,.021),vec3(.047,.067,.037)","vec3(.017,.042,.036),vec3(.064,.085,.051)")
# The granite scan has a dark inlay at y = 24..69 px. Keep the crop
# inside the central uninterrupted patch and include the actual derivative.
swap(".061+.288*abs(2.*fract(st*1.5)-1.)", "vec2(.074,.158)+vec2(.257,.258)*abs(2.*fract(st*1.5)-1.)")
swap("dFdx(st)*.864,dFdy(st)*.864","dFdx(st)*.771,dFdy(st)*.774")
swap("vec3 q=P*4.86;", "vec3 q=P*1.62;")
swap("mix(1.,grain,.63)", "mix(1.,grain,.88)")
swap("float fleck=clamp(1.+.92*(grain.r-.54),.76,1.18);", "float fleck=clamp(1.+1.44*(grain.r-.56),.66,1.35);")
swap("st*1.34,13.),-.34","st*.87,13.),-.48")
swap("float mip=log2(max(3.4,max(footprint.x,footprint.y)));", "float mip=log2(max(1.4,max(footprint.x,footprint.y)));")
swap("float solar=pow(sunDot,2590.)", "float solar=pow(sunDot,3720.)")
swap("vec3 stone=mix(vec3(.30,.28,.25)", "vec3 stone=mix(vec3(.34,.34,.33)")
swap("vec3(.39,.379,.344),baseStone,.42)*vec3(.94,.99,1.03)", "vec3(.46,.45,.438),baseStone,.37)*vec3(.99,1.04,1.11)")
