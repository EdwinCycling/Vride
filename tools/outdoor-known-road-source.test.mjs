import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLoadedKnownGeometryBundle,exportPlannedKnownGpx} from '../assets/outdoor-known-road-source.mjs';
import {compileKnownRoadGraph,repeatKnownTrack} from '../assets/outdoor-known-road-graph.mjs';
const ownerId='synthetic-owner',getOwner=()=>ownerId,t=Date.parse('2026-01-01T10:00:00Z');
const p=(lon,sec,ele)=>({lat:0,lon,recordedAt:t+1000*sec,elevationMeters:ele,elevationSource:ele==null?null:'gpx-ele'});
const loaded={sourceKind:'user-supplied-original-gps',persistence:'none',validation:{startDifferenceSeconds:0,durationDifferenceSeconds:0},ride:{id:'test',ownerId,source:'user-original-gpx',rideType:'outdoor',segments:[[p(0,0,10),p(.001,20,11),p(.002,40,12),p(.02,60,13),p(.021,80,14)]]}};
test('owner-bound loaded original geometry retains valid timed spans and splits gaps, no data leakage',()=>{
 const b=buildLoadedKnownGeometryBundle({ownerId,getOwner,loadedRecords:[loaded],catalog:[{id:'test',routeName:'Original'}],revision:'1'});
 assert.equal(b.tracks.length,1);assert.equal(b.tracks[0].segments.length,2);assert.equal(b.tracks[0].segments[0].points[1][2],11);assert.equal(b.tracks[0].segments[0].points[1].length,3);assert.equal(b.tracks[0].segments[0].direction,'observed-forward');
 assert.equal(buildLoadedKnownGeometryBundle({ownerId,getOwner:()=>null,loadedRecords:[loaded]}),null);
 assert.equal(buildLoadedKnownGeometryBundle({ownerId,getOwner,loadedRecords:[{...loaded,ride:{...loaded.ride,source:'strava-api'}}]}).tracks.length,0);
 assert.equal(buildLoadedKnownGeometryBundle({ownerId,getOwner,loadedRecords:[{...loaded,ride:{...loaded.ride,ownerId:'another'}}]}).tracks.length,0);
});
test('planned GPX preserves GPS points, omits missing altitude/time, escapes names and no activity metadata',()=>{
 const b=buildLoadedKnownGeometryBundle({ownerId,getOwner,loadedRecords:[{...loaded,ride:{...loaded.ride,segments:[[p(0,0,10),p(.001,20,null)]]}}]});
 const route=repeatKnownTrack(compileKnownRoadGraph({tracks:b.tracks}),'test');const gpx=exportPlannedKnownGpx(route,{name:'A & B <route>'});
 assert.ok(gpx.includes('A &amp; B &lt;route&gt;'));assert.ok(gpx.includes('<trkpt lat="0" lon="0.001"></trkpt>'));assert.equal(gpx.includes('<time>'),false);assert.equal(gpx.includes('synthetic-owner'),false);
 assert.throws(()=>exportPlannedKnownGpx({...route,newRoadMeters:1}));assert.throws(()=>exportPlannedKnownGpx({...route,currentAccessVerified:true}));
});

test('unproven altitude discarded, mutated route elevation cannot export against original edge records',()=>{
 const l={...loaded,ride:{...loaded.ride,segments:[[p(0,0,10),{...p(.001,20,15),elevationSource:'fit-record-altitude'}]]}};
 const b=buildLoadedKnownGeometryBundle({ownerId,getOwner,loadedRecords:[l]});assert.equal(b.tracks[0].segments[0].points[1][2],null);
 const route=repeatKnownTrack(compileKnownRoadGraph({tracks:b.tracks}),'test');assert.ok(exportPlannedKnownGpx(route).includes('<ele>10</ele>'));
 const changed={...route,coordinates:route.coordinates.map(c=>c.slice())};changed.coordinates[1][2]=15;
 assert.throws(()=>exportPlannedKnownGpx(changed),/oorspronkelijke/);
 const geometryChanged={...route,coordinates:route.coordinates.map(c=>c.slice())};geometryChanged.coordinates[1][0]=.002;
 assert.throws(()=>exportPlannedKnownGpx(geometryChanged),/oorspronkelijke/);
});
