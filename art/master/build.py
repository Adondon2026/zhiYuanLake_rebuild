"""Build the Cycles master from the browser survey. Run via Blender, after export.js."""
import bpy, os, math, random, sys
import numpy as np
from mathutils import Vector
from pathlib import Path
from math import sin,cos,pi
root=Path(__file__).resolve().parents[2]
work=root/'dist/master'
def read(name,n):
    return np.fromfile(work/(name+'.bin'),'<f4').reshape(-1,n).astype(float)
bpy.ops.wm.read_factory_settings(use_empty=True)
D=bpy.data
scene=bpy.context.scene
random.seed(1209)
rng=np.random.default_rng(478)
def collection(name):
    c=D.collections.new(name);scene.collection.children.link(c);return c
def obj(c,name,data):
    o=D.objects.new(name,data);c.objects.link(o);return o
site=collection('01  |  Minhang · campus')
quay=collection('02  |  North bank · granite')
berth=collection('03  |  Pontoon · modules & connectors')
bridges=collection('04  |  Twin bridges')
woods=collection('05  |  Lakeside planting')
water=collection('06  |  Lake')
rig=collection('07  |  Light & cameras')
def node(kind,*values,**props):
    n=nt.nodes.new('ShaderNode'+kind)
    for k,v in props.items():setattr(n,k,v)
    for i,v in enumerate(values):
        if v is not None:plug(n.inputs[i],v)
    return n
def plug(sock,v):
    if isinstance(v,bpy.types.NodeSocket):nt.links.new(v,sock)
    else:sock.default_value=v
def calc(op,a,b=None):return node('Math',a,b,operation=op).outputs[0]
def mix(a,b,v,mode='MIX'):return node('MixRGB',v,a,b,blend_type=mode).outputs[0]
def tint(a,b,f=1.):return mix(a,b,f,'MULTIPLY')
def const(r,g,b):return (r,g,b,1.)
def scale(a,f):return node('VectorMath',a,None,None,f,operation='SCALE').outputs[0]
def noise(p,s,d=3,r=.58):
    n=node('TexNoise');plug(n.inputs['Vector'],p)
    for k,v in [('Scale',s),('Detail',d),('Roughness',r)]:n.inputs[k].default_value=v
    return n.outputs[0]
def ramp(a,l,h):
    n=node('ValToRGB',a);e=n.color_ramp.elements;e[0].color=l;e[1].color=h
    return n.outputs[0]
def texture(name,coord,box=False):
    im=D.images.load(str(root/name),check_existing=True)
    im.alpha_mode='CHANNEL_PACKED'
    n=node('TexImage',coord,image=im)
    if box:n.projection='BOX';n.projection_blend=.22
    return n.outputs[0]
def start(name):
    global nt,p,xyz,mat,bs,output
    mat=D.materials.new(name);mat.use_nodes=True;nt=mat.node_tree;nt.nodes.clear()
    p=node('NewGeometry').outputs['Position']
    xyz=node('SeparateXYZ',p).outputs
    bs=node('BsdfPrincipled');output=node('OutputMaterial',bs.outputs[0])
def arrange(tree):
    levels={}
    def step(n,k):
        if levels.get(n,-1)>=k:return
        levels[n]=k
        for x in n.inputs:
            for link in x.links:step(link.from_node,k+1)
    for n in tree.nodes:
        if n.type in ('OUTPUT_MATERIAL','OUTPUT_WORLD'):step(n,0)
    offsets={}
    for n in tree.nodes:
        k=levels.get(n,0);y=offsets.get(k,0);n.location=(520-k*325,y)
        offsets[k]=y-(760 if n.type=='BSDF_PRINCIPLED' else 465 if n.type.startswith('TEX_') else 325)
def finish(color,rough=.7,height=None,depth=.002,strength=.45):
    plug(bs.inputs['Base Color'],color);plug(bs.inputs['Roughness'],rough)
    if height is not None:plug(bs.inputs['Normal'],node('Bump',strength,depth,None,height).outputs[0])
    arrange(nt);return mat
