import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planSettlementKit,SETTLEMENT_ZONES } from '../assets/ride-settlement-kit.js';
import { coastalCreekMask } from '../assets/world-cut-banks.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { WORLD_CIRCUITS } from '../assets/world-circuits.js';

const line = (id='coast-west') => Array.from({length:240},(_,i)=>({x:i*15,y:1,z:0,tx:1,tz:0,segmentProgressMeters:i*15,segmentId:id}));
const dry={ground:()=>1,near:(x,z)=>({d:Math.abs(z)}),isWater:()=>false};
test('deterministic rows, village square, barn, warehouse and second row leave the riding corridor clear',()=>{
 const samples=line(),zones=[['coast-west',.25,'italy','village'],['coast-west',.52,'paris','hamlet'],['coast-west',.75,'lowlands','industry']];
 const one=planSettlementKit({...dry,samples,zones});
 assert.deepEqual(one,planSettlementKit({...dry,samples,zones}));
 assert.equal(one.length,3);
 assert.ok(one[0].objects.some(o=>o.kind==='square')&&one[0].objects.some(o=>o.kind==='tower'));
 assert.ok(one[0].objects.filter(o=>o.kind==='house').some(o=>Math.abs(o.z)>25));
 assert.ok(one[1].objects.some(o=>o.kind==='barn'));
 assert.ok(one[2].objects.some(o=>o.kind==='works'));
 assert.ok(one.flatMap(s=>s.objects).every(o=>Math.abs(o.z)-o.d/2>5));
});
test('both beach/pond exclusions and steep terrain reject plots instead of flattening the road',()=>{
 const samples=line(),zones=[['coast-west',.3,'lowlands','industry']];
 assert.deepEqual(planSettlementKit({...dry,samples,zones,isWater:()=>true}),[]);
 assert.deepEqual(planSettlementKit({...dry,samples,zones,ground:(x,z)=>z*2}),[]);
 const creek=coastalCreekMask(samples,dry.near);
 assert.equal(creek(1305,17),true);
 assert.equal(creek(1305,0),false);
 assert.equal(creek(850,17),false);
 const outside=planSettlementKit({...dry,samples,zones:[['coast-west',.36,'lowlands','industry']],isWater:creek});
 assert.ok(outside.every(s=>s.objects.every(o=>!creek(o.x,o.z))));
});
test('default styles attach to the same edge IDs as the world circuits and loads use shipped GLB files',()=>{
 const edges=new Set(WORLD_MAP_GRAPH.segments.map(s=>s.id));
 const circuitEdges=new Set(WORLD_CIRCUITS.flatMap(r=>r.edges.map(e=>e.replace(/^-/,'').split('@')[0])));
 assert.deepEqual(new Set(SETTLEMENT_ZONES.map(z=>z[2])),new Set(['lowlands','italy','paris']));
 for(const [id] of SETTLEMENT_ZONES){assert.ok(edges.has(id),id);assert.ok(circuitEdges.has(id),id);}
 for(const file of ['paris.luik','paris.mansarde','paris.etalage','como.sole','como.rosa','como.corte','como.campanile','schoorsteen-Lite','zaagtand-Lite']){
  const data=readFileSync(new URL('../assets/settlement-kit/'+file+'.glb',import.meta.url));
  assert.equal(data.subarray(0,4).toString(),'glTF');
 }
});
