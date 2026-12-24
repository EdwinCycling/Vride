import test from 'node:test';
import assert from 'node:assert/strict';
import { connectorSettlementZones, planSettlementKit } from '../assets/ride-settlement-kit.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
test('current root-stage connector zones place region-specific settlements at their authored physical edges',()=>{
 const expected=new Map([
  ['hill-to-bay',[[.46,'lowlands','village']]],
  ['pine-trailhead-to-hill',[[.73,'lowlands','hamlet']]],
  ['east-bay-to-pine-trailhead',[[.73,'lowlands','farm']]],
  ['border-start-outbound-to-pienza',[[.24,'borderlands','farm'],[.67,'borderlands','hamlet']]],
  ['border-finish-to-pienza-low',[[.24,'borderlands','farm'],[.72,'italy','hamlet']]],
  ['border-pienza-common-north',[[.18,'borderlands','farm'],[.44,'borderlands','hamlet'],[.71,'italy','farm'],[.90,'italy','hamlet']]],
  ['border-pienza-entry-south',[[.31,'italy','village']]],
  ['border-pienza-return-south',[[.72,'italy','farm']]],
  ['border-return-north-branch',[[.42,'borderlands','farm']]],
  ['bay-to-pienza-high',[[.16,'lowlands','farm'],[.43,'borderlands','hamlet'],[.66,'italy','farm'],[.86,'italy','village']]],
 ]);
 const graphEdges=new Map(WORLD_MAP_GRAPH.segments.map(e=>[e.id,e]));
 const all=connectorSettlementZones(WORLD_MAP_GRAPH.segments);
 for(const [id,want] of expected){
  const edge=graphEdges.get(id);assert.ok(edge,`route graph contains ${id}`);
  for(const [f,style,type] of want){
   assert.ok(all.some(([k,x,s,t])=>k===id&&x===f&&s===style&&t===type),`${id} has authored ${type} at ${f}`);
   const samples=Array.from({length:Math.ceil(edge.lengthMeters/10)+1},(_,i)=>({segmentId:id,segmentProgressMeters:Math.min(i*10,edge.lengthMeters),x:i*10,z:0,y:20,tx:1,tz:0}));
   const planned=planSettlementKit({samples,zones:[[id,f,style,type]],ground:()=>20,near:(x,z)=>({d:Math.abs(z)}),isWater:()=>false});
   assert.equal(planned.length,1,`${id} ${type} plans a real visual site`);
   assert.equal(planned[0].style,style);assert.equal(planned[0].type,type);
   if(type==='village')assert.ok(planned[0].objects.some(o=>o.kind==='civic'),`${id} gets a civic building`);
  }
 }
});

test('short junction stubs and steep shared crest remain clear; long shared road owns settlement sites once',()=>{
 const graphEdges=new Map(WORLD_MAP_GRAPH.segments.map(e=>[e.id,e])),all=connectorSettlementZones(WORLD_MAP_GRAPH.segments);
 assert.equal(graphEdges.get('border-start-to-pienza-low').lengthMeters,429);
 for(const id of ['border-start-to-pienza-low','border-grand-return-to-flanders','border-pienza-common-tail'])assert.ok(!all.some(r=>r[0]===id),id);
 for(const id of ['border-start-outbound-to-pienza','border-finish-to-pienza-low','border-pienza-common-north','border-pienza-entry-south','border-pienza-return-south','border-return-north-branch']){
  const length=graphEdges.get(id).lengthMeters,rows=all.filter(r=>r[0]===id);
  assert.ok(rows.length>0,id);assert.equal(new Set(rows.map(r=>r[1])).size,rows.length);
  for(const row of rows)assert.ok(Math.min(row[1],1-row[1])*length>=350);
  for(let i=1;i<rows.length;i++)assert.ok((rows[i][1]-rows[i-1][1])*length>=950);
 }
});
