import test from 'node:test';
import assert from 'node:assert/strict';
import * as pine from '../assets/pine-stream.js';
for (const length of [4.2,4.6]) test(`Pine bridge ${length}: banks under existing deck, open creek span`,()=>{
  const deck=14, ground=()=>11.1;
  const stones=pine.pineBridgeAbutments({x:60,z:80,tx:.6,tz:.8,deckLengthMeters:length,deckWidthMeters:2.7},ground,deck);
  assert.ok(stones.length>=12&&stones.length<=80);
  const along=[-1,1].map(s=>stones.filter(b=>s*b.along>0));
  for (const bank of along) {
    assert.ok(bank.length>3);
    assert.ok(Math.max(...bank.map(b=>b.y+b.height/2))>=deck-.06);
    assert.ok(Math.min(...bank.map(b=>b.y-b.height/2))<=11.1);
  }
  for(const b of stones){
    assert.ok(Math.abs(b.along)-b.depth/2>length*.28);
    assert.ok(Math.abs(b.along)+b.depth/2<=length/2+.011);
    assert.ok(b.y+b.height/2<=deck+.001);
    assert.ok(Math.abs(b.across)+b.width/2<=1.351);
  }
});
test('Pine bridge: do not fake a viaduct on a deep ravine',()=>{
  const stones=pine.pineBridgeAbutments({x:60,z:80,tx:.6,tz:.8,deckLengthMeters:4.6,deckWidthMeters:2.7},()=>11,26);
  assert.deepEqual(stones,[]);
});