def brick(pos,w,h,gap,c1,c2,mortar,offset=.5):
    t=node('TexBrick');t.offset=offset;t.offset_frequency=2
    for k,v in [('Vector',pos),('Color1',c1),('Color2',c2),('Mortar',mortar),('Scale',1.),('Brick Width',w),('Row Height',h),('Mortar Size',gap),('Mortar Smooth',.85)]:plug(t.inputs[k],v)
    return t.outputs
mats={}
start('01 · Promenade | flamed limestone 800 × 500')
rot=node('VectorRotate',p,rotation_type='Z_AXIS')
rot.inputs['Angle'].default_value=math.radians(18.73)
stone,joint=brick(rot.outputs[0],.8,.5,.003,const(.305,.29,.264),const(.437,.426,.393),const(.048,.042,.037))
grain=texture('assets/scan-pack/1035-14.webp',scale(p,1.29))
grain=calc('ADD',.45,calc('MULTIPLY',grain,2.05))
wear=noise(p,.57,6);q=noise(p,157,2)
col=tint(tint(stone,grain),ramp(wear,const(.28,.26,.22),const(1.2,1.2,1.17)))
h=calc('SUBTRACT',calc('ADD',calc('MULTIPLY',q,.22),grain),calc('MULTIPLY',joint,2.9))
mats[12]=finish(col,calc('ADD',.37,calc('MULTIPLY',wear,.52)),h,.0026,.61)
start('02 · Bank | cut granite, damp mineral edge')
st=node('Attribute',attribute_name='Survey').outputs['Vector']
dist=node('SeparateXYZ',st).outputs[0]
along=node('CombineXYZ',dist,xyz[2]).outputs[0]
base,j=brick(along,1.18,8,.0035,const(.44,.413,.363),const(.348,.316,.272),const(.08,.077,.066),0)
damp=calc('ADD',xyz[2],calc('MULTIPLY',noise(p,6,5),.065))
wet=node('MapRange',damp,.158,.256,0.,1.).outputs[0]
grain=texture('assets/materials/granite.png',scale(p,1.15),True)
finish(tint(tint(base,ramp(wet,const(.134,.164,.088),const(1.,1.,1.))),calc('ADD',.56,calc('MULTIPLY',grain,1.47))),calc('ADD',.24,calc('MULTIPLY',wet,.49)),calc('SUBTRACT',grain,j),.003,.8)
for mid in [49,50,51,54]:mats[mid]=mat
start('03 · Granite | honed spheres & bases')
sample=node('Attribute',attribute_name='Survey').outputs[0]
freq=noise(p,230,3)
stone=texture('assets/materials/granite.png',scale(p,1.66),True)
mixgrain=calc('ADD',calc('MULTIPLY',stone,.65),calc('MULTIPLY',freq,.35))
col=tint(sample,ramp(mixgrain,const(.025,.019,.011),const(2.01,2.,1.92)))
mats[53]=finish(tint(col,ramp(noise(p,3.7,5),const(.56,.55,.51),const(1.06,1.06,1.06))),.64,mixgrain,.004,.68)
start('04 · Granite | arch masonry')
tex=texture('assets/materials/concrete.png',scale(p,.4),True)
finish(tint(const(.41,.385,.345),calc('ADD',.58,tex)),.71,tex,.01)
for mid in [11,28,29,32,36,55]:mats[mid]=mat
start('05 · Parapets | rose granite')
tex=noise(p,9.,4)
finish(tint(const(.505,.407,.36),calc('ADD',.45,tex)),.58,tex,.003)
mats[41]=mat
start('06 · Arch | dressed setts')
st=node('Attribute',attribute_name='Survey').outputs['Vector']
a,b=brick(st,.58,.42,.003,const(.47,.42,.349),const(.36,.34,.31),const(.152,.16,.158))
mats[31]=finish(a,.58,calc('SUBTRACT',1.,b))
start('07 · Campus | brick and split glazing')
coords=node('SeparateXYZ',node('Attribute',attribute_name='Survey').outputs['Vector']).outputs
def slot(v,n):return calc('ADD',calc('MULTIPLY',calc('FRACT',v),.98),calc('ADD',n,.01))
u=scale(node('CombineXYZ',slot(coords[0],calc('MODULO',coords[2],4.)),calc('SUBTRACT',2.,slot(coords[1],calc('FLOOR',calc('DIVIDE',coords[2],4.))))).outputs[0],.25)
uv=node('VectorMath',u,(1,2,1),operation='MULTIPLY').outputs[0]
facade=texture('assets/campus-data/2185-1.webp',uv)
mats[30]=mats[37]=finish(facade,.43)
start('08 · Lawn | patches of thatch')
t=texture('assets/materials/grass.png',scale(p,.42))
c=ramp(noise(p,.22,5),const(.32,.46,.19),const(1.05,1.3,.8))
mats[4]=mats[27]=mats[39]=finish(tint(c,t),.94,t,.025)
start('09 · Road | aggregate & paint')
q=node('Attribute',attribute_name='Survey').outputs[0]
grit=noise(p,82,3)
mats[44]=mats[45]=finish(mix(const(.066,.068,.066),const(.35,.335,.316),calc('GREATER_THAN',node('SeparateXYZ',q).outputs[2],-.01)),.8,grit,.006)
start('10 · Connectors | injection moulding')
mats[46]=finish(node('Attribute',attribute_name='Survey').outputs[0],.417,noise(p,259,2),.0006)
for mid in (25,26):
    start('11 · HDPE | '+('non-slip tread' if mid==25 else 'side wall'))
    q=node('Attribute',attribute_name='Survey').outputs[0]
    col=tint(q,const(.020,.242,.436) if mid==25 else const(.014,.18,.385))
    p2=node('VectorMath',p,(117,-19.05,0),operation='ADD').outputs[0]
    rot=node('VectorRotate',p2,rotation_type='Z_AXIS');rot.inputs['Angle'].default_value=-.106
    local=scale(rot.outputs[0],2.)
    dirt=noise(p,5,5)
    sunfade=ramp(dirt,const(.58,.62,.6),const(1.28,1.26,1.19))
    col=tint(col,sunfade)
    wet=node('MapRange',calc('ADD',xyz[2],calc('MULTIPLY',noise(p,24),.032)),.14,.238,0.,1.).outputs[0]
    col=tint(col,calc('ADD',.36,calc('MULTIPLY',wet,.64)))
    h=noise(p,246,2)
    if mid==25:
        t=texture('assets/dock/tread.png',local)
        h=calc('ADD',calc('MULTIPLY',h,.11),node('SeparateXYZ',t).outputs[2])
        col=tint(col,calc('ADD',.65,calc('MULTIPLY',h,.49)))
    mats[mid]=finish(col,calc('ADD',.126,calc('MULTIPLY',wet,.286)),h,.0006,.36)

