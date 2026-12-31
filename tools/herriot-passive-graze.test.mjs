import test from 'node:test';
import assert from 'node:assert/strict';
import {herriotPassivePose} from '../assets/landscape-objects/placement-stream.mjs';

test('all sheep breeds and the flock use the existing passive graze pose',()=>{
  for(const name of ['sheep','swaledale','lamb','flock'])
    assert.equal(herriotPassivePose('yorkshire.1940.'+name),'graze');
  for(const name of ['collie','friesian','resident','seven','wallLow'])
    assert.equal(herriotPassivePose('yorkshire.1940.'+name),'rest');
  assert.equal(herriotPassivePose(undefined),'rest');
});
