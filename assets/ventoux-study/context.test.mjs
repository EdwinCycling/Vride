import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

test('background has valid dimensions, checksum and source attribution',()=>{
  const meta=JSON.parse(readFileSync(new URL('../ventoux-runtime/context/terrain.json',import.meta.url)));
  const data=readFileSync(new URL('../ventoux-runtime/context/terrain.u16',import.meta.url));
  assert.equal(meta.schema,'vride.ventoux.context.v1');
  assert.equal(meta.projection,'EPSG:2154');
  assert.equal(data.length,meta.width*meta.height*2);
  assert.equal(createHash('sha256').update(data).digest('hex'),meta.sha256);
  assert.equal(meta.sourceFiles[0].arcSeconds,1);
  assert.equal(meta.validFraction,1);
  assert.equal(meta.verticalDatum,'EGM96');
  assert.equal(meta.localOffsetMeters,0);
});

test('mapped roadside features have provenance and valid geometry',()=>{
  const d=JSON.parse(readFileSync(new URL('./roadside.json',import.meta.url)));
  assert.equal(d.license,'ODbL-1.0');
  assert.match(d.sourcePbfSha256,/^[a-f0-9]{64}$/);
  assert.ok(d.features.some(f=>f.kind==='guard_rail'));
  for(const f of d.features){
    assert.ok(['guard_rail','retaining_wall','wall','parapet','handrail','jersey_barrier'].includes(f.kind));
    assert.ok(f.points.length>=2&&f.points.every(p=>p.length===2&&p.every(Number.isFinite)));
  }
});

test('distant horizon retains source coverage and checksum',()=>{
  const meta=JSON.parse(readFileSync(new URL('../ventoux-runtime/horizon/terrain.json',import.meta.url)));
  const data=readFileSync(new URL('../ventoux-runtime/horizon/terrain.u16',import.meta.url));
  assert.equal(meta.stepMeters,200);
  assert.ok(meta.validFraction>=.8);
  assert.equal(meta.verticalDatum,'EGM96');
  assert.equal(data.length,meta.width*meta.height*2);
  assert.equal(createHash('sha256').update(data).digest('hex'),meta.sha256);
  assert.ok(meta.sourceFiles.every(f=>f.url.startsWith('https://')&&/^[a-f0-9]{64}$/.test(f.sha256)));
});
