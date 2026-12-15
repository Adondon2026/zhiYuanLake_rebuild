"""Measure frame-to-frame instability in the tree crowns behind the dock.

Run after tools/build.py --single with Playwright Python and Edge installed.
Pass one or more standalone builds. No image readback runs in production.
A high second difference also responds to true detail moving through the
crop, so compare on the same GPU together with the spatial contrast metric.
"""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
run="""async()=> {
 settings.quality=1;
 const count=28,w=960,h=234,pixels=new Uint8Array(w*h*4),L=new Float32Array(w*h),prev=L.slice(),older=L.slice();
 const begin=responsiveBegin;
 responsiveBegin=now=>{const b=begin(now);detailBudget=.45;directMotion=true;mirrorScale=.5;
   // Sample the settled low-budget LOD independently of loading speed.
   if(typeof shrubRange!=='undefined')shrubRange=11;
   return b};
 let step=-15,energy=0,contrast=0,bright=0;
 let done;
 const end=new Promise(r=>done=r);
 voyageCamera=()=>{
   fov=.87;
   const a=.56+(step++)*.25*2*Math.tan(fov*.5)/1080,k=-.085,e=[-109,1.53,-6],
         view=[-Math.sin(a)*Math.cos(k),Math.sin(k),-Math.cos(a)*Math.cos(k)],right=[Math.cos(a),0,-Math.sin(a)];
   eye=e;return {e,view,right,up:cross(right,view)}
 };
 const finish=finishScreenshot;
 finishScreenshot=()=>{
   finish(); if(step<0||step>=count)return;
   gl.readPixels(60,1080-h-180,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   for(let i=0;i<w*h;i++){
     const j=i*4;
     L[i]=.2126*pixels[j]+.7152*pixels[j+1]+.0722*pixels[j+2];
     if(step>=2){
       const diff=Math.abs(L[i]+older[i]-2*prev[i]);
       energy+=diff;
       if(diff>30)bright++;
       if(i%w)contrast+=Math.abs(L[i]-L[i-1]);
     }
   }
   older.set(prev);prev.set(L);
   if(step===count-1){
     const n=(count-2)*w*h;
     done({motion:energy/n,spatial:contrast/n,flashes:bright/n,internal:temporalStats().internal,err:gl.getError()});
   }
 };
 return await Promise.race([end,new Promise((_,fail)=>setTimeout(()=>fail(Error("Motion sample timeout")),30000))]);
}"""
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("builds",nargs="*",type=Path,default=[Path(__file__).resolve().parents[1]/"dist/zhiyuan_lake.html"])
args=parser.parse_args()
with sync_playwright() as w:
 b=w.chromium.launch(channel="msedge",args=["--use-angle=d3d11","--disable-software-rasterizer"])
 for name in args.builds:
  p=b.new_page(viewport=dict(width=1920,height=1080),offline=True)
  p.on("pageerror",lambda e:print("error",e,flush=True))
  p.goto(Path(name).resolve().as_uri()+"?voyage=1",wait_until="domcontentloaded")
  p.wait_for_function("document.body.dataset.renderer==='ready'",timeout=60000)
  status=p.evaluate(run)
  assert status["err"]==0 and status["internal"]==[1382,778],status
  assert status["spatial"]>0,"Empty capture"
  print(name,json.dumps(status),flush=True)
  p.close()
 b.close()
