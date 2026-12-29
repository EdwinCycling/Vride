import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {HILL_GATE_PUBLIC_REVISION,hillGateQAEnabled,hillGateRenderedGraph,hillGateAtlasGraph} from '../assets/hill-gate-graph-provider.mjs';
import {planHillGateGround} from '../assets/hill-gate-ground.mjs';
import {makeRoadSamples} from '../assets/world-roadbed.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
const base=buildWorldRouteGeometry(WORLD_MAP_GRAPH),g=hillGateRenderedGraph(base,true),c=new WeakMap(),h=(p,m)=>{if(!c.has(p))c.set(p,createElevationProfileSampler(p));return c.get(p)(m);};
const samples=makeRoadSamples(g.segments.filter(s=>!s.mountainCatalogueManaged),h);
test('Release provider, local-only override, physical atlas and metadata share route revision',()=>{
 const active=HILL_GATE_PUBLIC_REVISION!==null;assert.equal(hillGateQAEnabled(false,new URLSearchParams('qaHillGateRoundabout=on')),active);assert.equal(hillGateQAEnabled(false,new URLSearchParams('qaHillGateRoundabout=off')),active);assert.equal(hillGateQAEnabled(true,new URLSearchParams('qaHillGateRoundabout=on')),true);assert.equal(hillGateQAEnabled(true,new URLSearchParams('qaHillGateRoundabout=off')),false);assert.equal(hillGateRenderedGraph(base),base);const atlas=hillGateAtlasGraph(WORLD_MAP_GRAPH,g);
 for(const source of WORLD_CIRCUITS){const a=compileWorldCircuit(atlas,source),b=compileWorldCircuit(g,source);assert.equal(a.distanceMeters,b.distanceMeters,source.id);assert.equal(a.courseRevision,b.courseRevision);assert.equal(a.finishNodeId,b.finishNodeId);}
 assert(!atlas.nodes.some(n=>n.id==='hill-gate'));assert.equal(atlas.nodes.filter(n=>n.id.startsWith('hill-rb-')).length,20);
});
test('fine local ground has one complete owner, exact parent seams and every roundabout lane/edge vertically supported',()=>{
 for(const step of [28,42,60,78]){const grid={x0:-9000,z0:-9000,step,nx:Math.ceil(18000/step),nz:Math.ceil(18000/step)},baseHeight=(x,z)=>100+.014*(x-792)+.016*(z-198);const p=planHillGateGround(g,samples,grid,baseHeight);let checks=0,min=Infinity,max=-Infinity;for(const e of g.segments.filter(s=>s.hillRoundaboutPhysical)){const l=createWorldRoadLayout(e,h);for(let r=0;r<=1;r+=.005){const row=l.row(r);for(const q of [row.a,row.b,row.a.map((k,i)=>(k+row.b[i])/2)]){const y=p.heightAt(q[0],q[2]);assert(Number.isFinite(y));const gap=q[1]-y;min=Math.min(min,gap);max=Math.max(max,gap);checks++;}}}
 for(let k=0;k<=p.gx;k++){const x=p.ox+k*p.spacing;for(const z of [p.hole.z0,p.hole.z1])assert(Math.abs(p.heightAt(x,z)-baseHeight(x,z))<.00002);}
 for(let k=0;k<=p.gz;k++){const z=p.oz+k*p.spacing;for(const x of [p.hole.x0,p.hole.x1])assert(Math.abs(p.heightAt(x,z)-baseHeight(x,z))<.00002);}
 console.log({step,checks,min,max,...p.stats});assert(min>.005&&max<.2,JSON.stringify({step,min,max}));assert.throws(()=>planHillGateGround(g,samples,grid,baseHeight,()=>true),/owner overlap/);
 }
});
