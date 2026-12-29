import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {createPolylineSampler} from '../assets/world-scenery.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createExpeditionJunctionTrajectory} from '../assets/expedition-junction-trajectory.mjs';
import {connectStreetFanLevels,pointOnStreetFan,createJunctionDeckClipper} from '../assets/world-junctions.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';

const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const ids=['coral-passage','emerald-canopy','fjord-frost'];
const edge=id=>graph.segments.find(s=>s.id===id);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const free=(node,first,direction='forward')=>createWorldRouteRuntime({
 graph:{...graph,startSegments:{...graph.startSegments,[node]:first}},startNodeId:node,direction
});
for(const id of ids){
 const access=edge(id+'-access'),fork=edge(id).from;
 for(const reverse of [false,true])test(id+' free access in '+(reverse?'reverse':'forward')+' direction',()=>{
  const runtime=free(access.from,access.id);
  runtime.advance(access.lengthMeters-70);
  const j=runtime.getState().junction;
  assert.equal(j.id,fork);
  assert.deepEqual(j.choices.map(c=>c.choiceId).sort(),[id+':forward',id+':reverse'].sort());
  assert.equal(!!runtime.selectNextBranch(id+':'+(reverse?'reverse':'forward'),fork),true);
  const station=access.lengthMeters;
  const before=runtime.sampleAt(station-.1),after=runtime.sampleAt(station+.1);
  assert.ok(dist(before,after)<.4,'position continuous at fork');
  assert.ok(runtime.sampleSurfaceAt(station).expeditionTurn,'smooth surface turn');
  runtime.advance(71);
  assert.equal(runtime.getState().segmentId,id);
  assert.equal(runtime.sampleSurfaceAt(station+50).direction,reverse?-1:1);
  runtime.advance(10000-61);
  const exit=runtime.getState().junction;
  assert.ok(exit.choices.some(c=>c.edgeId===access.id));
  assert.ok(runtime.selectNextBranch(access.id+':reverse',fork));
  runtime.advance(61);
  assert.equal(runtime.getState().segmentId,access.id);
 });
 test(id+' return access joins the world in both directions',()=>{
  const runtime=free(fork,access.id,'reverse');
  runtime.advance(access.lengthMeters-60);
  const j=runtime.getState().junction;
  assert.equal(j.id,access.from);
  assert.ok(j.choices.length>=3);
  assert.equal(new Set(j.choices.map(c=>c.choiceId)).size,j.choices.length);
  for(const choice of j.choices)assert.ok(choice.choiceId);
  assert.ok(runtime.selectNextBranch(j.choices[0].choiceId,j.id));
  const station=access.lengthMeters;
  assert.ok(dist(runtime.sampleAt(station-.1),runtime.sampleAt(station+.1))<.4);
  runtime.advance(61);
  assert.equal(runtime.getState().segmentId,j.choices[0].edgeId);
 });
 test(id+' has a curved physical access and closed selectable combinations',()=>{
  assert.equal(access.to,fork);
  assert.ok(Math.abs(routePolylineLength(access.mapPoints)-access.lengthMeters)<1);
  const combos=WORLD_CIRCUITS.filter(c=>c.category==='combined'&&c.edges.includes(id));
  assert.ok(combos.length>=5);
  for(const c of combos){const compiled=compileWorldCircuit(graph,c);assert.ok(compiled.closed);assert.ok(compiled.distanceMeters>10000);}
 });
}
test('turn trajectory joins both approach tangents smoothly',()=>{
 const leg=(start,end)=>({lengthMeters:100,samplePosition:t=>[start[0]+t*(end[0]-start[0]),start[1]+t*(end[1]-start[1])]});
 const a=leg([-100,0],[0,0]),b=leg([0,0],[0,100]);
 const turn=createExpeditionJunctionTrajectory(a,b,'fork');
 const p=turn.sample(-14),q=turn.sample(14);
 assert.ok(Math.abs(p.x+14)<1e-8&&Math.abs(p.z)<1e-8);
 assert.ok(Math.abs(q.x)<1e-8&&Math.abs(q.z-14)<1e-8);
 assert.ok(p.tx>.999&&q.tz>.999);
 for(let i=0;i<280;i++){const u=turn.sample(-14+i/10),v=turn.sample(-14+(i+1)/10);assert.ok(dist(u,v)<.2);}
});

