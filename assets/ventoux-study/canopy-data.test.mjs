import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeCanopyTile} from './canopy-data.mjs';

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
