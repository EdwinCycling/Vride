import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDurableOwnerGpsArchive} from '../durable-owner-gps.mjs';
import {createDurableDerivedGpsIndex} from '../durable-derived-gps.mjs';

const header=(id,migrationId)=>({id,data:()=>({source:'user-supplied-strava-bulk-export',rideType:'outdoor',externalId:String(id),gpsHash:'a'.repeat(64),gpsPointCount:2,calendarYear:2026,startEpochMs:1760000000000+id,migrationId})});
function fixture(){
  const docs=[header(1,'committed'),header(2,'committed'),header(3,'missing'),header(4,''),header(5,'other')].map(x=>({...x,id:'strava-export-'+x.id}));
  const committed=new Set(['committed','other']),reads=[];let owner='A';
  const sdk={doc:(_db,...parts)=>parts.join('/'),collection:()=>({}),query:()=>({}),where:()=>({}),orderBy:()=>({}),documentId:()=>({}),limit:()=>({}),startAfter:()=>({}),
    getDocsFromServer:async()=>({docs}),getDocFromServer:async path=>{reads.push(path);return {exists:()=>committed.has(path.split('/').at(-1))};}};
  return {sdk,reads,committed,getOwner:()=>owner,setOwner:v=>{owner=v;}};
}
for(const [name,create,method] of [['original',createDurableOwnerGpsArchive,'listYear'],['derived',createDurableDerivedGpsIndex,'listPage']]){
  test(name+' GPS pages read each committed immutable migration once per page',async()=>{
    const f=fixture(),service=create({db:{},sdk:f.sdk,owner:'A',getOwner:f.getOwner});
    const first=await service[method](2026);assert.deepEqual(first.rides.map(r=>r.id),['strava-export-1','strava-export-2','strava-export-4','strava-export-5']);
    assert.deepEqual(f.reads.map(p=>p.split('/').at(-1)),['committed','missing','other']);
    f.committed.add('missing');const second=await service[method](2026);assert.equal(second.rides.length,5);assert.equal(f.reads.length,6,'each page checks current server state');
    f.setOwner('B');await assert.rejects(()=>service[method](2026),/Account changed/);
  });
}
