import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeCanopyTile,stampCanopyShade,CANOPY_SHADE_LEVELS} from './canopy-data.mjs';

test('packed canopy retains cell, height and crown width',()=>{
  const b=new ArrayBuffer(10),v=new DataView(b);
  for(const [i,x,z,h,w] of [[0,0,0,30,24],[1,499,499,447,140]]){
    v.setUint32(i*5,(z*500+x)|(h<<18)|((w&31)<<27),true);
    v.setUint8(i*5+4,w>>>5);
  }
  assert.deepEqual(decodeCanopyTile(b,2),[[0,0,3,2.4],[499,499,44.7,14]]);
  assert.throws(()=>decodeCanopyTile(b,3));
  v.setUint32(0,0xffffffff,true);
  assert.throws(()=>decodeCanopyTile(b,2));
});

test('canopy shade records height layers and clips tile edges',()=>{
  const size=512,pixels=new Uint8Array(size*size*4);
  stampCanopyShade(pixels,size,250,250,16,12);
  const channel=(c)=>pixels.some((v,i)=>i%4===c&&v>0);
  assert.deepEqual(CANOPY_SHADE_LEVELS,[3,7,13,22]);
  assert.equal(channel(0),false);
  assert.equal(channel(1),true);
  assert.equal(channel(2),true);
  assert.equal(channel(3),false);
  const edge=new Uint8Array(size*size*4);
  stampCanopyShade(edge,size,0,0,16,12);
  assert.ok(edge.some(v=>v>0));
  const unchanged=edge.slice();
  stampCanopyShade(edge,size,-1,0,16,12);
  assert.deepEqual(edge,unchanged);
});
