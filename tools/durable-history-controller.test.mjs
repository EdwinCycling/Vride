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

test('metadata reads coalesce and stay bounded; force refresh sees deletions, owner switch discards cache',async()=>{
 let uid='a',clock=Date.parse('2026-12-28T10:00:00Z'),earliestCalls=0,deletedCalls=0,lists=0,tombstones=[];
 const c=createArchiveHistory({getOwner:()=>uid,now:()=>new Date(clock),getArchive:async owner=>({earliestYear:async()=>{earliestCalls++;await new Promise(r=>setImmediate(r));return owner==='a'?2010:2026;},listYear:async()=>{lists++;return {rides:[{id:'strava-export-1'}],cursor:null};},listDeletedIds:async()=>{deletedCalls++;await new Promise(r=>setImmediate(r));return owner==='a'?tombstones:[];}})});
 await Promise.all(Array.from({length:10},()=>c.discoverYears()));assert.equal(earliestCalls,1);
 await Promise.all(Array.from({length:10},()=>c.loadYears([2026])));assert.equal(deletedCalls,1);assert.equal(lists,1);
 await c.discoverYears();await c.loadYears([2026]);assert.equal(earliestCalls,1);assert.equal(deletedCalls,1);
 tombstones=['strava-export-1'];await c.loadYears([2026],{force:true});assert.equal(deletedCalls,2);assert.equal(c.rows().length,0);
 clock+=60001;await c.discoverYears();await c.loadYears([2026]);assert.equal(earliestCalls,2);assert.equal(deletedCalls,3);
 uid='b';await c.discoverYears();await c.loadYears([2026]);assert.equal(earliestCalls,3);assert.equal(deletedCalls,4);assert.equal(c.rows().length,1);
});

import {readFileSync} from 'node:fs';
test('archive counters ignore settings saves, coalesce requests and refresh after real archive mutation',async()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),start=html.indexOf('var archiveCounts=null,'),end=html.indexOf('function renderActivityHistory()',start);assert.ok(start>0&&end>start);
 const listeners=new Map(),timers=new Map();let id=0,calls=0,release=null;
 const recent={textContent:''},dialog={open:false};const window={vrideAccountUid:'owner',vrideCloudStatus:{state:'ready'},vrideFirebaseAuth:{countDurableArchiveRides:async()=>{calls++;if(release)await release;return {total:calls,strava:calls};}},addEventListener:(name,fn)=>listeners.set(name,fn),dispatchEvent:e=>listeners.get(e.type)?.(e)};
 const schedule=(fn)=>{const k=++id;timers.set(k,fn);return k;};const cancel=k=>timers.delete(k);const fire=async()=>{const entries=[...timers.values()];timers.clear();for(const f of entries)f();await new Promise(r=>setImmediate(r));};
 const Event=class{constructor(type,{detail}={}){this.type=type;this.detail=detail;}};
 const run=new Function('window','PRIVATE_SOURCE_QA','sessionStorage','$','activities','CustomEvent','setTimeout','clearTimeout',html.slice(start,end)+';return {scheduleArchiveCounts};');
 const c=run(window,false,{getItem:()=>window.vrideAccountUid},k=>k==='recentRideCount'?recent:dialog,[],Event,schedule,cancel);
 await fire();assert.equal(calls,1);assert.equal(recent.textContent,1);
 for(let n=0;n<10;n++)window.dispatchEvent(new Event('vride-cloud-status',{detail:{state:'saved',key:'settings'}}));await fire();assert.equal(calls,1);
 let done;release=new Promise(r=>done=r);window.dispatchEvent(new Event('vride-archive-changed'));await fire();assert.equal(calls,2);
 for(let n=0;n<5;n++)window.dispatchEvent(new Event('vride-archive-changed'));await fire();assert.equal(calls,2);
 release=null;done();await new Promise(r=>setImmediate(r));await fire();assert.equal(calls,3);assert.equal(recent.textContent,3);
 c.scheduleArchiveCounts(true);await fire();assert.equal(calls,4);
 assert.match(html,/onMutation:\(\)=>\{scheduleArchiveCounts\(true\);scheduleLandingArchiveRefresh\(\);\}/);
});
test('confirmed archive mutation triggers counts only on newly added or confirmed deleted',async()=>{
 let calls=0,added=0,deleted=false;const c=createArchiveHistory({getOwner:()=> 'owner',onMutation:()=>calls++,getArchive:async()=>({saveRides:async()=>({added})}),deleteArchive:async()=>({deleted})});
 const ride={startedAt:'2026-03-01T00:00:00Z',stravaExport:{calendarTimezone:'UTC'}};
 await c.saveRides([ride],'owner');assert.equal(calls,0);added=1;await c.saveRides([ride],'owner');assert.equal(calls,1);
 await assert.rejects(c.deleteRide('strava-export-1','owner'));assert.equal(calls,1);deleted=true;await c.deleteRide('strava-export-1','owner');assert.equal(calls,2);
});