def geo(c,name,verts,faces,material,smooth=False):
    m=D.meshes.new(name)
    m.from_pydata(verts.tolist() if hasattr(verts,'tolist') else verts,[],faces.tolist() if hasattr(faces,'tolist') else faces)
    m.materials.append(material)
    if smooth:m.polygons.foreach_set('use_smooth',np.ones(len(m.polygons),bool))
    m.update()
    return obj(c,name,m)
def convert(arr):
    return arr[:,[0,2,1]]*[1,-1,1]
def build_mesh(f,collection_map):
    a=read(f,10).reshape(-1,3,10)
    for code in np.unique(a[:,0,9]).astype(int):
        chunk=a[a[:,0,9]==code]
        nn=np.cross(chunk[:,1,:3]-chunk[:,0,:3],chunk[:,2,:3]-chunk[:,0,:3])
        flip=(nn*chunk[:,0,3:6]).sum(1)<0
        chunk[flip]=chunk[flip,::-1]
        pts=chunk.reshape(-1,10)
        vs=convert(pts[:,:3])
        ma=mats[code]
        if code==53:
            # The normals of the lathed balls are continuous across the UV seam.
            norms=convert(pts[:,3:6])
        o=geo(collection_map(code),f+' · '+ma.name+' ['+str(code)+']',vs,np.arange(len(pts)).reshape(-1,3),ma,code==53)
        attr=o.data.attributes.new('Survey','FLOAT_VECTOR','POINT')
        attr.data.foreach_set('vector',np.ascontiguousarray(pts[:,6:9],dtype='f').ravel())
        if code==53:o.data.normals_split_custom_set(norms.tolist())