test('each loop has a continuous heading at its access fork',()=>{
 for(const id of ids){
  const at=createPolylineSampler(edge(id).mapPoints),a=at(1-1/10000),b=at(0),c=at(1/10000);
  const u=[b[0]-a[0],b[1]-a[1]],v=[c[0]-b[0],c[1]-b[1]];
  const angle=Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v)))))*180/Math.PI;
  assert.ok(angle<2,id+' '+angle);
 }
});

test('expedition forks have shaped, owned pavement and no circular paving outside the arms',()=>{
 const copy={...graph,segments:graph.segments.map(s=>({...s}))};
 const cache=new WeakMap(),height=(profile,m)=>{if(!cache.has(profile))cache.set(profile,createElevationProfileSampler(profile));return cache.get(profile)(m);};
 const hubs=connectStreetFanLevels(copy,height);
 for(const id of ids){
  const hub=hubs.get(id+'-fork');assert.ok(hub?.shaped);
  assert.ok(pointOnStreetFan(hub,hub.x,hub.z));
  const inside=[hub.x,hub.y,hub.z],clipper=createJunctionDeckClipper(hub);
  const tiny=[inside,[hub.x+.1,hub.y,hub.z],[hub.x,hub.y,hub.z+.1]];
  assert.equal(clipper.clip(tiny).length,0);
  let outside=0;for(let i=0;i<36;i++){const a=i/36*2*Math.PI;if(!pointOnStreetFan(hub,hub.x+11*Math.cos(a),hub.z+11*Math.sin(a)))outside++;}
  assert.ok(outside>10,id);
 }
});

// Real pavement / axle sweep, not merely the analytic trajectory.  Test every
// approach and departure through each shaped three-way fork, both loop senses.
test('all 18 expedition fork choices retain both wheel contacts across three lanes',async()=>{
 const {createWorldRoadLayout,createWorldRideSurface}=await import('../assets/ride-surface.js');
 const {mergeStreetFanPavement}=await import('../assets/world-junctions.js');
 const copy=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
 const cache=new WeakMap(),height=(profile,m)=>{if(!cache.has(profile))cache.set(profile,createElevationProfileSampler(profile));return cache.get(profile)(m);};
 const hubs=connectStreetFanLevels(copy,height),layouts=new Map(),clippers=new Map();
 const forks=new Set(ids.map(id=>id+'-fork'));
 for(const segment of copy.segments)if(forks.has(segment.from)||forks.has(segment.to))layouts.set(segment.id,createWorldRoadLayout(segment,height));
 mergeStreetFanPavement(layouts,hubs,clippers);
 const surface=createWorldRideSurface(layouts,{clippers,aprons:hubs});
 let choices=0,samples=0;
 for(const node of forks){
  for(const incoming of copy.segments.filter(s=>s.from===node||s.to===node)){
   for(const direction of incoming.from===incoming.to?['forward','reverse']:[incoming.to===node?'forward':'reverse']){
    const start=direction==='forward'?incoming.from:incoming.to;
    const make=()=>createWorldRouteRuntime({graph:{...copy,startSegments:{...copy.startSegments,[start]:incoming.id}},startNodeId:start,direction});
    const probe=make();probe.advance(incoming.lengthMeters-40);
    for(const choice of probe.getState().junction.choices){
     const rt=make();rt.advance(incoming.lengthMeters-40);assert.ok(rt.selectNextBranch(choice.choiceId,node));choices++;
     for(let offset=-14;offset<=14;offset+=.25){
      const station=incoming.lengthMeters+offset,ref=rt.sampleSurfaceAt(station);
      for(const lane of [-1.85,0,1.85]){
       const msg=`${node}/${incoming.id}/${direction}/${choice.choiceId}/${offset}/${lane}`,p=surface.sample(ref,lane,{}),fit={};
       assert.ok(Number.isFinite(p?.y),msg+' surface');
       if(ref.expeditionTurn)assert.ok(p.expeditionTurn,msg+' no ribbon fallback');
       assert.ok(surface.fitBicycle(ref,lane,1,fit,m=>[rt.sampleSurfaceAt(Math.max(0,station-m)),rt.sampleSurfaceAt(station+m)]),msg+' axle contact');
       assert.equal(fit.laneUsed,lane,msg+' keeps lane');samples++;
      }
     }
     rt.advance(40.01);assert.equal(rt.getState().segmentId,choice.edgeId);
    }
   }
  }
 }
 assert.equal(choices,18);assert.equal(samples,6102);
});

