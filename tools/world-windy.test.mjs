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
test('keep light wind subtle, with three extra screen streaks in moderate wind only', async()=>{
 const {readFileSync}=await import('node:fs');
 const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const tags=ride.match(/<div id="windStreaks" [^\n]*<\/div>/)?.[0].match(/<i /g);
 const overlay=ride.match(/<div id="windStreaks" [^\n]*<\/div>/)?.[0];
 assert.equal(tags?.length,10);
 assert.equal(overlay?.match(/class="windStreakExtra"/g)?.length,3);
 assert.match(ride, /#windStreaks:not\(\.livelier\) \.windStreakExtra\s*\{ display:none; \}/);
 assert.match(ride, /const livelier = level >= 3;/);
 assert.match(ride, /0\.09 \+ level \* 0\.017 \+ \(livelier \? 0\.065 : 0\)/);
 assert.match(ride, /level > 0 && landing.classList.contains\('hidden'\) && !window.icsaActivity\?\.paused/);
 assert.match(ride,/ratios: \[\.015,\.12,\.22,\.32,\.42,\.52,\.62,\.72,\.82,\.92\]/); // one sign plus nine active vanes
 assert.match(ride,/ratios: \[\.12,\.38,\.64,\.88\]/);
 assert.match(ride,/WIND_MPS = \[0, 1, 3, 5, 7, 10, 12, 15\]/);
});

test('Windkloof keeps its preset even with wind off; ordinary sections stay calm', async()=>{
 const {readFileSync}=await import('node:fs');
 const {runInNewContext}=await import('node:vm');
 const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const block=ride.slice(ride.indexOf('function windComponentsMps('),ride.indexOf('function updateWindVisual()'));
 const settings={windBeaufort:0};
 let segmentId='windy-canyon',windyBaySourceId;
 const wind=runInNewContext(block+'\nwindComponentsMps',{settings,WORLD_ROUTE:true,st:{s:1000},
   worldRouteRuntime:{sampleAt:()=>({segmentId,windyBaySourceId,segmentProgressMeters:1000})},updateWindDirection(){},windyCanyonWind,
   WIND_MPS:[0,1,3,5,7],windGustFactor:()=>1,WIND_SOURCE:{north:[0,-1]},windState:{direction:'north'},
   mkPose:()=>({t:{x:0,z:-1}}),at(){}});
 const forced=windyCanyonWind(1000);
 assert.equal(forced.beaufort,5);
 assert.equal(wind().along,forced.along);
 assert.equal(wind().across,forced.across);
 settings.windBeaufort=4;
 assert.equal(wind().along,forced.along);
 // The rendered Wind Bay slice has its own ID and retains the canyon source.
 segmentId='windy-bay-slice';windyBaySourceId='windy-canyon';
 assert.equal(wind().along,forced.along);assert.equal(wind().across,forced.across);
 const visualBlock=ride.slice(ride.indexOf('function updateWindVisual()'),ride.indexOf('function syncWindControls()'));
 const windApi=await import('../assets/world-windy.js'),elements=new Map();
 const element=id=>{if(!elements.has(id))elements.set(id,{style:{setProperty(){}},classList:{toggle(){},remove(){}}});return elements.get(id);};
 const visual=runInNewContext(visualBlock+'\nupdateWindVisual',{WORLD_ROUTE:true,st:{s:1000},settings,windyCanyonWind,...windApi,
   worldRouteRuntime:{sampleAt:()=>({segmentId,windyBaySourceId,segmentProgressMeters:1000})},landing:{classList:{contains:()=>true}},
   window:{},$:element,updateWindDirection(){},mkPose:()=>({t:{x:0,z:-1}}),at(){},WIND_BEARING:{north:0},windState:{direction:'north'},
   WIND_MPS:[0,1,3,5,7,10,12,15],windGustFactor:()=>1,performance:{now:()=>0},windVisualAngles:{cardinalAngle:0,sourceAngle:0}});
 visual();assert.equal(element('windRoseDirection').textContent,'CANYON HEADWIND');assert.equal(element('windRose').hidden,false);
 windyBaySourceId=undefined;
 segmentId='bay-to-coast-start';
 assert.equal(wind().along,7);
 settings.windBeaufort=0;
 assert.equal(wind().along,0);
 assert.equal(wind().across,0);
 visual();assert.equal(element('windRose').hidden,true);
 assert.match(ride,/windMarkerPose\(retracing&&marker.canyon/);
});

test('visual wind projects depth as outward/inward diagonal motion without changing lateral direction', async()=>{
 const {windStreakProjection, windScreenFlow}=await import('../assets/world-windy.js');
 const nearLeft=windStreakProjection(windScreenFlow(0,0),-1),nearRight=windStreakProjection(windScreenFlow(0,0),1);
 assert.ok(nearLeft.x<0&&nearRight.x>0&&nearLeft.y>0&&nearRight.y>0);
 for(const p of [nearLeft,nearRight])assert.ok(Math.abs(p.y)<Math.abs(p.x)*.5);
 const tail=windStreakProjection(windScreenFlow(0,180),-1);assert.ok(tail.x>0&&tail.y<0);
 for(const side of [-1,1]){const p=windStreakProjection(windScreenFlow(270,0),side);assert.equal(p.x,1);assert.equal(p.y,0);}
});
test('heading-up wind compass relative bearing and continuity',async()=>{
 const {windHeadingUp,unwrapWindAngle}=await import('../assets/world-windy.js');
 assert.deepEqual(windHeadingUp(0,0),{cardinalAngle:0,sourceAngle:0});
 assert.deepEqual(windHeadingUp(0,90),{cardinalAngle:-90,sourceAngle:-90});
 assert.deepEqual(windHeadingUp(180,180),{cardinalAngle:-180,sourceAngle:0});
 assert.equal(unwrapWindAngle(-359,-1),-361); // exact equivalent to previous angle, not a spin
 assert.equal(unwrapWindAngle(359,1),361);
});

test('all oblique source headings avoid near-vertical streaks and fade smoothly at perspective cancellation',async()=>{
 const {windStreakProjection,windScreenFlow}=await import('../assets/world-windy.js');
 const cancelBearing=Math.atan(.64)*180/Math.PI;
 for(const angle of [cancelBearing,360-cancelBearing,180-cancelBearing,180+cancelBearing]){
  const flow=windScreenFlow(angle,0),projections=[-1,1].map(side=>windStreakProjection(flow,side));
  const cancelled=projections.reduce((a,b)=>Math.abs(a.x)<Math.abs(b.x)?a:b),moving=projections.find(p=>p!==cancelled);
  assert.ok(Math.abs(cancelled.x)<1e-8&&Math.abs(cancelled.y)<1e-8);
  assert.ok(cancelled.visibility<1e-8);assert.ok(moving.visibility>.95);
 }
 for(let heading=0;heading<360;heading+=.5)for(const side of [-1,1]){
  const flow=windScreenFlow(heading,0),p=windStreakProjection(flow,side);
  assert.ok(Math.abs(p.y)<=.45*Math.abs(p.x)+1e-10,`near vertical at ${heading}° lane ${side}`);
  assert.ok(p.visibility>=0&&p.visibility<=1);
  assert.ok(p.y===0||Math.sign(p.y)===Math.sign(flow.y));
  const next=windStreakProjection(windScreenFlow(heading+.01,0),side);
  assert.ok(Math.abs(next.visibility-p.visibility)<.003,'visibility must not flicker at cancellation');
 }
});
