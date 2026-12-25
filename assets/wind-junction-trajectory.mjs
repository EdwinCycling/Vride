const PRE=11, POST=11, CONTROL=.34;
const add=(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k];
const vec=(a,b)=>{const x=b[0]-a[0],z=b[1]-a[1],n=Math.hypot(x,z)||1;return[x/n,z/n];};
const norm=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// Only a riding line, on the two existing paved arms and apron. The
// underlying route's station, elevation, terrain and 10km wind stay intact.
export function createWindBayTrajectory(canyonAt,returnAt,canyonLength,returnLength){
 const a=canyonAt(canyonLength-PRE),d=returnAt(POST),node=canyonAt(canyonLength);
 // The proof belongs to these specific virtual road approaches. A future
 // builder that changes the geometry must re-prove the existing contact.
 if(norm(a,[node[0]-1.885,node[1]-10.852])>.30||norm(d,[node[0]-8.118,node[1]-7.677])>.30)return null;
 const incoming=vec(canyonAt(canyonLength-PRE-.5),canyonAt(canyonLength-PRE+.5));
 const outgoing=vec(returnAt(POST-.5),returnAt(POST+.5));
 const b=add(a,incoming,PRE*CONTROL),c=add(d,outgoing,-POST*CONTROL);
 const length=PRE+POST,du0=length/(3*norm(a,b)),du1=length/(3*norm(c,d));
 const refs=[0,5,10,15,20].flatMap(m=>[{id:'windy-canyon',ratio:1-m/canyonLength},{id:'bay-to-coast-start',ratio:m/returnLength}]);
 const sample=(offset,reversed=false)=>{
  if(Math.abs(offset)>PRE+1e-8)return null;
  const u=Math.max(0,Math.min(1,((reversed?-offset:offset)+PRE)/length));
  // Match entry/exit velocity, not just endpoint position and heading.
  const t=(u**3-2*u*u+u)*du0+(-2*u**3+3*u*u)+(u**3-u*u)*du1,k=1-t;
  const x=k**3*a[0]+3*k*k*t*b[0]+3*k*t*t*c[0]+t**3*d[0],z=k**3*a[1]+3*k*k*t*b[1]+3*k*t*t*c[1]+t**3*d[1];
  const tangent=[3*k*k*(b[0]-a[0])+6*k*t*(c[0]-b[0])+3*t*t*(d[0]-c[0]),3*k*k*(b[1]-a[1])+6*k*t*(c[1]-b[1])+3*t*t*(d[1]-c[1])];
  const n=Math.hypot(...tangent)||1,sign=reversed?-1:1;
  return {x,z,tx:tangent[0]/n*sign,tz:tangent[1]/n*sign,laneFactor:1-.92*Math.sin(Math.PI*u)**2,
   // Candidate pavement owners are adjacent to the existing shared junction,
   // not a nearest arbitrary road or a flyover.
   refs};
 };
 return {sample,halfRange:PRE};
}
