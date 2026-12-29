// Named internal turns only, inside the existing authored Greenfell summit fan.
export const GREENFELL_SUMMIT_RANGE=8;
const NODE='hill-summit',CLIMB='greenfell-climb',DESCENT='greenfell-descent';
const IDS=Object.freeze(['coral-passage-coast-greenfell','coral-passage-windy-greenfell','emerald-canopy-coast-greenfell','emerald-canopy-windy-greenfell','coast-greenfell','windy-greenfell','forest-mountains','greenfell','bay-hills','all-climbs','ultimate']);
const ANCHORS={
 [CLIMB]:{length:6800,points:[[8,638.4509074620283,-4445.815637799539],[4,642.6262787041973,-4447.105153674254],[0,646.8,-4448.4]]},
 [DESCENT]:{length:6994,points:[[8,655.0308929072828,-4446.2278792763755],[4,650.9148074336367,-4447.311518072226],[0,646.8,-4448.4]]}
};
const norm=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const unit=(a,b)=>{const n=norm(a,b);return n>1e-8?[(b[0]-a[0])/n,(b[1]-a[1])/n]:null;};
const at=(leg,m)=>leg.samplePosition(Math.max(0,Math.min(1,m/leg.lengthMeters)));
export function isGreenfellSummitCircuitId(id){return IDS.includes(id);}
export function greenfellSummitPair(incoming,outgoing,nodeId,circuitId){
 if(nodeId!==NODE||!incoming||!outgoing||incoming.toNodeId!==NODE||outgoing.fromNodeId!==NODE||!IDS.includes(circuitId))return null;
 if(incoming.edgeId===CLIMB&&!incoming.reversed&&outgoing.edgeId===DESCENT&&!outgoing.reversed)return 'forward';
 return null;
}
function unchanged(leg,isIncoming){
 const src=ANCHORS[leg.edgeId],trim=leg.segment?.hillRoundaboutSource;
 if(!src||Math.abs((trim?.originalLengthMeters??leg.lengthMeters)-src.length)>1e-7||(trim&&(trim.revision!=='hill-gate-roundabout-r1'||(leg.edgeId===CLIMB?trim.sourceTo!==src.length:trim.sourceFrom!==0)))||leg.segment?.sharedRoad||leg.segment?.nativePoseAt||leg.segment?.surfaceSource)return false;
 return src.points.every(([m,x,z])=>norm(at(leg,isIncoming?leg.lengthMeters-m:m),[x,z])<.05);
}
export function createGreenfellSummitTrajectory(incoming,outgoing,nodeId,circuitId){
 const pair=greenfellSummitPair(incoming,outgoing,nodeId,circuitId);if(!pair||!unchanged(incoming,true)||!unchanged(outgoing,false))return null;
 const r=GREENFELL_SUMMIT_RANGE,logical=2*r,A=at(incoming,incoming.lengthMeters-r),D=at(outgoing,r);
 const pa=at(incoming,incoming.lengthMeters-r-.25),qa=at(incoming,incoming.lengthMeters-r+.25),pb=at(outgoing,r-.25),qb=at(outgoing,r+.25),u=unit(pa,qa),v=unit(pb,qb);if(!u||!v)return null;
 const rateA=norm(pa,qa)*2,rateB=norm(pb,qb)*2,h1=5.5,h2=5.3;
 if(rateA<1.08||rateA>1.10||rateB<1.05||rateB>1.08)return null;
 const b=[A[0]+u[0]*h1,A[1]+u[1]*h1],c=[D[0]-v[0]*h2,D[1]-v[1]*h2];
 const point=t=>{const k=1-t;return [0,1].map(i=>k**3*A[i]+3*k*k*t*b[i]+3*k*t*t*c[i]+t**3*D[i]);};
 const tangent=t=>{const k=1-t;return [0,1].map(i=>3*k*k*(b[i]-A[i])+6*k*t*(c[i]-b[i])+3*t*t*(D[i]-c[i]));};
 const second=t=>[0,1].map(i=>6*(1-t)*(c[i]-2*b[i]+A[i])+6*t*(D[i]-2*c[i]+b[i]));
 const n=128,lengths=[0];let prev=A,minRadius=Infinity;for(let i=1;i<=n;i++){const t=i/n,p=point(t),v=tangent(t),a=second(t),speed=Math.hypot(...v),rad=speed**3/Math.max(1e-10,Math.abs(v[0]*a[1]-v[1]*a[0]));minRadius=Math.min(minRadius,rad);lengths.push(lengths.at(-1)+norm(prev,p));prev=p;}
 const total=lengths.at(-1),nominal=r*(rateA+rateB),arc=f=>(f**3-2*f*f+f)*logical*rateA+(-2*f**3+3*f*f)*total+(f**3-f*f)*logical*rateB;
 const rate=f=>((3*f*f-4*f+1)*logical*rateA+(-6*f*f+6*f)*total+(3*f*f-2*f)*logical*rateB)/logical;
 const minRate=Math.min(...Array.from({length:33},(_,i)=>rate(i/32))),maxRate=Math.max(...Array.from({length:33},(_,i)=>rate(i/32)));
 if(minRadius<5||total/nominal<.94||total/nominal>1.01||minRate<.95||maxRate>1.11)return null;
 const sample=offset=>{if(Math.abs(offset)>r+1e-8)return null;const f=Math.max(0,Math.min(1,(offset+r)/logical)),m=arc(f);let lo=0,hi=n;while(hi-lo>1){const mid=(lo+hi)>>1;if(lengths[mid]<m)lo=mid;else hi=mid;}const t=(lo+(m-lengths[lo])/(lengths[hi]-lengths[lo]||1))/n,p=point(t),v=tangent(t),speed=Math.hypot(...v);if(!(speed>1e-8))return null;const e=Math.max(0,Math.min(1,(r-Math.abs(offset))/3)),edgeBlend=e*e*(3-2*e);return {x:p[0],z:p[1],tx:v[0]/speed,tz:v[1]/speed,laneFactor:1-.65*Math.sin(Math.PI*f)**2,nodeId:NODE,greenfellSummitOptical:true,edgeBlend};};
 return {sample,halfRange:r,stats:{total,nominal,minRadius,minRate,maxRate,rateA,rateB}};
}