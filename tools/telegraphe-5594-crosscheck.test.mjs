import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync(new URL('../docs/route-candidates/'+name,import.meta.url),'utf8'));
test('alternate ortho and separate ODbL centreline corroboration do not silently create road-Z',()=>{
 const r=read('telegraphe-5594-alignment-crosscheck.json'),o=read(r.independentOSM.sourceOffer);
 assert.equal(r.status,'HOLD-no-certified-asphalt-height');assert.equal(r.sourceRoadUnchanged,true);assert.equal(r.trainerEligible,false);assert.equal(r.publicCatalogue,false);
 assert.equal(r.independentIGN.orthoSnapshots.length,4);assert.ok(r.independentIGN.pointCount>300000);
 assert.ok(r.independentOSM.nearestDistanceM>2.49&&r.independentOSM.nearestDistanceM<2.51);
 assert.equal(r.independentOSM.samplesAtIndependentAxis['1.5'].class2Points,178);assert.ok(r.independentOSM.samplesAtIndependentAxis['1.5'].medianMinusOriginalM>3.19);
 assert.equal(o.license,'ODbL 1.0');assert.equal(o.attribution,'© OpenStreetMap contributors');assert.equal(o.wayId,'159410310');assert.ok(o.nodes.length>200);assert.ok(o.nodes.every(n=>Object.keys(n).length===3));
 assert.match(r.decision,/No proposed road elevation correction/);
});
