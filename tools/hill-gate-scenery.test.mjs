import test from 'node:test';import assert from 'node:assert/strict';
import {planHillGateMeadow,hillGateGenericPlant} from '../assets/hill-gate-scenery.mjs';
const graph={hillGateRoundabout:{center:[792,198],radius:20,width:7,level:100}};
const ground=(x,z)=>100+.015*(x-792)+.009*(z-198),near=(x,z)=>({d:Math.abs(Math.hypot(x-792,z-198)-20)}),cover=(x,z)=>near(x,z).d<=3.5?100:null;
test('physical-site meadow is stable, low, bounded, clear and independent of rider data',()=>{const p=planHillGateMeadow(graph,{ground,near,cover,occupied:[{x:790,z:194,radius:2}]});assert(p.items.length>=25&&p.items.length<=80);assert.deepEqual(p,planHillGateMeadow(graph,{ground,near,cover,occupied:[{x:790,z:194,radius:2}]}));assert.equal(new Set(p.items.map(q=>q.id)).size,p.items.length);assert(p.items.some(q=>q.kind==='grass'));assert(p.items.some(q=>q.kind==='flower'));for(const q of p.items){assert(q.scale<=.82);assert.equal(q.y,ground(q.x,q.z));assert(near(q.x,q.z).d>=6+q.radius);assert(Math.hypot(q.x-790,q.z-194)>=2+q.radius+.3);for(const r of p.items.filter(r=>r!==q))assert(Math.hypot(q.x-r.x,q.z-r.z)>=q.radius+r.radius+.29);}});
test('no owner, missing ground, paved footprint and occupied site fail closed; generic only exact physical owners',()=>{assert.equal(planHillGateMeadow({},{}),null);assert.equal(planHillGateMeadow(graph,{ground:()=>NaN,near,cover,occupied:[]}).items.length,0);assert.equal(planHillGateMeadow(graph,{ground,near,cover:()=>100,occupied:[]}).items.length,0);assert(hillGateGenericPlant({hillRoundaboutPhysical:'ring'}));assert(!hillGateGenericPlant({id:'greenfell'}));});
import {createSceneryRetention,applySceneryDensity} from '../assets/scenery-density.mjs';
import {graphicsProfile} from '../assets/graphics-settings.js';
test('local suppression retains exact unrelated transforms and old visible source prefix at every graphics tier',()=>{
 const records=Array.from({length:301},(_,i)=>({id:i,omit:(i>=31&&i<61)||(i>=160&&i<191)||i===3}));
 const matrices=(remove)=>{let n=191;const rnd=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296),out=[];const keep=createSceneryRetention(records,q=>remove&&q.omit);keep.visit((q,slot)=>{const pose=[rnd(),rnd(),rnd(),rnd()];if(slot>=0)out[slot]={id:q.id,pose};});return {out,keep,next:rnd()};};
 const a=matrices(false),b=matrices(true);assert.equal(a.next,b.next);assert.deepEqual(b.out,a.out.filter(q=>!records[q.id].omit));
 for(const d of [35,55,85,100,35,100]){const profile=graphicsProfile(d),old={mesh:{},maxCount:a.keep.count,kind:'scenery'},next={mesh:{},maxCount:b.keep.count,kind:'scenery',sourcePrefix:b.keep.prefix};applySceneryDensity([old,next],profile);assert.deepEqual(b.out.slice(0,next.mesh.count),a.out.slice(0,old.mesh.count).filter(q=>!records[q.id].omit),`detail=${d}`);}
});
