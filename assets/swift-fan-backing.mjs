// Exact Azure/Crown n0 fan backing, sharing the existing earth-and-stone support
// owner. Replace overlapping local support faces; never alter road geometry or
// terrain itself. No fallback on an unexpected graph or overlapping foreign road.
import {subtractPavementTriangle} from './road-corridor.js?v=7';
import {triangleHeightAt} from './ride-surface.js?v=35';
const SPECS={azure:{x:12608.007625797622,z:-20819.15724313433,y:7.2375892414068455,bridge:9450.910463547767,shore:5508.242628829396,middle:5385.10670696998,arm:5336.057062813597,patchFingerprint:"f39c770b",counts:[3494,1881,1932,1863]},crown:{x:-5406.804833913164,z:-20838.08915930496,y:14.22505797325897,bridge:9040.233084347308,shore:5477.515256734044,middle:5508.693725425382,arm:5145.099680348219,patchFingerprint:"99075b82",counts:[3233,1922,1905,1816]}};
const SNOWRIDGE_N0={x:-4937.505934874057,z:-13329.902212111028,y:398.8618358601791,patchFingerprint:'e72e8c16'};
const SNOWRIDGE_N0_SPLIT={...SNOWRIDGE_N0,patchFingerprint:'159b3524'};
const snowridgeN0Spec=graph=>{const edge=graph?.segments?.find(e=>e.id==='sceniclink-snowridge-crown-east');return edge?.snowridgeEastSnowridgeSplit===true?(Array.isArray(edge.mapPoints)&&patchFingerprint(edge.mapPoints.slice(0,37))==='6e66ce18'?SNOWRIDGE_N0_SPLIT:null):SNOWRIDGE_N0;};
const SNOWRIDGE_N3={x:-9028.598967999651,z:-16168.984311109607,y:364.59116624270666,patchFingerprint:'51699f63',maxGap:2.0};
const SNOWRIDGE_EDGES=[
 ['scenicloop-snowridge-3',5310.08030174778,1855,'scenicloop-snowridge-n3','scenicloop-snowridge-n0','snowridge'],
 ['scenicloop-snowridge-0',5742.1668233407545,2001,'scenicloop-snowridge-n0','scenicloop-snowridge-n1','snowridge'],
 ['scenicloop-snowridge-1',5534.03087708573,1924,'scenicloop-snowridge-n1','scenicloop-snowridge-n2','snowridge'],
 ['scenicloop-snowridge-2',5315.127304898352,1849,'scenicloop-snowridge-n2','scenicloop-snowridge-n3','snowridge'],
 ['sceniclink-snowridge-mirage-north',9039.997149072533,3089,'scenicloop-snowridge-n3','scenicloop-mirage-n3',undefined],
 ['sceniclink-snowridge-crown-east',7828.159388627261,2838,'scenicloop-snowridge-n0','scenicloop-crown-n0',undefined]
];
const LIFT=.105,MAX_TOE=3.6,MAX_GAP=2.4,EPS=1e-6;
const xyz=(x,y,z)=>[x,y,z,x/4,z/4,0];
const area=(a,b,c)=>(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
const box=t=>[Math.min(...t.map(p=>p[0])),Math.min(...t.map(p=>p[2])),Math.max(...t.map(p=>p[0])),Math.max(...t.map(p=>p[2]))];
const overlap=(a,b)=>a[0]<b[2]+EPS&&a[2]+EPS>b[0]&&a[1]<b[3]+EPS&&a[3]+EPS>b[1];
const normal=(a,b,c)=>{const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]);return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];};
const unit=n=>{const d=Math.hypot(...n);return d>1e-8?n.map(v=>v/d):[0,1,0];};
const faceCache=new WeakMap();
function triangles(s){if(faceCache.has(s))return faceCache.get(s);const src=s.positions,idx=s.indices,n=new Float32Array(src.length),out=[];
 for(let i=0;i<idx.length;i+=3){const ids=[idx[i],idx[i+1],idx[i+2]],q=ids.map(k=>[...src.slice(3*k,3*k+3)]),cross=normal(...q);for(const k of ids)for(let j=0;j<3;j++)n[3*k+j]+=cross[j];}
 for(let i=0;i<idx.length;i+=3){const t=[];for(let j=0;j<3;j++){const k=idx[i+j],prior=s.renderNormals?.slice(3*k,3*k+3),norm=prior&&prior.every(Number.isFinite)?unit([...prior]):unit([...n.slice(3*k,3*k+3)]);t.push([src[3*k],src[3*k+1],src[3*k+2],s.uv[2*k],s.uv[2*k+1],s.stoneWeights[k],...norm]);}out.push(t);}faceCache.set(s,out);return out;
}
function mesh(id,faces,old={}){const pos=[],uv=[],stone=[],normals=[],indices=[],by=new Map();for(let t of faces){if(Math.abs(area(...t))<EPS)continue;if(area(...t)>0)t=[t[0],t[2],t[1]];for(const p of t){const q=p.map(Math.fround),k=q.join(':');if(!by.has(k)){by.set(k,pos.length/3);pos.push(...q.slice(0,3));uv.push(...q.slice(3,5));stone.push(q[5]);normals.push(...(q.length>=9?unit(q.slice(6,9)):[NaN,NaN,NaN]));}indices.push(by.get(k));}}return {...old,segmentId:id,positions:Float32Array.from(pos),uv:Float32Array.from(uv),stoneWeights:Float32Array.from(stone),renderNormals:Float32Array.from(normals),indices:pos.length/3>65535?Uint32Array.from(indices):Uint16Array.from(indices)};}
function attributesAt(t,x,z){const [a,b,c]=t,d=area(a,b,c),p=[x,0,z];if(Math.abs(d)<EPS)return null;const u=area(a,p,c)/d,v=area(a,b,p)/d;if(u< -EPS||v< -EPS||u+v>1+EPS)return null;return a.map((k,i)=>k+(b[i]-k)*u+(c[i]-k)*v);}
function distanceToEdge(x,z,points){let d=Infinity;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)));d=Math.min(d,Math.hypot(x-a[0]-t*dx,z-a[2]-t*dz));}return d;}
function subdivide(points,step=.35){const out=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/step));for(let j=0;j<n;j++){const t=j/n;out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]);}}return out;}
// Release only for the exact full authored circuit and its physical reverse.
// A friendly name, a partial leg, a race, a free ride or a different graph
// is not permission to change the road support/steering.
const edgeMatches=(edge,id,length,count,from,to,area)=>edge?.id===id&&edge.kind==='connector'&&edge.scenicArea===area&&edge.from===from&&edge.to===to&&Math.abs(edge.lengthMeters-length)<1e-7&&edge.mapPoints?.length===count&&!edge.logicalOnly&&!edge.surfaceSource&&!edge.surfaceRetrace&&!edge.nativePoseAt&&!edge.sharedRoad;
function patchFingerprint(points){let hash=2166136261;for(const p of points)for(const v of p.slice(0,3)){if(!Number.isFinite(v))return null;let m=Math.round(v*1000);for(let n=0;n<4;n++){hash=Math.imul(hash^(m&255),16777619)>>>0;m>>=8;}}return hash.toString(16).padStart(8,'0');}
export function swiftFanAreaForCircuit(circuit,graph,{race=false,trial=false}={}){
 if(race||trial||circuit?.closed!==true||circuit.finishNodeId!==circuit.start||circuit.legs?.length!==3||!Array.isArray(graph?.segments))return null;
 const area=['azure','crown'].find(a=>circuit.start==='scenicloop-'+a+'-n0');if(!area)return null;const p='scenicloop-'+area+'-',spec=SPECS[area],node=[p+'n0',p+'n2',p+'n3',p+'n0'],ids=[p+'water-bridge',p+'2',p+'3'],lengths=[spec.bridge,spec.middle,spec.shore];
 const edge=ids.map(id=>graph.segments.find(e=>e.id===id));if(!edge[0]?.[area+'SupportedBridge']||!edge.every((e,i)=>edgeMatches(e,ids[i],lengths[i],spec.counts[i],node[i],node[i+1],area)))return null;
 if(!Number.isFinite(circuit.distanceMeters)||Math.abs(circuit.distanceMeters-lengths.reduce((sum,v)=>sum+v,0))>1e-7)return null;
 const forward=circuit.legs.every((l,i)=>l.edgeId===ids[i]&&l.reverse===false&&l.fromNodeId===node[i]&&l.toNodeId===node[i+1]&&(l.routeLengthMeters===undefined||l.routeLengthMeters===lengths[i]));
 const reverse=circuit.legs.every((l,i)=>l.edgeId===ids[2-i]&&l.reverse===true&&l.fromNodeId===node[3-i]&&l.toNodeId===node[2-i]&&(l.routeLengthMeters===undefined||l.routeLengthMeters===lengths[2-i]));
 return forward||reverse?area:null;
}
// The n3 backing is a separately audited physical owner; n0 is deliberately
// independently validated; strong terrain sectors stay on their original owners.
export function snowridgeFanAreaForCircuit(circuit,graph,{race=false,trial=false}={}){
 const start='scenicloop-snowridge-n3';if(race||trial||circuit?.closed!==true||circuit.start!==start||circuit.finishNodeId!==start||circuit.legs?.length!==4||!Array.isArray(graph?.segments))return null;
 const rows=SNOWRIDGE_EDGES.slice(0,4);if(!rows.every(row=>edgeMatches(graph.segments.find(e=>e.id===row[0]),...row))||Math.abs(circuit.distanceMeters-rows.reduce((sum,r)=>sum+r[1],0))>1e-7||!Number.isFinite(circuit.distanceMeters))return null;
 const f=circuit.legs.every((l,i)=>l.edgeId===rows[i][0]&&l.reverse===false&&l.fromNodeId===rows[i][3]&&l.toNodeId===rows[i][4]&&(l.routeLengthMeters===undefined||l.routeLengthMeters===rows[i][1]));
 const r=circuit.legs.every((l,i)=>l.edgeId===rows[3-i][0]&&l.reverse===true&&l.fromNodeId===rows[3-i][4]&&l.toNodeId===rows[3-i][3]&&(l.routeLengthMeters===undefined||l.routeLengthMeters===rows[3-i][1]));
 return f||r?'snowridge-n3':null;
}
// Marker-only n0 and physical n3 are separately validated against the actual
// native-proven fan vertices and all connected road owners. A different graph
// or shaped apron cannot inherit these local placement corrections.
export function snowridgeAuditedMarkerHubs(graph,hubs){
 const result=new Map();if(!Array.isArray(graph?.segments))return result;
 for(const [id,spec] of [['scenicloop-snowridge-n0',snowridgeN0Spec(graph)],['scenicloop-snowridge-n3',SNOWRIDGE_N3]]){
  const hub=hubs?.get(id);if(!spec||!hub?.shaped||hub.radius!==14||hub.flat!==22||hub.patch?.length!==72||patchFingerprint(hub.patch)!==spec.patchFingerprint||Math.hypot(hub.x-spec.x,hub.z-spec.z)>.002||Math.abs(hub.y-spec.y)>.002)continue;
  const rows=SNOWRIDGE_EDGES.filter(r=>r[3]===id||r[4]===id),incident=graph.segments.filter(e=>e.from===id||e.to===id);
  if(incident.length===rows.length&&rows.every(row=>edgeMatches(incident.find(e=>e.id===row[0]),...row)))result.set(id,hub);
 }
 return result;
}
// Multiple spatially disjoint fan owners still use one scenery/roadside contact
// function and one ordered shoulder-clip pipeline. Null is an explicit unsafe
// owned contact, never a request to fall through to a different owner.
export function composeSwiftFanOwnerContacts(first,second){
 const contact=key=>(...args)=>{const a=first[key]?.(...args);return a===undefined?second[key]?.(...args):a;};
 return {vergeContact:contact('vergeContact'),plantContact:contact('plantContact'),roadsideContact:contact('roadsideContact'),clipVergeGeometry(id,p,u,c,inds){const a=first.clipVergeGeometry(id,p,u,c,inds),b=second.clipVergeGeometry(id,p,u,c,a?.indices??inds);return a||b?{indices:b?.indices??a.indices,changed:(a?.changed??0)+(b?.changed??0),removed:(a?.removed??0)+(b?.removed??0)}:null;}};
}
export function planSwiftFanBacking({area:which,graph,hubs,supports,index,groundHeight,onReject=()=>{}}){
 const reject=(reason,detail)=>{onReject({reason,...detail});return null;};
 const sectional=which==='snowridge-n0-lip',snow=which==='snowridge-n3',spec=sectional?snowridgeN0Spec(graph):snow?SNOWRIDGE_N3:SPECS[which],id=sectional?'scenicloop-snowridge-n0':snow?'scenicloop-snowridge-n3':'scenicloop-'+which+'-n0',hub=hubs.get(id);if(!spec||!hub||!hub.shaped||hub.radius!==14||hub.flat!==22||hub.patch?.length!==72||patchFingerprint(hub.patch)!==spec.patchFingerprint||Math.hypot(hub.x-spec.x,hub.z-spec.z)>.002||Math.abs(hub.y-spec.y)>.002)return reject('hub');
 let ids;
 if(snow||sectional){const rows=SNOWRIDGE_EDGES.filter(r=>r[3]===id||r[4]===id),incident=graph.segments.filter(e=>e.from===id||e.to===id);ids=new Set(rows.map(r=>r[0]));if(incident.length!==rows.length||!rows.every(row=>edgeMatches(incident.find(e=>e.id===row[0]),...row)))return reject('snowridge-incident');}
 else { ids=new Set(['scenicloop-'+which+'-0','scenicloop-'+which+'-3','scenicloop-'+which+'-water-bridge',...(which==='crown'?['sceniclink-snowridge-crown-east']:[])]);const incident=graph.segments.filter(e=>e.from===id||e.to===id);if(incident.length!==ids.size||!incident.every(e=>ids.has(e.id))||which==='crown'&&Math.abs(incident.find(e=>e.id==='sceniclink-snowridge-crown-east')?.lengthMeters-7828.159388627261)>1e-7)return reject('incident');const p='scenicloop-'+which+'-',bridge=incident.find(e=>e.id===p+'water-bridge'),shore=incident.find(e=>e.id===p+'3'),arm=incident.find(e=>e.id===p+'0'),extra=incident.find(e=>e.id==='sceniclink-snowridge-crown-east');if(!edgeMatches(bridge,p+'water-bridge',spec.bridge,spec.counts[0],id,p+'n2',which)||!edgeMatches(shore,p+'3',spec.shore,spec.counts[2],p+'n3',id,which)||!edgeMatches(arm,p+'0',spec.arm,spec.counts[3],id,p+'n1',which)||!bridge?.[which+'SupportedBridge']||which==='crown'&&!edgeMatches(extra,'sceniclink-snowridge-crown-east',7828.159388627261,2838,'scenicloop-snowridge-n0',id,undefined))return reject('bridge');
 }
 const original=hub.patch.map(p=>p.slice(0,3)),center=xyz(hub.x,hub.y-LIFT,hub.z),base=subdivide(original),ring=[];let maxRaise=0,maxReach=0;
 // All near-road geometry is source-certified. Any unrelated road within the
 // bounded fan/shoulder envelope means this is not the known dry junction.
 const R=19;if(index?.queryRect&&index.points){for(const i of index.queryRect(hub.x-R,hub.z-R,hub.x+R,hub.z+R)){const a=index.points[i],b=index.points[i+1];if(a&&b&&!ids.has(a.segmentId)){const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((hub.x-a.x)*dx+(hub.z-a.z)*dz)/(dx*dx+dz*dz||1)));if(Math.hypot(a.x+dx*t-hub.x,a.z+dz*t-hub.z)<R+4)return reject('foreign-road',{id:a.segmentId});}}}
 const localBox=[hub.x-R,hub.z-R,hub.x+R,hub.z+R],near=[],localSupports=new Set();for(const s of supports){const b=[Infinity,Infinity,-Infinity,-Infinity];for(let i=0;i<s.positions.length;i+=3){const x=s.positions[i],z=s.positions[i+2];b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],z);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],z);}if(!overlap(b,localBox))continue;localSupports.add(s);if(!ids.has(s.segmentId))continue;for(const t of triangles(s))if(overlap(box(t),localBox))near.push(t);}
 const oldAt=(x,z)=>{let best;for(const t of near){const p=attributesAt(t,x,z);if(p&&(!best||p[1]>best[1]))best=p;}return best;}; const oldHeight=(x,z)=>oldAt(x,z)?.[1];
 let footprint,footFaces,faces=[];
 if(sectional){
  // Repair only genuinely deficient fan-lip arcs on the audited closed circuit.
  // The strong existing approaches above the raw 2m guard remain untouched.
  const active=base.map(a=>{const x=a[0],z=a[2],top=a[1]-LIFT,g=groundHeight(x,z),old=oldHeight(x,z);return {a,top,g,old,need:Number.isFinite(old)&&top-old>.15};});
  for(const p of active)if(!Number.isFinite(p.g)||!Number.isFinite(p.old)||p.need&&p.top-p.g>2)return reject('section-ground-or-owner',{x:p.a[0],z:p.a[2],ground:p.g,old:p.old,top:p.top});
  if(!active.some(p=>p.need))return reject('section-no-deficit');
  const seam=(x,z)=>{const a=oldAt(x,z);if(!a)return null;const p=xyz(x,a[1],z);p[5]=a[5];p.push(...unit(a.slice(6,9)));return p;};
  // Inward contact is the actual old arm face, never an invented shelf. The
  // replacement is a thin support strip, not a second pavement or complete cap.
  for(let i=0;i<active.length;i++){
   const p=active[i],prev=active[(i+active.length-1)%active.length],next=active[(i+1)%active.length];
   if(!p.need&&!prev.need&&!next.need){ring.push(null);continue;}
   const x=p.a[0],z=p.a[2],dx=x-hub.x,dz=z-hub.z,d=Math.hypot(dx,dz),nx=dx/d,nz=dz/d;
   // At the new fork, a radial toe can be nearly parallel to a short lip.
   // Blend toward its outward local normal to construct a true shoulder;
   // retain radial inward seam lookup and the same slope/raise/reach guards.
   let tx=nx,tz=nz;if(spec===SNOWRIDGE_N0_SPLIT){const vx=next.a[0]-prev.a[0],vz=next.a[2]-prev.a[2],vl=Math.hypot(vx,vz);if(vl>EPS){let a=-vz/vl,b=vx/vl;if(a*nx+b*nz<0){a=-a;b=-b;}if(a*nx+b*nz>.1){const ux=.65*nx+.35*a,uz=.65*nz+.35*b,L=Math.hypot(ux,uz);tx=ux/L;tz=uz/L;}}}
   if(!p.need){const q=seam(x,z);if(!q)return reject('section-fade-contact',{x,z});
    // The widened authored split has short angular shoulder sectors. Fade
    // through a grounded outer row rather than collapsing a new toe into an
    // adjacent rim (which would form a steep sliver). Keep the existing rim
    // and source material; never extend a strong >2m terrain sector.
    if(spec===SNOWRIDGE_N0_SPLIT&&p.top-p.g<=2){const reach=Math.min(MAX_TOE,Math.max(spec===SNOWRIDGE_N0_SPLIT?3.3:2.8,(p.top-p.g)*(spec===SNOWRIDGE_N0_SPLIT?2.1:1.8))),ox=x+tx*reach,oz=z+tz*reach,og=groundHeight(ox,oz),old=oldAt(ox,oz),y=Math.max(og-.045,old?.[1]??-Infinity);if(Number.isFinite(og)&&y<=hub.y-.04&&y-og<=2){const out=xyz(ox,y,oz);if(old&&Math.abs(y-old[1])<.001){out[5]=old[5];out.push(...unit(old.slice(6,9)));}ring.push({in:q,rim:xyz(x,Math.max(q[1],p.top),z),out});maxReach=Math.max(maxReach,reach);maxRaise=Math.max(maxRaise,p.top-p.g,y-og);continue;}}
    ring.push({in:q,rim:q,out:q});continue;}
   let inside=null;
   for(let back=.10;back<=Math.min(d-.1,2.0)+EPS;back+=.10){const ix=x-nx*back,iz=z-nz*back,baseY=oldHeight(ix,iz),g=groundHeight(ix,iz);if(Number.isFinite(baseY)&&Number.isFinite(g)&&baseY>=p.top-.045&&baseY<=p.top+.08&&baseY-g<=2){inside=seam(ix,iz);break;}}
   if(!inside)return reject('section-inner-contact',{x,z,top:p.top});
   const reach=Math.min(MAX_TOE,Math.max(spec===SNOWRIDGE_N0_SPLIT?3.3:2.8,(p.top-p.g)*(spec===SNOWRIDGE_N0_SPLIT?2.1:1.8))),ox=x+tx*reach,oz=z+tz*reach,og=groundHeight(ox,oz),old=oldAt(ox,oz);if(!Number.isFinite(og)||old&&old[1]>hub.y-.04)return reject('section-outer-support',{ox,oz,og,old:old?.[1]});
   const y=Math.max(og-.045,old?.[1]??-Infinity);if(y>hub.y-.04||y-og>2)return reject('section-outer-ground',{ox,oz,y,og});
   const out=xyz(ox,y,oz);if(old&&Math.abs(y-old[1])<.001){out[5]=old[5];out.push(...unit(old.slice(6,9)));}
   ring.push({in:inside,rim:xyz(x,p.top,z),out});maxRaise=Math.max(maxRaise,p.top-p.g,inside[1]-groundHeight(inside[0],inside[2]),y-og);maxReach=Math.max(maxReach,reach);
  }
  for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];if(!a||!b)continue;faces.push([a.in,a.rim,b.rim],[a.in,b.rim,b.in],[a.rim,a.out,b.out],[a.rim,b.out,b.rim]);}
  faces=faces.filter(t=>Math.abs(area(...t))>=EPS);if(!faces.length)return reject('section-empty');
  // These triangles are the actual disjoint projected repair strips, never a
  // full fan polygon. Use the same exact legacy owner subtraction below.
  footprint=faces.flat();footFaces=faces;
 }else{
 // The top is literally the existing fan cap minus the exact .105m layer
 // used by ordinary arm support. At the outer toe, match existing arm support
 // where present; otherwise enter real ground below its visible surface.
 for(const a of base){const x=a[0],z=a[2],top=a[1]-LIFT,g=groundHeight(x,z);if(!Number.isFinite(g)||top-g>(spec.maxGap??MAX_GAP)||g>top+.15)return reject('fan-ground',{x,z,g,top});maxRaise=Math.max(maxRaise,top-g);const dx=x-hub.x,dz=z-hub.z,d=Math.hypot(dx,dz),reach=Math.min(MAX_TOE,Math.max(2.8,(top-g)*1.8));const ox=x+dx/d*reach,oz=z+dz/d*reach,og=groundHeight(ox,oz),old=oldHeight(ox,oz);if(!Number.isFinite(og)||Number.isFinite(old)&&old>hub.y-.04)return reject('outer-support',{ox,oz,og,old,cap:hub.y});let y=Math.max(og-.045,old??-Infinity);if(y>hub.y-.04)return reject('outer-ground',{ox,oz,y,cap:hub.y});maxReach=Math.max(maxReach,reach);const originalAppearance=oldAt(ox,oz),outer=xyz(ox,y,oz);if(originalAppearance&&Math.abs(y-originalAppearance[1])<.001){outer[5]=originalAppearance[5];outer.push(...unit(originalAppearance.slice(6,9)));}ring.push({inner:xyz(x,top,z),outer});}
 footprint=ring.map(p=>p.outer);footFaces=footprint.map((p,i)=>[center,p,footprint[(i+1)%footprint.length]]);
 for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];faces.push([center,a.inner,b.inner],[a.inner,a.outer,b.outer],[a.inner,b.outer,b.inner]);}
 }
 const footBoxes=footFaces.map(box);
 // The old supports and new patch must have disjoint projected ownership.
 const out=[];let changed=0,clipped=0;for(const s of supports){if(!localSupports.has(s)){out.push(s);continue;}let hit=false,newFaces=[];if(!ids.has(s.segmentId)){
  for(const t of triangles(s)){const bb=box(t);if(!overlap(bb,localBox))continue;for(let j=0;j<footFaces.length;j++){if(!overlap(bb,footBoxes[j]))continue;const original=Math.abs(area(...t));const rest=subtractPavementTriangle(t,footFaces[j],false).reduce((sum,p)=>sum+p.slice(1,-1).reduce((a,v,k)=>a+Math.abs(area(p[0],v,p[k+2])),0),0);if(original-rest>1e-5)return reject('foreign-support',{id:s.segmentId});}}
  out.push(s);continue;
 }for(const t of triangles(s)){const bb=box(t);if(!overlap(bb,localBox)){newFaces.push(t);continue;}let parts=[t];for(let j=0;j<footFaces.length;j++){if(!overlap(bb,footBoxes[j]))continue;parts=parts.flatMap(p=>subtractPavementTriangle(p,footFaces[j],false));if(!parts.length)break;}if(parts.length===1&&parts[0]===t){newFaces.push(t);continue;}hit=true;clipped++;for(const p of parts)for(let k=1;k+1<p.length;k++)newFaces.push([p[0],p[k],p[k+1]]);}if(hit){changed++;if(newFaces.length)out.push(mesh(s.segmentId,newFaces,s));}else out.push(s);}
 const patch=mesh('swift-fan-backing-'+which,faces,{from:0,to:0,supported:faces.length,omitted:0});if(!patch.indices.length||changed<2||clipped<=0)return reject('empty-or-missing-adjacent-support');
 const slope=([a,b,c])=>{const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]),nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];return Math.hypot(nx,nz)/Math.max(1e-10,Math.abs(ny));};const maxSlope=Math.max(...faces.map(slope));if(!Number.isFinite(maxSlope)||maxSlope>1.45)return reject('toe-slope',{maxSlope,face:faces.find(t=>slope(t)===maxSlope)?.map(p=>p.slice(0,3))});
 // Sample the emitted float32 triangles, exactly as mounted, not the pre-clip
 // spline or a nearest-road estimate. Only this patch affects legacy props.
 const actual=[];for(let i=0;i<patch.indices.length;i+=3)actual.push([0,1,2].map(j=>{const k=patch.indices[i+j]*3;return [...patch.positions.slice(k,k+3)];}));
 const heightAt=(x,z)=>{let y;for(const t of actual){const h=triangleHeightAt(...t,x,z);if(Number.isFinite(h))y=y===undefined?h:Math.max(y,h);}return y;};
 // Existing road-verge material has a gravel-to-grass coordinate measured
 // outward from the pavement; retain its shared shader instead of tinting soil.
 function nearestBoundary(x,z){let best={distance:Infinity},along=0;for(let i=0;i<original.length;i++){const a=original[i],b=original[(i+1)%original.length],dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz),t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(len*len||1))),px=a[0]+t*dx,pz=a[2]+t*dz,d=Math.hypot(x-px,z-pz);if(d<best.distance)best={distance:d,along:along+t*len,x:px,z:pz};along+=len;}return best;}
 const vergeProfile=new Float32Array(patch.positions.length/3*4);
 const fanTriangles=original.map((p,i)=>[[hub.x,hub.y,hub.z],p,original[(i+1)%original.length]]);
 for(let i=0;i<patch.positions.length;i+=3){const x=patch.positions[i],z=patch.positions[i+2],b=nearestBoundary(x,z),distance=fanTriangles.some(t=>Number.isFinite(triangleHeightAt(...t,x,z)))?0:b.distance,gravel=.56+.12*Math.sin(b.x*.043+b.z*.031)+.10*Math.sin(b.x*.111-b.z*.071);vergeProfile.set([distance,b.along,gravel,Math.max(maxReach,distance)],i/3*4);}
 // The old shoulder skin may pass over this new structural bank. Keep the
 // part above it, clip only where our exact support plane reaches the top;
 // never retain near-coplanar overlapping visual faces or cut full triangles.
 const actualBoxes=actual.map(box),patchBox=box(footprint),PLANE_EPS=.002;
 function planeHeight(t,x,z){const [a,b,c]=t,d=area(a,b,c),p=[x,0,z];if(Math.abs(d)<EPS)return NaN;return a[1]+(b[1]-a[1])*area(a,p,c)/d+(c[1]-a[1])*area(a,b,p)/d;}
 function clipVergeTriangle(strip){const bb=box(strip);if(!overlap(bb,patchBox)||Math.abs(area(...strip))<EPS)return [strip];let fragments=[strip];
  for(let i=0;i<actual.length;i++){if(!overlap(bb,actualBoxes[i]))continue;const t=actual[i],poly=[];
   for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3],da=a[1]-planeHeight(strip,a[0],a[2])+PLANE_EPS,db=b[1]-planeHeight(strip,b[0],b[2])+PLANE_EPS;if(da>=0)poly.push(a);if((da>=0)!==(db>=0)){const f=da/(da-db);poly.push(a.map((x,k)=>x+(b[k]-x)*f));}}
   for(let k=1;k+1<poly.length;k++)fragments=fragments.flatMap(p=>subtractPavementTriangle(p,[poly[0],poly[k],poly[k+1]],false));if(!fragments.length)break;
  }return fragments;
 }
 function clipVergeGeometry(id,positions,uv,colors,indices){if(!ids.has(id)||!indices.length)return null;let changed=0,removed=0;const out=[];
  for(let i=0;i<indices.length;i+=3){const ids=indices.slice(i,i+3),t=ids.map(k=>[...positions.slice(3*k,3*k+3),...uv.slice(2*k,2*k+2),...colors.slice(3*k,3*k+3)]),fragments=clipVergeTriangle(t);if(fragments.length===1&&fragments[0]===t){out.push(...ids);continue;}changed++;if(!fragments.length)removed++;
   for(const p of fragments){const first=positions.length/3;for(const q of p){positions.push(...q.slice(0,3));uv.push(...q.slice(3,5));colors.push(...q.slice(5,8));}for(let j=1;j+1<p.length;j++)out.push(first,first+j,first+j+1);}
  }return changed?{indices:out,changed,removed}:null;
 }
 const pavement=original.map((p,i)=>[[hub.x,hub.y,hub.z],p,original[(i+1)%original.length]]);
 function vergeContact(x,z,radius=.13,maxRelief=.22){
  if(Math.hypot(x-hub.x,z-hub.z)>R||!Number.isFinite(heightAt(x,z)))return undefined;
  if(![x,z,radius,maxRelief].every(Number.isFinite)||radius<0||radius>1||maxRelief<0)return null;
  let lo=Infinity,hi=-Infinity,clearance=Infinity;
  for(const [dx,dz] of [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius],[radius*.707,radius*.707],[radius*.707,-radius*.707],[-radius*.707,radius*.707],[-radius*.707,-radius*.707]]){
   const px=x+dx,pz=z+dz;if(pavement.some(t=>Number.isFinite(triangleHeightAt(...t,px,pz))))return null;
   const near=index?.nearest(px,pz,25),width=near&&index.points[near.i]?.roadWidthMeters,roadHalf=Number.isFinite(width)?width/2:3.5;
   if(!near)return null;clearance=Math.min(clearance,distanceToEdge(px,pz,original),near.d-roadHalf);if(near.d<4||clearance<.25)return null;
   const top=heightAt(px,pz),g=groundHeight(px,pz),y=Math.max(g,top??oldHeight(px,pz)??-Infinity);if(!Number.isFinite(y))return null;lo=Math.min(lo,y);hi=Math.max(hi,y);
  }
  return hi-lo<=maxRelief?{y:lo,clearance,relief:hi-lo}:null;
 }
 function plantContact(x,z,rootRadius){
  if(x<patchBox[0]||x>patchBox[2]||z<patchBox[1]||z>patchBox[3])return undefined;
  const y=heightAt(x,z);if(!Number.isFinite(y))return undefined;
  if(!Number.isFinite(rootRadius)||rootRadius<0||rootRadius>.45)return null;
  const contact=vergeContact(x,z,rootRadius,.40);if(!contact)return null;
  // Plant origins use the actual cap height at their existing root, unlike the
  // conservative lower edge used for roadside props. No offset or relocation.
  return {...contact,y:Math.max(y,groundHeight(x,z))};
 }
 function roadsideContact(x,z,dx,dz){
  const initial=vergeContact(x,z);if(initial===undefined)return undefined;
  if(initial)return {...initial,x,z,shift:0};
  const n=Math.hypot(dx,dz);if(!Number.isFinite(n)||n<.99||n>1.01)return null;
  // Existing verge post source stays tied to its station and side. Move only
  // outward over this same physical support, never onto the apron or a road.
  for(let shift=.25;shift<=2;shift+=.25){const px=x+dx*shift,pz=z+dz*shift,c=vergeContact(px,pz);if(c)return {...c,x:px,z:pz,shift};}
  return null;
 }
 return {supports:[...out,patch],patch,faces,footprint,heightAt,vergeContact,plantContact,roadsideContact,vergeProfile,clipVergeTriangle,clipVergeGeometry,stats:{area:which,triangles:patch.indices.length/3,clipped,changed,maxRaise,maxReach,maxSlope,seamShadeVertices:Array.from(patch.renderNormals).filter(Number.isFinite).length/3,scopeRadius:Math.max(...footprint.map(p=>Math.hypot(p[0]-hub.x,p[2]-hub.z))),...(sectional?{sectional:true}:{}),roadChanged:false,terrainChanged:false}};
}
