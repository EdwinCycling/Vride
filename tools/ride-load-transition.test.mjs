import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStandaloneGradeSampler, sampleRideGrade, trainerGradeTarget, nextTrainerGrade } from '../assets/ride-load-transition.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { WORLD_CIRCUITS, compileWorldCircuit } from '../assets/world-circuits.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';
import { createWorldRouteRuntime } from '../assets/world-route-runtime.js';

test('spatial grade keeps steady climbs/descents, and uses the actual span at starts and finishes', () => {
  for (const grade of [9, -7, 0]) {
    const elevationAt = d => { assert.ok(d >= 0 && d <= 200); return 117 + d * grade / 100; };
    for (const d of [0, 3, 70, 199, 200]) assert.ok(Math.abs(sampleRideGrade(elevationAt, d, {endMeters: 200}) - grade) < 1e-10);
  }
  assert.equal(sampleRideGrade(() => NaN, 10), 0);
});

test('grade treatment does not rewrite elevation, and short noisy peaks do not drive resistance', () => {
  const clean = d => d * 0.06;
  const noisy = d => clean(d) + 0.45 * Math.sin(d * Math.PI / 3);
  assert.ok(Math.abs((noisy(104) - noisy(100)) / 4 * 100 - 6) > 10);
  for (let d = 30; d <= 300; d++) assert.ok(Math.abs(sampleRideGrade(noisy, d) - 6) < 0.6);
  assert.ok(Math.abs(noisy(102) - clean(102)) < 1e-12);
});

test('FTMS scale, sign and clamp preserve existing uphill/downhill behavior', () => {
  assert.ok(Math.abs(trainerGradeTarget(12, .8) - 9.6) < 1e-12);
  assert.ok(Math.abs(trainerGradeTarget(-12, .8) + 4.8) < 1e-12);
  assert.equal(trainerGradeTarget(40, 1), 20);
  assert.equal(trainerGradeTarget(-40, 1), -10);
  assert.equal(trainerGradeTarget(9, 0), 0);
  assert.equal(trainerGradeTarget(NaN, 1), 0);
});

test('limited only from last acknowledged command, no catch-up spike at startup or after a stall', () => {
  for (const target of [10, -5]) {
    let sent = 0, acknowledgedAt = null;
    for (const now of [10, 260, 510, 760, 30_760, 31_010, ...Array.from({length: 45}, (_, i) => 31_260 + i*250)]) {
      const next = nextTrainerGrade({ target, sent, acknowledgedAt, now, active: true });
      assert.ok(Math.abs(next - sent) <= .4500001);
      assert.ok(Math.abs(next - target) <= Math.abs(sent - target));
      sent = next;
      acknowledgedAt = now;
    }
    assert.equal(sent, target);
  }
  assert.equal(nextTrainerGrade({ target: 10, sent: 1.2, acknowledgedAt: 350, now: 300, active: true }), 1.2);
  assert.equal(nextTrainerGrade({ target: 10, sent: 1.2, acknowledgedAt: 350, now: 30000, active: true }), 1.65);
});

test('stop/pause is neutral immediately and resume ramps again', () => {
  assert.equal(nextTrainerGrade({ target: 10, sent: 7, acknowledgedAt: 10, now: 11, active: false }), 0);
  assert.equal(nextTrainerGrade({ target: -5, sent: -7, acknowledgedAt: 10, now: 11, active: false }), 0);
  assert.equal(nextTrainerGrade({ target: 10, sent: 0, acknowledgedAt: 500, now: 750, active: true }), .45);
});

test('Vlaanderens Mooiste end-to-end numeric sweep lowers noisy spikes at bike speeds without flattening hills', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const circuit = WORLD_CIRCUITS.find(route => route.id === 'tuesday-group-ride-flanders');
  const compiled = compileWorldCircuit(graph, circuit);
  const ride = createWorldRouteRuntime({ graph, startNodeId: compiled.start, itinerary: compiled.legs });
  const start = ride.sampleAt(0);
  const elevationAt = d => ride.sampleAt(d).elevationMeters;
  const length = compiled.distanceMeters;
  assert.ok(length > 20000, JSON.stringify(Object.keys(compiled)));
  for (const speedMps of [2.78, 5.56, 11.11]) {
    const step = speedMps / 4;
    let baselineLargestStep = 0, filteredLargestStep = 0, previousOld = 0, previousNew = 0;
    let highest = -Infinity, lowest = Infinity;
    for (let d = 0; d < length; d += step) {
      const baseline = (elevationAt(d + 2) - elevationAt(Math.max(0, d - 2))) / 4 * 100;
      const filtered = sampleRideGrade(elevationAt, d);
      if (d >= step) {
        baselineLargestStep = Math.max(baselineLargestStep, Math.abs(baseline - previousOld));
        filteredLargestStep = Math.max(filteredLargestStep, Math.abs(filtered - previousNew));
      }
      previousOld = baseline; previousNew = filtered;
      highest = Math.max(highest, filtered); lowest = Math.min(lowest, filtered);
    }
    assert.ok(filteredLargestStep < baselineLargestStep * .62, JSON.stringify({speedMps,baselineLargestStep,filteredLargestStep}));
    console.log("Vlaanderen", JSON.stringify({speedKph:Math.round(speedMps*3.6),baselineLargestStep,filteredLargestStep,highest,lowest}));
    assert.ok(highest > 8 && lowest < -8, {highest, lowest});
  }
  assert.deepEqual(ride.sampleAt(0), start);
});

