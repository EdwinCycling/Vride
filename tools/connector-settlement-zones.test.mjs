import test from 'node:test';import assert from 'node:assert/strict';
import {connectorSettlementZones,SETTLEMENT_ZONES,planSettlementKit} from '../assets/ride-settlement-kit.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
test('between-route settlement plan is deterministic and physically scoped without duplicates',()=>{
 const segments=WORLD_MAP_GRAPH.segments,zones=connectorSettlementZones(segments);
 assert.deepEqual(zones,connectorSettlementZones(segments));assert.ok(zones.length>=8);
 const byId=new Map(segments.map(s=>[s.id,s]));
 for(const [id,fraction,style,type] of zones){const s=byId.get(id);assert.ok(['connector','gpx-connector'].includes(s.kind)&&s.from!==s.to&&!id.endsWith('-close'));assert.ok(Math.min(fraction,1-fraction)*s.lengthMeters>=350);assert.ok(['lowlands','borderlands','italy','paris'].includes(style));assert.ok(['farm','hamlet','village','industry'].includes(type));assert.ok(!SETTLEMENT_ZONES.some(r=>r[0]===id&&Math.abs(r[1]-fraction)*s.lengthMeters<950));}
 assert.ok(zones.some(r=>r[0]==='coast-to-track'));assert.ok(zones.some(r=>r[0]==='leuven-to-tuesday-flanders'));assert.ok(zones.some(r=>r[0].includes('pienza')));
});
test('existing ground/water and pavement guards continue to veto unsafe connector sites',()=>{
 const segment={id:'bay-to-coast-start',kind:'connector',from:'bay',to:'coast',lengthMeters:4100};
 const samples=Array.from({length:411},(_,i)=>({segmentId:segment.id,segmentProgressMeters:i*10,x:i*10,z:0,y:20,tx:1,tz:0}));
 const zones=connectorSettlementZones([segment]);assert.ok(zones.length);
 const args={samples,zones,ground:()=>20,near:(x,z)=>({d:Math.abs(z)}),isWater:()=>false};
 assert.ok(planSettlementKit(args).length>0);
 assert.deepEqual(planSettlementKit({...args,isWater:()=>true}),[]);
 assert.deepEqual(planSettlementKit({...args,ground:(x,z)=>20+z*2}),[]);
});
