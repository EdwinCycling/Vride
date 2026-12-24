import test from 'node:test';
import assert from 'node:assert/strict';
import {shapeWorldConnectorCurves} from '../assets/world-connector-curves.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';

const segment=(id,kind,points,elevationProfile)=>({id,kind,mapPoints:points,lengthMeters:routePolylineLength(points),elevationProfile});
const points=Array.from({length:2001},(_,i)=>[i*5,0]);
const nearby=Array.from({length:141},(_,i)=>[1660+i*5,34]);
const band=(graph)=>shapeWorldConnectorCurves(graph,{measure:false,allowed:(q,p,s,m)=>m>=1660&&m<=2360&&q[1]>=0}).reports[0].accepted.find(x=>x.from===1660&&x.to===2360);

test('connector collision uses local interpolated profile heights, not the terminal elevation',()=>{
 const ramp=segment('coast-to-track','connector',points,[[0,0],[10000,100]]);
 const high=segment('foreign','road',nearby,[[0,100],[700,100]]);
 // At the evaluated band the ramp is 16.6–23.6m; the foreign road is at 100m.
 // Evaluating both at their final heights would falsely veto the positive bend.
 assert.ok(band({segments:[ramp,high]}),'a vertically separated road must not veto an unrelated bend');
 const nearLevel=segment('foreign','road',nearby,[[0,16.6],[700,23.6]]);
 assert.equal(band({segments:[ramp,nearLevel]}),undefined,'a same-level physical road must veto the bend');
});

test('surfaceElevation callbacks receive finite clamped fractions',()=>{
 const fractions=[];const ramp={...segment('coast-to-track','connector',points,[[0,0],[10000,100]]),surfaceElevation:f=>{fractions.push(f);return f*100}};
 const high=segment('foreign','road',nearby,[[0,100],[700,100]]);
 assert.ok(band({segments:[ramp,high]}));assert.ok(fractions.length>0);assert.ok(fractions.every(f=>Number.isFinite(f)&&f>=0&&f<=1));assert.ok(fractions.some(f=>f>.16&&f<.24));
});

test('actual coast-to-track preserves authored endpoints/profile, and the accepted bend is broad and finite',()=>{
 const source=WORLD_MAP_GRAPH.segments.find(s=>s.id==='coast-to-track');const g=buildWorldRouteGeometry(WORLD_MAP_GRAPH);const edge=g.segments.find(s=>s.id===source.id);
 assert.deepEqual(edge.elevationProfile,source.elevationProfile);assert.equal(edge.lengthMeters,source.lengthMeters);
 const start=g.nodes.find(n=>n.id===edge.from),end=g.nodes.find(n=>n.id===edge.to);
 assert.deepEqual(edge.mapPoints[0],[start.x,start.y]);assert.deepEqual(edge.mapPoints.at(-1),[end.x,end.y]);assert.ok(edge.mapPoints.every(p=>p.every(Number.isFinite)));
 // Native test station ~1831m is within the accepted 1660–2360m visual arc.
 // Check local heading increments remain bounded; no source elevations altered.
 let max=0,dist=0;for(let i=2;i<edge.mapPoints.length;i++){const a=edge.mapPoints[i-2],b=edge.mapPoints[i-1],c=edge.mapPoints[i];dist+=Math.hypot(b[0]-a[0],b[1]-a[1]);if(dist<1640||dist>2380)continue;const d=Math.atan2(c[1]-b[1],c[0]-b[0])-Math.atan2(b[1]-a[1],b[0]-a[0]);max=Math.max(max,Math.abs(Math.atan2(Math.sin(d),Math.cos(d))));}assert.ok(max<.2,`bend heading jump ${max}`);
});
