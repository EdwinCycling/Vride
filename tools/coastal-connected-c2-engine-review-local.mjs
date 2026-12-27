import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {makeCoastalSourceRibbonWindow,makeCoastalReviewCourse}from '../assets/coastal-source-ribbon-review.mjs';
const file=process.argv[2];const out=process.argv[3];const doc=JSON.parse(await fs.readFile(file,'utf8'));const p=makeCoastalSourceRibbonWindow(doc,doc.sections[0].key),F=makeCoastalReviewCourse(p),R=makeCoastalReviewCourse(p,{reverse:true});
let maxContact=0,maxDirection=0,maxGradeInverse=0,n=0,maxHeading=.0;
const area=t=>Math.abs((t[1][0]-t[0][0])*(t[2][2]-t[0][2])-(t[2][0]-t[0][0])*(t[1][2]-t[0][2]))/2;
for(let i=0;i<p.rows.length;i++){
 const m=p.stations.stationAtRow(i),inv=p.exactDistance-m;
 for(const lane of [-99,-.75,0,.75,99]){
  let f=p.sampleAtStation(m,lane),r=p.sampleAtStation(inv,-lane,{reverse:true});
  maxContact=Math.max(maxContact,Math.abs(p.heightAtStation(m,f.x,f.z,f.y)-f.y),Math.abs(p.heightAtStation(inv,r.x,r.z,r.y,{reverse:true})-r.y));
  maxDirection=Math.max(maxDirection,Math.hypot(f.x-r.x,f.y-r.y,f.z-r.z));maxGradeInverse=Math.max(maxGradeInverse,Math.abs(f.gradePct+r.gradePct));n++;
 }
}
for(let m=.01;m<p.exactDistance;m+=.39)for(const l of [-.6,0,.6]){
 const f=p.sampleAtStation(m,l),r=p.sampleAtStation(p.exactDistance-m,-l,{reverse:true});
 maxContact=Math.max(maxContact,Math.abs(p.heightAtStation(m,f.x,f.z,f.y)-f.y));maxDirection=Math.max(maxDirection,Math.hypot(f.x-r.x,f.y-r.y,f.z-r.z));maxGradeInverse=Math.max(maxGradeInverse,Math.abs(f.gradePct+r.gradePct));n++;
}
assert(maxContact<.00001&&maxDirection<.00001&&maxGradeInverse<.00001);
let minX=Math.floor(Math.min(...p.road.map(q=>q[0]))-10),minZ=Math.floor(Math.min(...p.road.map(q=>q[2]))-10),maxX=Math.ceil(Math.max(...p.road.map(q=>q[0]))+10),maxZ=Math.ceil(Math.max(...p.road.map(q=>q[2]))+10);
const grid={x0:minX,z0:minZ,step:.5,nx:(maxX-minX)*2,nz:(maxZ-minZ)*2};
const cut=p.cutIndex(grid),allCut=p.cutIndex(grid,{includeShoulders:true});
function a(t){return area(t.map(q=>[q.x,0,q.z]));}function total(q){return [...new Set([...q.cells.values()].flat())].reduce((d,v)=>d+a(v),0)}
const cutResidual=total(cut)-p.audit.pavementAreaM2,shoulderResidual=total(allCut)-p.audit.pavementAreaM2-p.audit.shoulderAreaM2;assert(Math.abs(cutResidual)<.15&&Math.abs(shoulderResidual)<.15);
assert(F.geometryRevision===R.geometryRevision&&F.routeId!==R.routeId&&F.reviewOnly&&!F.startable&&!F.trainerAllowed&&!F.rankingAllowed);assert(p.rails.panels.length===0);assert(F.estimatedSeconds>0&&R.estimatedSeconds>0);assert(F.climbGates.length===0&&R.climbGates.length===0);
const info={status:'HOLD_CPU_ENGINE_LOCAL',sourceRevision:F.geometryRevision,forward:{routeId:F.routeId,distanceM:F.distanceMeters,ascentM:F.ascentMeters,gradeRange:[F.minGradePct,F.maxGradePct],etaSec:F.estimatedSeconds},reverse:{routeId:R.routeId,distanceM:R.distanceMeters,ascentM:R.ascentMeters,gradeRange:[R.minGradePct,R.maxGradePct],etaSec:R.estimatedSeconds},nPairedPoses:n,maxDirectionM:maxDirection,maxContactM:maxContact,maxGradeInverse,cutResidualM2:cutResidual,fullCutResidualM2:shoulderResidual,sourceJunctionApronRequired:doc.sourceJunctionUnionRows?.length>0,oldHistoryUnchanged:true,trainerAllowed:false,startable:false,rankingAllowed:false};console.log(JSON.stringify(info,null,2));await fs.writeFile(out,JSON.stringify(info,null,2)+'\n');
