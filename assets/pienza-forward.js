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

function legacyAlignedCourse(route, mapScale) {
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

const polylineLength = points => points.slice(1).reduce((sum, point, index) =>
  sum + Math.hypot(point[0] - points[index][0], point[1] - points[index][1]), 0);

function pienzaLoopPart(points, elevationAt, source = null) {
  const lengthMeters = polylineLength(points);
  return { points, lengthMeters, elevationAt, source };
}

function sourceSlice(course, startMeters, endMeters, elevationSampler) {
  const points = course.geometryPoints;
  const cumulative = [0];
  for (let index = 1; index < points.length; index++) {
    cumulative[index] = cumulative[index - 1] + Math.hypot(
      points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]
    );
  }
  const sourceScale = cumulative.at(-1) / course.lengthMeters;
  const at = station => {
    const distance = Math.max(0, Math.min(cumulative.at(-1), station * sourceScale));
    let index = 1;
    while (index < cumulative.length - 1 && cumulative[index] < distance) index++;
    const span = cumulative[index] - cumulative[index - 1];
    const t = span ? (distance - cumulative[index - 1]) / span : 0;
    return points[index - 1].map((value, axis) => value + (points[index][axis] - value) * t);
  };
  const lo = startMeters * sourceScale, hi = endMeters * sourceScale;
  const slice = [at(startMeters)];
  for (let index = 1; index < points.length - 1; index++) {
    if (cumulative[index] > lo + 1e-5 && cumulative[index] < hi - 1e-5) slice.push(points[index]);
  }
  slice.push(at(endMeters));
  const sourceSpan = endMeters - startMeters;
  const length = polylineLength(slice);
  return pienzaLoopPart(slice, distance => elevationSampler(startMeters + sourceSpan * distance / length),
    { startMeters, endMeters });
}

function joinParts(parts) {
  const points = [];
  const profile = [];
  let offset = 0;
  for (const part of parts) {
    const partLength = part.lengthMeters;
    if (!points.length) points.push(...part.points);
    else {
      const gap = Math.hypot(points.at(-1)[0] - part.points[0][0], points.at(-1)[1] - part.points[0][1]);
      if (gap > 0.05) throw new Error(`Pienza authored parts do not join (${gap.toFixed(2)}m)`);
      points.push(...part.points.slice(1));
    }
    const samples = Math.max(1, Math.ceil(partLength / 5));
    for (let index = profile.length ? 1 : 0; index <= samples; index++) {
      const local = partLength * index / samples;
      profile.push([offset + local, part.elevationAt(local)]);
    }
    offset += partLength;
  }
  return { points, profile, lengthMeters: offset };
}

