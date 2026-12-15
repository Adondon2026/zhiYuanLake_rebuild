"""Measure paired shoreline draw times in the same WebGL2 context (Edge on Windows).

Run after python tools/build.py --single. Draw counts and GPU timer results cover
the solid pass only, including the dock, bridge and terrain. Pass --frames to
measure completed frames in a separate run without query or draw instrumentation.
"""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

RUN = """async()=>{
 const ext=gl.getExtension("EXT_disjoint_timer_query_webgl2");
 if(!ext || !shoreDetail || bakedWorld)throw Error('Need GPU timer and default renderer');
 const begin=responsiveBegin,draw=renderSolidGeometry,finish=finishScreenshot;
 const candidate=shoreDetail,pending=[],stats={};
 const views={dock:[-109,-6,.56],bay:[-109,9,.275],bridge:[-58,49,-1.54]};
 let key='',step=-1,done=null,tris=0,measuring=false;
 const drawElements=gl.drawElements.bind(gl);
 gl.drawElements=(mode,count,type,offset)=>{
   if(measuring)tris+=count/3;drawElements(mode,count,type,offset)
 };
 const drawArrays=gl.drawArrays.bind(gl),drawElementsInstanced=gl.drawElementsInstanced.bind(gl);
 gl.drawArrays=(mode,first,count)=>{if(measuring)tris+=count/3;drawArrays(mode,first,count)};
 gl.drawElementsInstanced=(mode,count,type,offset,n)=>{
   if(measuring)tris+=count*n/3;drawElementsInstanced(mode,count,type,offset,n)
 };
 responsiveBegin=now=>{
   const b=begin(now);detailBudget=.45;directMotion=true;mirrorScale=.5;shrubRange=11;
   return b
 };
 voyageCamera=()=>{
   const [x,z,h]=views[key]||views.dock;
   const t=step%80,a=h+.0016*t,k=-.058;
   fov=.87;eye=[x+t*.021,1.52,z+.02*t];
   const view=[-Math.sin(a)*Math.cos(k),Math.sin(k),-Math.cos(a)*Math.cos(k)];
   const right=[Math.cos(a),0,-Math.sin(a)];
   return {e:eye,view,right,up:cross(right,view)}
 };
 renderSolidGeometry=(...args)=>{
   if(!done||step<12)return draw(...args);
   const q=gl.createQuery(),label=key+(shoreDetail?' reduced':' full')+(args[5]?' mirror':' main');
   gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
   tris=0;measuring=true;draw(...args);measuring=false;
   gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push({q,label,tris});
 };
 finishScreenshot=()=>{
   finish();
   if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
     while(pending.length)gl.deleteQuery(pending.shift().q);
   }
   while(pending.length&&gl.getQueryParameter(pending[0].q,gl.QUERY_RESULT_AVAILABLE)){
     const {label,q,tris}=pending.shift(),ms=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
     gl.deleteQuery(q);
     (stats[label]??=[]).push([ms,tris]);
   }
   if(done&&++step>=80){const resolve=done;done=null;resolve()}
 };
 for(const name in views){
   for(const selected of [null,candidate,candidate,null]){
     key=name;step=0;shoreDetail=selected;clearMirrorPose();
     await new Promise(resolve=>done=resolve);
   }
 }
 await new Promise(r=>setTimeout(r,250));
 if(gl.getError()!==0)throw Error("WebGL error");
 const result={};
 for(const [label,rows] of Object.entries(stats)){
   const median=i=>rows.map(r=>r[i]).sort((a,b)=>a-b)[Math.floor(rows.length/2)];
   result[label]=[rows.length,Number(median(0).toFixed(3)),median(1)];
 }
 return result;
}"""

# Same process and renderer, without readback, draw interception or GPU queries.
# Alternate the two modes to reduce the impact of shader warm-up and clock changes.
FRAMES = """async()=>{
 const begin=responsiveBegin,detail=shoreDetail;
 if(!detail||!queueAvailable)throw Error('Need active shore LOD and GPU completion fences');
 const out=[];
 responsiveBegin=now=>{
   const b=begin(now);detailBudget=.45;directMotion=true;mirrorScale=.5;shrubRange=11;
   return b;
 };
 for(const [label,x,z,h] of [['dock',-109,-6,.56],['bay',-109,9,.275],['bridge',-58,49,-1.54]]){
   let start=0;
   voyageCamera=now=>{
     const t=(now-start)*.001,a=h+.145*Math.sin(t*1.8),k=-.058;
     fov=.87;eye=[x+.7*Math.sin(t*1.65),1.52,z+.7*Math.cos(t*1.65)];
     const view=[-Math.sin(a)*Math.cos(k),Math.sin(k),-Math.cos(a)*Math.cos(k)];
     const right=[Math.cos(a),0,-Math.sin(a)];
     return {e:eye,view,right,up:cross(right,view)}
   };
   for(const choice of [null,detail,detail,null]){
     shoreDetail=choice;clearMirrorPose();start=performance.now();
     await new Promise(r=>setTimeout(r,850));
     start=performance.now();const count=completedFrames;
     await new Promise(r=>setTimeout(r,3200));
     const ms=performance.now()-start;
     out.push([label,choice?'coarse':'full',completedFrames-count,Math.round(ms),temporalStats().internal]);
   }
 }
 if(gl.getError()!==0)throw Error("WebGL error");
 return out;
}"""

if __name__ == "__main__":
    path = Path(__file__).resolve().parents[1]/"dist/zhiyuan_lake.html"
    with sync_playwright() as w:
        b = w.chromium.launch(channel="msedge", args=["--use-angle=d3d11","--disable-software-rasterizer"])
        page = b.new_page(viewport={"width":1920,"height":1080}, offline=True)
        page.on("pageerror",lambda error:print(error,flush=True))
        page.add_init_script("localStorage.setItem('zhiyuan-roam-v1',JSON.stringify({quality:1}))")
        page.goto(path.as_uri()+"?voyage=1",wait_until="domcontentloaded")
        page.wait_for_function("document.body.dataset.renderer==='ready'",timeout=60000)
        print(page.evaluate("gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)"),flush=True)
        if "--frames" in sys.argv:
            print("view, mode, completed frames, elapsed ms, internal size",flush=True)
            for row in page.evaluate(FRAMES):
                print(json.dumps(row))
        else:
            print("samples, median GPU ms, median submitted triangles",flush=True)
            print(json.dumps(page.evaluate(RUN),indent=1),flush=True)
        b.close()
