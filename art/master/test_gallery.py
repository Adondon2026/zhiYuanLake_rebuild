from pathlib import Path
from playwright.sync_api import sync_playwright
d=Path(__file__).resolve().parents[2]/'dist/master'
with sync_playwright() as w:
    b=w.chromium.launch(channel='msedge',args=['--disable-gpu'])
    p=b.new_page(viewport=dict(width=1280,height=800),offline=True)
    p.goto((d/'gallery.html').as_uri())
    seen=set()
    for i in range(6):
        p.locator('nav button').nth(i).click()
        for button in p.locator('section button:enabled').all():
            button.click()
            src=p.locator('img').evaluate('async e=>{await e.decode();if(e.naturalWidth<1600)throw Error(e.src);return e.src}')
            seen.add(src)
    assert len(seen)==10
    p.keyboard.press("ArrowRight")
    assert p.locator('img').get_attribute('src')=='Lake_1.png'
    for a in p.locator('header a').all():
        assert (d/a.get_attribute('href')).exists()
    p.screenshot(path=str(d/'gallery-check.png'))
    print('All 10 images, camera keys and launch targets verified.')
    b.close()
