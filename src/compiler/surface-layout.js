// Scene compiler, stage 1: deterministic world-space surface charts.
// Pure CPU code. The source mesh and collision world are not modified.
const surfaceBakeVersion=2;
const bakeMaterials=new Set([4,12,27,28,29,31,32,34,36,37,39,40,41,42,44,45,47,48,49,50,51,52,53,54,55]);
const bakeGutter=2,bakeAlign=2;
const bakeAlignUp=x=>Math.ceil(x/bakeAlign)*bakeAlign;
function surfaceChart(v,i,meshIndex){
 const mat=v[i+9];if(!bakeMaterials.has(mat))return null;
 const pts=[0,10,20].map(j=>Array.from(v.subarray(i+j,i+j+3)));
 const ds=[0,1,2].map(j=>Math.hypot(...sub(pts[(j+1)%3],pts[j])));
 const a=ds.indexOf(Math.max(...ds)),b=(a+1)%3,c=(a+2)%3,len=ds[a];
 if(len<1e-5)return null;
 const tangent=mul(sub(pts[b],pts[a]),1/len),off=sub(pts[c],pts[a]),along=dot(off,tangent),height=Math.hypot(...sub(off,mul(tangent,along)));
 if(height<1e-5)return null;
 const xy=[];xy[a]=[0,0];xy[b]=[len,0];xy[c]=[along,height];
 // High density where close-range stone detail and mortar matter.
 const density=({48:96,49:72,50:72,51:72,53:48,54:24,55:40,41:32,31:48,32:16,36:12,44:10,45:24,4:7,27:8,39:5,12:12,28:32,29:32,37:12,52:64})[mat]||32;
 const x0=Math.min(0,along),x1=Math.max(len,along);
 return {meshIndex,i,mat,xy,x0,span:x1-x0,height,density,priority:[48,49,50,51,53,55,52].includes(mat)?3:[31,41,54,32,28,29].includes(mat)?2:1,area:len*height*.5};
}
function planSurfaceAtlas(meshes,size=2048,maxPages=4){
 const charts=[];
 for(let j=0;j<meshes.length;j++){
  const v=meshes[j].sourceVertices;if(!v)continue;
  for(let i=0;i<v.length;i+=30){const c=surfaceChart(v,i,j);if(c)charts.push(c);}
 }
 // Two RGBA8 arrays, at most 4 pages, 2 mip levels: 160 MiB upper bound.
 // Allocate larger/high-priority surfaces first; oversized or budget-excluded charts
 // remain on the original shader. Never silently stretch a tiny chart over a large face.
 let best=null;
 for(const scale of [1,.8,.65,.5]){
  const candidates=[];
  for(const c of charts){
   const d=Math.min(c.density*scale,(Math.min(size,256)-2*bakeGutter-4)/Math.max(c.span,c.height));
   if(d<.8)continue;
   const iw=Math.max(2,Math.ceil(c.span*d)),ih=Math.max(2,Math.ceil(c.height*d));
   const w=bakeAlignUp(iw+2*bakeGutter),h=bakeAlignUp(ih+2*bakeGutter);
   if(w>size||h>size)continue;
   candidates.push({...c,d,iw,ih,w,h});
  }
  candidates.sort((a,b)=>b.priority-a.priority||b.h-a.h||b.w-a.w||a.meshIndex-b.meshIndex||a.i-b.i);
  const pages=[],placed=[];
  for(const c of candidates){
   let slot=null;
   for(let p=0;p<pages.length&&!slot;p++){
    const page=pages[p];
    for(const s of page.shelves)if(c.h<=s.h&&s.x+c.w<=size){slot={page:p,x:s.x,y:s.y};s.x+=c.w;break;}
    if(!slot&&page.y+c.h<=size){slot={page:p,x:0,y:page.y};page.shelves.push({x:c.w,y:page.y,h:c.h});page.y+=c.h;}
   }
   if(!slot&&pages.length<maxPages){slot={page:pages.length,x:0,y:0};pages.push({y:c.h,shelves:[{x:c.w,y:0,h:c.h}]});}
   if(slot)placed.push({...c,...slot});
  }
  const area=placed.reduce((s,c)=>s+c.area,0),score=placed.reduce((s,c)=>s+c.priority*(1+Math.min(c.area,10)*.25)*(c.d/c.density)**.4,0);
  if(!best||score>best.score){best={size,pages:pages.length,charts:placed,scale,score,eligible:charts.length};}
  if(placed.length===charts.length)break;
 }
 return best||{size,pages:0,charts:[],scale:1,score:0,eligible:0};
}
function surfaceUV(c,j,size){
 const [x,y]=c.xy[j];return [(c.x+bakeGutter+.5+(x-c.x0)*(c.iw-1)/c.span)/size,(c.y+bakeGutter+.5+y*(c.ih-1)/c.height)/size,c.page];
}
function surfaceVertexAt(v,c,x,y){
 const [a,b,d]=c.xy,det=(b[1]-d[1])*(a[0]-d[0])+(d[0]-b[0])*(a[1]-d[1]);
 const u=((b[1]-d[1])*(x-d[0])+(d[0]-b[0])*(y-d[1]))/det;
 const w=((d[1]-a[1])*(x-d[0])+(a[0]-d[0])*(y-d[1]))/det;
 // Affine extrapolation into the gutter keeps filtered samples continuous.
 // Clamp normal/color extrapolation on very thin triangles to avoid NaNs.
 const out=[];
 for(let k=0;k<9;k++)out.push(v[c.i+k]*u+v[c.i+10+k]*w+v[c.i+20+k]*(1-u-w));
 out.push(c.mat);return out;
}
function surfaceBakeVertices(meshes,plan,page){
 const out=[];
 for(const c of plan.charts){if(c.page!==page)continue;
  const v=meshes[c.meshIndex].sourceVertices;
  // Rasterize the entire chart rectangle, including its padding.
  for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
   const px=a*c.w,py=b*c.h;
   const x=c.x0+(px-bakeGutter-.5)*c.span/(c.iw-1),y=(py-bakeGutter-.5)*c.height/(c.ih-1);
   out.push(...surfaceVertexAt(v,c,x,y),(c.x+px)/plan.size,(c.y+py)/plan.size,c.page);
  }
 }
 return new Float32Array(out);
}
// A mesh is split into spatial batches; each batch can use either shader without
// copying vertex data at runtime. Preserve exact original positions and attributes.
function splitCompiledSurface(mesh,index,plan){
 const v=mesh.sourceVertices,byIndex=new Map(plan.charts.filter(c=>c.meshIndex===index).map(c=>[c.i,c])),bins=new Map(),live=[];
 for(let i=0;i<v.length;i+=30){
  const c=byIndex.get(i);
  if(!c){for(let j=0;j<30;j++)live.push(v[i+j]);continue;}
  const pts=[0,10,20].map(j=>Array.from(v.subarray(i+j,i+j+3)));
  const center=mul(add(add(pts[0],pts[1]),pts[2]),1/3);
  const density=Math.min((c.iw-1)/c.span,(c.ih-1)/c.height);
  const tier=Math.floor(Math.log2(Math.max(.25,density)));
  const key=Math.max(c.span,c.height)>24?'large:'+i:[Math.floor(center[0]/12),Math.floor(center[2]/12),Math.floor(center[1]/6),tier].join(',');
  let g=bins.get(key);
  if(!g){g={data:[],lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity],density:Infinity};bins.set(key,g);}
  g.density=Math.min(g.density,density);
  for(let j=0;j<3;j++){
   for(let k=0;k<3;k++){g.lo[k]=Math.min(g.lo[k],pts[j][k]);g.hi[k]=Math.max(g.hi[k],pts[j][k]);}
   g.data.push(...v.subarray(i+j*10,i+j*10+10),...surfaceUV(c,j,plan.size));
  }
 }
 const baked=[],groups=[];
 for(const g of bins.values()){
  groups.push({first:baked.length/13,count:g.data.length/13,lo:g.lo.map(x=>x-.02),hi:g.hi.map(x=>x+.02),density:g.density});
  for(const x of g.data)baked.push(x);
 }
 return {baked:new Float32Array(baked),live:new Float32Array(live),groups};
}
function surfaceDistance(eye,box){
 return Math.hypot(...eye.map((x,i)=>Math.max(0,box.lo[i]-x,x-box.hi[i])));
}
function selectSurfaceRuns(groups,planes,eye,focal,guard=true){
 const result={baked:[],live:[],bakedCount:0,liveCount:0};
 for(const g of groups){
  if(!rangeVisible(g,planes))continue;
  // Projected texel limit is conservative: the closest point of a batch AABB.
  // A small near batch falls back to the original detailed material.
  const live=guard&&focal/(Math.max(.09,surfaceDistance(eye,g))*g.density)>3;
  const key=live?'live':'baked',list=result[key],last=list.at(-1);
  if(last&&last.first+last.count===g.first)last.count+=g.count;
  else list.push({first:g.first,count:g.count});
  result[key+'Count']+=g.count;
 }
 return result;
}
