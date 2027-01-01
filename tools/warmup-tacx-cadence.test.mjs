import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createWarmupCadencePhase, validWarmupCadence, warmupCadenceFreshnessMs } from '../assets/warmup-cockpit.mjs';

const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const start=html.indexOf("const warmupBikeFigure=$('warmupBike')");
const end=html.indexOf('function warmupSelectedClimbs()',start);
assert.ok(start>=0&&end>start,'Missing warmup animation wiring');

function fixture(reduced=false) {
 const element=()=>({attrs:{transform:'rotate(0 162 164)'},dataset:{},listeners:{},hidden:false,
  setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k];},
  addEventListener(k,f){this.listeners[k]=f;}});
 const crank=element(),ring=element(),pedals=[element(),element()],toggle=element(),art=element(),figure=element();
 figure.querySelector=s=>s==='.warmup-bike-art'?art:s==='.warmup-crank'?crank:ring;
 figure.querySelectorAll=()=>pedals;figure.closest=()=>null;
 const media={matches:reduced,addEventListener(k,f){this[k]=f;}};
 const doc={hidden:false,listeners:{},addEventListener(k,f){this.listeners[k]=f;}};
 const telemetry={warmupCadenceSample:60,warmupCadenceAt:0,sources:{cadence:'FTMS Indoor Bike'}};
 const frames=new Map();let id=0;
 const ctx={$,WARMUP_BIKE_CRANK_CENTER:{x:162,y:164},createWarmupCadencePhase,validWarmupCadence,warmupCadenceFreshnessMs,
  warmupTacxBikeSvg:()=>'<svg/>',matchMedia:()=>media,document:doc,telemetry,bike:{dev:{gatt:{connected:true}}},
  waitingForPedalStart:true,performance:{now:()=>0},requestAnimationFrame:f=>{frames.set(++id,f);return id;},
  cancelAnimationFrame:i=>frames.delete(i)};
 function $(key){return key==='warmupBike'?figure:toggle;}
 const api=runInNewContext(html.slice(start,end)+'\n;({startWarmupCrank,stopWarmupCrank,readWarmupCadence,recordWarmupCadence})',ctx);
 const frame=now=>{const [key,fn]=frames.entries().next().value??[];assert.ok(fn,'Expected pending frame');frames.delete(key);fn(now);};
 return {api,frame,frames,crank,ring,pedals,toggle,figure,telemetry,doc,media,art};
}

test('cadence drives both crank and chainring at one revolution per 60 seconds per rpm',()=>{
 const f=fixture();assert.equal(f.art.innerHTML,'<svg/>');f.api.startWarmupCrank();f.api.startWarmupCrank();
 assert.equal(f.frames.size,1);f.frame(0);f.frame(250);
 assert.equal(f.crank.attrs.transform,'rotate(90.00000 162 164)');
 assert.equal(f.ring.attrs.transform,f.crank.attrs.transform);
 assert.ok(f.pedals.every(p=>p.attrs.transform==='rotate(-90.00000)'));
 f.telemetry.warmupCadenceSample=120;f.telemetry.warmupCadenceAt=500;f.frame(500);f.frame(625);
 assert.equal(f.crank.attrs.transform,'rotate(270.00000 162 164)');
 f.api.stopWarmupCrank();assert.equal(f.frames.size,0);assert.equal(f.crank.attrs.transform,'rotate(0 162 164)');
});

test('stale or disconnected cadence stops, zero is valid, and reduced motion requires opt-in',()=>{
 const f=fixture(true);f.api.startWarmupCrank();f.frame(0);f.frame(250);
 assert.equal(f.crank.attrs.transform,'rotate(0.00000 162 164)');assert.equal(f.toggle.hidden,false);
 f.toggle.listeners.click();assert.equal(f.toggle.attrs['aria-pressed'],'true');f.frame(500);f.frame(750);
 const moving=f.crank.attrs.transform;assert.notEqual(moving,'rotate(0.00000 162 164)');
 f.frame(4000);const stopped=f.crank.attrs.transform;f.frame(4500);assert.equal(f.crank.attrs.transform,stopped);
 f.telemetry.warmupCadenceSample=0;f.telemetry.warmupCadenceAt=4600;assert.equal(f.api.readWarmupCadence(4600,true),0);
 assert.equal(f.api.readWarmupCadence(4600,false),null);
 f.doc.hidden=true;f.doc.listeners.visibilitychange();assert.equal(f.frames.size,0);
});
