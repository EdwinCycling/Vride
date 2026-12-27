import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spectatorProfile,spectatorIndex} from '../assets/spectator-studio.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url));
test('40 stable profiles use measured child assets, varied heights and builds',()=>{
  const people=Array.from({length:40},(_,i)=>spectatorProfile(i));
  for(const p of people){
    assert.equal(p.child,[3,7].includes(p.variant));
    assert.ok(p.child?p.height<1.5:p.height>=1.55);
  }
  assert.ok(new Set(people.map(p=>p.build)).size>=8);
  assert.equal(spectatorIndex('road:2:1'),spectatorIndex('road:2:1'));
});
test('all eight textured fans have motion, signed props have grips and imports are offline-versioned',()=>{
  const poses=new Set();
  for(let i=0;i<8;i++){
    const file=read('assets/roadside-models/fan-'+i+'.glb');
    assert.equal(file.readUInt32LE(8),file.length);
    const model=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
    const extras=model.nodes[0].extras;
    poses.add(extras.gesture);
    if(['sign','banner'].includes(extras.gesture))assert.ok(Number.isFinite(extras.grip));
    assert.ok(model.images.length>=2);
    for(const part of model.meshes[0].primitives)assert.ok(Number.isInteger(part.targets[0].POSITION));
  }
  assert.deepEqual([...poses].sort(),['banner','cheer','sign','watch','wave']);
  const sw=read('sw.js').toString();
  for(const f of ['ride-roadside-life.js','mountain-pass.js','simulated-huez-scenery.mjs']){
    const ref=read('assets/'+f).toString().match(/spectator-studio\.mjs\?v=\d+/)[0];
    assert.ok(sw.includes('/assets/'+ref));
  }
});
