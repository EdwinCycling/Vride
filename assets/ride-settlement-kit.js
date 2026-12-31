import {createVillageKit,squareFurnitureLayout} from './landscape-objects/village-kit.mjs';
import {localPoint,tagPlacement} from './landscape-objects/placement-engine.mjs';
import { GABLE_PROFILES, leuvenHouseDesign } from './leuven-house-design.js?v=1';
import { civicArchetype, buildingPalette } from './settlement-architecture-variation.js?v=4';
import { createBorderlandsSlateMaterial, decorateBorderlandsRoof } from './borderlands-roof.mjs?v=1';
import { createBorderlandsWindowMaterial } from './borderlands-window.mjs?v=1';

// Regional composition follows shared road sections; each appearance therefore
// remains the same in solo, reverse, time trials and combination rides.
export const SETTLEMENT_ZONES=Object.freeze([
 ['pienza-route',.10,'italy','hamlet'],['pienza-route',.46,'italy','farm'],['pienza-route',.76,'italy','village'],
 ['pienza-close',.47,'italy','farm'],['tuesday-flanders-route',.30,'lowlands','farm'],
 ['tuesday-flanders-route',.20,'lowlands','kwaremont'],
 ['flanders-net-link-0',.48,'lowlands','village'],
 ['flanders-net-link-1',.50,'lowlands','farm'],
 ['flanders-net-link-3',.48,'lowlands','village'],
 ['flanders-net-link-5',.48,'lowlands','farm'],
 ['flanders-net-cross-west',.55,'lowlands','farm'],
 ['flanders-net-cross-south',.52,'lowlands','hamlet'],
 ['flanders-net-farm-a-lane',.70,'lowlands','farm'],
 ['flanders-net-farm-b-lane',.70,'lowlands','farm'],
 ['flanders-net-farm-c-lane',.70,'lowlands','farm'],['tuesday-border-route',.38,'borderlands','farm'],
 ['leuven-to-tuesday-flanders',.60,'lowlands','industry'],
 ['coast-west',.53,'lowlands','village'],['coast-west',.37,'lowlands','industry'],['coast-east',.20,'lowlands','industry'],
 ['coast-to-track',.55,'paris','village'],['east-bay-to-pine-trailhead',.30,'paris','hamlet'],
 ['greenfell-climb',.36,'lowlands','farm'],['greenfell-descent',.64,'lowlands','farm'],
 ['pine-trailhead-to-hill',.24,'lowlands','farm'],
 // Only the first traversal gets settlement stations; later GPX passes reuse
 // the same physical road and see its buildings again rather than duplicating them.
 ['tuesday-border-route',.09,'borderlands','hamlet'],
 ['tuesday-border-route',.23,'borderlands','farm'],
 ['tuesday-border-route',.49,'borderlands','village'],
 ['tuesday-border-close',.44,'borderlands','farm']
]);
// Connection rides are actual scenery regions, not empty transfer roads. Keep
// placement tied to the physical edge, never to the selected itinerary or direction.
const CONNECTOR_SCENES=Object.freeze({
  'coast-to-track':[[.24,'lowlands','farm'],[.82,'lowlands','hamlet']],
  'alpine-junction-to-stelvio-gate':[[.46,'borderlands','farm']],
  'stelvio-gate-to-hill':[[.42,'lowlands','farm']],
  'east-bay-to-pine-trailhead':[[.73,'lowlands','farm']],
  'pine-trailhead-to-hill':[[.73,'lowlands','hamlet']],
  'hill-to-bay':[[.46,'lowlands','village']],
  'bay-to-coast-start':[[.26,'lowlands','hamlet'],[.72,'lowlands','farm']],
  'leuven-to-tuesday-flanders':[[.22,'lowlands','hamlet']],
  'tuesday-flanders-to-border':[[.30,'lowlands','farm'],[.71,'borderlands','village']],
  'border-finish-to-pienza-low':[[.24,'borderlands','farm'],[.72,'italy','hamlet']],
  // The retired long eastern gateway is now a 429m junction stub, too short for a settlement.
  // Transfer its farm to the outbound road and the Italian hamlet to the shared trunk.
  'border-start-outbound-to-pienza':[[.24,'borderlands','farm'],[.67,'borderlands','hamlet']],
  'border-pienza-common-north':[[.18,'borderlands','farm'],[.44,'borderlands','hamlet'],[.71,'italy','farm'],[.90,'italy','hamlet']],
  'border-pienza-common-tail':[], // steep ridge: open landscape, no manufactured flat village site
  'border-pienza-entry-south':[[.31,'italy','village']],
  'border-pienza-return-south':[[.72,'italy','farm']],
  'border-return-north-branch':[[.42,'borderlands','farm']],
  'bay-to-pienza-high':[[.16,'lowlands','farm'],[.43,'borderlands','hamlet'],[.66,'italy','farm'],[.86,'italy','village']],
  'tuesday-border-to-pienza':[[.32,'borderlands','farm'],[.72,'italy','hamlet']],
  'pienza-to-leuven':[[.28,'italy','farm'],[.72,'lowlands','hamlet']],
  'alpine-junction-to-gpx-gateway':[[.27,'borderlands','farm'],[.73,'italy','hamlet']]
});
export function connectorSettlementZones(segments,existing=SETTLEMENT_ZONES){
  const out=[];
  for(const s of segments||[]){
    if(!['connector','gpx-connector'].includes(s.kind)||s.from===s.to||s.logicalOnly||s.id.endsWith('-close')||s.lengthMeters<1500)continue;
    const existingFractions=existing.filter(r=>r[0]===s.id).map(r=>r[1]);
    const style=/pienza|toscana|italy/i.test(s.id)?'italy':/border|stelvio/i.test(s.id)?'borderlands':'lowlands';
    const choices=CONNECTOR_SCENES[s.id]??[[.50,style,'farm']];
    for(const [fraction,regionalStyle,type] of choices){
      // A village needs approach/departure space. Existing settlements win over new optional sites.
      if(Math.min(fraction,1-fraction)*s.lengthMeters<350||existingFractions.some(f=>Math.abs(f-fraction)*s.lengthMeters<950))continue;
      if(out.some(([id,f])=>id===s.id&&Math.abs(f-fraction)*s.lengthMeters<950))continue;
      out.push([s.id,fraction,regionalStyle,type]);
    }
  }
  return out;
}

