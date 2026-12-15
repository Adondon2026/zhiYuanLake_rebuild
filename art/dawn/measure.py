"""Offline Edge run for two same-pose screenshots and matched motion intervals."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,sys,json
d=Path(__file__).resolve().parents[2]/'dist/dawn'
switch='--switch' in sys.argv
if switch:sys.argv.remove('--switch')
native='--native' in sys.argv
if native:sys.argv.remove('--native')
auto=switch or native or '--auto' in sys.argv
if '--auto' in sys.argv:sys.argv.remove('--auto')
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',args=['--use-angle=d3d11','--disable-software-rasterizer'])
 for name in sys.argv[1:] or ['Zhiyuan_RT','Zhiyuan_Dawn']:
  p=b.new_page(viewport={'width':1920,'height':1080},offline=True)
  p.on('pageerror',lambda e:print('ERROR',e,flush=True))
  p.on('console',lambda m:print('LOG',m.text[:430],flush=True) if m.type in ['error','warning'] and 'ERR_INTERNET' not in m.text else None)
  p.add_init_script('localStorage.setItem("zhiyuan-roam-v1",JSON.stringify({quality:1}))')
  target=d/'Zhiyuan_Dawn.html' if name in ('Zhiyuan_Dawn','Zhiyuan_Noon') else d.parent/'master'/(name+'.html')
  p.goto(target.as_uri()+'?voyage=1'+('&time=noon' if name=='Zhiyuan_Noon' else '')+('&native=1' if native else ''),wait_until='domcontentloaded')
  p.wait_for_function("['ready','error'].includes(document.body.dataset.renderer)",timeout=70000)
  assert p.evaluate('document.body.dataset.renderer')=='ready',p.evaluate("document.getElementById('startup').textContent")
  if name=='Zhiyuan_Noon':assert p.evaluate('noon')
  print(name,p.evaluate("[gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),solidShaderActive,dockLayer,lakeFirstLayer,gl.getError()]"),flush=True)
  if not auto:p.evaluate("""()=>{const begin=responsiveBegin;responsiveBegin=now=>{const ok=begin(now);detailBudget=.45;directMotion=true;shrubRange=11;mirrorScale=.5;return ok};
   """)
  p.evaluate("""()=>{const save=finishScreenshot;finishScreenshot=()=>{save();if(window.take){window.snap=cv.toDataURL();window.take=false}}}""")
  for period in (['Zhiyuan_Dawn','Zhiyuan_Noon','Zhiyuan_Dawn','Zhiyuan_Noon'] if switch else [name]):
   if switch:
    p.evaluate('flag=>changePeriod(flag)',period=='Zhiyuan_Noon')
    assert p.evaluate('noon')==(period=='Zhiyuan_Noon')
    print('Live',period,flush=True)
   for index,(x,y,z,tx,ty,tz,lens) in enumerate([(-126.9,1.73,-19.89,-116.2,.88,-15.1,29),(-115.7,1.85,-23.8,-117.,-.16,-12.75,28)]):
    print(index,p.evaluate("""async([x,y,z,tx,ty,tz,lens])=>{
     let t=performance.now();const a=Math.atan2(x-tx,z-tz),k=Math.atan2(ty-y,Math.hypot(x-tx,z-tz));
     voyageCamera=now=>{
      const f=(now-t)*.001;const h=a+(window.take?0:.12*Math.sin(f*1.65));
      fov=2*Math.atan(18/lens*9/16);eye=[x+(window.take?0:.57*Math.sin(f*1.24)),y,z];
      const view=[-Math.sin(h)*Math.cos(k),Math.sin(k),-Math.cos(h)*Math.cos(k)],right=[Math.cos(h),0,-Math.sin(h)];
      return {e:eye,view,right,up:cross(right,view)}};
     await new Promise(r=>setTimeout(r,1900));t=performance.now();const n=completedFrames;submittedIntervals.length=0;
     const sizes={};const poll=setInterval(()=>{const k=temporalStats().internal.join('x');sizes[k]=(sizes[k]||0)+1},100);
     await new Promise(r=>setTimeout(r,4000));clearInterval(poll);window.snap=null;window.take=true;
     return [(completedFrames-n)*1000/(performance.now()-t),metric(submittedIntervals),temporalStats().internal,sizes,gl.getError()]}""",[x,y,z,tx,ty,tz,lens]),flush=True)
    p.wait_for_function('!!window.snap',timeout=10000)
    (d/(('Native' if native else 'Auto' if auto else '')+period+str(index)+'.png')).write_bytes(base64.b64decode(p.evaluate('window.snap').split(',')[1]))
  p.close()
 b.close()
