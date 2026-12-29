import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {WORLD_MAP_GRAPH,VENTOUX_WORLD_CIRCUITS,VENTOUX_WORLD_TRIALS,selectWorldExpeditionGraph} from '../../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../../assets/world-route-geometry.js';
import {createWorldRouteRuntime} from '../../assets/world-route-runtime.js';
import {compileWorldCircuit} from '../../assets/world-circuits.js';
import {compileWorldTimeTrial,withWorldMountainSlice} from '../../assets/world-time-trials.js';
import {worldLibraryRoutes,filterLibraryRoutes,routeCollectionRows} from '../../assets/route-library-data.mjs';
import {summarizeWorldCircuit} from '../../assets/world-route-comparison.js';
import {rideSpeedStep} from '../../assets/cycling-physics.js';

const definitions=[...VENTOUX_WORLD_CIRCUITS,...VENTOUX_WORLD_TRIALS];
const rows=[
  ...worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:VENTOUX_WORLD_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit}),
  ...worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:VENTOUX_WORLD_TRIALS,compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit})
];
assert.equal(rows.length,definitions.length);
assert.equal(filterLibraryRoutes(rows,{collection:'mont-ventoux',country:'FR'}).length,definitions.length);
assert.ok(routeCollectionRows(rows).some(c=>c.id==='mont-ventoux'&&c.startableCount===definitions.length));
for(const side of ['Bédoin','Malaucène','Sault']){
  const found=filterLibraryRoutes(rows,{collection:'mont-ventoux',q:side});
  assert.ok(found.some(r=>r.type==='climb'&&r.climbs.length===1&&r.climbs[0].category==='HC'),side);
  for(let n=1;n<=3;n++){
    assert.ok(found.some(r=>r.type==='climb'&&r.name.includes('deel '+n+'/3')&&r.climbs.length===1),side+' '+n);
    assert.ok(found.some(r=>r.type==='descent'&&r.name.includes('deel '+n+'/3')),side+' afdaling '+n);
  }
}
const geometry=buildWorldRouteGeometry(selectWorldExpeditionGraph(WORLD_MAP_GRAPH,new Set()));
const names=['bos','reliëf','kalksteen','open land','erfgoed','bebouwing'];
const rounded=(x,n=1)=>Number(x.toFixed(n));
const spatial=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const speedOn=gradePercent=>rideSpeedStep({speed:5,power:200,gradePercent,mass:83,rollingResistance:.004,dt:.05,moving:true});
assert.ok(speedOn(8)<speedOn(0)&&speedOn(0)<speedOn(-8),'Ondertekende helling in de weerstand');
const reports=[];
for(const route of definitions){
  const finite=VENTOUX_WORLD_TRIALS.includes(route);
  const plan=finite?compileWorldTimeTrial(geometry,route):compileWorldCircuit(geometry,route);
  const graph=withWorldMountainSlice(geometry,route),segments=new Map(graph.segments.map(e=>[e.id,e]));
  const engine=createWorldRouteRuntime({graph,startNodeId:route.start,itinerary:plan.legs,finite});
  const landscape=Object.fromEntries(names.map(n=>[n,{distanceMeters:0,ascentMeters:0,descentMeters:0}]));
  const sections=rows.find(r=>r.id===route.id).landscapeLegs;
  let distance=0,ascent=0,descent=0,minGrade=Infinity,maxGrade=-Infinity,maxNativeError=0,maxJoin=0,samples=0;
  let previous=engine.getState().position;
  const step=25;
  while(distance<plan.distanceMeters-1e-6){
    const delta=Math.min(step,plan.distanceMeters-distance);
    const state=engine.advance(delta).state,p=state.position;
    assert.ok([p.x,p.y,p.z,p.elevationMeters].every(Number.isFinite),route.id);
    const rise=p.elevationMeters-previous.elevationMeters;
    ascent+=Math.max(0,rise);descent+=Math.max(0,-rise);
    const grade=p.nativeGradePercent??100*rise/delta;
    assert.ok(Number.isFinite(grade),route.id);
    minGrade=Math.min(minGrade,grade);maxGrade=Math.max(maxGrade,grade);
    const speed=rideSpeedStep({speed:5,power:200,gradePercent:grade,mass:83,rollingResistance:.004,dt:.05,moving:true});
    assert.ok(Number.isFinite(speed)&&speed>=0,route.id);
    const surface=engine.sampleSurfaceAt(distance+delta);
    assert.ok(surface.id&&Number.isFinite(surface.ratio)&&surface.ratio>=-1e-8&&surface.ratio<=1+1e-8,route.id+' wegdek');
    const segment=segments.get(p.segmentId);
    if(segment?.nativePoseAt){
      const reversed=state.fromNodeId===segment.to;
      const d=reversed?segment.lengthMeters-p.segmentProgressMeters:p.segmentProgressMeters;
      const pose=segment.nativePoseAt(d);
      maxNativeError=Math.max(maxNativeError,spatial(p,pose));
      assert.ok(Math.abs((p.nativeGradePercent??0)-segment.nativeGradeAt(d)*(reversed?-1:1))<.0001,route.id);
    }
    previous=p;distance+=delta;samples++;
  }
  assert.equal(engine.getState().finished,finite,route.id);
  assert.ok(maxNativeError<.02,route.id+' native pose');
  // Sample just either side of every join, including the loop closure.
  let station=0;
  for(const leg of plan.legs.slice(0,-1)){
    station+=segments.get(leg.edgeId).lengthMeters;
    maxJoin=Math.max(maxJoin,spatial(engine.sampleAt(Math.max(0,station-.01)),engine.sampleAt(station+.01)));
  }
  if(!finite)maxJoin=Math.max(maxJoin,spatial(engine.sampleAt(plan.distanceMeters-.01),engine.sampleAt(.01)));
  assert.ok(maxJoin<.1,route.id+' aansluiting '+maxJoin);
  // Landscape masks may overlap. Allocate sample intervals to the mapped
  // section in proportion to overlap, using the same index shown by the picker.
  station=0;
  for(const section of sections){
    const end=station+section.lengthMeters;
    const a=engine.sampleAt(station).elevationMeters,b=engine.sampleAt(Math.min(end,plan.distanceMeters)).elevationMeters;
    for(let i=0;i<names.length;i++)if(section.features.includes(['forest','hills','alpine','fields','heritage','built'][i])){
      const item=landscape[names[i]];
      item.distanceMeters+=section.lengthMeters;
      item.ascentMeters+=Math.max(0,b-a);item.descentMeters+=Math.max(0,a-b);
    }
    station=end;
  }
  assert.ok(Math.abs(station-plan.distanceMeters)<.2,route.id+' landschapsdekking');
  reports.push({id:route.id,name:route.name,distanceMeters:rounded(plan.distanceMeters),ascentMeters:rounded(ascent),
    descentMeters:rounded(descent),minGradePercent:rounded(minGrade),maxGradePercent:rounded(maxGrade),
    maxJoinStepMeters:rounded(maxJoin,3),maxNativePoseErrorMeters:rounded(maxNativeError,4),samples,
    landscapes:Object.fromEntries(Object.entries(landscape).filter(([,v])=>v.distanceMeters>0)
      .map(([k,v])=>[k,Object.fromEntries(Object.entries(v).map(([field,value])=>[field,rounded(value)]))]))});
}
const report={schema:'vride.ventoux.ride-audit.v1',stepMeters:25,
  method:'Shared world route engine, measured IGN road profiles. Landscape masks overlap; elevation totals per mask use section endpoint differences. No hardware trainer or visual score measured.',
  routes:reports};
if(process.argv.includes('--write'))writeFileSync(new URL('../../docs/ventoux-ride-audit.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({routes:reports.length,samples:reports.reduce((n,r)=>n+r.samples,0),
  maxJoinStepMeters:Math.max(...reports.map(r=>r.maxJoinStepMeters)),
  maxNativePoseErrorMeters:Math.max(...reports.map(r=>r.maxNativePoseErrorMeters))},null,2));
