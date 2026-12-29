// Optical line only, inside the existing authored Bay fan. Logical station,
// elevation, route graph and the actual road surface remain the source.
export const BAY_HILL_RETURN_RANGE=18;
const NODE='bay-junction',HILL='hill-to-bay',COAST='bay-to-coast-start';
const APPROVED=Object.freeze(['coral-passage-coast-greenfell','coral-passage-windy-greenfell','emerald-canopy-coast-greenfell','emerald-canopy-windy-greenfell','coral-passage-fjord-frost','emerald-canopy-fjord-frost','fjord-frost-coast-greenfell','fjord-frost-windy-greenfell','fjord-frost-sahara','fjord-frost-windy','coast-greenfell','windy-greenfell','scenic-dunes-greenfell','scenic-dunes-greenfell-return']);
export const isBayHillReturnCircuitId=id=>APPROVED.includes(id);
const norm=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const unit=(a,b)=>{const n=norm(a,b);return n>1e-8?[(b[0]-a[0])/n,(b[1]-a[1])/n]:null;};
const at=(leg,m)=>leg.samplePosition(Math.max(0,Math.min(1,m/leg.lengthMeters)));
// Multiple unchanged authored control stations guard the exact physical pair.
const ANCHORS={
 [HILL]:{length:3900,points:[[18,-2102.7332978547565,1308.4724550860524],[12,-2105.811312270494,1312.323657653474], [4,-2109.933240004016,1317.444436830341], [0,-2112,1320]]},
 [COAST]:{length:4100,points:[[18,-2125.2039064331184,1307.3553792368693],[12,-2120.849233769844,1311.618698998684],[4,-2114.96518050999,1317.222493481405],[0,-2112,1320]]}
};
export function isBayHillReturnTurn(incoming,outgoing,nodeId){
 if(nodeId!==NODE||!incoming||!outgoing||incoming.toNodeId!==NODE||outgoing.fromNodeId!==NODE)return false;
 return incoming.edgeId===HILL&&!incoming.reversed&&outgoing.edgeId===COAST&&!outgoing.reversed||incoming.edgeId===COAST&&incoming.reversed&&outgoing.edgeId===HILL&&outgoing.reversed;
}
function unchanged(leg,isIncoming){
 const src=ANCHORS[leg.edgeId],trim=leg.segment?.hillRoundaboutSource;
 if(!src||(trim?.originalLengthMeters??leg.lengthMeters)!==src.length||(trim&&(trim.revision!=='hill-gate-roundabout-r1'||trim.sourceTo!==src.length))||leg.segment?.sharedRoad||leg.segment?.nativePoseAt||leg.segment?.surfaceSource)return false;
 return src.points.every(([m,x,z])=>norm(at(leg,isIncoming?leg.lengthMeters-m:m),[x,z])<.05);
}
export function createBayHillReturnTrajectory(incoming,outgoing,nodeId){
 if(!isBayHillReturnTurn(incoming,outgoing,nodeId)||!unchanged(incoming,true)||!unchanged(outgoing,false))return null;
 const r=BAY_HILL_RETURN_RANGE,logical=2*r,A=at(incoming,incoming.lengthMeters-r),D=at(outgoing,r);
 const pa=at(incoming,incoming.lengthMeters-r-.5),qa=at(incoming,incoming.lengthMeters-r+.5),pb=at(outgoing,r-.5),qb=at(outgoing,r+.5),u=unit(pa,qa),v=unit(pb,qb);if(!u||!v)return null;
 const rateA=norm(pa,qa),rateB=norm(pb,qb),rev=incoming.edgeId===COAST,h1=rev?8.1:15.3,h2=rev?15.3:8.1;
 const expectedA=rev?1.0157055106485287:.8216914056496548,expectedB=rev?.8216914056496548:1.0157055106485287;
 if(Math.abs(rateA-expectedA)>.001||Math.abs(rateB-expectedB)>.001)return null;
 const b=[A[0]+u[0]*h1,A[1]+u[1]*h1],c=[D[0]-v[0]*h2,D[1]-v[1]*h2];
 const point=t=>{const k=1-t;return [0,1].map(i=>k**3*A[i]+3*k*k*t*b[i]+3*k*t*t*c[i]+t**3*D[i]);};
 const tangent=t=>{const k=1-t;return [0,1].map(i=>3*k*k*(b[i]-A[i])+6*k*t*(c[i]-b[i])+3*t*t*(D[i]-c[i]));};
 const second=t=>[0,1].map(i=>6*(1-t)*(c[i]-2*b[i]+A[i])+6*t*(D[i]-2*c[i]+b[i]));
 const n=128,lengths=[0];let prev=A,minRadius=Infinity;for(let i=1;i<=n;i++){const t=i/n,p=point(t),v=tangent(t),a=second(t),speed=Math.hypot(...v),rad=speed**3/Math.max(1e-10,Math.abs(v[0]*a[1]-v[1]*a[0]));minRadius=Math.min(minRadius,rad);lengths.push(lengths.at(-1)+norm(prev,p));prev=p;}
 const total=lengths.at(-1),nominal=r*(rateA+rateB);
 // A Hermite optical arc map matches each unchanged approach's spatial
 // derivative at the boundary, rather than jumping speed when the line cuts
 // inside the physical corner. Station/recorded distance do not change.
 const arc=f=>(f**3-2*f*f+f)*logical*rateA+(-2*f**3+3*f*f)*total+(f**3-f*f)*logical*rateB;
 const rate=f=>((3*f*f-4*f+1)*logical*rateA+(-6*f*f+6*f)*total+(3*f*f-2*f)*logical*rateB)/logical;
 const minRate=Math.min(...Array.from({length:33},(_,i)=>rate(i/32))),maxRate=Math.max(...Array.from({length:33},(_,i)=>rate(i/32)));
 if(minRadius<8||total/nominal<.82||total/nominal>.83||minRate<.65||maxRate>1.02)return null;
 const sample=offset=>{if(Math.abs(offset)>r+1e-8)return null;const f=Math.max(0,Math.min(1,(offset+r)/logical)),m=arc(f);let lo=0,hi=n;while(hi-lo>1){const mid=(lo+hi)>>1;if(lengths[mid]<m)lo=mid;else hi=mid;}const t=(lo+(m-lengths[lo])/(lengths[hi]-lengths[lo]||1))/n,p=point(t),v=tangent(t),speed=Math.hypot(...v);if(!(speed>1e-8))return null;return{x:p[0],z:p[1],tx:v[0]/speed,tz:v[1]/speed,laneFactor:1-.92*Math.sin(Math.PI*f)**2,nodeId:NODE,bayHillReturnOptical:true};};
 return {sample,halfRange:r,stats:{total,nominal,minRadius,minRate,maxRate,rateA,rateB}};
}
