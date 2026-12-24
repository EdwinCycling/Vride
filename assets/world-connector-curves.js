// Named procedural connectors only. Surveyed roads, GPX closures and junction
// aprons are excluded; the ride length and elevation inputs are never changed.
const EPS=1e-8;
const hypot=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const interp=(a,b,t)=>a+(b-a)*t;
const diffAngle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

function line(points) {
  const sums=[0];
  for(let i=1;i<points.length;i++)sums.push(sums.at(-1)+hypot(points[i],points[i-1]));
  const length=sums.at(-1);
  function at(m) {
    m=clamp(m,0,length);
    let lo=1,hi=points.length-1;
    while(lo<hi){const mid=(lo+hi)>>1;if(sums[mid]<m)lo=mid+1;else hi=mid;}
    const a=points[lo-1],b=points[lo],t=(m-sums[lo-1])/(sums[lo]-sums[lo-1]||1);
    return [interp(a[0],b[0],t),interp(a[1],b[1],t)];
  }
  return {sums,length,at};
}

/** Longest instrumentally straight span: the whole line is within tolerance
 * of its chord AND every 10m heading is within headingTolerance of that chord. */
export function measureConnectorStraightness(points,{sampleStep=10,tolerance=2.5,headingToleranceDegrees=4}={}){
  const none={from:0,to:0,length:0,chord:0,maxDeviation:0};
  if(!Array.isArray(points)||points.length<2)return none;
  const base=line(points);
  if(!Number.isFinite(base.length)||base.length<EPS)return none;
  const ticks=Math.max(1,Math.ceil(base.length/Math.max(1,Number(sampleStep)||10)));
  const spacing=base.length/ticks;
  const p=Array.from({length:ticks+1},(_,i)=>base.at(i*spacing));
  const headings=p.slice(1).map((b,i)=>Math.atan2(b[1]-p[i][1],b[0]-p[i][0]));
  const h=headingToleranceDegrees*Math.PI/180;
  let best=none;
  for(let i=0;i<ticks;i++){
    let low=0,high=0;
    for(let j=i+1;j<=ticks;j++){
      const n=diffAngle(headings[j-1],headings[i]);low=Math.min(low,n);high=Math.max(high,n);
      if(high-low>2*h)break;
      const length=(j-i)*spacing;
      if(length<=best.length)continue;
      const dx=p[j][0]-p[i][0],dz=p[j][1]-p[i][1],chord=Math.hypot(dx,dz);
      if(chord<EPS)continue;
      const turn=diffAngle(Math.atan2(dz,dx),headings[i]);
      if(low<turn-h||high>turn+h)continue;
      let dev=0;
      for(let k=i+1;k<j;k++){
        dev=Math.max(dev,Math.abs((p[k][0]-p[i][0])*dz-(p[k][1]-p[i][1])*dx)/chord);
        if(dev>tolerance)break;
      }
      if(dev<=tolerance)best={from:i*spacing,to:j*spacing,length,chord,maxDeviation:dev};
    }
  }
  return best;
}

// These are world-distance windows on the 3D atlas, not ride distances.
// Direction and magnitude are hand-chosen, shallow turns, not global wobble.
const DESIGN = Object.freeze({
  'coast-to-track': [
    [1302,1658,16], [1660,2360,34], [2360,3050,-33], [3070,3580,24],
    [3590,4330,42], [4330,5120,-38], [5230,5800,34], [5800,6210,-20],
    [9670,9940,-11]
  ],
  'alpine-fork-to-track': [[135,526,25]],
  'alpine-junction-to-stelvio-gate': [[145,760,-38], [760,1390,42], [1815,2210,23]],
  'stelvio-gate-to-hill': [[138,558,23], [1160,1670,-21], [1670,1854,8], [2210,2710,27]],
  'east-bay-to-pine-trailhead': [[1640,1875,-9]],
  'pine-trailhead-to-hill': [[132,352,-8], [575,968,19], [1690,2010,-12], [2880,3190,10], [3200,3510,-12], [4396,4660,9]],
  'hill-to-bay': [[126,528,22], [528,831,-17], [842,1160,15], [1430,1700,-13], [1700,2120,23], [2120,2470,-17], [2470,2720,10]],
  'bay-to-coast-start': [[130,370,-10], [1625,1925,14], [1925,2250,-12], [2250,2880,-32], [3770,4020,13]]
});