build_mesh('shore',lambda i:bridges if i in (28,29,31,32,41) else berth if i==46 else site)
build_mesh('quay',lambda i:quay)
build_mesh('pontoon',lambda i:berth)
post_profile=[(.111,.166),(.181,.166),(.19,.155),(.193,.129),(.207,.129),(.223,.146),(.262,.185),(.291,.198),(.316,.198),(.349,.187),(.401,.154),(.486,.126),(.584,.111),(.687,.107),(.702,.116),(.707,.142),(.718,.149),(.728,.142),(.736,.124),(.75,.124),(.756,.164),(.82,.164)]
N=24
v=[(d*.5*cos(2*pi*i/N),d*.5*sin(2*pi*i/N),h) for h,d in post_profile for i in range(N)]
faces=[(i*N+j,i*N+(j+1)%N,(i+1)*N+(j+1)%N,(i+1)*N+j) for i in range(len(post_profile)-1) for j in range(N)]
post=geo(bridges,'Baluster · linked',v,faces,mats[41],True)
for k,v in enumerate(convert(read('posts',3))):
    (obj(bridges,'Baluster',post.data) if k else post).location=v

# Keep the exported lake polygon. Long capillary trains are broken up by
# two independent bands of wind chop in world coordinates.
# Real raised chevrons and mould edge. One shared mesh for the whole jetty.
start('11b · Moulded anti-slip tread')
finish(tint(const(.036,.257,.47),ramp(noise(p,8.,5),const(.65,.72,.75),const(1.1,1.07,1.04))),.43,noise(p,226),.0006)
vs=[];fs=[]
for j in range(-8,9):
    for i in range(-6,7):
        x=i*.028;y=j*.022
        if abs(x)+abs(y)>.307:continue
        a=.64*(-1)**(i%2);k=len(vs)
        for z,w,l in [(-.0003,.0035,.012),(.0018,.002,.0105)]:
            vs.extend((x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a),z) for u,v in [(-l,-w),(l,-w),(l,w),(-l,w)])
        fs.extend([(k+i,k+(i+1)%4,k+4+(i+1)%4,k+4+i) for i in range(4)])
        fs.append(tuple(range(k+4,k+8)))
outline=[(-.18,-.245),(.18,-.245),(.245,-.18),(.245,.18),(.18,.245),(-.18,.245),(-.245,.18),(-.245,-.18)]
for r,z in [(.811,-.0001),(.822,.002),(.841,.002),(.855,-.0001)]:
    vs.extend((x*r,y*r,z) for x,y in outline)
for k in range(len(vs)-32,len(vs)-8,8):
    fs.extend((k+i,k+8+i,k+8+(i+1)%8,k+(i+1)%8) for i in range(8))
part=geo(berth,'Grip',vs,fs,mat)
for j in range(13):
    for i in range(16):
        u=-3.75+i*.5;v=.25+j*.5
        if abs(u)<1 and v>2.5:continue
        o=obj(berth,'Grip',part.data) if i or j else part
        o.location=(-117+u*cos(.106)+v*sin(.106),19.05+u*sin(.106)-v*cos(.106),.30)
        o.rotation_euler.z=.106
