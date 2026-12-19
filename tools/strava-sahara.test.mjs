import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SAHARA_VIRTUAL_ROUTE, saharaVirtualOffset, saharaVirtualPosition, stravaSaharaPayload } from '../assets/strava-sahara.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';
import { createWorldRouteRuntime } from '../assets/world-route-runtime.js';

const tcxFor = samples => '<?xml version="1.0"?><TrainingCenterDatabase><Track>'+samples.map((sample,i)=>
  '<Trackpoint><Time>2026-12-19T12:00:0'+i+'Z</Time><DistanceMeters>'+sample.distanceMeters+'</DistanceMeters><Extensions><Watts>164</Watts></Extensions></Trackpoint>').join('')+'</Track></TrainingCenterDatabase>';

test('the actual Sahara 10km loop projects as a closed virtual route, with partial rides not closed early',()=>{
  const geometry=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const desert=geometry.segments.find(edge=>edge.id==='sahara-dunes');
  assert.equal(desert.lengthMeters,10000);
  const graph=geometry;
  const runtime=createWorldRouteRuntime({graph,startNodeId:'coast-start',itinerary:[{edgeId:'sahara-dunes',fromNodeId:'coast-start'}]});
  const first=runtime.sampleAt(0);
  const trace=[0,1250,2500,3750,5000,6250,7500,8750,10000].map(distance=>saharaVirtualOffset(runtime.sampleAt(distance),first));
  assert.deepEqual(trace[0],trace.at(-1));
  assert.ok(new Set(trace.slice(0,-1).map(p=>p.join(','))).size>=7);
  const middle=saharaVirtualPosition(trace[4]), origin=saharaVirtualPosition(trace[0]);
  assert.ok(Math.abs(middle.lon-origin.lon)>.01);
  assert.ok(middle.lat>30 && middle.lat<32 && middle.lon>-5 && middle.lon<-3);
  assert.equal(saharaVirtualOffset({...first,segmentId:'coast-west'},first),null);
});

test('only marked Sahara uploads get positions, original recorded time, distance and power stay intact',()=>{
  const samples=[{distanceMeters:1,virtualSaharaOffset:[0,0],elevation:10},{distanceMeters:140,virtualSaharaOffset:[50,-100],elevation:25},{distanceMeters:240}];
  const ordinary={id:'ride-one',routeName:'Sahara Dunes',samples};
  const tcx=tcxFor(samples);
  assert.deepEqual(stravaSaharaPayload(ordinary,tcx),{id:'ride-one',name:'Sahara Dunes',tcx});
  const mapped=stravaSaharaPayload({...ordinary,stravaVirtualRoute:SAHARA_VIRTUAL_ROUTE},tcx);
  assert.equal(mapped.virtualRoute,SAHARA_VIRTUAL_ROUTE);
  assert.equal(mapped.tcx.match(/<Position>/g).length,2);
  assert.match(mapped.tcx,/<\/Time><Position>.*?<\/Position><AltitudeMeters>10\.0<\/AltitudeMeters><DistanceMeters>1<\/DistanceMeters>/);
  assert.equal(mapped.tcx.replace(/<Position>.*?<\/Position>(<AltitudeMeters>.*?<\/AltitudeMeters>)?/g,''),tcx);
});

test('legacy, stationary, malformed and oversized traces leave the existing upload untouched',()=>{
  const samples=[{distanceMeters:0,virtualSaharaOffset:[0,0]},{distanceMeters:0,virtualSaharaOffset:[0,0]},{distanceMeters:3,virtualSaharaOffset:[999999,0]}];
  const ordinary={id:'ride-one',routeName:'Sahara Dunes',samples,stravaVirtualRoute:SAHARA_VIRTUAL_ROUTE};
  const tcx=tcxFor(samples);
  assert.equal(stravaSaharaPayload(ordinary,tcx).tcx,tcx);
  assert.equal(stravaSaharaPayload(ordinary,tcx).virtualRoute,undefined);
  assert.equal(saharaVirtualPosition([Infinity,0]),null);
  const good=[samples[0],{distanceMeters:30,virtualSaharaOffset:[30,0]}];
  assert.equal(stravaSaharaPayload({...ordinary,samples:good},tcxFor(good)+' '.repeat(899800)).virtualRoute,undefined);
});

test('only Strava requests use the virtual track; normal TCX downloads keep the original file',()=>{
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
  assert.match(html,/selectedWorldItinerary\(\)\?\.id === 'sahara'/);
  assert.match(html,/body:JSON\.stringify\(stravaSaharaPayload\(a,tcx\(a\)\)\)/);
  assert.match(html,/saveFile\(a,'tcx',tcx\(a\)\)/);
});
