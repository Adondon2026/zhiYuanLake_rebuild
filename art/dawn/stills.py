"""Offline Edge run for two same-pose screenshots and matched motion intervals."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,sys,json
d=Path(__file__).resolve().parents[2]/'dist/dawn'
noon='--noon' in sys.argv
if noon:sys.argv.remove('--noon')
width=int(sys.argv[1]) if len(sys.argv)>1 else 1920
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',args=['--use-angle=d3d11','--disable-software-rasterizer'])
 for name in ['Zhiyuan_Dawn']:
  p=b.new_page(viewport={'width':width,'height':width*9//16},offline=True)
  p.on('pageerror',lambda e:print('ERROR',e,flush=True))
  p.on('console',lambda m:print('LOG',m.text[:430],flush=True) if m.type in ['error','warning'] and 'ERR_INTERNET' not in m.text else None)
  p.add_init_script('localStorage.setItem("zhiyuan-roam-v1",JSON.stringify({quality:1}))')
  p.goto(((d if name=='Zhiyuan_Dawn' else d.parent/'master')/(name+'.html')).as_uri()+('?time=noon' if noon else ''),wait_until='domcontentloaded')
  p.wait_for_function("['ready','error'].includes(document.body.dataset.renderer)",timeout=70000)
  assert p.evaluate('document.body.dataset.renderer')=='ready',p.evaluate("document.getElementById('startup').textContent")
  print(name,p.evaluate("[gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),solidShaderActive,dockLayer,lakeFirstLayer,gl.getError()]"),flush=True)
  assert p.evaluate('noon')==noon
  print('spawn',p.evaluate('[feet,grounded,flying,settings.fov,gl.getError()]'),flush=True)
  p.evaluate("""()=>{const save=finishScreenshot;finishScreenshot=()=>{save();if(window.take&&phase===8){window.snap=cv.toDataURL();window.take=false}}}""")
  poses=[(-126.9,1.73,-19.89,-116.2,.88,-15.1,29),(-127.8,1.46,-6.1,-116.2,.95,-15.9,35),(-115.7,1.85,-23.8,-117.,-.16,-12.75,28),(-110.6,1.83,-23.45,-119.,.65,-14.1,33),(-110.64,1.29,-11.,-118.,1.14,-17.9,34),(-63.,1.65,12.,-14.,2.9,28.,38)]
  for i in (sys.argv[2] if len(sys.argv)>2 else '0123456'):
   if i=='0':
    p.evaluate("()=>{window.snap=null;window.take=true;resetExposure()}")
   else:
    p.evaluate("""([x,y,z,tx,ty,tz,lens])=>{window.snap=null;window.take=true;resetExposure();cameraFrame=dt=>{fov=2*Math.atan(18/lens*9/16);eye=[x,y,z];const view=norm([tx-x,ty-y,tz-z]),right=norm(cross(view,[0,1,0]));return{e:eye,view,right,up:cross(right,view)}}}""",poses[int(i)-1])
   p.wait_for_function('!!window.snap',timeout=30000)
   print(i,p.evaluate('[eye,cv.width,cv.height,gl.getError()]'),flush=True)
   (d/(((('Noon_' if noon else 'Dawn_') if width==1920 else 'small_')+i)+'.png')).write_bytes(base64.b64decode(p.evaluate('window.snap').split(',')[1]))
  p.close()
 b.close()
