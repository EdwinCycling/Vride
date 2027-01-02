import {createRaceKit} from './race-kit.mjs';
import {createVillageKit} from './village-kit.mjs';
import {createRouteLife} from './route-life.mjs';
import {ObjectIndex,stableHash,tagPlacement} from './placement-engine.mjs';
import {createPlacedWildlife} from './placement-wildlife.mjs';
import {createStaticPlacementBatches} from './placement-batches.mjs';
import {createScopedDryStoneKit,dryStoneProfileForOwner} from './dry-stone-material.mjs';

// Keep props in place, use the same actor seed and count at both distances, and
// avoid LOD churn at the boundary while the rider/camera moves.
const actorKinds=new Set(['barrier','grandstand','wildlife']);
// Passive grazing is scenery in every ride mode. The flock also contains a
// collie, whose existing rig handles its own posture in the same update.
export const herriotPassivePose=id=>typeof id==='string'&&/\.(flock|sheep|swaledale|lamb)$/.test(id)?'graze':'rest';
export function placementActorDetail(kind,detail,distance,previous=false){
  return actorKinds.has(kind)&&detail>=55&&distance<=(previous?75:55);
}
// Presentation budget for an explicitly dense native race zone. Preserve all
// barriers and seeded spectators; prioritize actual visible nearest full rigs.
export function selectDenseRaceStudio(candidates,cap=10){return new Set(candidates.filter(p=>Number.isFinite(p.distance)&&p.distance<=(p.previous?75:55)&&p.visible!==false).sort((a,b)=>(a.distance-(a.previous?1.5:0))-(b.distance-(b.previous?1.5:0))||a.id-b.id).slice(0,cap).map(p=>p.id));}

