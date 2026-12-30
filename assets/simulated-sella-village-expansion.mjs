import {SELLA_VILLAGE_EXPANSION_SOURCE as source} from './simulated-sella-village-expansion-source.mjs?v=1';
import {planSellaBuilding,planSellaNearVillageBuilding} from './simulated-sella-valley-fit.mjs?v=3';
import {SELLA_NEAR_VILLAGE_SOURCE as nearSource} from './simulated-sella-near-village-source.mjs?v=1';
import {SELLA_ORANGE_ROOF_SOURCE as orangeSource} from './simulated-sella-orange-roof-source.mjs?v=1';
import {mountSimulatedSellaValley} from './simulated-sella-valley.mjs?v=8';
const O=source.originEPSG25832,CELL=36;
function rectIntersectsCut(b,grid,cut,pad=2){const{x0,z0,step,nx,nz}=grid,minX=b.minX-pad,minZ=b.minZ-pad,maxX=b.maxX+pad,maxZ=b.maxZ+pad;for(let j=Math.max(0,Math.floor((minZ-z0)/step));j<Math.min(nz,Math.floor((maxZ-z0)/step)+1);j++)for(let i=Math.max(0,Math.floor((minX-x0)/step));i<Math.min(nx,Math.floor((maxX-x0)/step)+1);i++)for(const tri of cut.cells.get(j*nx+i)??[]){const tx=tri.map(p=>p.x),tz=tri.map(p=>p.z);if(Math.min(...tx)<=maxX&&Math.max(...tx)>=minX&&Math.min(...tz)<=maxZ&&Math.max(...tz)>=minZ)return true;}return false;}
export function planSellaVillageExpansion({origin,nearest,ground,clearance,grid,cut,excluded=()=>false,detail=75,nearSite=false,nearOrange=false,nearContext=null}){
 if(!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!Number.isFinite(v)||Math.abs(v-O[i])>.001)||typeof nearest!=='function'||typeof ground!=='function'||typeof clearance!=='function'||!grid||!Number.isFinite(grid.step)||grid.step<=0||!cut||cut.nx!==grid.nx||!(cut.cells instanceof Map))return null;
 const buildings=[],stats={sourceFootprints:source.sourceBuildings,mountedBuildings:0,blockedFit:0,blockedFoundation:0,blockedCut:0,blockedExisting:0,visualOnly:true,sourceFootprintExact:true,representativeHeights:true,individualHeightsSurveyed:false,useCounts:{},sourceZones:{},roofCounts:{},detailedFacadeBudget:source.detailedFacadeBudget},cells=new Map();const key=(x,z)=>Math.floor(x/CELL)+':'+Math.floor(z/CELL);
 for(const row of source.buildings){const p=planSellaBuilding(row,{sourceOrigin:O,origin,nearest,ground,clearance});if(!p){stats.blockedFit++;continue;}if(p.maxFoundationM>row.foundationCapM){stats.blockedFoundation++;continue;}if(rectIntersectsCut(p.bounds,grid,cut)){stats.blockedCut++;continue;}const b=p.bounds;if([[b.minX,b.minZ],[b.minX,b.maxZ],[b.maxX,b.minZ],[b.maxX,b.maxZ],p.center].some(([x,z])=>excluded(x,z))){stats.blockedExisting++;continue;}
  buildings.push({...p,sourceId:row.sourceId,sourceZone:row.sourceZone,sourceAreaM2:row.sourceAreaM2,roofType:row.roofType,foundationCapM:row.foundationCapM,representativeEaveM:row.representativeEaveM,representativeRoofRiseM:row.representativeRoofRiseM,sourceFootprint:row.sourceFootprint});stats.useCounts[p.use]=(stats.useCounts[p.use]??0)+1;stats.sourceZones[row.sourceZone]=(stats.sourceZones[row.sourceZone]??0)+1;stats.roofCounts[row.roofType]=(stats.roofCounts[row.roofType]??0)+1;
  for(let i=Math.floor((b.minX-9)/CELL);i<=Math.floor((b.maxX+9)/CELL);i++)for(let j=Math.floor((b.minZ-9)/CELL);j<=Math.floor((b.maxZ+9)/CELL);j++){const k=i+':'+j;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(b);}}
 // Independently validated fixed BZ footprints, not a policy change
 // for the original 143 source buildings. Retain the same renderer, source
 // indexes and generic/AI scenery reservations without a second library.
 function fitNearGroup(row,statsKey){
  const p=planSellaNearVillageBuilding(row,{sourceOrigin:O,origin,nearest,ground,clearance});
  let reason='foundation or physical road',roofMargin=null,crownMargin=null;
  if(p&&p.maxFoundationM<=1.30){const b=p.bounds;
   if(rectIntersectsCut(b,grid,cut,2))reason='cut';
   else if(buildings.some(q=>q.bounds.minX<=b.maxX+2&&q.bounds.maxX>=b.minX-2&&q.bounds.minZ<=b.maxZ+2&&q.bounds.maxZ>=b.minZ-2))reason='existing building';
   else if(!nearContext||!Array.isArray(nearContext.buildings)||!Array.isArray(nearContext.plants)||typeof nearContext.otherExcluded!=='function')reason='source context missing';
   else {
    // The old exclusion buffers stay unchanged for every other object. Only
    // this fixed source footprint can use measured bounds + crown radii.
    const rectDistance=q=>Math.hypot(Math.max(b.minX-q.maxX,0,q.minX-b.maxX),Math.max(b.minZ-q.maxZ,0,q.minZ-b.maxZ));
    const crownDistance=q=>Math.hypot(Math.max(b.minX-q.x,0,q.x-b.maxX),Math.max(b.minZ-q.z,0,q.z-b.maxZ))-q.radius;
    const oldRoof=[...nearContext.buildings,...buildings].map(q=>rectDistance(q.bounds)),oldCrown=nearContext.plants.map(crownDistance);
    roofMargin=oldRoof.every(Number.isFinite)?Math.min(...oldRoof,1e6):null;crownMargin=oldCrown.every(Number.isFinite)?Math.min(...oldCrown,1e6):null;
    let blocked=roofMargin===null||crownMargin===null||roofMargin<=1.0||crownMargin<=.5;
    const nx=Math.ceil((b.maxX-b.minX+2)/1),nz=Math.ceil((b.maxZ-b.minZ+2)/1);
    for(let i=0;i<=nx&&!blocked;i++)for(let j=0;j<=nz;j++){const x=b.minX-1+(b.maxX-b.minX+2)*i/nx,z=b.minZ-1+(b.maxZ-b.minZ+2)*j/nz;if(nearContext.otherExcluded(x,z)){blocked=true;break;}}
    if(blocked)reason='existing exact roof/crown or protected source object';else{
     buildings.push({...p,sourceId:row.sourceId,sourceZone:row.sourceZone,sourceAreaM2:row.sourceAreaM2,roofType:row.roofType,foundationCapM:1.30,representativeEaveM:row.representativeEaveM,representativeRoofRiseM:row.representativeRoofRiseM,sourceFootprint:row.sourceFootprint,...(row.roofStyle?{roofStyle:row.roofStyle}:{}),nearSourceVillage:true});
     stats.useCounts[p.use]=(stats.useCounts[p.use]??0)+1;stats.sourceZones[row.sourceZone]=(stats.sourceZones[row.sourceZone]??0)+1;stats.roofCounts[row.roofType]=(stats.roofCounts[row.roofType]??0)+1;
     for(let i=Math.floor((b.minX-9)/CELL);i<=Math.floor((b.maxX+9)/CELL);i++)for(let j=Math.floor((b.minZ-9)/CELL);j<=Math.floor((b.maxZ+9)/CELL);j++){const k=i+':'+j;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(b);}
     stats.detailedFacadeBudget++;reason='approved';
    }
   }
  }
  stats[statsKey]={site:row.sourceId,approved:reason==='approved',reason,groundModified:false,sourceAreaM2:row.sourceAreaM2,minRoad:p?.minRoad??null,foundation:p?.maxFoundationM??null,roofMargin,crownMargin};
 }
 if(nearSite)fitNearGroup(nearSource.buildings[0],'nearVillage');
 if(nearOrange)fitNearGroup(orangeSource.buildings[0],'nearOrangeRoof');
 stats.mountedBuildings=buildings.length;return buildings.length?{buildings,plants:[],forestPilot:[],detail,stats,excludes:(x,z,pad=7)=>{const a=cells.get(key(x,z))??[];return a.some(b=>x>=b.minX-pad&&x<=b.maxX+pad&&z>=b.minZ-pad&&z<=b.maxZ+pad);}}:null;
}
// Reuse existing representative regional facades and materials; only 35 source
// isolated near-road residences are detailed atlas candidates, others use
// shared facade texture materials, no new renderer or duplicate source buildings.
export function mountSellaVillageExpansion(THREE,scene,plan,{document=null}={}){if(!plan)return null;const m=mountSimulatedSellaValley(THREE,scene,plan,{document});m.group.name='BZ source footprint village expansion, representative heights';return m;}
