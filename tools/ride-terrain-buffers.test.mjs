import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTerrainPatchBuffers} from '../assets/ride-terrain-buffers.js';
class Attribute {
 constructor(array,itemSize){this.array=array;this.itemSize=itemSize;this.updates=0;}
 setUsage(usage){this.usage=usage;return this;}
 set needsUpdate(value){if(value)this.updates++;}
}
class Geometry {
 constructor(){this.attributes={};}
 setAttribute(name,attr){this.attributes[name]=attr;}
 setIndex(index){this.index=index;}
 dispose(){this.disposed=true;}
}
const THREE={BufferAttribute:Attribute,BufferGeometry:Geometry,DynamicDrawUsage:35048};
const patch=v=>({positions:new Float32Array([v,2,3]),uv:new Float32Array([v,1]),colors:new Float32Array([v,1,1]),normals:new Float32Array([0,1,0]),mix:new Float32Array([0,v]),shade:new Float32Array([v]),indices:new Uint16Array([0,0,0])});
test('terrain swaps alternate two GPU geometries, keeping their indices and buffer allocations',()=>{
 const pool=createTerrainPatchBuffers(THREE);
 const first=pool.update(patch(1)); const attr=first.attributes.position, array=attr.array, index=first.index;
 const second=pool.update(patch(2)); assert.notEqual(first,second);
 assert.equal(first.attributes.position.array[0],1);
 assert.equal(pool.update(patch(3)),first); assert.equal(first.attributes.position,attr);
 assert.equal(attr.array,array); assert.equal(attr.array[0],3); assert.equal(attr.updates,1);
 assert.equal(first.index,index); assert.equal(attr.usage,35048);
 assert.equal(pool.update(patch(4)),second); assert.equal(second.attributes.position.array[0],4);
 assert.equal(first.disposed,undefined); assert.equal(second.disposed,undefined);
});
