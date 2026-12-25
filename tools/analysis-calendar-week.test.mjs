import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarWeekSummary} from '../assets/analysis-calendar-week.mjs';

const rows=[
 {day:'2024-12-30',source:'strava-api',distanceMeters:10000,movingSeconds:1800,ascentMeters:50,sufferScore:20},
 {day:'2025-01-01',source:'native',distanceMeters:5000,movingSeconds:900,ascentMeters:null,sufferScore:99},
 {day:'2025-01-01',source:'strava-export',distanceMeters:0,movingSeconds:0,ascentMeters:0,sufferScore:0},
 {day:'2025-01-06',source:'strava-api',distanceMeters:9000,movingSeconds:900,ascentMeters:80,sufferScore:30}
];

test('calendar weeks cross year boundaries and keep missing measurements distinct from zero',()=>{
 const v=calendarWeekSummary(rows,'2025-01-01',{start:'2024-12-30',end:'2025-01-07',archiveComplete:true});
 assert.equal(v.start,'2024-12-30');assert.equal(v.end,'2025-01-06');assert.equal(v.rideCount,3);assert.equal(v.activeDays,2);
 assert.deepEqual(v.values.distanceMeters,{known:15000,measured:3,complete:true});
 assert.deepEqual(v.values.ascentMeters,{known:50,measured:2,complete:false});
 assert.deepEqual(v.values.effort,{known:20,measured:2,complete:false});
 assert.equal(v.days[1].values.distanceMeters.known,0);
});

test('partial scopes and incomplete archives do not imply complete or zero measurements',()=>{
 const v=calendarWeekSummary(rows,'2025-01-01',{start:'2025-01-01',end:'2025-01-04',archiveComplete:false});
 assert.equal(v.days[0].inScope,false);assert.equal(v.days[0].values.distanceMeters,null);
 assert.deepEqual(v.days[3].values.distanceMeters,{known:null,measured:0,complete:false});
 assert.deepEqual(v.values.distanceMeters,{known:5000,measured:2,complete:false});
 assert.throws(()=>calendarWeekSummary(rows,'2025-01-04',{start:'2025-01-01',end:'2025-01-04'}),RangeError);
});
