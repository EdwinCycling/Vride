import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');

test('world renderer constructs the additional bridges, gates dry supports on accepted meshes, and preserves local safeguards',()=>{
 const page=read('ride.html');
 assert.match(page,/import \{[^}]*COAST_LEUVEN_VIADUCTS[^}]*BAY_EAST_COAST_VIADUCT[^}]*BORDERLANDS_CLOSURE_CROSSING[^}]*\} from '\.\/assets\/tuscan-connector-viaduct\.mjs\?v=\d+'/);
 assert.match(page,/buildTuscanViaducts\(\{[^\n]*portalFootAllowed:\(x,z\)=>z<=worldShorelineZ\(x\)\+14&&!pinePondContains\(x,z,3\)&&!pineNearBridge\(x,z,4\),additionalCrossings:\[[^\]]*\.\.\.COAST_LEUVEN_VIADUCTS,BAY_EAST_COAST_VIADUCT,BORDERLANDS_CLOSURE_CROSSING\]/);
 assert.match(page,/buildStelvioRoadSupports\(\{[^\n]*acceptedCrossings:tuscanViaducts[^\n]*pavementVisible/);
 assert.match(page,/if\(tuscanViaducts\.some\(v=>a\.segmentId===v\.segmentId&&a\.segmentProgressMeters>=v\.from&&b\.segmentProgressMeters<=v\.to\)\)return false/);
 assert.match(page,/if\(testTrainerEnabled\)document\.documentElement\.dataset\.tuscanViaducts=/);
});

test('both renderer bridge imports are present with exact current versions in the service-worker shell',()=>{
 const page=read('ride.html'),sw=read('sw.js');
 for(const name of ['stelvio-road-support.js','tuscan-connector-viaduct.mjs']){
   const asset=page.match(new RegExp(`from '\\./(assets/${name.replaceAll('.','\\.')}\\?v=\\d+)'`))?.[1];
   assert.ok(asset,name);assert.ok(sw.includes(`'/${asset}'`),`${asset} missing in SW shell`);
 }
});
