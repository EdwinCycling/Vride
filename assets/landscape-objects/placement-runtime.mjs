import {createPlacementPlan,createCooperativePlacementPlan,settlementPlacementSources} from './placement-coordinator.mjs?v=13';
import {createPlacementStream} from './placement-stream.mjs?v=9';
import {mountHerriotPrivateRoads} from './herriot-private-roads.mjs';
import {raceEvents} from './placement-context.mjs';
import {placementConfigIdentity} from './placement-engine.mjs';

export function worldPlacementEvents(itinerary,edges,laps,climbsFor,{finish=true}={}){
  if(!itinerary)return [];
  const byId=new Map(edges.map(e=>[e.id,e])),groups=itinerary.groupedClimbs??[];
  const consumed=new Set(groups.flatMap(g=>g.consumedLegIndices??[]));
  const climbs=groups.filter(g=>Number.isFinite(g.end)).map(g=>({...g,summitMeters:g.end})),sprints=[];
  let offset=0;
  for(const [legIndex,leg] of itinerary.legs.entries()){
    const edge=byId.get(leg.edgeId);if(!edge)continue;
    const length=leg.routeLengthMeters??edge.lengthMeters;
    for(const c of consumed.has(legIndex)?[]:climbsFor(edge,leg.reverse?'reverse':'forward')){
      if(Number.isFinite(c.summitMeters)&&c.summitMeters<=length)
        climbs.push({...c,id:leg.edgeId+':'+c.id,summitMeters:offset+c.summitMeters});
    }
    for(const s of edge.sprints??[]){
      if(s.direction&&s.direction!==(leg.reverse?'reverse':'forward'))continue;
      const m=leg.reverse?edge.lengthMeters-s.finishMeters:s.finishMeters;
      if(Number.isFinite(m)&&m>0&&m<=length)sprints.push({...s,id:leg.edgeId+':'+s.id,finishMeters:offset+m});
    }
    offset+=length;
  }
  return raceEvents({length:offset,laps,climbs,sprints,finish});
}

// Runtime adapter. The caller supplies the same road, ground and scene used by
// the rider. Plans are rebuilt only when the itinerary or lap goal changes.
export function createPlacementRuntime({T,scene,exclude,ground,roadDistance,water,frameAt,getConfig,storage,privateMouth=null,roadSurfaceY=null}){
  let key='',stream=null,privateWays=null,plan=null,error=null,pending=false,disposed=false,manifestPromise=null;
  async function prepare(config,expected){
    if(disposed||pending)return;
    pending=true;
    try{
      await new Promise(resolve=>setTimeout(resolve,0));
      if(disposed||key!==expected)return;
      const started=performance.now();
      let herriotManifest=null;
      if(config.herriotSamples?.length){
        manifestPromise??=fetch(new URL('./herriot/manifest.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Herriot manifest '+r.status);return r.json();}).catch(e=>{manifestPromise=null;throw e;});
        herriotManifest=await manifestPromise;
        if(disposed||key!==expected)return;
      }
      const args={...config,herriotManifest,scene,T,exclude,ground,roadDistance,water,frameAt,storage,privateMouth,roadSurfaceY};
      let slices=0,maxSliceMs=0;
      const built=config.cooperativePlanning?await createCooperativePlacementPlan(args,{cancelled:()=>disposed||key!==expected,onSlice:ms=>{slices++;maxSliceMs=Math.max(maxSliceMs,ms);}}):createPlacementPlan(args);
      if(!built||disposed||key!==expected)return;
      plan=built;plan.cooperative={slices,maxSliceMs};
      stream=createPlacementStream(T,scene,plan.items,{repeatLength:config.repeatLength,routeId:config.routeId,denseRaceBudget:config.denseRaceBudget===true});
      if(plan.privateRoads?.length)privateWays=mountHerriotPrivateRoads(T,scene,plan.privateRoads);
      plan.elapsedMs=performance.now()-started;
    }catch(e){error=String(e?.stack??e);console.warn('Placement planning failed',e);}
    finally{pending=false;}
  }
  function update(position,progress,detail,time,wind,camera){
    if(disposed)return;
    const config=getConfig(),next=placementConfigIdentity(config);
    if(next!==key){stream?.dispose();stream=null;privateWays?.dispose();privateWays=null;plan=null;error=null;key=next||'';}
    if(!config)return;
    if(!stream&&!pending&&!error)void prepare(config,key);
    stream?.update(position,progress,detail,time,wind,camera);
  }
  function dispose(){disposed=true;stream?.dispose();stream=null;privateWays?.dispose();privateWays=null;}
  function audit(){return {key,pending,error,elapsedMs:plan?.elapsedMs??null,cooperative:plan?.cooperative??null,cacheHit:plan?.cacheHit??false,probeStats:plan?.probeStats??null,
    items:plan?.items??[],decisions:plan?.decisions??[],stream:stream?.stats()??null,...(privateMouth?{privateRoads:plan?.privateRoads??[],privateRoadCount:privateWays?.group.children.length??0}:{} )};}
  function suspend(){if(!key&&!stream)return;key='';stream?.dispose();stream=null;privateWays?.dispose();privateWays=null;plan=null;error=null;}
  return {update,dispose,suspend,audit,occupied:(x,z,r)=>stream?.occupied(x,z,r)??false,ready:()=>!!stream,
    acquireHerriot:()=>stream?.getHerriot()??null,placementItems:()=>plan?.items??null,
    mountedHerriotWall:id=>stream?.mountedHerriotWall(id)??null,
    prewarmHerriotWall:(id,detail)=>stream?.prewarmHerriotWall(id,detail)??false,
    releaseHerriotPrewarm:id=>stream?.releaseHerriotPrewarm(id)};
}

export function nativePlacementSamples(edges=[]){
  const out=[];
  for(const edge of edges){
    if(typeof edge?.nativePoseAt!=='function'||!(edge.lengthMeters>0))continue;
    const n=Math.ceil(edge.lengthMeters/8);
    for(let i=0;i<=n;i++){
      const station=edge.lengthMeters*i/n,p=edge.nativePoseAt(station);
      if(p&&[p.x,p.y,p.z,p.tx,p.tz].every(Number.isFinite))
        out.push({x:p.x,y:p.y,z:p.z,tx:p.tx,tz:p.tz,segmentId:edge.id,segmentProgressMeters:station});
    }
  }
  return out;
}

export function worldPlacementSources({samples,segments,sites,leuven,habitat,nearest,nativeEdges=[]}){
  const lookup=(x,z,r)=>{const n=nearest(x,z,r);return n?{...n,segmentId:samples[n.i]?.segmentId}:null;};
  const {anchors,blocks}=settlementPlacementSources(sites,leuven,lookup);
  const selected=new Set(segments),lines=samples.filter(p=>selected.has(p.segmentId));
  const physical=[];
  for(const p of habitat){
    if(!selected.has(p.edge)||p.range!=='tall')continue;
    const n=lookup(p.x,p.z,40);if(!n||n.segmentId!==p.edge)continue;
    physical.push({...p,station:n.segmentProgressMeters});
  }
  // Keep the full set of nearby existing footprints, even on adjacent source edges.
  return {samples:[...lines,...nativePlacementSamples(nativeEdges)],anchors:anchors.filter(a=>selected.has(a.segment)),blocks,
    forest:physical.filter(p=>p.biome==='forest'),habitats:physical};
}
