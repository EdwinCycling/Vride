const RANGE=11,CONTROL=.34;
const add=(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k];
const vec=(a,b)=>{const x=b[0]-a[0],z=b[1]-a[1],n=Math.hypot(x,z)||1;return[x/n,z/n];};
const norm=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// Scoped riding line across the existing Hill Gate fan between the descent and
// the authored Alpine Fork connector. No road, surveyed profile or ride station
// moves. If either checked approach changes, leave the original route in use.
export function createHillGateTrajectory(descentAt,outboundAt,descentLength,outboundLength){
 const a=descentAt(descentLength-RANGE),d=outboundAt(RANGE),node=descentAt(descentLength);
 if(norm(a,[node[0]+9.7525876619584,node[1]-6.4722045465605])>.30||norm(d,[node[0]+11.7872800317451,node[1]+1.4491980172485])>.30)return null;
 const incoming=vec(descentAt(descentLength-RANGE-.5),descentAt(descentLength-RANGE+.5));
 const outgoing=vec(outboundAt(RANGE-.5),outboundAt(RANGE+.5));
 const b=add(a,incoming,RANGE*CONTROL),c=add(d,outgoing,-RANGE*CONTROL);
 const length=2*RANGE,du0=length/(3*norm(a,b)),du1=length/(3*norm(c,d));
 const refs=[0,5,10,15,20].flatMap(m=>[{id:'greenfell-descent',ratio:1-m/descentLength},{id:'stelvio-gate-to-hill',ratio:1-m/outboundLength}]);
 const sample=(offset,reversed=false)=>{
  if(Math.abs(offset)>RANGE+1e-8)return null;
  const u=Math.max(0,Math.min(1,((reversed?-offset:offset)+RANGE)/length));
  const t=(u**3-2*u*u+u)*du0+(-2*u**3+3*u*u)+(u**3-u*u)*du1,k=1-t;
  const x=k**3*a[0]+3*k*k*t*b[0]+3*k*t*t*c[0]+t**3*d[0],z=k**3*a[1]+3*k*k*t*b[1]+3*k*t*t*c[1]+t**3*d[1];
  const tangent=[3*k*k*(b[0]-a[0])+6*k*t*(c[0]-b[0])+3*t*t*(d[0]-c[0]),3*k*k*(b[1]-a[1])+6*k*t*(c[1]-b[1])+3*t*t*(d[1]-c[1])];
  const n=Math.hypot(...tangent)||1,sign=reversed?-1:1;
  return {x,z,tx:tangent[0]/n*sign,tz:tangent[1]/n*sign,laneFactor:1-.92*Math.sin(Math.PI*u)**2,refs};
 };
 return {sample,halfRange:RANGE};
}
