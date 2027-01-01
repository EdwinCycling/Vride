import test from 'node:test';
import assert from 'node:assert/strict';
import {worldMountainTrials,findLegacyWorldMountainCombination} from '../assets/world-mountain-catalogue.mjs';
import {WORLD_TIME_TRIALS,findWorldTimeTrial} from '../assets/world-time-trials.js';
function mesh(n,one=false){
 const nodes=Array.from({length:n},(_,i)=>({id:`n${i}`,name:`node${i}`}));
 const segments=[];
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
  const id=`e${i}-${j}`,climb=(i===0&&j===1)||(!one&&i===n-2&&j===n-1);
  segments.push({id,name:id,from:`n${i}`,to:`n${j}`,lengthMeters:2000,kind:'road',...(climb?{climb:{name:id,startMeters:0,summitMeters:2000}}:{})});
 }
 return {nodes,segments};
}
test('small generic mesh remains complete and deterministic',()=>{
 const g=mesh(6);assert.equal(worldMountainTrials(g).length,44);assert.deepEqual(worldMountainTrials(g),worldMountainTrials(g));
});
test('non-Flanders path explosion fails closed before public catalogue creation',()=>{
 assert.throws(()=>worldMountainTrials(mesh(8)),/generated route budget/);
});
test('search cost is bounded even when only one climb produces no combinations',()=>{
 assert.throws(()=>worldMountainTrials(mesh(10,true)),/search budget/);
});
test('published route IDs and legacy resolver remain available',()=>{
 assert.ok(WORLD_TIME_TRIALS.length<=300);assert.equal(new Set(WORLD_TIME_TRIALS.map(x=>x.id)).size,WORLD_TIME_TRIALS.length);
 assert.equal(findWorldTimeTrial('tt-mountain-combo-41u4ad')?.edges.length,22);
 const path=['e0-1','e1-2','e2-3','e3-4','e4-5','e5-6','e6-7'];
 let h=2166136261;for(const c of path.join('|'))h=Math.imul(h^c.charCodeAt(0),16777619);
 const id='tt-mountain-combo-'+(h>>>0).toString(36);
 assert.deepEqual(findLegacyWorldMountainCombination(mesh(8),[],id)?.edges,path);
});
