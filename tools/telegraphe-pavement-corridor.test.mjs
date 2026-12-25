import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync(new URL('../docs/route-candidates/'+name,import.meta.url),'utf8'));
test('ortho-correlated measured corridor is contiguous but stays held, original road untouched',()=>{
 const r=read('telegraphe-2307460-pavement-corridor.json');
 assert.equal(r.sourceRoadUnchanged,true);assert.equal(r.publicCatalogue,false);assert.equal(r.trainerEligible,false);assert.equal(r.joinGate.passed,false);
 assert.equal(r.samples.length,51);assert.ok(r.samples.every((p,i)=>p.stationM===340+2*i&&[2,17].includes(p.selectedClass)&&p.selected.count>=40&&p.selected.p10p90SpreadM<=.15&&Number.isFinite(p.observedSurfaceZM)));
 assert.equal(r.diagnostics.bothClassesOverlapCount,2);assert.ok(r.diagnostics.bothClassesMaxMedianDeltaM<.051);
 assert.equal(r.diagnostics.stationsAllThreeLateralCountAtLeast5,46);assert.ok(r.diagnostics.maxReliableLateralMedianRangeM<.06);
 assert.ok(r.diagnostics.tenMetreObservedGradeRangePct[0]>2.7&&r.diagnostics.tenMetreObservedGradeRangePct[1]<4.3);
 assert.ok(Math.abs(r.diagnostics.joinStartObservedMinusOriginalM)>.3&&Math.abs(r.diagnostics.joinEndObservedMinusOriginalM)>.4);
 assert.equal(r.atGrade5594.status,'HOLD');assert.match(r.atGrade5594.reason,/shade and vegetation/);
});
