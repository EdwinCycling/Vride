import test from 'node:test';
import assert from 'node:assert/strict';
import {planDurableOwnerGps} from '../firebase/durable-owner-gps.mjs';

const owner='synthetic-owner',id='strava-export-123',startedAt='2025-01-01T10:00:00Z',start=Date.parse(startedAt);
const summary={id,source:'strava-api',rideType:'outdoor',startedAt,elapsedSeconds:20,movingSeconds:20,distanceMeters:22};
const header={source:'strava-api',externalId:'123',rideType:'outdoor',payloadHash:'a'.repeat(64),summaryJson:JSON.stringify(summary)};
const decoded={sourceKind:'user-supplied-original-gps',persistence:'none',format:'gpx',
 validation:{startDifferenceSeconds:0,durationDifferenceSeconds:0},
 ride:{id,ownerId:owner,source:'user-original-gpx',rideType:'outdoor',
  segments:[Array.from({length:3},(_,i)=>({lat:52+i*.0001,lon:4,recordedAt:start+i*10000}))]}};

test('a confirmed local original can be attached to a synced summary',async()=>{
 const plan=await planDurableOwnerGps({decoded,owner,header,persistOwnGpsConfirmed:true});
 assert.equal(plan.id,id);assert.equal(plan.manifest.source,'user-supplied-original-gps');
 assert.equal(plan.manifest.pointCount,3);assert.equal(plan.manifest.basePayloadHash,header.payloadHash);
 await assert.rejects(planDurableOwnerGps({decoded,owner,header,persistOwnGpsConfirmed:false}),/confirmation/);
 await assert.rejects(planDurableOwnerGps({decoded:{...decoded,ride:{...decoded.ride,source:'strava-api'}},owner,header,persistOwnGpsConfirmed:true}),/confirmation/);
 await assert.rejects(planDurableOwnerGps({decoded,owner,header:{...header,source:'user-supplied-strava-bulk-export'},persistOwnGpsConfirmed:true}),/mismatch/);
});
