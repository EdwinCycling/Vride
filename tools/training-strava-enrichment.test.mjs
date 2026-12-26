import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {stravaTrainingActivities,storedStravaEnrichmentHtml} from '../assets/training-strava-enrichment.mjs';
import {createTrainingInsightsSource} from '../assets/training-insights-details.mjs';
import {buildTrainingView} from '../assets/training-ui-model.mjs';
import {buildTrainingInsights} from '../assets/training-insights-model.mjs';

const root=path.resolve(import.meta.dirname,'..');
const ride=(id,extra={})=>({id,source:'strava-export',rideType:'outdoor',startedAt:'2026-12-20T10:00:00.000Z',routeName:'Strava '+id,
 distanceMeters:40000,movingSeconds:5400,elapsedSeconds:5600,summaryMetrics:{averagePower:190,weightedAveragePower:205},...extra});
const stored=id=>({id,day:'2026-12-20',source:'strava-owner-streams',power:[{durationSeconds:5,watts:900},{durationSeconds:60,watts:420},{durationSeconds:300,watts:310},{durationSeconds:1200,watts:260},{durationSeconds:3600,watts:230}],
 climbs:[{distance:3200,gain:210,grade:6.5,averagePower:280}],
 checkpoints:[{kind:'start',geoPlace:'Utrecht',geoCountry:'NL',temperatureC:4.5,windSpeedKmh:18,weatherStationName:'De Bilt'}],metadata:null});
const dayOf=r=>r.startedAt.slice(0,10);

test('Training studio uses archive Strava rides plus persisted Strava efforts from getStravaAutoResults',()=>{
 const rides=[ride('strava-export-11'),ride('strava-export-12'),{id:'ride-1700000000000',startedAt:'2026-12-20T10:00:00.000Z'}];
 const activities=stravaTrainingActivities(rides,[stored('strava-export-11')],{dayOf});
 assert.deepEqual(activities.map(a=>a.id),['strava-export-11','strava-export-12']);
 assert.equal(activities[0].activity.enriched,true);
 assert.equal(activities[1].activity.enriched,false);
 assert.equal(activities[0].activity.weightedAveragePowerWatts,205);
 const view=buildTrainingView({asOfDay:'2026-12-25',weekContaining:'2026-12-20',ftpTimeline:[{effectiveAt:'2026-01-01T00:00:00.000Z',watts:250}],measuredActivities:activities,selectedEffortRideId:'strava-export-11'});
 assert.equal(view.invalid,0);
 assert.equal(view.measuredCount,0);
 assert.equal(view.records.find(r=>r.durationSeconds===300).watts,310);
 assert.equal(view.records.find(r=>r.durationSeconds===300).rideId,'strava-export-11');
 assert.equal(view.rideDrilldown.selected.id,'strava-export-11');
 assert.equal(view.rideDrilldown.selected.curve.find(e=>e.durationSeconds===300).watts,310);
 assert.ok(view.weekly.days.some(d=>d.actual?.count>0));
});

test('native measured rides keep working next to Strava summary rides',()=>{
 const strava=stravaTrainingActivities([ride('strava-export-11')],[stored('strava-export-11')],{dayOf});
 const native={id:'ride-1797750000000',day:'2026-12-20',activity:{startedAt:'2026-12-20T08:00:00.000Z',activeDurationSeconds:3,segments:[{startSecond:0,durationSeconds:3,source:'power-meter',watts:[200,210,220]}]}};
 const view=buildTrainingView({asOfDay:'2026-12-25',weekContaining:'2026-12-20',measuredActivities:[native,...strava]});
 assert.equal(view.invalid,0);
 assert.equal(view.measuredCount,1);
});

test('insights source exposes persisted efforts and checks legacy rides for missing sensor data',async()=>{
 const rows=[ride('strava-export-11'),ride('strava-export-12')];
 const requested=[];
 const source=createTrainingInsightsSource({getOwner:()=>'owner-a',getRides:async()=>rows,discoverYears:async()=>[2026],loadYears:async()=>{},
  getStravaAutoResults:uid=>uid==='owner-a'?[stored('strava-export-11')]:[],
  requestStravaStreams:async id=>{requested.push(id);return {ok:false,status:404};},
  timezone:()=>'UTC',now:()=>new Date('2026-12-25T12:00:00Z')});
 const snapshot=await source.getSnapshot();
 assert.equal(snapshot.rows.length,2);
 assert.deepEqual(snapshot.measuredActivities.map(a=>a.id),['strava-export-11']);
 const insights=buildTrainingInsights({rows:snapshot.rows,asOfDay:snapshot.asOfDay,activities:snapshot.measuredActivities,archiveComplete:true});
 assert.equal(insights.profile.points.find(p=>p.seconds===300).all,310);
 const details=await source.loadDetails({startDay:'2026-01-01',endDay:'2026-12-25',types:['outdoor']});
 assert.deepEqual(requested,['11','12']);
 assert.ok(details.activities.some(a=>a.id==='strava-export-11'));
 assert.equal(details.persisted,1);
});

test('ride details render the stored Strava enrichment (efforts, climbs, geo, weather)',()=>{
 const html=storedStravaEnrichmentHtml(ride('strava-export-11'),[stored('strava-export-11')],{nl:true});
 assert.match(html,/data-strava-stored-enrichment/);
 assert.match(html,/310 W/);
 assert.match(html,/210 m/);
 assert.match(html,/Utrecht/);
 assert.match(html,/De Bilt/);
 assert.equal(storedStravaEnrichmentHtml(ride('strava-export-12'),[stored('strava-export-11')]),'');
 assert.equal(storedStravaEnrichmentHtml({id:'ride-1'},[stored('strava-export-11')]),'');
});

test('ride.html wires Training and ride details to the durable Strava results and refreshes on new results',()=>{
 const html=fs.readFileSync(path.join(root,'ride.html'),'utf8');
 assert.match(html,/createTrainingInsightsSource\(\{[\s\S]{0,600}?getStravaAutoResults:uid=>stravaAutoSync\.getResults\(uid\)/);
 assert.match(html,/stravaTrainingActivities\(refreshHistoryRows\(\),stravaAutoSync\.getResults\(uid\)/);
 assert.match(html,/loadTrainingData:scope\.owner\?\(\)=>loadTrainingStudioData\(scope\):undefined/);
 assert.match(html,/renderStoredStravaEnrichment\(a\);/);
 assert.match(html,/vride-strava-auto-results',event=>\{[^\n]*trainingWorkspace\.refresh/);
});
