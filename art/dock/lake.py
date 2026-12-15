"""Run from the project root with Blender --background --python art/dock/lake.py."""
import bpy, math, random, json, subprocess, shutil
from pathlib import Path
from mathutils import Vector
from math import sin,cos,pi
root=Path(__file__).resolve().parents[2]
out=root/'assets/dock'
art=root/'art/dock'
review=root/'dist/review'
review.mkdir(exist_ok=True,parents=True)
out.mkdir(exist_ok=True,parents=True)
random.seed(84)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.render.image_settings.file_format='PNG'
s.cycles.samples=16
s.cycles.max_bounces=5
s.cycles.use_denoising=True
s.render.resolution_percentage=100
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.render.use_persistent_data=True
s.render.threads_mode='AUTO'
prefs=bpy.context.preferences.addons['cycles'].preferences
for engine in ('OPTIX','CUDA'):
 try:
  prefs.compute_device_type=engine
  prefs.refresh_devices()
  for d in prefs.devices:d.use=d.type==engine
  if any(d.use for d in prefs.devices):
   s.cycles.device='GPU';break
 except Exception:pass
print('Cycles device',s.cycles.device,flush=True)
def group(name):
 global collection
 collection=bpy.data.collections.new(name)
 s.collection.children.link(collection)
def material(name,c,rough=.55,grain=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 tree=m.node_tree;bs=tree.nodes.get('Principled BSDF')
 bs.inputs['Base Color'].default_value=(*c,1)
 bs.inputs['Roughness'].default_value=rough
 m.diffuse_color=(*c,1)
 if grain:
  tex=tree.nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=grain
  coord=tree.nodes.new('ShaderNodeTexCoord')
  tree.links.new(coord.outputs['Object'],tex.inputs[0])
  bump=tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.36
  bump.inputs['Distance'].default_value=.00045 if grain>200 else .003
  tree.links.new(tex.outputs[0],bump.inputs['Height']);tree.links.new(bump.outputs[0],bs.inputs['Normal'])
  ramp=tree.nodes.new('ShaderNodeValToRGB')
  for e,k in zip(ramp.color_ramp.elements,[.42,1.46]):e.color=(*(i*k for i in c),1)
  tree.links.new(tex.outputs[0],ramp.inputs[0]);tree.links.new(ramp.outputs[0],bs.inputs[0])
 return m
def obj(name,verts,faces,mat):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
 o=bpy.data.objects.new(name,mesh);collection.objects.link(o);mesh.materials.append(mat)
 return o
def box(name,center,sz,mat,bevel=0):
 x,y,z=[v/2 for v in sz]
 o=obj(name,[(i,j,k) for k in (-z,z) for i,j in [(-x,-y),(x,-y),(x,y),(-x,y)]],
 [(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)],mat)
 o.location=center
 if bevel:
  mod=o.modifiers.new('Edge radius','BEVEL');mod.width=bevel;mod.segments=3
 return o
def lathe(name,xyz,profile,m,n=24):
 v=[(r*cos(2*pi*i/n),r*sin(2*pi*i/n),z) for z,r in profile for i in range(n)]
 faces=[(k+i,k+(i+1)%n,k+(i+1)%n+n,k+i+n) for k in range(0,len(v)-n,n) for i in range(n)]
 faces.append(tuple(range(len(v)-n,len(v))))
 o=obj(name,v,faces,m);o.location=xyz
 for p in o.data.polygons:p.use_smooth=len(p.vertices)==4
 return o
def copy(o,x,y,z=0):
 q=o.copy();collection.objects.link(q);q.location=(x,y,z);return q
group('01 | Floating dock • 500 mm modules')
blue=material('UV-aged blue polyethylene',(.059,.245,.55),.41,390)
plug=material('Blue locking pins',(.032,.157,.295),.43,195)
white=material('Faded ivory',(.81,.78,.64));red=material('Faded vermilion',(.66,.095,.048))
# Rounded octagonal cross sections, in local metres, z up.
outline=[(-.18,-.245),(.18,-.245),(.245,-.18),(.245,.18),(.18,.245),(-.18,.245),(-.245,.18),(-.245,-.18)]
levels=[(-.025,.935),(.115,.99),(.318,1),(.337,.976),(.455,.994),(.477,1),(.518,.981),(.534,.944),(.54,.895)]
shell=obj('Floating cube',[(x*r,y*r,z) for z,r in levels for x,y in outline],
 [(k+i,k+(i+1)%8,k+(i+1)%8+8,k+i+8) for k in range(0,len(levels)*8-8,8) for i in range(8)]
 +[tuple(range(64,72)),tuple(reversed(range(8)))],blue)
# The runtime shell uses Blender loop normals, omitting the submerged bottom.
shell.data.calc_loop_triangles()
def triple(v):return [round(float(i),6) for i in v]
triangles=[]
for tri in shell.data.loop_triangles:
 if tri.normal.z<-.95:continue
 triangles.append([triple(shell.data.vertices[i].co) for i in tri.vertices]+[triple(tri.normal)])
(root/'src/assets/dock-shell.js').write_text('// Generated from art/dock/lake.py. Local metres, Z up.\nconst dockShell='+json.dumps(triangles,indent=None).replace(']], [[',']],\n [[')+';\n',encoding='utf8')
mod=shell.modifiers.new('Mould fillet','BEVEL');mod.width=.004;mod.segments=3
# Herringbone anti-slip ribs and a shallow mould border.
v=[];f=[]
for j in range(-8,9):
 for i in range(-6,7):
  x=i*.028;y=j*.022
  if abs(x)+abs(y)>.307:continue
  a=.64*(-1)**(i%2)
  start=len(v)
  for z,w,l in [(.5397,.0035,.012),(.5418,.002,.0105)]:
   for dx,dy in [(-l,-w),(l,-w),(l,w),(-l,w)]:
    v.append((x+dx*cos(a)-dy*sin(a),y+dx*sin(a)+dy*cos(a),z))
  f.extend([(start+k,start+(k+1)%4,start+4+(k+1)%4,start+4+k) for k in range(4)])
  f.append(tuple(range(start+4,start+8)))
for r,z in [(.811,.5399),(.822,.542),(.841,.542),(.855,.5399)]:
 v.extend((x*r,y*r,z) for x,y in outline)
for k in range(len(v)-32,len(v)-8,8):
 for i in range(8):f.append((k+i,k+8+i,k+8+(i+1)%8,k+(i+1)%8))
tread=obj('Moulded grip • master',v,f,blue)
# Bake the high relief onto an orthographic receiver, shared by all deck cells.
target=material('Bake receiver',(.4,.4,.4))
plane=obj('UV receiver',[(-.25,-.25,.54),(.25,-.25,.54),(.25,.25,.54),(-.25,.25,.54)],[(0,1,2,3)],target)
uv=plane.data.uv_layers.new()
for k,xy in enumerate([(0,0),(1,0),(1,1),(0,1)]):uv.data[k].uv=xy
node=target.node_tree.nodes.new('ShaderNodeTexImage');target.node_tree.nodes.active=node
for o in (shell,tread,plane):o.select_set(True)
bpy.context.view_layer.objects.active=plane
s.render.bake.use_selected_to_active=True;s.render.bake.cage_extrusion=.03
s.render.bake.max_ray_distance=.062;s.render.bake.margin=1
for kind in ['NORMAL','AO']:
 im=bpy.data.images.new(kind,512,512,alpha=False)
 im.colorspace_settings.name='Non-Color';node.image=im
 bpy.ops.object.bake(type=kind)
 im.filepath_raw=str(review/(kind+'.png'));im.file_format='PNG';im.save()
bpy.data.objects.remove(plane,do_unlink=True)
print('BAKE_OK',flush=True)

# Sample the same quay stations as WebGL instead of redrawing the water edge.
js=(root/'src/scene/quay.js').read_text('utf8')+"""
const profiles=Array.from({length:281},(_,i)=>{
 let u=-13+i/8;
 return [u,quayProfile(u),Array.from({length:15},(_,k)=>bankSurface(u,lowerEdge(u)-6.32+k*.4))];
});
console.log(JSON.stringify(profiles));
"""
rows=json.loads(subprocess.check_output(['node','-'],input=js.encode()))
cells={(i,j) for i in range(16) for j in range(13) if j<5 or i<6 or i>=10}
for i,j in sorted(cells):
 for m in (shell,tread):copy(m,-3.75+.5*i,-.25-.5*j)
for o in (shell,tread):bpy.data.objects.remove(o,do_unlink=True)
for i in range(1,16):
 for j in range(1,13):
  if all((i+dx,j+dy) in cells for dx in (-1,0) for dy in (-1,0)):
   lathe('Coupler',(-4+i/2,-j/2,.48),[(0,.062),(.056,.055),(.064,.047),(.065,.024),(.06,.02)],plug,16)
for side in (-1,1):
 for j in range(6):
  lathe('End insert',(side*(1.25+j*.5),-6.29,.54),[(0,.065),(.009,.062),(.012,.05)],red if j%2 else white)
 for j in range(5):
  lathe('Side insert',(side*3.75,-.75-j,.54),[(0,.057),(.009,.052),(.012,.045)],red if j%2 else white)
steel=material('Brushed aluminium',(.34,.37,.39),.45,175)
steel.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=.72
ramp=box('Gangway',(0,.825,.396),(2.34,1.673,.026),steel,.005)
ramp.rotation_euler.x=-math.atan2(.27,1.65)
for i in range(1,12):
 box('Grip bar',(0,i*.1375,.547-.0225*i),(2.28,.012,.008),steel,.002)
# Weathering uses world-space coordinates to avoid repeating stains.
def patina(m,scale,dark,low=False):
 tree=m.node_tree; nodes=tree.nodes
 bs=nodes.get('Principled BSDF');base=bs.inputs[0].links[0].from_socket
 pos=nodes.new('ShaderNodeNewGeometry').outputs['Position']
 tex=nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=scale
 tex.inputs['Detail'].default_value=5
 tree.links.new(pos,tex.inputs[0])
 fac=tex.outputs[0]
 if low:
  split=nodes.new('ShaderNodeSeparateXYZ');tree.links.new(pos,split.inputs[0])
  product=nodes.new('ShaderNodeMath');product.operation='MULTIPLY_ADD'
  tree.links.new(fac,product.inputs[0]);product.inputs[1].default_value=.19
  tree.links.new(split.outputs[2],product.inputs[2]);fac=product.outputs[0]
 ramp=nodes.new('ShaderNodeValToRGB')
 for point,amount,stop in zip(ramp.color_ramp.elements,[dark,1.12],([.21,.32] if low else [.26,.67])):
  point.position=stop;point.color=(amount,amount,amount,1)
 tree.links.new(fac,ramp.inputs[0])
 mix=nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1
 tree.links.new(base,mix.inputs[1]);tree.links.new(ramp.outputs[0],mix.inputs[2])
 tree.links.new(mix.outputs[0],bs.inputs[0])
patina(blue,1.6,.63)
patina(blue,9,.24,True)
group('02 | Shore • sampled quay profile')
mortar=material('Mortar',(.12,.116,.109),.8,65)
granite=material('Flamed granite',(.39,.37,.34),.68,95)
wet=material('Damp masonry',(.083,.075,.054),.47,45)
stones=[material('Paver %d'%k,(c,c*.99,c*.955),.65,110) for k,c in enumerate([.32,.37,.41,.435,.342,.16])]
for stone in [*stones,granite]:patina(stone,.66,.48)
def strip(name,a,b,m):
 v=[p for pair in zip(a,b) for p in pair]
 return obj(name,v,[(i,i+1,i+3,i+2) for i in range(0,len(v)-2,2)],m)
def line(offset,h):return [(u,-q['nose']+offset,h(q)) for u,q,_ in rows]
strip('Fascia',line(0,lambda q:q['top']),line(0,lambda q:q['top']-.13),granite)
strip('Toe',line(.012,lambda q:q['top']-.13),line(.012,lambda q:0),wet)
def point(k,d):
 u,q,heights=rows[k]
 t=min(14,max(0,(6.32-d)/.4));l=min(13,int(t))
 h=heights[l]+(heights[l+1]-heights[l])*(t-l)
 return (u,-q['wall']+d,h)
for j in range(17):
 strip('Bed', [point(i,j*.5) for i in range(281)],[point(i,(j+1)*.5) for i in range(281)],mortar)
for k in range(0,280,4):
 u,q,_=rows[k];q2=rows[k+4][1]
 x=u+.25
 edge=-(q['nose']+q2['nose'])/2
 h=(q['top']+q2['top'])/2
 a=box('Coping',(x,edge+.225,h-.048),(.499,.46,.112),granite,.006)
 a.rotation_euler.z=-math.atan2(q2['nose']-q['nose'],.5)
 a.rotation_euler.y=-math.atan2(q2['top']-q['top'],.5)
 for j in range(16):
  d=.7+j*.5
  _,y,z=point(k+2,d)
  accent=(k//4)%4==1 and j<4
  tile=box('Stone',(x,y,z-.014),(.497,.497,.046),stones[5 if accent else random.randrange(5)],.003)
  tile.rotation_euler.y=-math.atan2(point(k+4,d)[2]-point(k,d)[2],.5)
  tile.rotation_euler.x=math.atan2(point(k+2,d+.25)[2]-point(k+2,d-.25)[2],.5)
for u,q,_ in rows:
 if u%2 or abs(u)<4.2 or u< -10 or u>20:continue
 lathe('Stone bollard',(u,.605-q['wall'],q['top']),[(0,.19),(.02,.184),(.065,.182),(.08,.16)]+[(.252+.215*sin(a),.215*cos(a)) for a in [-.89+i*2.459/36 for i in range(37)]],granite,56)
group('03 | Bank and roadside trees')
road=material('Road',(.072,.069,.067),.89,130)
green=material('Grass',(.082,.121,.034),.9,63)
patina(road,.55,.64)
box('Road',(0,12,.2),(95,7,.12),road)
box('Park',(0,25,.025),(130,50,.07),green)
for i in range(-12,13):box('Paint',(i*3.6,12,.263),(1.75,.09,.005),white)
atlas=bpy.data.images.load(str(root/'assets/landscape-cards/2710-1.webp'))
leaf=material('Tree atlas',(.13,.22,.041))
nt=leaf.node_tree;tx=nt.nodes.new('ShaderNodeTexImage');tx.image=atlas
bs=nt.nodes.get('Principled BSDF')
nt.links.new(tx.outputs['Color'],bs.inputs[0]);nt.links.new(tx.outputs['Alpha'],bs.inputs['Alpha'])
for i in range(58):
 x=random.uniform(-43,43);y=random.uniform(16,33);h=random.uniform(6,12);index=random.choice([0,0,1])
 tree=obj('Canopy',[(x+dx*h,y+dy*h*.33,.05+dz*h) for dx,dy,dz in [(-.5,-.5,0),(.5,.5,0),(.5,.5,1),(-.5,-.5,1)]],[(0,1,2,3)],leaf)
 uv=tree.data.uv_layers.new()
 for n,(a,b) in enumerate([(0,0),(1,0),(1,1),(0,1)]):uv.data[n].uv=((index+a)/3,b)
group('04 | Lake and daylight')
water=material('Lake',(.018,.063,.048),.065)
bs=water.node_tree.nodes.get('Principled BSDF');bs.inputs['IOR'].default_value=1.334
tree=water.node_tree
coord=tree.nodes.new('ShaderNodeTexCoord')
prev=None
for scale,dist in [(1.5,.045),(9,.006),(33,.0014)]:
 tex=tree.nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=scale;tex.inputs['Detail'].default_value=2
 tree.links.new(coord.outputs['Object'],tex.inputs[0])
 bump=tree.nodes.new('ShaderNodeBump');bump.inputs['Distance'].default_value=dist;bump.inputs['Strength'].default_value=.53
 tree.links.new(tex.outputs[0],bump.inputs['Height'])
 if prev:tree.links.new(prev.outputs[0],bump.inputs['Normal'])
 prev=bump
tree.links.new(prev.outputs[0],bs.inputs['Normal'])
box('Lake surface',(0,-35,.05),(180,76,.10),water)
s.world=bpy.data.worlds.new('Afternoon');s.world.use_nodes=True
bg=s.world.node_tree.nodes['Background'];bg.inputs[0].default_value=(.48,.66,.93,1);bg.inputs[1].default_value=.51
bpy.ops.object.light_add(type='SUN',location=(5,-12,18))
sun=bpy.context.object;sun.data.energy=3.3;sun.data.angle=.022;sun.data.color=(1,.907,.794)
sun.rotation_euler=Vector((.6,.47,-.82)).to_track_quat('-Z','Y').to_euler()
s.render.resolution_x=1440;s.render.resolution_y=900;s.cycles.samples=32
s.render.image_settings.color_mode='RGB'
bpy.ops.object.camera_add()
s.camera=bpy.context.object;s.camera.data.lens=28
def camera(loc,target):
 s.camera.location=loc
 s.camera.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
camera((6,-10,5.7),(0,-2.7,.35))
s.render.filepath=str(review/'B.png')
bpy.ops.file.pack_all();bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(art/'Zhiyuan.blend'),compress=True)
bpy.ops.render.render(write_still=True)
camera((2.4,-7.9,1.62),(2,-5.26,.51))
s.render.filepath=str(review/'detail.png')
bpy.ops.render.render(write_still=True)
