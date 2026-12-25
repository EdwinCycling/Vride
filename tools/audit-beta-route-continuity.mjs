import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {BETA_PACKAGES,validateBetaPackage} from '../assets/beta-route-preview.mjs';

// Map coordinates are projected display coordinates. Their distances are not
// surveyed road distances or evidence that a bridge is safe to ride.
export function auditBetaRoute(route,{gapThreshold=2}={}){
 if(!Number.isFinite(gapThreshold)||gapThreshold<0)throw new RangeError('Invalid map gap threshold');
 const gaps=[];let mapLength=0,previous=null;
 for(const [partIndex,part] of route.mapParts.entries()){
  if(previous){
   const distance=Math.hypot(part[0][0]-previous[0],part[0][1]-previous[1]);
   if(distance>gapThreshold)gaps.push({partIndex,mapDistance:distance,from:previous,to:part[0]});
  }
  for(let i=1;i<part.length;i++)mapLength+=Math.hypot(part[i][0]-part[i-1][0],part[i][1]-part[i-1][1]);
  previous=part.at(-1);
 }
 const length=status=>route.coverage.filter(c=>c.status===status).reduce((n,c)=>n+c.toM-c.fromM,0);
 return {id:route.id,distanceMeters:route.distanceMeters,parts:route.mapParts.length,mapLength,gaps,
  visualMeters:length('visual'),holdMeters:length('hold'),
  startable:route.startable===true};
}

export function auditBetaPackages(){
 return BETA_PACKAGES.flatMap(id=>{
  const manifest=JSON.parse(readFileSync(new URL(`../assets/beta-route-packages/${id}/manifest.json`,import.meta.url),'utf8'));
  const {routes}=validateBetaPackage(manifest,id);
  return routes.map(route=>({...auditBetaRoute(route),packageId:id}));
 });
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const routes=auditBetaPackages();
 if(process.argv.includes('--json'))console.log(JSON.stringify(routes,null,2));
 else{
  for(const r of routes){
   const max=Math.max(0,...r.gaps.map(g=>g.mapDistance));
   console.log(`${r.id} | ${Math.round(r.distanceMeters??0)} m | ${Math.round(r.holdMeters)} m HOLD | ${r.gaps.length} kaartgaten >2 | max ${max.toFixed(1)} | ${r.startable?'startbaar':'geen ritvrijgave'}`);
  }
  console.log(`${routes.length} routes; ${routes.filter(r=>r.gaps.length).length} met kaartgaten; ${routes.filter(r=>r.startable).length} startbaar`);
 }
 if(process.argv.includes('--assert-ready')&&routes.some(r=>!r.startable||r.holdMeters>0||r.gaps.length))process.exitCode=1;
}
