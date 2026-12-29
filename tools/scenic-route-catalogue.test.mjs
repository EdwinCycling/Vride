import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial} from '../assets/world-time-trials.js';
import {SCENIC_WORLD_CIRCUITS,SCENIC_WORLD_POINTS,reverseWorldLegs} from '../assets/scenic-world-itineraries.mjs';
import {SIMULATED_EXTRA_ROUTES,reverseSimulatedLegs} from '../assets/simulated-route-catalogue.mjs';
import {isD1091Route,verifyD1091RuntimeMetadata} from '../assets/d1091-route-metadata.mjs';import {reconstructVirtualD1091} from '../assets/d1091-corridor-stage2.mjs';
import {planLowerPordoiDerivedProfile} from '../assets/simulated-sella-lower-pordoi.mjs';
import {planGardenaDerivedProfile} from '../assets/simulated-sella-gardena-owner.mjs';
import {loadSimulatedRoute,loadSimulatedRouteRows,joinSimulatedRoads} from '../assets/simulated-routes.mjs';
import {validateBetaPackage} from '../assets/beta-route-preview.mjs';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {catalogueKindOf,landscapeAssessment,landscapeStars} from '../assets/route-landscape-rating.mjs';
import {filterLibraryRoutes,worldLibraryRoutes} from '../assets/route-library-data.mjs';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';

const read=async url=>JSON.parse(await readFile(url,'utf8'));
const fetcher=async url=>({ok:true,json:()=>read(url)});
const sources=(await Promise.all(['coast','sellaronda','france'].map(async id=>validateBetaPackage(
 await read(new URL('../assets/beta-route-packages/'+id+'/manifest.json',import.meta.url)),id).routes))).flat();
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);

test('all curated world circuits and point-to-point routes connect and run in both directions',()=>{
 assert.equal(SCENIC_WORLD_CIRCUITS.length,20);assert.equal(SCENIC_WORLD_CIRCUITS.filter(r=>!r.catalogHidden).length,18);assert.equal(SCENIC_WORLD_POINTS.length,34);
 for(const d of SCENIC_WORLD_CIRCUITS){
  const c=compileWorldCircuit(graph,d),ride=createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs});
  assert(c.closed);ride.advance(c.distanceMeters+1);assert.equal(ride.getState().fromNodeId,c.start);
  const opposite=SCENIC_WORLD_CIRCUITS.find(x=>x.id===(d.id.endsWith('-return')?d.id.slice(0,-7):d.id+'-return'));
  assert(opposite);assert.deepEqual(opposite.edges,reverseWorldLegs(d.edges));
 }
 for(const d of SCENIC_WORLD_POINTS){
  const c=compileWorldTimeTrial(graph,d),ride=createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs,finite:true});
  assert.notEqual(c.start,c.finishNodeId);assert.equal(ride.advance(c.distanceMeters+10).state.finished,true);
 }
});

