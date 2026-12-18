import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { summarizeDetail, detailNumber } from '../assets/activity-detail-dashboard.js';
import { analyzeRidePower } from '../assets/activity-analysis-chart.js';
import { makeClimbDetail } from '../assets/ride-climb-detail.js';
import { nextTrainerGrade, trainerGradeTarget } from '../assets/ride-load-transition.js';
import { encodeTacxTrackResistance } from '../assets/tacx-fec.mjs';
import { runInNewContext } from 'node:vm';

test('detail respects missing data, gap time, measured zero and a split at 1 km', () => {
  const d = summarizeDetail([
    {elapsed:0,distanceMeters:990,power:0,heartRate:null,elevation:10,grade:2},
    {elapsed:5,distanceMeters:1010,power:150,heartRate:130,elevation:12,grade:-2},
    {elapsed:10,distanceMeters:1030,power:null,heartRate:0,elevation:11},
    {elapsed:60,distanceMeters:1040,power:300,heartRate:180,elevation:13},
  ], [100,200],[120,150]);
  assert.equal(detailNumber(null),null);
  assert.deepEqual(d.powerZones,[5,5,0]);
  assert.deepEqual(d.hrZones,[0,5,0]);
  assert.deepEqual(d.bins,[[0,5],[150,5]]);
  assert.deepEqual(d.splits.map(x=>[x.km,x.time,x.distance,x.climb]),[[1,2.5,10,1],[2,7.5,30,1]]);
  assert.equal(d.climbing,5);assert.equal(d.descending,5);
});
test('best efforts use real captured windows, not the unrecorded duration', () => {
  const p=Array.from({length:13},(_,i)=>({elapsed:i*5,power:200}));
  const r=analyzeRidePower(p,300,[5,60,120]).bestEfforts;
  assert.deepEqual(r.map(e=>e?.averageWatts??null),[200,200,null]);
});
test('climb bands retain their road position and colour as the rider advances',()=>{
  const elevationAt = p => p*.05+Math.sin(p*.7)*.09;
  const get=(p)=>makeClimbDetail({progress:p,elevationAt}).segments.find(s=>Math.abs(p+s.from.offset-65)<1e-6);
  assert.ok(get(50.2));assert.equal(get(50.2).grade,get(51.1).grade);
});
test('FE-C commands ramp descending, reset neutral and never touch FTMS when available',async()=>{
  const src=await readFile(new URL('../ride.html',import.meta.url),'utf8');
  const first=src.indexOf('async function writeTacxSlopePacket(');
  const last=src.indexOf('async function tacxStart(',first);
  let now=1000;const frames=[];
  const point={properties:{write:true},writeValueWithResponse:async b=>frames.push(b)};
  const ctx={bike:{busy:false,tacxSlope:{point,at:0,sent:0,sentAt:null,crr:.004,failures:0}},HILLS:1,grade:8,
    performance:{now:()=>now},trainerGradeTarget,nextTrainerGrade,encodeTacxTrackResistance,within:async p=>p};
  runInNewContext(src.slice(first,last),ctx);
  const go=async n=>{now+=250;await ctx.sendTacxSlope(n,{crr:.004});return (frames.at(-1)[9]+256*frames.at(-1)[10]-20000)/100;};
  assert.equal(await go(false),.45);
  ctx.grade=-12; assert.equal(await go(false),0);assert.equal(await go(false),-.45);
  assert.equal(await go(true),0);
  assert.match(src,/if \(bike.tacxSlope && !bike.point\) return sendTacxSlope/);
});
test('encoded Tacx firmware frames keep expected header, checksum and signed track grade',()=>{
  const b=encodeTacxTrackResistance(-4.5,.004);
  assert.deepEqual([...b.slice(0,12)],[164,9,79,5,51,255,255,255,255,94,76,80]);
  assert.equal(b[12],b.slice(1,12).reduce((a,c)=>a+c,0)&255);
});
