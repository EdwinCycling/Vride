import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {landmarkModels} from '../../assets/landmark-models.mjs';

test('the shared Ventoux tower includes the housing, plinth and instruments',()=>{
  const model=landmarkModels.ventouxTdfTower,bytes=readFileSync(new URL(model.url));
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  const names=new Set(json.nodes.map(n=>n.name));
  for(const name of ['Concrete shaft','Tapered concrete plinth','Red aerial housing',
    'White aerial housing','Aerial cap','Sonic sensor base','Shield cap'])assert.ok(names.has(name),name);
  const materials=new Set(json.materials.map(m=>m.name));
  assert.ok(materials.has('Aviation red')&&materials.has('Aviation white'));
  assert.equal(model.heightMeters,69);
  assert.deepEqual(bytes,readFileSync(new URL('../../assets/ventoux-study/models/ventoux-tdf-tower.glb',import.meta.url)));
});
