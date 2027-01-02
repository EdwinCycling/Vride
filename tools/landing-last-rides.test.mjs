import test from 'node:test';
import assert from 'node:assert/strict';
import {selectLandingRides,sameLandingRide,rideDaysAgo,landingRideMetrics,landingRidesMarkup,latestLandingRide} from '../assets/landing-last-rides.mjs';
import {createDurableRideArchive} from '../firebase/durable-ride-archive.mjs';

const native=(n,date)=>({id:'ride-'+String(n).padStart(13,'0'),startedAt:date,routeName:'Albulapas',distanceMeters:12000,durationSeconds:1800});
const strava=(id,date)=>({id:'strava-export-'+id,stravaActivityId:String(id),source:'strava-export',startedAt:date,distanceMeters:12000,durationSeconds:1800});
test('latest rides are independent, and a confirmed upload suppresses the duplicate',()=>{
 const v=native(1,'2027-01-01T10:00:00Z'),s=strava(42,'2026-12-30T10:00:00Z');
 assert.deepEqual(selectLandingRides([s,v]),{vride:v,strava:s});
 assert.deepEqual(selectLandingRides([s,v],{confirmedId:()=>42}),{vride:v,strava:null});
 const newer=strava(43,'2027-01-02T10:00:00Z');
 assert.equal(selectLandingRides([s,v,newer],{confirmedId:()=>42}).strava,newer);
 const laterNative=native(2,'2027-01-03T10:00:00Z');
 assert.equal(selectLandingRides([s,v,laterNative],{confirmedId:id=>id===v.id?42:null}).strava,v);
});
test('legacy matching requires close time and distance, and respects conflicting IDs',()=>{
 const v=native(1,'2027-01-01T10:00:00Z'),s=strava(42,'2027-01-01T10:00:20Z');
 assert.equal(sameLandingRide(v,s,null),true);
 assert.equal(sameLandingRide(v,s,99),false);
 assert.equal(sameLandingRide(v,{...s,distanceMeters:4000},null),false);
});
test('cards show local calendar age and real metrics, with safe titles and missing data',()=>{
 const v={...native(1,'2027-01-01T10:00:00Z'),routeName:'<Ride>',samples:[{power:150,heartRate:130},{power:170,heartRate:140}]};
 assert.equal(rideDaysAgo(v.startedAt,new Date('2027-01-03T12:00:00Z')),2);
 assert.equal(rideDaysAgo('invalid'),null);
 const m=landingRideMetrics(v);assert.equal(m.power,'160 W');assert.equal(m.heart,'135 bpm');assert.equal(m.speed,'24 km/h');
 const html=landingRidesMarkup({vride:v,strava:null},{now:new Date('2027-01-03T12:00:00Z')});
 assert.match(html,/2 dagen geleden/);assert.match(html,/&lt;Ride&gt;/);assert.match(html,/data-last-ride="vride"/);assert.doesNotMatch(html,/data-last-ride="strava"/);
});
test('latest archive summary skips uncommitted migrations and checks ownership',async()=>{
 let owner='u',queries=0;
 const hidden={id:'strava-export-1',data:()=>({startEpochMs:2,migrationId:'a'.repeat(64)})};
 const visible={id:'strava-export-2',data:()=>({startEpochMs:1,summaryJson:JSON.stringify(strava(2,'2026-01-01T10:00:00Z')),sampleCount:3})};
 const sdk={doc:()=>({}),collection:()=>({}),orderBy:()=>({}),documentId:()=>'',limit:()=>({}),startAfter:()=>({}),query:()=>({}),
  getDocFromServer:async()=>({exists:()=>false}),getDocsFromServer:async()=>({docs:queries++?[visible]:Array(10).fill(hidden)})};
 const archive=createDurableRideArchive({db:{},sdk,owner:'u',getOwner:()=>owner});
 assert.equal((await archive.latestRide()).id,'strava-export-2');assert.equal(queries,2);
 owner='other';await assert.rejects(archive.latestRide(),/Account changed/);
});

test('landing shows only the most recent ride across sources and handles empty and translated states',()=>{
 const v=native(1,'2027-01-01T10:00:00Z'),s=strava(42,'2027-01-02T10:00:00Z');
 assert.deepEqual(latestLandingRide({vride:v,strava:s}),{ride:s,source:'strava'});
 const html=landingRidesMarkup({vride:v,strava:s},{language:'de',now:new Date('2027-01-03T12:00:00Z')});
 assert.match(html,/data-last-ride="strava"/);assert.doesNotMatch(html,/data-last-ride="vride"/);assert.match(html,/Distanz/);
 assert.deepEqual(latestLandingRide({vride:v,strava:{...s,startedAt:v.startedAt}}),{ride:v,source:'vride'});
 assert.equal(latestLandingRide({vride:null,strava:null}),null);
 assert.match(landingRidesMarkup({vride:null,strava:null},{language:'nl'}),/Geen opgeslagen rit/);
});
