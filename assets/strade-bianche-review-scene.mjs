import {createWorldRoadLayout,createWorldRideSurface} from './ride-surface.js';
import {roadDressing,roadDressingAttribute,installWorldRoadDressing} from './world-road-materials.js';
import {roadChunkDistance} from './world-road-streaming.js';
import {createStradeLidar,createStradeTerrainTile} from './strade-bianche-lidar.mjs';
import {createStradeDust,planStradeDogCrossing} from './strade-bianche-effects.mjs';
import {createStradeDogCrossings} from './strade-bianche-dogs.mjs';
import {STRADE_2021,planStrade2021Supporters} from './strade-bianche-2021.mjs';
import {planStradeWoodland,mountStradeWoodland} from './strade-bianche-landscape.mjs';
import {ObjectIndex} from './landscape-objects/placement-engine.mjs';
import {createPlacementStream} from './landscape-objects/placement-stream.mjs';
import {createNearTreeLayer} from './near-tree-lod.mjs';
import {createElevationProfileSampler} from './world-route-runtime.js';
import {planStradeModelSite,createStradeModelStream} from './strade-bianche-model-sites.mjs';
import {createStradePlantStream} from './strade-bianche-plants.mjs';

// Draw exactly the same diagonal used by createRibbonRideSurface. All rows
// remain in physical coordinates, including the world-locked material UVs.
export function buildStradeRoadChunk(T,layout,chunk,material){
  const positions=[],uv=[],indices=[];
  for(const run of chunk.runs){
    const start=positions.length/3;
    for(let i=0;i<=run.steps;i++){
      const row=layout.row(run.from+(run.to-run.from)*i/run.steps);
      for(const p of [row.a,row.b]){
        positions.push(p[0],p[1],p[2]);uv.push(p[3],p[4]);
      }
      if(i){const a=start+(i-1)*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('aRoadDressing',new T.BufferAttribute(
    roadDressingAttribute(layout.segment,uv,layout.width,layout.mapLength),4));
  g.setIndex(indices);g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;mesh.name='Strade weg '+layout.segment.id;
  return {mesh,dispose(){mesh.removeFromParent();g.dispose();}};
}

// Bounded nearest-road index. Measurements outside the indexed corridor are
// unknown and reject placements rather than assuming an empty landscape.
export function createStradeRoadDistance(segments,reach=100){
  const cells=new Map(),cell=80;
  for(const s of segments)for(let i=1;i<s.mapPoints.length;i++){
    const a=s.mapPoints[i-1],b=s.mapPoints[i],p=[a[0],a[1],b[0],b[1],(s.roadWidthMeters??7)/2];
    for(let x=Math.floor((Math.min(a[0],b[0])-reach)/cell);x<=Math.floor((Math.max(a[0],b[0])+reach)/cell);x++)
      for(let z=Math.floor((Math.min(a[1],b[1])-reach)/cell);z<=Math.floor((Math.max(a[1],b[1])+reach)/cell);z++){
        const key=x+','+z;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(p);
      }
  }
  const measure=(x,z,edge=false)=>{
    if(![x,z].every(Number.isFinite))return NaN;
    let best=Infinity;
    for(const [ax,az,bx,bz,half] of cells.get(Math.floor(x/cell)+','+Math.floor(z/cell))??[]){
      const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
      best=Math.min(best,Math.hypot(x-ax-t*dx,z-az-t*dz)-(edge?half:0));
    }
    return best<=reach?best:NaN;
  };
  const distance=(x,z)=>measure(x,z);
  distance.clearance=(x,z)=>measure(x,z,true);
  return distance;
}

// Local review only. No public graph, trainer, or route selection is changed.
export function createStradeReviewScene(T,scene,bundle,{habitatAtlas=null,loadGltf=null,loadKit=null,loadSiena=null}={}){
  const {runtime,manifest,land,fetcher,baseUrl}=bundle;
  const root=new T.Group();root.name='Strade 2021 lokale controle';scene.add(root);
  const heightAt=(profile,d)=>createElevationProfileSampler(profile)(d);
  const layouts=new Map(runtime.graph.segments.map(s=>[s.id,createWorldRoadLayout(s,heightAt)]));
  const roadSurface=createWorldRideSurface(layouts),roadDistance=createStradeRoadDistance(runtime.graph.segments);
  const lidar=createStradeLidar(manifest,baseUrl,{fetcher});
  const dust=createStradeDust(T,root),tiles=new Map(),roads=new Map(),paving=new Map(),signs=new Map(),materials=new Map(),maps=new Set();
  const pavingMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.88,side:T.DoubleSide});
  let pavingError=null;
  const span=manifest.tileCells*manifest.cellM,radius=Math.min(360,span*1.5);
  const nearLayer=habitatAtlas&&land?createNearTreeLayer(T,root,{detail:85,shadows:false}):null;
  const modelPlans=new Map(),modelRejected=new Map();
  let nativePromise=null;
  const nativeKit=()=>nativePromise??=loadKit?loadKit():Promise.reject(Error('Gedeelde Strade-bibliotheek ontbreekt'));
  const models=bundle.modelSites?.length?
    createStradeModelStream(T,root,bundle.readModel,loadGltf,{loadKit:nativeKit,loadSiena,
      ground:(x,z)=>lidar.sample(x,z)?.ground??NaN}):null;
  const plantPlans=new Map(),plantRejected=new Map();
  const plants=bundle.plantParcels?.length?createStradePlantStream(T,root,nativeKit):null;
  let index=new ObjectIndex(32),signStream=null,disposed=false,busy=false,lastX=Infinity,lastZ=Infinity;
  const dogPlans=[],dogTargets=[15000,64000],frustum=new T.Frustum(),projection=new T.Matrix4(),sphere=new T.Sphere();
  let viewCamera=null,viewOrigin=null,kitPromise=null;
  const ground=(x,z)=>lidar.sample(x,z)?.ground??NaN;
  const water=(x,z)=>!land?.at(x,z)||land.at(x,z).kind==='water';
  const obstacleAt=(x,z)=>{
    const s=lidar.sample(x,z),cover=land?.at(x,z);
    const edge=roadDistance.clearance(x,z);
    return !s||(!cover&&!(Number.isFinite(edge)&&edge<=0))||
      ['building','water','urban'].includes(cover?.kind)||s.height>.45;
  };
  const treeObstacle=(x,z)=>{
    const cover=land?.at(x,z);
    return !lidar.sample(x,z)||!cover||cover.kind!=='forest';
  };
  const frameAt=d=>{
    const ref=runtime.sampleSurfaceAt(Math.max(0,Math.min(bundle.review.lengthM,d)));
    const p=roadSurface.sample(ref,0);
    if(!p)return null;
    return {...p,yaw:Math.atan2(p.tx,p.tz),halfWidth:layouts.get(ref.id).width/2,segmentId:ref.id};
  };
  const clearDog=(x,z)=>!obstacleAt(x,z)&&!index.conflict({x,z,width:1.7,depth:1.7,yaw:0});
  const supportDog=(x,z)=>{
    for(const plan of dogPlans){
      const f=frameAt(plan.station);
      if(!f||Math.hypot(x-f.x,z-f.z)>f.halfWidth+5)continue;
      const y=roadSurface.heightAt(f,x,z,f.y);
      if(Number.isFinite(y))return y;
    }
    return ground(x,z);
  };
  function isVisible(p){
    if(!viewCamera||!viewOrigin||!p)return true;
    viewCamera.updateMatrixWorld();
    projection.multiplyMatrices(viewCamera.projectionMatrix,viewCamera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    sphere.center.set(p.x-viewOrigin.x,p.y+.5,p.z-viewOrigin.z);sphere.radius=1.25;
    if(!frustum.intersectsSphere(sphere))return false;
    const eye={x:viewCamera.position.x+viewOrigin.x,y:viewCamera.position.y,z:viewCamera.position.z+viewOrigin.z};
    const steps=Math.ceil(Math.hypot(eye.x-p.x,eye.z-p.z)/4);
    for(let i=1;i<steps;i++){
      const t=i/steps,x=eye.x+(p.x-eye.x)*t,z=eye.z+(p.z-eye.z)*t,y=eye.y+(p.y+.8-eye.y)*t;
      const h=ground(x,z);if(!Number.isFinite(h))return true;
      if(h>y+.3)return false;
    }
    return true;
  }
  const dogs=createStradeDogCrossings({scene:root,plans:dogPlans,supportAt:supportDog,clearAt:clearDog,isVisible,
    getKit:()=>kitPromise??=import('./landscape-objects/herriot/index.mjs').then(m=>m.createHerriot())});
  function planDogs(progress){
    if(!land||!Number.isFinite(progress))return;
    for(const target of dogTargets){
      if(dogPlans.some(p=>p.target===target)||target-progress<145||target-progress>300)continue;
      for(const delta of [0,15,-15,30,-30,60,-60]){
        const station=target+delta,f=frameAt(station);if(!f)continue;
        const frame={...f,tx:f.tx,tz:f.tz};
        const plan=planStradeDogCrossing({routeId:STRADE_2021.id,station,side:target===15000?1:-1,frame,
          ground,water,clearAt:clearDog,roadSurface:(_s,x,z)=>roadSurface.heightAt(f,x,z,f.y)});
        if(plan){dogPlans.push({...plan,target});break;}
      }
    }
  }
  function material(segment){
    const finish=roadDressing(segment);
    if(!materials.has(finish)){
      const mat=new T.MeshStandardMaterial({color:0x777268,roughness:.94});
      if(finish){
        installWorldRoadDressing(T,mat,{finish,detail:85});
        const compile=mat.onBeforeCompile;
        mat.onBeforeCompile=function(shader,renderer){
          compile.call(this,shader,renderer);
          for(const k of ['roadFinishAlbedo','roadFinishBump'])if(shader.uniforms[k]?.value)maps.add(shader.uniforms[k].value);
        };
      }
      materials.set(finish,mat);
    }
    return materials.get(finish);
  }
  function rebuildIndex(){
    index=new ObjectIndex(32);
    for(const s of modelPlans.values())for(const p of s.parts)index.reserve({...p,objectId:s.id});
    for(const plan of plantPlans.values())for(const p of plan.items)index.reserve(p);
    for(const s of signs.values())index.reserve(s);
    for(const t of tiles.values())for(const p of t.trees??[])index.reserve(p);
  }
  function tileBounds(t){
    return [t.x*span-manifest.origin.easting,manifest.origin.northing-(t.y+1)*span,
      (t.x+1)*span-manifest.origin.easting,manifest.origin.northing-t.y*span];
  }
  const boundsDistance=([x0,z0,x1,z1],x,z)=>Math.hypot(Math.max(x0-x,0,x-x1),Math.max(z0-z,0,z-z1));
  async function refresh(x,z,progress=0){
    if(disposed||busy||![x,z].every(Number.isFinite))return false;
    if(Math.hypot(x-lastX,z-lastZ)<Math.min(65,span*.3))return false;
    busy=true;
    try{
      await lidar.loadAround(x,z,radius+span*.8);
      if(disposed)return false;
      const wanted=new Map(manifest.tiles.filter(t=>boundsDistance(tileBounds(t),x,z)<=radius)
        .map(t=>[t.x+'_'+t.y,t]));
      for(const [key,t] of tiles)if(!wanted.has(key)){
        t.wood?.dispose();t.terrain.dispose();tiles.delete(key);
      }
      for(const [id,s] of modelPlans)if(Math.hypot(s.x-x,s.z-z)>radius+100)modelPlans.delete(id);
      let plantsChanged=false;
      for(const [id,p] of plantPlans)if(Math.hypot(p.center.x-x,p.center.z-z)>radius+100){
        plantPlans.delete(id);plantsChanged=true;
      }
      rebuildIndex();
      if(models)for(const site of bundle.modelSites){
        if(modelPlans.has(site.id)||Math.hypot(site.x-x,site.z-z)>Math.min(radius*.75,200))continue;
        let native;
        if(site.spec&&site.spec.kind!=='campo'){
          try{native=await nativeKit();}
          catch{modelRejected.set(site.id,'Gedeelde Strade-bibliotheek ontbreekt');continue;}
        }
        let result;
        if(site.spec?.kind==='porta'){
          const f=frameAt(site.stationM),c=site.corridor;
          if(!f||Math.hypot(f.x-site.x,f.z-site.z)>.5||
            Math.cos(site.yaw-Math.atan2(-f.tx,-f.tz))<.99){
            modelRejected.set(site.id,'Poort staat niet op de gemeten rijlijn');continue;
          }
          const probes=[];
          for(let d=-site.spec.depth/2-1;d<=site.spec.depth/2+1;d+=.5){
            const p=frameAt(site.stationM+d);if(p)probes.push(p);
          }
          const half=Math.max(...probes.map(p=>p.halfWidth))+1;
          if(!probes.length||c.left> -half||c.right<half||c.depth<site.spec.depth||c.top<3){
            modelRejected.set(site.id,'Rijprofiel of vrije hoogte onvoldoende gemeten');continue;
          }
          // Check the surveyed footprint before reserving the shared gate jambs.
          const trial=new ObjectIndex(32);for(const p of index.items)trial.reserve(p);
          result=planStradeModelSite(site,{ground,roadDistance,roadClearance:roadDistance.clearance,index:trial,land});
          if(result.ok){
            const sight=[-40,-20,20,40].map(d=>frameAt(site.stationM+d))
              .filter(Boolean).map(p=>({x:p.x,y:p.y+1.6,z:p.z}));
            const gateObstacle=(a,b)=>{
              const cover=land?.at(a,b);
              // Only the surveyed gate's own mapped volume may be replaced.
              return cover?.id===site.footprintId&&cover.kind==='building'?false:obstacleAt(a,b);
            };
            const gate=native.reserveStradeGate({...site.spec,id:site.id,height:site.heightM,source:site.modelSource},
              {x:site.x,z:site.z,yaw:site.yaw},{index,ground,water,obstacleAt:gateObstacle,
                roadDistance:(a,b)=>roadDistance.clearance(a,b)+1.5},{...c,sight});
            result=gate.ok?{ok:true,site:{...site,y:gate.y,localParts:site.parts,parts:gate.items}}:gate;
          }
        }else result=planStradeModelSite(site,{ground,roadDistance,roadClearance:roadDistance.clearance,index,land});
        if(result.ok){modelPlans.set(site.id,result.site);modelRejected.delete(site.id);}
        else modelRejected.set(site.id,result.reason);
      }
      if(plants&&land)for(const parcel of bundle.plantParcels){
        if(plantPlans.has(parcel.id)||Math.hypot(parcel.center.x-x,parcel.center.z-z)>Math.min(radius*.45,100))continue;
        if(!await plants.prepare()){plantRejected.set(parcel.id,{id:parcel.id,reason:'Gedeelde Strade-bibliotheek ontbreekt'});continue;}
        const native=await nativeKit();
        const mapped={...land,at:(a,b)=>{
          const p=land.at(a,b);return p?.id===parcel.landId?{...p,id:parcel.id}:null;
        }};
        const plan=native.planStradeRows({...parcel,containsBox:b=>land.containsBox(parcel.landId,
          parcel.kind==='olive'?'orchard':'vineyard',b)},mapped,{index,ground,water,
          roadDistance:(a,b)=>roadDistance.clearance(a,b)+1.5,
          obstacleAt:(a,b)=>{
            const s=lidar.sample(a,b),p=land.at(a,b);
            return !s||p?.id!==parcel.landId||p.kind!==(parcel.kind==='olive'?'orchard':'vineyard')||
              s.height>(parcel.kind==='olive'?8:3);
          }});
        plantPlans.set(parcel.id,{center:parcel.center,...plan});plantsChanged=true;
        plantRejected.set(parcel.id,{id:parcel.id,count:plan.rejections.length,
          reasons:[...new Set(plan.rejections.map(r=>r.reason))]});
      }
      if(plantsChanged)plants?.invalidate();
      for(const [key,t] of wanted)if(!tiles.has(key)){
        const step=manifest.tileCells%4===0?4:manifest.tileCells%2===0?2:1;
        // Unknown land use is explicitly neutral. No objects are placed there.
        const terrain=createStradeTerrainTile(T,manifest,t.x,t.y,{sample:lidar.sample,step,
          colorAt:(px,pz)=>land?.at(px,pz)?land.colorAt(px,pz):0x999385});
        root.add(terrain.mesh);
        let trees=[],wood=null;
        if(nearLayer&&land){
          trees=planStradeWoodland({routeId:STRADE_2021.id,bounds:tileBounds(t),land,scanSurface:lidar.sample,
            env:{index,ground,roadDistance,obstacleAt:treeObstacle}}).items;
          if(trees.length)wood=await mountStradeWoodland(T,root,trees,{texture:habitatAtlas,nearLayer,detail:85});
          if(disposed){wood?.dispose();terrain.dispose();return false;}
        }
        tiles.set(key,{terrain,trees,wood});
      }
      const nextRoads=new Map();
      for(const [id,layout] of layouts)for(const [i,c] of layout.chunks.entries()){
        if(roadChunkDistance(c,x,z)>radius+80)continue;
        const key=id+':'+i;nextRoads.set(key,{layout,chunk:c});
      }
      for(const [key,r] of roads)if(!nextRoads.has(key)){r.dispose();roads.delete(key);}
      for(const [key,{layout,chunk}] of nextRoads)if(!roads.has(key)){
        const r=buildStradeRoadChunk(T,layout,chunk,material(layout.segment));root.add(r.mesh);roads.set(key,r);
      }
      const pavingWanted=new Map();
      for(const {layout,chunk} of nextRoads.values()){
        if(layout.segment.surfaceKind!=='cobbles')continue;
        const length=layout.segment.lengthMeters;
        for(let i=Math.floor(chunk.from*length/40);i<Math.ceil(chunk.to*length/40);i++){
          const from=i*40,to=Math.min(length,from+40),mid=layout.segment.nativePoseAt((from+to)/2);
          if(mid&&Math.hypot(mid.x-x,mid.z-z)<140)pavingWanted.set(layout.segment.id+':'+i,{layout,from,to});
        }
      }
      for(const [key,m] of paving)if(!pavingWanted.has(key)){
        m.removeFromParent();m.geometry.dispose();paving.delete(key);
      }
      if(pavingWanted.size){
        try{
          const native=await nativeKit();
          if(disposed)return false;
          for(const [key,{layout,from,to}] of pavingWanted)if(!paving.has(key)){
            const length=layout.segment.lengthMeters;
            const geometry=native.sienaSetts((d,lane)=>{
              const p=roadSurface.sample({id:layout.segment.id,ratio:(from+d)/length,direction:1},lane);
              return p?[p.x,p.y,p.z]:null;
            },to-from,layout.width);
            const mesh=new T.Mesh(geometry,pavingMaterial);mesh.name='Siena bestrating '+key;
            mesh.receiveShadow=true;root.add(mesh);paving.set(key,mesh);
          }
          pavingError=null;
        }catch(error){pavingError=error.message;}
      }
      if(land){
        const planned=planStrade2021Supporters({routeId:STRADE_2021.id,length:bundle.review.lengthM,frameAt,
          existingIds:new Set(signs.keys()),
          env:{index,ground,roadDistance,water,obstacleAt}});
        let changed=false;
        for(const p of planned.items)if(!signs.has(p.objectId)){signs.set(p.objectId,p);changed=true;}
        if(changed){signStream?.dispose();signStream=createPlacementStream(T,root,[...signs.values()]);}
      }
      planDogs(progress);
      lastX=x;lastZ=z;return true;
    }finally{busy=false;}
  }
  function update({distance=0,dt=0,seconds=0,speed=0,playing=false,rain=0,wetness=0,viewportHeight=720}={}){
    if(disposed)return null;
    const p=frameAt(distance);if(!p)return null;
    viewOrigin=p;
    root.position.set(-p.x,0,-p.z);
    signStream?.update(p,distance,85,seconds,1);
    models?.update(modelPlans.values(),p);
    if(plants)plants.update([...plantPlans.values()].flatMap(plan=>plan.items),p);
    for(const t of tiles.values())t.wood?.update(p.x,p.z);
    nearLayer?.update(p.x,p.z);
    dogs.update({rideId:'local-strade-review',routeId:STRADE_2021.id,position:distance,speedMps:speed,
      paused:!playing,movingForward:playing,hidden:!playing,deltaSeconds:dt});
    dust.update(dt,{routeId:STRADE_2021.id,surface:runtime.sampleAt(distance).surfaceKind,rain,wetness,
      speedMps:speed,rear:p,forward:{x:p.tx,z:p.tz},viewportHeight});
    return p;
  }
  function dispose(){
    if(disposed)return;disposed=true;signStream?.dispose();
    for(const t of tiles.values()){t.wood?.dispose();t.terrain.dispose();}
    for(const r of roads.values())r.dispose();
    for(const m of paving.values()){m.removeFromParent();m.geometry.dispose();}pavingMaterial.dispose();
    dogs.dispose();models?.dispose();plants?.dispose();if(kitPromise)void kitPromise.then(kit=>kit.dispose()).catch(()=>{});
    nearLayer?.dispose();dust.dispose();lidar.dispose();
    for(const m of materials.values())m.dispose();for(const t of maps)t.dispose();
    root.removeFromParent();tiles.clear();roads.clear();
  }
  return {refresh,update,frameAt,dispose,setCamera(camera){viewCamera=camera;},stats:()=>({tiles:tiles.size,roadChunks:roads.size,
    paving:paving.size,pavingError,
    trees:[...tiles.values()].reduce((n,t)=>n+t.trees.length,0),signs:signs.size,dogPlans:dogPlans.length,
    models:models?.stats()??{ready:0,errors:[]},modelRejected:[...modelRejected.values()],
    plants:[...plantPlans.values()].reduce((n,p)=>n+p.items.length,0),plantRejected:[...plantRejected.values()],
    lidar:lidar.stats(),radius})};
}