// A long wall can start close to the rider even while its midpoint is far.
// Compare against the actual 2D swept segments, never inflate every wall's LOD.
export function herriotWallNear(p,position,detail,previous=false){
  if(detail<55||!Array.isArray(p.points)||p.points.length<2)return false;
  const limit=(p.near??55)+(previous?8:0),max2=limit*limit;
  if(Math.hypot(p.x-position.x,p.z-position.z)>limit+Math.hypot(p.width??0,p.depth??0))return false;
  for(let i=1;i<p.points.length;i++){
    const [ax,,az]=p.points[i-1],[bx,,bz]=p.points[i],dx=bx-ax,dz=bz-az;
    const n=dx*dx+dz*dz,t=n>0?Math.max(0,Math.min(1,((position.x-ax)*dx+(position.z-az)*dz)/n)):0;
    if((position.x-ax-t*dx)**2+(position.z-az-t*dz)**2<=max2)return true;
  }
  return false;
}
// Only nearby groups are constructed. Plans and seeds survive unloading.
export function createPlacementStream(T,scene,items,{repeatLength=0,routeId=null,denseRaceBudget=false}={}) {
  const index=new ObjectIndex(96),active=new Map();
  items.forEach((p,i)=>index.reserve({...p,id:i}));
  const race=createRaceKit(T),village=createVillageKit(T),life=createRouteLife(T),wildlife=createPlacedWildlife(T);
  const frustum=new T.Frustum(),projection=new T.Matrix4(),sphere=new T.Sphere();
  const batches=createStaticPlacementBatches(T,scene);
  const herriotAbort=new AbortController();let disposed=false,serial=0,batchDirty=false,batchDisabled=false,herriotPromise=null,herriotKit=null,approvedDryStoneOwners=new Set();
  async function getHerriot(){
    herriotPromise??=import('./herriot/index.mjs').then(async({createHerriot})=>{const {kit,owners}=await createScopedDryStoneKit({T,items,routeId,createHerriot,signal:herriotAbort.signal,onFailure:e=>console.warn('Dry stone wall retains original material',e)});herriotKit=kit;approvedDryStoneOwners=new Set(owners);return kit;});
    return herriotPromise;
  }
  const modelDetail=(p,position,detail,d,previous=false)=>p.kind==='herriot-wall'?herriotWallNear(p,position,detail,previous):p.kind.startsWith('herriot')?detail>=55&&d<=(p.near??55)+(previous?8:0):placementActorDetail(p.kind,detail,d,previous);
  const detailFor=p=>['briefing','photographer'].includes(p.kind)?35:
    ['flowers','shade','bikes','stall','hay','pasture','cairn','camper','stump','footbridge','windsock'].includes(p.kind)?35:0;
  async function build(p,detail) {
    const root=new T.Group();root.position.set(p.x,p.y,p.z);root.rotation.set(0,p.yaw??0,p.roll??0,'YXZ');
    if(p.tilt){
      const normal=new T.Vector3(-p.tilt.x,1,-p.tilt.z).normalize();
      root.quaternion.multiply(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),normal));
    }
    root.name='Roadside '+p.kind;root.userData.placementDynamic=true;root.userData.placementLOD=actorKinds.has(p.kind)?(detail>=55?'studio':'lite'):'static';
    const add=(o,x=0,z=0)=>{o.position.x+=x;o.position.z+=z;root.add(o);return o;};
    const neutral=p.brand||{text:'vRide',color:'#245c78',ink:'#ffffff'};
    const staticPart=o=>{o.userData.placementBatchStatic=true;return o;};
    try {
      if(p.kind==='herriot'){
        const kit=await getHerriot(),model=await kit.make(p.assetId,{seed:p.seed??p.animationSeed,variant:p.variant,season:p.season,lod:detail>=55?'near':'far'});
        add(model);root.userData.update=t=>model.userData.update(t,0,herriotPassivePose(p.assetId));
      }else if(p.kind==='herriot-wall'){
        const kit=await getHerriot(),points=p.points.map(([x,y,z])=>[x-p.x,y-p.y,z-p.z]);
        const wall=kit.wall(points,{seed:p.animationSeed,high:p.high===true,lod:detail>=55?'near':'far',dryStone:approvedDryStoneOwners.has(p),dryStoneProfile:approvedDryStoneOwners.has(p)?dryStoneProfileForOwner(p):undefined});add(wall);if(wall.userData.dryStoneScan)root.userData.dryStoneWallScan=true;
      }else if(p.kind==='inflatable')add(race.inflatable({width:p.roadWidth,text:p.label,brand:'vRide'}));
      else if(p.kind==='arch')add(race.arch({width:p.roadWidth,text:p.label,brand:'vRide',pennant:p.label==='1 KM'}));
      else if(p.kind==='distanceBoard')add(staticPart(race.distanceBoard({meters:p.meters||1,label:p.label||null})));
      else if(p.kind==='supporterBanner')add(staticPart(race.supporterBanner(p.brand)));
      else if(p.kind==='supporterSign')add(staticPart(race.supporterSign(p.brand)));
      else if(p.kind==='climbBoard'){
        const distance=p.climbLength>=1000?(p.climbLength/1000).toFixed(1).replace('.',',')+' km':p.climbLength+' m';
        const grade=Number.isFinite(p.climbAscent)?' · '+(100*p.climbAscent/p.climbLength).toFixed(1).replace('.',',')+'%':'';
        add(staticPart(race.climbBoard({name:p.climbName,subtitle:p.signType==='summit'?'TOP':p.signType==='descent'?'AFDALING · '+distance:'KLIM · '+distance+grade})));
      }
      else if(p.kind==='canopy')add(race.inflatableCanopy({text:p.label||'vRide'}));
      else if(p.kind==='feather')add(race.feather({...neutral,phase:p.phase||0}));
      else if(p.kind==='barrier'){
        add(staticPart(race.row({count:1,brands:stableHash(p.routeId+':'+p.station)%3?[neutral]:[]})),-1.05);
        const seed=p.objectId+'-'+p.animationSeed;
        const options={count:2,seed};
        const fans=detail>=55?await race.crowd(options).catch(()=>race.crowdLite(options)):race.crowdLite(options);root.userData.spectatorCount=2;root.userData.spectatorPresentation=fans.name==='Spectators low detail'?'lite':'studio';add(fans.name==='Spectators low detail'?staticPart(fans):fans,-1.05);
      }else if(p.kind==='grandstand')add(await race.grandstand({brands:[neutral],text:'vRide',seed:p.objectId,fans:true,detail}),-2.5);
      else if(p.kind==='briefing'){
        add(staticPart(race.row({count:1,brands:[]})),-1.55);
        const model=life.make('briefing',0);model.rotation.y=-Math.PI/2;add(model);
      }else if(['bench','flowers','fountain','shade'].includes(p.kind)){
        add(village.make(p.kind,p.variant));
        // Shade is mounted above the confirmed existing table.
      }else if(p.kind==='wildlife'){
        const actor=wildlife.make(p.species,p.animationSeed,detail);add(actor.body);
        root.userData.update=t=>actor.animate(t,1);root.userData.release=()=>actor.dispose?.();
      }else add(life.make(p.kind,p.variant));
      root.userData.placementDetail=detail>=55?'near':'far';
      return tagPlacement(root,p);
    }catch(error){race.release(root);throw error;}
  }
  function release(root){
    root.traverse(o=>{o.userData.release?.();});
    race.release(root);
  }
  function animate(o,t,wind){
    if(o.userData.update)o.userData.update(t,wind);
    else for(const child of o.children)animate(child,t,wind);
  }
  const passDistance=(progress,s)=>{
    const d=Math.abs(progress-s);
    if(!(Number.isFinite(repeatLength)&&repeatLength>0))return d;
    const phase=d%repeatLength;return Math.min(phase,repeatLength-phase);
  };
  function update(position,progress,detail,seconds,wind=1,camera=null){
    if(disposed||!position)return;
    const reach=100+detail*2,outer=reach+35;
    if(camera){camera.updateMatrixWorld();projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);}
    const visible=p=>{
      if(!camera)return true;
      sphere.center.set(p.x,p.y+(p.height??2)/2,p.z);sphere.radius=Math.hypot(p.width??2,p.depth??2,p.height??2)/2;
      return frustum.intersectsSphere(sphere);
    };
    let budget=3,studioBuilds=Infinity;
    const nearby=index.query({x:position.x,z:position.z,width:reach*2,depth:reach*2,yaw:0})
      .sort((a,b)=>(a.x-position.x)**2+(a.z-position.z)**2-((b.x-position.x)**2+(b.z-position.z)**2));
    const denseCandidates=denseRaceBudget&&detail>=55?nearby.filter(e=>items[e.id].kind==='barrier'&&visible(items[e.id])&&(items[e.id].passStations??[items[e.id].station]).some(s=>passDistance(progress,s)<=Math.max(180,reach+40))).map(e=>({id:e.id,distance:Math.hypot(e.x-position.x,e.z-position.z),previous:!!active.get(e.id)?.detailed})):[];
    const eligible=denseCandidates.filter(p=>p.distance<=(p.previous?75:55));const studio=eligible.length>10?selectDenseRaceStudio(eligible,10):null;if(studio)studioBuilds=1;
    const wants=(id,p,d,prior)=>modelDetail(p,position,detail,d,prior)&&(!studio||p.kind!=='barrier'||studio.has(id));
    for(const [id,a] of active){
      const p=items[id],d=Math.hypot(p.x-position.x,p.z-position.z);
      const inPass=p.goalStation===undefined||(p.passStations??[p.station]).some(s=>passDistance(progress,s)<Math.max(180,reach+40));
      // The exact staged wall is pinned to its chosen LOD until its perched
      // actor releases ownership. Other walls retain normal LOD hysteresis.
      const detailed=a.prewarm?a.detailed:wants(id,p,d,a.detailed);a.wantedDetailed=detailed;
      if(d>outer||detail<detailFor(p)||!inPass){
        // A single explicitly prewarmed owner remains hidden until its
        // ordinary distance/frustum window. Never build a duplicate wall.
        if(a.prewarm){if(a.root?.visible){a.root.visible=false;batchDirty=true;}continue;}
        a.cancelled=true;if(a.root){release(a.root);batchDirty=true;}active.delete(id);
      }else if(a.root){
        const on=d<=reach&&visible(p);if(a.root.visible!==on)batchDirty=true;a.root.visible=on;
        if(on){
          // A rare perched actor owns this exact existing mesh until its
          // explicit prewarm release, even if a long loop leaves and later
          // returns to the ordinary stream window. No duplicate wall.
          a.lastVisible=seconds;animate(a.root,seconds,wind);
          if(detailed!==a.detailed&&!a.swap&&budget>0&&(!detailed||p.kind!=='barrier'||studioBuilds>0)){
            if(detailed&&p.kind==='barrier')studioBuilds--;budget--;const swap={detailed};a.swap=swap;
            void build(p,detailed?85:35).then(root=>{
              if(disposed||a.cancelled||a.swap!==swap||active.get(id)!==a||a.wantedDetailed!==detailed){release(root);return;}
              // Keep the old scene node visible until the replacement has been built.
              root.visible=a.root.visible;const previous=a.root;a.root=root;a.detailed=detailed;scene.add(root);release(previous);batchDirty=true;
            }).catch(()=>{}).finally(()=>{if(a.swap===swap)a.swap=null;});
          }
        }else if(!a.prewarm&&seconds-a.lastVisible>3){a.cancelled=true;release(a.root);active.delete(id);batchDirty=true;}
      }
    }
    for(const entry of nearby){
      const id=entry.id,p=items[id],d=Math.hypot(p.x-position.x,p.z-position.z);if(active.has(id)||detail<detailFor(p)||d>reach||!visible(p)||
        p.goalStation!==undefined&&!(p.passStations??[p.station]).some(s=>passDistance(progress,s)<=Math.max(180,reach+40)))continue;
      if(!budget--)break;
      const wanted=wants(id,p,d,false),detailed=wanted&&(p.kind!=='barrier'||studioBuilds>0);if(detailed&&p.kind==='barrier')studioBuilds--;
      const task={id,token:++serial,cancelled:false,root:null,detailed,wantedDetailed:wanted,lastVisible:seconds};active.set(id,task);
      void build(p,detailed?85:35).then(root=>{
        if(disposed||task.cancelled){release(root);return;}
        task.root=root;scene.add(root);batchDirty=true;
      }).catch(()=>{if(active.get(id)===task)active.delete(id);});
    }
    if(batchDirty&&!batchDisabled){
      try{batches.sync([...active.values()].map(a=>a.root));}
      catch(error){batches.dispose();batchDisabled=true;console.warn('Roadside batching disabled; individual props retained',error);}
      batchDirty=false;
    }
  }
  function dispose(){
    disposed=true;herriotAbort.abort();batches.dispose();for(const a of active.values()){a.cancelled=true;if(a.root)release(a.root);}
    active.clear();race.dispose();village.dispose();life.dispose();wildlife.dispose();if(herriotPromise)void herriotPromise.then(k=>k?.dispose(),()=>{});
  }
  // Rare encounter QA may ask for this exact already-planned wall owner.
  // It uses the same active-map key, normal build path, far LOD and teardown.
  const rareWallId=JSON.stringify(['herriot-dales-road','dales-verge-stone']);
  const rareWallIndex=items.findIndex(p=>p.kind==='herriot-wall'&&p.objectId===rareWallId);
  function prewarmHerriotWall(objectId,detail=35){
    if(disposed||objectId!==rareWallId)return false;
    const id=rareWallIndex;if(id<0)return false;
    const detailed=Number(detail)>=55;
    const existing=active.get(id);if(existing){if(existing.detailed!==detailed)return false;if(!existing.root?.visible)existing.prewarm=true;return true;}
    const task={id,token:++serial,cancelled:false,root:null,detailed,wantedDetailed:detailed,lastVisible:0,prewarm:true};
    active.set(id,task);
    void build(items[id],detailed?85:35).then(root=>{
      if(disposed||task.cancelled||active.get(id)!==task){release(root);return;}
      root.visible=false;task.root=root;scene.add(root);batchDirty=true;
    }).catch(()=>{if(active.get(id)===task)active.delete(id);});return true;
  }
  function releaseHerriotPrewarm(objectId){
    if(objectId!==rareWallId)return;
    const id=rareWallIndex,a=active.get(id);
    if(a?.prewarm){a.prewarm=false;if(!a.root?.visible){a.cancelled=true;if(a.root)release(a.root);active.delete(id);batchDirty=true;}}
  }
  return {update,dispose,getHerriot,mountedHerriotWall:objectId=>{
    if(objectId!==rareWallId)return null;
    const id=rareWallIndex,a=active.get(id);
    return a?.root?{item:items[id],object:a.root,detailed:a.detailed}:null;
  },prewarmHerriotWall,releaseHerriotPrewarm,occupied:(x,z,r=.8)=>!!index.conflict({x,z,width:2*r,depth:2*r,yaw:0},.2),
    stats:()=>({planned:items.length,active:active.size,ready:[...active.values()].filter(a=>a.root).length,studio:[...active.values()].filter(a=>a.root&&a.detailed).length,lite:[...active.entries()].filter(([id,a])=>a.root&&!a.detailed&&actorKinds.has(items[id].kind)).length,swaps:[...active.values()].filter(a=>a.swap).length,staticBatches:batches.stats(),...(denseRaceBudget?{denseRace: (()=>{const visible=[...active.entries()].filter(([id,a])=>items[id].kind==='barrier'&&a.root?.visible),studio=visible.filter(([,a])=>a.root.userData.spectatorPresentation==='studio'),lite=visible.filter(([,a])=>a.root.userData.spectatorPresentation==='lite');return {visibleBarriers:visible.length,visibleFans:visible.reduce((n,[,a])=>n+(a.root.userData.spectatorCount??0),0),studio:studio.length,lite:lite.length,studioIds:studio.map(([id])=>items[id].objectId),visibleIds:visible.map(([id])=>items[id].objectId)};})()}:{}),...(approvedDryStoneOwners.size?{dryStoneWall:[...active.entries()].filter(([id,a])=>approvedDryStoneOwners.has(items[id])&&a.root).map(([id,a])=>({id:items[id].objectId,visible:a.root.visible,detailed:a.detailed,scanned:a.root.userData.dryStoneWallScan===true}))}:{})})};
}
