import {localPoint,measurePlacement,placementIdentity,stableHash,supportPlane,tagPlacement} from '../placement-engine.mjs';
import {isHistoricHerriotEdge} from '../placement-era.mjs';
import {periodRaceAssetAllowed,periodRacePrefix} from './period-race.mjs';

// The route owner supplies the compiled trial and the same physical probes and
// ObjectIndex used by the rest of the scenery. Nothing here changes the course.
export const DALES_CLASSIC_PERIOD_TRIAL='tt-herriot-dales-classic';
const EPS=1e-4,margin=1.5;
const individualAssets=new Set(['raceStartBoard','raceFinishBoard','raceRopeBarrier','raceClubNotice','raceSpectator']
  .map(n=>periodRacePrefix+n));
const context=Object.freeze({year:1940,region:'yorkshire-dales',eventApproved:true,
  eventType:'individual-time-trial',offRoad:true});

function courseLegs(trial){
  if(trial?.id!==DALES_CLASSIC_PERIOD_TRIAL||trial.type!=='time-trial'||trial.closed!==false||
     typeof trial.start!=='string'||!trial.start||typeof trial.finishNodeId!=='string'||!trial.finishNodeId||trial.start===trial.finishNodeId||
     !(Number.isFinite(trial.distanceMeters)&&trial.distanceMeters>0)||
     !Array.isArray(trial.legs)||!Array.isArray(trial.profileLegs)||!trial.legs.length||
     trial.legs.length!==trial.profileLegs.length)return null;
  let distance=0,node=trial.start;
  for(const [i,p] of trial.profileLegs.entries()){
    const l=trial.legs[i];
    if(!p||!l||p.edgeId!==l.edgeId||typeof p.reverse!=='boolean'||p.reverse!==l.reverse||
       typeof p.toNodeId!=='string'||!p.toNodeId||p.fromNodeId!==node||
       p.fromNodeId!==l.fromNodeId||p.toNodeId!==l.toNodeId||!isHistoricHerriotEdge(p.edgeId)||
       !Number.isFinite(p.lengthMeters)||p.lengthMeters<=0||!Number.isFinite(p.startMeters)||
       Math.abs(p.startMeters-distance)>EPS||
       (l.routeLengthMeters!==undefined&&(!Number.isFinite(l.routeLengthMeters)||Math.abs(l.routeLengthMeters-p.lengthMeters)>EPS)))return null;
    distance+=p.lengthMeters;node=p.toNodeId;
  }
  return node===trial.finishNodeId&&Math.abs(distance-trial.distanceMeters)<=EPS?trial.profileLegs:null;
}

// At an exact junction either touching physical edge can own the rendered frame.
function frameReader(legs,length,frameAt){
  return s=>{
    if(!Number.isFinite(s)||s<0||s>length)return null;
    const f=frameAt(s);
    if(!f||![f.x,f.y,f.z,f.yaw,f.halfWidth].every(Number.isFinite)||f.halfWidth<=0||
       !isHistoricHerriotEdge(f.segmentId))return null;
    return legs.some(l=>l.edgeId===f.segmentId&&s>=l.startMeters-EPS&&
      s<=l.startMeters+l.lengthMeters+EPS)?f:null;
  };
}

function envelopeSamples(f,spec,visit){
  const nx=Math.max(2,Math.ceil(spec.width/.5)),nz=Math.max(2,Math.ceil(spec.depth/.5));
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
    const p=localPoint(f,(i/nx-.5)*spec.width,(j/nz-.5)*spec.depth);
    if(!visit(p.x,p.z))return false;
  }
  return true;
}

function sightFrames(at,s,line,length){
  const stations=[...new Set([...(line===null?[]:[line]),...[-24,-8,0,8,24].map(d=>Math.max(0,Math.min(length,s+d)))])];
  const frames=stations.map(at).filter(Boolean),origin=at(s);
  // A single centre point cannot establish visibility along an approach.
  if(!origin||(line!==null&&!at(line))||!frames.some(f=>Math.hypot(f.x-origin.x,f.z-origin.z)>=8))return null;
  return frames.map(f=>({x:f.x,y:f.y+1.6,z:f.z}));
}