start('12 · Lake | dielectric reflection & silt')
v=node('VectorMath',p,(.57,1.67,1.),operation='MULTIPLY').outputs[0]
v2=node('VectorMath',p,(1.6,.87,1.),operation='MULTIPLY').outputs[0]
h1=noise(v,2.6,2.4,.52);h2=noise(v2,8.,2.2,.57)
h3=noise(v,19,2.2)
chop=node('TexNoise')
plug(chop.inputs['Vector'],v);chop.inputs['Scale'].default_value=4.6;chop.inputs['Detail'].default_value=3.1
dn=node('VectorMath',chop.outputs['Color'],(.5,.5,.5),operation='SUBTRACT').outputs[0]
dn=node('VectorMath',dn,(.115,.24,0.),operation='MULTIPLY').outputs[0]
dn=node('VectorMath',dn,(0.,0.,1.),operation='ADD').outputs[0]
normal=node('VectorMath',dn,operation='NORMALIZE').outputs[0]
b1=node('Bump',.72,.017,None,h1,normal).outputs[0]
b2=node('Bump',.61,.004,None,h2,b1).outputs[0]
b3=node('Bump',.45,.0014,None,h3,b2).outputs[0]
fr=node('Fresnel',1.333,b3).outputs[0]
gloss=node('BsdfAnisotropic',const(.98,.995,1.),.032,None,None,b3).outputs[0]
body=ramp(noise(p,.085,4),const(.008,.023,.016),const(.043,.084,.054))
silt=node('BsdfDiffuse',body,.3,b1).outputs[0]
plug(output.inputs[0],node('MixShader',fr,silt,gloss).outputs[0]);nt.nodes.remove(bs);arrange(nt)
v=convert(read('water',3))
tri=np.arange(len(v)).reshape(-1,3)
flip=np.cross(v[tri[:,1]]-v[tri[:,0]],v[tri[:,2]]-v[tri[:,0]])[:,2]<0
tri[flip]=tri[flip,::-1]
geo(water,'Zhiyuan · water at +0.10 m',v,tri,mat)
geo(site,'Distant ground',[(-900,-900,-.04),(900,-900,-.04),(900,900,-.04),(-900,900,-.04)],[(0,1,2,3)],mats[39])
# Linked, true-3D species include the same willow used in the interactive scene.
species={}
for name in ('oak-tree','birch-tree','weeping-willow','round-bush'):
    bpy.ops.import_scene.gltf(filepath=str(work/(name+'.glb')))
    selected=list(bpy.context.selected_objects)
    parts=[];bb=[]
    for o in selected:
        if o.type=='MESH':
            m=o.data;m.transform(o.matrix_world);parts.append(m)
            bb.extend([o.matrix_world@Vector(b) for b in o.bound_box])
            for ma in m.materials:
                tree=ma.node_tree
                if 'Leaves' in ma.name and not ma.get('translucency'):
                    nt=tree
                    b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
                    inp=b.inputs['Base Color'];alpha=b.inputs['Alpha']
                    if not inp.links or not alpha.links:continue
                    src=inp.links[0].from_socket
                    col=tint(src,const(.985,.99,.94))
                    info=node('ObjectInfo').outputs['Random']
                    col=tint(col,ramp(info,const(.67,.803,.72),const(1.23,1.12,.85)))
                    cut=alpha.links[0].from_socket
                    bs1=node('BsdfDiffuse',col,.57).outputs[0]
                    bs2=node('BsdfTranslucent',tint(col,const(1.23,1.27,.96))).outputs[0]
                    leaf=node('MixShader',.37,bs1,bs2).outputs[0]
                    surface=node('MixShader',cut,node('BsdfTransparent').outputs[0],leaf).outputs[0]
                    plug(next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL').inputs[0],surface)
                    ma['translucency']=True;arrange(nt)
    size=np.ptp(np.array(bb),axis=0)
    print('Species',name,size,flush=True)
    # Add small, individually oriented leaf tips to the outline of foreground crowns.
    if name!='round-bush':
        start('16 · Leaf tips | '+name)
        C=ramp(node('Attribute',attribute_name='Juvenile').outputs['Fac'],const(.026,.062,.008),const(.252,.335,.079))
        leaf=node('MixShader',.42,node('BsdfDiffuse',C,.72).outputs[0],node('BsdfTranslucent',C).outputs[0])
        plug(output.inputs[0],leaf.outputs[0]);nt.nodes.remove(bs);arrange(nt)
        mesh=max(parts,key=lambda m:sum('Leaves' in t.name for t in m.materials))
        points=np.array([v.co[:] for v in mesh.vertices]);ids=rng.integers(0,len(points),2400)
        centres=np.array([poly.center[:] for poly in mesh.polygons])
        origins=centres[rng.integers(0,len(centres),len(ids))];down=name=='weeping-willow'
        direction=rng.normal(0.,1.,(len(origins),3));direction[:,2]-=4. if down else .35
        direction/=np.linalg.norm(direction,axis=1)[:,None]
        side=np.cross(direction,[0,0,1]);side/=np.maximum(.001,np.linalg.norm(side,axis=1))[:,None]
        v=[];f=[];weights=[]
        for j in range(5):
            s=(-1)**j; a=.053+j*.033
            tail=origins+a*direction
            mid=tail+direction*.063+side*(s*.045)
            tip=tail+direction*.136+side*(s*.09)
            offset=side*(.015 if down else .036)+np.array([0,0,.014])
            shift=len(v)*len(tail);v.extend([tail,mid-offset,tip,mid+offset])
            f.append(np.arange(len(tail))[:,None]+np.arange(4)[None,:]*len(tail)+shift)
            weights.extend([rng.uniform(.12,.87,len(tail))]*4)
        shift=len(v)*len(origins);tip=origins+direction*.193
        v.extend([origins-side*.005,origins+side*.005,tip+side*.002,tip-side*.002])
        f.append(np.arange(len(origins))[:,None]+np.arange(4)[None,:]*len(origins)+shift)
        weights.extend([np.zeros(len(origins))]*4)
        detail=geo(woods,'Leaf tips',np.concatenate(v),np.concatenate(f),mat)
        detail.data.attributes.new('Juvenile','FLOAT','POINT').data.foreach_set('value',np.concatenate(weights).astype('f'))
        parts.append(detail.data);D.objects.remove(detail,do_unlink=True)
    species[name]=(parts,size)
    for o in selected:D.objects.remove(o,do_unlink=True)
def plant(name,x,y,z,w,h,heading):
    parts,dim=species[name]
    for mesh in parts:
        if mesh.name.startswith('Leaf tips') and (x+113)**2+(z+19)**2>82**2:continue
        o=obj(woods,name,mesh)
        o.location=(x,-z,y-.04)
        o.rotation_euler.z=heading
        o.scale=(w/dim[0],w/dim[0],h/dim[2])
for x,y,z,w,h,kind,tint0,turn in read('plants',8):
    if (x+90)**2+(z-2)**2>237**2:continue
    name='weeping-willow' if kind in (1,5) else 'round-bush' if kind==2 else 'birch-tree' if kind in (4,6,8) else 'oak-tree'
    plant(name,x,y,z,w*(.85 if kind==2 else 1.),h,turn*3.14)
for x,y,z,s,turn,h in read('trees',6):
    plant('birch-tree' if s<1.33 else 'oak-tree',x,y,z,s*3.95,h*s*4.55,turn)
for x,z,h,a in read('far',4):plant('oak-tree' if a>1.7 else 'birch-tree',x,.01,z,h*.82,h,a)
# Distant southern silhouette outside the campus close-up.
for x in np.arange(45,361,5):
    for y in (256,289):
        h=float(rng.uniform(10,26))
        plant('oak-tree',x,.01,y+float(rng.uniform(-12,12)),h*.92,h,float(rng.uniform(0,6)))
# Wind-blown leaf litter gathers along the coping and against stone bases.
profile=read('profile',4)
start('15 · Fallen leaves | drying edges')
hue=node('Attribute',attribute_name='Dryness').outputs['Fac']
finish(tint(ramp(hue,const(.038,.045,.012),const(.425,.192,.031)),calc('ADD',.47,noise(p,284))),.72)
V=[];F=[];A=[]
for i in range(356):
    u=random.uniform(-12.9,21.85)
    edge=np.interp(u,profile[:,0],profile[:,2])
    d=random.uniform(.10,6.) if i%3 else random.uniform(.08,.79)
    if min(abs(u-t) for t in range(-10,22,2) if abs(t)>4)<.22 and abs(d-.605)<.25:continue
    v=edge-d
    x=-117+u*cos(.106)+v*sin(.106);y=19.05+u*sin(.106)-v*cos(.106)
    rot=random.uniform(-1.6,2.2);L=random.uniform(.023,.063);hue=random.random()**1.52;k=len(V)
    for t,w in [(-1,0),(-.54,-.23),(-.6,0),(-.5,.27),(.07,-.37),(0,0),(.04,.37),(.67,-.16),(.72,0),(.6,.15),(1,0)]:
        V.append((x+L*(t*cos(rot)-w*sin(rot)),y+L*(t*sin(rot)+w*cos(rot)),.3008+L*(t*t*.14+abs(w)*.14)))
        A.append(hue*(.7 if w<0 else 1))
    for f in [[0,1,2],[0,2,3],[1,4,5,2],[2,5,6,3],[4,7,8,5],[5,8,9,6],[7,10,8],[8,10,9]]:F.append([k+j for j in f])
leaves=geo(quay,'Scattered leaves · north bank',V,F,mat)
leaves.data.attributes.new('Dryness','FLOAT','POINT').data.foreach_set('value',np.array(A,'f'))
# Tapered blades clustered around the surveyed root locations.
start('13 · Grass blades')
col=ramp(node('Attribute',attribute_name='Tip').outputs['Fac'],const(.026,.036,.007),const(.268,.322,.064))
finish(col,.86)
verts=[];faces=[]
for x,y,z,s in read('tufts',4):
    if (x+115)**2+(z+17)**2>80**2:continue
    for _ in range(97):
        a=random.random()*pi*2;r=random.random()**.6*s*.44
        d=Vector((cos(a),sin(a),0));startp=Vector((x,-z,y-.025))+d*float(r)
        tip=startp+Vector((0,0,s*random.uniform(.08,.34)))+d*random.uniform(.043,.19)
        mid=(startp+tip)*.5+Vector((0,0,.036))
        w=Vector((-d.y,d.x,0))*random.uniform(.003,.009)
        k=len(verts);verts.extend([startp-w,startp+w,mid+w*.55,mid-w*.55,tip]);faces.extend([(k,k+1,k+2,k+3),(k+3,k+2,k+4)])
o=geo(woods,'Meadow · bank tufts',verts,faces,mat)
att=o.data.attributes.new('Tip','FLOAT','POINT');att.data.foreach_set('value',np.tile(np.array([0,0,.52,.52,1],'f'),len(verts)//5))
print('Geometry ready',flush=True)

# Morning from the southeast. The bright patch in the 4k EXR is at u=0.612.
clear="--clear" in sys.argv
az=math.radians(-63 if clear else -38)
sunDir=Vector((cos(az),sin(az),math.tan(math.radians(37.8 if clear else 9.)))).normalized()
world=D.worlds.new('Kloppenheim 06 · dawn');scene.world=world;world.use_nodes=True
nt=world.node_tree;nt.nodes.clear()
rv=node('VectorRotate',node('TexCoord').outputs['Generated'],rotation_type='Z_AXIS')
rv.inputs['Angle'].default_value=-.703-az
env=node('TexEnvironment',rv.outputs[0],image=D.images.load(str(work/('clear.exr' if clear else 'sky.exr'))))
sky=env.outputs[0]
if clear:
    rv.inputs['Angle'].default_value=-.625-az
    sky=node('VectorMath',sky,(10,10,10),operation='MINIMUM').outputs[0]
    world.name='Kloofendal 38d · clear'
node('OutputWorld',node('Background',sky,1.04 if clear else .52).outputs[0]);arrange(nt)
sun=D.lights.new('Direct sunlight','SUN');sun.energy=4.8 if clear else 4.35;sun.angle=math.radians(1.05);sun.color=(1.,.885,.715) if clear else (1.,.692,.411)
o=obj(rig,'Sun · 37.8°' if clear else 'Sun · 9.0°',sun);o.location=(-72,-30,26);o.rotation_euler=(-sunDir).to_track_quat('-Z','Y').to_euler()
# A local, finite layer of haze gives the far bank a distance-dependent veil.
start('14 · Lake air')
nt.nodes.remove(bs)
fog=node('VolumeScatter',const(.733,.811,.96),.00078,.23)
plug(output.inputs['Volume'],fog.outputs[0]);arrange(nt)
v=[(x,y,z) for z in (-3,56) for x,y in [(-390,-320),(390,-320),(390,390),(-390,390)]]
geo(water,'Atmosphere · finite',v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat)
def camera(name,loc,aim,lens):
    cam=D.cameras.new(name);o=obj(rig,name,cam);o.location=loc
    o.rotation_euler=(Vector(aim)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    cam.lens=lens;cam.sensor_width=36;cam.clip_start=.05;cam.clip_end=1000
    cam.dof.use_dof=True;cam.dof.focus_distance=(Vector(aim)-Vector(loc)).length;cam.dof.aperture_fstop=6.3
    return o
views=[
('01 Shore',(-126.9,19.89,1.73),(-116.2,15.1,.88),29),
('02 Water',(-127.8,6.1,1.46),(-116.2,15.9,.95),35),
('03 Berth',(-115.7,23.8,1.85),(-117.,12.75,-.16),28),
('04 West',(-110.6,23.45,1.83),(-119.,14.1,.65),33),
('05 Low',(-110.64,11.,1.29),(-118.,17.9,1.14),34),
('06 Bridge',(-63.,-12.,1.65),(-14.,-28.,2.9),38)]
for i,spec in enumerate(views):
    c=camera(*spec)
    scene.timeline_markers.new(spec[0],frame=1+24*i).camera=c
    if not i:scene.camera=c
scene.frame_end=24*len(views)
scene.unit_settings.system='METRIC'
scene.render.engine='CYCLES'
scene.cycles.samples=96;scene.cycles.use_denoising=True
scene.cycles.max_bounces=6;scene.cycles.diffuse_bounces=2;scene.cycles.glossy_bounces=3
scene.cycles.transparent_max_bounces=14;scene.cycles.volume_bounces=0
scene.cycles.sample_clamp_indirect=6.;scene.cycles.adaptive_threshold=.024
scene.render.resolution_percentage=100
scene.render.resolution_x=2560;scene.render.resolution_y=1440
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.25
scene.render.filepath='//render/'
scene['Survey']='Zhiyuan Lake | metres | local (x, -z, y) from the interactive build'
credits=D.texts.new('README · Credits')
credits.write('Zhiyuan Lake • north quay. Six camera bookmarks, one per second.\nTrees: Oak Tree, Birch Tree, Round Bush, Weeping Willow by vinish.dev, CC BY 4.0. Scaled, relit and re-shaded. https://vinish.dev/free-3d-models/trees https://creativecommons.org/licenses/by/4.0/\nKloofendal 38d Partly Cloudy / Kloppenheim 06 (Pure Sky) via Poly Haven, CC0. Material sources in assets/materials/sources.json.\n')
for screen in D.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active;sp.region_3d.view_perspective='CAMERA';sp.overlay.show_overlays=False;sp.clip_end=1150
            sp.shading.color_type='RANDOM'
scene.render.fps=24
if '--pack' in sys.argv:
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(work/'Zhiyuan_Master.blend'),compress=True)
if '--view' in sys.argv:exec((root/'art/master/render.py').read_text(encoding='utf-8-sig'))
