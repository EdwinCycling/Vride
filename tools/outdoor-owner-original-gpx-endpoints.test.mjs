import test from 'node:test';
import assert from 'node:assert/strict';
import {hav} from '../assets/osm-offline-graph.mjs';
import {ownerOriginalSegmentEndpoints,makeOwnerOriginalRecord,exportOwnerOriginalGeometry} from '../assets/outdoor-owner-original-gpx.mjs';
const a=[4.3562,52.0069,1],b=[4.357,52.007,null],c=[4.371,52.021,1.6],d=[4.372,52.022,2],near=[a[0]+.00000001,a[1],1];
test('endpoints reflect each supplied segment only, preserve order, do not connect gaps or nearby endpoints',()=>{
 const g={kind:'track',groups:[[[a,b],[c,d,c]],[[a,b,near]]]};const before=JSON.stringify(g),e=ownerOriginalSegmentEndpoints(g);assert.deepEqual(e.map(({group,segment,start,finish,closed})=>({group,segment,start,finish,closed})),[{group:1,segment:1,start:a,finish:b,closed:false},{group:1,segment:2,start:c,finish:c,closed:true},{group:2,segment:1,start:a,finish:near,closed:false}]);assert.equal(JSON.stringify(g),before);e[0].start[0]=0;assert.equal(a[0],4.3562);const r=makeOwnerOriginalRecord(g,'Fixture');assert.equal((exportOwnerOriginalGeometry(r,true).match(/<trkseg>/g)||[]).length,3);
});

test('selected segment metrics measure only supplied within-segment distance and honest elevation coverage',()=>{
 const unknown=[4.375,52.024,null],otherUnknown=[4.376,52.025,null];const g={kind:'track',groups:[[[a,b],[c,d,c],[unknown,otherUnknown]]]};const e=ownerOriginalSegmentEndpoints(g);assert.equal(e[0].pointCount,2);assert.equal(e[0].elevationPoints,1);assert.equal(e[0].minElevationMeters,1);assert.equal(e[0].maxElevationMeters,1);assert.ok(Math.abs(e[0].distanceKm-hav(a,b)/1000)<1e-10);assert.ok(Math.abs(e[1].distanceKm-2*hav(c,d)/1000)<1e-10);assert.equal(e[1].minElevationMeters,1.6);assert.equal(e[1].maxElevationMeters,2);assert.equal(e[2].elevationPoints,0);assert.equal(e[2].minElevationMeters,null);assert.equal(e[2].maxElevationMeters,null);assert.ok(Math.abs(e.reduce((sum,r)=>sum+r.distanceKm,0)-makeOwnerOriginalRecord(g,'Fixture').geometry.distanceKm)<1e-10);
});
