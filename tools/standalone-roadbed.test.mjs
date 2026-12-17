import test from 'node:test';
import assert from 'node:assert/strict';
import {fitStandaloneRoadbed, roadStripRows} from '../assets/standalone-roadbed.js';
import {terrainHeightAt} from '../assets/world-mountain-terrain.js';
const p=(x,z,y=0)=>({x,z,y}),right={x:0,z:1};
test('clips the exact sloping asphalt triangles without lowering already-clear or distant ground',()=>{
  const H=new Float32Array(17*17).fill(1),pts=[p(-28,-1),p(22,-1,2)],R=[right,right];
  const result=fitStandaloneRoadbed(H,16,96,pts,R,{loop:false});
  assert.ok(result.changed>0);assert.equal(H[0],1);
  for(let x=-28;x<=22;x+=.27)for(let z=-4.5;z<=2.5;z+=.25)assert.ok(terrainHeightAt(H,16,96,x,z)<(x+28)*2/50-.07);
  const old=H.slice(); const second=fitStandaloneRoadbed(H,16,96,pts,R,{loop:false});
  assert.equal(second.changed,0); assert.deepEqual(H,old);
});
test('closed strips add one final span, open imported tracks never get a fake crossing back home',()=>{
  const pts=[p(-26,-20),p(22,-20),p(22,20)],R=pts.map(()=>right);
  assert.equal(roadStripRows(pts,true),4);assert.equal(roadStripRows(pts,false),3);
  const open=new Float32Array(25*25).fill(5),closed=open.slice();
  fitStandaloneRoadbed(open,24,96,pts,R,{loop:false});
  fitStandaloneRoadbed(closed,24,96,pts,R,{loop:true});
  assert.equal(terrainHeightAt(open,24,96,-2,0),5);
  assert.ok(terrainHeightAt(closed,24,96,-2,0)<0);
});
