import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync(new URL('../docs/route-candidates/'+name,import.meta.url),'utf8'));
test('all five raised D902 features have independent classified LiDAR context, not synthetic decks',()=>{
 const report=read('telegraphe-north-lidar-bridge-gates.json'),road=read('telegraphe-north-ign.json');
 assert.equal(report.status,'source-support-review-no-activation');assert.equal(report.trainerEligible,false);
 assert.equal(report.bridgeGates.length,5);
 for(const row of report.bridgeGates){const old=road.diagnostics.bridgeGates.find(x=>x.id===row.id);assert.ok(old);assert.equal(row.fromM,old.fromM);assert.equal(row.toM,old.toM);assert.match(row.snapshotSha256,/^[a-f0-9]{64}$/);assert.ok(row.id.endsWith('2309936')?!(row.classes['17']>0):row.classes['17']>0);assert.ok(row.samples.length>=3);assert.ok(row.samples.every(p=>Number.isFinite(p.roadZM)&&p.deck.points>=0&&p.ground.points>=0));assert.equal(row.clearanceVerified,false);}
 assert.equal(report.nearbyAtGrade.stationM,5594.323229478725);assert.equal(report.sourceRoadUnchanged,true);
 assert.equal(report.passName.officialToponym,'col du télégraphe');assert.ok(report.passName.distanceFromHighestRoadVertexM<7);assert.equal(report.passName.physicalSignVerified,false);
});


test('mapped Pont features match exact original road, water axes remain unverified clearance',()=>{
 const report=read('telegraphe-north-lidar-bridge-gates.json');
 assert.deepEqual(report.bridgeGates.map(x=>x.bridgeStructure.id),['construction_lineaire.153729','construction_lineaire.77484','construction_lineaire.153581','construction_lineaire.153576','construction_lineaire.153582']);
 for(const row of report.bridgeGates){ assert.equal(row.bridgeStructure.sourceXYZExactlyAgrees,true);assert.equal(row.bridgeStructure.sameProviderPhotogrammetryNotIndependentDeckZ,true);assert.equal(row.waterCrossing.clearanceVerified,false);assert.ok(row.waterCrossing.stationM>=row.fromM&&row.waterCrossing.stationM<=row.toM);assert.equal(row.status,'HOLD');}
 assert.ok(report.bridgeGates[1].deckSummary.medianMinusRoadRangeM[1]<-1.9);
 assert.equal(report.bridgeGates.at(-1).deckSummary.withPoints,0);
 assert.equal(report.nearbyAtGrade.deck.points,0);
 assert.ok(report.nearbyAtGrade.ground.medianMinusRoadM>3);
 assert.ok(report.nearbyAtGrade.groundLateralSamples.filter(x=>x.ground.points>=5).every(x=>x.ground.medianMinusRoadM>3));
 assert.equal(report.passName.sourcePlanarPrecisionM,20);
 assert.equal(report.passName.sourceZAvailable,false);
 assert.equal(report.passName.fictiveGeometry,true);
});
