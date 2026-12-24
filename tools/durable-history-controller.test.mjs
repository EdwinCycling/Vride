import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createArchiveHistory} from '../assets/durable-history-controller.mjs';
function fake(){
 let uid='a',calls=[],delay=null;const data={a:{2026:[{id:'a1',archiveDetailCount:5}],2025:[{id:'dup',archiveDetailCount:0}]},b:{2026:[{id:'b1',archiveDetailCount:0}]}};
 const controller=createArchiveHistory({getOwner:()=>uid,now:()=>new Date(2026,0,1),getArchive:async owner=>({listYear:async year=>{calls.push([owner,year]);if(delay)await delay;return {rides:data[owner][year]||[],cursor:null};},readRide:async id=>({id,samples:[{power:0}]}),saveRides:async rides=>({added:rides.length,duplicates:0,conflicts:[]})})});
 return {controller,calls,data,setUid:v=>uid=v,setDelay:v=>delay=v};
}
test('load annual pages on request, merge native without mutation, prefer richer legacy detail',async()=>{const {controller:c,calls}=fake();assert.deepEqual(c.rows(),[]);await c.loadYears([2026,2025]);assert.deepEqual(calls,[['a',2026],['a',2025]]);const native=[{id:'n',samples:[]},{id:'dup',samples:[{power:55}]}],merged=c.merged(native);assert.equal(merged.length,3);assert.equal(native[1].archiveStored,undefined);const dup=merged.find(r=>r.id==='dup');assert.equal(dup.legacyDetailsAvailable,true);assert.equal((await c.readRide(dup,native)).samples[0].power,55);assert.equal((await c.readRide(merged.find(r=>r.id==='a1'),native)).samples[0].power,0);});
test('account generation rejects pending old-owner load and never exposes cached previous owner summaries',async()=>{const f=fake(),c=f.controller;let release;f.setDelay(new Promise(r=>release=r));const work=c.loadYear(2026);await new Promise(r=>setTimeout(r,0));f.setUid('b');c.reset();release();await assert.rejects(work,/Account changed/);f.setDelay(null);assert.deepEqual(c.rows(),[]);await c.loadYear(2026);assert.deepEqual(c.rows().map(r=>r.id),['b1']);});
test('direct database save invalidates affected year cache only',async()=>{const f=fake(),c=f.controller;await c.loadYears([2026,2025]);await c.saveRides([{startedAt:'2026-02-01T00:00:00Z',stravaExport:{calendarTimezone:'UTC'}}],'a');assert.deepEqual(c.rows().map(r=>r.id),['dup']);await c.loadYear(2026);assert.equal(c.rows().length,2);});

test('discovers older archive years and continues loading after an individual year fails',async()=>{
 const calls=[];let uid='a';const c=createArchiveHistory({getOwner:()=>uid,now:()=>new Date(2026,0,1),getArchive:async()=>({earliestYear:async()=>2010,listYear:async y=>{calls.push(y);if(y===2024)throw Object.assign(Error('unavailable'),{code:'unavailable'});return {rides:[{id:String(y)}],cursor:null};}})});
 assert.equal((await c.discoverYears()).at(-1),2010);
 await assert.rejects(c.loadYears([2026,2024,2010]),/unavailable/);assert.deepEqual(calls,[2026,2024,2010]);assert.deepEqual(c.rows().map(r=>r.id),['2026','2010']);
 uid='b';assert.equal(c.supportedYears().at(-1),2017);assert.deepEqual(c.rows(),[]);
});
