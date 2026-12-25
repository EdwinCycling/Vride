import test from 'node:test';
import assert from 'node:assert/strict';
import {planCoastalMarram} from '../assets/coastal-habitat.mjs';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {habitatDrawRange} from '../assets/landscape-habitats.js';
const samples=[];
for(const [id,kind,z] of [['coast-west','coast',0],['coast-east','coast',200],['dry-noncoast','wind',1000]]) {
 for(let m=0;m<=3200;m+=4)samples.push({segmentId:id,kind,x:m,z,y:2,tx:1,tz:0,segmentProgressMeters:m});
}
const index=makeRoadIndex(samples);
const ground=(x,z)=>2+.05*Math.sin(x*.03)+.04*Math.cos(z*.13);
const water=(x,z)=>x>1200&&x<1700&&z>12;
const occupied=[{x:800,z:15,radius:12},{x:1600,z:220,radius:22}];
const args={samples,nearest:index.nearest,ground,water,occupied,shore:()=>450};
test('coastal foreground flora is clustered, deterministic, bounded and seaward-biased',()=>{
 const p=planCoastalMarram(args);assert.deepEqual(p,planCoastalMarram(args));
 assert.ok(p.length>=220&&p.length<=520,p.length);
 assert.deepEqual(new Set(p.map(x=>x.edge)),new Set(['coast-west','coast-east']));
 const seaward=p.filter(x=>x.z>(x.edge==='coast-west'?0:200));assert.ok(seaward.length>p.length*.58);
 assert.ok(p.every(x=>['marram','grass','umbels'].includes(x.type)&&x.biome==='coastal'&&x.range==='short'));
 assert.ok(p.every(x=>x.height>=.36&&x.height<1.6&&x.width<2.3));
 const marramShare=id=>p.filter(x=>x.edge===id&&x.type==='marram').length/p.filter(x=>x.edge===id).length;
 assert.ok(marramShare('coast-east')>marramShare('coast-west')+.1);
 const sorted=p.slice().sort((a,b)=>a.rank-b.rank);assert.ok(habitatDrawRange(sorted,20)<habitatDrawRange(sorted,70));assert.ok(habitatDrawRange(sorted,35)>p.length*.35);
});
test('all full plant footprints lie on dry, shallow-sloped ground away from roads and structures',()=>{
 const p=planCoastalMarram(args);assert.ok(p.length>0);
 for(const a of p){
  assert.ok(index.nearest(a.x,a.z,38).d>=10+a.radius);
  assert.ok(a.y<=ground(a.x,a.z));
  const points=[[0,0],[a.radius,0],[-a.radius,0],[0,a.radius],[0,-a.radius],[a.radius*.707,a.radius*.707],[-a.radius*.707,a.radius*.707],[-a.radius*.707,-a.radius*.707],[a.radius*.707,-a.radius*.707]];
  assert.ok(points.every(([dx,dz])=>!water(a.x+dx,a.z+dz)));
  assert.ok(occupied.every(o=>Math.hypot(a.x-o.x,a.z-o.z)>=o.radius+a.radius+.65));
  assert.ok(p.every(b=>a===b||Math.hypot(a.x-b.x,a.z-b.z)>=(a.radius+b.radius)*.73));
 }
 assert.deepEqual(planCoastalMarram({...args,water:()=>true}),[]);
 assert.deepEqual(planCoastalMarram({...args,ground:()=>NaN}),[]);
 assert.deepEqual(planCoastalMarram({...args,ground:(x,z)=>200+x*7+z*2}),[]);
 assert.deepEqual(planCoastalMarram({...args,nearest:()=>({d:4,kind:'coast'})}),[]);
 assert.deepEqual(planCoastalMarram({...args,shore:()=>-100}),[]);
});

test('coastal atlas extension uses the existing habitat mount and is available offline',async()=>{
 const fs=await import('node:fs/promises');
 const ride=await fs.readFile(new URL('../ride.html',import.meta.url),'utf8');
 const sw=await fs.readFile(new URL('../sw.js',import.meta.url),'utf8');
 assert.ok(ride.includes("from './assets/coastal-habitat.mjs?v=1'"));
 assert.ok(ride.includes('placements.push(...coastalPlants)'));
 assert.ok(sw.includes('/assets/coastal-habitat.mjs?v=1'));
});

test('visible ridge-margin flora follows relief where sand is not completely exposed',()=>{
 const nearShore={...args,shore:()=>102,relief:(x,z)=>z>31&&z<61?1.5:0,sandWeight:()=>.42};
 const p=planCoastalMarram(nearShore),base=planCoastalMarram({...nearShore,relief:()=>0});
 const ridge=v=>v.z>31;
 assert.ok(p.filter(ridge).length>base.filter(ridge).length+12);
 assert.deepEqual(planCoastalMarram({...nearShore,sandWeight:()=>.95}),base);
});
