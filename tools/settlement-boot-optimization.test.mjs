import {createHash} from 'node:crypto';
import {planSettlementKit} from '../assets/ride-settlement-kit.js';
export const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const line=(id,x0,z0,y=20)=>Array.from({length:400},(_,i)=>({x:x0+i*10,y,z:z0,tx:1,tz:0,segmentProgressMeters:i*10,segmentId:id}));
const zones=[['a',.25,'italy','village'],['a',.50,'paris','hamlet'],['a',.75,'lowlands','industry'],['b',.36,'borderlands','farm'],['c',.20,'alpine','hamlet'],['c',.53,'alpine','farm'],['c',.82,'alpine','landmark']];
const samples=[...line('a',-2100,-1600),...line('b',900,1200),...line('c',-1640,3600)];
const roadZ=[-1600,1200,3600];const near=(x,z)=>({d:Math.min(...roadZ.map(v=>Math.abs(v-z)))});
export const fixtures=[
 {name:'mixed accepted lots',args:{samples,zones,near,isWater:()=>false,ground:(x,z)=>20+.16*Math.sin(x/90)+.22*Math.cos(z/32)}},
 {name:'steep rejected alpine and partial exclusions',args:{samples,zones,near,isWater:(x,z)=>x>200&&x<350&&z>1000&&z<1850,ground:(x,z)=>z>3400?20+(z-3600)*.55:20+.12*Math.sin(x/60)}},
 {name:'NaN and threshold edges',args:{samples,zones,near,isWater:(x,z)=>Math.abs(z-1200)>16&&Math.abs(z-1200)<19,ground:(x,z)=>x>-300&&x<130?NaN:20+Math.min(1.55,Math.max(0,Math.abs(z+1600)*.054))}},
];
export const candidatePlan=args=>planSettlementKit(args);

import test from 'node:test';
import assert from 'node:assert/strict';
// Ordered plan JSON goldens from c2943fd, before footprint pruning.
const goldens=[
 {hash:'ff88b6847f87f2ce82427bbd746f3fcddfd6e1119ed8ab6e2db42147260190ff',sites:7,objects:28},
 {hash:'fdad143d9c37fa48dfe917524a785af610093034438fcf70cf2d667b9a6867ef',sites:4,objects:20},
 {hash:'9630f9943bafdc36ee3e116a16ffce51651528f507516ef7bd8cfcd588558f9f',sites:7,objects:28},
];
for(const [i,{name,args}] of fixtures.entries())test(`settlement plan preserves exact ordered output: ${name}`,()=>{
 const plan=candidatePlan(args),expected=goldens[i];
 assert.equal(digest(plan),expected.hash);
 assert.equal(plan.length,expected.sites);
 assert.equal(plan.reduce((n,site)=>n+site.objects.length,0),expected.objects);
});
