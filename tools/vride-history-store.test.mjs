import test from 'node:test';
import assert from 'node:assert/strict';
import {RIDE_KEY,ACTIVE_KEY,RECOVERY_KEY,isVrideRide,readRideList,mergeRideLists,saveRide,
  writeCheckpoint,readCheckpoints,removeCheckpoint,sortedVrideRides,canExportTcx,checkpointIsRecent} from '../assets/vride-history-store.mjs';

const ride = (n, extra={}) => ({id:'ride-'+String(1700000000000+n), startedAt:new Date(1700000000000+n).toISOString(),
  routeName:'Test '+n, samples:[{elapsed:0,power:120}], ...extra});
const storage = () => {
  const values = new Map();
  return {getItem:k=>values.has(k)?values.get(k):null, setItem:(k,v)=>values.set(k,String(v)), removeItem:k=>values.delete(k)};
};
test('only native rides are listed, newest first, with real TCX samples required',()=>{
  const a=ride(1), b=ride(2), imported=ride(3,{source:'strava-export',stravaActivityId:'123'});
  assert.equal(isVrideRide(imported),false);
  assert.equal(isVrideRide({id:'strava-export-123'}),false);
  assert.deepEqual(sortedVrideRides([a,imported,b]).map(r=>r.id),[b.id,a.id]);
  assert.equal(canExportTcx(a),true);
  assert.equal(canExportTcx(ride(3,{samples:[]})),false);
  assert.equal(canExportTcx(ride(3,{samples:[{elapsed:null}]})),false);
});
test('saving a ride preserves other tabs and imported rides, replacing only its own ID',()=>{
  const s=storage(), a=ride(1), b=ride(2), imported={id:'strava-export-42',source:'strava-export'};
  s.setItem(RIDE_KEY,JSON.stringify([b,imported]));
  saveRide(s,a);
  saveRide(s,{...a,routeName:'Updated'});
  assert.deepEqual(new Set(readRideList(s,RIDE_KEY).map(r=>r.id)),new Set([a.id,b.id,imported.id]));
  assert.equal(readRideList(s,RIDE_KEY).find(r=>r.id===a.id).routeName,'Updated');
  assert.equal(mergeRideLists([a],[{...a,routeName:'older'},b])[0].routeName,a.routeName);
});
test('unreadable storage and write failures never replace existing history',()=>{
  const s=storage();s.setItem(RIDE_KEY,'broken');
  assert.throws(()=>saveRide(s,ride(1)),/onleesbaar/);
  assert.equal(s.getItem(RIDE_KEY),'broken');
  s.setItem(RIDE_KEY,JSON.stringify([ride(2)]));
  s.setItem=()=>{throw Error('quota');};
  assert.throws(()=>saveRide(s,ride(1)),/quota/);
  assert.equal(readRideList(s,RIDE_KEY)[0].id,ride(2).id);
});
test('separate checkpoints survive another ride and cleanup removes only the matching one',()=>{
  const s=storage(),a=ride(1),b=ride(2),c=ride(3);
  s.setItem(ACTIVE_KEY,JSON.stringify(a));
  writeCheckpoint(s,b,1000);writeCheckpoint(s,c,2000);writeCheckpoint(s,b,3000);
  assert.equal(readCheckpoints(s).length,3);
  removeCheckpoint(s,b.id);
  assert.deepEqual(new Set(readCheckpoints(s).map(e=>e.ride.id)),new Set([a.id,c.id]));
  removeCheckpoint(s,a.id);
  assert.equal(s.getItem(ACTIVE_KEY),null);
  removeCheckpoint(s,c.id);
  assert.equal(s.getItem(RECOVERY_KEY),null);
  assert.equal(checkpointIsRecent({updatedAt:1000},15000),true);
  assert.equal(checkpointIsRecent({updatedAt:1000},22000),false);
  assert.equal(checkpointIsRecent({updatedAt:null},15000),false);
});
test('a corrupt checkpoint store is never overwritten',()=>{
  const s=storage();s.setItem(RECOVERY_KEY,'broken');
  assert.throws(()=>writeCheckpoint(s,ride(1)),/onleesbaar/);
  assert.equal(s.getItem(RECOVERY_KEY),'broken');
});