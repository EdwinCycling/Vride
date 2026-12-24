import {test} from 'node:test';
import assert from 'node:assert/strict';
import { summarizeRideOverview, renderRideSummary, recordedOverviewMetric } from '../assets/activity-detail-dashboard.js';
const r={source:'strava-export',distanceMeters:25000,durationSeconds:3600,ascentMeters:320,calories:500,workKj:null,samples:[],summaryMetrics:{averagePower:180,maximumPower:450,averageSpeedKmh:25,averageHeartRate:145,averageCadence:86},stravaExport:{detailsAvailable:false}};
const t=(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]);const format=(v,u,d=0)=>`${v.toFixed(d)} ${u}`;
test('export summaries show only actual reported metrics and no invented samples or intensity',()=>{
 const o=summarizeRideOverview(r);assert.equal(o.averagePower,180);assert.equal(o.maximumPower,450);assert.equal(o.averageHeartRate,145);assert.equal(o.averageCadence,86);assert.equal(o.intensity,null);assert.equal(o.workKj,null);assert.deepEqual(r.samples,[]);
 assert.equal(recordedOverviewMetric(r,'averageSpeedKmh'),25);assert.equal(recordedOverviewMetric(r,'maximumHeartRate'),null);
 const html=renderRideSummary(r,{t,format});assert.match(html,/Imported Strava activity: summary data only/);assert.match(html,/180 W/);assert.match(html,/145 bpm/);assert.match(html,/Intensity cannot be determined/);
});
test('untrusted summary metric values on nonexports and invalid values are ignored; measured zero is preserved',()=>{
 assert.equal(recordedOverviewMetric({...r,source:'vride'},'averagePower'),null);assert.equal(recordedOverviewMetric({...r,summaryMetrics:{averagePower:0}},'averagePower'),0);assert.equal(recordedOverviewMetric({...r,summaryMetrics:{averageHeartRate:0}},'averageHeartRate'),null);assert.equal(recordedOverviewMetric({...r,summaryMetrics:{averagePower:-2}},'averagePower'),null);
});
