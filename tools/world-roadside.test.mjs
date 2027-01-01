import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { roadsideCandidates, allowModernRoadsideReflector } from '../assets/world-roadside.js';
test('roadside features pick one stable sample per road station and skip trails and distant roads',()=>{
 const p=(segmentId,station,x,kind='road')=>({segmentId,segmentProgressMeters:station,x,z:0,kind});
 const result=roadsideCandidates([p('a',69,10),p('a',71,11),p('a',140,20),p('b',70,25),p('trail',70,12,'trail'),p('far',70,900)],0,0,100,70);
 assert.equal(result.length,3); assert.deepEqual(result.map(v=>v.segmentId),['a','a','b']);
 assert.ok(result.every(v=>v.kind!=='trail'));
});
test('no samples produces no roadside features',()=>assert.deepEqual(roadsideCandidates([],0,0),[]));


test('historic Herriot lanes suppress only modern hardware, not the access or other regions',()=>{
 const lanes=['dales-road','swaledale','buttertubs-north','buttertubs-south','wensleydale','askrigg-road','tan-hill-road','moor-return','fleet-moss-road','upper-dale','park-rash-road','market-road'];
 const points=[...lanes.map((id,i)=>({segmentId:'herriot-'+id,segmentProgressMeters:70,x:i+1,z:0,kind:'gpx-route'})),
  {segmentId:'herriot-access',segmentProgressMeters:70,x:14,z:0,kind:'gpx-route'},
  {segmentId:'coast-east',segmentProgressMeters:70,x:15,z:0,kind:'road'}];
 const candidates=roadsideCandidates(points,0,0,100,70);
 assert.deepEqual(candidates,points); // unchanged order and candidates (available for verge stones)
 assert.deepEqual(candidates.filter(allowModernRoadsideReflector).map(p=>p.segmentId),['herriot-access','coast-east']);
 assert.ok(allowModernRoadsideReflector({segmentId:'ordinary-herriot-reference'}));
});

test('renderer gates both reflector meshes and their count, keeping the natural stone branch outside that gate',()=>{
 const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const start=ride.indexOf('/* ---------- streamed roadside reflectors ---------- */');
 const end=ride.indexOf('/* ---------- 19th-century touches',start);
 assert.ok(start>=0&&end>start);
 const block=ride.slice(start,end);
 assert.match(block,/if\(allowModernRoadsideReflector\(road\)&&allowSnowridgeJunctionReflector\(road,snowridgeMarkerHubs,postX,postZ\)&&contact!==null[^\n]*\{[\s\S]*?posts\.setMatrixAt\(count,matrix\);reflectors\.setMatrixAt\(count,matrix\);count\+\+;\s*\}\s*\/\/ Small irregular stones/);
 assert.match(block,/stones\.setMatrixAt\(stoneCount/);
 assert.match(block,/posts\.count=reflectors\.count=Math\.round\(count\*activeGraphicsProfile\.propDensity\)/);
});
