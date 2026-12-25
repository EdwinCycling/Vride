import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir = new URL('../docs/route-candidates/',import.meta.url);
const topo=readFileSync(new URL('galibier-north-ign-topology.json',dir));
const x=JSON.parse(readFileSync(new URL('valloire-observed-corridor.json',dir),'utf8'));
test('original road remains immutable; candidate not enabled',()=>{
 assert.equal(x.topologySha256,createHash('sha256').update(topo).digest('hex'));
 assert.equal(x.sourceRoadUnchanged,true); assert.equal(x.status,'HOLD');assert.equal(x.publicCatalogue,false);assert.equal(x.trainerEligible,false);
 assert.equal(x.seamOriginal.deltaM,-2.5);assert.equal(x.seamOriginal.interpolationPermitted,false);
});
test('continuous measured top corridor distinctly class2 and class17',()=>{
 assert.equal(x.observations.length,39);
 x.observations.forEach((v,i)=>{assert.equal(v.stationM,5418+2*i);assert.ok(v.pointCount>=29);assert.ok(v.p90MinusP10M<=.21);assert.equal(v.class,v.stationM>=5460&&v.stationM<=5478?17:2)});
 assert.ok(x.observedAdjacentStationGradeRangePct[0]>0);assert.ok(x.observedAdjacentStationGradeRangePct[1]<10);
 assert.equal(x.independentBridge.underDeckClearanceVerified,false);assert.equal(x.independentBridge.hydroFictiveCentreline,true);
});
test('signed municipal direction matches while temporary closure remains unresolved',()=>{
 assert.equal(x.municipalAccess.signedDate,'2026-01-21');assert.equal(x.municipalAccess.directionEvidenceMatchesReverseLocalEdges,true);assert.equal(x.municipalAccess.temporaryEventClosuresPossible,true);assert.equal(x.municipalAccess.currentOutdoorAccessVerified,false);
});
