import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../assets/vendor/three/0.160.0/build/three.module.js';
import {buildingsGeometry,villagePavements} from '../../assets/limburg-ride/preview-geometry.mjs';

test('regional facade palette preserves mapped building geometry',()=>{
 const b={id:123,kind:'house',height:6,heightStatus:'mapped',ring:[[0,0],[8,0],[8,6],[0,6],[0,0]]};
 const a=buildingsGeometry(T,[b],()=>0),r=buildingsGeometry(T,[b],()=>0,()=>0,new Map(),true);
 for(const key of ['geometry','masonryGeometry','roofGeometry']){
  assert.deepEqual(a[key].attributes.position.array,r[key].attributes.position.array);
 }
 const colors=o=>[...o.geometry.attributes.color.array,...o.masonryGeometry.attributes.color.array];
 assert.notDeepEqual(colors(a),colors(r));
});
test('village pavement survives near-edge rounding and rejects obstructed sites',()=>{
 const model={length:20,frameAt:s=>({x:s,z:0,y:0,tx:1,tz:0,yaw:Math.PI/2})};
 const buildings=()=>[{ring:[[4,4],[5,4]]}];
 const open=villagePavements(T,model,8,buildings,()=>.849,{conflict:()=>false},0,12);
 const blocked=villagePavements(T,model,8,buildings,()=>.849,{conflict:()=>true},0,12);
 assert.ok(open.paving&&open.curb);
 assert.equal(blocked.paving,null);assert.equal(blocked.curb,null);
});
