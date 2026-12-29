// Exact named Alpine Valley approach pair, inside existing pavement and apron only.
export const VALLEY_JUNCTION_RANGE=12;
const NODE='valley-junction',VALLEY='valley-b-to-link',HILL='greenfell-valley-link';
const IDS=Object.freeze(['greenfell-alpine-valley','greenfell-alpine-valley-reverse','fjord-frost-alpine-valley']);
const ANCHORS={
 [VALLEY]:{length:2548.8278141905494,points:[[0,-3070,-6980],[3,-3068.8210390404392,-6982.758620457466],[6,-3067.5948769054758,-6985.496587103601],[9,-3066.3258409585783,-6988.214947309315],[12,-3065.0180713127315,-6990.914886711573],[15,-3063.6755263244127,-6993.5977037331695],[21,-3060.9010928624307,-6998.917600775595]]},
 [HILL]:{length:4592.175358328992,points:[[0,-3070,-6980],[3,-3067.6595857674333,-6978.123180136032],[6,-3065.3234935328305,-6976.240983375391],[9,-3062.9916303310224,-6974.353549780372],[12,-3060.663900370694,-6972.461021103387],[15,-3058.3402050785917,-6970.5635407357895],[21,-3053.7045105861407,-6966.754306378657]]}
};
const norm=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const unit=(a,b)=>{const n=norm(a,b);return n>1e-8?[(b[0]-a[0])/n,(b[1]-a[1])/n]:null;};
const at=(leg,m)=>leg.samplePosition(Math.max(0,Math.min(1,m/leg.lengthMeters)));
export function isValleyJunctionCircuitId(id){return IDS.includes(id);}
export function valleyJunctionPair(incoming,outgoing,nodeId,circuitId){
 if(nodeId!==NODE||!incoming||!outgoing||incoming.toNodeId!==NODE||outgoing.fromNodeId!==NODE||!IDS.includes(circuitId))return null;
 if(incoming.edgeId===VALLEY&&!incoming.reversed&&outgoing.edgeId===HILL&&outgoing.reversed)return 'forward';
 if(incoming.edgeId===HILL&&!incoming.reversed&&outgoing.edgeId===VALLEY&&outgoing.reversed)return 'reverse';
 return null;
}
function unchanged(leg,isIncoming){
 const src=ANCHORS[leg.edgeId];if(!src||Math.abs(leg.lengthMeters-src.length)>1e-7||leg.segment?.sharedRoad||leg.segment?.nativePoseAt||leg.segment?.surfaceSource)return false;
 return src.points.every(([m,x,z])=>norm(at(leg,isIncoming?leg.lengthMeters-m:m),[x,z])<.05);
}
export function createValleyJunctionTrajectory(incoming,outgoing,nodeId,circuitId){
 const pair=valleyJunctionPair(incoming,outgoing,nodeId,circuitId);if(!pair||!unchanged(incoming,true)||!unchanged(outgoing,false))return null;
 const r=VALLEY_JUNCTION_RANGE,logical=2*r,A=at(incoming,incoming.lengthMeters-r),D=at(outgoing,r);
 const pa=at(incoming,incoming.lengthMeters-r-.25),qa=at(incoming,incoming.lengthMeters-r+.25),pb=at(outgoing,r-.25),qb=at(outgoing,r+.25),u=unit(pa,qa),v=unit(pb,qb);if(!u||!v)return null;
 const rateA=norm(pa,qa)*2,rateB=norm(pb,qb)*2,h1=8.64,h2=8.64;
 if(Math.abs(rateA-1)>.0001||Math.abs(rateB-1)>.0001)return null;
 const b=[A[0]+u[0]*h1,A[1]+u[1]*h1],c=[D[0]-v[0]*h2,D[1]-v[1]*h2];
 const point=t=>{const k=1-t;return [0,1].map(i=>k**3*A[i]+3*k*k*t*b[i]+3*k*t*t*c[i]+t**3*D[i]);};
 const tangent=t=>{const k=1-t;return [0,1].map(i=>3*k*k*(b[i]-A[i])+6*k*t*(c[i]-b[i])+3*t*t*(D[i]-c[i]));};
 const second=t=>[0,1].map(i=>6*(1-t)*(c[i]-2*b[i]+A[i])+6*t*(D[i]-2*c[i]+b[i]));
 const n=128,lengths=[0];let prev=A,minRadius=Infinity;for(let i=1;i<=n;i++){const t=i/n,p=point(t),v=tangent(t),a=second(t),speed=Math.hypot(...v),rad=speed**3/Math.max(1e-10,Math.abs(v[0]*a[1]-v[1]*a[0]));minRadius=Math.min(minRadius,rad);lengths.push(lengths.at(-1)+norm(prev,p));prev=p;}
 const total=lengths.at(-1),nominal=r*(rateA+rateB),arc=f=>(f**3-2*f*f+f)*logical*rateA+(-2*f**3+3*f*f)*total+(f**3-f*f)*logical*rateB;
 const rate=f=>((3*f*f-4*f+1)*logical*rateA+(-6*f*f+6*f)*total+(3*f*f-2*f)*logical*rateB)/logical;
 const minRate=Math.min(...Array.from({length:33},(_,i)=>rate(i/32))),maxRate=Math.max(...Array.from({length:33},(_,i)=>rate(i/32)));
 if(minRadius<10.3||total/nominal<.874||total/nominal>.877||minRate<.81||maxRate>1.0001)return null;
 const sample=offset=>{if(Math.abs(offset)>r+1e-8)return null;const f=Math.max(0,Math.min(1,(offset+r)/logical)),m=arc(f);let lo=0,hi=n;while(hi-lo>1){const mid=(lo+hi)>>1;if(lengths[mid]<m)lo=mid;else hi=mid;}const t=(lo+(m-lengths[lo])/(lengths[hi]-lengths[lo]||1))/n,p=point(t),v=tangent(t),speed=Math.hypot(...v);if(!(speed>1e-8))return null;const e=Math.max(0,Math.min(1,(r-Math.abs(offset))/3)),edgeBlend=e*e*(3-2*e);return {x:p[0],z:p[1],tx:v[0]/speed,tz:v[1]/speed,laneFactor:1-.85*Math.sin(Math.PI*f)**2,nodeId:NODE,valleyJunctionOptical:true,edgeBlend};};
 return {sample,halfRange:r,stats:{total,nominal,minRadius,minRate,maxRate,rateA,rateB}};
}