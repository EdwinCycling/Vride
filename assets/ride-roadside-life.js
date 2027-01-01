import {loadSpectators,fansReady,makeSpectator,spectatorProfile,spectatorIndex} from './spectator-studio.mjs?v=2';
import { createDetailedRoadsideModels } from './ride-roadside-models.js?v=9';
import { HUMAN_MODEL_KEYS,humanLodPolicy,selectNearbyHumans } from './roadside-human-lod.mjs?v=3';
import { createWildlifeStudio } from './wildlife-studio.mjs?v=2';
import {isHistoricHerriotEdge} from './landscape-objects/placement-era.mjs?v=1';
import { createSheepVisualKit, packed } from './sheep-visual-kit.mjs?v=2';
import { crossingCandidates, validateWildlifeCrossing, wildlifeCrossingPose, wildlifeFlyoverPose, WILDLIFE_CROSSING, WILDLIFE_FLYOVER_SECONDS } from './ride-wildlife-crossing.js?v=2';
import {isSwiftUrban,swiftStreetSection,swiftWalkOpen,swiftPedestrianHeight} from './swift-street-layout.mjs?v=1';
export const ROADSIDE_LIFE_SPACING = 340;
function randomOf(...keys) {
  let n=2166136261;
  for(const char of keys.join(':')) n=Math.imul(n^char.charCodeAt(0),16777619);
  return ()=>{
    n=(n+0x6D2B79F5)|0;
    let x=Math.imul(n^n>>>15,1|n);
    x^=x+Math.imul(x^x>>>7,61|x);
    return ((x^x>>>14)>>>0)/4294967296;
  };
}
function identitySeed(key){let n=2166136261;for(const c of key)n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return n;}

// Authored fictional-world ecology, not a measured fauna inventory. Real model
// reuse only; no new animal crossing types, no changes to fans/feed timing.
export const REGIONAL_WILDLIFE=Object.freeze({
 'scenic-snowridge':['ibex','sheep','eagle','hare'], 'scenic-mirage':['bird','eagle'],
 'scenic-redstone':['ibex','deer','eagle','bird'], 'scenic-neon':['bird','gull'],
 'scenic-crown':['gull','bird'], 'scenic-sakura':['deer','hare','bird'],
 'scenic-azure':['gull','eagle','bird'], 'scenic-arches':['bird','eagle'],
 alpine:['ibex','ibex','sheep','wolf','eagle','bird'],valley:['cow','sheep','ibex','deer','goat','eagle','hare'],
 cotswold:['sheep','cow','horse','rabbit','bird','hare'],tuscan:['sheep','horse','goat','deer','bird','hare'],
 flat:['cow','cow','sheep','horse','hare','bird','rabbit'],'legacy-flat':['cow','sheep','horse','hare','bird'],
 coastal:['gull','gull','sheep','rabbit','bird'],woodland:['deer','deer','wolf','hare','rabbit','bird','sheep'],
 desert:['bird','eagle'],canyon:['ibex','eagle','bird','goat'],
 urban:['bird','gull'],track:['bird'],flanders:['cow','cow','sheep','horse','deer','hare','rabbit','bird'],borderlands:['cow','sheep','horse','deer','hare','rabbit','bird']
});
const STUDIO_SPECIES=new Set(['cow','sheep','ibex','wolf','deer','horse','eagle','gull']);
const AIR_SPECIES=new Set(['bird','eagle','gull']);
const FOOTPRINT={cow:1.2,horse:1.15,ibex:.77,wolf:.68,deer:.9,sheep:.65};
function wildlifeCount(species,r){
 if(species==='cow'||species==='sheep')return 5+Math.floor(r()*5);
 if(species==='ibex'||species==='deer'||species==='horse')return 3+Math.floor(r()*4);
 if(species==='wolf')return 2+Math.floor(r()*2);
 if(AIR_SPECIES.has(species))return 2+Math.floor(r()*4);
 return 1+Math.floor(r()*3);
}
export function worldWildlifeRegion(id=''){
 const scenic=/^scenicloop-(snowridge|mirage|redstone|neon|crown|sakura|azure|arches)-/.exec(id);
 if(scenic)return 'scenic-'+scenic[1];
 if(/sahara/.test(id))return 'desert';if(/windy|canyon/.test(id))return 'canyon';
 if(/track|velodrome|athlet/.test(id))return 'track';if(/leuven|urban|city/.test(id))return 'urban';
 if(/flanders|vlaanderen/.test(id))return 'flanders';if(/pienza|toscana|tuscan/.test(id))return 'tuscan';if(/leck/.test(id))return 'cotswold';
 if(/alpine-valley|greenfell|valley/.test(id))return 'valley';if(/stelvio|alpine|albula/.test(id))return 'alpine';
 if(/tuesday-border|borderlands|grens/.test(id))return 'borderlands';if(/pine|forest|mtb/.test(id))return 'woodland';
 if(/coast|bay/.test(id))return 'coastal';return 'flat';
}
function extraAnimal(species){return species==='goat'||species==='rabbit';}
export function roadsideWindow(sceneKey,position,budget,region='',loopLength=0){
  const out=[],first=position-budget.rear,last=position+budget.ahead;
  function collect(base,end,lap){
    for(let cell=Math.max(0,Math.floor((first-base)/ROADSIDE_LIFE_SPACING));cell<=Math.floor((Math.min(last,end)-base)/ROADSIDE_LIFE_SPACING);cell++){
      const p=planRoadsideLife(sceneKey,cell,region);
      if(!p||p.position>=end-base-12)continue;
      const position=p.position+base;if(position<first||position>last)continue;
      out.push({key:lap+':'+cell,plan:{...p,position}});
    }
  }
  if(Number.isFinite(loopLength)&&loopLength>0){
    for(let lap=Math.max(0,Math.floor(first/loopLength));lap<=Math.floor(last/loopLength);lap++)collect(lap*loopLength,(lap+1)*loopLength,lap);
  }else collect(0,Infinity,0);
  return out;
}
export function planRoadsideLife(rideId,cell,region='') {
  if(cell<0)return null;
  const r=randomOf(rideId,cell), position=cell*ROADSIDE_LIFE_SPACING+64+r()*195, chance=r(), side=r()<.5?-1:1;
  const firstFeedCell=2+Math.floor(randomOf(rideId,'first-feed')()*4);
  const kind=cell===0?'fans':cell===1?'wildlife':cell===firstFeedCell||chance<.12?'feed':chance<.40?'fans':chance<.72?'wildlife':null;
  // Some empty cells host wildlife. The fan and feeder schedule remains unchanged.
  const fill=randomOf(rideId,cell,'wildlife-fill');
  const resolved=kind??(fill()<.60?'wildlife':null);
  if(!resolved)return null;
  let count=resolved==='feed'?1+Math.floor(r()*3):resolved==='fans'?2+Math.floor(r()*7):1+Math.floor(r()*5);
  const species=REGIONAL_WILDLIFE[region]??['cow','sheep','deer','horse','hare','bird'];
  const chosen=species[Math.floor(r()*species.length)];
  if(resolved==='wildlife'&&(STUDIO_SPECIES.has(chosen)||chosen==='bird'))count=wildlifeCount(chosen,randomOf(rideId,cell,'group-size'));
  return {cell,position,kind:resolved,count,side,species:chosen};
}

