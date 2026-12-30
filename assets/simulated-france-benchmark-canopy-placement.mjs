import {FRANCE_BENCHMARK_CANOPY as source} from './simulated-france-benchmark-canopy-source.mjs?v=1';
import {franceForestOutsideCut} from './simulated-france-forest.mjs?v=6';
const O=source.originEPSG2154,CELL=16;
// Current approved shared broadleaf proxy envelopes; placement calibration only.
// This table must be rechecked if Codex changes the model envelope.
export const BENCHMARK_TREE_ENVELOPES=Object.freeze([{height:9.16,radius:3.80},{height:9.04,radius:3.74}]);
const hash=(x,z,c)=>{let n=Math.imul(Math.round(x*100)|0,0x9e3779b1)^Math.imul(Math.round(z*100)|0,0x85ebca77)^Math.imul(c,0xc2b2ae3d);n=Math.imul(n^(n>>>16),0x21f0aaad);return((n^(n>>>15))>>>0)/4294967296;};
function contains([x,z],r){let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
export function benchmarkCanopySourceContains(p,polygon){return polygon.rings.some(([outer,...holes])=>contains(p,outer)&&!holes.some(h=>contains(p,h)));}
function radialIndex(roots){const bins=new Map();for(const p of roots){const key=Math.floor(p.x/CELL)+':'+Math.floor(p.z/CELL);if(!bins.has(key))bins.set(key,[]);bins.get(key).push(p);}const maxRadius=Math.max(0,...roots.map(p=>p.radius));return {excludes(x,z,radius=5){const r=Math.max(0,radius)+maxRadius;for(let i=Math.floor((x-r)/CELL);i<=Math.floor((x+r)/CELL);i++)for(let j=Math.floor((z-r)/CELL);j<=Math.floor((z+r)/CELL);j++)for(const p of bins.get(i+':'+j)??[])if(Math.hypot(x-p.x,z-p.z)<radius+p.radius)return true;return false;}};}
/** Placement only. Measured *relative canopy surface* heights and approximate
 * canopy peaks, not individual surveyed trunk/species. Old representative trees
 * outside each successfully corrected exact source polygon are unchanged. No
 * model, material, shadow, lighting or LOD changes. New root identity/location
 * set is independent of graphics detail (band may be chosen by current budget). */
export function refineFrenchBenchmarkCanopy({forestPlan,origin,nearest,ground,clearance,grid,cut,protectedRects=[],envelopes=BENCHMARK_TREE_ENVELOPES,packet=source}={}){
 if(!forestPlan||!Array.isArray(forestPlan.roots)||!forestPlan.budget||!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!Number.isFinite(v)||Math.abs(v-O[i])>.001)||![nearest,ground,clearance].every(x=>typeof x==='function')||!grid||cut?.nx!==grid.nx||!(cut.cells instanceof Map)||envelopes.length!==2||!envelopes.every(e=>e.height>0&&e.radius>0))return forestPlan;
 const stats={sourcePolygons:packet.polygons.length,sourceCanopyPeaks:packet.candidates.length,accepted:0,correctedPolygons:0,replacedRepresentativeRoots:0,retainedOutsideRoots:0,blockedRoute:0,blockedGround:0,blockedCrown:0,blockedSource:0,skippedSparsePolygon:0,relativeHeightMeasured:true,sourceAbsoluteHeight:false,individualTreesSurveyed:false,visualOnly:true},selected=[],corrected=[];
 for(const polygon of packet.polygons){const local=[];for(const p of packet.candidates.filter(x=>x.sourceId===polygon.id)){
   if(!benchmarkCanopySourceContains([p.x,p.z],polygon)){stats.blockedSource++;continue;}
   const hit=nearest(p.x,p.z,250);if(!hit){stats.blockedRoute++;continue;}const d=hit.d,variant=hash(p.x,p.z,3)<.5?0:1,env=envelopes[variant],scale=(p.heightM+.10)/env.height,radius=env.radius*scale;
   if(!Number.isFinite(scale+radius)||scale<.28||scale>2.42||Math.max(radius+.15,2.5)>p.radiusLimitM){stats.blockedSource++;continue;}
   if(d<radius+7){stats.blockedRoute++;continue;}
   const y=ground(p.x,p.z),heightAt=(x,z)=>ground(x,z),g=[heightAt(p.x+4,p.z),heightAt(p.x-4,p.z),heightAt(p.x,p.z+4),heightAt(p.x,p.z-4)];if(!Number.isFinite(y)||y<0||y>2350||!g.every(Number.isFinite)||Math.hypot(g[0]-g[1],g[2]-g[3])/8>.72){stats.blockedGround++;continue;}
   if(protectedRects.some(b=>p.x+radius>=b[0]&&p.x-radius<=b[2]&&p.z+radius>=b[1]&&p.z-radius<=b[3])||!franceForestOutsideCut(p.x,p.z,radius+2,grid,cut)||!clearance(p.x,p.z,2)||Array.from({length:8},(_,j)=>j*Math.PI/4).some(a=>!clearance(p.x+radius*Math.cos(a),p.z+radius*Math.sin(a),2))){stats.blockedCrown++;continue;}
   if([...selected,...local].some(q=>Math.hypot(q.x-p.x,q.z-p.z)<Math.max(2.4,.74*(q.radius+radius)))){stats.blockedCrown++;continue;}
   const band=d<=forestPlan.budget.nearM?0:d<=forestPlan.budget.midM?1:2;local.push({x:p.x,z:p.z,y,kind:'broad',sourceClass:4,region:'glandon',scale,radius,band,d,angle:hash(p.x,p.z,7)*Math.PI*2,tint:.86+.24*hash(p.x,p.z,11),variant,priority:hash(p.x,p.z,13),sourceCanopyId:p.sourceId,sourceCanopyHeightM:p.heightM,sourceHeightRelative:true,representativePeak:true,measuredCanopyPlacement:true});
 }
 // Never clear a source polygon unless enough safe measured placement survives.
 if(local.length<2||local.length<polygon.count*.48){stats.skippedSparsePolygon++;continue;}corrected.push(polygon);selected.push(...local);}
 if(!selected.length)return forestPlan;
 const unchanged=[],removed=[];for(const p of forestPlan.roots){if(corrected.some(poly=>benchmarkCanopySourceContains([p.x,p.z],poly)))removed.push(p);else unchanged.push(p);}
 const roots=[...unchanged,...selected],idx=radialIndex(roots);stats.accepted=selected.length;stats.correctedPolygons=corrected.length;stats.replacedRepresentativeRoots=removed.length;stats.retainedOutsideRoots=unchanged.length;stats.measuredHeightMinM=Math.min(...selected.map(x=>x.sourceCanopyHeightM));stats.measuredHeightMaxM=Math.max(...selected.map(x=>x.sourceCanopyHeightM));stats.measuredHeightMedianM=[...selected].sort((a,b)=>a.sourceCanopyHeightM-b.sourceCanopyHeightM)[Math.floor(selected.length/2)].sourceCanopyHeightM;stats.oldLocalRelativeHeightMinM=removed.length?Math.min(...removed.map(x=>x.scale*(x.kind==='pine'?10.8:9.16)-.10)):null;stats.oldLocalRelativeHeightMaxM=removed.length?Math.max(...removed.map(x=>x.scale*(x.kind==='pine'?10.8:9.16)-.10)):null;
 const regions=(forestPlan.regions??[]).map(r=>{if(r.region!=='glandon')return r;const local=roots.filter(p=>p.region===r.region),classes={};for(const p of local)classes[p.sourceClass]=(classes[p.sourceClass]??0)+1;return {...r,near:local.filter(p=>p.band===0).length,mid:local.filter(p=>p.band===1).length,far:local.filter(p=>p.band===2).length,pine:local.filter(p=>p.kind==='pine').length,broad:local.filter(p=>p.kind==='broad').length,classes};});
 return {...forestPlan,roots,regions,excludes:idx.excludes,stats:{...forestPlan.stats,total:roots.length,near:roots.filter(p=>p.band===0).length,mid:roots.filter(p=>p.band===1).length,far:roots.filter(p=>p.band===2).length,benchmarkCanopy:stats},benchmarkCanopy:{source:packet.schema,selected,removed,correctedPolygonIds:corrected.map(p=>p.id),stats}};
}
