// CPU source survey. No WebGL, scene mutation, course changes or generated flats.
// The terrain is the authored Herriot surface on the renderer's triangle lattice.
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {compileWorldTimeTrial} from '../assets/world-time-trials.js';
import {HERRIOT_TIME_TRIALS} from '../assets/james-herriot-itineraries.mjs';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex,fitRoadbed} from '../assets/world-roadbed.js';
import {buildRoadGroundFitSamples,fitRouteGround,terrainHeightAt} from '../assets/world-mountain-terrain.js';
import {graphicsProfile} from '../assets/graphics-settings.js';
import {HERRIOT_BOUNDS,herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {HERRIOT_PADS,shapeHerriotPadHeight,herriotPadClearance} from '../assets/james-herriot-pads.mjs';
import {HERRIOT_SECONDARY_PILOT} from '../assets/james-herriot-secondary-plan.mjs';
import {herriotCrossingFrames,herriotTerrainRegions,herriotWaterProtection,shapeBeckHeight} from '../assets/james-herriot-water.mjs';
import {ObjectIndex,localPoint} from '../assets/landscape-objects/placement-engine.mjs';
import {placementApronClearance} from '../assets/landscape-objects/placement-context.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {periodRaceManifestURL} from '../assets/landscape-objects/herriot/period-race.mjs';
import {planHerriotDalesClassicPeriod,DALES_CLASSIC_PERIOD_TRIAL} from '../assets/landscape-objects/herriot/period-race-placement.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const open=p=>['yard','surface'].includes(p.role);
const inside=(p,x,z,inset=0)=>{
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw),dx=x-p.x,dz=z-p.z;
  return Math.abs(c*dx-s*dz)<=p.width/2-inset&&Math.abs(s*dx+c*dz)<=p.depth/2-inset;
};
const lineDistance=(x,z,a,b)=>{
  const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
  return Math.hypot(x-a.x-t*dx,z-a.z-t*dz);
};

