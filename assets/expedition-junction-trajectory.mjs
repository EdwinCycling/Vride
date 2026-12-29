// Smooth the riding line across a shared expedition junction. The road and
// elevation profiles remain the source of physical surface contact.
export const EXPEDITION_TURN_RANGE=14;
const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const direction=(a,b)=>{const n=distance(a,b)||1;return [(b[0]-a[0])/n,(b[1]-a[1])/n];};
// The reverse entry side has a real 34mm height seam; keep that separate
// physical arm on its old behavior until the ramp itself can be validated.
export function isFlatSaharaCoastTurn(incoming,outgoing,nodeId){
 return nodeId==='coast-start'&&((incoming?.edgeId==='sahara-dunes'&&!incoming.reversed&&outgoing?.edgeId==='coast-west'&&!outgoing.reversed)||(incoming?.edgeId==='coast-west'&&incoming.reversed&&outgoing?.edgeId==='sahara-dunes'&&outgoing.reversed));
}
// The existing Tuscan junction has two independent authored approach arms.
export function isPienzaFanCircuitId(id){return ['scenic-bay-pienza','scenic-bay-pienza-return','stelvio-pienza-xl'].includes(id);}
export function isPienzaFanTurn(incoming,outgoing,nodeId){
 if(nodeId!=='pienza-start'||!incoming||!outgoing)return false;
 const a=incoming.edgeId,b=outgoing.edgeId;
 return (a==='bay-to-pienza-high'&&!incoming.reversed&&((b==='pienza-route'&&!outgoing.reversed)||(b==='pienza-close'&&outgoing.reversed)))||
  (b==='bay-to-pienza-high'&&outgoing.reversed&&((a==='pienza-route'&&incoming.reversed)||(a==='pienza-close'&&!incoming.reversed)));
}
export function createExpeditionJunctionTrajectory(incoming,outgoing,nodeId){
 const roads=new Set([incoming.edgeId,outgoing.edgeId]);
 const coastFit=nodeId==="coast-start"&&roads.has("coral-passage-access")&&(roads.has("coast-west")||roads.has("windy-canyon"));
 const hillFit=nodeId==="hill-summit"&&roads.has("fjord-frost-access")&&roads.has("greenfell-descent");
 const hillValleyFit=nodeId==="hill-summit"&&roads.has("fjord-frost-access")&&roads.has("greenfell-valley-link");
 const pineFit=nodeId==="pine-trailhead"&&roads.has("east-bay-to-pine-trailhead")&&roads.has("pine-trailhead-to-hill");
 const pienzaFit=isPienzaFanTurn(incoming,outgoing,nodeId);
 const sandPair=nodeId==="coast-start"&&roads.has("sahara-dunes")&&roads.has("coast-west");
 const sandFit=isFlatSaharaCoastTurn(incoming,outgoing,nodeId);
 if(sandPair&&!sandFit)return null;
 const r=coastFit?10.25:(hillFit||hillValleyFit)?11:pineFit?8:pienzaFit?(roads.has('pienza-close')?14:12):sandFit?10.25:EXPEDITION_TURN_RANGE;
 if(incoming.lengthMeters<r*2||outgoing.lengthMeters<r*2)return null;
 const at=(leg,m)=>leg.samplePosition(Math.max(0,Math.min(1,m/leg.lengthMeters)));
 const a=at(incoming,incoming.lengthMeters-r),d=at(outgoing,r);
 if(pienzaFit){
  const close=roads.has('pienza-close'),expected={'bay-to-pienza-high':{length:20861.95185164447,point:close?[13401.936074408444,7226.804589718349]:[13402.823734385594,7228.598899672623]},'pienza-route':{length:10211.828522546517,point:[13419.108598290983,7233.2350813105395]},'pienza-close':{length:12327.862776211767,point:[13396.182350064732,7246.510619049174]}};
  const valid=(leg,p)=>{const e=expected[leg.edgeId];return e&&Math.abs(leg.lengthMeters-e.length)<1e-6&&distance(p,e.point)<.05;};
  if(!valid(incoming,a)||!valid(outgoing,d))return null;
 }
 // Keep this authored paved through-line scoped to the unchanged approach pair.
 if(pineFit){
  const expected={'east-bay-to-pine-trailhead':{length:2500,point:[3570.2483164650826,529.5630769989237]},'pine-trailhead-to-hill':{length:4800,point:[3557.1898181230054,532.1896708100822]}};
  const p=expected[incoming.edgeId],q=expected[outgoing.edgeId];
  if(incoming.lengthMeters!==p.length||outgoing.lengthMeters!==q.length||distance(a,p.point)>.05||distance(d,q.point)>.05)return null;
 }
 // Keep the exact, flat existing dune end and paved arm in both
 // physical directions. A changed source invalidates this local turn.
 if(sandFit){
  const expected={'coast-west':{length:3200,points:[[-5270.081972236,2106.891063559]]},'sahara-dunes':{length:10000,points:[[-5289.185816058,2107.750193992]]}};
  const valid=(leg,p)=>{const e=expected[leg.edgeId];return e&&leg.lengthMeters===e.length&&e.points.some(q=>distance(p,q)<.05);};
  if(!valid(incoming,a)||!valid(outgoing,d))return null;
 }
 const u=direction(at(incoming,incoming.lengthMeters-r-.5),at(incoming,incoming.lengthMeters-r+.5));
 const v=direction(at(outgoing,r-.5),at(outgoing,r+.5));
 let handle=Math.min(r*.75,Math.max(r*.35,distance(a,d)*.38));
 // World entry gates have smaller existing pavement than the standalone fork.
 // Keep the turn closer to the junction centre rather than inventing a wider road.
 if(coastFit||sandFit){
  const node=at(incoming,incoming.lengthMeters),mid=[(a[0]+d[0])/2-node[0],(a[1]+d[1])/2-node[1]],dv=[.375*(u[0]-v[0]),.375*(u[1]-v[1])];
  const optimal=-(mid[0]*dv[0]+mid[1]*dv[1])/(dv[0]**2+dv[1]**2||1);
  handle=Math.max(handle,Math.min(r*.85,optimal));
 }
 const b=[a[0]+u[0]*handle,a[1]+u[1]*handle],c=[d[0]-v[0]*handle,d[1]-v[1]*handle];
 const point=t=>{const k=1-t;return [0,1].map(i=>k**3*a[i]+3*k*k*t*b[i]+3*k*t*t*c[i]+t**3*d[i]);};
 const lengths=[0];let prev=a;
 for(let i=1;i<=64;i++){const p=point(i/64);lengths.push(lengths.at(-1)+distance(prev,p));prev=p;}
 const total=lengths.at(-1);
 const sample=offset=>{
  if(Math.abs(offset)>r+1e-8)return null;
  const f=Math.max(0,Math.min(1,(offset+r)/(2*r))),s=f*total;
  let lo=0,hi=64;while(hi-lo>1){const mid=(lo+hi)>>1;if(lengths[mid]<s)lo=mid;else hi=mid;}
  const t=(lo+(s-lengths[lo])/(lengths[hi]-lengths[lo]||1))/64,k=1-t;
  const [x,z]=point(t);
  const dx=3*k*k*(b[0]-a[0])+6*k*t*(c[0]-b[0])+3*t*t*(d[0]-c[0]);
  const dz=3*k*k*(b[1]-a[1])+6*k*t*(c[1]-b[1])+3*t*t*(d[1]-c[1]);
  const n=Math.hypot(dx,dz)||1;
  return {x,z,tx:dx/n,tz:dz/n,laneFactor:1-.92*Math.sin(Math.PI*f)**2,nodeId,...(sandFit?{mixedSand:true}:{})};
 };
 return {sample,halfRange:r};
}
