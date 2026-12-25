import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyseMeasuredPower,compileFtpTimeline} from '../assets/training-power-core.mjs';
import {deriveRideTrainingMetrics} from '../assets/training-ride-metrics.mjs';
import {buildTrainingView} from '../assets/training-ui-model.mjs';

const day='2026-12-23';
const activity=(watts=200,ftp=true)=>({
 startedAt:day+'T10:00:00Z',activeDurationSeconds:1800,
 segments:[{source:'power-meter',startSecond:0,durationSeconds:1800,watts:Array(1800).fill(watts)}],
 ftpTimeline:compileFtpTimeline(ftp?[{effectiveAt:'2026-01-01T00:00:00Z',watts:250}]:[]),
 provenance:{method:'vride-measured-observed-second-v2',finalized:true,completeForDailyLoad:true},
 sensorSummary:{heartRate:{measuredSeconds:1800,observedMean:140}}
});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' ≈ '+expected);

test('complete same-ride power and heart rate yield work, intensity, variability and efficiency',()=>{
 const source=activity(),m=deriveRideTrainingMetrics(analyseMeasuredPower(source),source);
 near(m.averagePowerWatts,200);near(m.normalizedPowerWatts,200);near(m.workKj,360);
 near(m.intensityFactor,.8);near(m.trainingLoad,32);near(m.variabilityIndex,1);near(m.efficiencyFactor,200/140);
 const view=buildTrainingView({asOfDay:day,weekContaining:day,ftpTimeline:source.ftpTimeline,
  measuredActivities:[{id:'r',day,activity:source}],selectedEffortRideId:'r'});
 near(view.rideDrilldown.selected.metrics.variabilityIndex,1);
});

test('FTP is not inferred and efficiency requires complete finalized same-duration heart rate',()=>{
 const source=activity(200,false),a=analyseMeasuredPower(source);
 let m=deriveRideTrainingMetrics(a,source);
 assert.equal(m.intensityFactor,null);assert.equal(m.trainingLoad,null);near(m.variabilityIndex,1);
 source.sensorSummary.heartRate.measuredSeconds=1799;
 assert.equal(deriveRideTrainingMetrics(a,source).efficiencyFactor,null);
 source.sensorSummary.heartRate.measuredSeconds=1800;source.provenance.finalized=false;
 assert.equal(deriveRideTrainingMetrics(a,source).heartRateBpm,null);
 source.provenance.finalized=true;source.provenance.completeForDailyLoad=false;
 assert.equal(deriveRideTrainingMetrics(a,source).efficiencyFactor,null);
});

test('partial power and zero denominators never become complete metrics',()=>{
 const source=activity();source.segments[0].watts[50]=null;
 const partial=deriveRideTrainingMetrics(analyseMeasuredPower(source),source);
 assert.equal(partial.averagePowerWatts,null);assert.equal(partial.workKj,null);
 assert.equal(partial.variabilityIndex,null);assert.equal(partial.efficiencyFactor,null);
 const zero=activity(0),m=deriveRideTrainingMetrics(analyseMeasuredPower(zero),zero);
 assert.equal(m.workKj,0);assert.equal(m.variabilityIndex,null);
 assert.equal(deriveRideTrainingMetrics({method:'summary',status:'complete'},source).trainingLoad,null);
});