// Each graphics profile has a different coarse lattice. Reproduce the local
// source vertices, route fit, roadbed fit and Herriot fine triangles. The
// surrounding non-Herriot world is intentionally not reconstructed.
export function createDalesSourceSurvey({detail=60,sceneQuality=1}={}){
  const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const trial=compileWorldTimeTrial(graph,HERRIOT_TIME_TRIALS.find(t=>t.id===DALES_CLASSIC_PERIOD_TRIAL));
  const runtime=createWorldRouteRuntime({graph,startNodeId:trial.start,itinerary:trial.legs,finite:true});
  const byId=new Map(graph.segments.map(e=>[e.id,e])),profiles=new Map();
  const samples=makeRoadSamples(graph.segments.filter(e=>!e.mountainCatalogueManaged),(p,m)=>{
    if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));
    return profiles.get(p)(m);
  });
  const roads=makeRoadIndex(samples),crossings=herriotCrossingFrames(samples);
  const extent=samples.reduce((n,p)=>Math.max(n,Math.abs(p.x),Math.abs(p.z)),0);
  const size=Math.max(16000,Math.ceil((extent+2000)*2/2000)*2000);
  const gridSize=Math.round(Math.min(900,Math.round(760+clamp(sceneQuality,.45,1)*100))*graphicsProfile(detail).terrainDensity);
  const step=size/gridSize,x0=-size/2,grid={x0,z0:x0,step,nx:gridSize,nz:gridSize};
  const heights=new Float32Array((gridSize+1)**2),bounds=HERRIOT_BOUNDS;
  for(let j=0;j<=gridSize;j++)for(let i=0;i<=gridSize;i++){
    const x=x0+i*step,z=x0+j*step;
    if(x>=bounds.minX-1200&&x<=bounds.maxX+1200&&z>=bounds.minZ-1200&&z<=bounds.maxZ+1200)
      heights[j*(gridSize+1)+i]=herriotRelief(x,z);
  }
  const active=new Set(trial.legs.map(l=>l.edgeId)),sections=new Map(),spacing=Math.max(48,step*.5);
  for(const p of samples)if(active.has(p.segmentId)){
    const key=p.segmentId+':'+Math.floor(p.segmentProgressMeters/spacing);
    if(!sections.has(key))sections.set(key,p);
  }
  fitRouteGround({heights,gridSize,worldSize:size,samples:buildRoadGroundFitSamples([...sections.values()]),passes:12});
  const localSamples=samples.filter(p=>p.x>=bounds.minX-800&&p.x<=bounds.maxX+800&&
    p.z>=bounds.minZ-800&&p.z<=bounds.maxZ+800);
  fitRoadbed({heights,gridSize,worldSize:size,samples:localSamples});
  const regions=herriotTerrainRegions(crossings,HERRIOT_PADS,grid),vertexCache=new Map();
  const coarse=(x,z)=>terrainHeightAt(heights,gridSize,size,x,z);
  const roadHeightAt=(x,z,h)=>shapeHerriotRoadHeight(x,z,h,roads.nearest,samples);
  const ground=(x,z)=>{
    const inset=420+2*step;
    if(![x,z].every(Number.isFinite)||x<bounds.minX+inset||x>bounds.maxX-inset||
       z<bounds.minZ+inset||z>bounds.maxZ-inset)return NaN;
    const region=regions.find(r=>x>=x0+r.i0*step&&x<=x0+r.i1*step&&z>=x0+r.j0*step&&z<=x0+r.j1*step);
    if(!region)return coarse(x,z);
    const urban=region.pads.some(p=>['darrowby','askrigg','reeth','buttertubs-community'].includes(p.group)&&p.role);
    const farm=region.pads.some(p=>['wensley-farm','upper-manor','market-farmyard'].includes(p.group)&&p.role==='building');
    const sub=urban?Math.max(32,Math.ceil(step/1.35)):farm?Math.max(32,Math.ceil(step/2)):32;
    const delta=step/sub,ox=x0+region.i0*step,oz=x0+region.j0*step;
    // The production short-bridge micro-mesh has a separate refinement.
    // Fail closed here rather than approximate it with its parent triangles.
    if(delta>.5&&region.frames.some(f=>f.deckLengthMeters<=8&&Math.hypot(x-f.x,z-f.z)<20))return NaN;
    const cols=(region.i1-region.i0)*sub,rows=(region.j1-region.j0)*sub;
    const fx=clamp((x-ox)/delta,0,cols),fz=clamp((z-oz)/delta,0,rows);
    const i=Math.min(cols-1,Math.floor(fx)),j=Math.min(rows-1,Math.floor(fz)),u=fx-i,v=fz-j;
    function vertex(a,b){
      const key=regions.indexOf(region)+':'+a+':'+b;
      if(vertexCache.has(key))return vertexCache.get(key);
      const xx=ox+a*delta,zz=oz+b*delta;
      let h=shapeHerriotPadHeight(xx,zz,coarse(xx,zz),region.pads);
      for(const f of region.frames)h=shapeBeckHeight(f,xx,zz,h);
      const cut=roadHeightAt(xx,zz,h);
      h=Math.fround(h+(cut-h)*smooth(0,8,Math.min(a,b,cols-a,rows-b)*delta));
      vertexCache.set(key,h);return h;
    }
    const a=vertex(i,j),b=vertex(i,j+1),c=vertex(i+1,j+1),d=vertex(i+1,j);
    return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
  };
  const halfWidth=p=>(p.roadWidthMeters??(p.kind==='trail'?2.3:p.kind==='track'?9:7))/2;
  const nearestRoad=(x,z)=>{
    const n=roads.nearest(x,z,80);if(!n)return {distance:80,edge:null};
    let distance=Infinity,edge=null;
    const radius=n.d+8;
    for(const i of roads.queryRect(x-radius,z-radius,x+radius,z+radius)){
      const a=samples[i],b=samples[i+1];if(a.segmentId!==b.segmentId)continue;
      const d=lineDistance(x,z,a,b)-halfWidth(a);
      if(d<distance){distance=d;edge=a.segmentId;}
    }
    return {distance:Math.max(0,distance),edge};
  };
  // Junction discs conservatively include every connected graph node.
  const degree=new Map();
  for(const e of graph.segments)for(const id of [e.from,e.to])degree.set(id,(degree.get(id)??0)+1);
  const aprons=graph.nodes.filter(n=>(degree.get(n.id)??0)>1).map(n=>({x:n.x,z:n.y,radius:5.5}));
  const roadDistance=(x,z)=>placementApronClearance(x,z,aprons,nearestRoad(x,z).distance);
  const closedPads=HERRIOT_PADS.filter(p=>!open(p)),openPads=HERRIOT_PADS.filter(open);
  const ownerAt=(x,z)=>{
    const pad=HERRIOT_PADS.find(p=>inside(p,x,z));
    if(pad)return 'pad:'+pad.anchor;
    if(x<bounds.minX+420||x>bounds.maxX-420||z<bounds.minZ+420||z>bounds.maxZ-420)return null;
    return 'terrain:herriot';
  };
  const protectedAt=(x,z)=>{
    if(herriotPadClearance(x,z,0,closedPads))return true;
    // Even an open yard cannot cover its entrance or a through-lane.
    return openPads.some(p=>p.access&&lineDistance(x,z,p,p.access)<3);
  };
  const water=(x,z)=>herriotWaterProtection(crossings,x,z,1)>.03;
  const privatePremisesAt=(x,z)=>openPads.some(p=>p.role==='yard'&&inside(p,x,z,1));
  const manifest=JSON.parse(readFileSync(periodRaceManifestURL,'utf8'));
  const index=new ObjectIndex();
  const env={manifest,index,ground,roadDistance,water,protectedAt,ownerAt,privatePremisesAt,
    // The source-owner reservations below cover authored Herriot solids.
    // Native scene probes for other owners are required before activation.
    obstacleAt:(x,z)=>protectedAt(x,z)};
  const physical=samples.filter(p=>p.segmentId.startsWith('herriot-'));
  const sites=herriotPlacementSites(physical,crossings,manifest);
  const landscape=planHerriotLandscape(sites,physical,manifest,env);
  const frameAt=s=>{
    const p=runtime.sampleAt(s),a=runtime.sampleAt(Math.max(0,s-.1)),b=runtime.sampleAt(Math.min(trial.distanceMeters,s+.1));
    const dx=b.x-a.x,dz=b.z-a.z,e=byId.get(p.segmentId);
    return e&&Math.hypot(dx,dz)>1e-8?{...p,yaw:Math.atan2(-dx,-dz),halfWidth:(e.roadWidthMeters??6.5)/2}:null;
  };
  return {trial,frameAt,env,nearestRoad,openPads,landscape,grid:{size,gridSize,step,detail,sceneQuality},runtime,
    sourceMesh:{coarseHeightAt:coarse,roadHeightAt,crossings,pads:HERRIOT_PADS}};
}

