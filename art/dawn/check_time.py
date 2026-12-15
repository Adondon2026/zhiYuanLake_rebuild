"""Offline Edge run for two same-pose screenshots and matched motion intervals."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,sys,json
d=Path(__file__).resolve().parents[2]/'dist/dawn'
width=int(sys.argv[1]) if len(sys.argv)>1 else 1920
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',args=['--use-angle=d3d11','--disable-software-rasterizer'])
 for name in ['Zhiyuan_Dawn']:
  p=b.new_page(viewport={'width':width,'height':width*9//16},offline=True)
  p.on('pageerror',lambda e:print('ERROR',str(e)[:300],flush=True))
  p.on('console',lambda m:print('LOG',m.text[:430],flush=True) if m.type in ['error','warning'] and 'ERR_INTERNET' not in m.text else None)
  p.add_init_script('localStorage.setItem("zhiyuan-roam-v1",JSON.stringify({quality:1}))')
  p.goto(((d if name=='Zhiyuan_Dawn' else d.parent/'master')/(name+'.html')).as_uri()+('?time=noon' if 'noon' in sys.argv else ''),wait_until='domcontentloaded')
  p.wait_for_function("['ready','error'].includes(document.body.dataset.renderer)",timeout=70000)
  assert p.evaluate('document.body.dataset.renderer')=='ready',p.evaluate("document.getElementById('startup').textContent")
  print(name,p.evaluate("[gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),solidShaderActive,dockLayer,lakeFirstLayer,gl.getError()]"),flush=True)
  print('spawn',p.evaluate('[feet,grounded,flying,settings.fov,gl.getError()]'),flush=True)
  p.wait_for_function('phase===8')
  assert p.evaluate('''()=>[shoreWorld,quayMeshes[1]].every(m=>{gl.bindVertexArray(m.vao);return gl.getVertexAttrib(6,gl.VERTEX_ATTRIB_ARRAY_ENABLED)})'''), 'Missing light UVs'
  print(p.evaluate('[document.body.dataset.time,photographicSun(),gl.getError()]'),flush=True)
  p.screenshot(path=str(d/'period-start.png'))
  p.evaluate("""()=>{window.originalState=[gl,cv,shoreWorld,water,feet.slice(),heading,angle];window.times=[]}""")
  for i in range(4):
   before=p.evaluate('noon')
   p.evaluate('window.timeStart=performance.now()')
   if i==0:p.click('button[data-sun="'+('dawn' if before else 'noon')+'"]')
   else:p.keyboard.press('t')
   p.wait_for_function('!timeBusy&&phase===8',timeout=40000)
   report=p.evaluate("""()=>[noon,performance.now()-window.timeStart,photographicSun(),solidShaderActive,gl.getError(),originalState[0]===gl&&originalState[1]===cv&&originalState[2]===shoreWorld&&originalState[3]===water&&JSON.stringify(originalState.slice(4))===JSON.stringify([feet,heading,angle]),document.querySelector('#period-message').textContent]""")
   print('Switch',i,report,flush=True)
   assert report[0]!=before and report[3] and report[4]==0 and report[5]
   assert p.evaluate('''()=>[...timePrograms.entries()].every(([p,k])=>gl.getUniform(p,k)===+noon)''')
   p.wait_for_function('waterHeld')
   if i<2:p.screenshot(path=str(d/('period-'+str(i)+'.png')))
  b.close()
