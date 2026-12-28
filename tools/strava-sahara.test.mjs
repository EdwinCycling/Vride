import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SAHARA_VIRTUAL_ROUTE, saharaVirtualOffset, saharaVirtualPosition,createVirtualTraceRecorder,mappedTcxFromRide,stravaSaharaPayload,validSaharaTcx,virtualMapAllowed,ordinaryTcxHasCoordinates,persistNativeWithOptionalTrace } from '../assets/strava-sahara.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';
import { createWorldRouteRuntime } from '../assets/world-route-runtime.js';
import { readOwnerVirtualMapEntry } from '../netlify/functions/strava/virtual-map-owner.mjs';
const owner='alice',id='ride-1798459200000',startedAt=new Date(Number(id.slice(5))).toISOString();
const prefs={stravaVirtualMap:true,stravaVirtualMapOwner:owner};
const record=(coords,{duration=(coords.length-1)*5,distance=(coords.length-1)*100}={})=>{
 const r=createVirtualTraceRecorder({owner,rideId:id,startedAt});
 coords.forEach(([x,z],i)=>r.add({elapsed:i*5,distanceMeters:i*100,elevation:120+i,power:200,heartRate:null,cadence:80},{x,z}));
 return {id,startedAt,endedAt:new Date(Date.parse(startedAt)+duration*1000).toISOString(),durationSeconds:duration,distanceMeters:distance,routeName:'Native',virtualSaharaTrace:r.finish(owner),samples:[{elapsed:0,power:123}]};
};
const ordinary='<?xml version="1.0"?><TrainingCenterDatabase></TrainingCenterDatabase>';
const positions=xml=>[...xml.matchAll(/<LatitudeDegrees>(.*?)<\/LatitudeDegrees><LongitudeDegrees>(.*?)<\/LongitudeDegrees>/g)].map(p=>[+p[1],+p[2]]);
test('actual Sahara closed route geometry uses same start/finish and projected Libya area',()=>{
 const geometry=buildWorldRouteGeometry(WORLD_MAP_GRAPH),runtime=createWorldRouteRuntime({graph:geometry,startNodeId:'coast-start',itinerary:[{edgeId:'sahara-dunes',fromNodeId:'coast-start'}]});
 const first=runtime.sampleAt(0),trace=[0,1250,2500,3750,5000,6250,7500,8750,10000].map(d=>saharaVirtualOffset(runtime.sampleAt(d),first));
 assert.deepEqual(trace[0],trace.at(-1));assert(new Set(trace.slice(0,-1).map(p=>p.join(','))).size>=7);
 assert(saharaVirtualPosition(trace[4]).lat>28&&saharaVirtualPosition(trace[4]).lon>22);
});
test('native recording maps all points, preserves ordinary data, reverse and closed loop; account A/B isolated',()=>{
 const coords=[[0,0],[100,0],[100,100],[0,100],[0,0]],a=record(coords),before=JSON.stringify(a),mapped=stravaSaharaPayload(a,ordinary,{owner,prefs});
 assert.equal(mapped.virtualRoute,SAHARA_VIRTUAL_ROUTE);assert(validSaharaTcx(mapped.tcx,mapped.virtualRoute));assert.equal(JSON.stringify(a),before);
 assert.deepEqual(positions(mapped.tcx)[0],positions(mapped.tcx).at(-1));
 assert.deepEqual(positions(mappedTcxFromRide(record(coords.slice().reverse()),owner)),positions(mapped.tcx).reverse());
 assert(!virtualMapAllowed(prefs,'bob'));assert.equal(stravaSaharaPayload(a,ordinary,{owner:'bob',prefs}).tcx,ordinary);
 assert.equal(stravaSaharaPayload(a,ordinary,{owner,prefs:{}}).tcx,ordinary);
 for(const extra of [{source:'strava-api'},{stravaActivityId:'123'},{rideType:'outdoor'},{gpxRoutePoints:[{lat:52,lon:4}]},{virtualSaharaTrace:null},{id:'ride-not-native'}])assert.equal(stravaSaharaPayload({...a,...extra},ordinary,{owner,prefs}).tcx,ordinary);
});
test('reject mixed raw coordinates, nested/extra elements, namespace tamper and legacy marker',()=>{
 const tcx=mappedTcxFromRide(record([[0,0],[100,0],[0,0]]),owner);
 const raw='<Position> <LatitudeDegrees>52</LatitudeDegrees><LongitudeDegrees>4</LongitudeDegrees></Position>';
 const namespaced='<p:Position xmlns:p="x"><p:LatitudeDegrees>52</p:LatitudeDegrees><p:LongitudeDegrees>4</p:LongitudeDegrees></p:Position>';
 const p=tcx.match(/<Position>.*?<\/Position>/g);
 for(const bad of [tcx.replace('</Trackpoint>',raw+'</Trackpoint>'),tcx.replace('</Trackpoint>',namespaced+'</Trackpoint>'),tcx.replace(p[1],'').replace(p[0],p[0]+p[1]),tcx.replace(p[1],''),tcx.replace('</Track>',raw+'</Track>'),tcx.replace('</Trackpoint>','<lat>52</lat></Trackpoint>')])assert(!validSaharaTcx(bad,SAHARA_VIRTUAL_ROUTE));
 assert(!validSaharaTcx(tcx,'sahara-dunes-v1'));assert(ordinaryTcxHasCoordinates(ordinary.replace('</TrainingCenterDatabase>',raw+'</TrainingCenterDatabase>')));
 assert(ordinaryTcxHasCoordinates(ordinary.replace('</TrainingCenterDatabase>',namespaced+'</TrainingCenterDatabase>')));
 assert(!ordinaryTcxHasCoordinates(ordinary));
});
test('long bounded trace uses real samples only, retains both ends, rejects missing endpoint/unknown capture',()=>{
 const r=createVirtualTraceRecorder({owner,rideId:id,startedAt});
 for(let i=0;i<43200;i++)r.add({elapsed:i,distanceMeters:i*8,power:180},{x:i%1000,z:Math.floor(i/1000)});
 const t=r.finish(owner);assert(t.rows.length<=2500);assert.equal(t.rows[0][0],0);assert.equal(t.rows.at(-1)[0],43199);
 assert(t.rows.every(row=>row[1]===row[0]*8&&row[2]===row[0]%1000));assert.equal(r.finish('bob'),null);
 const a={...record([[0,0],[100,0]]),durationSeconds:43199,distanceMeters:43199*8,virtualSaharaTrace:t};
 assert(mappedTcxFromRide(a,owner));assert.equal(mappedTcxFromRide({...a,durationSeconds:43250},owner),null);
 assert.equal(mappedTcxFromRide(record([[0,0],[100000,100000]]),owner),null);
 assert.equal(mappedTcxFromRide(record([[0,0],[0,0]]),owner),null);
});
test('pause/resume duplicate clock retained only when pose/distance match, no fake endpoint',()=>{
 const r=createVirtualTraceRecorder({owner,rideId:id,startedAt});
 r.add({elapsed:0,distanceMeters:0},{x:0,z:0});r.add({elapsed:5,distanceMeters:100},{x:100,z:0});r.add({elapsed:5,distanceMeters:100},{x:100,z:0});r.add({elapsed:10,distanceMeters:200},{x:200,z:0});
 assert.deepEqual(r.finish(owner).rows.map(r=>r[0]),[0,5,10]);
 r.add({elapsed:10,distanceMeters:201},{x:201,z:0});assert.equal(r.finish(owner),null);
});
test('existing owner native privateData pointer is the sole source; wrong owner, disabled consent and missing ride fail closed',async()=>{
 const a=record([[0,0],[100,0]]),documents=new Map();
 const data=(uid,key,value)=>{const serialized=JSON.stringify(value);documents.set(uid+'/'+key,{revision:1,byteLength:new TextEncoder().encode(serialized).length,chunkCount:0,value:serialized});};
 data(owner,'icsa-export-preferences',prefs);data(owner,'icsa-activities-v1',[a]);
 const seen=[];
 const userRef=uid=>({collection:()=>({doc:key=>({get:async()=>{seen.push(uid+'/'+key);const x=documents.get(uid+'/'+key);return {exists:!!x,data:()=>x};}})})});
 assert.equal(await readOwnerVirtualMapEntry(userRef,owner,id),mappedTcxFromRide(a,owner));assert(seen.every(s=>s.startsWith(owner+'/')));
 assert.equal(await readOwnerVirtualMapEntry(userRef,'bob',id),null);
 data(owner,'icsa-export-preferences',{...prefs,stravaVirtualMap:false});assert.equal(await readOwnerVirtualMapEntry(userRef,owner,id),null);
 data(owner,'icsa-export-preferences',prefs);data(owner,'icsa-activities-v1',[{...a,source:'strava-api'}]);assert.equal(await readOwnerVirtualMapEntry(userRef,owner,id),null);
});
test('ordinary TCX and telemetry remain unchanged, map only on new settings and owner cloud verification',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(html,/activity\.samples = telemetry\.samples\.filter/);
 assert.match(html,/activity\.virtualSaharaTrace=trace/);
 assert.match(html,/saveFile\(a,'tcx',tcx\(a\)\)/);
 assert.match(html,/virtualMapAllowed\(prefs,owner\)/);
 assert.match(html,/vrideFlushCloudStorage\?\.\(\[ACTIVITY_KEY,'icsa-export-preferences'\]\)/);
});
test('round trip real route engine poses through recorder and TCX; reverse traversal retains actual geometry',()=>{
 const geometry=buildWorldRouteGeometry(WORLD_MAP_GRAPH),runtime=createWorldRouteRuntime({graph:geometry,startNodeId:'coast-start',itinerary:[{edgeId:'sahara-dunes',fromNodeId:'coast-start'}]});
 const make=forward=>{
  const r=createVirtualTraceRecorder({owner,rideId:id,startedAt});
  for(let d=0;d<=10000;d+=50){const position=runtime.sampleAt(forward?d:10000-d);r.add({elapsed:d/10,distanceMeters:d,elevation:position.elevationMeters,power:200},position);}
  return mappedTcxFromRide({...record([[0,0],[100,0]]),durationSeconds:1000,distanceMeters:10000,virtualSaharaTrace:r.finish(owner)},owner);
 };
 const f=make(true),r=make(false);assert(validSaharaTcx(f,SAHARA_VIRTUAL_ROUTE));assert(validSaharaTcx(r,SAHARA_VIRTUAL_ROUTE));
 const fp=positions(f),rp=positions(r);assert.deepEqual(fp,rp.slice().reverse());assert.deepEqual(fp[0],fp.at(-1));assert.equal(fp.length,201);
});
test('chunked owner privateData verifies revision, uses only owner-selected native record and never accepts mismatched bytes',async()=>{
 const a=record([[0,0],[100,0]]),serialized=JSON.stringify([a]),pref=JSON.stringify(prefs),size=s=>new TextEncoder().encode(s).length;
 let reads=0,changed=false;
 const value=(key)=>key==='icsa-export-preferences'?{revision:1,byteLength:size(pref),chunkCount:0,value:pref}:{revision:changed&&reads++>0?2:1,byteLength:size(serialized),chunkCount:2,versionId:'version-1'};
 const doc=key=>({get:async()=>({exists:true,data:()=>value(key)}),collection:()=>({doc:()=>({collection:()=>({doc:i=>({get:async()=>({exists:true,data:()=>({value:i==='0'?serialized.slice(0,100):serialized.slice(100)})})})})})})});
 const userRef=uid=>{assert.equal(uid,owner);return {collection:()=>({doc})};};
 assert.equal(await readOwnerVirtualMapEntry(userRef,owner,id),mappedTcxFromRide(a,owner));
 changed=true;assert.equal(await readOwnerVirtualMapEntry(userRef,owner,id),null);
});

test('optional trace never blocks ordinary save under cloud cap or local quota',()=>{
 const a=record([[0,0],[100,0]]),original=JSON.stringify(a.samples);let calls=0;
 assert(persistNativeWithOptionalTrace({activity:a,activities:[a],maxBytes:1,persist:()=>{calls++;assert(!a.virtualSaharaTrace);return true;}}));
 assert.equal(calls,1);assert.equal(JSON.stringify(a.samples),original);
 const b=record([[0,0],[100,0]]);calls=0;
 assert(persistNativeWithOptionalTrace({activity:b,activities:[b],persist:()=>++calls===2}));
 assert.equal(calls,2);assert(!b.virtualSaharaTrace);
 const c=record([[0,0],[100,0]]);calls=0;
 assert(!persistNativeWithOptionalTrace({activity:c,activities:[c],persist:()=>{calls++;return false;}}));
 assert.equal(calls,2);assert(!c.virtualSaharaTrace);
});
