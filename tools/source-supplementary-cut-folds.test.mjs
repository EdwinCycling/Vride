import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {graphicsProfile} from '../assets/graphics-settings.js';
import * as S from '../assets/simulated-sella-fillets.mjs';
import * as F from '../assets/simulated-france-glandon-fillets.mjs';
import * as LP from '../assets/simulated-sella-lower-pordoi.mjs';
import * as CR from '../assets/simulated-croix-roundabout-owner.mjs';
import * as W from '../assets/simulated-road-structures.mjs';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {makeSimulatedTerrainCutIndex} from '../assets/simulated-terrain-cut.mjs';
const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
const density=graphicsProfile(85).terrainDensity,eps=.002;
const ids=['sim-sellaronda-forward','sim-sellaronda-reverse','sim-sella-pordoi-campolongo-forward','sim-sella-campolongo-pordoi-reverse','sim-marmotte-glandon','sim-reverse-marmotte-glandon','sim-marmotte-croix','sim-reverse-marmotte-croix','sim-huez-classic-rifnel-forward','sim-huez-classic-rifnel-reverse','sim-croix-east-forward','sim-croix-east-reverse'];
const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const edge=(p,r,w)=>({x:Math.fround(p.x+r.x*w),z:Math.fround(p.z+r.z*w)});
function demFor(r){const g=r.cells,w=g+1,step=r.size/g,half=r.size/2,H=r.h;return (x,z)=>{const f=v=>Math.min(g-1e-6,Math.max(0,(v+half)/step)),a=f(x),b=f(z),i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,k=j*w+i;return(H[k]*(1-u)+H[k+1]*u)*(1-v)+(H[k+w]*(1-u)+H[k+w+1]*u)*v;};}
function rightsOf(p,loop){return p.map((_,i)=>{const seam=loop&&(i===0||i===p.length-1),a=p[seam?p.length-2:Math.max(0,i-1)],b=p[seam?1:Math.min(p.length-1,i+1)],d=Math.hypot(b.x-a.x,b.z-a.z)||1;return{x:-(b.z-a.z)/d,z:(b.x-a.x)/d};});}
async function route(id){
 const r=await loadSimulatedRoute(id,{fetcher}),reg=r.simulation.region,dem=demFor(r),base=S.makeSellaRenderGround(r,dem,density),loop=!!r.loop,origin=r.terrainOriginEPSG2154??r.terrainOriginEPSG25832;
 let plan=null,cr=null,ground=base;
 if(reg==='sellaronda'){
  plan=S.planAuditedSellaFillets(r.road,r.stations,{ground:base,origin,id,loop,additional:true});assert(plan?.stats.accepted&&plan.laneContact.missing===0);
  if(r.lowerPordoiRelease){const d=LP.planLowerPordoiDerivedProfile(r),l=LP.prepareLowerPordoiCandidate(r,plan,density,base,d,S.makeSellaRenderGround(r,dem,1));assert(l);ground=(x,z)=>l.terrain.heightAt(x,z)??base(x,z);r.road=l.profile.road;r.stations=l.stations;plan=l.fillet;}
 }
 if(/^sim-(reverse-)?marmotte-(glandon|croix)$/.test(id)){
  plan=F.planCanonicalGlandonFillets(r.road,r.stations,{ground:base,origin,id});assert(plan?.stats.accepted&&plan.laneContact.missing===0);
  if(id.endsWith('croix')){cr=CR.planCroixRoundaboutPhysicalOwner(r,plan,id);assert(cr);plan=cr;}
 }
 const p=(plan?.points??r.road).map(([x,y,z])=>({x,y,z})),station=i=>plan?plan.renderStations[i]:r.stations.stationAtRow(i),right=cr?cr.rights.map(([x,z])=>({x,z})):rightsOf(p,loop);
 assert.equal(p.length,right.length);
 const rows=p.map((q,i)=>({...q,segmentId:'simulated',segmentProgressMeters:station(i),kind:'connector'})),index=makeRoadIndex(rows),baseAt=cr?i=>cr.halfWidths[i]+.55:()=>4.05;
 const oldScope=W.galibierFoldGuardScope(id,origin)?W.galibierFoldGuardAtSpan:null;
 const guard=W.sourceSupplementaryCutFoldGuard(id,origin);assert(guard);
 const widths=scope=>W.planSimulatedCutWidths(p,right,ground,index.nearest,r.stations.lengthM,station,{loop,shoulderAtRow:baseAt,foldGuardAtSpan:scope});
 const gridN=Math.max(2,Math.round(r.cells*density)),grid={x0:-r.size/2,z0:-r.size/2,step:r.size/gridN,nx:gridN,nz:gridN};
 return {p,right,baseAt,guard,oldScope,widths,grid,cr};
}
function folds(p,right,w,baseAt,i){const bad=[];let min=0,mask=0;for(const side of [-1,1]){const e=(j,d)=>edge(p[j],right[j],side*d),v=side<0?w.left:w.right,a=e(i,baseAt(i)),b=e(i+1,baseAt(i+1)),c=e(i,v[i]),d=e(i+1,v[i+1]);min+=+(side*cross(p[i],p[i+1],a)<-eps)+ +(side*cross(p[i+1],b,a)<-eps);for(let n=0;n<3;n++){const q=mix(a,c,n/3),r=mix(b,d,n/3),u=mix(a,c,(n+1)/3),v=mix(b,d,(n+1)/3);for(const t of [[q,r,u],[r,v,u]])if(side*cross(...t)<-eps)bad.push(t);}}
 const a=edge(p[i],right[i],-w.left[i]),b=edge(p[i],right[i],w.right[i]),c=edge(p[i+1],right[i+1],-w.left[i+1]),d=edge(p[i+1],right[i+1],w.right[i+1]);mask=+(cross(a,b,c)>eps)+ +(cross(b,d,c)>eps);return {bad,min,mask};}
