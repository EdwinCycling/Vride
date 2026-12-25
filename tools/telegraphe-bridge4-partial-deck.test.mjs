import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync(new URL('../docs/route-candidates/'+name,import.meta.url),'utf8'));
test('bridge4 classified deck observed only on first part; no fabricated latter deck or clearance',()=>{
 const r=read('telegraphe-2309859-partial-deck-review.json');assert.equal(r.status,'HOLD-partial-class17-only');assert.equal(r.sourceRoadUnchanged,true);assert.equal(r.trainerEligible,false);assert.equal(r.measuredContactSurfaceEligible,false);
 assert.equal(r.partialDeckObservations.length,7);assert.ok(r.partialDeckObservations.every(p=>p.deckClass17.count>=20&&p.deckClass17.spreadM<=.3&&p.stationM<r.sourceWaterCrossing.stationM));
 assert.equal(r.measuredDeckFootprint.pastOriginalWaterCrossingCount,0);assert.ok(r.partialDeckIntervalM[1]<r.toM-6);
 assert.ok(r.allStationObservations.some(p=>p.deckClass17.count===0&&p.groundClass2.count>100));assert.ok(r.allStationObservations.some(p=>p.deckTopMinusFineMntM>4));
 assert.equal(r.lowerContext.verticalClearanceM,null);assert.equal(r.lowerContext.clearanceVerified,false);assert.ok(r.lowerContext.topMinusNearbyChannelGroundM>6);
 assert.ok(r.approachObservationsNoCorrection.length===10);assert.ok(r.separateChannelObservations.some(p=>p.offsetAlongSourceHydroAxisM===8&&p.groundClass2.count===49));
});
