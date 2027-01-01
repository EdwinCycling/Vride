import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createPolylineSampler} from '../assets/world-scenery.js?v=8';
let P;try{P=await import('../assets/pienza-cypress-avenue.mjs')}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),edge=graph.segments.find(e=>e.id==='pienza-close');
// CPU source XY from the actual physical loop. Ground here is explicitly a unit fixture;
// production must use meshH and native proof before release.
const nearest=(x,z)=>{let d=Infinity;for(const road of graph.segments.filter(s=>!s.logicalOnly))for(let i=1;i<road.mapPoints.length;i++){const a=road.mapPoints[i-1],b=road.mapPoints[i],dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz;if(l<1e-8)continue;const t=Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/l));d=Math.min(d,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));}return {d};};
const opts={segments:graph.segments,nearest,ground:()=>220,existing:[],protectedLand:()=>false};
test('specific Tuscan source rows add at most twelve central cypresses off the actual physical road',()=>{
 assert.ok(P?.planPienzaCypressAvenues);const rows=P.planPienzaCypressAvenues(opts);
 assert.deepEqual(rows,P.planPienzaCypressAvenues(opts));assert(rows.length>=5&&rows.length<=12);assert(rows.every(r=>r.edge==='pienza-close'&&r.type==='cypress'&&r.y===219.91&&nearest(r.x,r.z).d>=12+r.radius&&r.biome==='tuscan'));
 assert.equal(new Set(rows.map(r=>r.avenueId)).size,2);for(let i=0;i<rows.length;i++)for(let j=0;j<i;j++)assert(Math.hypot(rows[i].x-rows[j].x,rows[i].z-rows[j].z)>rows[i].radius+rows[j].radius+1);
});
test('every existing owner, protected wet/slope and non-Pienza route wins; no forced partial row',()=>{
 const rows=P.planPienzaCypressAvenues(opts),existing=rows.map(r=>({x:r.x,z:r.z,radius:50})),old=JSON.stringify(existing);const alt=P.planPienzaCypressAvenues({...opts,existing});assert.equal(JSON.stringify(existing),old);assert(alt.every(r=>existing.every(e=>Math.hypot(r.x-e.x,r.z-e.z)>=r.radius+e.radius+1.1)));assert.deepEqual(P.planPienzaCypressAvenues({...opts,ground:(x,z)=>x*1.6}),[]);assert.deepEqual(P.planPienzaCypressAvenues({...opts,protectedLand:()=>true}),[]);assert.deepEqual(P.planPienzaCypressAvenues({...opts,segments:graph.segments.filter(e=>e!==edge)}),[]);assert.deepEqual(P.planPienzaCypressAvenues({...opts,nearest:()=>null}),[]);
});
