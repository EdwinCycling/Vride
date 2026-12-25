import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync(new URL('../docs/route-candidates/'+name,import.meta.url),'utf8'));
test('measured extension overlaps and meets documented endpoint review tolerance without claiming exact contact',()=>{
 const r=read('telegraphe-2307460-compatible-joins.json');assert.deepEqual(r.candidateRangeM,[272,462]);assert.equal(r.samples.length,96);assert.ok(r.samples.every((p,i)=>p.stationM===272+i*2&&p.selected.count>=40&&p.selected.p10p90SpreadM<=.3));
 assert.ok(r.cropOverlap.every(p=>Math.abs(p.centralMinusJoinCropM)<.02));
 for(const a of Object.values(r.endpointDiagnostics)){assert.equal(a.sourceCompatibleWithinReviewTolerance,true);assert.ok(Math.abs(a.observedMinusOriginalM)<=.15);assert.ok(Math.abs(a['8mSourceSlopePct']-a['8mObservedSlopePct'])<1.5);assert.equal(a.exactHeightJoin,false);}
 assert.equal(r.sourceRoadUnchanged,true);assert.equal(r.localVisualOverlayEligible,true);assert.equal(r.measuredContactSurfaceEligible,false);assert.equal(r.trainerEligible,false);assert.equal(r.joinGate.passed,false);assert.equal(r.allOtherBridgeAndTerrainGatesRemainHeld,true);
 assert.equal(r.measurementDiagnostics.stationsAllThreeLateralCountAtLeast5,91);
});
