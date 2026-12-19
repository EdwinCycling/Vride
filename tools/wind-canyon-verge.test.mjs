import test from 'node:test';
import assert from 'node:assert/strict';
import {windCanyonVergeWidth} from '../assets/wind-canyon-verge.js';

test('wind verge stays a narrow irregular verge, not a second wide band',()=>{
 const widths=Array.from({length:35},(_,i)=>windCanyonVergeWidth('windy-canyon',i*6,i*3,0.2,9));
 assert.ok(widths.every(x=>x>=1.15 && x<=2.2));
 assert.ok(new Set(widths).size>10);
 assert.equal(windCanyonVergeWidth('coast-west',1,2,0.2,9),9);
 assert.equal(windCanyonVergeWidth('windy-canyon',1,2,0.2,0.95),0.95);
});
test('steep or unmeasurable wind verges rely on native terrain',()=>{
 for(const gap of [0.85,-0.75,NaN])assert.equal(windCanyonVergeWidth('windy-canyon',0,0,gap,9),0);
});