const palette={italy:[0xc8876e,0xd3a778,0xbfa482,0xc3a490],lowlands:[0xa66855,0xb58a65,0x93634d,0x8c5848],paris:[0xd6c4a6,0xc8b79c,0xbbb2a4,0xd9cbb4],borderlands:[0xa59c86,0x8e8d80,0xb1a58f,0x998e7c]};
const widthByKind={house:6.1,barn:9.2,works:12.9,tower:4.7,square:6,civic:8.2};
const depthByKind={house:6,barn:7.3,works:8.8,tower:4.7,square:6,civic:7.2};
function place(p,side,out,along=0){return{x:p.x-p.tz*side*out+p.tx*along,z:p.z+p.tx*side*out+p.tz*along};}
// Bounding-axis rejection is exact for separated circles; keep the original
// hypot test within a microscopic outward margin of the boundary.
function lotOverlap(dx,dz,limit){if(Math.abs(dx)>limit+1e-6||Math.abs(dz)>limit+1e-6)return false;return Math.hypot(dx,dz)<limit;}
// All boot ground/road inputs are immutable. If the running maximum minus
// minimum already fails the authored slope rule, no further probe can rescue
// the lot. Accepted lots still evaluate every required original footprint.
function lotHeightBounds(ground,p,range,centerLimit){
 let floor=-Infinity,base=Infinity,first=true;
 return {add(q){const h=Number(ground(q.x,q.z));if(!Number.isFinite(h))return false;
   if(first){first=false;if(Math.abs(h-p.y)>centerLimit)return false;}
   floor=Math.max(floor,h);base=Math.min(base,h);return floor-base<=range;},
   get floor(){return floor;},get base(){return base;}};
}
// Append the newly softened valley after all old and connector settlements, so
// their deterministic side/architecture indices never change.
export const PIENZA_VALLEY_HAMLET=Object.freeze(['pienza-route',.30,'italy','hamlet']);
// Authored Alpine hamlet, attached to its physical native loop edge (not a GPX claim).
export const ALPINE_VALLEY_HAMLET=Object.freeze(['alpine-valley-native-a-b',.56,'alpine','hamlet']);
export const ALPINE_VALLEY_FARM=Object.freeze(['alpine-valley-native-b-a',.35,'alpine','farm']);
export const ALPINE_VALLEY_CHAPEL=Object.freeze(['alpine-valley-native-a-b',.81,'alpine','landmark']);
export function planSettlementKit({samples,ground,near,isWater,segments,zones=segments?[...SETTLEMENT_ZONES,...connectorSettlementZones(segments),PIENZA_VALLEY_HAMLET,ALPINE_VALLEY_HAMLET,ALPINE_VALLEY_FARM,ALPINE_VALLEY_CHAPEL]:[...SETTLEMENT_ZONES,PIENZA_VALLEY_HAMLET,ALPINE_VALLEY_HAMLET,ALPINE_VALLEY_FARM,ALPINE_VALLEY_CHAPEL]}){
 const byId=new Map(),placed=[],sets=[];
 for(const point of samples){
  if(!byId.has(point.segmentId))byId.set(point.segmentId,[]);
  byId.get(point.segmentId).push(point);
 }
 for(let z=0;z<zones.length;z++){
  const [id,fraction,style,type,siteOptions]=zones[z], line=byId.get(id);
  if(!line||line.length<6)continue;
  if(siteOptions&&(!Array.isArray(siteOptions.setbacks)||!siteOptions.setbacks.length||siteOptions.setbacks.some(n=>!Number.isFinite(n)||n<0||n>20)||!Number.isFinite(siteOptions.entryVergeOffset)||siteOptions.entryVergeOffset<5.95||siteOptions.entryVergeOffset>12))continue;
  const start=line[0].segmentProgressMeters,last=line.at(-1).segmentProgressMeters,desired=start+(last-start)*fraction;
  const scan=line.filter(p=>Math.abs(p.segmentProgressMeters-desired)<(type==='industry'?580:430))
    .filter((_,j)=>j%3===0).sort((a,b)=>Math.abs(a.segmentProgressMeters-desired)-Math.abs(b.segmentProgressMeters-desired)).slice(0,55);
  const roles=type==='landmark'?[['civic',0,19]]:type==='farm'?[['house',0,20],['barn',-13,28]]:type==='industry'?[['works',0,23],['barn',19,26],['house',-21,23]]
    :type==='hamlet'?[['house',-12,13],['house',0,14],['square',13,13],['house',24,18],['barn',23,30]]
    :[['house',-26,15],['house',-16,14],['house',-6,13],['square',7,13],['house',20,14],['house',32,15],['house',25,27],['house',-18,29],...(style==='italy'?[['tower',10,25]]:[])];
  let best;
  for(const p of scan){
   if(type==='landmark'&&Math.min(p.segmentProgressMeters-start,last-p.segmentProgressMeters)<125)continue;
   for(const side of z%2?[1,-1]:[-1,1]){
    for(const setback of siteOptions?.setbacks??[0,5,11,20]){
     const valid=[];
     for(let i=0;i<roles.length;i++){
      const [kind,along,across]=roles[i],variety=(z+i)%4;
      const alpine=style==='alpine',w=alpine&&kind==='house'?[7.2,8.0,6.6,7.6][variety]:alpine&&kind==='barn'?9.5:widthByKind[kind],d=alpine&&kind==='house'?6.8:depthByKind[kind];
      const center=place(p,side,across+setback,along),radius=Math.hypot(w/2+(alpine?.75:0),d/2+(alpine?.95:0));
      if(placed.some(q=>lotOverlap(q.x-center.x,q.z-center.z,q.radius+radius+7)))continue;
      if(valid.some(q=>lotOverlap(q.x-center.x,q.z-center.z,(q.radius+radius)*.80)))continue;
      const footprint=[[0,0],[-w/2,-d/2],[w/2,-d/2],[-w/2,d/2],[w/2,d/2]].map(([u,v])=>place(p,side,across+setback+v,along+u));
      if(footprint.some(q=>isWater(q.x,q.z)||((near(q.x,q.z,26)?.d)??26)<(kind==='square'?5.4:7.2)))continue;
      // Reject impossible center/ordinary-corner slopes before the Alpine
      // dense roof perimeter. A valid lot still uses all original samples.
      const heights=lotHeightBounds(ground,p,kind==='works'?2.35:1.55,type==='industry'?8:6.25);
      if(!footprint.every(q=>heights.add(q)))continue;
      if(alpine){
       // Squares originally used 5.4m for the first check and 7.2m for the
       // Alpine check. Preserve that stricter second test; other lots already
       // passed the identical first five clearance checks above.
       if(kind==='square'&&footprint.some(q=>isWater(q.x,q.z)||((near(q.x,q.z,26)?.d)??26)<7.2))continue;
       let ok=true;
       for(let u=-w/2-.75;ok&&u<=w/2+.75+.01;u+=.65)for(let v=-d/2-.95;v<=d/2+.95+.01;v+=.65){
        const q=place(p,side,across+setback+v,along+u);
        if(isWater(q.x,q.z)||((near(q.x,q.z,26)?.d)??26)<7.2||!heights.add(q)){ok=false;break;}
       }
       if(!ok)continue;
      }
      const floor=heights.floor,base=heights.base;
      const yaw=Math.atan2(p.tz*side,-p.tx*side);let foundation;
      if(type==='landmark'&&kind==='civic'){
       const fw=6.75,fd=6.25,ring=[],corners=[[-fw/2,-fd/2],[fw/2,-fd/2],[fw/2,fd/2],[-fw/2,fd/2]],c=Math.cos(yaw),s=Math.sin(yaw);
       for(let j=0;j<4;j++){const a=corners[j],b=corners[(j+1)%4],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.35);for(let i=0;i<n;i++){const x=a[0]+(b[0]-a[0])*i/n,z=a[1]+(b[1]-a[1])*i/n,wx=center.x+c*x+s*z,wz=center.z-s*x+c*z,groundY=ground(wx,wz);ring.push({x,z,ground:groundY,bottom:groundY-floor-.065});}}
       if(!ring.every(q=>Number.isFinite(q.ground)&&q.bottom<=-.045&&-q.bottom<1.65))continue;
       foundation={w:fw,d:fd,ring};
      }
      valid.push({...center,y:floor,base,w,d,radius,kind,style,variety,along,across:across+setback,yaw,...(foundation?{foundation}:{})});
     }
     if(!(type==='industry'&&!valid.some(o=>o.kind==='works'))&&(!best||valid.length>best.objects.length))best={id,fraction,style,type,station:p.segmentProgressMeters,x:p.x,z:p.z,frame:{x:p.x,z:p.z,tx:p.tx,tz:p.tz},side,objects:valid};
     if(valid.length===roles.length)break;
    }
    if(best?.objects.length===roles.length)break;
   }
   if(best?.objects.length===roles.length)break;
  }
  if(best?.objects.length>=(type==='landmark'?1:2)&&(style!=='alpine'||type==='landmark'||type==='farm'||(best.objects.filter(o=>o.kind==='house').length>=2&&best.objects.some(o=>o.kind==='barn')))&&(type!=='industry'||best.objects.some(o=>o.kind==='works'))&&(type!=='farm'||best.objects.some(o=>o.kind==='barn'))){
   if(type==='village'||type==='kwaremont'){
    // Keep the existing settlement layout. Place a civic landmark visibly across
    // the road first, on the same physical station and independently screened lot.
    // If that terrain is unsuitable, try the exposed end of the house row rather
    // than hide it behind another building. Signed across is relative to the village side.
    const w=8.2,d=7.2,margin=.55,radius=Math.hypot(w/2+margin,d/2+margin);let civic=null;
    const p=line.find(q=>q.segmentProgressMeters===best.station);
    if(p)for(const [across,along] of [[-18,8],[-22,8],[-26,8],[-20,-12],[-24,22],[19,-48],[22,52],[24,-48],[24,52],[38,-8]]){
     const sign=Math.sign(across),side=best.side*sign,dist=Math.abs(across),center=place(p,side,dist,along);
     const footprint=[[0,0],[-w/2-margin,-d/2-margin],[w/2+margin,-d/2-margin],[-w/2-margin,d/2+margin],[w/2+margin,d/2+margin]].map(([u,v])=>place(p,side,dist+v,along+u));
     if(footprint.some(q=>isWater(q.x,q.z)||((near(q.x,q.z,26)?.d)??26)<7.2))continue;
     // Floor uses actual lot corners; the margin is tested for clearance and nearby slope.
     const corners=[[0,0],[-w/2,-d/2],[w/2,-d/2],[-w/2,d/2],[w/2,d/2]].map(([u,v])=>place(p,side,dist+v,along+u));
     const heights=corners.map(q=>ground(q.x,q.z));
     // A narrow retaining-wall foundation follows the true terrain perimeter in
     // the building's own coordinates. It is not a flat floating platform.
     const fw=6.75,fd=6.25,ring=[];
     const cornersLocal=[[-fw/2,-fd/2],[fw/2,-fd/2],[fw/2,fd/2],[-fw/2,fd/2]];
     for(let i=0;i<4;i++){const a=cornersLocal[i],b=cornersLocal[(i+1)%4],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.45);
      for(let j=0;j<n;j++){const x=a[0]+(b[0]-a[0])*j/n,z=a[1]+(b[1]-a[1])*j/n,q=place(p,side,dist-z,along-x*side);ring.push({x,z,ground:ground(q.x,q.z)});}}
     const supported=ring.map(q=>q.ground),floor=Math.max(...heights,...supported),base=Math.min(...heights,...supported);
     if(![...heights,...supported].every(Number.isFinite)||floor-base>1.55||Math.abs(heights[0]-p.y)>6.25||footprint.some(q=>{const h=ground(q.x,q.z);return !Number.isFinite(h)||Math.abs(h-floor)>2.0;}))continue;
     const foundation={w:fw,d:fd,ring:ring.map(q=>({...q,bottom:q.ground-floor-.065}))};
     if(placed.some(q=>lotOverlap(q.x-center.x,q.z-center.z,(q.radius??Math.hypot(q.w/2,q.d/2))+radius+1.5))||best.objects.some(q=>lotOverlap(q.x-center.x,q.z-center.z,(q.radius??Math.hypot(q.w/2,q.d/2))+radius+1.5)))continue;
     civic={...center,y:floor,base,w,d,radius,kind:'civic',style,variety:(z+best.objects.length)%4,along,across,station:best.station,foundation,yaw:Math.atan2(p.tz*side,-p.tx*side)};break;
    }
    if(civic){best.objects.push(civic);placed.push(civic);}
   }
   best.yard=planSettlementYard(best,{ground,near,isWater,entryVergeOffset:siteOptions?.entryVergeOffset});
   sets.push(best);placed.push(...best.objects.filter(o=>o.kind!=='civic'));
  }
 }
 return sets;
}
// Visual only. Every strip is accepted end-to-end before it can enter the scene.
export function planSettlementYard(site,{ground,near,isWater,entryVergeOffset=5.95}){
 const local=(u,v)=>place(site.frame,site.side,v,u);
 const paths=[], plants=[], fences=[];
 const blockers=site.objects.filter(o=>o.kind!=='square');
 const clear=(q,min=5.1)=>!isWater(q.x,q.z)&&((near(q.x,q.z,26)?.d)??26)>=min;
 const overlaps=(u,v,exempt)=>blockers.some(o=>o!==exempt&&Math.abs(u-o.along)<o.w/2+.24&&Math.abs(v-o.across)<o.d/2+.24);
 function path(a,b,width,kind,exempt){
  const du=b[0]-a[0],dv=b[1]-a[1],d=Math.hypot(du,dv);
  if(d<.38)return false;
  const n=Math.ceil(d/.48), nx=-dv/d*width/2, nz=du/d*width/2, sections=[];
  for(let i=0;i<=n;i++){
   const u=a[0]+du*i/n,v=a[1]+dv*i/n;
   const samples=[[-1,0],[0,0],[1,0]].map(([k])=>{
    const lx=u+nx*k,lz=v+nz*k,q=local(lx,lz);
    return {...q,y:ground(q.x,q.z)+.065,ok:clear(q)&&!overlaps(lx,lz,exempt)};
   });
   if(samples.some(p=>!p.ok||!Number.isFinite(p.y)))return false;
   if(i&&samples.some((p,j)=>Math.abs(p.y-sections.at(-1)[j].y)>1.05))return false;
   sections.push(samples);
  }
  paths.push({kind,width,sections});return true;
 }
 const homes=site.objects.filter(o=>o.kind==='house');
 const front=homes.filter(o=>o.across<=Math.min(...homes.map(x=>x.across))+7);
 const square=site.objects.find(o=>o.kind==='square');
 const works=site.objects.find(o=>o.kind==='works');
 const civic=site.objects.find(o=>o.kind==='civic');
 if(civic){const sign=Math.sign(civic.across),edge=civic.across-sign*(civic.d/2+.24),verge=sign*7.7;
  path([civic.along,edge],[civic.along,verge],1.45,'civic-entry',civic);
 }
 if(works){
  const v=works.across-works.d/2-.16;
  path([works.along-works.w*.43,v-1.6],[works.along+works.w*.43,v-1.6],3.05,'loading',works);
  for(const barn of site.objects.filter(o=>o.kind==='barn')){
   const bv=barn.across-barn.d/2-.23;
   if(path([works.along+works.w*.40,v-1.6],[barn.along,bv],2.20,'service',null))break;
  }
 }
 let lane=null;
 if(front.length&&site.type!=='farm'&&site.type!=='industry'){
  const lo=Math.min(...front.map(o=>o.along))-4.1,hi=Math.max(...front.map(o=>o.along))+4.1;
  const edge=Math.min(...front.map(o=>o.across-o.d/2));
  for(const v of [edge-2.55,edge-3.85,edge-1.85]){
   if(path([lo,v],[hi,v],site.style==='paris'?2.50:2.05,'walk')){lane={lo,hi,v};break;}
  }
  if(lane){
   const {lo,hi,v}=lane;
   for(const u of [lo+.5,hi-.5,(lo+hi)/2]){
    if(path([u,v],[u+(u>hi-3?-.8:.8),entryVergeOffset],2.30,'entry'))break;
   }
   if(square)path([square.along,lane.v],[square.along,square.across-square.d/2+.1],2,'court');
  }
 }
 for(const o of homes){
  const frontEdge=o.across-o.d/2, door=o.along-.32;
  const includeBorder=lane?Math.max(lane.v+1.32,frontEdge-2.9):frontEdge-2.15;
  if(lane&&o.across>Math.min(...front.map(x=>x.across))+7){
   for(const alley of [o.along-o.w*.56,o.along+o.w*.56]){
    const before=paths.length;
    if(path([door,frontEdge-.15],[alley,frontEdge-.89],.93,'door',o)&&path([alley,frontEdge-.89],[alley,lane.v],1.28,'alley'))break;
    paths.length=before;
   }
  }else if(!works){
   const end=lane?.v??Math.max(6.6,frontEdge-4.3);
   path([door,frontEdge-.19],[door,end],site.style==='paris'?1.26:1.04,'door',o);
  }
  for(const side of [-1,1]){
   const u1=door+side*.78,u2=o.along+side*o.w*.47,v=includeBorder;
   const count=3+o.variety;
   const mode=(site.style==='italy'||site.style==='borderlands')?'wall':site.style==='paris'?'rail':'hedge';
   for(let j=0;j<count;j++){
    const u=u1+(u2-u1)*j/(count-1),q=local(u,v),h=ground(q.x,q.z);
    if(clear(q,5.8)&&!overlaps(u,v,o)&&Number.isFinite(h))
     fences.push({...q,y:h,yaw:o.yaw,mode,tone:o.variety});
   }
   for(let j=0;j<2+(o.variety===2);j++){
    const u=o.along+side*(1.15+j*.62),v=frontEdge-.72-.35*((o.variety+j)%2),q=local(u,v),h=ground(q.x,q.z);
    if(clear(q,6.1)&&!overlaps(u,v,o)&&Number.isFinite(h))
     plants.push({...q,y:h,style:site.style,type:site.style==='paris'?'planter':o.variety%2?'flower':'shrub',tone:o.variety+j});
   }
  }
 }
 return {paths,plants,fences};
}
// Only the confirmed authored Borderlands hamlet square can opt into this
// additional furniture. Recheck the actual planned access paths and physical
// lots in square-local coordinates; a later layout change fails closed.
export function borderlandsHamletFountainLayout(site,o){
 const base=squareFurnitureLayout(o.w,o.d);
 if(site.id!=='tuesday-border-route'||site.style!=='borderlands'||site.type!=='hamlet'||site.fraction!==.09||o.kind!=='square'||!site.yard||![o.x,o.z,o.y,o.yaw].every(Number.isFinite)||!Array.isArray(site.objects)||!Array.isArray(site.yard.paths)||!Array.isArray(site.yard.plants)||!Array.isArray(site.yard.fences))return base;
 const layout=squareFurnitureLayout(o.w,o.d,{fountain:true}),f=layout.find(p=>p.kind==='fountain');if(!f)return base;
 const c=Math.cos(o.yaw),s=Math.sin(o.yaw),local=p=>({x:c*(p?.x-o.x)-s*(p?.z-o.z),z:s*(p?.x-o.x)+c*(p?.z-o.z)}),
  minX=f.x-f.width/2-.15,maxX=f.x+f.width/2+.15,minZ=f.z-f.depth/2-.15,maxZ=f.z+f.depth/2+.15;
 const intersects=(points,r=0)=>{if(!points.length||points.some(p=>![p.x,p.z].every(Number.isFinite)))return true;return Math.min(...points.map(p=>p.x))-r<=maxX&&Math.max(...points.map(p=>p.x))+r>=minX&&Math.min(...points.map(p=>p.z))-r<=maxZ&&Math.max(...points.map(p=>p.z))+r>=minZ;};
 for(const path of site.yard.paths){const sections=path.sections;if(!Array.isArray(sections)||!sections.length||sections.some(row=>!Array.isArray(row)||!row.length))return base;for(let i=0;i<sections.length;i++){const points=[...sections[i],...(sections[i+1]??[])].map(local);if(intersects(points))return base;}}
 for(const p of [...site.yard.plants,...site.yard.fences])if(intersects([local(p)],.45))return base;
 for(const other of site.objects)if(other!==o){if(![other.x,other.z,other.w,other.d].every(Number.isFinite))return base;const radius=other.radius??Math.hypot(other.w,other.d)/2;if(!Number.isFinite(radius)||intersects([local(other)],radius+.1))return base;}
 return layout;
}
export function mountSettlementKit(T,scene,sets,report){
 const sharedVillageFurniture=createVillageKit(T);
 const root=new T.Group();root.name='Sleutelstad buildings across shared vRide routes';scene.add(root);
 const stored=new Map(),modelCache=new Map(),mats=new Map(),errors=[],animatedFountains=[];
 const loads=new Set();
 const box=new T.BoxGeometry(1,1,1), color=(c)=>{
  if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.92}));
  return mats.get(c);
 };
 const prism=new T.BufferGeometry();
 prism.setAttribute('position',new T.Float32BufferAttribute([-0.5,0,-0.5, .5,0,-.5, 0,1,-.5, -.5,0,.5, .5,0,.5, 0,1,.5],3));
 prism.setIndex([2,1,0,3,4,5,2,0,3,3,5,2,1,2,5,5,4,1,0,1,4,4,3,0]);prism.computeVertexNormals();
 const hipRoof=new T.BufferGeometry();hipRoof.setAttribute('position',new T.Float32BufferAttribute([-.5,0,-.5,.5,0,-.5,.5,0,.5,-.5,0,.5,0,1,-.28,0,1,.28],3));hipRoof.setIndex([0,1,4,1,2,5,1,5,4,2,3,5,3,0,4,3,4,5]);hipRoof.computeVertexNormals();
 function shape(g,geo,material,x,y,z,w,h,d){
  const m=new T.Mesh(geo,color(material));m.scale.set(w,h,d);m.position.set(x,y,z);m.receiveShadow=true;g.add(m);return m;
 }
 const cube=(g,c,x,y,z,w,h,d)=>shape(g,box,c,x,y,z,w,h,d);
 let borderlandsGlass;
 function borderlandsWindow(g,x,y,z,w,h,d){
  borderlandsGlass??=createBorderlandsWindowMaterial(T);
  const mesh=new T.Mesh(box,borderlandsGlass);mesh.name='Borderlands divided window glass';mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.receiveShadow=true;g.add(mesh);
 }
 let stoneTexture,stoneReady=false;const stoneMats=new Map();
 function applyStoneTexture(mat){mat.map=stoneTexture;mat.bumpMap=stoneTexture;mat.needsUpdate=true;}
 function stoneMaterial(c){
  if(!stoneTexture){
   // Until the existing image arrives, preserve the building's stone color instead
   // of assigning an incomplete black GPU texture. Failed loads retain that fallback.
   stoneTexture=new T.TextureLoader().load(new URL('./borderlands-masonry.webp',import.meta.url).href,()=>{
    stoneReady=true;for(const mat of stoneMats.values())applyStoneTexture(mat);
   },undefined,()=>{errors.push('Borderlands masonry texture unavailable; using wall color');inspect();});
   stoneTexture.wrapS=stoneTexture.wrapT=T.RepeatWrapping;stoneTexture.repeat.set(2,1.65);
   stoneTexture.colorSpace=T.SRGBColorSpace;stoneTexture.anisotropy=4;
  }
  if(!stoneMats.has(c)){const mat=new T.MeshStandardMaterial({color:c,roughness:.96,bumpScale:.043});if(stoneReady)applyStoneTexture(mat);stoneMats.set(c,mat);}
  return stoneMats.get(c);
 }
 function stoneWalls(g,c,w,h,d){const mesh=new T.Mesh(box,stoneMaterial(c));mesh.scale.set(w,h,d);mesh.position.y=h/2;mesh.receiveShadow=true;g.add(mesh);}
 const roofGeometries=new Map(),slateMats=new Map();let slateMap;
 function borderlandsRoof(g,original,roof,wall,w,h,d,wallHeight){
  const hip=original===hipRoof,key=[hip,w,h,d,wallHeight].join(':');
  if(!roofGeometries.has(key))roofGeometries.set(key,decorateBorderlandsRoof(T,original,{width:w,height:h,depth:d,wallHeight,hip}));
  if(!slateMats.has(roof)){const mat=createBorderlandsSlateMaterial(T,roof,slateMap);slateMap=mat.map;slateMats.set(roof,mat);}
  const mesh=new T.Mesh(roofGeometries.get(key),[slateMats.get(roof),stoneMaterial(wall)]);
  mesh.name='Borderlands slate and stone gables';mesh.scale.set(w,h,d);mesh.position.y=wallHeight;mesh.receiveShadow=true;g.add(mesh);
 }
 function civicBase(g,o){
  const {w,d,ring}=o.foundation,verts=[],uv=[],ix=[];let along=0;
  for(let i=0;i<=ring.length;i++){const q=ring[i%ring.length],prev=ring[(i+ring.length-1)%ring.length];if(i)along+=Math.hypot(q.x-prev.x,q.z-prev.z);
   verts.push(q.x,0,q.z,q.x,q.bottom,q.z);uv.push(along/3,0,along/3,q.bottom/1.4);
   if(i){const a=(i-1)*2,b=i*2;ix.push(a,b,a+1,b,b+1,a+1);}}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,stoneMaterial(o.style==='borderlands'?0x99978c:0xb4a38d));mesh.receiveShadow=true;g.add(mesh);cube(g,0xaaa18e,0,-.035,0,w,.07,d);
 }

 const inspect=()=>report?.({planned:sets.map(({id,type,style,station,objects,yard})=>({id,type,style,station,count:objects.length,kinds:objects.map(o=>o.kind),paths:yard.paths.map(p=>p.kind),gardens:yard.plants.length,civics:objects.filter(o=>o.kind==='civic').map(o=>({x:o.x,z:o.z,y:o.y,across:o.across,station:o.station,archetype:civicArchetype({id,style,station,type}),samples:o.foundation?.ring.length??0,foundationMaxDepth:Math.max(...(o.foundation?.ring.map(q=>-q.bottom)??[0])),foundationEmbedMin:Math.min(...(o.foundation?.ring.map(q=>q.ground-o.y-q.bottom)??[0]))}))})),models:[...loads],active:[...stored].filter(([,g])=>g.visible).map(([z])=>z.id+':'+z.type),problems:errors.slice()});
 let loader;
 function insert(parent,filename,{x=0,y=0,z=0,w,h,d}){
  if(!modelCache.has(filename)){
   loader||=import('three/addons/loaders/GLTFLoader.js').then(({GLTFLoader})=>new GLTFLoader());
   const source=new URL('./settlement-kit/'+filename+'.glb',import.meta.url);
   modelCache.set(filename,loader.then(l=>l.loadAsync(source.href)).then(({scene:model})=>{
    const b=new T.Box3().setFromObject(model);return {model,size:b.getSize(new T.Vector3()),center:b.getCenter(new T.Vector3()),base:b.min.y};
   }).catch(error=>{errors.push(filename+': '+String(error));return null;}));
  }
  modelCache.get(filename).then(ref=>{
   if(!ref)return;
   const node=ref.model.clone(true), {size:s,center:c,base}=ref;
   node.scale.set(w?w/Math.max(.05,s.x):1,h?h/Math.max(.05,s.y):1,d?d/Math.max(.05,s.z):1);
   node.position.set(x-c.x*node.scale.x,y-base*node.scale.y,z-c.z*node.scale.z);
   node.traverse(m=>{if(m.isMesh){m.receiveShadow=true;m.castShadow=false;}});
   parent.add(node);loads.add(filename);inspect();
  });
 }
 function buildYards(site,g){
  const {paths,plants,fences}=site.yard;
  const stoneBy={alpine:[0x928779,0x867969],lowlands:[0x86715d,0x897761],italy:[0xc4a981,0x9d8b72],paris:[0x948b82,0x7d7772],borderlands:[0x969185,0x8a867b]};
  const verts=[],colors=[],ix=[],paint=new T.Color(),widthFor=f=>f.mode==='rail'?.15:f.mode==='wall'?.47:.52;
  for(const p of paths){
   const base=verts.length/3, main=stoneBy[site.style][p.kind==='service'||p.kind==='loading'?1:0];
   for(let i=0;i<p.sections.length;i++)for(let j=0;j<3;j++){
    const q=p.sections[i][j];verts.push(q.x,q.y,q.z);
    const variation=.95+.08*Math.sin(q.x*1.63+q.z*3.47);
    paint.setHex(main).multiplyScalar((j===1?1.09:.93)*variation);colors.push(paint.r,paint.g,paint.b);
   }
   for(let i=1;i<p.sections.length;i++)for(let j=0;j<2;j++){
    const a=base+(i-1)*3+j,b=a+1,c=a+3,d=c+1;ix.push(a,c,b,b,c,d);
   }
  }
  if(ix.length){
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(ix);geo.computeVertexNormals();
   const surface=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.92,polygonOffset:true,polygonOffsetFactor:-1}));
   surface.name='Terrain-fit paths, alleys and loading aprons';surface.receiveShadow=true;g.add(surface);
  }
  for(const f of fences){
   const w=widthFor(f),h=f.mode==='rail'?.51:f.mode==='wall'?.34:.53+(f.tone%3)*.06;
   const m=cube(g,f.mode==='rail'?0x494540:f.mode==='wall'?(site.style==='borderlands'?0x827c6e:0x93806b):0x4d612f,f.x,f.y+h/2,f.z,w,h,f.mode==='rail'?.09:.45);
   m.rotation.y=f.yaw;
   if(f.mode==='rail'){
    const bar=cube(g,0x494540,f.x,f.y+.48,f.z,.48,.042,.08);bar.rotation.y=f.yaw;
   }
  }
  const leafGeo=new T.IcosahedronGeometry(1,1), tones=[0x69783c,0x637143,0x7c8445,0x4f6339];
  for(const p of plants){
   if(p.type==='planter')cube(g,0x877363,p.x,p.y+.13,p.z,.47,.29,.45);
   const v=p.type==='planter'?.30:.20;
   shape(g,leafGeo,tones[p.tone%4],p.x,p.y+v,p.z,.29,.26,.26);
   if(p.type!=='shrub')for(const [dx,dz] of [[-.12,.06],[.09,.10],[.02,-.10]]){
    shape(g,leafGeo,p.style==='italy'?0xb36752:0xb98571,p.x+dx,p.y+v+.19,p.z+dz,.043,.039,.045);
   }
  }
 }
 function build(o,site){
  const g=new T.Group();g.name=o.style+' '+o.kind;g.position.set(o.x,o.y,o.z);g.rotation.y=o.yaw;
  const {w,d,style,kind,variety:v}=o;
  const selected=buildingPalette(style,v,kind),body=selected.wall,roof=selected.roof;
  const baseDepth=Math.max(.16,o.y-o.base+.12);
  if(kind==='civic'&&o.foundation)civicBase(g,o);else cube(g,0x8f8475,0,-baseDepth/2,0,w,baseDepth,d);
  if(kind==='square'){
   cube(g,0x9a8b76,0,.04,0,w-.12,.09,d-.12);
   const furniture=borderlandsHamletFountainLayout(site,o);
   for(const p of furniture){
     const model=sharedVillageFurniture.make(p.kind,v);model.position.set(p.x,p.y,p.z);model.scale.x=p.scaleX;
     const world=localPoint(o,p.x,p.z);tagPlacement(model,{...world,kind:p.kind,segment:site.id});
     model.name='Shared village '+p.kind;model.userData.placementLibrary='village-kit';
     if(p.rotationY!==undefined)model.rotation.y=p.rotationY;
     g.add(model);
     if(p.kind==='fountain')animatedFountains.push({model,site,x:world.x,z:world.z});
   }
   return g;
  }
  if(kind==='civic'){
   const type=civicArchetype(site);let wallFront;
   if(type==='kwaremont-church'){
    // Interpreted village church, within the terrain-screened civic footprint.
    const white=0xe0dbcb,slate=0x50575a,front=2.78;
    stoneWalls(g,white,5.18,3.88,5.55);
    shape(g,prism,slate,0,3.88,0,5.52,1.35,5.88);
    const tower=new T.Group();tower.position.set(0,0,1.89);
    stoneWalls(tower,white,1.82,8.05,1.78);g.add(tower);
    for(const y of [4.1,6.1,8.06])cube(g,0xbfb9a9,0,y,1.89,1.98,.14,1.94);
    cube(g,0x454947,0,6.93,2.80,.73,1.19,.06);
    for(const s of [-1,1])cube(g,0x454947,s*.93,6.93,1.89,.06,1.19,.70);
    shape(g,hipRoof,slate,0,8.05,1.89,2.08,1.85,2.02);
    cube(g,0xc8beaa,0,10.06,1.89,.12,.43,.12);
    cube(g,0x554435,0,1.05,front+.06,1.00,2.1,.10);
    for(const s of [-1,1])for(const z of [-1.6,-.15]){
     cube(g,0xbeb9a8,s*2.61,2.2,z,.10,1.7,.67);
     cube(g,0x566268,s*2.67,2.2,z,.045,1.44,.45);
    }
    // Brick churchyard wall and opening, kept inside the screened lot.
    for(const s of [-1,1]){
     cube(g,0x966b54,s*3.23,.38,0,.24,.76,6.12);
     cube(g,0xb08a70,s*3.23,.78,0,.30,.10,6.18);
     cube(g,0x966b54,s*2.04,.38,3.04,2.12,.76,.24);
     cube(g,0xb08a70,s*2.04,.78,3.04,2.18,.10,.30);
    }
   }else if(type==='duomo-facade'){
    // A real volumetric nave behind the authentic Sleutelstad Italian façade.
    // The frontage is kept inside the screened 8.2×7.2m civic lot.
    cube(g,0xbca88e,0,2.14,-.28,5.25,4.28,5.35);
    shape(g,prism,0x956447,0,4.28,-.28,5.62,1.34,5.62);
    insert(g,'variation/como.duomo',{x:0,y:0,z:2.56,w:5.25,h:6.54,d:.74});
    for(const side of [-1,1])for(const z of [-1.72,.05]){
      cube(g,0xe3d1b3,side*2.65,2.40,z,.08,1.75,.65);
      cube(g,0x555f60,side*2.70,2.40,z,.06,1.55,.47);
    }
   }else if(type==='loggia'){
    cube(g,0xbba27e,0,1.62,-.25,5.25,3.24,4.35);
    insert(g,'variation/como.loggia',{x:0,y:.02,z:2.05,w:4.8,h:4.6,d:.75});
    shape(g,prism,0x985e43,0,3.24,-.25,5.55,1.05,4.65);
   }else if(type==='chapel'||type==='stone-chapel'){
    const stone=type==='stone-chapel'?0x9a9585:0xbba987,slate=type==='stone-chapel'?0x4e5658:0x684b3e;
    const bodyWidth=5.18,bodyDepth=5.55,front=bodyDepth/2;
    stoneWalls(g,stone,bodyWidth,3.88,bodyDepth);
    shape(g,prism,slate,0,3.88,0,5.56,1.28,5.92);
    // A prominent square bell tower and a recognizable high steeple.
    const tower=new T.Group();tower.position.set(-1.85,0,1.5);stoneWalls(tower,stone,1.80,8.26,1.86);g.add(tower);
    for(const level of [3.80,6.12,8.27])cube(g,0xbfb4a1,-1.85,level,1.5,1.94,.13,2.0);
    cube(g,0x514b44,-1.85,6.99,2.45,.75,1.21,.06);
    for(const side of [-1,1])cube(g,0x514b44,-1.85+side*.92,6.99,1.5,.06,1.21,.72);
    shape(g,hipRoof,slate,-1.85,8.26,1.5,2.02,1.48,2.08);
    cube(g,0xe4d6bb,-1.85,10.03,1.5,.13,.62,.13);cube(g,0xe4d6bb,-1.85,10.03,1.5,.42,.13,.13);
    cube(g,0x4d4036,0,1.13,front+.04,1.20,2.26,.10);
    cube(g,0xbfb095,0,2.36,front+.07,1.6,.24,.14);
    for(const x of [-.77,.77])cube(g,0xc0b29d,x,1.16,front+.08,.15,2.34,.19);
    cube(g,0xa69b85,0,.09,front+.23,1.65,.18,.43);
    for(const side of [-1,1])for(const z of [-1.45,.25]){
      cube(g,0xd7cfb9,side*(bodyWidth/2+.025),2.04,z,.08,1.55,.60);
      cube(g,0xc8bca7,side*(bodyWidth/2+.08),2.88,z,.14,.12,.76);
      cube(g,0x536061,side*(bodyWidth/2+.078),2.04,z,.045,1.32,.42);
    }
   }else{
    // Reading room / library: attached entry, broad windows, explicit sign.
    const front=2.45;
    if(style==='borderlands')stoneWalls(g,0xb3ada0,6.35,3.90,4.90);else cube(g,style==='paris'?0xc9bca5:0xd0bea0,0,1.95,0,6.35,3.90,4.90);
    shape(g,hipRoof,style==='paris'?0x5a6369:0x694e40,0,3.90,0,6.65,1.05,5.25);
    insert(g,'variation/entree-Lite',{x:0,y:.08,z:front+.09,w:2.4,h:3.05,d:.38});
    for(const x of [-2.05,2.05]){cube(g,0xe5d6bd,x,2.05,front+.03,1.40,1.58,.10);cube(g,0x52636a,x,2.05,front+.09,1.13,1.31,.035);cube(g,0xdcccaf,x,2.05,front+.13,.055,1.30,.04);}
    cube(g,0x484441,0,3.45,front+.08,3.45,.45,.12);
    if(typeof document!=='undefined'){
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;const ctx=canvas.getContext('2d');
      ctx.fillStyle='#484441';ctx.fillRect(0,0,512,96);ctx.fillStyle='#f0e2c7';ctx.font='bold 43px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(style==='paris'?'BIBLIOTHÈQUE':style==='italy'?'BIBLIOTECA':'BIBLIOTHEEK',256,48);
      const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
      const sign=new T.Mesh(new T.PlaneGeometry(3.28,.40),new T.MeshStandardMaterial({map:texture,roughness:.8}));sign.position.set(0,3.45,front+.145);g.add(sign);
    }
   }
   return g;
  }
  if(kind==='tower'){insert(g,'como.campanile',{y:0,w:4.2,h:11.5,d:4.2});return g;}
  if(style==='alpine'&&(kind==='house'||kind==='barn')){
   // Vernacular architecture: masonry plinth, wood-clad gable, pitched roof
   // with projecting eaves, divided windows, shutters, balcony and flower boxes.
   // Different width, height, finish and use make a small settlement, not clones.
   const barn=kind==='barn',h=barn?3.4:[4.7,5.25,4.1,5.0][v],plinth=barn?1.32:2.55,wood=[0x654a34,0x806044,0x715744,0x533e2e][v],eaveX=.50,eaveZ=.55,rise=barn?2.20:[2.15,2.50,1.95,2.3][v];
   stoneWalls(g,barn?0xa9a18f:body,w,plinth,d);
   cube(g,wood,0,(h+plinth)/2,0,w,h-plinth,d);
   // Timber gable ends and two overhanging slate planes, not solid giant roof mass.
   shape(g,prism,wood,0,h,0,w,rise,d);
   for(const side of [-1,1]){
    const angle=Math.atan2(rise,w/2),span=Math.hypot(w/2+eaveX,rise*(1+2*eaveX/w));
    const slab=cube(g,roof,side*(w/4+eaveX/2),h+rise/2-rise*eaveX/w,0,span,.15,d+2*eaveZ);slab.rotation.z=-side*angle;
    for(const z of [-d/2-.25,d/2+.25]){const rafter=cube(g,0x473326,side*(w/4+eaveX/2),h+rise/2-rise*eaveX/w-.15,z,span,.15,.13);rafter.rotation.z=-side*angle;}
    cube(g,0x534031,side*(w/2+.48),h-.15,0,.13,.14,d+2*eaveZ);
   }
   cube(g,0x514539,0,h+rise+.09,0,.18,.15,d+2*eaveZ);
   // Narrow overlap boards cast readable micro shadows without texture swapping.
   for(let y=plinth+.16;y<h-.06;y+=.30)for(const z of [-d/2-.012,d/2+.012])cube(g,wood===0x533e2e?0x46342a:0x5d4935,0,y,z,w,.032,.035);
   for(const side of [-1,1])for(let y=plinth+.16;y<h-.06;y+=.30)cube(g,0x5b4634,side*(w/2+.013),y,0,.036,.035,d);
   const facade=d/2,shutter=[0x52654d,0x794634,0x46584b,0x694e37][v];
   const window=(x,y,z,back=false)=>{const sign=back?-1:1;cube(g,0xd4cabc,x,y,z,1.08,1.28,.13);cube(g,0x344c55,x,y,z+sign*.077,.83,1.02,.04);cube(g,0xcac0a8,x,y,z+sign*.105,.042,1.01,.035);cube(g,0xcac0a8,x,y,z+sign*.109,.83,.041,.035);for(const q of [-1,1]){cube(g,shutter,x+q*.77,y,z,.42,1.22,.11);for(let sy=-.42;sy<=.43;sy+=.15)cube(g,0x685c49,x+q*.77,y+sy,z+sign*.06,.36,.027,.02);}cube(g,0x887968,x,y-.66,z+sign*.084,1.21,.12,.24);};
   if(barn){cube(g,0x4e3b2b,0,1.43,facade+.07,3.35,2.86,.13);for(let x=-1.5;x<=1.5;x+=.3)cube(g,0x6a523b,x,1.43,facade+.15,.037,2.78,.036);for(const q of [-1,1]){const brace=cube(g,0x805f42,q*.79,1.43,facade+.20,.12,3,.11);brace.rotation.z=q*.33;}cube(g,0x4f4130,0,h-.30,facade+.09,1.4,.60,.13);}
   else{
    cube(g,0x4c392b,.34,1.08,facade+.07,1.05,2.16,.14);cube(g,0xc3b69f,.34,2.24,facade+.10,1.28,.13,.19);
    for(const x of [-.24,.92])cube(g,0xc3b69f,x,1.07,facade+.12,.11,2.14,.20);
    cube(g,0xc3b69f,.34,.06,facade+.25,1.28,.12,.38);cube(g,0xc3b69f,.72,1.10,facade+.16,.075,.09,.055);
    // Side elevations carry real apertures too, oriented outwards rather than
    // repeating billboard fronts. Gutters/drains provide a readable eave edge.
    for(const side of [-1,1]){
      const flank=side*(w/2+.067);for(const z of [-d*.24,d*.24])for(const y of [1.50,plinth+.75]){
       cube(g,0xd4cabc,flank,y,z,.13,1.16,.95);cube(g,0x344c55,flank+side*.078,y,z,.04,.91,.72);
       cube(g,0xcac0a8,flank+side*.107,y,z,.035,.92,.039);cube(g,0xcac0a8,flank+side*.109,y,z,.035,.038,.72);
       cube(g,0x887968,flank+side*.085,y-.61,z,.21,.10,1.10);
       for(const q of [-1,1])cube(g,shutter,flank,y,z+q*.65,.095,1.12,.36);
      }
      cube(g,0x534031,side*(w/2+.48),h-.15,0,.14,.12,d+1.07);
      cube(g,0x534031,side*(w/2+.087),h*.49,-d/2+.13,.105,h-.24,.105);
    }
    for(const x of [-w*.30,w*.30]){window(x,1.44,facade+.07);window(x,plinth+.76,facade+.07);window(x,plinth+.76,-facade-.07,true);}
    const balcony=v!==2,by=plinth-.04,bw=w*.70;
    if(balcony){cube(g,wood,0,by,facade+.36,bw,.22,.79);cube(g,0x4b3828,0,by+.84,facade+.72,bw,.12,.11);for(let x=-bw/2+.07;x<bw/2;x+=.26)cube(g,wood,x,by+.43,facade+.72,.075,.79,.07);for(const side of [-1,1]){cube(g,wood,side*(bw/2-.07),by+.84,facade+.37,.11,.12,.77);cube(g,0x6c4a31,side*bw*.30,by+.75,facade+.76,1.05,.25,.25);for(let i=0;i<5;i++){cube(g,0x527045,side*bw*.30-.39+i*.18,by+.91,facade+.78,.20,.17,.18);cube(g,i%2?0xa85a59:0xcc8957,side*bw*.30-.39+i*.18,by+1.01,facade+.78,.105,.09,.13);}}}
    cube(g,0x403326,0,h+rise*.42,facade+.08,.79,.72,.10);cube(g,0xb7aa92,0,h+rise*.42,facade+.145,.035,.68,.032);
    cube(g,0x8c8172,w*.23,h+rise*.84,-d*.20,.57,1.82,.64);cube(g,0x55504a,w*.23,h+rise*.84+.96,-d*.20,.75,.13,.80);
   }
   // Instance repeated facade elements by identical geometry/material. Shared
   // primitive buffers remain in the native kit and draw cost stays bounded.
   const batches=new Map();for(const m of [...g.children]){if(!m.isMesh)continue;const key=m.geometry.id+':'+m.material.id;let b=batches.get(key);if(!b)batches.set(key,b=[]);b.push(m);}
   for(const batch of batches.values()){if(batch.length<2)continue;const model=batch[0],mesh=new T.InstancedMesh(model.geometry,model.material,batch.length);mesh.receiveShadow=true;mesh.name='Alpine timber/masonry details';batch.forEach((m,i)=>{m.updateMatrix();mesh.setMatrixAt(i,m.matrix);g.remove(m);});mesh.computeBoundingBox();mesh.computeBoundingSphere();g.add(mesh);}
   return g;
  }
  if(kind==='works'){
   const modern=v%2===0,wh=modern?4.30:4.85;
   if(modern){
    // Modern shed, glazed centre and flat corrugated roof; same guarded lot.
    cube(g,0xa2a39b,0,wh/2,0,w,wh,d);
    cube(g,0x5f6869,0,wh+.12,0,w+.18,.24,d+.18);
    for(const x of [-w*.31,0,w*.31])insert(g,x===0?'variation/glas-Lite':'variation/laadpoort-Lite',{x,y:.03,z:d/2+.06,w:Math.min(3.0,w*.24),h:x===0?3.65:2.72,d:.15});
    for(const x of [-w*.44,w*.44])insert(g,'variation/wand-Lite',{x,y:.02,z:d/2+.04,w:.82,h:wh-.22,d:.12});
    for(const x of [-w*.32,w*.32])cube(g,0x596668,x,wh+.30,-d*.20,2.05,.34,1.35);
    // A row of industrial corner rails / facade seams.
    for(let i=0;i<=10;i++)cube(g,0x737b77,-w*.46+i*w*.092,wh-.48,d/2+.13,.045,.72,.05);
   }else{
    // Older brick works with a sawtooth and visible chimney.
    stoneWalls(g,0xb17960,w,wh,d);
    const bays=3,bayW=(w-.65)/bays;
    for(let i=0;i<bays;i++){const x=-w/2+bayW/2+.32+i*bayW;insert(g,'zaagtand-Lite',{x,y:wh,z:0,w:bayW-.18,h:1.55,d:d-.34});}
    insert(g,'schoorsteen-Lite',{x:w*.32,y:0,z:-d*.30,w:1.25,h:12,d:1.25});
    for(const x of [-w*.31,w*.31])insert(g,'variation/laadpoort-Lite',{x,y:.02,z:d/2+.06,w:2.4,h:2.65,d:.15});
    for(const x of [-3.7,0,3.7]){cube(g,0xd2c3ad,x,3.80,d/2+.035,1.25,.78,.08);cube(g,0x607079,x,3.80,d/2+.09,1.00,.55,.05);}
   }
   return g;
  }
  const barn=kind==='barn';
  const detailedWindow=style==='borderlands'&&['tuesday-border-route','tuesday-border-close'].includes(site.id);
  const h=barn?[2.75,3.12,3.85,3.20][v]:style==='paris'?[7.2,8.25,6.9,8.85][v]:style==='italy'?[5.0,6.35,7.15,5.55][v]:[3.35,5.05,6.20,4.35][v];
  const wallZ=d/2;
  if(style==='borderlands')stoneWalls(g,barn?0xa9a399:body,w,h,d);
  else cube(g,barn?[0x806454,0x8d5544,0xa5aaa0,0x6f7264][v]:body,0,h/2,0,w,h,d);
  if(style==='paris'&&!barn){
   for(const x of [-w*.245,w*.245]){
    const storefront=v%2===0&&x<0;
    insert(g,storefront?'paris.etalage':(v%2?'paris.luik':'variation/paris.entree'),{x,y:.04,z:wallZ+.18,w:w*.50,h:2.55,d:.53});
    for(let n=1;n<3;n++){
     const upper=2.45+(n-1)*(h-2.45)/2;
     const balcony=(n===2&&x>0&&v===0);
     insert(g,balcony?'variation/paris.balkon':'paris.luik',{x,y:upper,z:wallZ+.10,w:w*.50,h:(h-2.45)/2,d:balcony?.62:.55});
    }
    if(storefront&&v===0)insert(g,'variation/paris.luifel',{x,y:0,z:wallZ+.10,w:w*.50,h:3.2,d:.48});
   }
   insert(g,'paris.mansarde',{y:h,z:0,w:w+.33,h:1.88,d:d+.24});
  }else if(style==='italy'&&!barn){
   insert(g,['como.rosa','como.sole','como.corte'][v%3],{y:0,z:wallZ+.35,w:w+.08,h:h+.12,d:1});
   shape(g,prism,roof,0,h,0,w+.36,1.53,d+.36);
  }else{
   const roofGeo=(barn&&v%2===1)||(!barn&&((style==='lowlands'&&v===3)||(style==='borderlands'&&v===2)))?hipRoof:prism;
   const roofHeight=barn?[1.45,1.65,.85,1.95][v]:[2.15,1.6,2.0,1.25][v];
   if(style==='borderlands'&&['tuesday-border-route','tuesday-border-close'].includes(site.id))borderlandsRoof(g,roofGeo,roof,barn?0xa9a399:body,w+.20,roofHeight,d+.20,h);
   else shape(g,roofGeo,roof,0,h,0,w+.20,roofHeight,d+.20);
   if(!barn&&style!=='borderlands'){
    const motif=leuvenHouseDesign(v,v,1),s=new T.Shape();
    GABLE_PROFILES[motif.profile].forEach(([x,y],i)=>{if(!i)s.moveTo(x*w,y*1.63);else s.lineTo(x*w,y*1.63);});s.closePath();
    const crown=new T.Mesh(new T.ShapeGeometry(s),color(body));crown.position.set(0,h,wallZ+.05);g.add(crown);
   }
   cube(g,barn?0x50443a:0x594637,barn?0:.34,1.06,wallZ+.055,barn?2.45:1.01,2.11,.12);
   if(barn){
    if(v===2)insert(g,'variation/laadpoort-Lite',{x:0,y:.02,z:wallZ+.11,w:3.40,h:2.65,d:.13});
    else{for(const x of [-2.5,-1.6,1.6,2.5])cube(g,0x776a57,x,1.30,wallZ+.105,.045,2.45,.04);
     for(const x of [-.8,0,.8])cube(g,0xa3937b,x,1.05,wallZ+.13,.075,2.02,.04);}
    if(v===0)cube(g,0x5d5547,0,h-.3,wallZ+.05,1.25,.42,.09);
   }
   if(style==='borderlands'){
    // Stone lintels, alternating corner quoins and shallow masonry courses.
    // Batch-friendly small architectural details; none extends to the road.
    const trim=0xc0b29a;
    for(const side of [-1,1])for(let i=0;i<Math.floor(h/.44);i++){
     const q=i%2?.32:.48;cube(g,trim,side*(w/2-q/2),i*.44+.21,wallZ+.018,q,.41,.035);
    }
    const doorX=barn?0:.34;cube(g,trim,doorX,2.20,wallZ+.08,barn?2.78:1.38,.22,.21);
    if(barn){
     for(const dx of [-.8,0,.8])cube(g,0x786754,dx,1.05,wallZ+.125,.035,2.02,.04);
     cube(g,0x6a5a49,0,1.55,wallZ+.13,2.38,.10,.045);
    }else{
     const chimneyX=(v%2?-1:1)*w*.36;
     cube(g,body,chimneyX,h+1.6,-d*.20,.58,2.65,.62);
     cube(g,trim,chimneyX,h+2.86,-d*.20,.78,.15,.82);
     cube(g,0x6c5a4f,chimneyX,h+3.00,-d*.20,.31,.32,.34);
     for(const x of [-w*.29,w*.29])for(const y of (h<4?[1.55]:[1.50,h-.94])){
      cube(g,trim,x,y+.66,wallZ+.12,1.22,.14,.23);
      cube(g,trim,x,y-.66,wallZ+.15,1.20,.12,.27);
     }
    }
   }

   if(!barn)for(const y of (h<4?[1.55]:[1.50,h-.94]))for(const x of [-w*.29,w*.29]){
    cube(g,0xd3c5aa,x,y,wallZ+.064,1.08,1.23,.12);
    if(detailedWindow)borderlandsWindow(g,x,y,wallZ+.135,.83,1.00,.04);
    else cube(g,0x445661,x,y,wallZ+.135,.83,1.00,.04);
    cube(g,0xe1d6bc,x,y,wallZ+.16,.043,.99,.035);
   }
  }
  if(!barn)for(const side of [-1,1]){
   const timber=style==='italy'?0x566a62:style==='paris'?0xb3a99a:0xdfcfb7;
   for(const z of [-d*.20,d*.22])for(const y of (h<4?[1.45]:[1.32,h-.98])){
    cube(g,timber,side*(w/2+.033),y,z,.085,1.12,.98);
    if(detailedWindow)borderlandsWindow(g,side*(w/2+.089),y,z,.031,.89,.73);
    else cube(g,0x434a4b,side*(w/2+.089),y,z,.031,.89,.73);
   }
  }
  return g;
 }
 let detail=0, next=-1;
 inspect();
 return {setDetail(value){detail=value;root.visible=value>=25;next=-1;},update(position,time){
  if(detail>=25&&root.visible)for(const a of animatedFountains){if(stored.get(a.site)?.visible&&Math.hypot(position.x-a.x,position.z-a.z)<85)a.model.userData.update?.(time);}
  if(detail<25||time<next)return;next=time+.4;
  const drawDistance=detail>=60?430:235;
  for(const site of sets){
   const active=Math.hypot(position.x-site.x,position.z-site.z)<drawDistance;
   if(active&&!stored.has(site)){
    const g=new T.Group();g.name=site.style+' '+site.type+' '+site.id;
    buildYards(site,g);for(const o of site.objects)g.add(build(o,site));root.add(g);stored.set(site,g);
   }
   const g=stored.get(site);if(g)g.visible=active;
  }
  inspect();
 }};
}
