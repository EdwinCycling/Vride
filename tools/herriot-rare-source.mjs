// CPU source survey. No WebGL, scene mutation, course changes or generated flats.
// The terrain is the authored Herriot surface on the renderer's triangle lattice.
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {compileWorldCircuit} from '../assets/world-circuits.js';
import {HERRIOT_CIRCUITS,HERRIOT_SHORT_CIRCUITS} from '../assets/james-herriot-itineraries.mjs';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex,fitRoadbed} from '../assets/world-roadbed.js';
import {buildRoadGroundFitSamples,fitRouteGround,terrainHeightAt} from '../assets/world-mountain-terrain.js';
import {graphicsProfile} from '../assets/graphics-settings.js';
import {HERRIOT_BOUNDS,herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {HERRIOT_PADS,shapeHerriotPadHeight,herriotPadClearance,herriotFrontageAt,askriggFrontageAt,reethFrontageAt} from '../assets/james-herriot-pads.mjs';
import {HERRIOT_SECONDARY_PILOT} from '../assets/james-herriot-secondary-plan.mjs';
import {herriotCrossingFrames,herriotTerrainRegions,herriotWaterProtection,shapeBeckHeight} from '../assets/james-herriot-water.mjs';
import {ObjectIndex,localPoint} from '../assets/landscape-objects/placement-engine.mjs';
import {placementApronClearance} from '../assets/landscape-objects/placement-context.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {createHerriotWallPerches} from '../assets/landscape-objects/herriot/wall-perches.mjs';
import {planHerriotRareEncounters} from '../assets/landscape-objects/herriot/rare-encounters.mjs';
import {herriotFleetMossSites} from '../assets/landscape-objects/herriot-fleet-moss-sites.mjs';
import {herriotFieldSites} from '../assets/landscape-objects/herriot-field-sites.mjs';
import {manifestURL} from '../assets/landscape-objects/herriot/placement.mjs';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';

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
export async function createHerriotRareSource({detail=60,sceneQuality=1,routeId='herriot-swaledale'}={}){
  const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const definition=[...HERRIOT_CIRCUITS,...HERRIOT_SHORT_CIRCUITS].find(t=>t.id===routeId);
  if(!definition)throw Error('Unknown source route: '+routeId);
  const trial=compileWorldCircuit(graph,definition);
  // Herriot itineraries are complete closed loops. Keep the runtime in its
  // closed-circuit mode; `finite:true` is reserved for point-to-point routes
  // with a distinct finish node and correctly rejects these loops.
  const runtime=createWorldRouteRuntime({graph,startNodeId:trial.start,itinerary:trial.legs,finite:false});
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

  const manifest=JSON.parse(readFileSync(manifestURL,'utf8')),index=new ObjectIndex();
  const env={manifest,index,ground,roadDistance,water,walkMargin:1.5,
    obstacleAt:()=>false};
  const physical=samples.filter(p=>p.segmentId.startsWith('herriot-'));
  const base=herriotPlacementSites(physical,crossings,manifest),fleet=herriotFleetMossSites(physical,manifest),
    fields=herriotFieldSites(physical,manifest);
  const plans=[base,fleet,fields].map(s=>planHerriotLandscape(s,physical,manifest,env));
  const items=plans.flatMap(p=>p.items),allSites=[...base,...fleet,...fields];
  const siteByKey=new Map(allSites.map(s=>[JSON.stringify([s.segment,s.anchor]),s]));
  const frameAt=s=>{
    if(!Number.isFinite(s)||s<0||s>trial.distanceMeters)return null;
    const p=runtime.sampleAt(s),a=runtime.sampleAt(Math.max(0,s-.1)),b=runtime.sampleAt(Math.min(trial.distanceMeters,s+.1));
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz);
    return n?{...p,tx:dx/n,tz:dz/n,yaw:Math.atan2(dx,dz)}:null;
  };
  const profile=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m);};
  const layouts=new Map(graph.segments.filter(e=>e.id.startsWith('herriot-')).map(e=>[e.id,createWorldRoadLayout(e,profile)]));
  const surface=createWorldRideSurface(layouts,{groundHeight:ground});
  function roadAt(x,z){
    const n=roads.nearest(x,z,20);if(!n)return null;
    const p=samples[n.i],width=2*halfWidth(p);
    return {edge:p.segmentId,station:n.segmentProgressMeters,side:n.side,d:n.d,width};
  }
  function surfaceAt(x,z){
    const r=roadAt(x,z);
    if(r&&r.d<=r.width/2){
      const e=byId.get(r.edge);if(!layouts.has(r.edge)||!e)return null;
      const p=surface.sample({id:r.edge,ratio:r.station/e.lengthMeters,direction:1},r.side);
      if(!p||Math.hypot(p.x-x,p.z-z)>.36)return null;
      return {kind:'road',y:p.y,ownerId:'road:'+r.edge,edgeId:r.edge,
        edgeClearanceM:r.width/2-r.d,walkable:true};
    }
    const y=ground(x,z),owner=ownerAt(x,z);
    return Number.isFinite(y)&&owner?{kind:'ground',y,ownerId:owner,walkable:true}:null;
  }
  // Source-scene geometry is real Herriot kit geometry. The audit substitutes
  // a canvas surface only for textures, which do not alter any geometry.
  const oldDocument=globalThis.document;
  const ctx=new Proxy({getImageData:()=>({data:new Uint8ClampedArray(4)}),
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},
    {get:(o,k)=>k in o?o[k]:()=>{}});
  globalThis.document={
    createElement:()=>({width:0,height:0,getContext:()=>ctx}),
    // TextureLoader needs an image element. CPU geometry surveys never
    // render or fetch textures, including the baked bridge masonry maps.
    createElementNS:()=>({addEventListener(){},removeEventListener(){}})
  };
  const kit=createHerriot(),scene=new T.Scene(),wallScene=new T.Scene(),wallMeshes=[],perchEntries=[];
  try{
    for(const item of items){
      if(item.kind==='herriot-wall'){
        const points=item.points.map(([x,y,z])=>[x-item.x,y-item.y,z-item.z]);
        const obj=kit.wall(points,{seed:item.animationSeed,high:item.high,lod:'near'});
        obj.position.set(item.x,item.y,item.z);obj.updateMatrixWorld(true);
        const isolated=new T.Scene();isolated.add(obj);isolated.updateMatrixWorld(true);
        wallMeshes.push({item,obj,scene:isolated});
        const sourceSite=siteByKey.get(item.objectId);
        if(sourceSite)perchEntries.push({item,object:obj,sourceSite});
      }else if(item.kind==='herriot'){
        const obj=await kit.make(item.assetId,{seed:item.animationSeed,variant:item.variant??0,lod:'far',season:item.season});
        obj.position.set(item.x,item.y,item.z);obj.rotation.set(0,item.yaw??0,item.roll??0,'YXZ');scene.add(obj);
      }
    }
    scene.updateMatrixWorld(true);
    const perches=createHerriotWallPerches(T,perchEntries);
    const areas=items.map(p=>({x:p.x,z:p.z,radius:100}));
    const solids=createScenePlacementProbe(T,scene,{areas});
    const wallProbes=wallMeshes.map(w=>({...w,probe:createScenePlacementProbe(T,w.scene,{areas:[{x:w.item.x,z:w.item.z,radius:100}]})}));
    const obstacleAt=(x,z,lo,hi,ignore=null)=>solids(x,z,lo,hi,ignore)||
      wallProbes.some(w=>w.item.objectId!==ignore&&w.probe(x,z,lo,hi));
    const ray=new T.Raycaster(),origin=new T.Vector3(),down=new T.Vector3(0,-1,0);
    const airClearAt=(x,y,z,r,ignore)=>{
      for(const [u,v] of [[0,0],[r,0],[-r,0],[0,r],[0,-r],[r*.7,r*.7],[-r*.7,r*.7],[r*.7,-r*.7],[-r*.7,-r*.7]]){
        const xx=x+u,zz=z+v;
        if(obstacleAt(xx,zz,y-.1,y+1.2,ignore))return false;
        if(ignore){
          const w=wallMeshes.find(w=>w.item.objectId===ignore);if(!w)return false;
          ray.set(origin.set(xx,y+5,zz),down);ray.far=10;
          const hit=ray.intersectObject(w.obj,true)[0];if(hit&&hit.point.y>y+.09)return false;
        }
      }
      return true;
    };
    // The source provides walkable frontage and named farm yards. A pasture
    // reference is tied to an actually placed sheep and its physical edge.
    const sheep=items.filter(p=>/\.(sheep|swaledale|lamb)$/.test(p.assetId??''));
    function siteAt(x,z,kind,edge){
      const y=ground(x,z);if(!Number.isFinite(y)||water(x,z))return null;
      if(kind==='bird'){
        const s=sheep.filter(p=>p.segment===edge&&Math.hypot(p.x-x,p.z-z)<80)
          .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];
        return s?{id:'pasture:'+s.objectId,kind:'pasture',approved:true,perchY:y}:null;
      }
      const front=[['darrowby',herriotFrontageAt],['askrigg',askriggFrontageAt],['reeth',reethFrontageAt]]
        .map(([id,f])=>({id,v:f(x,z)})).find(q=>q.v?.weight>.2);
      if(front&&kind!=='dog')return {id:'frontage:'+front.id,kind:'frontage',approved:true};
      const p=openPads.find(p=>p.role==='yard'&&inside(p,x,z,1));
      return p?{id:'yard:'+p.anchor,kind:'yard',approved:true}:null;
    }
    // Propose only actual frontage/farm-yard source sites on a route leg.
    // These are candidates, not approvals: planHerriotRareEncounters re-sweeps
    // every path against the complete measured surface and mounted scene.
    function encounterSites(edgeId){
      const out=[],seen=new Set();let routeStart=0;
      for(const leg of trial.legs){
        const road=byId.get(leg.edgeId),start=routeStart;routeStart+=road?.lengthMeters??0;
        if(leg.edgeId!==edgeId||!road)continue;
        const width=road.roadWidthMeters??7;
        for(let local=35;local<road.lengthMeters-35;local+=10){
          const progress=start+local,f=frameAt(progress);if(!f||f.segmentId!==edgeId)continue;
          const canonicalStation=leg.reverse?road.lengthMeters-local:local;
          for(const routeSide of [-1,1]){
            const canonicalSide=leg.reverse?-routeSide:routeSide;
            const sidePoint=(lateral)=>({x:f.x-f.tz*lateral,z:f.z+f.tx*lateral});
            const front=sidePoint(routeSide*(width/2+3.1));
            const frontage=siteAt(front.x,front.z,'frontage',edgeId);
            if(frontage){const id='frontage:'+frontage.id;if(!seen.has(id)){seen.add(id);out.push({kind:'frontage',id,canonicalStation,side:canonicalSide,offset:width/2+3.1});}}
            const dogStart=sidePoint(routeSide*(width/2+2.8)),dogEnd=sidePoint(routeSide*(width/2+11.8));
            const dog=siteAt(dogStart.x,dogStart.z,'dog',edgeId),dogEndSite=siteAt(dogEnd.x,dogEnd.z,'dog',edgeId);
            if(dog&&dogEndSite?.id===dog.id){const id='dog:'+dog.id;if(!seen.has(id)){seen.add(id);out.push({kind:'dog',id,canonicalStation,side:canonicalSide,offset:width/2+2.8});}}
            const reach=width/2+2.6,crossStart=sidePoint(-routeSide*reach),crossEnd=sidePoint(routeSide*reach);
            const crossingA=siteAt(crossStart.x,crossStart.z,'crossing',edgeId),crossingB=siteAt(crossEnd.x,crossEnd.z,'crossing',edgeId);
            if(crossingA&&crossingB){const id='crossing:'+crossingA.id+'|'+crossingB.id;if(!seen.has(id)){seen.add(id);out.push({kind:'crossing',id,canonicalStation,side:canonicalSide,offset:reach});}}
          }
        }
      }
      return out;
    }
    const clearProtected=(x,z)=>{
      if(water(x,z))return true;
      const front=[herriotFrontageAt,askriggFrontageAt,reethFrontageAt].some(f=>f(x,z)?.weight>.2);
      if(front&&!closedPads.some(p=>inside(p,x,z,-1))&&
        !HERRIOT_PADS.some(p=>p.access&&lineDistance(x,z,p,p.access)<3))return false;
      return protectedAt(x,z);
    };
    // For this audit the rider setting is explicit. The integration must
    // project the actual fitted rider pose on every frame.
    const riderOffsetAt=s=>{
      const p=runtime.sampleSurfaceAt(s);if(!p)return NaN;
      const q=surface.sample(p,-1.75);return q?.lane??NaN;
    };
    const viewAt=s=>{
      const p=runtime.sampleSurfaceAt(s);if(!p)return null;
      const q=surface.sample(p,-1.75);return q?{x:q.x,y:q.y+1.52,z:q.z}:null;
    };
    const sightClearAt=(a,b)=>{
      const n=Math.max(2,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.5));
      for(let i=1;i<n;i++){
        const t=i/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=a.y+(b.y-a.y)*t,g=ground(x,z);
        if(!Number.isFinite(g)||g>y-.08||obstacleAt(x,z,y-.08,y+.08))return false;
      }
      return true;
    };
    const trafficClearAt=(s,edge)=>{
      const e=byId.get(edge);if(!e)return false;
      const p=runtime.sampleAt(s);if(!p||p.segmentId!==edge)return false;
      return p.segmentProgressMeters>22&&e.lengthMeters-p.segmentProgressMeters>22;
    };
    Object.assign(env,{surfaceAt,ownerAt:(x,z)=>surfaceAt(x,z)?.ownerId??null,
      protectedAt:clearProtected,obstacleAt,airClearAt,siteAt,trafficClearAt,
      edgeInfo:id=>byId.get(id),riderOffsetAt,viewAt,sightClearAt,encounterSites,
      perchSites:perches.sites,perchAt:perches.at,supportOwns:perches.owns});
    // Every probe above is scoped to the authored source scene. A production
    // adapter must additionally supply all mounted owners and live traffic.
    return {route:trial,frameAt,env,items,perches,grid:{size,gridSize,step,detail,sceneQuality},
      dispose:()=>kit.dispose()};
  }finally{
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
  }
}
