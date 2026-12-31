// Darrowby is fictional. These headings describe the authored vRide junction,
// in the same x/z plane as the physical road geometry, not a Yorkshire survey.
export const DARROWBY_JUNCTION=Object.freeze({
  node:'herriot-darrowby',center:Object.freeze([-15000,-13200]),blendRadius:150,
  outwardDegrees:Object.freeze({
    'herriot-access':73.07978,'herriot-dales-road':163.07978,
    'herriot-askrigg-road':253.07978,'herriot-market-road':343.07978
  })
});

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Keep Dales Road intact and rotate the adjoining arms about the shared node,
// fading to the original
// alignment with zero derivative. Return the station correspondence so the
// existing vertical alignment follows the same physical points.
export function shapeDarrowbyJunction(edgeId,from,to,original,profile){
  const {node,center,blendRadius,outwardDegrees}=DARROWBY_JUNCTION;
  const target=outwardDegrees[edgeId];
  if(target===undefined||edgeId==='herriot-dales-road'||from!==node&&to!==node)return null;
  const atStart=from===node,ordered=atStart?original:[...original].reverse();
  const origin=ordered[0];
  if(distance(origin,center)>.01)throw Error('Darrowby junction origin changed');
  const probe=ordered.find(p=>distance(p,origin)>=10);
  if(!probe)throw Error('Darrowby junction arm is too short');
  const turn=wrap(target*Math.PI/180-Math.atan2(probe[1]-origin[1],probe[0]-origin[0]));
  const shaped=ordered.map(p=>{
    const dx=p[0]-origin[0],dz=p[1]-origin[1],d=Math.hypot(dx,dz);
    if(d>=blendRadius)return p.slice();
    const a=turn*(1-smooth((d-8)/(blendRadius-8))),c=Math.cos(a),s=Math.sin(a);
    return [origin[0]+c*dx-s*dz,origin[1]+s*dx+c*dz];
  });
  const points=atStart?shaped:shaped.reverse();
  const stations=points=>{const out=[0];for(let i=1;i<points.length;i++)out.push(out.at(-1)+distance(points[i-1],points[i]));return out;};
  const before=stations(original),after=stations(points);
  function remap(m){
    let lo=0,hi=before.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(before[mid]<=m)lo=mid;else hi=mid;}
    const t=(m-before[lo])/(before[hi]-before[lo]||1);
    return after[lo]+Math.max(0,Math.min(1,t))*(after[hi]-after[lo]);
  }
  return {points,lengthMeters:after.at(-1),profile:profile.map(([m,y])=>[remap(m),y])};
}

export const DARROWBY_TURN_RANGE=14;

// The rider follows a tangent-continuous line across the shared paved deck.
// Logical route distance and grade remain owned by the two original arms.
export function createDarrowbyTurn(incoming,outgoing,nodeId){
  if(nodeId!==DARROWBY_JUNCTION.node||!incoming||!outgoing||incoming.edgeId===outgoing.edgeId||
     !DARROWBY_JUNCTION.outwardDegrees[incoming.edgeId]||!DARROWBY_JUNCTION.outwardDegrees[outgoing.edgeId])return null;
  const r=DARROWBY_TURN_RANGE,at=(leg,m)=>leg.samplePosition(Math.max(0,Math.min(1,m/leg.lengthMeters)));
  if(incoming.lengthMeters<2*r||outgoing.lengthMeters<2*r)return null;
  const a=at(incoming,incoming.lengthMeters-r),d=at(outgoing,r);
  const unit=(p,q)=>{const n=distance(p,q);return n>1e-8?[(q[0]-p[0])/n,(q[1]-p[1])/n]:null;};
  const u=unit(at(incoming,incoming.lengthMeters-r-.25),at(incoming,incoming.lengthMeters-r+.25));
  const v=unit(at(outgoing,r-.25),at(outgoing,r+.25));
  if(!u||!v)return null;
  const theta=Math.acos(Math.max(-1,Math.min(1,u[0]*v[0]+u[1]*v[1])));
  const handle=theta<1e-5?2*r/3:Math.min(.75*r,4*r*Math.tan(theta/4)/(3*Math.tan(theta/2)));
  const b=[a[0]+u[0]*handle,a[1]+u[1]*handle],c=[d[0]-v[0]*handle,d[1]-v[1]*handle];
  const point=t=>{const k=1-t;return [0,1].map(i=>k**3*a[i]+3*k*k*t*b[i]+3*k*t*t*c[i]+t**3*d[i]);};
  const n=96,lengths=[0];let previous=a,minRadius=Infinity;
  for(let i=1;i<=n;i++){
    const t=i/n,k=1-t,p=point(t),v=[0,1].map(j=>3*k*k*(b[j]-a[j])+6*k*t*(c[j]-b[j])+3*t*t*(d[j]-c[j]));
    const acc=[0,1].map(j=>6*k*(c[j]-2*b[j]+a[j])+6*t*(d[j]-2*c[j]+b[j]));
    minRadius=Math.min(minRadius,Math.hypot(...v)**3/Math.max(1e-10,Math.abs(v[0]*acc[1]-v[1]*acc[0])));
    lengths.push(lengths.at(-1)+distance(previous,p));previous=p;
  }
  if(minRadius<9)return null;
  const total=lengths.at(-1),logical=2*r;
  return {minRadius,total,sample(offset){
    if(Math.abs(offset)>r+1e-8)return null;
    const f=Math.max(0,Math.min(1,(offset+r)/logical));
    // Match the source speed at both ends while following the shorter arc.
    const s=(f**3-2*f*f+f)*logical+(-2*f**3+3*f*f)*total+(f**3-f*f)*logical;
    let lo=0,hi=n;while(hi-lo>1){const m=(lo+hi)>>1;if(lengths[m]<s)lo=m;else hi=m;}
    const t=(lo+(s-lengths[lo])/(lengths[hi]-lengths[lo]||1))/n,k=1-t,p=point(t);
    const dx=3*k*k*(b[0]-a[0])+6*k*t*(c[0]-b[0])+3*t*t*(d[0]-c[0]);
    const dz=3*k*k*(b[1]-a[1])+6*k*t*(c[1]-b[1])+3*t*t*(d[1]-c[1]),m=Math.hypot(dx,dz)||1;
    return {x:p[0],z:p[1],tx:dx/m,tz:dz/m,laneFactor:1-.92*Math.sin(Math.PI*f)**2,nodeId};
  }};
}