export function findNearbyBidonSpot(at,maxMeters,pick){
  // Never move the feeder to another scene or put it beyond a finish line.
  for(const delta of [0,...Array.from({length:15},(_,i)=>[(i+1)*4,-(i+1)*4]).flat()]){
    const station=at+delta;
    if(station<12||station>=maxMeters-12)continue;
    const spot=pick(station);
    if(spot)return {at:station,spot};
  }
  return null;
}

export function roadsideLifeBudget(detail) {
  const d=Number(detail)||0;
  return d<25?{maxActors:3,rear:24,ahead:145}:d<65?{maxActors:6,rear:36,ahead:215}:{maxActors:9,rear:45,ahead:275};
}

export function createRoadsideLife(T,{scene,roadAt,groundAt,roadClearance=()=>Infinity,isWater=()=>false,modelLibrary=null,feedEdgeAt=null,walkOpen=()=>true,blockedByPlacement=()=>false}) {
  const root=new T.Group(); root.name='Animated roadside life'; root.userData.placementDynamic=true; scene.add(root);
  const clothes=[0x963c41,0x34637b,0xdbbc80,0x4c5c43,0x45495f,0x713f68,0x36676a,0xe09564];
  const skins=[0xe9bb91,0x9b6551,0xc58b66,0xb5774e];
  const geom={
    soft:new T.SphereGeometry(1,9,7), head:new T.SphereGeometry(1,10,8),
    limb:new T.CylinderGeometry(.80,1,1,8), box:new T.BoxGeometry(1,1,1),
    bird:new T.SphereGeometry(1,6,4)
  };
  const materials=new Map(), active=new Map();
  let activeRide=null,lastPosition=Infinity,lastDetail=null,lastRegion=null,lastSurfaceKey=null,lastPlacementKey=null,lastSuppressWildlife=false,dirtyModels=false,lastHumanMountAt=-Infinity,humanWarmPromise=null;
  let crossingRide=null,crossingRoute=null,activeCrossing=null,lastProbe=-Infinity;
  const seenCrossings=new Set();
  function clearCrossing(){if(!activeCrossing)return;root.remove(activeCrossing.actor.body);activeCrossing.actor.dispose?.();activeCrossing=null;}
  const detailed=modelLibrary??createDetailedRoadsideModels(T,key=>{if(!HUMAN_MODEL_KEYS.includes(key))dirtyModels=true;});
  const sheepVisuals=createSheepVisualKit(T);
  const wildlifeStudio=createWildlifeStudio(T);
  function drop(entry){root.remove(entry.group);for(const actor of entry.actors)actor.dispose?.();}
  function material(color){
    if(!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.89}));
    return materials.get(color);
  }
  function part(parent,shape,color,x,y,z,sx,sy,sz){
    const object=new T.Mesh(geom[shape],material(color));
    object.position.set(x,y,z);object.scale.set(sx,sy,sz);parent.add(object);return object;
  }
  // Bake rigid parts once per outfit. Arms, heads and wings keep their pivots.
  const shapes=new Map(),paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.89});
  function batch(parent,key){
    const fixed=parent.children.filter(o=>o.isMesh);
    if(!shapes.has(key)){
      const parts=fixed.map(o=>({
        shape:o.geometry===geom.limb?'leg':o.geometry===geom.box?'box':'sphere',
        seg:o.geometry.parameters.widthSegments,rows:o.geometry.parameters.heightSegments,
        color:o.material.color,at:o.position.toArray(),scale:o.scale.toArray(),
        rx:o.rotation.x,ry:o.rotation.y,rz:o.rotation.z
      }));
      shapes.set(key,packed(T,parts));
    }
    parent.remove(...fixed);
    parent.add(new T.Mesh(shapes.get(key),paint));
  }
  function person(seed,feed){
    const r=randomOf(seed), body=new T.Group(), shirt=clothes[Math.floor(r()*clothes.length)],skin=skins[Math.floor(r()*skins.length)];
    const pants=r()<.6?0x343b46:0x9a8f7e, hair=r()<.4?0x362b24:0x483a2b;
    const sway=.03+r()*.06;
    for(const side of [-1,1]){
      part(body,'limb',pants,side*.11,.48,0,.105,.87,.10);
      part(body,'soft',0x2d303a,side*.11,.073,.064,.125,.095,.23);
    }
    part(body,'soft',shirt,0,1.12,0,.265,.37,.14);
    part(body,'limb',skin,0,1.42,0,.075,.22,.07);
    part(body,'head',skin,0,1.57,.013,.142,.176,.126);
    part(body,'head',hair,0,1.67,-.022,.146,.094,.127);
    if(lastDetail>=35){
      // A contrasting collar, cap brim and eyes remain readable between GLB upgrades.
      part(body,'limb',0xf3ebd9,0,1.421,0,.118,.041,.108);
      part(body,'bird',shirt,0,1.694,.002,.153,.084,.144);
      part(body,'bird',shirt,0,1.658,.128,.145,.016,.095);
      part(body,'bird',skin,0,1.552,.134,.023,.032,.024);
      part(body,'bird',0x703d34,0,1.504,.128,.037,.007,.008);
      for(const side of [-1,1]){
        part(body,'bird',0x342c28,side*.052,1.586,.129,.013,.012,.009);
        part(body,'bird',skin,side*.135,1.56,0,.023,.037,.019);
        part(body,'bird',shirt,side*.21,1.292,0,.104,.099,.085);
      }
    }
    batch(body,[shirt,skin,pants,hair,lastDetail>=35].join('/'));
    const arm=new T.Group();arm.position.set(.248,1.31,0);body.add(arm);
    const other=new T.Group();other.position.set(-.248,1.31,0);other.rotation.z=-.12;body.add(other);
    for(const side of [arm,other]){
      part(side,'limb',shirt,0,-.12,0,.068,.25,.067);
      part(side,'limb',skin,0,-.32,0,.047,.22,.048);
      part(side,'soft',skin,0,-.445,0,.058,.075,.045);
      batch(side,'arm/'+shirt+'/'+skin);
    }
    if(feed){
      const bottle=new T.Group();bottle.position.set(.01,-.44,.08);bottle.rotation.x=Math.PI/3;arm.add(bottle);
      part(bottle,'limb',0xf3ebcb,0,-.08,0,.036,.185,.036);
      part(bottle,'limb',0xe44d39,0,.018,0,.035,.035,.035);
      part(bottle,'limb',0x62b9b0,0,-.077,0,.037,.052,.037);
      batch(bottle,'bottle');
    }
    body.scale.setScalar(.91+r()*.18);
    return {body,animate(t,near){body.rotation.z=Math.sin(t*1.6)*sway*.35;
      arm.rotation.x=feed?-.2-near*1.45:-.19+Math.sin(t*2.15)*.85;
      arm.rotation.z=feed?.28:.28+Math.sin(t*1.75)*.45;
      if(feed)arm.rotation.y=Math.sin(t*1.3)*.10;
    }};
  }
  function humanActor(seed,feed,key){
    const base=person(seed,feed),fallback=base.body.children.map(child=>({child,visible:child.visible}));
    const fan=!modelLibrary&&!feed&&lastDetail>=85&&spectatorIndex(seed)%5!==0;
    if(fan)base.body.scale.setScalar(spectatorProfile(spectatorIndex(seed)).height/1.76);
    const h={key,seed,fan,enabled:false,rich:null,fallback};base.body.name='Procedural roadside person';
    return {body:base.body,human:h,animate(t,near){if(h.enabled){base.body.rotation.z=0;h.rich.animate(t,near);}else base.animate(t,near);},dispose(){h.rich?.dispose?.();}};
  }
  function showHuman(actor,enabled){const h=actor.human;if(!h||h.enabled===enabled)return;
    if(enabled&&!h.rich){const model=h.fan&&fansReady()?makeSpectator(T,h.seed):detailed.mount(h.key);
      if(!model)return;
      if(model.body.userData.spectator)model.body.scale.divideScalar(actor.body.scale.y);
      h.rich=model;actor.body.add(model.body);}
    if(!h.rich)return;h.enabled=enabled;for(const {child,visible} of h.fallback)child.visible=enabled?false:visible;h.rich.body.visible=enabled;
    actor.body.name=enabled?h.rich.body.name:'Procedural roadside person';
  }
  function updateHumans(position,detail,pipeline,time,reserved=0){
    const actors=[...active.values()].flatMap(entry=>entry.actors).filter(actor=>actor.human);if(!actors.length)return;
    const origin=roadAt(position,position);
    const ready=(key,actor)=>actor.human.fan&&fansReady()||detailed.isPrepared?.(key,pipeline)===true;
    const wanted=new Set(selectNearbyHumans(actors,origin,detail,ready,humanLodPolicy(detail).cap-reserved));
    for(const actor of actors)if(actor.human.enabled&&!wanted.has(actor))showHuman(actor,false);
    // One new skeletal clone per update; already-mounted variants switch without allocating.
    let mountedNew=false;
    for(const actor of wanted){
      const h=actor.human;
      const upgrade=h.fan&&fansReady()&&h.rich&&!h.rich.body.userData.spectator;
      if(h.enabled&&!upgrade)continue;
      if((!h.rich||upgrade)&&(mountedNew||time>=lastHumanMountAt&&time-lastHumanMountAt<.12))continue;
      if(upgrade){
        showHuman(actor,false);
        actor.body.remove(h.rich.body);
        h.rich.dispose?.();
        h.rich=null;
      }
      const wasMissing=!h.rich;
      showHuman(actor,true);
      if(wasMissing&&h.rich){mountedNew=true;lastHumanMountAt=time;}
    }
  }
  async function prepareHumans(renderer,camera,detail,target=null,{deadlineMs=2000,canCompile=()=>true}={}){
    if(detail>=85&&!modelLibrary)loadSpectators();
    if(humanWarmPromise)return humanWarmPromise;
    const policy=humanLodPolicy(detail);if(!policy.cap||!detailed.prepare||!renderer?.compileAsync)return {prepared:[],skipped:true};
    humanWarmPromise=(async()=>{const start=performance.now(),ok=()=>performance.now()-start<deadlineMs&&canCompile(),prepared=[];
    // Cell zero always has fans; feeder is an existing deterministic later task.
    // Stage only these three person assets, not the animal set, and only while loading.
    for(const key of HUMAN_MODEL_KEYS){if(!ok())break;const remaining=Math.max(1,deadlineMs-(performance.now()-start));let timer;const ready=await Promise.race([detailed.prepare(key,renderer,camera,scene,target,ok),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),remaining);})]);clearTimeout(timer);if(ready)prepared.push(key);}
    return {prepared,elapsedMs:performance.now()-start};})();try{return await humanWarmPromise;}finally{humanWarmPromise=null;}
  }
  function fallbackWildlife(seed,species){
    const body=new T.Group(),r=randomOf(seed),air=AIR_SPECIES.has(species);
    const colors={cow:0x9b6845,horse:0x875239,ibex:0x9b7955,wolf:0x777269,deer:0xa77745,eagle:0x58432f,gull:0xd9d8ce,sheep:0xe6ddc9};
    const c=colors[species]??0x897a66,d=0x514337;
    if(air){
      part(body,'soft',c,0,0,0,.19,.15,.39);
      part(body,'head',c,0,.08,.32,.13,.13,.17);
      part(body,'bird',0xc6a159,0,.05,.47,.055,.05,.12);
      const wings=[-1,1].map(side=>{const wing=new T.Group();body.add(wing);part(wing,'soft',c,side*.54,0,-.08,.67,.045,.20);return [wing,side];});
      body.name='Procedural roadside '+species;
      return {body,detailModel:false,animate(t){for(const [wing,side] of wings)wing.rotation.z=side*Math.sin(t*3)*.35;}};
    }
    const size={cow:1.35,horse:1.4,ibex:1,deer:1.05,wolf:.78,sheep:.8}[species]??1;
    body.scale.setScalar(size);
    part(body,'soft',c,0,.94,0,.34,.39,.69);
    const head=new T.Group();head.position.set(0,1.12,.53);body.add(head);
    part(head,'soft',c,0,.04,.12,.19,.28,.22);
    part(head,'head',c,0,.03,.35,.17,.18,.27);
    part(head,'soft',d,0,-.055,.53,.14,.10,.14);
    for(const side of [-1,1]){
      part(head,'soft',c,side*.21,.13,.11,.14,.06,.085);
      if(species==='ibex'||species==='cow'||species==='deer')part(head,'limb',d,side*.10,.27,.04,.045,.34,.045).rotation.x=-.35;
    }
    const legs=[];
    for(const x of [-.21,.21])for(const z of [-.43,.42]){
      const leg=new T.Group();leg.position.set(x,.76,z);body.add(leg);
      part(leg,'limb',c,0,-.35,0,.078,.70,.078);
      part(leg,'soft',d,0,-.71,.025,.085,.075,.12);legs.push(leg);
    }
    body.name='Procedural roadside '+species;
    return {body,detailModel:false,animate(t){head.rotation.x=.12+Math.sin(t*.6)*.18;legs.forEach((leg,i)=>leg.rotation.x=Math.sin(t*1.6+i*Math.PI)*.035);}};
  }
  function animal(seed,species){
    const r=randomOf(seed);
    if(STUDIO_SPECIES.has(species)&&(species!=='sheep'||lastDetail>=85)){
      return wildlifeStudio.mount(species,seed,lastDetail,()=>species==='sheep'?sheepVisuals.mount(r):fallbackWildlife(seed,species));
    }
    if(species==='sheep')return sheepVisuals.mount(r);
    if(species==='goat'){const body=new T.Group(),shade=r()<.5?0xc2b1a0:0x95816e,dark=0x594a40;part(body,'soft',shade,0,.49,0,.22,.21,.38);part(body,'soft',shade,0,.62,.25,.13,.21,.15);const head=new T.Group();head.position.set(0,.70,.34);body.add(head);part(head,'head',shade,0,0,.03,.105,.115,.20);part(head,'soft',dark,0,-.068,.15,.082,.038,.06);for(const side of [-1,1]){part(head,'soft',dark,side*.13,.012,0,.11,.029,.045).rotation.z=side*-.22;part(head,'limb',0xb7aa99,side*.04,.12,-.03,.026,.13,.025).rotation.x=-.35;}part(head,'soft',dark,0,-.08,.044,.035,.086,.036);batch(head,'goat-head/'+shade);part(body,'soft',shade,0,.57,-.365,.044,.047,.09).rotation.x=.4;batch(body,'goat-body/'+shade);const legs=[];for(const x of [-.125,.125])for(const z of [-.245,.24]){const leg=new T.Group();leg.position.set(x,.39,z);body.add(leg);part(leg,'limb',shade,0,-.18,0,.033,.34,.033);part(leg,'soft',dark,0,-.365,.009,.041,.045,.051);batch(leg,'goat-leg/'+shade);legs.push(leg);}body.name='Procedural roadside goat';return{body,animate(t){head.rotation.x=.07+Math.sin(t*1.1)*.18;for(let i=0;i<legs.length;i++)legs[i].rotation.x=Math.sin(t*3+i*Math.PI)*.17;}};}
    const body=new T.Group();
    if(species==='bird'){
      const shade=r()<.45?0x3c3935:0x6f685c;
      part(body,'bird',shade,0,0,0,.11,.08,.23);
      part(body,'bird',0x4c4740,0,.04,.16,.085,.081,.093);
      if(lastDetail>=35){
        part(body,'bird',0xc29d53,0,.027,.257,.027,.019,.053);
        part(body,'bird',0x423930,0,0,-.232,.105,.018,.13);
      }
      batch(body,'bird/'+shade+'/'+(lastDetail>=35));
      const wings=[-1,1].map(side=>{
        const wing=new T.Group();wing.position.x=.08*side;body.add(wing);
        part(wing,'bird',shade,side*.17,0,-.02,.37,.026,.13);return [wing,side];
      });
      return {body, animate(t){for(const [wing,side] of wings)wing.rotation.z=Math.sin(t*9)*side*.69;}};
    }
    const rabbit=species==='rabbit',hare=species==='hare'||rabbit,shade=hare?0x857663:0xe9e5d6,dark=hare?0x62544b:0x5d5d52;
    const u=hare?.44:1;
    part(body,'soft',shade,0,.62*u,0,.27*u,.28*u,.51*u);
    const skull=new T.Group();skull.position.set(0,.68*u,.41*u);body.add(skull);
    part(skull,'head',dark,0,0,0,.13*u,.19*u,.22*u);
    if(hare){
      for(const side of [-1,1]){
        part(skull,'soft',dark,side*.036,.116,-.014,.022,.119,.024).rotation.x=-.26;
        if(lastDetail>=35){
          part(skull,'bird',0xc69280,side*.036,.124,.004,.012,.085,.011).rotation.x=-.26;
          part(skull,'bird',0x211c18,side*.046,.011,.05,.011,.012,.011);
        }
      }
      if(lastDetail>=35){
        part(body,'bird',0xf2e5ce,0,.29,-.213,.042,.044,.055);
        part(skull,'bird',0xc7b19a,0,-.026,.08,.04,.034,.042);
        part(skull,'bird',0x372520,0,-.013,.115,.018,.012,.014);
      }
      batch(skull,'hareHead/'+(lastDetail>=35));
      batch(body,'hareBody/'+(lastDetail>=35));
    }
    const legs=[];
    for (const x of [-.14,.14]) for (const z of [-.27,.26]){
      const leg=new T.Group();leg.position.set(x*u,.46*u,z*u);body.add(leg);legs.push(leg);
      if(hare&&lastDetail>=35){
        const back=z<0;
        part(leg,'soft',shade,0,-.025,back?.022:0,back?.068:.035,back?.111:.084,back?.084:.039);
        part(leg,'limb',dark,0,-.124,back?-.015:.004,.018,.135,.021).rotation.x=back?.42:-.08;
        part(leg,'bird',0xab9780,0,-.181,back?.017:.031,.026,.021,back?.084:.051);
        batch(leg,back?'hareRear':'hareFront');
      }else part(leg,'limb',dark,0,-.22*u,0,.044*u,.40*u,.044*u);
    }
    const bodyScale=(.86+r()*.27)*(rabbit?.74:1);body.scale.setScalar(bodyScale);if(rabbit)body.name='Procedural roadside rabbit';
    return {body,animate(t){skull.rotation.x=Math.sin(t*1.8)*.26;legs.forEach((leg,i)=>{leg.rotation.x=Math.sin(t*3+i*Math.PI)*.26;});}};
  }
  function pickSpot(progress,side,offset,drift,playerPosition,maxDrop=4,pedestrian=false){
    const road=roadAt(progress, playerPosition);
    if(!road || road.kind==='deck'||(pedestrian&&isHistoricHerriotEdge(road.id)))return null;
    if(pedestrian&&isSwiftUrban(road.scenicArea)){
      if(!swiftWalkOpen(road.id,road.segmentProgressMeters,side*(road.canonicalDirection??1),road.segmentLengthMeters))return null;
      if(!walkOpen(road.id,road.segmentProgressMeters,side*(road.canonicalDirection??1)))return null;
      const section=swiftStreetSection(road.id,road.segmentProgressMeters,side*(road.canonicalDirection??1));
      offset=section.inner+.25+(section.width-.50)*Math.max(0,Math.min(1,(drift+1)/2));
      const x=road.x-road.tz*side*offset+road.tx*drift,z=road.z+road.tx*side*offset+road.tz*drift;
      const y=swiftPedestrianHeight(road,side*(road.canonicalDirection??1),offset);
      if(y===null||isWater(x,z)||blockedByPlacement(x,z))return null;
      return {x,z,y:y+.015,yaw:Math.atan2(road.x-x,road.z-z),tx:road.tx,tz:road.tz,side};
    }
    const x=road.x-road.tz*side*offset+road.tx*drift,z=road.z+road.tx*side*offset+road.tz*drift;
    const y=groundAt(x,z);
    if(!Number.isFinite(y)||Math.abs(road.y-y)>maxDrop||isWater(x,z)||roadClearance(x,z)<4.4||blockedByPlacement(x,z))return null;
    return {x,z,y,yaw:Math.atan2(road.x-x,road.z-z),tx:road.tx,tz:road.tz,side};
  }
  function safeExtraGround(x,y,z,species){const r=species==='goat'?.65:.28;return [ [0,0],[r,0],[-r,0],[0,r],[0,-r],[r*.71,r*.71],[-r*.71,-r*.71],[r*.71,-r*.71],[-r*.71,r*.71] ].every(([a,b])=>{const h=groundAt(x+a,z+b);return Number.isFinite(h)&&Math.abs(h-y)<=.22&&!isWater(x+a,z+b)&&roadClearance(x+a,z+b)>=7;});}
  // Check a conservative footprint at each proposed grazing or resting position.
  // The same check is used during motion, so actors cannot walk onto a road or water.
  function safeWildlifeGround(x,y,z,species){
    const radius=FOOTPRINT[species]??.7, tolerance=species==='ibex'?.48:.35;
    for(const [dx,dz] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[.71,.71],[-.71,-.71],[.71,-.71],[-.71,.71]]){
      const px=x+dx*radius,pz=z+dz*radius,h=groundAt(px,pz);
      if(!Number.isFinite(h)||Math.abs(h-y)>tolerance||isWater(px,pz)||roadClearance(px,pz)<8)return false;
    }
    return true;
  }
  function wildlifeSpot(plan,i,r,playerPosition,occupied){
    const species=plan.species,air=AIR_SPECIES.has(species);
    // A compact, staggered patch of meadow or hillside on one side of the road.
    const cols=plan.count>6?3:2,row=Math.floor(i/cols),col=i%cols;
    const rows=Math.ceil(plan.count/cols);
    const drift=(row-(rows-1)/2)*(air?3.5:3.3)+(r()-.5)*.8;
    const offset=19+(col-(cols-1)/2)*(air?3:3.1)+(r()-.5)*.7;
    // Search farther out on the same side before abandoning an unsafe position.
    for(const extra of [0,4,8]){
      const spot=pickSpot(plan.position,plan.side,offset+extra,drift,playerPosition,6);
      if(!spot)continue;
      const separation=air?2.1:2*(FOOTPRINT[species]??.7)+.4;
      if(occupied.some(actor=>Math.hypot(actor.spot.x-spot.x,actor.spot.z-spot.z)<separation))continue;
      if(!air&&!safeWildlifeGround(spot.x,spot.y,spot.z,species))continue;
      if(air&&(roadClearance(spot.x,spot.z)<13||isWater(spot.x,spot.z)))continue;
      return spot;
    }
    return null;
  }
  function mount(plan,budget,rideId,playerPosition,detail,maxMeters) {
    const group=new T.Group(),actors=[], r=randomOf(rideId,plan.cell,'placement');
    const count=Math.min(plan.count,budget.maxActors,plan.kind==='wildlife'&&extraAnimal(plan.species)?3:Infinity);
    for(let i=0;i<count;i++){
      const wildlife=plan.kind==='wildlife',bird=wildlife&&plan.species==='bird',feed=plan.kind==='feed'&&i===0;
      const studioWildlife=wildlife&&STUDIO_SPECIES.has(plan.species);
      const side=i===0||r()>.26?plan.side:-plan.side;
      const distance=feed?0:wildlife?(bird?8:11)+r()*11:5.7+r()*3.2;
      let at=plan.position+(i-(count-1)/2)*(wildlife?3.5:1.55)+(r()-.5)*.8;
      const drift=(r()-.5)*2, maxDrop=wildlife?4:1.35;
      const normal=(station)=>pickSpot(station,side,distance,drift,playerPosition,maxDrop,!wildlife) || pickSpot(station,-side,distance,drift,playerPosition,maxDrop,!wildlife) || (!wildlife&&([5.4,6.1,7.1,8.4].flatMap(gap=>[side,-side].map(s=>pickSpot(station,s,gap,drift,playerPosition,maxDrop,true))).find(Boolean)));
      let spot;
      if(feed){
        // A modern feeder must not be moved out of a historic source scene.
        // Reuse the original first probe rather than add extra road sampling.
        let historicSource=false;
        const moved=findNearbyBidonSpot(at,maxMeters,station=>{
          if(historicSource)return null;
          const center=roadAt(station,playerPosition);
          if(station===at&&isHistoricHerriotEdge(center?.id))historicSource=true;
          if(!center||center.kind==='deck'||center.junctionProbe>0||center.windTurn||center.hillTurn||isHistoricHerriotEdge(center.id))return null;
          // Use the rider's actual road ribbon and height, including banking. The
          // surface sampler reserves 30 cm for the feet at the edge of the road.
          const width=center.laneAvailable;
          if(!Number.isFinite(width)||(!feedEdgeAt&&width<1.3))return null;
          for(const facing of [side,-side]){
            const edge=feedEdgeAt?feedEdgeAt(station,facing*Math.max(.1,width-.30)):roadAt(station,playerPosition,facing*(width-.30));
            if(!edge||edge.kind==='deck'||isHistoricHerriotEdge(edge.id)||![edge.x,edge.y,edge.z,edge.laneAvailable].every(Number.isFinite))continue;
            const dx=center.x-edge.x,dz=center.z-edge.z;
            if(Math.hypot(dx,dz)<1||edge.laneAvailable>.55||edge.laneAvailable<0||isWater(edge.x,edge.z)||blockedByPlacement(edge.x,edge.z))continue;
            return {...edge,side:facing,yaw:Math.atan2(dx,dz)};
          }
          return null;
        });
        if(moved){spot=moved.spot;at=moved.at;}
      }else spot=studioWildlife?wildlifeSpot(plan,i,r,playerPosition,actors):normal(at);
      if(!spot||wildlife&&extraAnimal(plan.species)&&!safeExtraGround(spot.x,spot.y,spot.z,plan.species))continue;
      const key=feed?'feed':bird?(i%2===0?'buzzard':'kestrel'):wildlife?(plan.species==='hare'||extraAnimal(plan.species)?plan.species:null):((i+(plan.kind==='feed'?1:plan.cell))%2===0?'clap':'wave');
      const richer=wildlife&&key&&detail>=55&&i<3?detailed.mount(key,detail):null;
      const seed=rideId+':'+plan.cell+':'+i;const actor=wildlife?(richer??animal(seed,plan.species)):humanActor(seed,feed,key);
      actor.body.userData.objectId=seed;actor.body.userData.animationSeed=identitySeed(seed);
      const facing=studioWildlife?Math.atan2(spot.tx,spot.tz)+(r()<.5?0:Math.PI)+(r()-.5)*.55:spot.yaw;
      actor.body.position.set(spot.x,spot.y+(studioWildlife&&AIR_SPECIES.has(plan.species)?9:0),spot.z);actor.body.rotation.y=facing;
      if(studioWildlife&&!AIR_SPECIES.has(plan.species)){
        const d=.45,west=groundAt(spot.x-d,spot.z),east=groundAt(spot.x+d,spot.z),north=groundAt(spot.x,spot.z-d),south=groundAt(spot.x,spot.z+d);
        if([west,east,north,south].every(Number.isFinite)){
          const normal=new T.Vector3((west-east)/(2*d),1,(north-south)/(2*d)).normalize();
          const tilt=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),normal);
          actor.body.quaternion.premultiply(tilt);
        }
      }
      group.add(actor.body);actors.push({...actor,spot,at,bird,studioWildlife,facing,kestrel:!!richer&&key==='kestrel',usesGround:wildlife&&!bird&&!studioWildlife,species:wildlife?plan.species:null,feed,wave:r()*6.28});
    }
    root.add(group);return {group,actors};
  }
  return {
    prepareHumans,
    supportsWildlifeSuppression:true,
    isHumanPrepared:(key,pipeline)=>HUMAN_MODEL_KEYS.includes(key)&&detailed.isPrepared?.(key,pipeline)===true,
    mountPreparedHuman:(key,pipeline)=>HUMAN_MODEL_KEYS.includes(key)&&detailed.isPrepared?.(key,pipeline)===true?detailed.mount(key):null,
    update({rideId,sceneKey=rideId,placementReady=false,position,detail,time,maxMeters=Infinity,loopLength=0,region='',crossing,suppressWildlife=false,surfaceKey=null,humanPipeline=Number(detail)>=55?'composer':'screen',humanReservation=0}){
      if(detail>=85&&!modelLibrary)loadSpectators();
      if(crossingRide!==rideId){seenCrossings.clear();crossingRide=rideId;lastProbe=-Infinity;clearCrossing();}
      if(crossingRoute!==crossing?.routeKey){crossingRoute=crossing?.routeKey;lastProbe=-Infinity;clearCrossing();}
      if(!crossing||crossing.paused||!crossing.movingForward)clearCrossing();
      const placementKey=String(sceneKey)+':'+placementReady;
      if(rideId!==activeRide || detail!==lastDetail || region!==lastRegion || suppressWildlife!==lastSuppressWildlife || surfaceKey!==lastSurfaceKey || placementKey!==lastPlacementKey || dirtyModels){
        dirtyModels=false; for(const entry of active.values()) drop(entry);
        active.clear();activeRide=rideId;lastDetail=detail;lastRegion=region;lastSuppressWildlife=suppressWildlife;lastSurfaceKey=surfaceKey;lastPlacementKey=placementKey;lastPosition=Infinity;lastHumanMountAt=-Infinity;
      }
      root.visible=!!rideId;
      if(!rideId)return;
      const budget=roadsideLifeBudget(detail);
      if(detail>=55&&(!suppressWildlife||crossing?.routeKey)) for(const key of ['hare','buzzard','kestrel',...(REGIONAL_WILDLIFE[region]??[]).filter(extraAnimal)]) detailed.request(key);
      if(Math.abs(position-lastPosition)>4){
        lastPosition=position;
        const want=new Set();
        for(const {key:cell,plan} of roadsideWindow(sceneKey,position,budget,region,loopLength)){
          if(suppressWildlife&&plan.kind==='wildlife'||plan.position>=maxMeters-12)continue;
          want.add(cell);
          if(!active.has(cell))active.set(cell,mount(plan,budget,sceneKey,position,detail,maxMeters));
        }
        for(const [cell,entry] of active)if(!want.has(cell)){drop(entry);active.delete(cell);}
      }
      updateHumans(position,detail,humanPipeline,time,humanReservation);
      if(crossing?.routeKey&&!crossing.paused&&crossing.movingForward&&Number.isFinite(time)){
        const limits=WILDLIFE_CROSSING;
        const standingActors=[...active.values()].reduce((count,entry)=>count+entry.actors.length,0);
        if(activeCrossing&&standingActors>=budget.maxActors)clearCrossing();
        if(!activeCrossing&&standingActors<budget.maxActors&&Math.abs(position-lastProbe)>=4){
          lastProbe=position;
          for(const plan of crossingCandidates(rideId,crossing.routeKey,position)){
            if(seenCrossings.has(plan.key))continue;
            const surface=validateWildlifeCrossing(plan,{...crossing,position,maxMeters,roadAt,groundAt,roadClearance,isWater});
            if(!surface)continue;
            const species=plan.type==='bird'?'bird':'hare';
            if(species==='bird' && ![0,.25,.5,.75,1].every(phase=>wildlifeFlyoverPose(plan,phase,{roadAt,groundAt,position})))continue;
            const actor=(detail>=55?detailed.mount(species==='bird'?'kestrel':'hare',detail):null)??animal(plan.key,species);
            actor.body.name=species==='bird'?'Visual bird flyover':'Visual hare crossing';root.add(actor.body);
            seenCrossings.add(plan.key);activeCrossing={actor,plan,surface,start:time};break;
          }
        }
        if(activeCrossing){
          const {actor,plan,surface,start}=activeCrossing,bird=plan.type==='bird',phase=(time-start)/(bird?WILDLIFE_FLYOVER_SECONDS:limits.duration);
          if(phase<0||phase>=1||(!bird&&plan.station-position<=limits.clearance)||!Number.isFinite(crossing.speedMps)||crossing.speedMps>limits.maxSpeed)clearCrossing();
          else{
            const p=bird?wildlifeFlyoverPose(plan,phase,{roadAt,groundAt,position}):wildlifeCrossingPose(plan,phase,surface);
            if(!p)clearCrossing();
            else{actor.body.position.set(p.x,p.y,p.z);actor.body.rotation.y=p.yaw;const flap=bird?Math.max(0,1-Math.abs(phase-.22)/.10)+Math.max(0,1-Math.abs(phase-.70)/.10):0;actor.animate(bird?flap*.16:(time-start)*1.8,1);}
          }
        }
      }
      for(const entry of active.values())for(const actor of entry.actors){
        const {body,spot}=actor,t=time+actor.wave,near=Math.max(0,1-Math.abs(actor.at-position)/23);
        // Distant poses are time-based, so skipped samples never accumulate drift.
        const tick=Math.floor(t*12);
        if(near>0||actor.poseTick!==tick){actor.animate(t,near);actor.poseTick=tick;}
        if(actor.studioWildlife){
          if(AIR_SPECIES.has(actor.species)){
            // An elongated glide stays on its original side of the road.
            const phase=t*.30,along=6*Math.sin(phase),across=2.2*Math.cos(phase);
            const x=spot.x+spot.tx*along-spot.tz*across,z=spot.z+spot.tz*along+spot.tx*across;
            const h=groundAt(x,z),altitude=spot.y+9+(actor.wave%3)*1.5+Math.sin(t*.7)*.4;
            if(Number.isFinite(h)&&h<altitude-2&&roadClearance(x,z)>=9){
              body.position.set(x,altitude,z);
              const vx=spot.tx*6*Math.cos(phase)+spot.tz*2.2*Math.sin(phase);
              const vz=spot.tz*6*Math.cos(phase)-spot.tx*2.2*Math.sin(phase);
              body.rotation.y=Math.atan2(vx,vz);
            }
          }
        }else if(actor.bird){
          if(actor.kestrel){
            body.position.set(spot.x+Math.sin(t*1.1)*.52,spot.y+7.5+Math.sin(t*2.7)*.21,spot.z+Math.cos(t*.89)*.48);
            body.rotation.y=spot.yaw;
          }else{
            const radius=actor.detailModel?9:4;
            body.position.set(spot.x+Math.sin(t*.51)*radius,spot.y+(actor.detailModel?11:6)+Math.sin(t*.82)*.85,spot.z+Math.cos(t*.51)*radius);
            body.rotation.y=Math.atan2(Math.cos(t*.51),-Math.sin(t*.51));
          }
        }else if(actor.usesGround){
          const drift=Math.sin(t*.44)*1.5, away=1.1*(1+Math.cos(t*.48)),x=spot.x+spot.tx*drift-spot.tz*spot.side*away,z=spot.z+spot.tz*drift+spot.tx*spot.side*away;
          const ground=groundAt(x,z);
          if(Number.isFinite(ground)&&!isWater(x,z)&&roadClearance(x,z)>6&&(!extraAnimal(actor.species)||safeExtraGround(x,ground,z,actor.species))){body.position.set(x,ground,z);body.rotation.y=Math.atan2(spot.tx,spot.tz)+(Math.cos(t*.44)<0?Math.PI:0);}
        }
      }
    },
    visibleActors:()=>[...active.values()].reduce((sum,entry)=>sum+entry.actors.length,Number(!!activeCrossing)),
    crossingActive:()=>!!activeCrossing,
    audit:()=>({models:[...active.values()].flatMap(e=>e.actors.map(x=>x.body.name||'procedural')),bidonStations:[...active.values()].flatMap(e=>e.actors.filter(a=>a.feed).map(a=>Math.round(a.at))),crossing:activeCrossing?.plan.type??null,humanDetailed:[...active.values()].flatMap(e=>e.actors).filter(a=>a.human?.enabled).length}),
  };
}
