import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler,createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {createWorldRideSurface,createWorldRoadLayout} from '../assets/ride-surface.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {worldLibraryRoutes,filterLibraryRoutes} from '../assets/route-library-data.mjs';
import {routeFlagMarkup,ROUTE_COUNTRIES} from '../assets/route-countries.mjs';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import {routeClimate} from '../assets/route-climate.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const ids=['coral-passage','emerald-canopy','fjord-frost'];
const definitions=WORLD_CIRCUITS.filter(c=>ids.some(id=>c.id===id||c.id===id+'-link'));
test('six catalogue choices with country flags, dirt and mixed surfaces',()=>{
 const cards=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
 assert.equal(cards.length,6);
 for(const [i,country] of ['CY','BR','NO'].entries()){
   const matches=filterLibraryRoutes(cards,{country});
   assert.deepEqual(matches.map(c=>c.id),[ids[i],ids[i]+'-link']);
   for(const c of matches)assert.ok(routeFlagMarkup(c).includes(ROUTE_COUNTRIES[country]));
 }
 assert.equal(cards.find(c=>c.id==='emerald-canopy').surface,'trail');
 assert.equal(cards.find(c=>c.id==='emerald-canopy-link').surface,'mixed');
});
for(const def of definitions)test(def.id+' closes, connects and continues into lap three',()=>{
 const c=compileWorldCircuit(graph,def);
 const runtime=createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs});
 const start=runtime.sampleAt(0);
 runtime.advance(c.distanceMeters*2+10);
 assert.equal(runtime.getState().segmentId,c.legs[0].edgeId);
 assert.ok(Math.abs(runtime.getState().segmentProgressMeters-10)<.01);
 assert.ok(Math.hypot(start.x-runtime.getState().position.x,start.z-runtime.getState().position.z)<20);
 if(c.legs.length>1)return;
 const seg=graph.segments.find(s=>s.id===def.id),h=createElevationProfileSampler(seg.elevationProfile);
 assert.ok(Math.abs(routePolylineLength(seg.mapPoints)-10000)<.01);
 const layout=createWorldRoadLayout(seg,(_,d)=>h(d));
 const road=createWorldRideSurface(new Map([[seg.id,layout]]));
 let lo=0,hi=0;
 for(let d=0;d<10000;d++){
   const grade=(h(d+1)-h(d))*100;
   lo=Math.min(lo,grade);hi=Math.max(hi,grade);
   if(d%5===0)for(const lane of [-2.7,0,2.7]){
     const p=road.sample({id:seg.id,ratio:d/10000,direction:1},lane,{});
     assert.ok(p&&Number.isFinite(p.y)&&Math.abs(p.lane-lane)<.01,seg.id+' '+d+' '+lane);
   }
 }
 const cap=[5,6,8][ids.indexOf(seg.id)];
 assert.ok(hi<=cap+.001&&lo>=-cap-.001&&hi>=cap-1,seg.id+' '+hi+' '+lo);
});
test('winter loop always snows, snowline and valley follow elevation',()=>{
 for(let i=0;i<1000;i++)assert.ok(routeClimate('fjord-frost',i/1000,415,i).snow>0);
 assert.equal(routeClimate('coast-west',0,0,12).cover,0);
 assert.ok(routeClimate('greenfell-climb',.9,410,12).cover>0);
 assert.ok(routeClimate('stelvio-ai-climb',.5,1600,12).cover>0);
});
import {weatherPool,localWeather} from '../assets/route-climate.mjs';
import {WEATHER_OPTIONS,blendWeather} from '../assets/ride-weather.mjs';
test('random tropical options never include snow, even on combination rides',()=>{
 for(const id of ['emerald-canopy','coral-passage']){
  const pool=weatherPool(WEATHER_OPTIONS,id);
  assert.ok(pool.includes('rain')&&pool.includes('mist')&&!pool.some(w=>/snow/i.test(w)));
  for(const segment of [id,'coast-west','bay-to-coast-start']){
   assert.equal(localWeather({snow:1},id,segment,false,{},{}).snow,0);
  }
 }
 assert.ok(weatherPool(WEATHER_OPTIONS,'fjord-frost').includes('heavySnow'));
});
test('tunnel stays clear in a storm, outside weather is preserved, fjord never rains',()=>{
 const storm={rain:1,hail:1,snow:0,fog:.16,storm:1,cloud:1,rays:1};
 const profiles={overcast:{...storm},heavySnow:{...storm,snow:1}};
 const tunnel=localWeather(storm,'coral-passage','coral-passage',true,{},profiles);
 for(const key of ['rain','storm','hail','snow','mote','rays','cloud'])assert.equal(tunnel[key],0,key);
  // Underwater optical attenuation is independent of atmospheric mist.
  assert.equal(tunnel.fog,.006);
 assert.equal(localWeather(storm,'coral-passage','coast-west',false,{},profiles),storm);
 assert.equal(storm.rain,1);
 const north=localWeather(storm,'fjord-frost','fjord-frost',false,{snow:.24},profiles,blendWeather);
 assert.equal(north.snow,.24);
 assert.equal(north.rain+north.hail+north.storm,0);
});

test('free warm expedition accesses and portal transitions cannot receive snow from global weather',()=>{
 const weather={snow:.8,rain:.4};
 for(const id of ['coral-passage-access','emerald-canopy-access','coral-passage','emerald-canopy']){
  assert.equal(localWeather(weather,undefined,id,false,{},{}).snow,0);
  assert.equal(weather.snow,.8,'underlying storm remains available after leaving warm route');
 }
 const profiles={overcast:{snow:1,rain:1}};
 const mix=(a,b,t)=>({snow:a.snow+(b.snow-a.snow)*t,rain:a.rain+(b.rain-a.rain)*t});
 assert.equal(localWeather(weather,undefined,'coral-passage',false,{},profiles,mix,.5).snow,0);
 assert.equal(localWeather(weather,undefined,'windy-canyon',false,{snow:0},{}).snow,.8);
});
test('warm segment snow cover is hidden without erasing the underlying storm cover',async()=>{
 const {regionalSnowCover}=await import('../assets/route-climate.mjs');
 const climate={cover:.1};
 for(const id of ['coral-passage-access','coral-passage','emerald-canopy-access','emerald-canopy']){
  assert.equal(regionalSnowCover(.8,climate,undefined,id,false),0);
 }
 assert.equal(regionalSnowCover(.8,climate,'coral-passage','coast-west',false),0);
 assert.equal(regionalSnowCover(.8,climate,undefined,'windy-canyon',false),.8);
 assert.equal(regionalSnowCover(.2,{cover:.9},undefined,'fjord-frost',false),.9);
 assert.equal(regionalSnowCover(.8,climate,undefined,'coral-passage',true),0);
});
