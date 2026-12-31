import {createHerriotPeriodRaceKit,periodRaceIds,periodDistanceMarkers} from '../assets/landscape-objects/herriot/period-race.mjs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
import {writeFileSync,readFileSync} from 'node:fs';

// Run in a CPU-only Node process; geometry bounds from actual mesh transforms, no raster claims.
const root=new URL('../assets/landscape-objects/herriot/',import.meta.url),file=new URL('period-race-manifest.json',root),base=JSON.parse(readFileSync(new URL('manifest.json',root)));
const context=Object.freeze({year:1940,region:'yorkshire-dales',eventApproved:true,eventType:'closed-club-course',closedCourse:true,privatePremises:true,offRoad:true});
const roles=['visitor','resident','farmer','farmwife'];
const common=['eventApproved','grounded','sightClear','doorsClear','junctionClear','waterChecked','roadClear','accessClear'];
const policy={
 raceStartBoard:{use:'timekeeper',modes:['individual-time-trial','closed-club-course'],near:88,hide:145,habitat:['village','estate','inn'],slope:3},
 raceFinishBoard:{use:'timekeeper',modes:['individual-time-trial','closed-club-course'],near:88,hide:145,habitat:['village','estate','inn'],slope:3},
 raceMileBoard:{use:'temporary-imperial-distance',modes:['closed-club-course'],near:88,hide:145,habitat:['event-verge'],slope:3},
 raceRopeBarrier:{use:'side-boundary',modes:['individual-time-trial','closed-club-course'],near:45,hide:125,habitat:['event-verge','village','estate'],slope:3},
 raceTimberBarrier:{use:'side-boundary',modes:['closed-club-course'],near:55,hide:145,habitat:['event-verge','estate'],slope:3},
 raceClubNotice:{use:'private-premises-notice',modes:['individual-time-trial','closed-club-course'],near:70,hide:145,habitat:['village','inn','estate'],slope:3},
 raceBunting:{use:'side-decoration',modes:['closed-club-course'],near:46,hide:140,habitat:['estate','event-verge'],slope:3},
 raceFinishCloth:{use:'span',modes:['closed-club-course'],near:130,hide:280,habitat:['event-closed-site'],slope:2},
 raceSpectator:{use:'period-actor',modes:['individual-time-trial','closed-club-course'],near:32,hide:110,habitat:['village','estate','inn','event-verge'],slope:3},
};
function meshCost(obj){let triangles=0,draws=0;const mats=new Set();obj.traverse(v=>{if(v.isMesh){triangles+=(v.geometry.index?.count??v.geometry.attributes.position.count)/3;draws++;mats.add(v.material)}});return {triangles,materials:mats.size,draws};}
const to3=v=>v.map(n=>Math.round(n*1000)/1000),outward=(v,s)=>v.map(n=>(s<0?Math.floor(n*1000):Math.ceil(n*1000))/1000);
const kit=createHerriot(),race=createHerriotPeriodRaceKit({herriotKit:kit});
const assets=[];try{for(const id of periodRaceIds){
 const n=id.split('.').at(-1),p=policy[n],bounds=new T.Box3(),cost={};
 for(const lod of ['near','far']){
  const max={triangles:0,materials:0,draws:0};
  for(let i=0;i<4;i++)for(let j=0;j<(n==='raceSpectator'?4:1);j++){
   const obj=await race.make(id,{variant:i,wardrobeVariant:j,seed:'manifest:'+i+':'+j,lod,context,distanceMetres:1609.344});
   for(const [k,v] of Object.entries(meshCost(obj)))max[k]=Math.max(v,max[k]);
   const ticks=n==='raceSpectator'?Array.from({length:97},(_,j)=>j*.25):[0];
   for(const sec of ticks){obj.userData.update?.(sec,0,'spectate');obj.updateMatrixWorld(true);bounds.union(new T.Box3().setFromObject(obj,true));}
  }cost[lod]=max;
 }
 const measuredMin=outward(bounds.min.toArray(),-1),measuredMax=outward(bounds.max.toArray(),1);
 // The actor envelope is analytic-conservative across all phase combinations, not just sampled frames.
 const min=n==='raceSpectator'?[-.94,-.003,-.53]:measuredMin,max=n==='raceSpectator'?[.94,1.98,.52]:measuredMax;
 if(min.some((v,i)=>v>measuredMin[i])||max.some((v,i)=>v<measuredMax[i]))throw Error('Conservative bounds violated '+id);
 const pad=n==='raceSpectator'?.2:.15,footprint=[[min[0],min[2]],[max[0],min[2]],[max[0],max[2]],[min[0],max[2]]];
 const clearance=to3([max[0]-min[0]+pad*2,max[2]-min[2]+pad*2,max[1]+.15]);
 const item={id,module:'period-race.mjs',file:'assets/landscape-objects/herriot/period-race.mjs',category:'periodRace',region:base.region,year:1940,units:'metres',up:'+Y',forward:'+Z',pivot:'local-origin',size:to3(max.map((v,i)=>v-min[i])),min,max,measuredMin,measuredMax,footprint,clearance,maxSlopePct:p.slope,habitat:p.habitat,lod:{near:p.near,hide:p.hide},cost,variants:[0,1,2,3],event:{modes:p.modes,kind:p.use,required:n==='raceFinishCloth'?common:[...common,'offRoad']},source:'vRide original period-inspired design, not an archival reconstruction',license:'vRide repository'};
 if(n==='raceSpectator'){item.dependencies=roles.map(role=>'yorkshire.1940.'+role);item.animations=['in-place rest','intermittent bounded arm wave (near)','existing head motion'];item.pivots=['ResidentArm_L','ResidentArm_R','Head'];item.event.required=[...common,'sweptClear','offRoad'];item.roleByVariant=roles;item.wardrobeVariants=[0,1,2,3];item.event.minRoadClearance=1.5;}
 if(n==='raceMileBoard'){item.distanceMarkers=periodDistanceMarkers();item.event.required=[...common,'offRoad','closedCourse','exactImperialStation'];}
 if(n==='raceClubNotice')item.event.required=[...common,'offRoad','privatePremises'];
 if(n==='raceRopeBarrier'||n==='raceTimberBarrier'||n==='raceBunting'){item.event.required=[...common,'offRoad','continuousBoundaryClear','parallelToVerge','allSupportContacts'];item.event.minRoadClearance=1.5;}
 if(n==='raceFinishCloth'){
  // Keep full conservative rectangle for generic queries, but only a separate span adapter may mount this.
  item.event.required=[...common,'closedCourse','bothSupportsReserved','spanHeadroomChecked','entireRoadClear','allSupportContacts'];item.event.genericRoadsidePlacement=false;item.event.fictionalClosedCourseOnly=true;
  item.span={axis:'+X',clearWidth:7.60,minLocalHeadroom:4.82,supports:[{min:[-4.160,-.76],max:[-3.800,.76]},{min:[3.800,-.76],max:[4.160,.76]}],maxSupportHeightDelta:.03,requireMinRoadMarginEachSide:0.35};
 }
 assets.push(item);
 }}finally{race.dispose();await kit.dispose();}
const manifest={schema:'vride.herriot-period-race.v1',extensionOf:'manifest.json',region:base.region,year:1940,units:'metres',up:'+Y',assetPrefix:'yorkshire.1940.',sourceContext:{historicalOpenRoad:'Individual-against-clock time trials, not public mass-start road racing; all temporary event dressing opt-in.',distanceSigns:'Temporary imperial markers on an approved closed site only. From May 1940 public direction/distance markings were removed.'},assets};
const out=JSON.stringify(manifest,null,2)+'\n';
if(process.argv.includes('--check')){if(readFileSync(file,'utf8').replace(/\r\n/g,'\n')!==out)throw Error('Stale manifest');console.log(`Period race manifest verified (${assets.length} models)`);}else{writeFileSync(file,out);console.log(`Period race manifest written (${assets.length} models)`);}
