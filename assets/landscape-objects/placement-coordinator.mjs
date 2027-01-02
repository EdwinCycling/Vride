import {ObjectIndex,stableHash,placementIdentity} from './placement-engine.mjs';
import {createScenePlacementProbe} from './scene-placement-probe.mjs?v=6';
import {planRacePlacementSteps} from './race-placement-planner.mjs?v=4';
import {VillagePlacement} from './village-placement.mjs';
import {RouteLifePlacement} from './route-life-placement.mjs';
import {sourceSampler,physicalSight,villageCandidates,lifeCandidates} from './placement-context.mjs';
import {planPlacedWildlife} from './placement-wildlife.mjs';

import {herriotPlacementSites,planHerriotLandscape,herriotPlanSignature} from './herriot-placement.mjs';

import {herriotFleetMossSites} from './herriot-fleet-moss-sites.mjs';
import {herriotFieldSites} from './herriot-field-sites.mjs';
import {herriotCrossFieldSites} from './herriot-cross-field-sites.mjs';
import {herriotPastureBoundarySites,herriotWensleyEnclosureSites} from './herriot-pasture-boundary-sites.mjs';
import {planHerriotPrivateRoads} from './herriot-private-roads.mjs';
import {HERRIOT_PADS} from '../james-herriot-pads.mjs';
import {planFlandersSigns} from './flanders-signs.mjs';
import {planStrade2021Supporters} from '../strade-bianche-2021.mjs';
const SCHEMA='placement-v2';
function reserveBlocks(index,blocks) {
  for(const b of blocks||[]){
    const width=b.width??b.w??(b.radius?2*b.radius:0),depth=b.depth??b.d??(b.radius?2*b.radius:0);
    if([b.x,b.z,width,depth,b.yaw??0].every(Number.isFinite)&&width>0&&depth>0)
      index.reserve({x:b.x,z:b.z,width,depth,yaw:b.yaw??0,kind:'existing'});
  }
}
function eventGroups(events,frameAt) {
  const groups=new Map();
  for(const e of events){
    const f=frameAt(e.station);if(!f)continue;
    const key=[e.kind,e.id,Math.round(f.x*2),Math.round(f.z*2)].join(':');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(e);
  }
  return [...groups.values()];
}
export function createPlacementPlan(config){const it=createPlacementPlanSteps(config);for(let n=it.next();;n=it.next())if(n.done)return n.value;}
export async function createCooperativePlacementPlan(config,{cancelled=()=>false,sliceMs=7,onSlice=()=>{}}={}){const it=createPlacementPlanSteps(config);let start=performance.now();for(let n=it.next();;n=it.next()){if(cancelled()){it.return();return null;}if(n.done)return n.value;if(performance.now()-start>=sliceMs){onSlice(performance.now()-start);await new Promise(r=>setTimeout(r,0));start=performance.now();if(cancelled()){it.return();return null;}}}}
export function* createPlacementPlanSteps({routeId,direction='forward',variant='',version='',scene,T,exclude=[],
  frameAt,events=[],samples=[],anchors=[],forest=[],habitats=[],land=[],speciesForSegment,blocks=[],ground,roadDistance,water=()=>false,
  season='summer',storage=null,protectedAt=()=>false,planKey='',repeatLength=0,countryCodes=[],herriotSamples=[],herriotFrames=[],herriotManifest=null,privateMouth=null,roadSurfaceY=null,flandersEdges=[]}) {
  const herriotSites=herriotPlacementSites(herriotSamples,herriotFrames,herriotManifest);
  const fleetMossSites=herriotFleetMossSites(herriotSamples,herriotManifest);
  const fieldSites=herriotFieldSites(herriotSamples,herriotManifest);
  const crossFieldSites=herriotCrossFieldSites(herriotSamples,herriotManifest);
  const pastureSites=herriotPastureBoundarySites(herriotSamples,herriotManifest);
  const enclosure=herriotWensleyEnclosureSites(herriotSamples,herriotManifest);
  const signature=stableHash(JSON.stringify([SCHEMA,version,routeId,direction,variant,season,planKey,repeatLength,countryCodes,events,flandersEdges.map(e=>[e.id,e.sourceFrom,e.sourceTo]),
    anchors.map(a=>[a.segment,a.station,a.x,a.z,a.place]),land,forest.length,habitats.length,blocks.length,herriotPlanSignature([...herriotSites,...fleetMossSites,...fieldSites,...crossFieldSites,...pastureSites]),privateMouth,...(pastureSites.length?[pastureSites.map(s=>s.path)]:[]),...(enclosure.walls.length?[enclosure.walls.map(s=>s.path),enclosure.sheep.map(s=>s.alternatives)]:[])])).toString(16);
  const key=[SCHEMA,version,routeId,direction,variant,season].join('|');
  try{
    const cached=JSON.parse(storage?.getItem(key)||'null');
    if(cached?.signature===signature&&Array.isArray(cached.items)&&Array.isArray(cached.decisions))
      return {...cached,cacheHit:true};
  }catch{}
  // The scene and source itinerary are fixed for the duration of this synchronous
  // plan. Cache exact coordinates, never rounded, and never cache mutable occupancy
  // or context-specific table exclusions. A bounded cache avoids long-route growth.
  const probeStats={};
  const memo=(name,fn)=>{
    const cache=new Map(),stats=probeStats[name]={hits:0,misses:0};
    return (...args)=>{
      const key=args.join('|');if(cache.has(key)){stats.hits++;return cache.get(key);}
      stats.misses++;const value=fn(...args);if(cache.size>=24000)cache.clear();cache.set(key,value);return value;
    };
  };
  frameAt=memo('frame',frameAt);ground=memo('ground',ground);
  const sourceAt=sourceSampler(samples);
  const village=villageCandidates(anchors,sourceAt);
  const life=lifeCandidates({forest,anchors,land,sourceAt,season});
  const groups=eventGroups(events,frameAt),areas=[...[...herriotSites,...fleetMossSites,...fieldSites,...crossFieldSites].map(p=>({...p,radius:130})),...village,...life,...habitats.filter(p=>p.range==='tall'&&stableHash(`${p.edge}:${Math.round(p.station)}:${Math.round(p.x)}`)%19===0)];
  for(const [e] of groups){
    const stations=[e.station,...[5000,3000,2000,1000,500,300,200,100].map(d=>e.station-d)];
    for(let d=5;d<=150;d+=2.5)stations.push(e.station-d);
    for(const s of stations)if(s>0){const f=frameAt(s);if(f)areas.push({...f,radius:22});}
  }
  yield;
  const index=new ObjectIndex();
  reserveBlocks(index,blocks);
  const sceneProbe=scene&&T?createScenePlacementProbe(T,scene,{areas,exclude,herriotSupport:herriotSites.length>0}):null;
  yield;
  const env={index,ground,roadDistance,water,walkMargin:.15,
    obstacleAt:(x,z,lo,hi,ignore)=>protectedAt(x,z,ignore)||(sceneProbe?sceneProbe(x,z,lo,hi,ignore):false)};
  // Physical scenery is planned in canonical source order before event dressing.
  const walkingEnv={...env,walkMargin:1.5};
  const herriotEnv={...walkingEnv,
    walkGround:(x,z)=>{const y=ground(x,z);return Math.max(y,sceneProbe?.supportHeightAt(x,z,y)??y);},
    obstacleAt:(x,z,lo,hi,surfaceY)=>walkingEnv.obstacleAt(x,z,lo,hi,
      {groundContact:true,groundY:Number.isFinite(surfaceY)?surfaceY:ground(x,z)})};
  const h=planHerriotLandscape(herriotSites,herriotSamples,herriotManifest,herriotEnv,season);
  const v=new VillagePlacement(walkingEnv).plan(village);
  const l=new RouteLifePlacement(walkingEnv).plan(life);
  const flanders=planFlandersSigns({samples,edges:flandersEdges,env:walkingEnv,routeId});
  const race=yield* planRacePlacementSteps({routeId,events:groups.map(g=>g[0]),frameAt,env,countryCodes});
  const strade=direction==='forward'?planStrade2021Supporters({routeId,
    length:events.find(e=>e.kind==='finish'&&(!e.lap||e.lap===1))?.station,frameAt,env}):{items:[],decisions:[]};
  for(const item of race.items){
    const group=groups.find(g=>g[0].kind===item.event&&g[0].station===item.goalStation);
    if(group?.length>1)item.passStations=group.map(e=>item.station+e.station-group[0].station);
  }
  yield;
  const photographers=lifeCandidates({race:race.items,sourceAt,season});
  const p=new RouteLifePlacement(env).plan(photographers);
  const wildlife=planPlacedWildlife(habitats,sourceAt,walkingEnv,speciesForSegment);
  const fleetMoss=planHerriotLandscape(fleetMossSites,herriotSamples,herriotManifest,herriotEnv,season);
  const fields=planHerriotLandscape(fieldSites,herriotSamples,herriotManifest,herriotEnv,season);
  const crossFields=planHerriotLandscape(crossFieldSites,herriotSamples,herriotManifest,herriotEnv,season);
  const mouths=Array.isArray(privateMouth)?privateMouth:privateMouth?[privateMouth]:[],ownerIds=mouths.map(m=>JSON.stringify([m.segment,m.ownerAnchor])),mouthStationByOwner=Object.fromEntries(mouths.map((m,i)=>[ownerIds[i],m.station]));
  const privateRoads=ownerIds.length?planHerriotPrivateRoads({samples:herriotSamples,pads:HERRIOT_PADS,owners:h.items,manifest:herriotManifest,env:{...herriotEnv,ground:herriotEnv.walkGround,roadSurfaceY},ownerAllowlist:ownerIds,mouthStationByOwner}):null;
  // New pasture paths are last, after even private entrances. Their own scene
  // snapshot must never broaden/reinterpret the original physical decisions.
  const pastureProbe=pastureSites.length&&scene&&T?createScenePlacementProbe(T,scene,{areas:pastureSites.map(s=>({...s,radius:Math.max(...s.path.map(p=>Math.hypot(p.x-s.x,p.z-s.z)))+8})),exclude,herriotSupport:true}):null;
  const pastureEnv={...herriotEnv,obstacleAt:(x,z,lo,hi,surfaceY)=>{
    // Centre plus conservative half-width envelope: no wall edge can hide
    // inside an existing static owner or water beside the centre samples.
    const reference=Number.isFinite(surfaceY)?surfaceY:ground(x,z);
    for(const [dx,dz] of [[0,0],[.36,0],[-.36,0],[0,.36],[0,-.36]]){
      const a=x+dx,b=z+dz,y=ground(a,b),contact={groundContact:true,groundY:y};
      if(!Number.isFinite(y)||water(a,b)||roadDistance(a,b)<2||protectedAt(a,b,contact)||(pastureProbe&&pastureProbe(a,b,y+lo-reference,y+hi-reference,contact)))return true;
    }return false;
  }};
  const pastures=planHerriotLandscape(pastureSites,herriotSamples,herriotManifest,pastureEnv,season);
  if(pastureProbe)probeStats.pastureScene=pastureProbe.stats();
  // Keep the new enclosure probe entirely separate from prior owner decisions.
  const enclosureProbe=enclosure.walls.length&&scene&&T?createScenePlacementProbe(T,scene,{areas:enclosure.walls.map(s=>({...s,radius:Math.max(...s.path.map(p=>Math.hypot(p.x-s.x,p.z-s.z)))+8})),exclude,herriotSupport:true}):null;
  const enclosureEnv={...herriotEnv,obstacleAt:(x,z,lo,hi,surfaceY)=>{
    const reference=Number.isFinite(surfaceY)?surfaceY:ground(x,z);
    for(const [dx,dz] of [[0,0],[.36,0],[-.36,0],[0,.36],[0,-.36]]){
      const a=x+dx,b=z+dz,y=ground(a,b),contact={groundContact:true,groundY:y};
      if(!Number.isFinite(y)||water(a,b)||roadDistance(a,b)<2||protectedAt(a,b,contact)||(enclosureProbe&&enclosureProbe(a,b,y+lo-reference,y+hi-reference,contact)))return true;
    }return false;
  }};
  const enclosureWalls=planHerriotLandscape(enclosure.walls,herriotSamples,herriotManifest,enclosureEnv,season);
  // A flock is never put beside an unapproved or absent enclosure.
  const sheepEnv={...herriotEnv,obstacleAt:(x,z,lo,hi,surfaceY)=>{
    const contact={groundContact:true,groundY:Number.isFinite(surfaceY)?surfaceY:ground(x,z)};
    return protectedAt(x,z,contact)||(enclosureProbe?enclosureProbe(x,z,lo,hi,contact):false);
  }};
  const enclosureSheep=enclosureWalls.items.length?planHerriotLandscape(enclosure.sheep,herriotSamples,herriotManifest,sheepEnv,season):{items:[],decisions:[]};
  if(enclosureProbe)probeStats.enclosureScene=enclosureProbe.stats();
  if(sceneProbe)probeStats.scene=sceneProbe.stats();
  const result={signature,probeStats,...(privateRoads?{privateRoads:privateRoads.items}:{}),items:[...h.items,...v.items,...l.items,...flanders.items,...race.items,...strade.items,...p.items,...wildlife.items,...fleetMoss.items,...fields.items,...crossFields.items,...pastures.items,...enclosureWalls.items,...enclosureSheep.items].map(i=>({...i,...placementIdentity(i)})),
    decisions:[...h.decisions,...v.decisions,...l.decisions,...flanders.decisions,...race.decisions,...strade.decisions,...p.decisions,...wildlife.decisions,...fleetMoss.decisions,...fields.decisions,...crossFields.decisions,...(privateRoads?.decisions??[]),...pastures.decisions,...enclosureWalls.decisions,...enclosureSheep.decisions]};
  try{
    if(storage){
      storage.setItem(key,JSON.stringify(result));
      const keys=Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(k=>k?.startsWith(SCHEMA+'|'));
      for(const old of keys.slice(0,Math.max(0,keys.length-8)))if(old!==key)storage.removeItem(old);
    }
  }catch{}
  return result;
}
export function settlementPlacementSources(sites,leuven,nearest) {
  const anchors=[],blocks=[];
  function addAnchor(p,place,width,depth,id,station){
    if(![p.x,p.z,p.yaw,width,depth,station].every(Number.isFinite)||!id)return;
    anchors.push({x:p.x,z:p.z,yaw:p.yaw,width,depth,segment:id,station,place,confirmed:true});
  }
  for(const site of sites||[]){
    for(const o of site.objects){
      blocks.push({x:o.x,z:o.z,yaw:o.yaw,w:o.w,d:o.d});
      if(o.kind==='square')addAnchor(o,'square',o.w,o.d,site.id,site.station);
    }
    for(const path of site.yard?.paths||[])for(let i=1;i<path.sections.length;i++){
      const a=path.sections[i-1][1],b=path.sections[i][1],dx=b.x-a.x,dz=b.z-a.z;
      blocks.push({x:(a.x+b.x)/2,z:(a.z+b.z)/2,yaw:Math.atan2(dx,dz),width:path.width+.2,depth:Math.hypot(dx,dz)+.2});
    }
    for(const p of [...(site.yard?.plants||[]),...(site.yard?.fences||[])])
      blocks.push({x:p.x,z:p.z,yaw:p.yaw??0,width:.7,depth:.7});
  }
  for(const p of [...(leuven?.squares||[]),...(leuven?.villageNodes||[]).filter(p=>p.kind==='plaza')]){
    const nr=nearest(p.x,p.z,60);
    if(nr)addAnchor(p,'square',p.width??4,p.depth??3.8,nr.segmentId,nr.segmentProgressMeters);
  }
  for(const p of leuven?.buildings||[])if(Number.isFinite(p.width)&&Number.isFinite(p.depth))
    blocks.push({x:p.x,z:p.z,yaw:p.yaw??0,width:p.width,depth:p.depth});
  return {anchors,blocks};
}
export function forestPlacementSources(placements,samples,nearest) {
  const out=[];
  for(const p of placements||[]){
    if(p.biome!=='forest'||p.range!=='tall')continue;
    const n=nearest(p.x,p.z,40);if(!n||samples[n.i]?.segmentId!==p.edge)continue;
    out.push({...p,station:n.segmentProgressMeters});
  }
  return out;
}
