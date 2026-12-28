import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {WORLD_MAP_GRAPH,selectWorldExpeditionGraph} from '../assets/world-map-graph.js';
import {expeditionCircuits} from '../assets/expedition-routes.mjs';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {compileWorldCircuit,WORLD_CIRCUITS} from '../assets/world-circuits.js';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {worldLibraryRoutes} from '../assets/route-library-data.mjs';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {createWorldRoadLayout,createWorldRideSurface,connectPienzaRoadSurface,connectBorderlandsRoadSurface,createCoastSandApproach} from '../assets/ride-surface.js';
import {applyWorldConnectorDetours} from '../assets/world-connector-detours.js';
import {connectWorldCrossingHeights} from '../assets/world-crossing-heights.js';
import {createSharedRoadCorridor,sharedRoadOptionsFor} from '../assets/road-corridor.js';
const ids=['coral-passage','emerald-canopy','fjord-frost'];
const src=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const harmonize=Function(src.slice(src.indexOf('function harmonizeWorldRouteElevations'),src.indexOf('let createWorldRoadSeamClipper'))+';return harmonizeWorldRouteElevations')();
const profiles=new WeakMap();const heightAt=(p,d)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(d)};
function make(active){const graph=buildWorldRouteGeometry(selectWorldExpeditionGraph(WORLD_MAP_GRAPH,active));harmonize(graph);for(const s of graph.segments){if(s.kind!=='gpx-route'||s.nativeRouteSection)continue;const c=createSharedRoadCorridor(s.mapPoints,r=>heightAt(s.elevationProfile,r*s.lengthMeters),sharedRoadOptionsFor(s));if(c.ranges.length)s.sharedRoad=c;}applyWorldConnectorDetours(graph);connectPienzaRoadSurface(graph.segments,heightAt);connectBorderlandsRoadSurface(graph.segments,heightAt);connectWorldCrossingHeights(graph.segments,heightAt);const hubs=connectStreetFanLevels(graph,heightAt);return {graph,hubs};}
const cache=new Map();const world=active=>{const key=[...active].join(',');if(!cache.has(key))cache.set(key,make(active));return cache.get(key);};
const select=def=>new Set(ids.filter(id=>def.edges.some(e=>e.replace(/^-/,'')===id)));const reverse=def=>({...def,edges:[...def.edges].reverse().map(e=>e.startsWith('-')?e.slice(1):'-'+e)});
function audit(active){const {graph,hubs}=world(new Set(active)),node='coast-start';
const layouts=new Map();for(const s of graph.segments){if(!s.logicalOnly&&[s.from,s.to].some(n=>n===node))layouts.set(s.id,createWorldRoadLayout(s,heightAt));}
const clips=new Map();mergeStreetFanPavement(layouts,hubs,clips);const ground=()=>0,sand=new Map([['sahara-dunes',createCoastSandApproach(layouts.get('sahara-dunes'),ground,hubs.get(node).y)]]),surface=createWorldRideSurface(layouts,{clippers:clips,aprons:hubs,groundHeight:ground,sandApproaches:sand});
const rows=[];for(const [id,dir] of [['sahara-dunes','forward'],['sahara-dunes','reverse'],['coast-west','reverse']]){
  const edge=graph.segments.find(e=>e.id===id),start=dir==='forward'?edge.from:edge.to,makeRt=()=>createWorldRouteRuntime({graph:{...graph,startSegments:{...graph.startSegments,[start]:edge.id}},startNodeId:start,direction:dir});const probe=makeRt();probe.advance(edge.lengthMeters-40);
  for(const choice of probe.getState().junction.choices.filter(c=>c.edgeId===(id==='sahara-dunes'?'coast-west':'sahara-dunes'))){const rt=makeRt();rt.advance(edge.lengthMeters-40);rt.selectNextBranch(choice.choiceId,node);let total=0,turns=0,fallback=0,fits=0,reduced=0,maxAngle=0,minR=Infinity,maxYStep=0,prev=null,prevHeading=null,prevPosition=null,examples=[];
  for(let off=-15;off<=15.00001;off+=.05){const d=edge.lengthMeters+off,ref=rt.sampleSurfaceAt(d);for(const lane of [-1.75,0,1.75]){const p=surface.sample(ref,lane,{});total++;if(ref.expeditionTurn)turns++;if(ref.expeditionTurn&&!p?.expeditionTurn){fallback++;if(examples.length<10)examples.push({off,lane,kind:'fallback',point:[ref.expeditionTurn.x,ref.expeditionTurn.z]});}if(!p||!Number.isFinite(p.y)){fits++;continue;}const out={};if(!surface.fitBicycle(ref,lane,1,out,m=>[rt.sampleSurfaceAt(Math.max(0,d-m)),rt.sampleSurfaceAt(d+m)])){fits++;if(examples.length<10)examples.push({off,lane,kind:'fit'});}else if(out.laneUsed!==lane)reduced++;
   if(lane===0){const heading=Math.atan2(p.tz,p.tx);if(prevHeading!==null){const delta=Math.abs(Math.atan2(Math.sin(heading-prevHeading),Math.cos(heading-prevHeading))),step=Math.hypot(p.x-prevPosition[0],p.z-prevPosition[1]);maxAngle=Math.max(maxAngle,delta*180/Math.PI);if(delta>1e-6)minR=Math.min(minR,step/delta);maxYStep=Math.max(maxYStep,Math.abs(p.y-prev));}prev=p.y;prevHeading=heading;prevPosition=[p.x,p.z];}
  }}rows.push({id,dir,choice:choice.choiceId,total,turns,fallback,fits,reduced,maxAngle,minR,maxYStep,examples});}
}
 return rows;
}
for(const active of [[],ids])test(`mixed Sahara/Coast gate uses existing sand ramp + pavement (${active.length} expeditions)`,()=>{
  const rows=audit(active);assert.equal(rows.length,4);for(const r of rows){
   assert.equal(r.total,1803);assert.equal(r.fallback,0,JSON.stringify(r.examples));assert.equal(r.fits,0);assert.equal(r.reduced,0);
   const exactFlat=(r.id==='sahara-dunes'&&r.dir==='forward')||(r.id==='coast-west'&&r.choice==='sahara-dunes:reverse');
   if(exactFlat){assert.ok(r.turns>1000);assert.ok(r.maxAngle<.25);assert.ok(r.minR>13);assert.ok(r.maxYStep<.01);}
   else {assert.equal(r.turns,0,'held arm cannot gain any turn');assert.ok(r.maxAngle>80,'held arm retains original heading behavior');}
 }
});