import test from 'node:test';
import assert from 'node:assert/strict';
import {knownVertexPickerModel,pickKnownVertex} from '../assets/outdoor-known-road-panel.mjs';
test('visual selection returns only exact supplied vertex index within a bounded click radius',()=>{const p=[[4.3562,52.0069,1],[4.3572,52.007,2],[4.3582,52.0069,null]],before=JSON.stringify(p),v=knownVertexPickerModel(p);assert.equal(pickKnownVertex(v,...v[1],5),1);assert.equal(pickKnownVertex(v,v[1][0]+2,v[1][1]+2,5),1);assert.equal(pickKnownVertex(v,0,0,5),null);assert.equal(pickKnownVertex(v,NaN,0,10),null);assert.equal(JSON.stringify(p),before);});
test('dateline handling retains narrow planned view and exact source indexes',()=>{const p=[[179.999,0,0],[-179.999,.001,0],[-179.998,.002,0]],v=knownVertexPickerModel(p);assert.ok(v[0][0]<v[1][0]&&v[1][0]<v[2][0]);assert.equal(pickKnownVertex(v,...v[2],4),2);assert.throws(()=>knownVertexPickerModel([[Infinity,0],[0,0]]));});
