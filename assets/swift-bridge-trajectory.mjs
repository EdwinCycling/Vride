// Optical steering only, for the two exact authored bridge loop closures.
// The bridge axis, deck, pavement ownership and logical timing line remain unchanged.
export const SWIFT_BRIDGE_TURN_RANGE=12;
const SPECS=Object.freeze({
 azure:{shore:'scenicloop-azure-3',bridge:'scenicloop-azure-water-bridge',node:'scenicloop-azure-n0',shoreLength:5508.242628829396,bridgeLength:9450.910463547767,flag:'azureSupportedBridge',anchor:[12608.007625797622,-20819.15724313433],shore4:[12607.313479990078,-20823.096803891855],shore12:[12605.936052161478,-20830.97783241777],bridge4:[12607.123064716918,-20815.25805466355],bridge12:[12605.776031175506,-20807.37712681159]},
 crown:{shore:'scenicloop-crown-3',bridge:'scenicloop-crown-water-bridge',node:'scenicloop-crown-n0',shoreLength:5477.515256734044,bridgeLength:9040.233084347308,flag:'crownSupportedBridge',anchor:[-5406.804833913164,-20838.08915930496],shore4:[-5405.057621694717,-20841.687665163572],shore12:[-5401.556693233927,-20848.881515699082],bridge4:[-5409.676829741913,-20835.303578504638],bridge12:[-5415.146646088675,-20829.464446688562]}
});
const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),clamp=x=>Math.max(0,Math.min(1,x)),at=(l,m)=>l.samplePosition(clamp(m/l.lengthMeters)),smooth=t=>t*t*(3-2*t);
const near=(a,b)=>d(a,b)<.02,sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,n)=>a.map(x=>x*n),norm=a=>Math.hypot(...a),unit=a=>mul(a,1/(norm(a)||1));
function certifies(l,s,isShore,rev){
 if(l.segment?.surfaceSource||l.segment?.surfaceRetrace||l.segment?.nativePoseAt||l.segment?.sharedRoad||Math.abs(l.lengthMeters-(isShore?s.shoreLength:s.bridgeLength))>1e-7)return false;
 if(!isShore&&!l.segment?.[s.flag])return false;
 const p=m=>at(l,rev?l.lengthMeters-m:m);
 return near(p(0),s.anchor)&&near(p(4),isShore?s.shore4:s.bridge4)&&near(p(12),isShore?s.shore12:s.bridge12);
}
export function swiftBridgePair(a,b){
 if(!a||!b)return null;
 const s=Object.values(SPECS).find(s=>s.node===a.toNodeId&&s.node===b.fromNodeId);
 if(!s)return null;
 const forward=a.edgeId===s.shore&&!a.reversed&&b.edgeId===s.bridge&&!b.reversed;
 const reverse=a.edgeId===s.bridge&&a.reversed&&b.edgeId===s.shore&&b.reversed;
 if(!forward&&!reverse)return null;
 return certifies(a,s,forward,true)&&certifies(b,s,reverse,false)?s:null;
}
function hermite(A,B,u,v,t,r){
 const t2=t*t,t3=t2*t;
 return {
  p:A.map((a,i)=>(2*t3-3*t2+1)*a+(t3-2*t2+t)*r*u[i]+(-2*t3+3*t2)*B[i]+(t3-t2)*r*v[i]),
  q:A.map((a,i)=>((6*t2-6*t)*a+(3*t2-4*t+1)*r*u[i]+(-6*t2+6*t)*B[i]+(3*t2-2*t)*r*v[i])/r),
  a:A.map((a,i)=>((12*t-6)*a+(6*t-4)*r*u[i]+(-12*t+6)*B[i]+(6*t-2)*r*v[i])/(r*r))
 };
}
export function createSwiftBridgeTrajectory(a,b){
 const s=swiftBridgePair(a,b);if(!s)return null;
 const r=SWIFT_BRIDGE_TURN_RANGE,A=at(a,a.lengthMeters-r),N=s.anchor,D=at(b,r),
  u=sub(at(a,a.lengthMeters-r+.25),at(a,a.lengthMeters-r-.25)).map(v=>2*v),v=sub(at(b,r+.25),at(b,r-.25)).map(v=>2*v),
  left=mul(sub(N,at(a,a.lengthMeters-1)),1),right=sub(at(b,1),N),center=mul(unit(unit(left).map((w,i)=>w+unit(right)[i])),(norm(left)+norm(right))/2);
 const evaluate=m=>m<0?hermite(A,N,u,center,(m+r)/r,r):hermite(N,D,center,v,m/r,r);
 let radius=Infinity,minRate=Infinity,maxRate=0,maxDeviation=0,arc=0,prev=A;
 for(let i=0;i<=240;i++){
  const m=-r+2*r*i/240,p=evaluate(m),speed=norm(p.q),k=Math.abs(p.q[0]*p.a[1]-p.q[1]*p.a[0]);
  radius=Math.min(radius,speed**3/Math.max(1e-10,k));minRate=Math.min(minRate,speed);maxRate=Math.max(maxRate,speed);
  maxDeviation=Math.max(maxDeviation,d(p.p,m<0?at(a,a.lengthMeters+m):at(b,m)));if(i)arc+=d(prev,p.p);prev=p.p;
 }
 if(radius<12||minRate<.97||maxRate>1.03||maxDeviation>.5||Math.abs(arc-2*r)>.10)return null;
 return {halfRange:r,stats:{radius,minRate,maxRate,maxDeviation,arc},sample(m){if(Math.abs(m)>r+1e-8)return null;const p=evaluate(Math.max(-r,Math.min(r,m))),t=unit(p.q);return{x:p.p[0],z:p.p[1],tx:t[0],tz:t[1],nodeId:s.node,laneFactor:smooth(clamp(Math.abs(m)/7)),swiftBridgeOptical:true};}};
}