test('all 32 paved world gate choices keep contact, with no abrupt trajectory discontinuity',async()=>{
 const {createWorldRoadLayout,createWorldRideSurface}=await import('../assets/ride-surface.js');
 const {mergeStreetFanPavement}=await import('../assets/world-junctions.js');
 const copy=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap();
 const height=(profile,m)=>{if(!cache.has(profile))cache.set(profile,createElevationProfileSampler(profile));return cache.get(profile)(m);};
 const hubs=connectStreetFanLevels(copy,height),layouts=new Map(),clippers=new Map(),gates=new Set(['coast-start','hill-summit']);
 for(const segment of copy.segments)if(segment.kind!=='sand'&&!segment.logicalOnly&&(gates.has(segment.from)||gates.has(segment.to)))layouts.set(segment.id,createWorldRoadLayout(segment,height));
 mergeStreetFanPavement(layouts,hubs,clippers);
 const surface=createWorldRideSurface(layouts,{clippers,aprons:hubs});
 let choices=0,samples=0;
 for(const node of gates)for(const incoming of copy.segments.filter(s=>layouts.has(s.id)&&(s.from===node||s.to===node))){
  for(const direction of incoming.from===incoming.to?['forward','reverse']:[incoming.to===node?'forward':'reverse']){
   const start=direction==='forward'?incoming.from:incoming.to;
   const make=()=>createWorldRouteRuntime({graph:{...copy,startSegments:{...copy.startSegments,[start]:incoming.id}},startNodeId:start,direction});
   const probe=make();if(probe.getState().segmentId!==incoming.id)continue;
   probe.advance(incoming.lengthMeters-40);
   for(const choice of probe.getState().junction.choices.filter(c=>layouts.has(c.edgeId))){
    const rt=make();rt.advance(incoming.lengthMeters-40);assert.ok(rt.selectNextBranch(choice.choiceId,node));choices++;
    for(let offset=-14;offset<=14;offset+=.25){
     const station=incoming.lengthMeters+offset,ref=rt.sampleSurfaceAt(station);
     for(const lane of [-1.85,0,1.85]){
      const msg=`${node}/${incoming.id}/${direction}/${choice.choiceId}/${offset}/${lane}`,p=surface.sample(ref,lane,{}),fit={};
      assert.ok(Number.isFinite(p?.y),msg+' surface');if(ref.expeditionTurn)assert.ok(p.expeditionTurn,msg+' no ribbon fallback');
      assert.ok(surface.fitBicycle(ref,lane,1,fit,m=>[rt.sampleSurfaceAt(Math.max(0,station-m)),rt.sampleSurfaceAt(station+m)]),msg+' axle contact');
      assert.equal(fit.laneUsed,lane,msg+' keeps lane');samples++;
     }
     if(ref.expeditionTurn){const u=rt.sampleAt(station-.05),v=rt.sampleAt(station+.05);assert.ok(dist(u,v)<.2,'no trajectory teleport '+choice.choiceId);}
    }
    // These three previously off-pavement turns must not be solved with a
    // near-pivot. Confirm minimum local radius on the actual curved path.
    const pair=new Set([incoming.id,choice.edgeId]);
    const coastFit=node==='coast-start'&&pair.has('coral-passage-access')&&(pair.has('coast-west')||pair.has('windy-canyon'));
    const hillFit=node==='hill-summit'&&pair.has('fjord-frost-access')&&(pair.has('greenfell-descent')||pair.has('greenfell-valley-link'));
    if(coastFit||hillFit){
     const range=coastFit?10.25:11;
     for(let offset=-range+.15;offset<=range-.15;offset+=.05){
      const st=incoming.lengthMeters+offset,a=rt.sampleAt(st-.025),b=rt.sampleAt(st),c=rt.sampleAt(st+.025);
      const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-b.x,vz=c.z-b.z;
      const theta=Math.abs(Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz));
      const radius=theta>1e-8?(Math.hypot(ux,uz)+Math.hypot(vx,vz))/(2*theta):Infinity;
      assert.ok(radius>=3,`${node}/${incoming.id}/${choice.choiceId}/${offset}: radius ${radius}`);
     }
    }
    rt.advance(40.01);assert.equal(rt.getState().segmentId,choice.edgeId);
   }
  }
 }
 assert.equal(choices,32);assert.equal(samples,10848);
});

