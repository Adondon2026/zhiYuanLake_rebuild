"""Offline checks of file URLs, the comparison controls and user input."""
from pathlib import Path
from playwright.sync_api import sync_playwright
d=Path(__file__).resolve().parents[2]/'dist/dawn'
with sync_playwright() as engine:
 b=engine.chromium.launch(channel='msedge',args=['--use-angle=d3d11','--disable-software-rasterizer'])
 p=b.new_page(offline=True,viewport={'width':1280,'height':800})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)[:300]))
 p.goto((d/'gallery.html').as_uri())
 for mode in range(5):
  p.select_option('#mode',index=mode)
  for i in (range(6) if mode<2 else (0,2)):
   p.locator('nav button').nth(i).click()
   p.evaluate('()=>Promise.all(Array.from(document.images,i=>i.decode()))')
   assert p.evaluate("()=>Array.from(document.images).every(i=>i.naturalWidth>=1600)")
 p.select_option('#mode',index=0);p.keyboard.press('1')
 p.focus('#split');p.keyboard.press('ArrowLeft')
 assert p.locator('figure').evaluate("f=>f.style.getPropertyValue('--pos')")=='55%'
 p.screenshot(path=str(d/'gallery-check.png'))
 p.set_viewport_size({'width':390,'height':844})
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print('18 image pairs and slider OK',flush=True)
 p.set_viewport_size({'width':1600,'height':900})
 assert p.locator('a.native').get_attribute('href')=='Zhiyuan_Dawn.html?native=1'
 p.locator('a.enter:not(.native):not(.noon)').click()
 p.wait_for_function('document.body.dataset.renderer==="ready"',timeout=75000)
 p.wait_for_function('phase===8',timeout=30000)
 print('landing',p.evaluate('[eye,grounded,gl.getError()]'),flush=True)
 p.mouse.click(760,470)
 p.wait_for_function('document.pointerLockElement===cv',timeout=5000)
 p.keyboard.down('w');p.wait_for_timeout(620);p.keyboard.up('w')
 p.mouse.wheel(0,-210);p.wait_for_timeout(400)
 print('walk & zoom',p.evaluate('[eye,inspectZoom,gl.getError()]'),flush=True)
 assert p.evaluate('feet[0]>-126.6&&inspectZoom>1')
 p.keyboard.press('Space');p.keyboard.press('Space')
 p.keyboard.down('Space');p.wait_for_timeout(420);p.keyboard.up('Space')
 print('flight',p.evaluate('[flying,feet,gl.getError()]'),flush=True)
 assert p.evaluate('flying&&feet[1]>1')
 p.wait_for_timeout(500)
 p.evaluate('window.atFlight=feet.slice()')
 p.keyboard.press('t')
 p.wait_for_function('noon&&!timeBusy&&waterHeld',timeout=30000)
 assert p.evaluate("flying&&document.pointerLockElement===cv&&Math.hypot(...sub(atFlight,feet))<.03&&gl.getError()===0")
 p.keyboard.press('e')
 p.click('#settings button[data-sun=dawn]')
 p.wait_for_function('!noon&&!timeBusy&&waterHeld')
 assert p.evaluate("flying&&gl.getError()===0")
 print('Time change during flight & settings OK',flush=True)
 assert not errors,errors
 b.close()