function owners(idx,grid,q){const k=Math.floor((q.z-grid.z0)/grid.step)*grid.nx+Math.floor((q.x-grid.x0)/grid.step);return idx.cells.get(k)?.filter(t=>{const x=[cross(t[0],t[1],q),cross(t[1],t[2],q),cross(t[2],t[0],q)];return Math.min(...x)>=-1e-8||Math.max(...x)<=1e-8;}).length??0;}
for(const id of ids)test(id+': audited supplemental cut scope only, unchanged source pavement and shared mask',async()=>{
 const {p,right,baseAt,guard,oldScope,widths,grid,cr}=await route(id),old=widths(oldScope),after=widths((p,i)=>guard(p,i)||oldScope?.(p,i)),changed=[],beforeBad=[],afterBad=[];let min=0,paveChecks=0,oldOwners=0,newOwners=0;
 const a=makeSimulatedTerrainCutIndex(p,right,{...grid,widths:old}),b=makeSimulatedTerrainCutIndex(p,right,{...grid,widths:after});
 for(let i=0;i<p.length;i++){
  for(const key of ['left','right'])if(old[key][i]!==after[key][i]){assert(guard(p,i)||guard(p,i-1),'unexpected out-of-scope change');assert(after[key][i]>=Math.fround(baseAt(i))&&after[key][i]<=old[key][i]);if(i+1<p.length)assert(Math.abs(after[key][i+1]-after[key][i])<=2.50001);changed.push([i,key]);}
  if(i>=p.length-1||!guard(p,i))continue;
  if(cr)assert(i<cr.physicalPatch.startSpan||i>cr.physicalPatch.endSpan,'source roundabout owner not authorized');
  const before=folds(p,right,old,baseAt,i),fixed=folds(p,right,after,baseAt,i);min+=before.min+fixed.min;beforeBad.push(...before.bad);afterBad.push(...fixed.bad);assert.equal(fixed.mask,0);
  for(const t of before.bad){const q={x:t.reduce((s,v)=>s+v.x/3,0),z:t.reduce((s,v)=>s+v.z/3,0)};oldOwners+=owners(a,grid,q);newOwners+=owners(b,grid,q);}
  for(const t of [.2,.5,.8])for(const w of [-3.4,0,3.4]){const q=mix(edge(p[i],right[i],w),edge(p[i+1],right[i+1],w),t);assert(owners(b,grid,q)>0,'existing lane lost terrain cut');paveChecks++;}
 }
 assert(beforeBad.length>0&&changed.length>0&&paveChecks>30);assert.equal(afterBad.length,0);assert.equal(min,0);assert(newOwners<oldOwners);console.log({id,badBefore:beforeBad.length,badAfter:afterBad.length,changed:changed.length,paveChecks,oldOwners,newOwners});
});
test('exact routing and datum gates, including distinct coast and standalone Galibier; shared cut guard cache',async()=>{
 const fr=[954495.8,6459032.305],se=[716527.4756763623,5155429.7860590685];assert.equal(W.sourceSupplementaryCutFoldGuard('sim-galibier-north-forward',fr),null);assert.equal(W.sourceSupplementaryCutFoldGuard('sim-coast-hoeken-noordwijk',se),null);assert.equal(W.sourceSupplementaryCutFoldGuard(ids[0],[se[0]+1,se[1]]),null);
 assert(!W.sourceSupplementaryCutFoldGuard(ids[0],se)([{x:4180,z:950},{x:4241,z:950}],0));
 const [ride,sw]=await Promise.all(['../ride.html','../sw.js'].map(x=>readFile(new URL(x,import.meta.url),'utf8')));
 assert(ride.includes("localTestParams?.get('qaRouteCutFoldGuard')!=='off'"));assert.equal((ride.match(/foldGuardAtSpan:sharedCutFoldGuard/g)||[]).length,2);assert(ride.includes('simulated-road-structures.mjs?v=24')&&sw.includes('/assets/simulated-road-structures.mjs?v=24'));
});
