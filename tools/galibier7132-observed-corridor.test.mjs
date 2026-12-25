import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir=new URL('../docs/route-candidates/',import.meta.url);
const topo=readFileSync(new URL('galibier-north-ign-topology.json',dir));
const x=JSON.parse(readFileSync(new URL('galibier7132-observed-corridor.json',dir),'utf8'));
test('original incompatible source seam preserved and withheld',()=>{assert.equal(x.topologySha256,createHash('sha256').update(topo).digest('hex'));assert.equal(x.sourceRoadUnchanged,true);assert.equal(x.trainerEligible,false);assert.equal(x.publicCatalogue,false);assert.ok(Math.abs(x.seamOriginal.deltaM-4.4)<1e-8);assert.equal(x.seamOriginal.interpolationPermitted,false);assert.equal(x.seamObserved.pointCount,68);assert.equal(x.seamObserved.observedMedianZ,1550.25);});
test('separate observed class17 and class2 at exact stations, no fabricated clearance',()=>{assert.equal(x.observations.length,50);assert.equal(x.fineMntFinitePixels,13650);x.observations.forEach((v,i)=>{assert.equal(v.stationM,7080+i*2);assert.ok(v.pointCount>=40);assert.ok(v.p90MinusP10M<=.14);assert.equal(v.class,v.stationM>=7112&&v.stationM<=7124?17:2)});assert.deepEqual(x.observedAdjacentStationGradeRangePct,[2,6]);assert.equal(x.independentBridge.underDeckClearanceVerified,false);});