// Report metrics at the full physical footprint even when the planner rejects
// at its first guard. A slope is the fitted footprint plane in percent.
export function inspectDalesCandidate(survey,c){
  const {env,nearestRoad}=survey,{x,z,yaw,spec}=c;
  const f={x,z,yaw},h=(u,v)=>env.ground(u,v);
  let low=Infinity,high=-Infinity,road=Infinity,protectedSamples=0,wetSamples=0,owners=new Set();
  const nx=Math.max(2,Math.ceil(spec.width/.5)),nz=Math.max(2,Math.ceil(spec.depth/.5));
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
    const p=localPoint(f,(i/nx-.5)*spec.width,(j/nz-.5)*spec.depth),y=h(p.x,p.z);
    low=Math.min(low,y);high=Math.max(high,y);road=Math.min(road,env.roadDistance(p.x,p.z));
    if(env.protectedAt(p.x,p.z))protectedSamples++;
    if(env.water(p.x,p.z))wetSamples++;
    owners.add(env.ownerAt(p.x,p.z)??'unknown');
  }
  const corners=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([u,v])=>{
    const p=localPoint(f,u*spec.width/2,v*spec.depth/2);return h(p.x,p.z);
  });
  const [a,b,d,e]=corners,gx=(b+e-a-d)/(2*spec.width),gz=(d+e-a-b)/(2*spec.depth);
  const groundM=h(x,z);
  return {...c,groundM,gradePct:100*Math.hypot(gx,gz),reliefM:high-low,
    maxContactDifferenceM:Math.max(high-groundM,groundM-low),minRoadClearanceM:road,
    nearestEdge:nearestRoad(x,z).edge,owners:[...owners].sort(),protectedSamples,wetSamples,
    indexConflict:!!env.index.conflict({...f,...spec},.2)};
}

