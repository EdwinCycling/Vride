import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH as graph,renderWorldAtlas} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import {worldLibraryRoutes,routeCollectionRows,filterLibraryRoutes,isRideSelectionOption} from '../assets/route-library-data.mjs';
import {routeCountries,routeFlagMarkup,worldRouteCountries} from '../assets/route-countries.mjs';
import {scenicElevatedRoadIds} from '../assets/scenic-loop-world.mjs';
const definitions=WORLD_CIRCUITS.filter(r=>/^scenic(?:loop|pair)-/.test(r.id));
const rows=worldLibraryRoutes({graph,definitions,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
const byId=new Map(rows.map(r=>[r.id,r]));
const countries={snowridge:'CH',mirage:'US',redstone:'US',neon:'JP',crown:'GB',sakura:'JP',azure:'ID',arches:'US'};
test('Swift landscapes contains selectable rounds and combinations with country filters',()=>{
 assert.equal(rows.length,20);
 const group=routeCollectionRows(rows).find(g=>g.id==='landscape-loops');
 assert.equal(group.name,'Swift landscapes');assert.equal(group.startableCount,rows.length);
 assert(rows.every(isRideSelectionOption));
 assert.equal(filterLibraryRoutes(rows,{country:'unassigned'}).length,0);
 for(const [id,code] of Object.entries(countries)){
  const r=byId.get('scenicloop-'+id);assert.deepEqual(routeCountries(r),[code]);
  assert.match(routeFlagMarkup(r),/<svg /);
  assert(filterLibraryRoutes(rows,{country:code,collection:'landscape-loops'}).includes(r));
  assert(renderWorldAtlas().includes(r.name));
 }
 for(const [id,codes] of [
  ['scenicpair-leckhampton-snowridge',['GB','CH']],
  ['scenicpair-leckhampton-snowridge-mirage',['GB','CH','US']],
  ['scenicpair-crown-sakura',['GB','JP']],
  ['scenicpair-mirage-redstone',['US']],
  ['scenicpair-sakura-azure',['JP','ID']]
 ]){
  const r=byId.get(id);assert(r,id);
  assert.deepEqual([...routeCountries(r)].sort(),[...codes].sort());
  for(const code of codes)assert(filterLibraryRoutes(rows,{country:code}).includes(r),id+' '+code);
  const c=compileWorldCircuit(graph,definitions.find(d=>d.id===id),{includeProfileLegs:true});
  assert(c.closed);assert.deepEqual(worldRouteCountries(c.profileLegs),r.countryCodes);
 }
});
test('all short rounds and combinations have valid closed profiles',()=>{
 for(const d of definitions){
  const c=compileWorldCircuit(graph,d);
  assert(c.closed,d.id);assert(c.distanceMeters>=20000,d.id);
  assert(c.distanceMeters<=(d.extended?60000:40000),d.id);
  assert.equal(new Set(c.legs.map(l=>l.edgeId)).size,c.legs.length,d.id+' repeated road');
 }
});
test('the elevated Leckhampton return clears both crossed roads',()=>{
 const nodes=new Map(graph.nodes.map(n=>[n.id,n.worldPosition]));
 const get=id=>graph.segments.find(e=>e.id===id);
 const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
 function path(e){const origin=nodes.get(e.from),p=e.geometryPoints;
  assert(origin&&p?.length,e.id);
  const points=p.map(v=>[origin[0]+v[0]-p[0][0],origin[1]+v[1]-p[0][1]]),m=[0];
  for(let i=1;i<points.length;i++)m.push(m.at(-1)+dist(points[i-1],points[i]));
  return {points,m};
 }
 function height(e,m){const p=e.elevationProfile;let i=1;while(i<p.length-1&&p[i][0]<m)i++;
  const [a,h]=p[i-1],[b,k]=p[i];return h+(k-h)*(m-a)/(b-a||1);}
 const bridge=get('sceniclink-snowridge-leckhampton-return'),a=path(bridge);
 assert(bridge.scenicOverpass);
 for(const id of ['valley-north-leck-link','sceniclink-leckhampton-snowridge']){
  const road=get(id),b=path(road);let count=0;
  for(let i=1;i<a.points.length;i++)for(let j=1;j<b.points.length;j++){
   const u=sub(a.points[i],a.points[i-1]),v=sub(b.points[j],b.points[j-1]),w=sub(b.points[j-1],a.points[i-1]),den=cross(u,v);
   if(Math.abs(den)<1e-8)continue;
   const t=cross(w,v)/den,q=cross(w,u)/den;if(t<0||t>1||q<0||q>1)continue;
   const m=a.m[i-1]+t*(a.m[i]-a.m[i-1]),n=b.m[j-1]+q*(b.m[j]-b.m[j-1]);
   if(m<150||m>bridge.lengthMeters-150)continue;
   count++;assert(height(bridge,m)-height(road,n)>20,id);
   assert(bridge.scenicOverpass.avoid.some(x=>Math.abs(x-m)<80),id+' support clearance');
  }
  assert(count>0,id+' missing crossing');
 }
 for(const id of ['leckhampton-a','leckhampton-b'])
  assert(graph.junctions.find(j=>j.id===id)?.scenicDynamicJunction,id);
});


test('elevated scenic roads are excluded from ground fitting',()=>{
 const elevated=scenicElevatedRoadIds(graph);
 for(const id of ['sceniclink-snowridge-leckhampton-return','sceniclink-snowridge-crown-east','scenicloop-crown-water-bridge','scenicloop-azure-water-bridge'])
  assert(elevated.has(id),id);
 assert(!elevated.has('leckhampton-native-a-b'));
});
