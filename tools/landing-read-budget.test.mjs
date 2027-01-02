import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLandingArchiveSummary} from '../assets/landing-last-rides.mjs';
import {createDurableRideArchive} from '../firebase/durable-ride-archive.mjs';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('latest archive lookup stops after two pages and reports an incomplete search',async()=>{
 let queries=0,markers=0;
 const sdk={doc:(_db,...path)=>path,collection:()=>({}),orderBy:()=>({}),documentId:()=>'',limit:n=>({n}),startAfter:()=>({}),query:()=>({}),
  getDocsFromServer:async()=>{const offset=queries++*10;return {docs:Array.from({length:10},(_,i)=>({id:`strava-export-${offset+i+1}`,data:()=>({startEpochMs:100-offset-i,migrationId:(offset+i+1).toString(16).padStart(64,'a')})}))};},
  getDocFromServer:async()=>{markers++;return {exists:()=>false};}};
 const archive=createDurableRideArchive({db:{},sdk,owner:'a',getOwner:()=> 'a'});
 await assert.rejects(archive.latestRide(),e=>e.code==='archive-latest-partial');
 assert.equal(queries,2);assert.equal(markers,20);
});

test('summary is coalesced, cached across status/local changes and isolated across owners',async()=>{
 let owner='a',calls=0,release;
 const c=createLandingArchiveSummary({getOwner:()=>owner,loadLatest:async uid=>{calls++;if(uid==='a')await new Promise(r=>release=r);return {id:uid};}});
 const first=c.load(),others=Array.from({length:8},()=>c.load());await tick();assert.equal(calls,1);
 owner='b';c.reset();assert.deepEqual(await c.load(),{ride:{id:'b'},partial:false});
 release();assert.equal(await first,null);assert.deepEqual(await Promise.all(others),Array(8).fill(null));
 await Promise.all(Array.from({length:10},()=>c.load()));assert.equal(calls,2);
 c.invalidate();await Promise.all([c.load(),c.load()]);assert.equal(calls,3);
});

test('invalidated in-flight results cannot replace the next summary; failures stay partial',async()=>{
 let calls=0,release;
 const c=createLandingArchiveSummary({getOwner:()=> 'a',loadLatest:async()=>{if(++calls===1)return new Promise(r=>release=r);throw Error('offline');}});
 const old=c.load();c.invalidate();const next=c.load();release({id:'old'});
 assert.equal(await old,null);assert.deepEqual(await next,{ride:null,partial:true});
 assert.deepEqual(await c.load(),{ride:null,partial:true});assert.equal(calls,2);
});

test('landing reads the owner-scoped hydrated copy without a full history or detail query',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const start=html.indexOf('function landingLocalRows()'),end=html.indexOf('function refreshHistoryRows()',start);
 const getRows=new Function('window','localStorage','localHistoryRows',html.slice(start,end)+';return landingLocalRows;');
 const storage={'account:a:icsa-activities-v1':'[{"id":"ride-a"}]','account:b:icsa-activities-v1':'[{"id":"ride-b"}]'};
 const window={vrideAccountUid:'a',vrideStorageRaw:{get(key){return storage[key]??null;}}};
 const read= getRows(window,{},fn=>fn('icsa-activities-v1'));
 assert.equal(read()[0].id,'ride-a');window.vrideAccountUid='b';assert.equal(read()[0].id,'ride-b');
 window.vrideAccountUid=null;assert.deepEqual(read(),[]);
 const landing=html.slice(html.indexOf('let landingCloudRides='),html.indexOf('stravaAutoHooks.listRides='));
 assert.doesNotMatch(landing,/getOwnerRideHistory|readChunks/);
 assert.match(landing,/latestRide\(\)/);assert.match(landing,/setTimeout\([\s\S]*?1200\)/);
});
