import test from 'node:test';import assert from 'node:assert/strict';
import {windyCanyonWind} from '../assets/world-windy.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
test('windy canyon maintains Bft 4–7 headwind with slight crosswinds',()=>{for(let m=0;m<=10000;m+=25){let w=windyCanyonWind(m);assert.ok(w.beaufort>=4&&w.beaufort<=7);assert.ok(w.along>0);assert.ok(Math.abs(w.across/w.along)<.3);}});
test('Windy Ride is a closed circuit with a ten kilometre canyon and gentle gradients',()=>{let g=buildWorldRouteGeometry(WORLD_MAP_GRAPH);let e=g.segments.find(s=>s.id==='windy-canyon'),r=compileWorldCircuit(g,WORLD_CIRCUITS.find(x=>x.id==='windy-ride'));assert.equal(e.lengthMeters,10000);assert.ok(Math.abs(routePolylineLength(e.mapPoints)/10000-1)<.03);assert.ok(r.distanceMeters>10000);for(let i=1;i<e.elevationProfile.length;i++){let a=e.elevationProfile[i-1],b=e.elevationProfile[i];assert.ok(Math.abs((b[1]-a[1])/(b[0]-a[0]))<=.02);}});

test('wind arrow points downwind on coast and canyon in both travel directions',async()=>{
 const {windMarkerPose}=await import('../assets/world-windy.js');
 for(const source of [[0,-1],[1,0],[0,1],[-1,0]]){
   const p=windMarkerPose({canyon:false},1,source,8);
   assert.ok(p.downX*source[0]+p.downZ*source[1]<-.99999);
   assert.ok(Math.abs(Math.cos(p.yaw)-p.downX)<1e-8);
   assert.ok(Math.abs(-Math.sin(p.yaw)-p.downZ)<1e-8);
 }
 for(const sign of [-1,1]){
  const p=windMarkerPose({canyon:true,length:9200,m:1180,tx:.6,tz:.8},sign);
  assert.ok(sign*(p.downX*.6+p.downZ*.8)<-.96);
  assert.ok(p.speed>=7);
 }
});

test('screen wind reverses side with rider heading, and headwind/tailwind are not lateral', async()=>{
 const {windScreenFlow}=await import('../assets/world-windy.js');
 assert.deepEqual(windScreenFlow(270,0),{x:1,y:0,angle:0});  // west wind passes a northbound rider left to right
 assert.deepEqual(windScreenFlow(270,180),{x:-1,y:0,angle:180});
 assert.deepEqual(windScreenFlow(0,0),{x:0,y:1,angle:90});
 assert.deepEqual(windScreenFlow(0,180),{x:0,y:-1,angle:-90});
 const mixed=windScreenFlow(315,0);
 assert.ok(mixed.x>.7 && mixed.y>.7);
});
test('halve moving wind streaks while preserving roadside wind objects and speed', async()=>{
 const {readFileSync}=await import('node:fs');
 const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const tags=ride.match(/<div id="windStreaks" [^\n]*<\/div>/)?.[0].match(/<i /g);
 assert.equal(tags?.length,7);
 assert.match(ride,/ratios: \[\.015,\.12,\.22,\.32,\.42,\.52,\.62,\.72,\.82,\.92\]/); // one sign plus nine active vanes
 assert.match(ride,/ratios: \[\.12,\.38,\.64,\.88\]/);
 assert.match(ride,/WIND_MPS = \[0, 1, 3, 5, 7, 10, 12, 15\]/);
});