function sampledHeight(profile) {
  return distance => {
    const index = profile.findIndex(point => point[0] >= distance);
    if (index < 0) return profile.at(-1)[1];
    if (!index) return profile[0][1];
    const [a, b] = [profile[index - 1], profile[index]];
    const t = (distance - a[0]) / (b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * t;
  };
}

function smoothHeight(from, to, length) {
  return distance => {
    const t = Math.max(0, Math.min(1, distance / length));
    const eased = t * t * (3 - 2 * t);
    return from + (to - from) * eased;
  };
}

/**
 * One authored closed Pienza circuit using the two existing recorded climbs.
 * `pienza-route` remains high→low (La Rampa); `pienza-close` is low→high (La Balza).
 * The old duplicated pass and steep synthetic closure are deliberately removed.
 */
export function pienzaForwardCourse(recorded, mapScale) {
  if (recorded.id !== 'pienza' || recorded.lengthMeters !== originalLength) return recorded;
  const course = legacyAlignedCourse(recorded, mapScale);
  const height = distance => sampleElevation(course.elevationProfile, distance);
  const high = [0, 0], low = [229.29, 1198.35];
  // Two opposite arcs make a simple polygon: Rampa on the east, Balza on the west.
  const routeControls = [high, [900,-500], [2200,-300], [3200,500], [3300,1800], [2600,2800], [1700,2900], [1300,2000], [1000,800], [529,848], low];
  // Keep the high western Balza approach clear of the separate shared-world gateway connector.
  // The climb profile is unchanged; only this virtual loop's plan position is moved to prevent stacked roadbeds.
  const closeControls = [low, [-71,1548], [-1500,2000], [-2800,1300], [-3200,0], [-2700,-1400], [-1600,-2200], [-600,-1800], [-1200,-1300], [-1500,-500], [-1200,0], [-600,350], high];
  const routeLength = lengthOf(routeControls), closeLength = lengthOf(closeControls);
  const rampaStart = 3500, rampaSummit = rampaStart + 1364;
  const balzaStart = 350, balzaSummit = balzaStart + 2770;
  const rampaFoot = height(13846), rampaTop = height(15210);
  const balzaFoot = height(5618), balzaTop = height(8388);
  const eased = (a, b, t) => { const u=Math.max(0,Math.min(1,t)); return a+(b-a)*u*u*(3-2*u); };
  const routeProfile=[];
  for(let d=0;d<=routeLength;d+=5){
    const h=d<rampaStart?eased(height(0),rampaFoot,d/rampaStart)
      :d<=rampaSummit?height(13846+d-rampaStart)
      :eased(rampaTop,height(course.lengthMeters),(d-rampaSummit)/(routeLength-rampaSummit));
    routeProfile.push([d,h]);
  }
  if(routeProfile.at(-1)[0]<routeLength)routeProfile.push([routeLength,height(course.lengthMeters)]);
  const closeProfile=[];
  for(let d=0;d<=closeLength;d+=5){
    const h=d<balzaStart?eased(height(course.lengthMeters),balzaFoot,d/balzaStart)
      :d<=balzaSummit?height(5618+d-balzaStart)
      :eased(balzaTop,height(0),(d-balzaSummit)/(closeLength-balzaSummit));
    closeProfile.push([d,h]);
  }
  if(closeProfile.at(-1)[0]<closeLength)closeProfile.push([closeLength,height(0)]);
  const mapStart=[1300,600]; const mapAt=([x,y])=>[mapStart[0]+x/mapScale,mapStart[1]+y/mapScale];
  const mapEnd=mapAt(low);
  const mapClosurePoints=closeControls.map(([x,y])=>[mapEnd[0]+(x-low[0])/mapScale,mapEnd[1]+(y-low[1])/mapScale]);
  const ascent=profile=>profile.slice(1).reduce((sum,p,i)=>sum+Math.max(0,p[1]-profile[i][1]),0);
  return {
    ...recorded, geometryPoints:routeControls, mapPoints:routeControls.map(mapAt), mapStart, mapEnd,
    lengthMeters:routeLength, startElevationMeters:height(0), endElevationMeters:height(course.lengthMeters),
    elevationProfile:routeProfile,
    closeGeometryPoints:closeControls.map(([x,y])=>[x-low[0],y-low[1]]), mapClosurePoints,
    closingLengthMeters:closeLength, closeElevationProfile:closeProfile,
    ascentMeters:ascent(routeProfile)+ascent(closeProfile), rawAscentMeters:ascent(routeProfile)+ascent(closeProfile),
    sampledAscentMeters:ascent(routeProfile)+ascent(closeProfile),
    source:'Authored virtual Pienza circuit using the two existing climb elevation profiles; overall geometry is not the recorded GPX.',
    // Explicit virtual-course labels, not an automatic or official road-race classification.
    // Cat. 4 is the existing lowest label used for similarly short/modest virtual ascents
    // (e.g. Poggio della Toscana). Timing gates and profile fingerprints stay unchanged.
    pienzaMainClimbs:[
      {id:'pienza-2',name:'La Rampa dei Cipressi',direction:'forward',startMeters:rampaStart,summitMeters:rampaSummit,category:4,categoryStatus:'provisional',profileNamespace:'pienza-authored-v2'},
      {id:'pienza-rv-1',name:'Risalita dal fondovalle (tegenrichting)',direction:'reverse',startMeters:20,summitMeters:routeLength-rampaSummit,category:4,categoryStatus:'provisional',profileNamespace:'pienza-authored-v2'},
      {id:'pienza-rv-2',name:'Risalita naar het hoge knooppunt (tegenrichting)',direction:'reverse',startMeters:routeLength-rampaStart,summitMeters:routeLength-60,category:4,categoryStatus:'provisional',profileNamespace:'pienza-authored-v2'}
    ],
    pienzaCloseClimbs:[{id:'pienza-1',name:'La Balza della Val d\u2019Orcia',direction:'forward',startMeters:balzaStart,summitMeters:balzaSummit,category:4,categoryStatus:'provisional',profileNamespace:'pienza-authored-v2'}],
    forwardAlignment:{originalLengthMeters:recorded.lengthMeters,authoredVirtualCourse:true,preservedClimbs:['La Balza della Val d\u2019Orcia','La Rampa dei Cipressi']}
  };
}
