from playwright.sync_api import sync_playwright
import glob, os, shutil
B="http://127.0.0.1:3312"; V="/tmp/vid"; shutil.rmtree(V,ignore_errors=True)
CUR="""(()=>{const c=document.createElement('div');c.style.cssText='position:fixed;z-index:99999;width:22px;height:22px;margin:-3px 0 0 -3px;pointer-events:none;left:-50px;top:-50px;transition:transform .12s';
c.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 2l15 9-6.5 1.5L8 19z" fill="#111827" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
document.documentElement.append(c);addEventListener('mousemove',e=>{c.style.left=e.clientX+'px';c.style.top=e.clientY+'px'},true);
addEventListener('mousedown',()=>c.style.transform='scale(.8)',true);addEventListener('mouseup',()=>c.style.transform='',true);})()"""
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={"width":1280,"height":800},record_video_dir=V,record_video_size={"width":1280,"height":800})
    ctx.add_init_script(CUR)
    pg=ctx.new_page()
    def glide(sel, steps=18):
        box=pg.locator(sel).first.bounding_box(); pg.mouse.move(box["x"]+box["width"]/2, box["y"]+box["height"]/2, steps=steps)
    def click(sel, after=1300): glide(sel); pg.wait_for_timeout(250); pg.locator(sel).first.click(); pg.wait_for_timeout(after)
    pg.goto(B); pg.evaluate("document.getElementById('greet').textContent='Good morning!'"); pg.mouse.move(700,500); pg.wait_for_timeout(1500)
    click(".recent-card >> nth=0", 2200)
    click("#lecLangs [data-lang=he]", 2400)
    click("#lecLangs [data-lang=ar]", 2400)
    click("#lecLangs [data-lang=en]", 1400)
    click("[data-tab=practice]", 900)
    click(".q >> nth=0 >> .opt >> nth=0", 1800)
    click("[data-tab=ask]", 2600)
    ctx.close(); b.close()
print(glob.glob(V+"/*"))
