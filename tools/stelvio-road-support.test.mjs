import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRoadIndex } from '../assets/world-roadbed.js';
import { buildStelvioRoadSupports } from '../assets/stelvio-road-support.js';

const stations=(id,{x=n=>n,y=20,z=n=>0,t=0,last=60}={}) => Array.from({length:Math.floor(last/3)+1},(_,i)=>({segmentId:id, x:x(i*3), y, z:z(i*3), tx:Math.cos(t),tz:Math.sin(t),segmentProgressMeters:i*3,kind:'mountain'}));
const support=(samples,groundHeight=()=>0)=>buildStelvioRoadSupports({samples,index:makeRoadIndex(samples),groundHeight});
const vertices=sets=>sets.flatMap(s=>Array.from({length:s.positions.length/3},(_,i)=>Array.from(s.positions.slice(i*3,i*3+3))));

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

test('Eastern Ridge gains support only in the observed shelf and never on the athletics track',()=>{
  const ridge=stations('alpine-junction-to-gpx-gateway',{last:360}).map(p=>({...p,segmentProgressMeters:p.segmentProgressMeters+700}));
  const track=stations('track-loop',{z:()=>9,y:0,last:360});
  const result=support([...ridge,...track]);
  const pts=vertices(result);
  assert.ok(pts.length>0);
  assert.ok(result.every(r=>r.segmentId==='alpine-junction-to-gpx-gateway'&&r.from>=740&&r.to<=1040));
  assert.ok(pts.every(([,y,z])=>!(y>0&&z>=9-4.1&&z<=9+4.1)));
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