import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRoadIndex } from '../assets/world-roadbed.js';
import { buildStelvioRoadSupports } from '../assets/stelvio-road-support.js';

const stations=(id,{x=n=>n,y=20,z=n=>0,t=0,last=60}={}) => Array.from({length:Math.floor(last/3)+1},(_,i)=>({segmentId:id, x:x(i*3), y, z:z(i*3), tx:Math.cos(t),tz:Math.sin(t),segmentProgressMeters:i*3,kind:'mountain'}));
const support=(samples,groundHeight=()=>0)=>buildStelvioRoadSupports({samples,index:makeRoadIndex(samples),groundHeight});
const vertices=sets=>sets.flatMap(s=>Array.from({length:s.positions.length/3},(_,i)=>Array.from(s.positions.slice(i*3,i*3+3))));

test('unreviewed dry roads receive bounded earth support without filling water or deep drops',()=>{
 const road=stations('ordinary-road',{y:8});
 const options={samples:road,index:makeRoadIndex(road),groundHeight:()=>0,dryLandAt:()=>true};
 assert.equal(buildStelvioRoadSupports({...options,dryLandAt:null}).length,0);
 const dry=buildStelvioRoadSupports(options);
 assert.equal(dry[0].supported,20);
 assert.ok(vertices(dry).some(([,y,z])=>y<0&&Math.abs(z)>4));
 assert.equal(buildStelvioRoadSupports({...options,groundHeight:()=>-40}).length,0);
 assert.equal(buildStelvioRoadSupports({...options,dryLandAt:()=>false}).length,0);
 const creek=buildStelvioRoadSupports({...options,dryLandAt:(x,z)=>Math.abs(z)<5||Math.abs(z)>12});
 assert.ok(vertices(creek).every(([, ,z])=>Math.abs(z)<5||Math.abs(z)>12));
 assert.equal(buildStelvioRoadSupports({...options,pavementVisible:()=>false}).length,0);
});

test('ordinary dry roads retain a sloped bank through a 27 metre gap',()=>{
 const road=stations('ordinary-road',{y:27});
 const result=buildStelvioRoadSupports({samples:road,index:makeRoadIndex(road),groundHeight:()=>0,dryLandAt:()=>true});
 assert.equal(result[0].supported,20);
 assert.ok(vertices(result).some(([,y,z])=>y<0&&Math.abs(z)>35));
});

test('authored deep trail slopes widen gradually and still respect water and other roads',()=>{
 const trail=stations('authored-trail',{y:90}).map(p=>({...p,kind:'trail'}));
 const options={samples:trail,index:makeRoadIndex(trail),groundHeight:()=>0,dryLandAt:()=>true};
 const result=buildStelvioRoadSupports(options),pts=vertices(result);
 assert.ok(pts.some(([,y,z])=>y<0&&Math.abs(z)>100));
 assert.ok(pts.every(([,y])=>y<=90.05));
 assert.equal(buildStelvioRoadSupports({...options,groundHeight:()=>-100}).length,0);
 const creek=buildStelvioRoadSupports({...options,dryLandAt:(x,z)=>Math.abs(z)<18});
 assert.ok(vertices(creek).every(([, ,z])=>Math.abs(z)<18));
});

test('automatic slopes retain safe parts of faces beside a lower crossing',()=>{
 const upper=stations('authored-road',{y:15}).map(p=>({...p,kind:'connector'}));
 const lower=stations('lower',{x:()=>30,y:0,z:v=>v-30,t:Math.PI/2});
 const samples=[...upper,...lower],result=buildStelvioRoadSupports({samples,index:makeRoadIndex(samples),
  groundHeight:()=>0,dryLandAt:()=>true});
 const pts=vertices(result.filter(s=>s.segmentId==='authored-road'));
 assert.ok(pts.some(([x,y,z])=>y>0&&Math.abs(x-30)>4.15&&Math.abs(x-30)<7&&Math.abs(z)>6));
 assert.ok(pts.every(([x,y,z])=>!(y>0&&Math.abs(x-30)<4.15&&Math.abs(z)<30)));
});

