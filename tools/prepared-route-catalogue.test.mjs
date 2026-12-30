import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createPreparedCatalogueLoader} from '../assets/prepared-route-catalogue.mjs';

const version='1.20261230.02';
const worldRevision='hill-gate-roundabout-r1+windy-bay-owned-hairpin-v1+pine-trailhead-roundabout-r1';
const sections=['base','trials','beta','simulations'];
const file=section=>section+'-'.padEnd(21,'a')+'.json';
function fixture({failOnce=false}={}){
 let active=0,peak=0,failed=false;
 const calls=[];
 const manifest={schema:'vride.route-catalogue.v1',worldRevision,sections:Object.fromEntries(sections.map(s=>[s,[{file:file(s),count:1}]]))};
 const fetcher=async url=>{
  const name=new URL(url).pathname.split('/').at(-1);calls.push(name);
  if(name==='index-'+version+'.json')return {ok:true,json:async()=>manifest};
  active++;peak=Math.max(peak,active);
  try{
   await new Promise(resolve=>setTimeout(resolve,2));
   if(failOnce&&!failed){failed=true;return {ok:false};}
   const section=sections.find(s=>file(s)===name);
   return {ok:!!section,json:async()=>[{id:section}]};
  }finally{active--;}
 };
 return {fetcher,calls,get peak(){return peak;}};
}
test('prepared sections share the versioned index and load with bounded concurrency',async()=>{
 const f=fixture(),load=createPreparedCatalogueLoader({fetcher:f.fetcher,baseUrl:new URL('https://example.test/assets/route-catalogue/'),getVersion:()=>version});
 const first=load('world');assert.equal(first,load('world'));
 const result=await first;assert.equal(result.base[0].id,'base');assert.equal(result.trials[0].id,'trials');
 const extras=await load('extras');assert.equal(extras.simulations[0].id,'simulations');
 assert.equal(f.calls.filter(x=>x.startsWith('index-')).length,1);assert.ok(f.peak<=3);
});
test('failed sections can be retried and unsafe manifests are rejected',async()=>{
 const f=fixture({failOnce:true}),load=createPreparedCatalogueLoader({fetcher:f.fetcher,baseUrl:new URL('https://example.test/'),getVersion:()=>version});
 await assert.rejects(load('world'));assert.equal((await load('world')).base[0].id,'base');
 const bad=createPreparedCatalogueLoader({fetcher:async()=>({ok:true,json:async()=>({schema:'vride.route-catalogue.v1',worldRevision,sections:{base:[{file:'../secret',count:1}]}})}),baseUrl:new URL('https://example.test/'),getVersion:()=>version});
 await assert.rejects(bad('world'),/Ongeldige/);
 const stale=createPreparedCatalogueLoader({fetcher:async()=>({ok:true,json:async()=>({schema:'vride.route-catalogue.v1',worldRevision:'hill-gate-roundabout-r1',sections:Object.fromEntries(sections.map(s=>[s,[{file:file(s),count:1}]]))})}),baseUrl:new URL('https://example.test/'),getVersion:()=>version});
 await assert.rejects(stale('world'),/Ongeldige/);
 await assert.rejects(load('unknown'));
});
test('service worker installs a small unique shell and never precaches the version',async()=>{
 const sw=await fs.readFile(new URL('../sw.js',import.meta.url),'utf8');
 const core=Array.from(vm.runInNewContext(sw.slice(0,sw.indexOf("self.addEventListener('install'"))+'\nCORE_SHELL'));
 assert.ok(core.length<40);assert.equal(new Set(core).size,core.length);
 assert.ok(core.includes('/ride.html'));assert.ok(!core.some(p=>p.includes('version.js')));
});

import {estimateRouteSummary,estimateCatalogueRows} from '../assets/catalogue-eta.mjs';
test('prepared default ETAs are reused and personalized estimates use a bounded worker',async()=>{
 const rows=Array.from({length:27},(_,i)=>({id:String(i),distanceMeters:1000,surface:'road',profile:[{distance:0,elevation:0},{distance:1000,elevation:10}]}));
 const defaults=rows.map(r=>({...r,...estimateRouteSummary(r,{})}));
 let calls=0,stopped=false;
 class Worker {
  postMessage({routes,rider}){calls++;assert.ok(routes.length<=12);queueMicrotask(()=>this.onmessage({data:{summaries:routes.map(r=>estimateRouteSummary(r,rider))}}));}
  terminate(){stopped=true;}
 }
 const reused=await estimateCatalogueRows(defaults,{},{WorkerClass:Worker});
 assert.equal(calls,0);assert.equal(reused[0],defaults[0]);
 const rider={targetPowerW:250,riderMassKg:80};
 const personal=await estimateCatalogueRows(defaults,rider,{WorkerClass:Worker});
 assert.equal(calls,3);assert.ok(stopped);assert.deepEqual(personal[0],{...defaults[0],...estimateRouteSummary(rows[0],rider)});
 const fallback=await estimateCatalogueRows(rows,rider,{WorkerClass:null});
 assert.deepEqual(fallback[0],{...rows[0],...estimateRouteSummary(rows[0],rider)});
});
