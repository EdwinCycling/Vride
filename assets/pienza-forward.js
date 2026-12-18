export const PIENZA_FORWARD_START = 15240;
export const PIENZA_FORWARD_END = 26300;
const originalLength = 27563;
const metresPerPoint = 20;
const lengthOf = points => points.slice(1).reduce((sum, p, k) => sum + Math.hypot(p[0]-points[k][0],p[1]-points[k][1]),0);
const transport = (a,b) => {
  const x=b[0]-a[0], y=b[1]-a[1], length=Math.hypot(x,y);
  return [x/length,y/length];
};
const sampleElevation = (profile,d) => {
  const end=profile.findIndex(p=>p[0]>=d);
  if(end<0)return profile.at(-1)[1];
  if(end===0)return profile[0][1];
  const [a,b]=[profile[end-1],profile[end]];
  return a[1]+(b[1]-a[1])*(d-a[0])/(b[0]-a[0]);
};

export function pienzaForwardCourse(route, mapScale) {
  if(route.id!=='pienza' || route.lengthMeters!==originalLength)return route;
  const points=route.geometryPoints;
  const i=PIENZA_FORWARD_START/metresPerPoint, j=PIENZA_FORWARD_END/metresPerPoint;
  const a=points[i],b=points[j],u=transport(points[i-1],a),v=transport(b,points[j+1]);
  // Use an authored transition only at the two closest turns with a viable forward continuation.
  const p=a.map((x,k)=>x+u[k]*48),q=b.map((x,k)=>x-v[k]*30);
  const transition=[a,...Array.from({length:14},(_,index)=>{
    const t=(index+1)/15,s=1-t;
    return a.map((x,k)=>s**3*x + 3*s*s*t*p[k] + 3*s*t*t*q[k] + t**3*b[k]);
  }),b];
  const connectorMeters=Math.round(lengthOf(transition)*route.lengthMeters/lengthOf(points));
  const removedMeters=PIENZA_FORWARD_END-PIENZA_FORWARD_START-connectorMeters;
  const lengthMeters=route.lengthMeters-removedMeters;
  const geometryPoints=[...points.slice(0,i+1),...transition.slice(1,-1),...points.slice(j)];
  const mapRoute=geometryPoints.map(([x,y])=>[route.mapStart[0]+x/mapScale,route.mapStart[1]+y/mapScale]);
  const mapPoints=[...mapRoute.filter((_,k)=>k%9===0),route.mapEnd];
  // Extend the vertical blend onto both old approaches. The drawn road and trainer use one profile.
  const blendStart=PIENZA_FORWARD_START-85, oldBlendEnd=PIENZA_FORWARD_END+85, blendEnd=oldBlendEnd-removedMeters;
  const height=d=>sampleElevation(route.elevationProfile,d);
  const startHeight=height(blendStart),endHeight=height(oldBlendEnd),span=blendEnd-blendStart;
  const startSlope=(height(blendStart+10)-height(blendStart-10))/20;
  const endSlope=(height(oldBlendEnd+10)-height(oldBlendEnd-10))/20;
  const blend=Array.from({length:Math.ceil(span/5)+1},(_,k)=>{
    const d=Math.min(blendEnd,blendStart+k*5),t=(d-blendStart)/span;
    return [d,(2*t**3-3*t*t+1)*startHeight+(t**3-2*t*t+t)*span*startSlope+(-2*t**3+3*t*t)*endHeight+(t**3-t*t)*span*endSlope];
  });
  const elevationProfile=[...route.elevationProfile.filter(([d])=>d<blendStart),...blend,
    ...route.elevationProfile.filter(([d])=>d>oldBlendEnd).map(([d,y])=>[d-removedMeters,y])];
  const ascentMeters=elevationProfile.slice(1).reduce((sum,[,y],k)=>sum+Math.max(0,y-elevationProfile[k][1]),0);
  return {...route,lengthMeters,geometryPoints,mapPoints,elevationProfile,ascentMeters,rawAscentMeters:ascentMeters,sampledAscentMeters:ascentMeters,
    source:route.source+' · local forward-only alignment (short synthetic connector)',
    forwardAlignment:{ originalLengthMeters:route.lengthMeters, spliceStartMeters:PIENZA_FORWARD_START, spliceEndMeters:PIENZA_FORWARD_START+connectorMeters }};
}