test('elevated road gets a continuous shaded crown, sloped faces and toes below the world ground',()=>{
  const results=support(stations('stelvio-ai-climb'));
  assert.equal(results.length,1);
  assert.equal(results[0].supported,20);
  assert.equal(results[0].omitted,0);
  const pts=vertices(results);
  assert.ok(pts.some(([,y,z])=>y<0&&Math.abs(z)>25));
  assert.ok(pts.some(([,y,z])=>y>19.90&&Math.abs(z)<=3.66));
  assert.ok(pts.every(([,y])=>y<=20.05)); // asphalt is at +0.12m; no punctures.
  assert.ok(results[0].stoneWeights.every(x=>x===0||x===1));
  assert.ok(pts.some(([x])=>x===0)&&pts.some(([x])=>x===60));
});

test('nearby lower road is protected instead of engulfed in a single alpine grid cell',()=>{
  const upper=stations('stelvio-ai-climb');
  const lower=stations('stelvio-valley-return',{z:()=>9,y:0});
  const result=support([...upper,...lower]);
  const faces=vertices(result);
  assert.ok(faces.every(([,y,z])=>!(y>0&&z>=9-4.1&&z<=9+4.1)));
  assert.ok(faces.some(([,y,z])=>y<1&&z>=3.64&&z<4.85)); // narrow northern retaining wall instead of tall bank.
  assert.ok(faces.some(([,y,z])=>y<1&&z<-20)); // real bank on unblocked side remains.
  assert.equal(result.find(s=>s.segmentId==='stelvio-ai-climb').supported,20);
});

test('where the lower alignment physically crosses, neither side wall fills its corridor',()=>{
  const upper=stations('stelvio-ai-climb');
  const lower=stations('crossing',{x:()=>30,y:0,z:v=>v-30,t:Math.PI/2});
  const pts=vertices(support([...upper,...lower]));
  assert.ok(pts.length>0);
  assert.ok(pts.every(([x,y])=>!(y>0&&x>30-4.1&&x<30+4.1)));
  assert.ok(pts.some(([x,y])=>x<22&&y>10)&&pts.some(([x,y])=>x>39&&y>10));
});

test('surveyed support is selective and never emitted for a deduplicated interval or synthetic connector',()=>{
  const primary=stations('tuesday-border-route',{last:90}).map(p=>({...p,segmentProgressMeters:p.segmentProgressMeters+905}));
  const synthetic=stations('tuesday-border-close',{z:()=>50});
  const samples=[...primary,...synthetic];
  const result=buildStelvioRoadSupports({samples,index:makeRoadIndex(samples),
    groundHeight:(x,z)=>x<12?19.1:0,
    pavementVisible:(a,b)=>a.segmentProgressMeters>=917&&b.segmentProgressMeters<=935});
  const pts=vertices(result);
  assert.ok(pts.length>0);
  assert.ok(result.every(r=>r.segmentId==='tuesday-border-route'));
  assert.ok(pts.every(([x])=>x>=12&&x<=30));
  assert.equal(support(primary,()=>19.85).length,0);
});

test('deep Alpine wall gets a broad broken shoulder where the adjacent road corridor is empty',()=>{
 const top=stations('stelvio-ai-climb',{y:150});
 const ground=(x,z)=>55+Math.abs(z)*.11;
 const result=support(top,ground);
 const p=vertices(result);
 assert.ok(p.some(([,y,z])=>Math.abs(z)>56&&y<65),'deep wall should widen beyond the old 29 m skirt');
 assert.ok(p.every(([,y])=>y<=150.05));
 const low=stations('nearby-road',{z:()=>30,y:68});
 const near=vertices(support([...top,...low],ground));
 assert.ok(near.every(([,y,z])=>!(y>68&&z>25.85&&z<34.15)));
});
test('transition from an ordinary shoulder into a deep wall keeps a valid triangle strip',()=>{
 const top=stations('stelvio-ai-climb',{y:70});
 const result=support(top,(x,z)=>55-Math.min(55,(60-x)*.82));
 assert.ok(result[0].supported>=20);
 assert.ok(result[0].positions.every(Number.isFinite));
});
test('synthetic Tuscany uses shallow road support, with unrelated roads protected',()=>{
 const road=stations('pienza-close',{y:4});const lower=stations('foreign',{y:0,z:()=>10});
 const sets=support([...road,...lower]);assert.ok(sets.length>0&&sets.every(s=>s.segmentId==='pienza-close'));
 assert.ok(sets.every(s=>s.supported>0));assert.ok(vertices(sets).every(([,y,z])=>!(y>0&&z>=10-4.1&&z<=10+4.1)));
 assert.ok(vertices(sets).some(([,y,z])=>y<0&&z<-3.65));
});