// Named source sites are surveyed independently of event placement. The
// nearest occurrence is found on the full compiled course, including repeats.
// A nearby field wall is a reference only and never grants private access.
export function inspectNamedDalesSites(survey){
  const {trial,runtime,env}=survey,points=[];
  for(let s=0;s<trial.distanceMeters;s+=2)points.push({...runtime.sampleAt(s),s});
  points.push({...runtime.sampleAt(trial.distanceMeters),s:trial.distanceMeters});
  function project(x,z){
    let best={d:Infinity,s:0};
    for(let i=0;i<points.length-1;i++){
      const a=points[i],b=points[i+1],dx=b.x-a.x,dz=b.z-a.z;
      const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
      const d=Math.hypot(x-a.x-t*dx,z-a.z-t*dz);
      if(d<best.d)best={d,s:a.s+t*(b.s-a.s)};
    }
    let lo=Math.max(0,best.s-3),hi=Math.min(trial.distanceMeters,best.s+3);
    const distance=s=>{const p=runtime.sampleAt(s);return Math.hypot(x-p.x,z-p.z);};
    for(let i=0;i<32;i++){const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;if(distance(a)<distance(b))hi=b;else lo=a;}
    const s=(lo+hi)/2;return {station:s,offsetM:distance(s),fromStartM:s,toFinishM:trial.distanceMeters-s};
  }
  const named=HERRIOT_PADS.filter(p=>open(p)||
    ['reeth-west-store','reeth-east-workshop','swale-farm','buttertubs-community-store'].includes(p.anchor))
    .map(p=>({...p,sourceType:open(p)?p.role:'building-reference'}));
  for(const p of HERRIOT_SECONDARY_PILOT.filter(p=>['reeth-west-field-wall','reeth-east-yard-wall'].includes(p.anchor)))
    named.push({...p,width:p.length,depth:1,sourceType:'wall-reference'});
  const spec={width:2.28,depth:1.45,height:2.13};
  return named.map(p=>{
    let best=null,rank=Infinity;
    const direct=open(p),limitX=direct?Math.max(0,p.width/2-spec.width/2):p.width/2+7;
    const limitZ=direct?Math.max(0,p.depth/2-spec.depth/2):p.depth/2+7;
    for(let u=-limitX;u<=limitX+1e-6;u+=.5)for(let v=-limitZ;v<=limitZ+1e-6;v+=.5){
      const pos=localPoint(p,u,v),x=pos.x,z=pos.z;
      if(direct&&env.ownerAt(x,z)!=='pad:'+p.anchor)continue;
      // Cheap rejection before full footprint and index probes.
      if(env.protectedAt(x,z)||env.water(x,z)||env.roadDistance(x,z)<1.5||!Number.isFinite(env.ground(x,z)))continue;
      const c=inspectDalesCandidate(survey,{x,z,yaw:p.yaw,spec});
      const valid=c.owners.length===1&&(!direct||c.owners[0]==='pad:'+p.anchor)&&
        !c.protectedSamples&&!c.wetSamples&&!c.indexConflict&&c.minRoadClearanceM>=1.5&&
        c.gradePct<=3&&c.maxContactDifferenceM<=.045;
      const score=(valid?0:10000)+Math.max(0,c.gradePct-3)*20+
        Math.max(0,c.maxContactDifferenceM-.045)*100+Math.hypot(u,v)*.01;
      if(score<rank){rank=score;best={...c,valid,privatePremises:env.privatePremisesAt(x,z)};}
    }
    if(!best)return {anchor:p.anchor,sourceType:p.sourceType,status:'no clear footprint',reference:project(p.x,p.z)};
    const {x,z,yaw,groundM,gradePct,reliefM,maxContactDifferenceM,minRoadClearanceM,nearestEdge,
      owners,protectedSamples,wetSamples,indexConflict,valid,privatePremises}=best;
    return {anchor:p.anchor,sourceType:p.sourceType,x,z,yaw,groundM,gradePct,reliefM,maxContactDifferenceM,
      minRoadClearanceM,nearestEdge,owners,protectedSamples,wetSamples,indexConflict,valid,privatePremises,
      ...project(x,z),distanceToStartM:Math.hypot(x-points[0].x,z-points[0].z),
      distanceToFinishM:Math.hypot(x-points.at(-1).x,z-points.at(-1).z),
      status:'reference only; no event or club-use approval'};
  });
}

