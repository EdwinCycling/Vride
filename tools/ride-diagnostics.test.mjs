import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRideDiagnostics, DIAGNOSTIC_KEY} from '../assets/ride-diagnostics.js';
import {readFile} from 'node:fs/promises';
test('the trace survives route loads, is bounded, and omits account and device data',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const first=createRideDiagnostics({storage,version:'test',now:()=>1000});
  first.add('bluetooth-picked',{phase:'pair',uid:'private',token:'secret',deviceId:'serial'});
  const next=createRideDiagnostics({storage,version:'test',now:()=>2000});
  next.add('pedal-wait',{threshold:150});
  assert.deepEqual(JSON.parse(next.report()).events.map(e=>e.event),['bluetooth-picked','pedal-wait']);
  assert.doesNotMatch(next.report(),/private|secret|serial/);
  for(let i=0;i<80;i++)next.add('load',{elapsed:i});
  assert.equal(JSON.parse(data.get(DIAGNOSTIC_KEY)).length,48);
});
test('world selection goes straight to the chosen ride when a trainer is not yet attached',async()=>{
  const h=await readFile(new URL('../ride.html',import.meta.url),'utf8');
  const start=h.indexOf('function saveWorldMapChoice('), end=h.indexOf("document.addEventListener('click'",start);
  assert.ok(start>=0&&end>start,'actual world choice adapter exists');
  const {runInNewContext}=await import('node:vm');
  const path=({prepare,connected=false}={})=>{
    const seen=[],nodes={worldMapDialog:{close:()=>seen.push('close')},worldRaceDifficulty:{value:'around'},worldRaceEnabled:{checked:false}},routeCards=[];
    const vm={prepare, worldMapDirection:'forward',worldMapStartId:'coast-start',worldMapCircuitId:'',worldRaceEnabled:false,worldRaceDifficulty:'around',selectedRoute:'',
      worldMapUi:{WORLD_MAP_START_OPTIONS:[{id:'coast-start',label:'Coast start'}],WORLD_MAP_GRAPH:{}}, WORLD_CIRCUITS:[],
      selectedAtlasStandalone:'valley',document:{querySelector:()=>({value:'reverse'})},routeCards,
      $:id=>nodes[id]??(nodes[id]={}),localStorage:{setItem:(k,v)=>seen.push(k+':'+JSON.parse(v).direction)},
      worldTranslate:s=>s,startRideLabel:()=>'',showRouteDetails:()=>{},bike:{dev:connected?{gatt:{connected:true}}:null},
      loadSelectedRideBeforePairing:()=>seen.push('prepare')};
    runInNewContext(h.slice(start,end)+';saveWorldMapChoice(prepare===undefined?undefined:{prepare});',vm);
    assert.equal(vm.selectedRoute,'world');assert.equal(vm.selectedAtlasStandalone,null);
    return seen;
  };
  assert.deepEqual(path(),['vride-world-map-setup:reverse','close','prepare']);
  assert.deepEqual(path({prepare:false}),['vride-world-map-setup:reverse','close']);
  assert.deepEqual(path({connected:true}),['vride-world-map-setup:reverse','close']);
  assert.match(h,/if \(now - pedalStartAboveSince >= 2000\) startActivityNow\('pedal-threshold'\)/);
});

test('frame pacing captures sparse hitches even when the typical frame is near 60 FPS',async()=>{
 const {createFramePacingReport}=await import('../assets/ride-frame-pacing.js');
 const pacing=createFramePacingReport({windowMs:103});
 assert.equal(pacing.record({now:0,delta:200,at:0}),null);
 for(const t of [16,32,48,64]){assert.equal(pacing.record({now:t,delta:16,at:t}),null);pacing.endFrame(2,7,1);}
 pacing.snapshot(90,91);
 const metrics=pacing.record({now:110,delta:46,at:900});
 assert.equal(metrics.frameP50,16);
 assert.equal(metrics.frameP99,46);
 assert.equal(metrics.slowFrames25,1);
 assert.equal(metrics.slowFrames50,0);
 assert.equal(metrics.worstAtMeters,900);
 assert.equal(metrics.precedingRenderMs,7);
 assert.equal(metrics.slowCheckpointFrames,1);
 assert.equal(metrics.maxCheckpointMs,1);
 pacing.reset();
 assert.equal(pacing.record({now:1000,delta:890,at:900}),null);
});
test('a worst frame can occur independently of checkpoints',async()=>{
 const {createFramePacingReport}=await import('../assets/ride-frame-pacing.js');
 const pacing=createFramePacingReport({windowMs:150});
 pacing.record({now:0,delta:16,at:0});
 pacing.snapshot(8,9);
 pacing.record({now:16,delta:16,at:16});
 pacing.endFrame(8,12,4);
 const metrics=pacing.record({now:153,delta:137,at:70});
 assert.equal(metrics.slowCheckpointFrames,0);
 assert.equal(metrics.slowFrames50,1);
 assert.equal(metrics.precedingSceneMs,8);
});

test('QA-only renderer sample records the worst frame GPU allocations and actual draw call separately from LOD',async()=>{
 const {createFramePacingReport}=await import('../assets/ride-frame-pacing.js');const pacing=createFramePacingReport({windowMs:100});pacing.record({now:0,delta:16,at:0});pacing.record({now:16,delta:16,at:5});pacing.endFrame(2,225,1,{drawMs:220,lodMs:5,geometryDelta:8,textureDelta:1,programDelta:0,drawCalls:90,triangles:42000});const m=pacing.record({now:241,delta:225,at:7});assert.equal(m.precedingGpuCallMs,220);assert.equal(m.precedingLodMs,5);assert.equal(m.precedingGeometryDelta,8);assert.equal(m.precedingTextureDelta,1);assert.equal(m.precedingProgramDelta,0);assert.equal(m.precedingDrawCalls,90);assert.equal(m.precedingTriangles,42000);
});
