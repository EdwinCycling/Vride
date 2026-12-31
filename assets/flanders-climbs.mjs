// Stations follow the recorded GPX, in metres from the source edge's start.
// Repeated passes share the same physical climb name and road treatment.
export const FLANDERS_EDGE = 'tuesday-flanders-route';
export const FLANDERS_CLIMBS = Object.freeze([
  Object.freeze({id:'oude-kwaremont',name:'Oude Kwaremont',startMeters:2464,summitMeters:4977,cobblesFrom:3064,width:4.1}),
  Object.freeze({id:'paterberg',name:'Paterberg',startMeters:8444,summitMeters:8799,cobblesFrom:8444,width:3.1}),
  Object.freeze({id:'oude-kwaremont',name:'Oude Kwaremont',startMeters:11297,summitMeters:13806,cobblesFrom:11897,width:4.1}),
  Object.freeze({id:'paterberg',name:'Paterberg',startMeters:17281,summitMeters:17630,cobblesFrom:17281,width:3.1})
]);

const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
// Source-window mapping also works for the individual climb catalogue courses.
export function flandersStation(segment,station){
  if(segment?.id===FLANDERS_EDGE)return station;
  if(segment?.sourceEdgeId===FLANDERS_EDGE&&Number.isFinite(segment.sourceFrom)&&Number.isFinite(segment.sourceTo))
    return segment.sourceFrom+clamp(station/segment.lengthMeters)*(segment.sourceTo-segment.sourceFrom);
  return null;
}
export function flandersSurface(segment,station){
  const road=segment?.flandersRoad;
  if(road){
    const t=clamp(station/segment.lengthMeters), length=segment.lengthMeters;
    const narrow=smooth(t*length/30)*smooth((1-t)*length/30);
    const lo=road.stoneFrom,hi=road.stoneTo,fade=12/length;
    const stone=smooth((t-lo+fade/2)/fade)*smooth((hi+fade/2-t)/fade);
    return {width:road.width,narrow,stone};
  }
  const d=flandersStation(segment,station);
  if(d===null)return null;
  for(const c of FLANDERS_CLIMBS){
    if(d<c.cobblesFrom-35||d>c.summitMeters+35)continue;
    const narrow=smooth((d-c.cobblesFrom+35)/35)*smooth((c.summitMeters+35-d)/35);
    const stone=smooth((d-c.cobblesFrom+6)/12)*smooth((c.summitMeters+6-d)/12);
    return {width:c.width,narrow,stone};
  }
  return null;
}
export function flandersRoadWidth(segment,station,base=7){
  const f=flandersSurface(segment,station);
  return f?base+(f.width-base)*f.narrow:base;
}
function elevation(profile,d){
  if(!profile?.length)return NaN;
  let lo=0,hi=profile.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(profile[m][0]<d)lo=m;else hi=m;}
  const [a,y]=profile[lo],[b,z]=profile[hi];
  return y+(z-y)*clamp((d-a)/(b-a||1));
}
export function flandersClimbAscent(segment,climb){
  if(segment?.flandersNetwork&&segment.elevationProfile?.length){
    const gain=elevation(segment.elevationProfile,climb.summitMeters)-elevation(segment.elevationProfile,climb.startMeters);
    return Number.isFinite(gain)&&gain>0?Math.round(gain*10)/10:null;
  }
  if(!segment?.elevationProfile?.length)return null;
  const full=segment.id===FLANDERS_EDGE;
  if(!full&&segment.sourceEdgeId!==FLANDERS_EDGE)return null;
  const from=full?0:segment.sourceFrom,to=full?segment.lengthMeters:segment.sourceTo;
  if(!(to>from)||climb.startMeters<from||climb.summitMeters>to)return null;
  const at=d=>elevation(segment.elevationProfile,(d-from)/(to-from)*segment.lengthMeters);
  const gain=at(climb.summitMeters)-at(climb.startMeters);
  return Number.isFinite(gain)&&gain>0?Math.round(gain*10)/10:null;
}
export function getFlandersClimbs(segment,direction='forward'){
  if(segment?.id!==FLANDERS_EDGE||direction!=='forward'||!Array.isArray(segment.elevationProfile))return [];
  return FLANDERS_CLIMBS.flatMap(c=>{
    if(c.summitMeters>segment.lengthMeters)return [];
    const a=elevation(segment.elevationProfile,c.startMeters),b=elevation(segment.elevationProfile,c.summitMeters);
    if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)return [];
    const lengthMeters=c.summitMeters-c.startMeters;
    let fp=2166136261;
    for(const ch of JSON.stringify(segment.elevationProfile.filter(([d])=>d>=c.startMeters&&d<=c.summitMeters)))fp=Math.imul(fp^ch.charCodeAt(0),16777619)>>>0;
    const id=c.id+'-'+c.startMeters;
    return [{id,name:c.name,direction,segmentId:segment.id,startMeters:c.startMeters,summitMeters:c.summitMeters,lengthMeters,
      ascentMeters:Math.round((b-a)*10)/10,summitElevationMeters:b,sourceKind:'recorded-gpx',
      profileKey:['flanders-v1',id,direction,fp.toString(16)].join(':')}];
  });
}