// The scene probe checks solids. Include the shared index in sight tests too,
// using height where known so a low rope does not hide a standing spectator.
function withIndexedObstacles(env){
  return {...env,walkMargin:margin,water:(x,z)=>env.water(x,z)!==false,
    obstacleAt:(x,z,lo,hi,ignore)=>{
      if(env.obstacleAt(x,z,lo,hi,ignore)!==false)return true;
      const hits=env.index.query({x,z,width:.08,depth:.08,yaw:0},.02);
      return hits.some(b=>{
        // A small query box is used to retrieve candidates, then test its actual overlap.
        const c=Math.cos(b.yaw),s=Math.sin(b.yaw),dx=x-b.x,dz=z-b.z;
        const inside=Math.abs(c*dx-s*dz)<=b.width/2+.06&&Math.abs(s*dx+c*dz)<=b.depth/2+.06;
        return inside&&(!Number.isFinite(b.y)||!Number.isFinite(b.height)||lo<b.y+b.height&&hi>b.y);
      });
    }};
}

function measured(f,spec,asset,env,probes,meta,{rope=false,notice=false}={}){
  const plane=supportPlane(f,spec.width,spec.depth,env.ground,asset.maxSlopePct/100);
  if(!plane)return {ok:false,reason:'terrain grade'};
  const cy=env.ground(f.x,f.z);
  if(!Number.isFinite(cy))return {ok:false,reason:'ground unavailable'};
  let reason='access or junction',owner=null;
  const protectedClear=envelopeSamples(f,spec,(x,z)=>{
    const y=env.ground(x,z);
    if(!Number.isFinite(y))return false;
    if(env.protectedAt(x,z,y,y+spec.height,meta)!==false)return false;
    const source=env.ownerAt(x,z,meta);
    if(typeof source!=='string'||!source||(owner!==null&&source!==owner)){reason='source owner unverified or mixed';return false;}
    owner=source;
    if(notice&&env.privatePremisesAt?.(x,z,meta.event)!==true){reason='private premises unverified';return false;}
    // Upright boards and people must make contact with the actual ground.
    if(!rope&&Math.abs(y-cy)>.045){reason='ground contact';return false;}
    return true;
  });
  if(!protectedClear)return {ok:false,reason};
  const m=measurePlacement(f,spec,env,{plane,relief:.045,sight:probes});
  if(!m.ok)return m;
  return {ok:true,y:rope?m.y:cy+.015,sourceOwner:owner,...(rope?{tilt:{x:plane.slopeX,z:plane.slopeZ}}:{})};
}

function parallel(at,s,f,width){
  const a=at(s-width/2),b=at(s+width/2);
  if(!a||!b||a.segmentId!==f.segmentId||b.segmentId!==f.segmentId)return false;
  const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  return angle(a.yaw,f.yaw)<=.14&&angle(b.yaw,f.yaw)<=.14;
}

/** Plan a discrete, open-road individual time trial. Approval is opt-in.
 * env.protectedAt must return false only for verified clear doors, paths and
 * junctions. env.roadDistance is distance to the edge of ALL physical roads.
 * ownerAt identifies the physical source owner over the whole footprint.
 * Missing measurements fail closed. privatePremisesAt is required for notices.
 */
