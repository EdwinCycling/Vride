// Named internal turns only, inside the existing authored Leuven/Flanders fan.
export const LEUVEN_FLANDERS_RANGE=14;
const NODE='tuesday-flanders-junction',LEUVEN='leuven-to-tuesday-flanders',ACCESS='tuesday-flanders-access';
const IDS=Object.freeze(['lowlands-duo','four-gpx-grand-tour','total-all','scenic-leuven-border','scenic-leuven-border-return']);
const ANCHORS={
 [LEUVEN]:{length:4544,points:[[14,10357.424209159577,4490.569112190067],[12,10358.924556898179,4491.895255275312],[4,10365.198205761924,4496.872275008242],[0,10368.45,4499.21]]},
 [ACCESS]:{length:1105,points:[[14,10358.988041852108,4509.567147849572],[12,10360.406250408065,4508.150114301496],[4,10365.842524774735,4502.256049994903],[0,10368.45,4499.21]]}
};
const norm=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const unit=(a,b)=>{const n=norm(a,b);return n>1e-8?[(b[0]-a[0])/n,(b[1]-a[1])/n]:null;};
const at=(leg,m)=>leg.samplePosition(Math.max(0,Math.min(1,m/leg.lengthMeters)));
export function isLeuvenFlandersCircuitId(id){return IDS.includes(id);}
export function leuvenFlandersPair(incoming,outgoing,nodeId,circuitId){
 if(nodeId!==NODE||!incoming||!outgoing||incoming.toNodeId!==NODE||outgoing.fromNodeId!==NODE||!IDS.includes(circuitId))return null;
 if(incoming.edgeId===LEUVEN&&!incoming.reversed&&outgoing.edgeId===ACCESS&&!outgoing.reversed)return 'forward';
 if(incoming.edgeId===ACCESS&&incoming.reversed&&outgoing.edgeId===LEUVEN&&outgoing.reversed)return 'reverse';
 return null;
}
function unchanged(leg,isIncoming){
 const src=ANCHORS[leg.edgeId];if(!src||Math.abs(leg.lengthMeters-src.length)>1e-7||leg.segment?.sharedRoad||leg.segment?.nativePoseAt||leg.segment?.surfaceSource)return false;
 return src.points.every(([m,x,z])=>norm(at(leg,isIncoming?leg.lengthMeters-m:m),[x,z])<.05);
}
export function createLeuvenFlandersTrajectory(incoming,outgoing,nodeId,circuitId){
 const pair=leuvenFlandersPair(incoming,outgoing,nodeId,circuitId);if(!pair||!unchanged(incoming,true)||!unchanged(outgoing,false))return null;
 const r=LEUVEN_FLANDERS_RANGE,logical=2*r,A=at(incoming,incoming.lengthMeters-r),D=at(outgoing,r);
 const pa=at(incoming,incoming.lengthMeters-r-.25),qa=at(incoming,incoming.lengthMeters-r+.25),pb=at(outgoing,r-.25),qb=at(outgoing,r+.25),u=unit(pa,qa),v=unit(pb,qb);if(!u||!v)return null;
 const rateA=norm(pa,qa)*2,rateB=norm(pb,qb)*2,h1=pair==='forward'?5.6:12.6,h2=pair==='forward'?12.6:5.6;
 const expectedA=pair==='forward'?1.0012357365545848:1.0024221826449287,expectedB=pair==='forward'?1.0024221826449287:1.0012357365545848;
 if(Math.abs(rateA-expectedA)>.001||Math.abs(rateB-expectedB)>.001)return null;
 const b=[A[0]+u[0]*h1,A[1]+u[1]*h1],c=[D[0]-v[0]*h2,D[1]-v[1]*h2];
 const point=t=>{const k=1-t;return [0,1].map(i=>k**3*A[i]+3*k*k*t*b[i]+3*k*t*t*c[i]+t**3*D[i]);};
 const tangent=t=>{const k=1-t;return [0,1].map(i=>3*k*k*(b[i]-A[i])+6*k*t*(c[i]-b[i])+3*t*t*(D[i]-c[i]));};
 const second=t=>[0,1].map(i=>6*(1-t)*(c[i]-2*b[i]+A[i])+6*t*(D[i]-2*c[i]+b[i]));
 const n=128,lengths=[0];let prev=A,minRadius=Infinity;for(let i=1;i<=n;i++){const t=i/n,p=point(t),v=tangent(t),a=second(t),speed=Math.hypot(...v),rad=speed**3/Math.max(1e-10,Math.abs(v[0]*a[1]-v[1]*a[0]));minRadius=Math.min(minRadius,rad);lengths.push(lengths.at(-1)+norm(prev,p));prev=p;}
 const total=lengths.at(-1),nominal=r*(rateA+rateB),arc=f=>(f**3-2*f*f+f)*logical*rateA+(-2*f**3+3*f*f)*total+(f**3-f*f)*logical*rateB;
 const rate=f=>((3*f*f-4*f+1)*logical*rateA+(-6*f*f+6*f)*total+(3*f*f-2*f)*logical*rateB)/logical;
 const minRate=Math.min(...Array.from({length:33},(_,i)=>rate(i/32))),maxRate=Math.max(...Array.from({length:33},(_,i)=>rate(i/32)));
 if(minRadius<8.2||total/nominal<.795||total/nominal>.805||minRate<.70||maxRate>1.003)return null;
 const sample=offset=>{if(Math.abs(offset)>r+1e-8)return null;const f=Math.max(0,Math.min(1,(offset+r)/logical)),m=arc(f);let lo=0,hi=n;while(hi-lo>1){const mid=(lo+hi)>>1;if(lengths[mid]<m)lo=mid;else hi=mid;}const t=(lo+(m-lengths[lo])/(lengths[hi]-lengths[lo]||1))/n,p=point(t),v=tangent(t),speed=Math.hypot(...v);if(!(speed>1e-8))return null;const e=Math.max(0,Math.min(1,(r-Math.abs(offset))/3)),edgeBlend=e*e*(3-2*e);return {x:p[0],z:p[1],tx:v[0]/speed,tz:v[1]/speed,laneFactor:1-.92*Math.sin(Math.PI*f)**2,nodeId:NODE,leuvenFlandersOptical:true,edgeBlend};};
 return {sample,halfRange:r,stats:{total,nominal,minRadius,minRate,maxRate,rateA,rateB}};
}