// Exact Azure/Crown n0 fan backing, sharing the existing earth-and-stone support
// owner. Replace overlapping local support faces; never alter road geometry or
// terrain itself. No fallback on an unexpected graph or overlapping foreign road.
import {subtractPavementTriangle} from './road-corridor.js?v=7';
import {triangleHeightAt} from './ride-surface.js?v=35';
const SPECS={azure:{x:12608.007625797622,z:-20819.15724313433,y:7.2375892414068455,bridge:9450.910463547767,shore:5508.242628829396},crown:{x:-5406.804833913164,z:-20838.08915930496,y:14.22505797325897,bridge:9040.233084347308,shore:5477.515256734044}};
const LIFT=.105,MAX_TOE=3.6,MAX_GAP=2.4,EPS=1e-6;
const xyz=(x,y,z)=>[x,y,z,x/4,z/4,0];
const area=(a,b,c)=>(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
const box=t=>[Math.min(...t.map(p=>p[0])),Math.min(...t.map(p=>p[2])),Math.max(...t.map(p=>p[0])),Math.max(...t.map(p=>p[2]))];
const overlap=(a,b)=>a[0]<b[2]+EPS&&a[2]+EPS>b[0]&&a[1]<b[3]+EPS&&a[3]+EPS>b[1];
const triangles=s=>{const out=[];for(let i=0;i<s.indices.length;i+=3){const t=[];for(let j=0;j<3;j++){const k=s.indices[i+j];t.push([s.positions[3*k],s.positions[3*k+1],s.positions[3*k+2],s.uv[2*k],s.uv[2*k+1],s.stoneWeights[k]]);}out.push(t);}return out;};
function mesh(id,faces,old={}){const pos=[],uv=[],stone=[],indices=[],by=new Map();for(let t of faces){if(Math.abs(area(...t))<EPS)continue;if(area(...t)>0)t=[t[0],t[2],t[1]];for(const p of t){const q=p.map(Math.fround),k=q.join(':');if(!by.has(k)){by.set(k,pos.length/3);pos.push(...q.slice(0,3));uv.push(...q.slice(3,5));stone.push(q[5]>=.5?1:0);}indices.push(by.get(k));}}return {...old,segmentId:id,positions:Float32Array.from(pos),uv:Float32Array.from(uv),stoneWeights:Uint8Array.from(stone),indices:pos.length/3>65535?Uint32Array.from(indices):Uint16Array.from(indices)};}
function subdivide(points,step=.35){const out=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/step));for(let j=0;j<n;j++){const t=j/n;out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]);}}return out;}
export function planSwiftFanBacking({area:which,graph,hubs,supports,index,groundHeight,onReject=()=>{}}){
 const reject=(reason,detail)=>{onReject({reason,...detail});return null;};
 const spec=SPECS[which],id='scenicloop-'+which+'-n0',hub=hubs.get(id);if(!spec||!hub||!hub.shaped||hub.radius!==14||hub.flat!==22||hub.patch?.length!==72||Math.hypot(hub.x-spec.x,hub.z-spec.z)>.002||Math.abs(hub.y-spec.y)>.002)return reject('hub');
 const ids=new Set(['scenicloop-'+which+'-0','scenicloop-'+which+'-3','scenicloop-'+which+'-water-bridge',...(which==='crown'?['sceniclink-snowridge-crown-east']:[])]),incident=graph.segments.filter(e=>e.from===id||e.to===id);if(incident.length!==ids.size||!incident.every(e=>ids.has(e.id))||which==='crown'&&Math.abs(incident.find(e=>e.id==='sceniclink-snowridge-crown-east')?.lengthMeters-7828.159388627261)>1e-7)return reject('incident');const bridge=incident.find(e=>e.id.endsWith('-water-bridge')),shore=incident.find(e=>e.id.endsWith('-3'));if(Math.abs(bridge?.lengthMeters-spec.bridge)>1e-7||Math.abs(shore?.lengthMeters-spec.shore)>1e-7||!bridge?.[which+'SupportedBridge'])return reject('bridge');
 const original=hub.patch.map(p=>p.slice(0,3)),center=xyz(hub.x,hub.y-LIFT,hub.z),base=subdivide(original),ring=[];let maxRaise=0,maxReach=0;
 // All near-road geometry is source-certified. Any unrelated road within the
 // bounded fan/shoulder envelope means this is not the known dry junction.
 const R=19;if(index?.queryRect&&index.points){for(const i of index.queryRect(hub.x-R,hub.z-R,hub.x+R,hub.z+R)){const a=index.points[i],b=index.points[i+1];if(a&&b&&!ids.has(a.segmentId)){const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((hub.x-a.x)*dx+(hub.z-a.z)*dz)/(dx*dx+dz*dz||1)));if(Math.hypot(a.x+dx*t-hub.x,a.z+dz*t-hub.z)<R+4)return reject('foreign-road',{id:a.segmentId});}}}
 const localBox=[hub.x-R,hub.z-R,hub.x+R,hub.z+R],near=[];for(const s of supports){if(!ids.has(s.segmentId))continue;for(const t of triangles(s))if(overlap(box(t),localBox))near.push(t);}
 const oldHeight=(x,z)=>{let y;for(const t of near){const h=triangleHeightAt(...t,x,z);if(Number.isFinite(h))y=y===undefined?h:Math.max(y,h);}return y;};
 // The top is literally the existing fan cap minus the exact .105m layer
 // used by ordinary arm support. At the outer toe, match existing arm support
 // where present; otherwise enter real ground below its visible surface.
 for(const a of base){const x=a[0],z=a[2],top=a[1]-LIFT,g=groundHeight(x,z);if(!Number.isFinite(g)||top-g>MAX_GAP||g>top+.15)return reject('fan-ground',{x,z,g,top});maxRaise=Math.max(maxRaise,top-g);const dx=x-hub.x,dz=z-hub.z,d=Math.hypot(dx,dz),reach=Math.min(MAX_TOE,Math.max(2.8,(top-g)*1.8));const ox=x+dx/d*reach,oz=z+dz/d*reach,og=groundHeight(ox,oz),old=oldHeight(ox,oz);if(!Number.isFinite(og)||Number.isFinite(old)&&old>hub.y-.04)return reject('outer-support',{ox,oz,og,old,cap:hub.y});let y=Math.max(og-.045,old??-Infinity);if(y>hub.y-.04)return reject('outer-ground',{ox,oz,y,cap:hub.y});maxReach=Math.max(maxReach,reach);ring.push({inner:xyz(x,top,z),outer:xyz(ox,y,oz)});}
 const footprint=ring.map(p=>p.outer),footFaces=footprint.map((p,i)=>[center,p,footprint[(i+1)%footprint.length]]),footBoxes=footFaces.map(box),faces=[];
 for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];faces.push([center,a.inner,b.inner],[a.inner,a.outer,b.outer],[a.inner,b.outer,b.inner]);}
 // The old supports and new patch must have disjoint projected ownership.
 const out=[];let changed=0,clipped=0;for(const s of supports){let hit=false,newFaces=[];if(!ids.has(s.segmentId)){
  const b=[Infinity,Infinity,-Infinity,-Infinity];for(let i=0;i<s.positions.length;i+=3){const x=s.positions[i],z=s.positions[i+2];b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],z);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],z);}
  if(overlap(b,localBox))for(const t of triangles(s)){const bb=box(t);if(!overlap(bb,localBox))continue;for(let j=0;j<footFaces.length;j++){if(!overlap(bb,footBoxes[j]))continue;const original=Math.abs(area(...t));const rest=subtractPavementTriangle(t,footFaces[j],false).reduce((sum,p)=>sum+p.slice(1,-1).reduce((a,v,k)=>a+Math.abs(area(p[0],v,p[k+2])),0),0);if(original-rest>1e-5)return reject('foreign-support',{id:s.segmentId});}}
  out.push(s);continue;
 }for(const t of triangles(s)){const bb=box(t);if(!overlap(bb,localBox)){newFaces.push(t);continue;}let parts=[t];for(let j=0;j<footFaces.length;j++){if(!overlap(bb,footBoxes[j]))continue;parts=parts.flatMap(p=>subtractPavementTriangle(p,footFaces[j],false));if(!parts.length)break;}if(parts.length===1&&parts[0]===t){newFaces.push(t);continue;}hit=true;clipped++;for(const p of parts)for(let k=1;k+1<p.length;k++)newFaces.push([p[0],p[k],p[k+1]]);}if(hit){changed++;if(newFaces.length)out.push(mesh(s.segmentId,newFaces,s));}else out.push(s);}
 const patch=mesh('swift-fan-backing-'+which,faces,{from:0,to:0,supported:faces.length,omitted:0});if(!patch.indices.length)return reject('empty');
 const slope=([a,b,c])=>{const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]),nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];return Math.hypot(nx,nz)/Math.max(1e-10,Math.abs(ny));};const maxSlope=Math.max(...faces.map(slope));if(!Number.isFinite(maxSlope)||maxSlope>1.45)return reject('toe-slope',{maxSlope});
 const heightAt=(x,z)=>{let y;for(const t of faces){const h=triangleHeightAt(...t,x,z);if(Number.isFinite(h))y=y===undefined?h:Math.max(y,h);}return y;};
 return {supports:[...out,patch],patch,faces,footprint,heightAt,stats:{area:which,triangles:patch.indices.length/3,clipped,changed,maxRaise,maxReach,maxSlope,scopeRadius:Math.max(...footprint.map(p=>Math.hypot(p[0]-hub.x,p[2]-hub.z))),roadChanged:false,terrainChanged:false}};
}
