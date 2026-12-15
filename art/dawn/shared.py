"""Use one linked WebGL program per existing pass for both times of day."""
import re

# Keep the corresponding near-field crops and wind filtering across both presets.
def shared(key,a,b):
    header="""
#ifndef ZHIYUAN_SOLAR
#define ZHIYUAN_SOLAR
uniform highp int noonMode;
#define atNoon (noonMode==1)
#endif
"""
    if key in ('filmGLSL','airGLSL','skyIrradianceGLSL','domeGLSL'):
        kind,name,parameters=re.search(r'(vec[34]) (\w+)\(([^)]+)\)\{',a).groups()
        ids=','.join(t.split()[-1] for t in parameters.split(','))
        return ('\x60'+header+a[1:-1].replace(name+'(',name+'Morning(')+'\n'+b[1:-1].replace(name+'(',name+'Midday(')+
            '\n'+kind+' '+name+'('+parameters+'){if(atNoon)return '+name+'Midday('+ids+');return '+name+'Morning('+ids+');}\n\x60')
    if key!='fs':
        if a==b:return a
        # Only the key colours and the envelope of the canopy change.
        dawn=a.splitlines();day=b.splitlines()
        assert len(dawn)==len(day)
        for i,(d,n) in enumerate(zip(dawn,day)):
            if d==n:continue
            symbol='*=' if '*=' in d else '='
            lhs,rhs=d.split(symbol,1)
            assert lhs==n.split(symbol,1)[0] and rhs.endswith(';')
            dawn[i]=lhs+symbol+'(atNoon?('+n.split(symbol,1)[1][:-1]+'):('+rhs[:-1]+'));'
        return '\n'.join(dawn)
    def param(early,late):
        nonlocal a
        if early not in a:raise ValueError(early)
        a=a.replace(early,'(atNoon?'+late+':'+early+')')
    param('vec3(.93,.94,.96)','vec3(.68,.68,.63)')
    param('vec3(1.385,.958,.569)','vec3(2.08,1.94,1.70)')
    param('vec3(1.39,.965,.58)','vec3(1.26,1.20,1.02)')
    param('vec3(.21,.137,.037)','vec3(.10,.17,.053)')
    param('vec3(1.95,1.35,.79)','vec3(1.88,1.72,1.50)')
    param('vec3(.46,.45,.44)','vec3(.29,.29,.273)')
    param('vec3(1.07,1.119,1.195)','vec3(.968,1.07,1.17)')
    param('vec3(.46,.45,.438)','vec3(.37,.36,.328)')
    param('vec3(.017,.042,.036)','vec3(.019,.055,.047)')
    param('vec3(.064,.085,.051)','vec3(.084,.098,.052)')
    param('vec3(.99,.986,.97)','vec3(.84,.88,.85)')
    param('2.6+wind','3.4+wind')
    param('.66*skyAccess+.34*transport.g','.31*skyAccess+.69*transport.g')
    a=a.replace('if((M==12.||M==49.)','if(!atNoon&&(M==12.||M==49.)')
    a=a.replace('col=albedo*(skyIrradiance(n,0.)*.78*occ+', 'col=albedo*(skyIrradiance(n,0.)*(atNoon?.274:.78)*occ+')
    a=a.replace('float vis=sunVis(P,n);\n  vec3 light=restored==1?', 'float vis=bakedPenumbra==1&&tread&&inPatch&&shadows==1?bake.r:sunVis(P,n);\n  vec3 light=restored==1?')
    a=a.replace('shine=exp2(-lobe','shine=atNoon?pow(max(dot(n,normalize(v+sun)),0.),mix(125.,32.,rough))*.24:exp2(-lobe')
    a=a.replace('mix(.86,1.,vis)','mix(atNoon?.43:.86,1.,vis)')
    a=a.replace('cavity,vis*.32','cavity,vis*(atNoon?.76:.32)')
    a=a.replace('float spread=clamp(lod*.3,0.,1.);','''if(atNoon){
  col+=vec3(2.43,2.24,1.88)*(pow(sunDot,1600.)*.71+pow(sunDot,120.)*.010)*vSun;
 }else{
 float spread=clamp(lod*.3,0.,1.);''').replace('solar*vSun*(.32+.68*fres);','solar*vSun*(.32+.68*fres);}')
    return a