test('ride FTMS pipeline uses confirmed opcodes, treats timeouts as uncertain, and leaves watts alone', async () => {
  const { readFileSync } = await import('node:fs');
  const { runInNewContext } = await import('node:vm');
  const source = readFileSync(process.env.VRIDE_GRADE_TEST_HTML || new URL('../ride.html', import.meta.url), 'utf8');
  const functions = ['ftmsAsk', 'simParams', 'sendGrade'].map(name =>
    source.match(new RegExp(`(?:async )?function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?\\n\\}`))?.[0]
  );
  assert.ok(functions.every(Boolean));
  let now = 1000, sequence = 0, transportFailure = false, holdIndication = false, transportGate = null, result = 1;
  const sent = [], timers = new Map(), listeners = new Set();
  const point = {
    addEventListener(name, listener) { assert.equal(name, 'characteristicvaluechanged'); listeners.add(listener); },
    removeEventListener(name, listener) { assert.equal(name, 'characteristicvaluechanged'); listeners.delete(listener); },
    indicate(opcode, outcome) {
      const wrapped = Uint8Array.of(0xee, 0x80, opcode, outcome, 0xee);
      const event = { target: {value: new DataView(wrapped.buffer, 1, 3)} };
      for (const listener of listeners) listener(event);
    },
    async writeValueWithResponse(packet) {
      const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
      const opcode = view.getUint8(0);
      sent.push({ opcode, size: packet.byteLength, grade: opcode === 0x11 ? view.getInt16(3, true) / 100 : null,
        wind: opcode === 0x11 ? view.getInt16(1, true)/1000 : null, crr: opcode === 0x11 ? view.getUint8(5) : null });
      if (transportFailure) throw new Error('test transport error');
      if (!holdIndication) point.indicate(opcode, result);
      if (transportGate) await transportGate;
    }
  };
  const ctx = {
    OP_SIM: 0x11, OP_REPLY: 0x80, OP_OK: 0x01,
    bike: { point, busy: false, sent: 0, at: 0, sentCrr: -1, sentWind: NaN, gradeAcknowledgedAt: null, fails: 0 },
    performance: { now: () => now }, window: { icsaActivity: null }, SURFACE_LAB: false, WORLD_ROUTE: true,
    HILLS: 1, grade: 9, waitingForPedalStart: false,
    SURFACES: Object.assign(Array(11), {0:{value:0,crr:.004},10:{value:10,crr:.025}}),
    worldRouteRuntime: {getState:()=>({position:{surfaceKind:'sand'}})}, isWorldSand: pose => pose?.surfaceKind === 'sand', worldSurfaceForPose: pose => pose?.surfaceKind === 'sand' ? {value:10,crr:.025} : {value:0,crr:.004}, sendRoadFeel() {},
    windComponentsMps: () => ({ along: 3, across: 0 }), equivalentWindSpeedMps: (v, along) => along, worldRaceSimulation: null,
    st: { v: 5, power: 181, target: 217 }, telemetry: { live: { power: 217 } },
    nextTrainerGrade, trainerGradeTarget,
    setTimeout: fn => { timers.set(++sequence, fn); return sequence; }, clearTimeout: id => timers.delete(id),
    clearInterval() {}, btLabel() {}
  };
  runInNewContext('const pendingFtmsControlPoints = new WeakSet();\n' + functions.join('\n'), ctx);
  const wrapped = Uint8Array.of(0xee, 0, 0xee);
  await ctx.ftmsAsk(point, new DataView(wrapped.buffer, 1, 1));
  assert.deepEqual(sent.at(-1), {opcode:0,size:1,grade:null,wind:null,crr:null});
  const step = async (ms = 250) => { now += ms; await ctx.sendGrade(); };
  const last = () => sent.at(-1);
  const neutral = () => assert.deepEqual(last(), {opcode:0x11,size:7,grade:0,wind:0,crr:40});
  await ctx.sendGrade(); neutral();
  ctx.window.icsaActivity = { paused: false };
  ctx.window.icsaActivity = null;
  ctx.waitingForPedalStart = true;
  await step(1000); assert.deepEqual(last(), {opcode:0x11,size:7,grade:.45,wind:0,crr:40});
  await step(); assert.equal(last().grade,.90);
  await step(); assert.equal(last().grade,1);
  ctx.waitingForPedalStart = false;
  await step(); neutral();
  ctx.window.icsaActivity = { paused: false };
  await step(); assert.deepEqual(last(), {opcode:0x11,size:7,grade:.45,wind:3,crr:250});
  transportFailure = true;
  await step(); assert.equal(ctx.bike.sent, .45);
  transportFailure = false; result = 4;
  await step(); assert.equal(ctx.bike.sent, .45);
  result = 1; holdIndication = true;
  now += 90_000;
  const writing = ctx.sendGrade();
  await Promise.resolve(); await Promise.resolve();
  assert.equal(last().grade, .90); assert.equal(ctx.bike.sent, .45);
  await assert.rejects(() => ctx.ftmsAsk(point, [0]), /already pending/);
  point.indicate(0, 1); assert.equal(ctx.bike.sent, .45);
  now += 5000;
  let length = sent.length;
  await ctx.sendGrade(); assert.equal(sent.length, length);
  point.indicate(0x11,1); await writing;
  assert.equal(ctx.bike.sent, .90);
  holdIndication = false;

  // A negative FTMS indication can arrive before transport ends. Do not retry until both settle.
  result = 4;
  let release;
  transportGate = new Promise(resolve => { release = resolve; });
  now += 250; const refused = ctx.sendGrade();
  await Promise.resolve(); await Promise.resolve();
  assert.equal(ctx.bike.busy, true); assert.equal(ctx.bike.sent, .90);
  await assert.rejects(() => ctx.ftmsAsk(point, [0]), /already pending/);
  transportGate = null; release(); await refused;
  assert.equal(ctx.bike.sent, .90); assert.equal(ctx.bike.busy, false); result = 1;

  ctx.window.icsaActivity.paused = true;
  await step(); neutral();
  ctx.window.icsaActivity.paused = false;
  ctx.grade = -12;
  await step(); assert.equal(last().grade, -.45);
  ctx.windComponentsMps = () => ({ along: -3, across: 0 });
  await step(); assert.equal(last().wind, -3); assert.ok(last().grade < 0);
  ctx.windComponentsMps = () => ({ along: 0, across: 0 });
  await step(); assert.equal(last().wind, 0); assert.ok(last().grade < 0);
  ctx.windComponentsMps = () => ({ along: 3, across: 0 });
  ctx.HILLS = 0;
  await step(); assert.deepEqual(last(), {opcode:0x11,size:7,grade:0,wind:3,crr:40});
  ctx.HILLS = 1;
  await step(); assert.equal(last().grade, -.45);
  ctx.window.icsaActivity = null;
  await step(); neutral();
  assert.deepEqual(ctx.st, { v: 5, power: 181, target: 217 });
  assert.equal(ctx.telemetry.live.power, 217);

  ctx.window.icsaActivity = {paused:false}; holdIndication = true;
  now += 250; const timedOut = ctx.sendGrade();
  await Promise.resolve(); await Promise.resolve();
  assert.equal(ctx.bike.sent, 0); assert.equal(timers.size, 1);
  for (const callback of timers.values()) callback();
  await timedOut;
  assert.equal(ctx.bike.point, null); assert.equal(ctx.bike.sent, 0);
  assert.equal(listeners.size, 0); assert.equal(timers.size, 0);
  length = sent.length; await step(); assert.equal(sent.length, length);
});

