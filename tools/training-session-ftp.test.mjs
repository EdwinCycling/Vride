import {test} from 'node:test';import assert from 'node:assert/strict';
import {addSessionFtp,mergeSessionFtp} from '../assets/training-session-ftp.mjs';import {buildTrainingView} from '../assets/training-ui-model.mjs';
const asOfDay='2026-12-24';
test('no default; explicit dated FTP changes only historical activities with compatible start time',()=>{
 const timeline=addSessionFtp([],{day:'2026-12-22',watts:'250',asOfDay});assert.deepEqual(timeline,[{effectiveAt:'2026-12-22T00:00:00.000Z',watts:250}]);
 const activity={startedAt:'2026-12-22T10:00:00Z',activeDurationSeconds:600,segments:[{startSecond:0,durationSeconds:600,source:'power-meter',watts:Array(600).fill(200)}]};
 const view=buildTrainingView({asOfDay,weekContaining:asOfDay,ftpTimeline:timeline,dayStatus:[],measuredActivities:[{id:'one',day:'2026-12-22',activity}]});
 assert.equal(view.ftp.watts,250);assert.equal(view.observedWeek.loadCount,1);assert.ok(view.observedWeek.knownLoad>0);assert.equal(view.weekly.actual.load,null);assert.equal(view.trend,null);const after=addSessionFtp([],{day:'2026-12-23',watts:'250',asOfDay});const prior=buildTrainingView({asOfDay,weekContaining:asOfDay,ftpTimeline:after,measuredActivities:[{id:'one',day:'2026-12-22',activity}]});assert.equal(prior.observedWeek.loadCount,0);assert.equal(prior.observedWeek.knownLoad,0);assert.equal(prior.records[0].watts,200);
});
test('session entry validates date, W, duplicates and preserves external source entries',()=>{
 for(const row of [{day:'2026-12-25',watts:'250'},{day:'2026-02-31',watts:'250'},{day:'2026-12-22',watts:''},{day:'2026-12-22',watts:'0'},{day:'2026-12-22',watts:'2001'},{day:'2026-12-22',watts:'2e2'}])assert.throws(()=>addSessionFtp([], {...row,asOfDay}));
 const current=addSessionFtp([],{day:'2026-12-22',watts:'250',asOfDay});assert.throws(()=>addSessionFtp(current,{day:'2026-12-22',watts:'260',asOfDay}));assert.throws(()=>mergeSessionFtp(current,current));assert.equal(current[0].watts,250);
});
