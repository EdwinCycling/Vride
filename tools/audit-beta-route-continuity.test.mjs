import test from 'node:test';
import assert from 'node:assert/strict';
import {auditBetaRoute,auditBetaPackages} from './audit-beta-route-continuity.mjs';

test('map breaks are reported without joining source lines or implying a ride release',()=>{
 const route={id:'example',distanceMeters:20,startable:false,
  mapParts:[[[0,0],[3,4]],[[6,8],[9,12]],[[9,12],[12,16]]],
  coverage:[{fromM:0,toM:4,status:'visual'},{fromM:4,toM:20,status:'hold'}]};
 const original=structuredClone(route),r=auditBetaRoute(route);
 assert.deepEqual(route,original);
 assert.equal(r.mapLength,15);
 assert.deepEqual(r.gaps,[{partIndex:1,mapDistance:5,from:[3,4],to:[6,8]}]);
 assert.equal(r.visualMeters,4);assert.equal(r.holdMeters,16);assert.equal(r.startable,false);
 assert.throws(()=>auditBetaRoute(route,{gapThreshold:-1}),RangeError);
});

test('all beta routes are audited and retain their actual release gates',()=>{
 const routes=auditBetaPackages();
 assert.equal(routes.length,30);assert.equal(new Set(routes.map(r=>r.id)).size,30);
 assert.ok(routes.every(r=>!r.startable&&r.holdMeters>0));
 assert.ok(routes.every(r=>Math.abs(r.holdMeters+r.visualMeters-r.distanceMeters)<.1));
});
