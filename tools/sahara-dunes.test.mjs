import test from 'node:test';
import assert from 'node:assert/strict';
import {saharaDuneRelief,saharaRidingGround} from '../assets/sahara-dunes.js';

test('Sahara has varied dune crests without changing its recorded riding line',()=>{
 const field=Array.from({length:160},(_,i)=>saharaDuneRelief(-7900+i*13,3970));
 assert.ok(Math.max(...field)-Math.min(...field)>24);
 assert.ok(field.every(h=>h>=0&&h<=70));
 assert.equal(saharaRidingGround(31,0,95),30.88);
 assert.equal(saharaRidingGround(31,18,95),30.88);
 assert.equal(saharaRidingGround(31,110,95),95);
});
test('dune field is deterministic and continuous on either side of crest',()=>{
 const a=saharaDuneRelief(-7770,4202);
 assert.equal(a,saharaDuneRelief(-7770,4202));
 assert.ok(Math.abs(a-saharaDuneRelief(-7770.01,4202))<.2);
 for(let i=0;i<1000;i++)assert.ok(Math.abs(saharaDuneRelief(-8500+i,3480)-saharaDuneRelief(-8499+i,3480))<1.6);
});