test('Windy approach uses continuous physical yaw across its original curved panels',async()=>{
 const {createWorldRoadLayout,createWorldRideSurface}=await import('../assets/ride-surface.js');
 const {mergeStreetFanPavement}=await import('../assets/world-junctions.js');
 const copy=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap();
 const height=(profile,m)=>{if(!cache.has(profile))cache.set(profile,createElevationProfileSampler(profile));return cache.get(profile)(m);};
 const hubs=connectStreetFanLevels(copy,height),layouts=new Map(),clippers=new Map(),node='coast-start';
 for(const segment of copy.segments)if(segment.from===node||segment.to===node)layouts.set(segment.id,createWorldRoadLayout(segment,height,{junctionRanges:[[0,.003]]}));
 mergeStreetFanPavement(layouts,hubs,clippers);
 const windy=layouts.get('windy-canyon'),surface=createWorldRideSurface(layouts,{clippers,aprons:hubs});
 assert.equal(windy.segment.kind,'wind');assert.equal(windy.segment.lengthMeters,10000);assert.equal(windy.width,7);
 const fine=windy.chunks.flatMap(c=>c.runs).filter(r=>r.headingBlendEnd);
 assert.ok(fine.length>0&&fine.every(r=>r.to*windy.mapLength<=60+1e-6));
 assert.ok(fine.reduce((n,r)=>n+r.steps,0)<=242,'bounded local mesh row count');
 for(const direction of [1,-1]){
  let last;
  for(let m=10.4;m<=60;m+=.05){
   const ref={id:'windy-canyon',direction,ratio:m/10000,laneFactor:1},p=surface.sample(ref,0,{}),fit={};
   assert.ok(Number.isFinite(p?.y));assert.ok(surface.fitBicycle(ref,0,1,fit),'wheel contact at '+m);
   if(last){
    const angle=Math.abs(Math.atan2(last.tx*p.tz-last.tz*p.tx,last.tx*p.tx+last.tz*p.tz));
    const radius=angle>1e-8?Math.hypot(last.x-p.x,last.z-p.z)/angle:Infinity;
    assert.ok(angle<Math.PI/180,'yaw discontinuity at '+m);
    assert.ok(radius>=3,'physical yaw radius at '+m+': '+radius);
   }
   last=p;
  }
 }
 for(const incomingId of ['windy-canyon','coral-passage-access']){
  const incoming=copy.segments.find(s=>s.id===incomingId),outgoing=incomingId==='windy-canyon'?'coral-passage-access':'windy-canyon';
  const rt=createWorldRouteRuntime({graph:{...copy,startSegments:{...copy.startSegments,[incoming.to]:incoming.id}},startNodeId:incoming.to,direction:'reverse'});
  rt.advance(incoming.lengthMeters-70);const choice=rt.getState().junction.choices.find(c=>c.edgeId===outgoing);assert.ok(rt.selectNextBranch(choice.choiceId,node));
  let last;
  for(let off=-60;off<=60;off+=.05){
   const d=incoming.lengthMeters+off,ref=rt.sampleSurfaceAt(d),p=surface.sample(ref,0,{}),fit={};
   assert.ok(Number.isFinite(p?.y));assert.ok(surface.fitBicycle(ref,0,1,fit,m=>[rt.sampleSurfaceAt(d-m),rt.sampleSurfaceAt(d+m)]),'wheel contact across gate '+off);
   if(last){const angle=Math.abs(Math.atan2(last.tx*p.tz-last.tz*p.tx,last.tx*p.tx+last.tz*p.tz));assert.ok(angle<Math.PI/90,'yaw discontinuity at gate '+off);assert.ok(dist(last,p)<.15,'position discontinuity at gate '+off);}
   last=p;
  }
 }
});
