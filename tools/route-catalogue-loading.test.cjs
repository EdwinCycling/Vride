const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const page=fs.readFileSync(path.join(__dirname,'..','ride.html'),'utf8');
function section(start,end){
 const a=page.indexOf(start),b=page.indexOf(end,a);
 assert.ok(a>=0&&b>a,'Catalogue functions must be present');
 return page.slice(a,b);
}
const functions=section('function withLibraryDeadline(','function importLibraryAsset(')+
 section('function reportLibraryStatus(','let libraryStaticRows=')+
 section('function getLibraryRoutes(','async function loadFullLibraryRoutes(');
function harness(load){
 const context={setTimeout,clearTimeout,yieldLibraryTask:()=>Promise.resolve(),loadFullLibraryRoutes:load,estimatedLibraryRows:async rows=>rows};
 vm.runInNewContext(
  'let libraryRows=null,libraryLoadPromise=null,libraryLoadAttempt=0,libraryIncomplete=false,libraryProgressRows=null;'+
  'let libraryLoadStatus=null,libraryProgressActive=false,libraryPartialPending=null,libraryPartialTimer=null,libraryPartialRunning=false;'+
  'const libraryProgressListeners=new Set(),libraryStatusListeners=new Set();'+functions+
  ';globalThis.api={getLibraryRoutes,withLibraryDeadline,listeners:libraryProgressListeners,'+
  'statuses:libraryStatusListeners,reportLibraryStatus,queueLibraryPartial,'+
  'setRows:(rows,incomplete)=>{libraryRows=rows;libraryIncomplete=incomplete;}};',context);
 return context.api;
}

test('parallel catalogue requests share a load and release progress listeners',async()=>{
 let finish,calls=0;
 const api=harness(()=>{calls++;return new Promise(resolve=>{finish=resolve;});});
 const first=api.getLibraryRoutes(),second=api.getLibraryRoutes();
 const progress=api.getLibraryRoutes(()=>{});
 assert.equal(first,second);
 await Promise.resolve();
 assert.equal(calls,1);
 assert.equal(api.listeners.size,1);
 finish(['route']);
 assert.equal((await progress)[0],'route');
 await first;
 assert.equal(api.listeners.size,0);
});

test('status is replayed to late subscribers and partial results are coalesced',async()=>{
 let finish;
 const api=harness(()=>new Promise(resolve=>{finish=resolve;}));
 const updates=[],statuses=[];
 const result=api.getLibraryRoutes(rows=>updates.push(rows),status=>statuses.push(status));
 assert.equal(statuses[0].phase,'preparing');
 api.reportLibraryStatus({phase:'world',loaded:12,total:24});
 api.queueLibraryPartial(['first']);api.queueLibraryPartial(['first','second']);
 await new Promise(resolve=>setTimeout(resolve,130));
 assert.deepEqual(updates,[['first','second']]);
 const late=[];
 const second=api.getLibraryRoutes(()=>{},status=>late.push(status));
 assert.equal(late[0].loaded,12);
 finish(['done']);await Promise.all([result,second]);
 assert.equal(api.listeners.size,0);assert.equal(api.statuses.size,0);
});

test('failed and incomplete catalogues can be retried',async()=>{
 const attempts=[];
 const api=harness(async attempt=>{attempts.push(attempt);if(attempt===1)throw Error('offline');return ['route'];});
 await assert.rejects(api.getLibraryRoutes(),/offline/);
 api.setRows(['partial'],true);
 assert.equal((await api.getLibraryRoutes())[0],'route');
 api.setRows(['complete'],false);
 assert.equal((await api.getLibraryRoutes())[0],'complete');
 assert.deepEqual(attempts,[1,2]);
});

test('a stalled request times out',async()=>{
 const api=harness(()=>Promise.resolve([]));
 await assert.rejects(api.withLibraryDeadline(new Promise(()=>{}),10),/duurde te lang/);
 assert.equal(await api.withLibraryDeadline(Promise.resolve('ready'),1000),'ready');
});
