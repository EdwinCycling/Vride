import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync(new URL('../docs/route-candidates/'+name,import.meta.url),'utf8'));
test('bridge5 pavement observations and lower hydro remain independent of uncertified deck',()=>{
 const r=read('telegraphe-2309936-pavement-review.json');assert.equal(r.status,'HOLD-no-class17-deck-certification');assert.equal(r.pointCount,203373);assert.equal(r.classesInExtendedCrop['17'],undefined);assert.equal(r.classesInExtendedCrop['9'],undefined);
 assert.equal(r.sourceRoadUnchanged,true);assert.equal(r.trainerEligible,false);assert.equal(r.contactCertified,false);assert.equal(r.measuredContactSurfaceEligible,false);
 assert.equal(r.pavementObservations.length,20);assert.ok(r.pavementObservations.every((p,i)=>p.stationM===10202+2*i&&p.notCertifiedDeck&&p.class2InVisiblePavementMask.count>=135&&p.class2InVisiblePavementMask.spreadM<=.211));
 assert.ok(r.observedLocalSlopeRangePct[0]>3.9&&r.observedLocalSlopeRangePct[1]<8.6);assert.ok(r.bridgeClass2MedianMinusSourceRangeM[0]>-.7&&r.bridgeClass2MedianMinusSourceRangeM[1]<.1);
 assert.equal(r.lowerContext.verticalClearanceM,null);assert.equal(r.lowerContext.clearanceVerified,false);assert.ok(r.lowerContext.topMinusNearbyChannelGroundM>4.6);
});
