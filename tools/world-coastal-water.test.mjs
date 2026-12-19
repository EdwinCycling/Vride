import test from 'node:test';
import assert from 'node:assert/strict';
import { coastalDuneRise, coastalWaterRanges } from '../assets/world-coast.js';
test('backshore dunes stay away from water, pavement and inland scenery',()=>{
 for(const z of [-20,0,22,148,220])assert.equal(coastalDuneRise(450,z,100),0);
 for(const d of [0,10,26])assert.equal(coastalDuneRise(450,78,d),0);
 const dunes=Array.from({length:18},(_,i)=>coastalDuneRise(i*37,76,108));
 assert.ok(Math.max(...dunes)>2&&Math.max(...dunes)<=9);
 assert.ok(new Set(dunes.map(n=>n.toFixed(2))).size>6);
});
test('surf fades sooner than shallow water, with calmer and narrower creek transitions',()=>{
 const {ocean,creek}=coastalWaterRanges;
 for(const {surf,shallow,deep} of [ocean,creek])assert.ok(surf>0&&surf<shallow&&shallow<deep);
 assert.ok(creek.shallow<ocean.shallow&&creek.surf<ocean.surf);
});
