import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createCertifiedPlacementQa} from '../assets/landscape-objects/placement-source-qa-adapter.mjs';
// Actual negative-only audit. The measured aggregate 102-area road witness is
// NOT a complete contiguous group geometry/terrain/static certificate.
const [coveragePath,roadPath]=process.argv.slice(2);if(!coveragePath||!roadPath)throw Error('Usage: node tools/placement-source-qa-native-hold.mjs <native-coverage-proof.json> <native-road-proof.json>');
const coverage=JSON.parse(readFileSync(coveragePath,'utf8')),proof=JSON.parse(readFileSync(roadPath,'utf8'));
assert.equal(coverage.commit,proof.commit);assert.equal(proof.areaCount,102);assert.equal(proof.roadWitness.requiredCount,25);assert.equal(proof.roadWitness.chunkRoadAndApronReady,true);assert.equal(proof.roadWitness.terrainComplete,false);assert.equal(proof.roadWitness.staticComplete,false);assert.equal(proof.roadWitness.placementReady,false);
const slice=proof.roadWitness.sourceSlice;assert.equal(slice.complete,true);
const area=coverage.sceneWitness[0].coverage[0];assert.ok([area.x,area.z,area.radius].every(Number.isFinite));
const groups=[{id:'actual-observed-area-0',order:0,bounds:{minX:area.x-area.radius,maxX:area.x+area.radius,minZ:area.z-area.radius,maxZ:area.z+area.radius},reservationHalo:0,requirements:[slice]}];
let environmentCalls=0,plannerCalls=0;
const qa=await createCertifiedPlacementQa({planKey:'actual-native-negative-audit:'+proof.commit,groups,staticRecords:new Map(),makeEnvironment:()=>{environmentCalls++;throw Error('Must never run without actual complete sources');},plan:()=>{plannerCalls++;throw Error('Must never run without actual complete sources');}});
const result=qa.advance(new Map([[slice.key,slice]]));assert.equal(result.complete,false);assert.equal(result.cacheable,false);assert.equal(result.deferred.length,1);assert.deepEqual(result.items,[]);assert.deepEqual(result.decisions,[]);assert.deepEqual(result.reservations,[]);assert.equal(environmentCalls,0);assert.equal(plannerCalls,0);
console.log(JSON.stringify({commit:proof.commit,sourceRoadDigest:slice.digest,physicalOwnerCount:slice.ownerIds.length,actualArea:area,environmentCalls,plannerCalls,placementReady:false,cacheable:result.cacheable,deferred:result.deferred},null,2));