export function planHerriotDalesClassicPeriod({trial,frameAt,env,eventApproved=false,season='summer',onCandidate}={}){
  const items=[],decisions=[];
  const reject=reason=>({items,decisions:[{ok:false,reason}]});
  if(eventApproved!==true)return reject('event not approved');
  const legs=courseLegs(trial);
  if(!legs)return reject('compiled historic time trial required');
  if(typeof frameAt!=='function'||!env?.index||
     !['query','conflict','reserve'].every(k=>typeof env.index[k]==='function')||
     !['ground','roadDistance','water','obstacleAt','protectedAt','ownerAt'].every(k=>typeof env[k]==='function'))
    return reject('shared physical probes required');
  const assets=new Map((Array.isArray(env.manifest?.assets)?env.manifest.assets:[]).filter(Boolean).map(a=>[a.id,a]));
  const required=['raceStartBoard','raceFinishBoard','raceRopeBarrier','raceClubNotice','raceSpectator'];
  if(env.manifest?.region!=='yorkshire-dales'||env.manifest?.year!==1940||required.some(n=>{
    const a=assets.get(periodRacePrefix+n);
    return !a||!Array.isArray(a.clearance)||a.clearance.length!==3||!a.clearance.every(v=>Number.isFinite(v)&&v>0)||
      !Number.isFinite(a.maxSlopePct)||a.maxSlopePct<=0||!Number.isFinite(a.lod?.near)||
      !Number.isFinite(a.lod?.hide)||a.lod.hide<=a.lod.near;
  }))return reject('period manifest required');
  const length=trial.distanceMeters,at=frameReader(legs,length,frameAt),physical=withIndexedObstacles(env);
  const courseKey=trial.recordKey??`${trial.id}@${length}`;
  const seasonKey=['spring','summer','autumn'].includes(season)?season:'autumn';
  const decisionsFor=(event,role,ok,reason,station)=>decisions.push({event,role,ok,reason,station});
  const specOf=a=>({width:a.clearance[0],depth:a.clearance[1],height:a.clearance[2]});
  const assetOf=n=>assets.get(periodRacePrefix+n);
  const sideOrder=(event,preferred)=>preferred?[preferred,-preferred]:stableHash(`${trial.id}|${event}`)%2?[1,-1]:[-1,1];
  const clamp=s=>Math.max(0,Math.min(length,s));

  function attempt({event,role,name,slot,station,side,offset,yaw,rope=false,notice=false,animationMode}){
    const f=at(station),a=assetOf(name),ctx={...context,...(notice?{privatePremises:true}:{})};
    if(!f||!a||!periodRaceAssetAllowed(a.id,ctx))return {ok:false,reason:'physical historic frame or context'};
    const spec=specOf(a);
    if(rope&&!parallel(at,station,f,spec.width))return {ok:false,reason:'verge curvature'};
    const isTiming=role==='timing-board'||role==='timekeeper';
    const sight=sightFrames(at,station,isTiming?(event==='start'?0:length):null,length);
    if(!sight)return {ok:false,reason:'timing sight unavailable'};
    const pos=localPoint(f,side*(f.halfWidth+offset),0);
    const frame={...pos,yaw:yaw(f,pos)};
    const meta={event,role,station,side};
    const m=measured(frame,spec,a,physical,sight,meta,{rope,notice});
    onCandidate?.({...meta,...frame,spec,name,offset,ok:m.ok,reason:m.ok?'approved':m.reason,
      sourceOwner:m.sourceOwner??env.ownerAt(frame.x,frame.z,meta)??null});
    if(!m.ok)return m;
    const objectId=`${trial.id}:${event}:${role}:${slot}`;
    // A club notice says CYCLE CLUB MEETING. Directional timekeeper text
    // would imply a timing point at the notice's location.
    const seed=stableHash(objectId),variant=role==='timekeeper'?1:notice?0:seed%4;
    const item={kind:'herriot-period-race',assetId:a.id,...frame,...spec,...m,
      routeId:trial.id,courseKey,event,role,station,goalStation:event==='finish'?length:0,
      eventStation:event==='finish'?length:0,segment:f.segmentId,side,season:seasonKey,
      context:ctx,variant,wardrobeVariant:stableHash(`${objectId}|wardrobe`)%4,seed,
      animationMode:animationMode??null,near:a.lod.near,hide:a.lod.hide,
      ...placementIdentity({objectId,finishId:event==='finish'?`${trial.id}:finish`:null,animationSeed:seed})};
    delete item.ok;
    env.index.reserve({...frame,...spec,y:item.y,kind:item.kind,objectId});
    items.push(item);return {ok:true,item,offset};
  }

  for(const event of ['start','finish']){
    const line=event==='start'?0:length,sign=event==='start'?1:-1;
    const sides=sideOrder(event),f=at(line);
    if(!f){decisionsFor(event,'event',false,'physical timing frame unavailable',line);continue;}
    const boardName=event==='start'?'raceStartBoard':'raceFinishBoard';
    function placeRole(role,name,stations,orientation,{notice=false,animationMode,preferred}={}){
      let last={reason:'no safe site'};
      for(const delta of stations)for(let extra=0;extra<=28;extra+=.5)for(const side of sideOrder(event,preferred)){
        const station=clamp(line+sign*delta),a=assetOf(name),spec=specOf(a);
        const radius=role==='timekeeper'?Math.hypot(spec.width,spec.depth)/2:spec.width/2;
        const r=attempt({event,role,name,slot:0,station,side,offset:margin+.15+radius+extra,
          yaw:orientation,notice,animationMode});
        if(r.ok){decisionsFor(event,role,true,'approved',station);return r;}
        last=r;
      }
      decisionsFor(event,role,false,last.reason,line);return null;
    }
    const board=placeRole('timing-board',boardName,[0],f=>f.yaw+(event==='start'?Math.PI:0));
    const preferred=board?.item.side??sides[0];
    const faceRoad=(f,p)=>Math.atan2(f.x-p.x,f.z-p.z);
    placeRole('timekeeper','raceSpectator',[0],faceRoad,{preferred,animationMode:'rest'});
    // A notice requires a measured private location, even when the event is approved.
    if(typeof env.privatePremisesAt==='function')
      placeRole('club-notice','raceClubNotice',[20,30,40,50,60,70,80,90,100],f=>f.yaw,{notice:true,preferred});
    else decisionsFor(event,'club-notice',false,'private premises unverified',line);

    const ropes=[];
    // Sample the actual approach every two metres. Rope stays near the verge;
    // each accepted section and its spectators are measured independently.
    for(let delta=20;delta<=100;delta+=2){
      const station=clamp(line+sign*delta);
      if(station===line||ropes.length>=3)continue;
      if(ropes.some(r=>Math.abs(r.item.station-station)<8))continue;
      let r={ok:false,reason:'no safe verge'};
      for(const side of sideOrder(event,preferred)){
        const a=assetOf('raceRopeBarrier'),spec=specOf(a);
        for(let extra=0;extra<=12;extra+=.5){
          r=attempt({event,role:'rope',name:'raceRopeBarrier',slot:ropes.length,station,side,
            offset:margin+.15+spec.depth/2+extra,yaw:f=>f.yaw+Math.PI/2,rope:true});
          if(r.ok)break;
        }
        if(r.ok)break;
      }
      if(r.ok)ropes.push(r);
      decisionsFor(event,'rope',r.ok,r.ok?'approved':r.reason,station);
    }
    // Each spectator must be behind an approved rope on the same side.
    for(const [i,rope] of ropes.entries()){
      const r=rope.item,station=r.station,f=at(station),a=assetOf('raceSpectator'),spec=specOf(a);
      let result={ok:false,reason:'no safe space behind rope'};
      for(let extra=0;extra<=10;extra+=.5){
        const radius=Math.hypot(spec.width,spec.depth)/2;
        const offset=rope.offset+r.depth/2+radius+.5+extra;
        const pos=localPoint(f,r.side*(f.halfWidth+offset),0);
        const dx=pos.x-r.x,dz=pos.z-r.z;
        const outward=r.side*(Math.cos(f.yaw)*dx-Math.sin(f.yaw)*dz);
        if(outward<r.depth/2+radius+.35)continue;
        result=attempt({event,role:'spectator',name:'raceSpectator',slot:i,station,side:r.side,
          offset,yaw:faceRoad,animationMode:'spectate'});
        if(result.ok)break;
      }
      decisionsFor(event,'spectator',result.ok,result.ok?'approved':result.reason,station);
    }
  }
  // An existing private club venue can host a notice away from either line.
  // The venue owner must explicitly approve club use. This never creates a
  // timing point or a second facility, and it shares the same reservations.
  const facilityIds=new Set();
  for(const facility of Array.isArray(env.clubFacilities)?env.clubFacilities:[]){
    if(!facility||facility.clubUseApproved!==true||facility.use!=='cycle-club'||
       typeof facility.id!=='string'||!facility.id||facilityIds.has(facility.id)||typeof facility.ownerId!=='string'||
       ![facility.x,facility.z,facility.yaw,facility.station,facility.width,facility.depth].every(Number.isFinite)||
       facility.width<=0||facility.depth<=0)continue;
    facilityIds.add(facility.id);
    const f=at(facility.station),a=assetOf('raceClubNotice'),spec=specOf(a);
    if(!f||Math.hypot(f.x-facility.x,f.z-facility.z)>45||
       facility.width<spec.width||facility.depth<spec.depth||typeof env.privatePremisesAt!=='function')continue;
    const sight=sightFrames(at,facility.station,null,length);
    if(!sight)continue;
    let placed=false;
    // Search the existing yard in its own frame, leaving doors and paths free.
    for(let v=-facility.depth/2+spec.depth/2;v<=facility.depth/2-spec.depth/2+EPS&&!placed;v+=.5){
      for(let u=-facility.width/2+spec.width/2;u<=facility.width/2-spec.width/2+EPS;u+=.5){
        const pos=localPoint(facility,u,v),frame={...pos,yaw:facility.yaw};
        const meta={event:'context',role:'club-notice',station:facility.station,facilityId:facility.id};
        const m=measured(frame,spec,a,physical,sight,meta,{notice:true});
        if(!m.ok||m.sourceOwner!==facility.ownerId)continue;
        const objectId=`${trial.id}:club-facility:${facility.id}`,seed=stableHash(objectId);
        const item={kind:'herriot-period-race',assetId:a.id,...frame,...spec,...m,
          routeId:trial.id,courseKey,event:null,role:'club-notice',station:facility.station,
          goalStation:null,eventStation:null,segment:f.segmentId,facilityId:facility.id,season:seasonKey,
          context:{...context,privatePremises:true},variant:0,wardrobeVariant:seed%4,seed,
          animationMode:null,near:a.lod.near,hide:a.lod.hide,
          ...placementIdentity({objectId,finishId:null,animationSeed:seed})};
        delete item.ok;
        env.index.reserve({...frame,...spec,y:item.y,kind:item.kind,objectId});
        items.push(item);decisionsFor('context','club-notice',true,'approved private club venue',facility.station);
        placed=true;break;
      }
    }
    if(!placed)decisionsFor('context','club-notice',false,'no safe space in approved venue',facility.station);
  }
  return {courseKey,items,decisions};
}

// Streamers use the manifest thresholds and retain the same identity at both LODs.
export function herriotPeriodRaceLod(item,distance,previous=null,detail=100){
  if(!item||!Number.isFinite(distance)||distance<0||!Number.isFinite(item.near)||!Number.isFinite(item.hide))return null;
  if(distance>item.hide+(previous?8:0))return null;
  return detail>=55&&distance<=item.near+(previous==='near'?6:0)?'near':'far';
}

// The caller owns transforms, scene insertion and both kits' lifetimes.
export async function makeHerriotPeriodRaceModel(item,kit,lod){
  if(item?.kind!=='herriot-period-race'||!individualAssets.has(item.assetId)||
     item.context?.eventType!=='individual-time-trial'||!['near','far'].includes(lod)||!kit?.make||
     !periodRaceAssetAllowed(item.assetId,item.context))throw TypeError('Approved period placement and kit required');
  const model=await kit.make(item.assetId,{context:item.context,seed:item.seed,variant:item.variant,
    wardrobeVariant:item.wardrobeVariant,season:item.season,lod});
  if(model.userData.update){
    const update=model.userData.update;
    model.userData.update=seconds=>update(seconds,0,item.animationMode??'rest');
  }
  return tagPlacement(model,item);
}
