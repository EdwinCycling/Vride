import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createPolylineSampler} from '../assets/world-scenery.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),edge=id=>graph.segments.find(e=>e.id===id),loop=edge('fjord-frost'),access=edge('fjord-frost-access'),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
// Original .38 source hashes at 0.1mm, recorded before relocation. Exact
// inverse rotations prove all sampled curvature is retained, not rebuilt.
const inverse=(e,deg)=>{const a=e.mapPoints,o=a[0],r=deg*Math.PI/180;return a.map(p=>{const x=p[0]-o[0],z=p[1]-o[1];return[Math.round((x*Math.cos(r)-z*Math.sin(r))*10000),Math.round((x*Math.sin(r)+z*Math.cos(r))*10000)];})};
test('Fjord and access are rigid transformations of old physical geometry, Greenfell source unchanged',()=>{
 const witnesses=[['fjord-frost',10000,9338,50,'3fe21385929a2ffddc7fb800838d7f2d0365254d9e30cdedd3952a7ed4b05f1a','01e625628666535797f2274e88c0efb8c8ef9748429e84185c078b6067a62ab9'],['fjord-frost-access',377.3592455116584,127,90,'3dcc84a7710dd06811c2e9e5d181b8dacf73141ef515db638725788217f43067','4d47e5dbb689614209256b819e0a6dbe36b51352ce7b207b765735223b3fb63c'],['greenfell-climb',6800,2536,0,'97da245b52ff0dca596367a6f7b490e27ebb715a7cdc8c7822b29c93cba965c6','4daebb08b117c2761152f380119be85e3c4bd9526928e2f7075632909a815854'],['greenfell-descent',6994,2617,0,'4cbf6ea01bc3ebe5a8e9a3e7a2d5a802b16e6e3ab05c8c503e5dd456fa630522','83c004f999b94c9ababcb96df573fbacdbb4d673658e822b78487ff7aba1caf3'],['greenfell-valley-link',4592.175358328992,1532,0,'8cbcca397d0b96c349b4e1705ac374caff60be36c9bb79fb7eb388a5320909fe','ab2fc026d9161837be5a060f1f5f6a1517c3c3a0ee7386e1999e9844b4a61a4a']];
 for(const [id,L,N,angle,axis,profile] of witnesses){const e=edge(id);assert.equal(e.lengthMeters,L);assert.equal(e.mapPoints.length,N);assert.equal(hash(inverse(e,angle)),axis);assert.equal(hash(e.elevationProfile),profile);}
 assert.deepEqual(loop.mapPoints[0],[966.8,-4648.400000000001]);assert.deepEqual(loop.mapPoints.at(-1),loop.mapPoints[0]);assert.deepEqual(access.mapPoints[0],[646.8,-4448.400000000001]);assert.deepEqual(access.mapPoints.at(-1),loop.mapPoints[0]);
 assert.ok(Math.abs(routePolylineLength(loop.mapPoints)-10000)<1e-8);assert.ok(Math.abs(routePolylineLength(access.mapPoints)-access.lengthMeters)<1e-8);
 const routes=WORLD_CIRCUITS.filter(c=>c.edges.includes('fjord-frost'));assert.equal(routes.length,12);for(const c of routes){const r=compileWorldCircuit(graph,c),reverse=compileWorldCircuit(graph,{...c,edges:[...c.edges].reverse().map(e=>e.startsWith('-')?e.slice(1):'-'+e)});assert.ok(r.closed&&reverse.closed);assert.ok(Math.abs(r.distanceMeters-reverse.distanceMeters)<1e-8);}
 assert.equal(compileWorldCircuit(graph,routes.find(c=>c.id==='fjord-frost-link')).distanceMeters,24548.71849102332);
});
test('relocated route has no other-road crossing and enough room for both snow banks; access leaves shared summit cleanly',()=>{
 const pts=[...loop.mapPoints,...access.mapPoints],minX=Math.min(...pts.map(p=>p[0]))-240,maxX=Math.max(...pts.map(p=>p[0]))+240,minZ=Math.min(...pts.map(p=>p[1]))-240,maxZ=Math.max(...pts.map(p=>p[1]))+240,bins=new Map(),cell=60,key=(x,z)=>x+','+z;
 for(const e of graph.segments.filter(e=>!e.logicalOnly&&e!==loop&&e!==access))for(let i=1;i<e.mapPoints.length;i++){const a=e.mapPoints[i-1],b=e.mapPoints[i];if(Math.max(a[0],b[0])<minX||Math.min(a[0],b[0])>maxX||Math.max(a[1],b[1])<minZ||Math.min(a[1],b[1])>maxZ)continue;for(let x=Math.floor(Math.min(a[0],b[0])/cell);x<=Math.floor(Math.max(a[0],b[0])/cell);x++)for(let z=Math.floor(Math.min(a[1],b[1])/cell);z<=Math.floor(Math.max(a[1],b[1])/cell);z++){const k=key(x,z);if(!bins.has(k))bins.set(k,[]);bins.get(k).push([a,b]);}}
 const nearest=p=>{let best=Infinity,cx=Math.floor(p[0]/cell),cz=Math.floor(p[1]/cell);for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)for(const [a,b] of bins.get(key(cx+dx,cz+dz))??[]){const ux=b[0]-a[0],uz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*ux+(p[1]-a[1])*uz)/(ux*ux+uz*uz||1)));best=Math.min(best,Math.hypot(p[0]-a[0]-t*ux,p[1]-a[1]-t*uz));}return best;};
 const l=createPolylineSampler(loop.mapPoints),a=createPolylineSampler(access.mapPoints);let lm=Infinity,am=Infinity;for(let m=0;m<=10000;m+=2)lm=Math.min(lm,nearest(l(m/10000)));for(let m=25;m<=access.lengthMeters;m+=2)am=Math.min(am,nearest(a(m/access.lengthMeters)));assert.ok(lm>200,lm);assert.ok(am>18,am);
 const north=Math.min(...loop.mapPoints.map(p=>p[1]));assert.ok(north>-7700);assert.ok(north-56>-8000);
});