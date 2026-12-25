import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const r=JSON.parse(readFileSync(new URL('../docs/route-candidates/galibier-north-ign-topology.json',import.meta.url),'utf8'));
test('directed Galibier north path connects exact original Télégraphe point and real high pass, excludes tunnel',()=>{
 assert.equal(r.status,'HOLD-source-topology-seams-and-direction');assert.equal(r.publicCatalogue,false);assert.equal(r.trainerEligible,false);assert.equal(r.sourceRoadUnchanged,true);
 const [f,b]=r.orientations;assert.equal(f.edges.length,139);assert.equal(b.edges.length,138);assert.ok(Math.abs(f.lengthM-22968.760068300704)<1e-8);assert.ok(Math.abs(b.lengthM-23028.878953280167)<1e-8);
 assert.deepEqual(f.edges[0].sourceCoordinates[0].slice(1,4),r.sourceStartTelegrapheHighestRoadXYZ);assert.deepEqual(f.edges.at(-1).sourceCoordinates.at(-1).slice(1,4),r.sourceEndGalibierHighestRoadXYZ);assert.deepEqual(b.edges[0].sourceCoordinates[0].slice(1,4),r.sourceEndGalibierHighestRoadXYZ);assert.deepEqual(b.edges.at(-1).sourceCoordinates.at(-1).slice(1,4),r.sourceStartTelegrapheHighestRoadXYZ);
 assert.ok(r.galibierOfficialToponym.distanceToChosenOriginalHighestRoadM<6);assert.equal(r.galibierOfficialToponym.signOrRaceFinishVerified,false);
 for(const a of r.orientations){assert.ok(a.edges.every(e=>e.roadRef!=='D902B'&&e.relativeGround>=0));assert.equal(a.raisedFeatures.length,16);assert.equal(a.terrainMissingCount,0);assert.ok(a.raisedFeatures.every(e=>e.clearanceVerified===false));assert.ok(a.edges.every((e,i)=>!i||JSON.stringify(e.sourceCoordinates[0].slice(1,3))===JSON.stringify(a.edges[i-1].sourceCoordinates.at(-1).slice(1,3))));}
 assert.equal(r.reverseD902OnlyReachable,false);assert.equal(r.reverseLocalConnectorAccessReviewRequired,true);assert.equal(b.edges.filter(e=>e.roadRef===null).length,9);assert.ok(b.edges.filter(e=>e.roadRef===null).every(e=>e.directionSource==='Sens direct'));assert.ok(b.localConnectorLengthM>557);
});
test('source Z conflicts and terrain gaps remain visible, never reconciled or trainer enabled',()=>{
 const [f,b]=r.orientations;assert.equal(f.unresolvedZSeams.length,4);assert.equal(b.unresolvedZSeams.length,3);assert.ok(f.unresolvedZSeams.some(s=>s.deltaM>4.39));assert.ok(b.unresolvedZSeams.some(s=>s.deltaM<-4.39));
 assert.ok(r.orientations.every(p=>p.unresolvedZSeams.every(s=>s.interpolationPermitted===false)&&p.trainerEligible===false));assert.ok(f.originalRoadMinusCoarseGroundRangeM[0]<-14);assert.equal(r.terrain.valid,r.terrain.total);assert.equal(r.terrain.role,'independent coarse ground context; not road Z');assert.equal(f.valleyMinimumOriginalZM,1400.7);
});
