import {readFileSync,writeFileSync} from 'node:fs';
import {SIMULATED_EXTRA_ROUTES} from '../assets/simulated-route-catalogue.mjs';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {planSimulatedBridges} from '../assets/simulated-road-structures.mjs';
import {planSimulatedBridgeRails} from '../assets/simulated-bridge-rails.mjs';
const fetcher=async url=>({ok:true,json:async()=>JSON.parse(readFileSync(url,'utf8'))});
const idx=JSON.parse(readFileSync(new URL('../assets/simulated-routes/index.json',import.meta.url),'utf8'));
const only=process.argv.slice(2).filter(s=>!s.startsWith('--'));const dumps={};
for(const entry of (process.argv.includes('--derived')?SIMULATED_EXTRA_ROUTES:idx.routes).filter(r=>!only.length||only.some(s=>r.id.includes(s)))){
 const real=await loadSimulatedRoute(entry.id,{fetcher}),points=real.road.map(([x,y,z])=>({x,y,z}));
 const g=real.cells,size=real.size,h=real.h,src=(x,z)=>{const u=Math.max(0,Math.min(g-1e-6,(x+size/2)/60)),v=Math.max(0,Math.min(g-1e-6,(z+size/2)/60)),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*(g+1)+i,w=g+1;return (h[k]*(1-a)+h[k+1]*a)*(1-b)+(h[k+w]*(1-a)+h[k+w+1]*a)*b;};
 const rights=points.map((p,i)=>{const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;return {x:-dz/l,z:dx/l}});
 if(real.loop){const a=points.at(-2),b=points[1],l=Math.hypot(b.x-a.x,b.z-a.z)||1;rights[0]=rights[rights.length-1]={x:-(b.z-a.z)/l,z:(b.x-a.x)/l};}
 for(const detail of [35,75,100]){
  const tg=Math.round(g*(.75+detail/400)),step=size/tg,w=tg+1,H=Float32Array.from({length:w*w},(_,i)=>src(-size/2+(i%w)*step,-size/2+Math.floor(i/w)*step));
  function ground(x,z){const u=(x+size/2)/step,v=(z+size/2)/step,i=Math.min(tg-1,Math.max(0,Math.floor(u))),j=Math.min(tg-1,Math.max(0,Math.floor(v))),a=Math.max(0,Math.min(1,u-i)),b=Math.max(0,Math.min(1,v-j)),k=j*w+i;return a+b<=1?H[k]+(H[k+1]-H[k])*a+(H[k+w]-H[k])*b:H[k+w+1]+(H[k+w]-H[k+w+1])*(1-a)+(H[k+1]-H[k+w+1])*(1-b)};
  const bridges=planSimulatedBridges(points,ground),result=planSimulatedBridgeRails(points,bridges.bridge,{rights}),active=bridges.bridge.slice(1).reduce((a,v,i)=>a+(v||bridges.bridge[i]?1:0),0),stats={route:entry.id,detail,active,panels:result.panels.length,posts:result.posts.length,proposed:result.proposed,omitted:result.omitted};
  stats.retainedM=result.panels.reduce((sum,{a,b})=>sum+Math.hypot(b.x-a.x,b.z-a.z),0);stats.targetM=points.slice(1).reduce((sum,p,i)=>sum+(bridges.bridge[i]||bridges.bridge[i+1]?2*Math.hypot(p.x-points[i].x,p.z-points[i].z):0),0);console.log(JSON.stringify(stats)); if(process.argv.includes('--dump'))dumps[entry.id+'-'+detail]={points,rights,rails:result};
 }
}
if(process.argv.includes('--dump'))writeFileSync(process.env.RAIL_AUDIT_OUTPUT??'rail-clearance-output.json',JSON.stringify(dumps));
