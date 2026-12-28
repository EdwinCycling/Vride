// Named internal turns only, inside the existing authored track-alpine fan.
export const TRACK_ALPINE_RANGE=14;
const NODE='track-alpine-junction',RETURN='stelvio-valley-return',COAST='coast-to-track',GATE='alpine-junction-to-stelvio-gate';
const RETURN_IDS=Object.freeze(['coral-passage-stelvio','emerald-canopy-stelvio','all-climbs','stelvio-pienza-xl','scenic-wind-pine-stelvio','scenic-wind-pine-stelvio-return','scenic-stelvio-pine','scenic-stelvio-pine-return']);
const GATE_IDS=Object.freeze(['coral-passage-stelvio','emerald-canopy-stelvio','stelvio-pienza-xl']);
const ANCHORS={
 [RETURN]:{length:13595.631395448101,points:[[14,5045.177666317188,-462.96896315670773],[12,5043.187330739609,-463.16534107966663],[4,5035.228454231446,-463.9753936137331],[0,5031.25,-464.39]]},
 [COAST]:{length:9204,points:[[14,5030.793147343321,-448.99637788344637],[12,5030.760858648261,-451.1969579192382],[4,5030.983453356394,-459.99641965918545],[0,5031.25,-464.39]]},
 [GATE]:{length:2346,points:[[14,5016.985981951808,-464.7799093916323],[12,5019.023621247708,-464.72140162156126],[4,5027.17442451857,-464.49616054727403],[0,5031.25,-464.39]]}
};
const norm=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const unit=(a,b)=>{const n=norm(a,b);return n>1e-8?[(b[0]-a[0])/n,(b[1]-a[1])/n]:null;};
const at=(leg,m)=>leg.samplePosition(Math.max(0,Math.min(1,m/leg.lengthMeters)));
export function isTrackAlpineCircuitId(id){return RETURN_IDS.includes(id)||GATE_IDS.includes(id);}
export function trackAlpinePair(incoming,outgoing,nodeId,circuitId){
 if(nodeId!==NODE||!incoming||!outgoing||incoming.toNodeId!==NODE||outgoing.fromNodeId!==NODE)return null;
 if(RETURN_IDS.includes(circuitId)){
  if(incoming.edgeId===RETURN&&!incoming.reversed&&outgoing.edgeId===COAST&&outgoing.reversed)return 'return';
  if(incoming.edgeId===COAST&&!incoming.reversed&&outgoing.edgeId===RETURN&&outgoing.reversed)return 'return-reverse';
 }
 if(GATE_IDS.includes(circuitId)&&incoming.edgeId===COAST&&!incoming.reversed&&outgoing.edgeId===GATE&&!outgoing.reversed)return 'gate';
 return null;
}
function unchanged(leg,isIncoming){
 const src=ANCHORS[leg.edgeId];if(!src||Math.abs(leg.lengthMeters-src.length)>1e-7||leg.segment?.sharedRoad||leg.segment?.nativePoseAt||leg.segment?.surfaceSource)return false;
 return src.points.every(([m,x,z])=>norm(at(leg,isIncoming?leg.lengthMeters-m:m),[x,z])<.05);
}
export function createTrackAlpineTrajectory(incoming,outgoing,nodeId,circuitId){
 const pair=trackAlpinePair(incoming,outgoing,nodeId,circuitId);if(!pair||!unchanged(incoming,true)||!unchanged(outgoing,false))return null;
 const r=TRACK_ALPINE_RANGE,logical=2*r,A=at(incoming,incoming.lengthMeters-r),D=at(outgoing,r);
 const pa=at(incoming,incoming.lengthMeters-r-.25),qa=at(incoming,incoming.lengthMeters-r+.25),pb=at(outgoing,r-.25),qb=at(outgoing,r+.25),u=unit(pa,qa),v=unit(pb,qb);if(!u||!v)return null;
 const rateA=norm(pa,qa)*2,rateB=norm(pb,qb)*2,h1=pair==='gate'?5.6:9.8,h2=pair==='gate'?12.6:9.8;
 const expectedA=pair==='return'?1:1.100426438727958,expectedB=pair==='return'?1.100426438727958:pair==='gate'?1.019239548398525:1;
 if(Math.abs(rateA-expectedA)>.001||Math.abs(rateB-expectedB)>.001)return null;
 const b=[A[0]+u[0]*h1,A[1]+u[1]*h1],c=[D[0]-v[0]*h2,D[1]-v[1]*h2];
 const point=t=>{const k=1-t;return [0,1].map(i=>k**3*A[i]+3*k*k*t*b[i]+3*k*t*t*c[i]+t**3*D[i]);};
 const tangent=t=>{const k=1-t;return [0,1].map(i=>3*k*k*(b[i]-A[i])+6*k*t*(c[i]-b[i])+3*t*t*(D[i]-c[i]));};
 const second=t=>[0,1].map(i=>6*(1-t)*(c[i]-2*b[i]+A[i])+6*t*(D[i]-2*c[i]+b[i]));
 const n=128,lengths=[0];let prev=A,minRadius=Infinity;for(let i=1;i<=n;i++){const t=i/n,p=point(t),v=tangent(t),a=second(t),speed=Math.hypot(...v),rad=speed**3/Math.max(1e-10,Math.abs(v[0]*a[1]-v[1]*a[0]));minRadius=Math.min(minRadius,rad);lengths.push(lengths.at(-1)+norm(prev,p));prev=p;}
 const total=lengths.at(-1),nominal=r*(rateA+rateB),arc=f=>(f**3-2*f*f+f)*logical*rateA+(-2*f**3+3*f*f)*total+(f**3-f*f)*logical*rateB;
 const rate=f=>((3*f*f-4*f+1)*logical*rateA+(-6*f*f+6*f)*total+(3*f*f-2*f)*logical*rateB)/logical;
 const minRate=Math.min(...Array.from({length:33},(_,i)=>rate(i/32))),maxRate=Math.max(...Array.from({length:33},(_,i)=>rate(i/32)));
 if(minRadius<9||total/nominal<.8||total/nominal>.81||minRate<.73||maxRate>1.101)return null;
 const sample=offset=>{if(Math.abs(offset)>r+1e-8)return null;const f=Math.max(0,Math.min(1,(offset+r)/logical)),m=arc(f);let lo=0,hi=n;while(hi-lo>1){const mid=(lo+hi)>>1;if(lengths[mid]<m)lo=mid;else hi=mid;}const t=(lo+(m-lengths[lo])/(lengths[hi]-lengths[lo]||1))/n,p=point(t),v=tangent(t),speed=Math.hypot(...v);if(!(speed>1e-8))return null;const e=Math.max(0,Math.min(1,(r-Math.abs(offset))/3)),edgeBlend=e*e*(3-2*e);return {x:p[0],z:p[1],tx:v[0]/speed,tz:v[1]/speed,laneFactor:1-.92*Math.sin(Math.PI*f)**2,nodeId:NODE,trackAlpineOptical:true,edgeBlend};};
 return {sample,halfRange:r,stats:{total,nominal,minRadius,minRate,maxRate,rateA,rateB}};
}