export function runDalesSourceAudit(options={}){
  const survey=createDalesSourceSurvey(options),attempts=[];
  const result=planHerriotDalesClassicPeriod({...survey,eventApproved:true,onCandidate:c=>{
    // The index is mutated only after this callback, so conflicts reflect the attempt.
    attempts.push(inspectDalesCandidate(survey,c));
  }});
  return {survey,result,attempts};
}

function report(options={}){
  const {survey,result,attempts}=runDalesSourceAudit(options);
  const summarize=c=>({event:c.event,role:c.role,side:c.side,station:c.station,
    distanceFromLineM:Math.abs(c.station-(c.event==='start'?0:survey.trial.distanceMeters)),
    x:c.x,z:c.z,yaw:c.yaw,spec:c.spec,groundM:c.groundM,sourceOwner:c.sourceOwner,
    gradePct:c.gradePct,reliefM:c.reliefM,maxContactDifferenceM:c.maxContactDifferenceM,
    minRoadClearanceM:c.minRoadClearanceM,nearestEdge:c.nearestEdge,
    owners:c.owners,protectedSamples:c.protectedSamples,wetSamples:c.wetSamples,indexConflict:c.indexConflict,
    ok:c.ok,reason:c.reason});
  if(process.argv.includes('--all'))return attempts.map(summarize);
  else{
    const best=new Map();
    for(const c of attempts){
      const k=[c.event,c.role,c.side].join('|'),old=best.get(k);
      if(!old||c.ok&&!old.ok||c.ok===old.ok&&c.gradePct<old.gradePct)best.set(k,c);
    }
    return {trial:survey.trial.id,recordKey:survey.trial.recordKey,
      distanceMeters:survey.trial.distanceMeters,grid:survey.grid,
      sourceLandscapeItems:survey.landscape.items.length,attempts:attempts.length,
      items:result.items,decisions:result.decisions,bestByRoleSide:[...best.values()].map(summarize),
      approved:attempts.filter(c=>c.ok).map(summarize),namedSites:inspectNamedDalesSites(survey)};
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const arg=(name,fallback)=>Number(process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=')[1]??fallback);
  const options={detail:arg('detail',60),sceneQuality:arg('quality',1)};
  if(process.argv.includes('--profiles')){
    const profiles=[{detail:0,sceneQuality:.45},{detail:35,sceneQuality:.5},{detail:60,sceneQuality:1},{detail:100,sceneQuality:1}];
    console.log(JSON.stringify({basis:'GitHub main d5d2d119 (.07), source reconstruction; native scene gate pending',
      profiles:profiles.map(report)},null,2));
  }else if(process.argv.includes('--all')){
    for(const c of report(options))console.log(JSON.stringify(c));
  }else console.log(JSON.stringify(report(options),null,2));
}
