import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEnvironmentStore} from '../ride-environment/store.mjs';
import {createArchiveDeleteStore} from '../ride-archive/core.mjs';
import {createGpsEraseStore} from '../ride-archive/gps-erase-core.mjs';

// A small transactional fixture. No network or Firebase credentials are used.
function database(){
 const data=new Map();
 const snapshot=ref=>({ref,id:ref.id,exists:data.has(ref.path),data:()=>structuredClone(data.get(ref.path))});
 class Ref{
  constructor(path){this.path=path;this.id=path.split('/').at(-1);}
  collection(name){return new Collection(this.path+'/'+name);}
  async get(){return snapshot(this);}
 }
 class Collection{
  constructor(path,n=Infinity,filters=[]){this.path=path;this.n=n;this.filters=filters;}
  doc(id){return new Ref(this.path+'/'+id);}
  limit(n){return new Collection(this.path,n,this.filters);}
  where(key,op,value){assert.equal(op,'==');return new Collection(this.path,this.n,[...this.filters,[key,value]]); }
  async get(){const prefix=this.path+'/';const docs=[...data.keys()].filter(k=>k.startsWith(prefix)&&!k.slice(prefix.length).includes('/'))
   .sort().filter(k=>this.filters.every(([field,value])=>data.get(k)?.[field]===value)).slice(0,this.n).map(k=>snapshot(new Ref(k)));return {docs,size:docs.length,empty:!docs.length};}
 }
 const db={collection:name=>new Collection(name),getAll:async(...refs)=>refs.map(snapshot),
  runTransaction:async fn=>{const writes=[];const tx={get:async r=>r instanceof Ref?snapshot(r):r.get(),
   set:(r,v)=>writes.push(()=>data.set(r.path,structuredClone(v))),
   create:(r,v)=>writes.push(()=>{if(data.has(r.path))throw Error('Exists');data.set(r.path,structuredClone(v));}),
   update:(r,v)=>writes.push(()=>{if(!data.has(r.path))throw Error('Missing');const next={...data.get(r.path)};for(const [k,x] of Object.entries(v)){if(x===undefined)delete next[k];else next[k]=x;}data.set(r.path,next);}),
   delete:r=>writes.push(()=>data.delete(r.path))};
   const result=await fn(tx);for(const write of writes)write();return result;},
  seed:(path,value)=>data.set(path,structuredClone(value)),has:path=>data.has(path)};
 return db;
}
const hash='a'.repeat(64),id='strava-export-123',header={source:'user-supplied-strava-bulk-export',rideType:'outdoor',payloadHash:hash,gpsHash:'b'.repeat(64),gpsPointCount:3};
const archive='users/owner/rideArchive/'+id,base='vrideEnvironmentJobs/owner/';
test('legacy records are owner-scoped, tied to the archive version, and survive GPS-only erasure',async()=>{
 const db=database();db.seed(archive,header);const store=createEnvironmentStore(db,{clock:()=>1000,uuid:()=> 'lease'});
 assert.deepEqual(await store.importLegacy('owner',[{id,raw:{legacyCity:'Delft',legacyTemperatureC:12}}]),{imported:1,skipped:0});
 assert.equal((await store.lookup('owner',[id]))[0].legacy.legacyCity,'Delft');
 assert.equal((await store.lookup('other',[id]))[0].status,'unavailable');
 assert.equal((await store.read('owner',id)).legacy.legacyTemperatureC,12);
 await createGpsEraseStore(db,()=>undefined)('owner',id);
 assert.ok(db.has(base+'annotations/'+id));assert.equal((await store.lookup('owner',[id]))[0].status,'no-gps');
 db.seed(archive,{...header,payloadHash:'c'.repeat(64)});
 assert.equal((await store.lookup('owner',[id]))[0].legacy,null);
});
test('leases protect writes, daily budget is bounded, and erase removes both result types',async()=>{
 const db=database();db.seed(archive,header);const store=createEnvironmentStore(db,{clock:()=>1000,uuid:()=> 'lease'});
 await store.command('owner','enable','non-commercial');const lease=await store.claim('owner');assert.ok(lease);
 assert.equal(await store.claim('owner'),null);
 assert.equal(await store.save(lease,id,header,{raw:{midpointTemperatureC:10},weatherStatus:'ready'}),true);
 assert.equal(await store.reserve(8000),true);assert.equal(await store.reserve(1),false);
 await store.importLegacy('owner',[{id,raw:{legacyCity:'Delft'}}]);
 await store.command('owner','pause');assert.equal(await store.save(lease,id,header,{raw:{}}),false);
 await store.command('owner','erase');const purge=await store.claim('owner');assert.equal(purge.phase,'purging');
 await assert.rejects(store.importLegacy('owner',[{id,raw:{legacyCity:'Delft'}}]));
 await store.purge(purge);assert.equal(db.has(base+'rides/'+id),false);assert.equal(db.has(base+'annotations/'+id),false);
 assert.equal((await store.status('owner')).phase,'off');
});
test('deleting a ride also deletes its environment and historical annotations',async()=>{
 const db=database();db.seed(archive,header);db.seed(base+'rides/'+id,{raw:{}});db.seed(base+'annotations/'+id,{raw:{}});
 await createArchiveDeleteStore(db,()=>1000)('owner',id);
 assert.equal(db.has(archive),false);assert.equal(db.has(base+'rides/'+id),false);assert.equal(db.has(base+'annotations/'+id),false);
});

test('due purge query admits only previously confirmed erase jobs; claim rechecks phase in transaction',async()=>{
 const db=database();const store=createEnvironmentStore(db,{clock:()=>1000,uuid:()=> 'lease'});
 await store.command('active','enable','non-commercial');await store.command('owner','enable','non-commercial');await store.command('owner','erase');
 assert.deepEqual(await store.duePurges(4),['owner']);assert.equal(await store.claim('active',{purgeOnly:true}),null);
 const lease=await store.claim('owner',{purgeOnly:true});assert.equal(lease.phase,'purging');await store.purge(lease);assert.deepEqual(await store.duePurges(4),[]);
 assert.equal((await store.status('active')).phase,'queued');
});
