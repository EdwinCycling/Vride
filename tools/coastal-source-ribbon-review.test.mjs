import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeCoastalSourceRibbonWindow,makeCoastalReviewCourse} from '../assets/coastal-source-ribbon-review.mjs';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';
const src=new URL('../docs/research/coast-routewide-source-HOLD-20261226/coast-source-ribbon-window-r2-HOLD.json',import.meta.url);
const document=JSON.parse(await readFile(src,'utf8'));
const plans=document.sections.map(s=>makeCoastalSourceRibbonWindow(document,s.key));
const norm=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const xyz=p=>[p.x,p.y,p.z];
const cross=(a,b,c)=>(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
const area=t=>Math.abs(cross(...t))*.5;

test('exact source windows remain HOLD, auditable, no synthetic seam or extrapolation',()=>{
 assert.equal(plans.length,2);
 for(const p of plans){
  assert(p.held&&!p.published&&!p.trainerAllowed);
  assert(p.exactDistance>400&&p.exactDistance<835);
  assert.equal(p.audit.pavementTriangles,4*(p.rows.length-1));
  assert.equal(p.audit.shoulderTriangles,4*(p.rows.length-1));
  assert.equal(p.rails.panels.length,0);assert.equal(p.rails.posts.length,0);
  assert.equal(p.sampleAtStation(-.1),null);
  assert.equal(p.sampleAtStation(p.exactDistance+.1),null);
  for(const r of p.rows){
   assert(r.left<=r.physicalLeft+1e-5&&r.right<=r.physicalRight+1e-5);
   assert(r.left+r.right<6);
   assert(r.physicalLeft-r.left<.151&&r.physicalRight-r.right<.151);
  }
  for(const t of [...p.pavement,...p.shoulders])assert(cross(...t)<-1e-6,'No inverted or collapsed strip triangle');
 }
 const bad=structuredClone(document);bad.sections[0].rows.splice(20,1);
 assert.throws(()=>makeCoastalSourceRibbonWindow(bad,bad.sections[0].key),/Source gap/);
 const enabled=structuredClone(document);enabled.sections[0].trainerAllowed=true;
 assert.throws(()=>makeCoastalSourceRibbonWindow(enabled,enabled.sections[0].key));
});

test('same canonical pavement and engine sample contact F/R, lane clamping, direct grade inverse',()=>{
 for(const p of plans){
  for(let i=0;i<p.rows.length;i++){
   const r=p.rows[i],m=p.stations.stationAtRow(i),inv=p.exactDistance-m;
   const f=p.sampleAtStation(m,0),rev=p.sampleAtStation(inv,0,{reverse:true});
   assert(norm(xyz(f),r.c)<1e-5);assert(norm(xyz(f),xyz(rev))<1e-5);
   assert(Math.abs(f.gradePct+rev.gradePct)<1e-6);
   const ex=p.measuredRailExclusionAt(m);
   assert(norm(ex.leftEdge,r.a)<1e-5&&norm(ex.rightEdge,r.b)<1e-5);
   assert(norm(ex.leftShoulder,r.ls)<1e-5&&norm(ex.rightShoulder,r.rs)<1e-5);
   for(const l of [-99,-.75,0,.75,99]){
    const f=p.sampleAtStation(m,l),v=p.sampleAtStation(inv,-l,{reverse:true});
    assert(norm(xyz(f),xyz(v))<1e-5);
    assert(Math.abs(f.lane+v.lane)<1e-6);
    assert(f.lane>=-r.left+.29999&&f.lane<=r.right-.29999);
    const y=p.heightAtStation(m,f.x,f.z,f.y),yr=p.heightAtStation(inv,v.x,v.z,v.y,{reverse:true});
    assert(Math.abs(y-f.y)<1e-5&&Math.abs(yr-v.y)<1e-5);
   }
  }
  for(let m=.01;m<p.exactDistance;m+=.39){
   for(const l of [-.6,0,.6]){
    const a=p.sampleAtStation(m,l),b=p.sampleAtStation(p.exactDistance-m,-l,{reverse:true});
    assert(norm(xyz(a),xyz(b))<1e-5);assert(Math.abs(a.gradePct+b.gradePct)<1e-6);
    assert(Math.abs(p.heightAtStation(m,a.x,a.z,a.y)-a.y)<1e-5);
   }
  }
 }
});

test('existing terrain cut consumes the same asymmetric envelope; no generic 7 m road or rail',()=>{
 for(const p of plans){
  const minX=Math.floor(Math.min(...p.road.map(q=>q[0]))-10),minZ=Math.floor(Math.min(...p.road.map(q=>q[2]))-10);
  const maxX=Math.ceil(Math.max(...p.road.map(q=>q[0]))+10),maxZ=Math.ceil(Math.max(...p.road.map(q=>q[2]))+10);
  const ci=p.cutIndex({x0:minX,z0:minZ,step:.5,nx:(maxX-minX)*2,nz:(maxZ-minZ)*2});
  const tris=new Set();for(const cell of ci.cells.values())for(const t of cell)tris.add(t);
  const exactEdges=new Set(p.rows.flatMap(r=>[r.a,r.b]).map(q=>q[0]+','+q[2]));
  const total=[...tris].reduce((d,t)=>d+area(t.map(q=>[q.x,0,q.z])),0);
  let nearestErr=0;
  for(const t of tris)for(const v of t){
   if(exactEdges.has(v.x+','+v.z))continue;
   const index=p.rows.reduce((best,row,i)=>Math.min(best,Math.hypot(v.x-row.a[0],v.z-row.a[2]),Math.hypot(v.x-row.b[0],v.z-row.b[2])),Infinity);
   nearestErr=Math.max(nearestErr,index);
  }
  assert.equal(tris.size,(p.rows.length-1)*2);
  assert(nearestErr<.002,nearestErr);
  assert(Math.abs(total-p.audit.pavementAreaM2)<.15,[total,p.audit.pavementAreaM2]);
  const full=p.cutIndex({x0:minX,z0:minZ,step:.5,nx:(maxX-minX)*2,nz:(maxZ-minZ)*2},{includeShoulders:true});const all=new Set();for(const cell of full.cells.values())for(const t of cell)all.add(t);const fullArea=[...all].reduce((d,t)=>d+area(t.map(q=>[q.x,0,q.z])),0);assert(Math.abs(fullArea-p.audit.pavementAreaM2-p.audit.shoulderAreaM2)<.15);
 }
});

test('existing SIM route geometry, trainer profile and route IDs remain independent of held windows',async()=>{
 const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
 const id='sim-coast-hoeken-noordwijk',real=await loadSimulatedRoute(id,{fetcher}),before=JSON.stringify(real.road);
 for(const p of plans){assert(p.road!==real.road);assert.notEqual(p.exactDistance,real.simulation.distanceMeters);}
 assert.equal(JSON.stringify(real.road),before);
 const product=await readFile(new URL('../ride.html',import.meta.url),'utf8');
 assert(!product.includes('coastal-source-ribbon-review'));
});


test('coherent review course explicit geometry revision, canonical grade/ETA/distance, no history or trainer activation',()=>{
 for(const p of plans){
  const f=makeCoastalReviewCourse(p),r=makeCoastalReviewCourse(p,{reverse:true});
  assert.equal(f.geometryRevision,r.geometryRevision);assert.notEqual(f.routeId,r.routeId);
  assert(f.reviewOnly&&!f.startable&&!f.trainerAllowed&&!f.rankingAllowed);
  assert(f.routeId.startsWith('review-only-')&&!f.routeId.startsWith('sim-'));
  assert.equal(f.distanceMeters,p.exactDistance);assert.equal(r.distanceMeters,p.exactDistance);
  assert(f.estimatedSeconds>0&&r.estimatedSeconds>0);
  assert.equal(f.climbGates.length,0);assert.equal(r.climbGates.length,0);
  const net=f.profile.at(-1)[1]-f.profile[0][1];
  assert(Math.abs(f.ascentMeters-r.ascentMeters-net)<1e-6);
  assert(Math.abs(f.maxGradePct+r.minGradePct)<1e-6);
  for(let d=0;d<=p.exactDistance;d+=3.1){
   const inv=p.exactDistance-d;
   const contact=p.sampleAtStation(d,0);
   assert(Math.abs(contact.y-f.elevationAt(d))<1e-6);
   assert(Math.abs(f.elevationAt(d)-r.elevationAt(inv))<1e-6);
   assert(Math.abs(f.gradeAt(d)+r.gradeAt(inv))<1e-6);
  }
 }
});

test('mixed source labels remain explicit and require review opt-in, never mislabel as asphalt',()=>{const d=structuredClone(document);d.sections[0].surface='source_mixed_paving_corrected_virtual_review_only';assert.throws(()=>makeCoastalSourceRibbonWindow(d,d.sections[0].key));const p=makeCoastalSourceRibbonWindow(d,d.sections[0].key,{mixedSourceReview:true});assert.equal(p.sourceSurface,d.sections[0].surface);assert(p.held&&!p.trainerAllowed);});
