// Unpublished exact crossing diagnostic. It returns geometry only; no scene,
// catalogue, runtime, graph or shared renderer mutation. No automatic import.
import {buildTuscanViaducts} from './tuscan-connector-viaduct.mjs?v=4';
const U='pienza-route',L='ventoux-world-approach';
const START=4530,END=4590,DEPTH=.35,TOP=.04,HALF=3.85,INNER=3.55;
const PIER_STATIONS=[4534.726413787858,4537.824830629951,4540.9216231499595,4544.016770089158,4547.1102501947635,4568.716155755811,4571.795536910997,4574.873060277486,4577.948704679413,4581.022448950363,4584.094271933702];
const fail=reason=>({status:'HOLD',reason,geometry:null});
const offset=(p,d,a=0)=>({x:p.x-p.tz*d+p.tx*a,z:p.z+p.tx*d+p.tz*a,y:p.y});
function triangles(rows,left,right,underside=false){const out=[];for(let i=1;i<rows.length;i++){const a=offset(rows[i-1],left),b=offset(rows[i-1],right),c=offset(rows[i],right),d=offset(rows[i],left);if(underside)out.push([b,a,d],[b,d,c]);else out.push([a,b,c],[a,c,d]);}return out;}
function triangleHeight(t,x,z){const [a,b,c]=t,d=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);if(Math.abs(d)<1e-8)return undefined;const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/d,v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/d,w=1-u-v;if(Math.min(u,v,w)<-1e-8)return undefined;return u*a.y+v*b.y+w*c.y;}
function height(ts,x,z){for(const t of ts){const y=triangleHeight(t,x,z);if(Number.isFinite(y))return y;}return undefined;}
function exactRows(samples){const rows=samples.filter(p=>p.segmentId===U&&p.segmentProgressMeters>=START&&p.segmentProgressMeters<=END);return rows.length===19&&PIER_STATIONS.every(s=>rows.some(p=>Math.abs(p.segmentProgressMeters-s)<.002))?rows:null;}
export function measurePienzaVentouxDeckEnvelope({samples,surfaceAt,groundHeight=null}){
 const rows=exactRows(samples);if(!rows||typeof surfaceAt!=='function')return fail('exact source rows or pavement missing');
 const deck=triangles(rows,-HALF,HALF),underside=triangles(rows,-HALF,HALF,true),beams=[...triangles(rows,-HALF,-INNER),...triangles(rows,INNER,HALF)];
 let count=0,minRoom=Infinity,maxRoom=-Infinity,minSurfaceCover=Infinity,maxSurfaceCover=-Infinity,upperChecks=0,beamIntrusions=0,terrainIntrusions=0;
 for(let m=10;m<=110;m+=.25)for(let lane=-3.5;lane<=3.5001;lane+=.25){const q=surfaceAt(L,m,lane);if(!q||![q.x,q.y,q.z].every(Number.isFinite))return fail('lower source pavement missing');const y=height(underside,q.x,q.z);if(!Number.isFinite(y))continue;const room=y-DEPTH-q.y;count++;minRoom=Math.min(minRoom,room);maxRoom=Math.max(maxRoom,room);if(groundHeight){const g=groundHeight(q.x,q.z);if(!Number.isFinite(g))return fail('lower terrain unavailable');if(g>q.y+.10)terrainIntrusions++;}}
 // The complete .35m overhang at both edges is included, not merely the
 // analytic overlap between upper and lower ride ribbons. Check actual upper
 // pavement against the proposed deck top and above-deck beams as well.
 for(let m=rows[0].segmentProgressMeters+.1;m<rows.at(-1).segmentProgressMeters-.1;m+=.25)for(let lane=-3.5;lane<=3.5001;lane+=.5){const q=surfaceAt(U,m,lane);if(!q||![q.x,q.y,q.z].every(Number.isFinite))return fail('upper source pavement missing');const y=height(deck,q.x,q.z);if(!Number.isFinite(y))return fail('upper pavement outside candidate deck');upperChecks++;minSurfaceCover=Math.min(minSurfaceCover,q.y-y-TOP);maxSurfaceCover=Math.max(maxSurfaceCover,q.y-y-TOP);if(Number.isFinite(height(beams,q.x,q.z)))beamIntrusions++;}
 const result={count,minRoom,maxRoom,upperChecks,minSurfaceCover,maxSurfaceCover,beamIntrusions,terrainIntrusions};
 return {status:count>0&&minRoom>=4.2&&upperChecks>0&&minSurfaceCover>=0&&maxSurfaceCover<=.14&&beamIntrusions===0&&terrainIntrusions===0?'APERTURE_READY':'HOLD',...result,geometry:null};
}
function distanceTo(a,b,q){const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(q.x-a.x-t*dx,q.z-a.z-t*dz);}
const width=p=>(p.roadWidthMeters??(p.kind==='track'?9:p.kind==='trail'?2.3:p.kind==='sand'?6.2:7))*.5;
export function buildPienzaVentouxBridgeCandidate({samples,index,surfaceAt,groundHeight,dryLandAt}){
 if(!Array.isArray(samples)||!index?.points||typeof index.queryRect!=='function'||typeof groundHeight!=='function'||typeof dryLandAt!=='function')return fail('live native terrain and road inputs required');
 const aperture=measurePienzaVentouxDeckEnvelope({samples,surfaceAt,groundHeight});if(aperture.status!=='APERTURE_READY')return {...aperture,reason:aperture.reason??'complete slab/upper beam envelope failed'};
 const rows=exactRows(samples),footChecks=[],allowed=new Set(),radius=index.points.reduce((r,p)=>Math.max(r,width(p)+.75),8.2);
 for(const station of PIER_STATIONS){const p=rows.reduce((a,b)=>Math.abs(a.segmentProgressMeters-station)<Math.abs(b.segmentProgressMeters-station)?a:b);let minGap=Infinity,minMargin=Infinity,allDry=true,valid=true,count=0;
  for(let d=-2.25;d<=2.251;d+=.25)for(let a=-1.05;a<=1.051;a+=.175){const q=offset(p,d,a),g=groundHeight(q.x,q.z);count++;if(!Number.isFinite(g)){valid=false;continue;}minGap=Math.min(minGap,p.y-DEPTH-g);allDry&&=dryLandAt(q.x,q.z)===true;
   for(const i of index.queryRect(q.x-radius,q.z-radius,q.x+radius,q.z+radius)){const r=index.points[i],b=index.points[i+1];if(r.segmentId!==b.segmentId||(r.segmentId===U&&Math.abs(r.segmentProgressMeters-p.segmentProgressMeters)<16))continue;minMargin=Math.min(minMargin,distanceTo(r,b,q)-width(r));}}
  const pass=valid&&allDry&&minGap>=1.6&&minMargin>=.75;footChecks.push({station:p.segmentProgressMeters,count,minGap,minMargin,allDry,pass});if(pass)allowed.add(p.segmentProgressMeters);
 }
 if(!allowed.size)return {...fail('no actual dry road-clear foot grid'),aperture,footChecks};
 const reports=[];const bridges=buildTuscanViaducts({samples:rows,index,groundHeight,report:r=>reports.push(r),additionalCrossings:[{upper:U,lower:L,range:[START,END],lowerRange:[10,110],deckDepth:DEPTH,certificationId:'pienza-ventoux-candidate',throughGirder:true,strictFootGuard:p=>allowed.has(p.segmentProgressMeters)}]});
 if(bridges.length!==1)return {...fail('shared central viaduct geometry rejected'),aperture,footChecks,reports};
 const geometry=bridges[0];if(!geometry.throughGirder||geometry.portalBents.length||geometry.maxUnsupportedSpan>28||!geometry.pierCenters.every(p=>allowed.has(p.station))||!['deck','piers','parapets'].every(part=>geometry[part].length&&geometry[part].every(Number.isFinite)))return {...fail('candidate geometry violated exact guards'),aperture,footChecks,reports};
 return {status:'READY_PRIVATE_GEOMETRY',releaseReady:false,aperture,footChecks,reports,geometry};
}
