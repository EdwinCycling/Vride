import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout,createWorldRideSurface,triangleHeightAt} from '../assets/ride-surface.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {subtractPavementTriangle} from '../assets/road-corridor.js';
const node='scenicloop-sakura-n3',ids=['scenicloop-sakura-2','sceniclink-sakura-azure-north','scenicloop-sakura-3','sceniclink-crown-sakura-north'];
const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),harmonize=page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0];
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)};
runInNewContext(harmonize+';harmonizeWorldRouteElevations(graph);',{graph});
const profiles=JSON.stringify(graph.segments.filter(e=>ids.includes(e.id)).map(e=>[e.id,e.lengthMeters,e.mapPoints,e.elevationProfile]));
const hubs=connectStreetFanLevels(graph,h),hub=hubs.get(node),layouts=new Map();
for(const e of graph.segments.filter(e=>ids.includes(e.id))){const f=24/routePolylineLength(e.mapPoints);layouts.set(e.id,createWorldRoadLayout(e,h,{junctionRanges:[[0,f],[1-f,1]]}));}
const clippers=new Map();mergeStreetFanPavement(layouts,hubs,clippers);const surface=createWorldRideSurface(layouts,{clippers,aprons:new Map([[node,hub]])});
const local=(e,m)=>e.from===node?m:e.lengthMeters-m,ratio=(e,m)=>local(e,m)/e.lengthMeters;
const triangles=new Map();for(const [id,l] of layouts){const e=l.segment,parts=[];for(const run of l.chunks.flatMap(c=>c.runs)){
 const step=(run.to-run.from)/run.steps;const lo=e.from===node?0:1-110/e.lengthMeters,hi=e.from===node?110/e.lengthMeters:1;
 if(run.to<lo||run.from>hi)continue;
 for(let i=1;i<=run.steps;i++){const r=run.from+step*i;if(r<lo||r-step>hi)continue;const a=l.row(r-step),b=l.row(r);for(const t of [[a.a,a.b,b.a],[a.b,b.b,b.a]])for(const p of clippers.get(id)?.clip(r,t)??[t])for(let j=1;j+1<p.length;j++)parts.push([p[0],p[j],p[j+1]]);}
 }triangles.set(id,parts);}
const apron=hub.patch.map((a,i)=>[[hub.x,hub.y,hub.z],a,hub.patch[(i+1)%hub.patch.length]]),all=[...triangles.values()].flat().concat(apron);
const area=p=>Math.abs(p.reduce((acc,a,i)=>{const b=p[(i+1)%p.length];return acc+(a[0]-p[0][0])*(b[2]-p[0][2])-(a[2]-p[0][2])*(b[0]-p[0][0]);},0))/2;
const heights=(tris,x,z)=>tris.map(t=>triangleHeightAt(...t,x,z)).filter(Number.isFinite);
test('preserve exact outgoing Sakura-Azure plane and add only measured incoming pair',()=>{
 assert.equal(hub.flat,22);assert.equal(hub.blend,48);assert.deepEqual(hub.approaches,{'scenicloop-sakura-3':{flat:54,blend:85},'sceniclink-sakura-azure-north':{flat:54,blend:85},'scenicloop-sakura-2':{flat:48,blend:76},'sceniclink-crown-sakura-north':{flat:48,blend:76}});
 assert.equal(profiles,JSON.stringify(graph.segments.filter(e=>ids.includes(e.id)).map(e=>[e.id,e.lengthMeters,e.mapPoints,e.elevationProfile])));
 for(const id of ids){const l=layouts.get(id),e=l.segment,flat=id===ids[0]||id===ids[3]?48:54,blend=id===ids[0]||id===ids[3]?76:85;
  for(let m=0;m<flat-1;m+=1)assert.ok(Math.abs(l.row(ratio(e,m)).a[1]-hub.y)<1e-5,`${id} flat ${m} ${l.row(ratio(e,m)).a[1]-hub.y}`);
  for(let m=blend+1;m<110;m+=1)assert.ok(Math.abs(l.row(ratio(e,m)).a[1]-h(e.elevationProfile,local(e,m))-.12)<1e-5,`${id} outside ${m}`);
 }
});
test('no duplicate Sakura-Azure projected pavement in the native 39–46m cluster',()=>{
 const a=triangles.get(ids[1]),b=triangles.get(ids[2]);let overlap=0;
 for(const x of a)for(const y of b){const d=area(x)-subtractPavementTriangle(x,y,false).reduce((s,p)=>s+area(p),0);overlap=Math.max(overlap,d);}
 assert.ok(overlap<.00002,overlap);
 const e=layouts.get(ids[1]).segment;for(let m=39;m<=46;m++){
  const p=surface.sample({id:e.id,ratio:ratio(e,m),direction:1},3.15,{}),owned=heights(all,p.x,p.z);assert.ok(owned.length);assert.ok(Math.max(...owned)-p.y<.0001);
 }
});
test('four-arm full lane F/R contact; outgoing and incoming foreign height gone',()=>{
 let fits=0,axles=0;const by={};for(const [id,l] of layouts){const e=l.segment;for(let m=6;m<=100;m+=1)for(const lane of [-1.75,0,1.75])for(const direction of [-1,1]){
  const r=ratio(e,m),bike={};assert.ok(surface.fitBicycle({id,ratio:r,direction},lane,1,bike),`${id} ${m} ${lane} ${direction}`);fits++;
  for(const key of ['front','rear']){const hs=heights(all,bike[key+'X'],bike[key+'Z']);assert.ok(hs.length,`${id} ${m} ${lane} ${key}`);assert.ok(Math.min(...hs.map(y=>Math.abs(y-bike[key+'Y'])))<.0001);const de=Math.abs(Math.max(...hs)-bike[key+'Y']);by[id]=Math.max(by[id]??0,de);axles++;}
 }}assert.equal(fits,2280);assert.equal(axles,4560);// Previously .034513872955m incoming axle excess; now all four <.1mm.
 for(const id of ids)assert.ok(by[id]<.0001,id+': '+by[id]);
});
test('incoming full-width shared ownership removes exact 56 prior lane overlaps, no new pair overlap',()=>{
 let overlap=0;for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)for(const a of triangles.get(ids[i]))for(const b of triangles.get(ids[j])){const d=area(a)-subtractPavementTriangle(a,b,false).reduce((s,p)=>s+area(p),0);overlap=Math.max(overlap,d);}
 assert.ok(overlap<.00002,overlap);
 let hits=0,count=0;for(const id of [ids[0],ids[3]]){const e=layouts.get(id).segment,foreign=triangles.get(id===ids[0]?ids[3]:ids[0]);for(let m=6;m<=80;m++)for(const lane of [-3.15,-1.75,0,1.75,3.15])for(const direction of [-1,1]){
  const p=surface.sample({id,ratio:ratio(e,m),direction},lane,{});assert.ok(p);count++;const h=heights(foreign,p.x,p.z);if(h.length&&Math.max(...h)-p.y>.0001)hits++;
 }}assert.equal(count,1500);assert.equal(hits,0);
});