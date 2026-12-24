import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as detail from '../assets/activity-detail-dashboard.js';
import {readFile} from 'node:fs/promises';
const activity={distanceMeters:12500,durationSeconds:3600,ascentMeters:123,calories:400,workKj:420,analysisThresholds:{power:[100,200],heartRate:[120,160]},samples:[{elapsed:0,power:100,heartRate:130,cadence:90},{elapsed:5,power:150,heartRate:140,cadence:80},{elapsed:10,power:250,heartRate:0,cadence:null},{elapsed:15,power:null,heartRate:null,cadence:0}]};
const labels=(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]);
const format=(v,u,d=0)=>`${v.toFixed(d)} ${u}`;

test('meaningful ride summary uses measured totals and effort, and recorded zone time not a made-up intensity score',()=>{
 const o=detail.summarizeRideOverview(activity);
 assert.equal(o.distanceKm,12.5); assert.equal(o.durationSeconds,3600);assert.equal(o.ascentMeters,123);assert.equal(o.calories,400);assert.equal(o.workKj,420);
 assert.equal(o.averagePower,500/3);assert.equal(o.maximumPower,250);assert.equal(o.averageHeartRate,135);assert.equal(o.averageCadence,170/3);
 assert.deepEqual(o.intensity,{kind:'power',zones:[2],percentage:67});
 const html=detail.renderRideSummary(activity,{t:labels,format});assert.match(html,/12\.50 km/);assert.match(html,/1:00:00/);assert.match(html,/123 m/);assert.match(html,/~400 kcal/);assert.match(html,/167 W/);assert.match(html,/135 bpm/);assert.match(html,/Z2.*67%/);assert.doesNotMatch(html,/Training score|saved automatically/i);
});
test('missing values distinguish recorded zero and unavailable readings, never manufacture calories or zones',()=>{
 const o=detail.summarizeRideOverview({legacy:true,distanceMeters:0,durationSeconds:0,samples:[{power:null,heartRate:0,cadence:null}]});
 assert.equal(o.distanceKm,0);assert.equal(o.durationSeconds,0);assert.equal(o.ascentMeters,null);assert.equal(o.calories,null);assert.equal(o.averagePower,null);assert.equal(o.averageHeartRate,null);assert.equal(o.intensity,null);
 const html=detail.renderRideSummary({distanceMeters:0,durationSeconds:0},{t:labels,format});assert.match(html,/0\.00 km/);assert.match(html,/0:00:00/);assert.match(html,/Not recorded/);assert.doesNotMatch(html,/~0 kcal/);
});
test('recorded HR zones are a valid fallback; current thresholds are never inferred for older rides',()=>{
 const a={...activity,analysisThresholds:{heartRate:[120,160]},samples:activity.samples.map(x=>({...x,power:null}))};
 assert.deepEqual(detail.summarizeRideOverview(a).intensity,{kind:'heartRate',zones:[2],percentage:100});
 assert.equal(detail.summarizeRideOverview({...activity,analysisThresholds:undefined}).intensity,null);
});
test('zone bars share a consistent three-column track and right-aligned values; summary no longer has the explanatory export card',async()=>{
 const css=await readFile(new URL('../assets/activity-detail-dashboard.css',import.meta.url),'utf8');const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(css,/\.detail-bars[^}]*grid-template-columns/);assert.match(css,/\.detail-bars li[^}]*grid-column:\s*1\s*\/\s*-1/);assert.match(css,/\.detail-bars strong[^}]*text-align:\s*right/);
 assert.doesNotMatch(ride,/<h3>Export &amp; Strava<\/h3>/);assert.match(ride,/renderRideSummary\(a,/);for(const id of ['syncStrava','exportStrava','exportGpx'])assert.match(ride,new RegExp(`id="${id}"`));
});