test('standalone grade follows projected metres and wraps closed laps without changing source points', () => {
  const up = [{x:0,y:0,z:0},{x:50,y:4.5,z:0},{x:100,y:9,z:0}];
  const grade = createStandaloneGradeSampler(up, Math.hypot(100,9));
  for (const d of [-10,0,50,100,110]) assert.ok(Math.abs(grade(d)-9)<1e-10);
  up[0].y=9; up[1].y=4.5; up[2].y=0;
  assert.ok(Math.abs(grade(50)+9)<1e-10); // Terrain Profile rebuild updates height without stale values.
  const loop = createStandaloneGradeSampler([
    {x:0,z:0,y:0},{x:50,z:0,y:4.5},{x:50,z:50,y:9},{x:0,z:50,y:4.5}
  ],200,{loop:true});
  assert.ok(Math.abs(loop(0))<1e-10);
  for (const d of [-25,0,8,25,97,125,198,200]) assert.ok(Math.abs(loop(d+200)-loop(d))<1e-10);
  assert.ok(Math.abs(loop(30)-9)<1e-10);
  assert.ok(Math.abs(loop(130)+9)<1e-10);
});

test('Leckhampton and NEO remove the isolated ~78% negative spike while preserving measured points and steady presets', async () => {
  const { readFileSync } = await import('node:fs');
  const { runInNewContext } = await import('node:vm');
  const THREE = await import('../assets/vendor/three/0.160.0/build/three.module.js');
  const { createOneKmOvalCurve } = await import('../assets/track-lap-engine.js');
  const {smoothStationGrade}=await import('../assets/bounded-source-ribbon.mjs');
  const html = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
  const between = (start,end) => {
    const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
    assert.ok(a>=0 && b>a, start); return html.slice(a,b);
  };
  const ctx = {window:{}};
  runInNewContext(readFileSync(new URL('../assets/leckhampton.js',import.meta.url),'utf8'),ctx);
  const generate = new Function('THREE','createOneKmOvalCurve','createStandaloneGradeSampler','smoothStationGrade','route','real',
    `const TRACK_ROUTE=route==='track',LIVE_ROUTE=!TRACK_ROUTE&&!real&&route!=='valley',WORLD_ROUTE=false,SIM_ROUTE=false,COURSE=route,FINITE_COURSE=false,PORDOI=false,HOEK_F1=false,BOURG=false,TELEGRAPHE=false,CROIX=false,FRANCE_QA=false,QA_SELLA=false,QA_NOORDWIJK=false,customRouteIsLoop=false,settings={liveProfile:route},V3=THREE.Vector3;const Math=Object.create(globalThis.Math);Math.random=()=>.24;`+
    between('const smooth =','const canvas2d =')+
    between('const LIVE_PROFILES =','const SURFACES =')+
    between('const liveRouteSeed =','const trackVisuals =')+
    between('function applyLivePointProfile()','// On unribboned dunes')+
    `const original=P.map(p=>p.y);
      const old=T.map(t=>t.y*100), next=P.map((_,i)=>standaloneGradeAt(i*LEN/N));
      return {len:LEN,unchanged:P.every((p,i)=>p.y===original[i]),old,next};`);
  for (const route of ['leckhampton','surface-lab','track','valley','flat','rolling','short','up3','up5','up7','up9','down3','down5','down7','down9']) {
    const result = generate(THREE,createOneKmOvalCurve,createStandaloneGradeSampler,smoothStationGrade,route, ['leckhampton','surface-lab'].includes(route)?ctx.window.RIDE_COURSES.leckhampton:null);
    const {old,next,len,unchanged}=result;
    const minOld=Math.min(...old), minNew=Math.min(...next), maxNew=Math.max(...next);
    assert.ok(unchanged && next.every(Number.isFinite));
    if (['leckhampton','surface-lab'].includes(route)) {
      const i=old.indexOf(minOld);
      const maxStep=array=>Math.max(...array.map((v,i)=>Math.abs(v-array[(i+1)%array.length])));
      assert.ok(minOld<-75 && minNew>-30 && next[i]>-28, JSON.stringify({route,minOld,minNew,matched:next[i]}));
      assert.ok(maxStep(next)<maxStep(old)*.45);
      console.log(route, JSON.stringify({stationM:i*len/old.length,minOld,minNew,atOriginalSpike:next[i],maxStepOld:maxStep(old),maxStepNew:maxStep(next)}));
    }
    else if (['track','flat'].includes(route)) assert.ok(Math.abs(minNew)+Math.abs(maxNew)<1e-10);
    else if (route.startsWith('up') || route.startsWith('down')) {
      const target=Number(route.at(-1))*(route.startsWith('down')?-1:1);
      const plateau=next.slice(Math.floor(next.length*.1),Math.floor(next.length*.4));
      assert.ok(Math.max(...plateau.map(g=>Math.abs(g-target)))<.15,JSON.stringify({route,target,minNew,maxNew}));
    }
  }
});

test('Pine Hollow retains the real climb and no longer increases the worst grade step approaching the lap seam', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const compiled = compileWorldCircuit(graph,WORLD_CIRCUITS.find(route=>route.id==='pine-mtb'));
  const r = createWorldRouteRuntime({graph,startNodeId:compiled.start,itinerary:compiled.legs});
  const height=d=>r.sampleAt(d).elevationMeters;
  let previous, before=0, after=0, max=-Infinity;
  for(let d=0;d<compiled.distanceMeters;d+=2.78){
    const old=(height(d+2)-height(Math.max(0,d-2)))/4*100;
    const sampled=sampleRideGrade(height,d);
    if(previous){ before=Math.max(before,Math.abs(old-previous[0])); after=Math.max(after,Math.abs(sampled-previous[1])); }
    max=Math.max(max,sampled);
    previous=[old,sampled];
  }
  assert.ok(after<before, JSON.stringify({before,after}));
  assert.ok(max>14.7, JSON.stringify({max}));
});
