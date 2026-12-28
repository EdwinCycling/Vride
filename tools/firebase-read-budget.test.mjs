
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const html=await readFile(new URL('../ride.html',import.meta.url),'utf8');
const start=html.indexOf('  var archiveCounts=null,'),end=html.indexOf('  function renderActivityHistory()',start);
assert.ok(start>=0&&end>start);
const source=html.slice(start,end);
function fixture(count,fetch){
  const handlers=new Map(),events=[],timers=[];
  const window={vrideAccountUid:'A',vrideCloudStatus:{state:'ready'},vrideFirebaseAuth:{countDurableArchiveRides:count,authorizedFetch:fetch},
    addEventListener:(name,fn)=>handlers.set(name,fn),dispatchEvent:e=>{events.push(e);handlers.get(e.type)?.(e);}};
  const ctx={window,PRIVATE_SOURCE_QA:false,activities:[],sessionStorage:{getItem:()=> 'A'},$:()=>({open:false,textContent:''}),
    CustomEvent:class {constructor(type,{detail}){this.type=type;this.detail=detail;}},
    setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout:()=>{}};
  runInNewContext(source,ctx);return {ctx,window,handlers,events,timers};
}
test('ordinary Strava updates avoid count requests; additions invalidate',()=>{
  let reads=0;const f=fixture(async()=>{reads++;return {total:3,strava:2};});
  const n=f.timers.length;f.handlers.get('vride-archive-changed')({detail:{countsChanged:false}});assert.equal(f.timers.length,n);
  f.handlers.get('vride-archive-changed')({detail:{countsChanged:true}});assert.equal(f.timers.length,n+1);assert.equal(reads,0);
});
test('client counts update the UI without a server status fallback',async()=>{
  let calls=0;const f=fixture(async()=>({total:3,strava:2}),async()=>{calls++;});
  await f.ctx.refreshArchiveCounts();assert.equal(calls,0);assert.equal(f.events[0].detail.total,3);
});
test('only permission or index errors use the server fallback; quota errors do not retry',async()=>{
  for(const [code,expected] of [['permission-denied',1],['firestore/failed-precondition',1],['resource-exhausted',0]]){
    let calls=0;const f=fixture(async()=>{throw Object.assign(Error(),{code});},async()=>{calls++;return {ok:true,json:async()=>({archiveRideCount:4,stravaRideCount:1})};});
    await f.ctx.refreshArchiveCounts();assert.equal(calls,expected);assert.equal(f.events.length,expected);
    if(expected)assert.equal(f.events[0].detail.source,'server');
  }
});
test('a count from a previous account cannot update the new account',async()=>{
  let finish;const f=fixture(()=>new Promise(r=>{finish=r;}));
  const pending=f.ctx.refreshArchiveCounts();f.window.vrideAccountUid='B';finish({total:3,strava:2});await pending;
  assert.equal(f.events.length,0);
});


test('a previous account cannot start a server fallback after sign-out',async()=>{
  let reject,calls=0;const f=fixture(()=>new Promise((_,r)=>{reject=r;}),async()=>{calls++;});
  const pending=f.ctx.refreshArchiveCounts();f.window.vrideAccountUid='B';reject(Object.assign(Error(),{code:'permission-denied'}));await pending;
  assert.equal(calls,0);assert.equal(f.events.length,0);
});