test('virtual combinations are startable, stay within the same region and have continuous road joins',async()=>{
 const rows=await loadSimulatedRouteRows(sources,{fetcher});assert.equal(SIMULATED_EXTRA_ROUTES.length,32);
 for(const spec of SIMULATED_EXTRA_ROUTES){
  const row=rows.find(r=>r.id===spec.id),course=await loadSimulatedRoute(spec.id,{fetcher});
  assert(row?.startable&&row.profile.length>1);assert(Number.isFinite(row.maxGrade),spec.id+' maximum grade');assert.equal(course.simulation.region,spec.region);
  assert(row.sourceIds.every(id=>sources.some(s=>s.id===id&&s.betaPackage===spec.region)));
  let length=0,ascent=0;
  for(let i=1;i<course.road.length;i++){
   const a=course.road[i-1],b=course.road[i],run=Math.hypot(b[0]-a[0],b[2]-a[2]);
   assert(run>0&&run<8.3,spec.id+' step '+run);assert(Math.abs(b[1]-a[1])/run<.18,spec.id+' grade');length+=run;
   ascent+=Math.max(0,b[1]-a[1]);
  }
  assert(Math.abs(length/row.distanceMeters-1)<.006,spec.id+' distance');
  // Legs are quantized and their heights eased over bounded junctions. The
  // catalogue's total climb must still agree with the actual joined ride.
  if(isD1091Route(spec.id)){const [metadata,source,terrainSource]=await Promise.all(['../assets/simulated-routes/d1091-metadata.json','../assets/d1091-corridor-review-source.json','../assets/d1091-stage2-terrain-source.json'].map(async p=>JSON.parse(await readFile(new URL(p,import.meta.url),'utf8'))));const modeled=reconstructVirtualD1091({source,route:course,terrainSource});assert.equal(row.ascentMeters,verifyD1091RuntimeMetadata(metadata,course,modeled).ascentMeters,spec.id+' modeled picker/ride climb');assert(Math.abs(ascent-course.simulation.ascentMeters)<3,spec.id+' original joined source climb');}else if(course.gardenaOwnerRelease){const gardena=planGardenaDerivedProfile(course);assert(gardena,spec.id+' reviewed Gardena runtime model');assert.equal(gardena.stations.lengthM,course.stations.lengthM);assert.deepEqual(gardena.road.map(p=>[p[0],p[2]]),course.road.map(p=>[p[0],p[2]]),spec.id+' source XZ');const pre={...course,road:gardena.road,stations:gardena.stations,simulation:{...course.simulation,ascentMeters:course.simulation.ascentMeters+gardena.deltaAscent}},lower=course.lowerPordoiRelease?planLowerPordoiDerivedProfile(pre):null;if(course.lowerPordoiRelease)assert(lower,spec.id+' reviewed combined lower-Pordoi model');const modeled=lower?.road??gardena.road,ascentModeled=pre.simulation.ascentMeters+(lower?.ascentDelta??0);assert(Math.abs(row.ascentMeters-ascentModeled)<1e-6,spec.id+' composed picker/ride climb');assert(Math.abs(ascent-course.simulation.ascentMeters)<3,spec.id+' original joined source climb');let modeledAscent=0;for(let i=1;i<modeled.length;i++)modeledAscent+=Math.max(0,modeled[i][1]-modeled[i-1][1]);assert(Math.abs(modeledAscent-row.ascentMeters)<3,spec.id+' modeled joined climb: '+modeledAscent+' vs '+row.ascentMeters);}else if(course.lowerPordoiRelease){const modeled=planLowerPordoiDerivedProfile(course);assert(modeled,spec.id+' reviewed lower-Pordoi runtime model');assert.equal(row.ascentMeters,modeled.ascentMeters,spec.id+' modeled picker/ride climb');assert(Math.abs(ascent-course.simulation.ascentMeters)<3,spec.id+' original joined source climb');let modeledAscent=0;for(let i=1;i<modeled.road.length;i++)modeledAscent+=Math.max(0,modeled.road[i][1]-modeled.road[i-1][1]);assert(Math.abs(modeledAscent-row.ascentMeters)<3,spec.id+' modeled joined climb: '+modeledAscent+' vs '+row.ascentMeters);}else{assert.equal(course.simulation.ascentMeters,row.ascentMeters,spec.id+' picker/ride climb');assert(Math.abs(ascent-row.ascentMeters)<3,spec.id+' joined climb: '+ascent+' vs '+row.ascentMeters);}
 }
 assert.throws(()=>joinSimulatedRoads([[[0,0,0],[1,0,0]],[[20,0,0],[21,0,0]]]),/sluiten/);
 assert.deepEqual(reverseSimulatedLegs(['sim-marmotte-glandon']),['-sim-marmotte-glandon']);
});

test('landscape stars are reproducible, distinct from difficulty and support type and minimum-score filters',()=>{
 const low={id:'track',landscapeLegs:[{lengthMeters:1000,features:['built'] }],profile:[{elevation:10},{elevation:10}]};
 const high={id:'alps',type:'collection',landscapeLegs:[{lengthMeters:20000,features:['alpine','forest','hills','fields','water']}],profile:[{elevation:400},{elevation:2400}]};
 assert.equal(landscapeAssessment(low).stars,1);assert.equal(landscapeAssessment(high).stars,5);
 assert.equal(landscapeAssessment({...high,maxGrade:25}).stars,5);assert.equal(landscapeStars(4),'★★★★☆');
 assert.deepEqual(filterLibraryRoutes([low,high],{view:'combination',scenery:'4'}),[high]);
 assert.equal(catalogueKindOf({type:'descent'}),'descent');
 const rows=worldLibraryRoutes({graph,definitions:SCENIC_WORLD_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
 assert(rows.every(r=>Number.isInteger(landscapeAssessment(r).stars)&&landscapeAssessment(r).stars>=1));
});
