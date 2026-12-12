function signed(p){return p.reduce((s,a,i)=>{let b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0)/2}
function clean(p){let q=p.filter((v,i)=>!i||Math.hypot(v[0]-p[i-1][0],v[1]-p[i-1][1])>.05);if(q.length>2&&Math.hypot(q[0][0]-q.at(-1)[0],q[0][1]-q.at(-1)[1])<.05)q.pop();return q}
function triangulate(p){let idx=p.map((_,i)=>i);if(signed(p)<0)idx.reverse();let out=[],cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);for(let guard=0;idx.length>3&&guard<p.length*p.length;guard++){let found=false;for(let j=0;j<idx.length;j++){let i=idx[(j+idx.length-1)%idx.length],k=idx[j],l=idx[(j+1)%idx.length],a=p[i],b=p[k],c=p[l];if(cr(a,b,c)<=.00001)continue;if(idx.some(h=>h!==i&&h!==k&&h!==l&&cr(a,b,p[h])>=0&&cr(b,c,p[h])>=0&&cr(c,a,p[h])>=0))continue;out.push([i,k,l]);idx.splice(j,1);found=true;break}if(!found)break}if(idx.length===3)out.push(idx);return out}
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){let a=p[i],b=p[j];if((a[1]>z)!=(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit}return hit}
let main,skyP,empty,shoreWorld,farGround,floatMesh,water,satellite,bankProfile;
let treeCards=null,landscapeCards=null;const distantTrees=new Set();
let clock=0,pos=0,timerExt=null,queries=[],gpuMs=null;
const zero=[0,0,0], trialB=true;
