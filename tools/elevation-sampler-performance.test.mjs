import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
const EPS=1e-8;
// Exact old linear implementation: reference for first-match bracket, slopes and floating point order.
function oldLinear(profile){
 const secants=profile.slice(1).map((point,index)=>{const previous=profile[index],span=point[0]-previous[0];return span>EPS?(point[1]-previous[1])/span:0});
 const slopes=profile.map((_,index)=>{if(index===0)return secants[0]||0;if(index===profile.length-1)return secants.at(-1)||0;const before=secants[index-1],after=secants[index];if(before*after<=0)return 0;const leftSpan=profile[index][0]-profile[index-1][0],rightSpan=profile[index+1][0]-profile[index][0],w1=2*rightSpan+leftSpan,w2=rightSpan+2*leftSpan;return (w1+w2)/(w1/before+w2/after);});
 return distance=>{if(distance<=profile[0][0])return profile[0][1];for(let i=1;i<profile.length;i++){const next=profile[i],previous=profile[i-1];if(distance<=next[0]){const span=next[0]-previous[0];if(span<=EPS)return next[1];const t=(distance-previous[0])/span,t2=t*t,t3=t2*t;const value=(2*t3-3*t2+1)*previous[1]+(t3-2*t2+t)*span*slopes[i-1]+(-2*t3+3*t2)*next[1]+(t3-t2)*span*slopes[i];return Math.max(Math.min(previous[1],next[1]),Math.min(Math.max(previous[1],next[1]),value));}}return profile.at(-1)[1]};
}
function exact(profile,queries){const old=oldLinear(profile),now=createElevationProfileSampler(profile);for(const q of queries)assert.ok(Object.is(old(q),now(q)),`q=${q}: ${old(q)} != ${now(q)}`);return {old,now};}
const dense=Array.from({length:68000},(_,i)=>[Math.floor(i/2)*1.57+(i%2?.000000001:0),100+Math.sin(i*.031)*50+Math.cos(i*.003)*15]);
test('dense monotonic profile uses logarithmic bracket reads; no linear traversal of 68k samples',()=>{
 let reads=0;const tracked=new Proxy(dense,{get(target,key){if(typeof key==='string'&&/^\d+$/.test(key))reads++;return Reflect.get(target,key);}});const fn=createElevationProfileSampler(tracked);reads=0;const q=dense.at(-2)[0]-.01;fn(q);assert.ok(reads<100,`query read ${reads} profile entries`);
});
test('dense profile duplicates, tiny spans, exact knots, boundaries and NaN remain bit-identical',()=>{
 const p=[[0,1],[0,2],[5,4],[5,8],[5+1e-10,9],[7,10],[9,9],[9,22]];exact(p,[-Infinity,-1,0,1,4.999999999,5,5+1e-11,5+1e-10,6,9,10,Infinity,NaN,undefined,null,'5']);
 const q=[];for(let i=0;i<dense.length;i+=257){const m=dense[i][0];q.push(m-1e-12,m,m+1e-12,m+.125)}q.push(-1,dense.at(-1)[0],dense.at(-1)[0]+1,Infinity,NaN);exact(dense,q);
});
test('legacy malformed/unsorted/string chainages and single-point profile retain historical behavior',()=>{
 for(const p of [[[10,1]],[[0,0],[4,2],[2,1],[10,5]],[[0,0],[NaN,2],[4,3],[10,5]],[[0,0],[Infinity,2],[10,5]],[['0',0],['4',2],['10',5]],[[0,NaN],[4,2],[10,5]]])exact(p,[-Infinity,-1,0,1,2,4,5,10,Infinity,NaN,undefined,'1','4','10']);
});
test('real dense world profiles and their sampled grade windows unchanged in both directions',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
 for(const s of graph.segments.filter(s=>s.elevationProfile.length>1000)){
  const p=s.sourceElevationProfile||s.elevationProfile,queries=[];for(let m=0;m<=s.lengthMeters;m+=25)queries.push(m,s.lengthMeters-m,Math.max(0,m-2),Math.min(s.lengthMeters,m+2));
  const {old,now}=exact(p,queries);for(let m=0;m<=s.lengthMeters;m+=25){const a=Math.max(0,m-2),b=Math.min(s.lengthMeters,m+2);assert.ok(Object.is((old(b)-old(a))/(b-a),(now(b)-now(a))/(b-a)),`${s.id} grade at ${m}`);}
 }
});
