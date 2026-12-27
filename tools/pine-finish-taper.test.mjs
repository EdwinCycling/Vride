import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {sampleRideGrade} from '../assets/ride-load-transition.js';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
import {createWorldRoadLayout,WORLD_ROAD_LIFT} from '../assets/ride-surface.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new Map(graph.segments.map(e=>[e.id,e])),id='pine-hollow-mtb',edge=map.get(id),source=WORLD_MAP_GRAPH.segments.find(e=>e.id===id);
const digest=p=>crypto.createHash('sha256').update(JSON.stringify(p)).digest('hex');
const original=source.elevationProfile.filter(p=>p[0]<=14800).concat([[15000,30]]),newHeight=createElevationProfileSampler(edge.elevationProfile),oldHeight=createElevationProfileSampler(original);
const climb=p=>p.reduce((s,v,i)=>i?s+Math.max(0,v[1]-p[i-1][1]):s,0);
const grade=(fn,m,w=.5)=>100*(fn(m+w/2)-fn(m-w/2))/w;
test('only the synthetic Pine final descent profile changes: exact map, length, endpoints, earlier heights, elevation gain',()=>{
 assert.equal(digest(edge.mapPoints),'45aa6e8bce51f1fcb3aa137c8ab5fa5c357827e21437895783bde1fa26a1adf9');
 assert.equal(digest(edge.elevationProfile.filter(p=>p[0]<=14800)),'9d45d7f390a8bf27295388e5d532be339c3c09e854c02faf73f0b7fecfcaa1ca');
 assert.equal(edge.lengthMeters,15000);assert.equal(edge.elevationProfile[0][1],30);assert.deepEqual(edge.elevationProfile.at(-1),[15000,30]);assert.equal(climb(edge.elevationProfile),640);
 for(let m=0;m<=14800;m+=2)assert.ok(Math.abs(newHeight(m)-oldHeight(m))<1e-8,`prior height changed at ${m}`);
});
test('final descent eases from -12% to near zero, no new elevation reversal or abrupt taper kink',()=>{
 assert.ok(Math.abs(grade(newHeight,14800)+12)<.02);
 assert.ok(Math.abs(100*(newHeight(15000)-newHeight(14999.9))/.1)<.25,'finish must approach level');
 let maxGrade=0,maxDelta=0,previous=grade(newHeight,14800);
 for(let m=14800.5;m<15000;m+=.5){const g=grade(newHeight,m);assert.ok(g<=.001,`unexpected uphill ${m}: ${g}`);maxGrade=Math.max(maxGrade,Math.abs(g));maxDelta=Math.max(maxDelta,Math.abs(g-previous));previous=g;}
 assert.ok(maxGrade<15,`peak ${maxGrade}`);assert.ok(maxDelta<.4,`0.5m grade increment ${maxDelta}`);
});
test('actual F/R circuit joins have small grade difference at tapered endpoint and unchanged closure',()=>{
 let count=0,forward=0,reverse=0,maxJump=0,maxTrainerJump=0;
 for(const c0 of WORLD_CIRCUITS){if(!c0.edges.some(e=>e===id||e==='-'+id))continue;const c=compileWorldCircuit(graph,c0),rt=createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs});let s=0;for(let i=0;i<c.legs.length-1;i++){const a=c.legs[i],b=c.legs[i+1];s+=map.get(a.edgeId).lengthMeters;const tail=(a.edgeId===id&&!a.reverse)||(b.edgeId===id&&b.reverse);if(!tail)continue;const h=m=>rt.sampleAt(m).elevationMeters;const g0=100*(h(s-.05)-h(s-3))/2.95,g1=100*(h(s+3)-h(s+.05))/2.95;const jump=Math.abs(g1-g0);maxJump=Math.max(maxJump,jump);assert.ok(jump<4,`${c.id} ${a.edgeId}→${b.edgeId} ${jump}`);assert.ok(Math.abs(h(s+.05)-h(s-.05))<.02);maxTrainerJump=Math.max(maxTrainerJump,Math.abs(sampleRideGrade(h,s+3)-sampleRideGrade(h,s-3)));count++;if(a.edgeId===id&&!a.reverse)forward++;if(b.edgeId===id&&b.reverse)reverse++;}}
 assert.ok(count>=2&&forward>0&&reverse>0);assert.ok(maxTrainerJump<2,`trainer short-window jump ${maxTrainerJump}`);
 const incoming=100*(newHeight(15000)-newHeight(14997))/3,outgoing=100*(newHeight(3)-newHeight(0))/3;assert.ok(Math.abs(outgoing-incoming)<3,`loop seam ${outgoing-incoming}`);
});
test('same physical pavement profile stays continuous and bounded through the Pine gate',()=>{
 const cache=new WeakMap(),h=(p,d)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(d);};const hubs=connectStreetFanLevels(graph,h),hub=hubs.get('pine-trailhead');const layout=createWorldRoadLayout(edge,h);
 const y=m=>{const row=layout.row(m/edge.lengthMeters);return (row.a[1]+row.b[1])/2;};
 assert.ok(Math.abs(y(15000)-hub.y)<1e-4);assert.ok(Math.abs(y(0)-hub.y)<1e-4);
 let max=0,previous=y(14800);for(let m=14801;m<=15000;m++){const v=y(m);max=Math.max(max,Math.abs(v-previous)*100);assert.ok(v>=hub.y-1e-4);previous=v;}
 assert.ok(max<20,`visual surface change ${max}%/m`);
 for(const m of [14800,14900,14950,14990,15000])assert.ok(Math.abs(y(m)-(edge.surfaceElevation(m/edge.lengthMeters)+WORLD_ROAD_LIFT))<1e-4);
});