const CELL=48;
const PROTECT_END_METERS=120;
const MIN_CLEARANCE=21; // approx. full road + trail/bridge envelopes, including overshoots
const APPROACH_EXISTING_CLEARANCE=16;
function distance2(x,z,e){
  const px=x-e.a[0],pz=z-e.a[1],t=clamp((px*e.dx+pz*e.dz)/e.sq,0,1);
  return (px-t*e.dx)**2+(pz-t*e.dz)**2;
}
function profileHeightAt(segment,mapDistance,mapLength,ascendingFiniteStations=false){
  if(typeof segment.surfaceElevation==='function'&&mapLength>EPS)return segment.surfaceElevation(clamp(mapDistance/mapLength,0,1));
  const profile=segment.elevationProfile;
  if(!Array.isArray(profile)||profile.length<2||!Number.isFinite(segment.lengthMeters)||mapLength<=EPS)return undefined;
  const station=clamp(mapDistance/mapLength,0,1)*segment.lengthMeters;
  // NaN never matched any row in the previous scan; preserve its exact fallback.
  if(Number.isNaN(station))return profile.at(-1)?.[1];
  // Invalid, unsorted or nonfinite station inputs retain the original linear semantics.
  if(!ascendingFiniteStations||!Number.isFinite(station)){
    for(let i=1;i<profile.length;i++){
      const [nextM,nextY]=profile[i],[prevM,prevY]=profile[i-1];
      if(station<=nextM){const span=nextM-prevM,t=span>EPS?clamp((station-prevM)/span,0,1):0;return prevY+(nextY-prevY)*t;}
    }
    return profile.at(-1)?.[1];
  }
  // Find the first bracketing row, including duplicates.
  let lo=1,hi=profile.length-1;
  if(station>profile[hi][0])return profile[hi][1];
  while(lo<hi){const mid=(lo+hi)>>1;if(station<=profile[mid][0])hi=mid;else lo=mid+1;}
  const [nextM,nextY]=profile[lo],[prevM,prevY]=profile[lo-1];
  const span=nextM-prevM,t=span>EPS?clamp((station-prevM)/span,0,1):0;
  return prevY+(nextY-prevY)*t;
}
function makeRoadIndex(segments){
  const bins=new Map(),key=(x,z)=>`${x}:${z}`,floor=x=>Math.floor(x/CELL);
  const active=new Map(),mapLengths=new Map(),ascendingProfiles=new Map();
  const add=s=>{
    if(s.logicalOnly || !Array.isArray(s.mapPoints))return;
    active.set(s.id,s);
    const profile=s.elevationProfile;
    ascendingProfiles.set(s.id,Array.isArray(profile)&&profile.every((p,i)=>Number.isFinite(p?.[0])&&(!i||p[0]>=profile[i-1][0])));
    mapLengths.set(s.id,line(s.mapPoints).length);
    let station=0;
    for(let i=1;i<s.mapPoints.length;i++){
      const a=s.mapPoints[i-1],b=s.mapPoints[i],dx=b[0]-a[0],dz=b[1]-a[1],sq=dx*dx+dz*dz;
      if(sq<EPS)continue;
      const length=Math.sqrt(sq),m=station+length*.5;station+=length;
      const e={id:s.id,owner:s,a,dx,dz,sq,m};
      for(let x=floor(Math.min(a[0],b[0]));x<=floor(Math.max(a[0],b[0]));x++)for(let z=floor(Math.min(a[1],b[1]));z<=floor(Math.max(a[1],b[1]));z++){
        const k=key(x,z);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(e);
      }
    }
  };
  segments.forEach(add);
  const nearest=(p,s,m,radius)=>{
    const [x,z]=p;let best=radius*radius;
    const currentY=profileHeightAt(s,m,mapLengths.get(s.id),ascendingProfiles.get(s.id));
    for(let i=floor(x-radius);i<=floor(x+radius);i++)for(let j=floor(z-radius);j<=floor(z+radius);j++)for(const e of bins.get(key(i,j))||[]){
      if(active.get(e.id)!==e.owner)continue;
      if(e.id===s.id&&Math.abs(m-e.m)<125)continue;
      const d2=distance2(x,z,e);if(d2>=best)continue;
      const otherY=profileHeightAt(e.owner,e.m,mapLengths.get(e.id),ascendingProfiles.get(e.id));
      // A 2D near-pass is a collision only on the same road level. A well-separated overpass must not veto an unrelated bend.
      if(Number.isFinite(currentY)&&Number.isFinite(otherY)&&Math.abs(currentY-otherY)>6)continue;
      best=Math.min(best,d2);
    }
    return Math.sqrt(best);
  };
  return {nearest,add};
}
function displaced(p,base,m,amount) {
  if(Math.abs(amount)<EPS)return p;
  const a=base.at(m-9),b=base.at(m+9),dx=b[0]-a[0],dz=b[1]-a[1],r=Math.hypot(dx,dz)||1;
  return [p[0]-dz/r*amount,p[1]+dx/r*amount];
}
// C2 at both ends, with one continuous broad apex.
function shift(m,from,to,amplitude){
  if(m<=from||m>=to)return 0;
  const t=(m-from)/(to-from),q=t*(1-t)*4;
  return amplitude*q*q*q;
}
function trialBand(segment,base,nearest,from,to,amplitude,allowed) {
  const count=Math.max(2,Math.ceil((to-from)/2.5));
  let clearance=100,largestHeading=0,length=0,previous=base.at(from);
  for(let i=1;i<count;i++){
    const m=interp(from,to,i/count),p=base.at(m),q=displaced(p,base,m,shift(m,from,to,amplitude));
    const first=nearest(p,segment,m,25),after=nearest(q,segment,m,100);
    if(first<APPROACH_EXISTING_CLEARANCE || after<MIN_CLEARANCE || (allowed&&!allowed(q,p,segment,m)))return null;
    clearance=Math.min(clearance,after);
    const a=base.at(m-(to-from)/count),b=base.at(m+(to-from)/count);
    largestHeading=Math.max(largestHeading,Math.abs(diffAngle(Math.atan2(q[1]-previous[1],q[0]-previous[0]),Math.atan2(b[1]-a[1],b[0]-a[0]))));
    if(largestHeading>.32)return null;
    length+=hypot(previous,q);previous=q;
  }
  length+=hypot(previous,base.at(to));
  if(Math.abs(length-(to-from))>Math.max(4,(to-from)*.025))return null;
  return {from,to,amplitude,clearance,largestHeading};
}

