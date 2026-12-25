import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deriveObservedBridgeDeckCandidate} from './derive-telegraphe-bridge-deck-candidate.mjs';
const read=name=>JSON.parse(readFileSync(new URL('../docs/route-candidates/'+name,import.meta.url),'utf8'));
test('only consistently observed bridge 2307460 gets a distinct held measured deck candidate',()=>{
 const evidence=read('telegraphe-north-lidar-bridge-gates.json'),before=JSON.stringify(evidence),result=deriveObservedBridgeDeckCandidate(evidence);
 assert.equal(JSON.stringify(evidence),before);
 assert.equal(result.status,'HOLD-observed-deck-only-no-runtime');
 assert.equal(result.bridgeId,'troncon_de_route.2307460');assert.equal(result.sourceRoadUnchanged,true);
 assert.equal(result.proposedDeckSamples.length,12);
 const source=evidence.bridgeGates[1].samples;
 for(let i=0;i<source.length;i++){
  const row=result.proposedDeckSamples[i],s=source[i];assert.equal(row.stationM,s.stationM);assert.equal(row.originalRoadZM,s.roadZM);assert.equal(row.proposedDeckZM,s.deck.medianZM);assert.equal(row.deckPointCount,s.deck.points);assert.ok(row.deltaM<-1.9);
 }
 assert.equal(result.transitionGate.passed,false);assert.ok(result.transitionGate.startAbsoluteJoinDifferenceM>1.9);assert.ok(result.transitionGate.endAbsoluteJoinDifferenceM>1.9);
 assert.equal(result.interpolationOrExtrapolationPermitted,false);assert.equal(result.runtimeEligible,false);
});
test('missing or low-confidence classified deck evidence cannot create a correction',()=>{
 const evidence=read('telegraphe-north-lidar-bridge-gates.json');evidence.bridgeGates[1].samples[0].deck.points=0;
 assert.throws(()=>deriveObservedBridgeDeckCandidate(evidence),/insufficient/i);
});
