import test from 'node:test';
import assert from 'node:assert/strict';
import {knownRoadWizardSourceError,editKnownRouteOrder} from '../assets/outdoor-known-road-panel.mjs';
test('wizard asks only relevant source and route points, not irrelevant controls',()=>{assert.equal(knownRoadWizardSourceError('repeat',{ids:['route']}),null);assert.match(knownRoadWizardSourceError('repeat',{ids:[]}),/één/);assert.match(knownRoadWizardSourceError('combine',{ids:['route']}),/minimaal twee/);assert.equal(knownRoadWizardSourceError('combine',{ids:['a','b']}),null);assert.match(knownRoadWizardSourceError('loop',{}),/startpunt/);assert.equal(knownRoadWizardSourceError('loop',{start:{nodeId:'a'}}),null);assert.match(knownRoadWizardSourceError('edit',{start:{nodeId:'a'}}),/eind-/);assert.equal(knownRoadWizardSourceError('turnaround',{start:{nodeId:'a'},end:{nodeId:'b'}}),null);});

test('combined itinerary order is explicit, immutable, bounded and distinct',()=>{
 const available=['a','b','c'],start=['a','b'];
 assert.deepEqual(editKnownRouteOrder(start,'up','b',available),['b','a']);
 assert.deepEqual(editKnownRouteOrder(start,'down','a',available),['b','a']);
 assert.deepEqual(start,['a','b']);
 assert.deepEqual(editKnownRouteOrder(start,'remove','a',available),['b']);
 assert.deepEqual(editKnownRouteOrder(start,'add','c',available),['a','b','c']);
 assert.deepEqual(editKnownRouteOrder(start,'add','a',available),start);
 assert.deepEqual(editKnownRouteOrder(start,'add','unknown',available),start);
 assert.throws(()=>editKnownRouteOrder(['a','a'],'remove','a',available));
 const cap=Array.from({length:21},(_,i)=>'id-'+i);assert.deepEqual(editKnownRouteOrder(cap.slice(0,20),'add',cap[20],cap),cap.slice(0,20));
});