/**
 * Shape a built World Route graph (already in local metres).
 * An optional predicate adds terrain/shore clearance. Returns graph + reports;
 * input is not mutated and excluded segment identities are retained.
 */
export function shapeWorldConnectorCurves(graph,{allowed,measure=true}={}){
  const reports=[], index=makeRoadIndex(graph.segments), replacements=new Map();
  for(const segment of graph.segments){
    const design=DESIGN[segment.id];
    if(segment.kind!=='connector'||!design||segment.mapPoints?.length<2)continue;
    const base=line(segment.mapPoints), occupied=[],rejected=[];
    const sorted=design.map(([a,b,amount])=>[Math.max(PROTECT_END_METERS,a),Math.min(base.length-PROTECT_END_METERS,b),amount]);
    for(const [from,to,amplitude] of sorted){
      if(to-from<130 || occupied.some(x=>x.from<to&&x.to>from)){rejected.push({from,to,why:'protected approach or adjacent band'});continue;}
      let selected=null;
      for(const gain of [1,-1,.76,-.76,.52,-.52]){
        selected=trialBand(segment,base,index.nearest,from,to,amplitude*gain,allowed);
        if(selected)break;
      }
      if(selected)occupied.push(selected);
      else rejected.push({from,to,why:'road/terrain clearance or turn bound'});
    }
    const mapPoints=segment.mapPoints.map((p,i)=>{
      const m=base.sums[i], band=occupied.find(x=>m>x.from&&m<x.to);
      return band?displaced(p,base,m,shift(m,band.from,band.to,band.amplitude)):p;
    });
    if(occupied.length){
      const shaped={...segment,mapPoints};replacements.set(segment.id,shaped);index.add(shaped);
    }
    reports.push({id:segment.id,logicalLength:segment.lengthMeters,
      ...(measure?{before:measureConnectorStraightness(segment.mapPoints),after:measureConnectorStraightness(mapPoints)}:{}),
      physicalBefore:base.length,physicalAfter:line(mapPoints).length,accepted:occupied,rejected});
  }
  return {graph:{...graph,segments:graph.segments.map(s=>replacements.get(s.id)??s)},reports};
}
