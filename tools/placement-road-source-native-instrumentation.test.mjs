import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {injectRoadSourceWitness,ROAD_WITNESS_HOOK,ROAD_APRON_HOOK} from './placement-road-source-native-instrumentation.mjs';
const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
test('private response-only hook uses actual same road builder and merge, never adds GPU meshes or certifies unsupported terrain/static',()=>{
 const injected=injectRoadSourceWitness(html);assert.notEqual(injected,html);assert.equal(injected.replace(ROAD_WITNESS_HOOK,'').replace(ROAD_APRON_HOOK,''),html);assert.equal((injected.match(/window\.__qaRoadSourceWitness=/g)||[]).length,1);assert.match(ROAD_WITNESS_HOOK,/buildGraphRoadRun\(entry\.layout/);assert.match(ROAD_WITNESS_HOOK,/joinedGeometry\(/);assert.match(ROAD_WITNESS_HOOK,/matrixWorld\.elements/);assert.match(ROAD_APRON_HOOK,/qaRoadApronOwners\.set\(node\.id,apron\)/);assert.doesNotMatch(ROAD_WITNESS_HOOK,/scene\.add\(|new THREE\.Mesh\(/);assert.match(ROAD_WITNESS_HOOK,/terrainComplete:false,staticComplete:false/);assert.throws(()=>injectRoadSourceWitness('not a ride page'));
});

test('new native source identity binds exact build and route context, and rejects historical area proof before launching browser',()=>{
 const runner=readFileSync(new URL('./placement-road-source-native-qa.py',import.meta.url),'utf8');
 assert.match(ROAD_WITNESS_HOOK,/buildCommit:window\.__qaRoadSourceBaselineCommit/);assert.match(ROAD_WITNESS_HOOK,/routeId:selectedWorldItinerary\(\)\?\.id/);assert.match(ROAD_WITNESS_HOOK,/christmas:XMAS,configKey:placementRuntime/);assert.match(ROAD_WITNESS_HOOK,/revision=JSON\.stringify\(\['world-source-road-v2',context\]\)/);
 assert.match(runner,/area_proof\['commit'\]==head/);assert.ok(runner.indexOf("area_proof['commit']==head")<runner.indexOf('sync_playwright() as pw'));assert.match(runner,/initial\['plan'\]\['key'\]==area_proof\['plan'\]\['key'\]/);
});
