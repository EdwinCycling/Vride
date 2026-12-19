const PIENZA_FOOTPRINTS = [
  {id:'pienza-1',name:'Pienza · Klim 1',foot:[5100,6100],top:[8000,8900]},
  {id:'pienza-2',name:'Pienza · Klim 2',foot:[13400,14200],top:[15000,15700]}
];
export function getPienzaClimbs(segment) {
  if (segment?.id !== 'pienza-route' || !Array.isArray(segment.elevationProfile)) return [];
  const profile=segment.elevationProfile;
  const extremum=([l,h],sign)=>profile.filter(([d,y])=>d>=l&&d<=h&&Number.isFinite(y))
    .reduce((acc,p)=>!acc||sign*p[1]>sign*acc[1]?p:acc,null);
  return PIENZA_FOOTPRINTS.flatMap(({id,name,foot,top})=>{
    const start=extremum(foot,-1),summit=extremum(top,1);
    if(!start||!summit||summit[1]<=start[1]||summit[0]<=start[0])return [];
    const startMeters=start[0], summitMeters=summit[0], lengthMeters=summitMeters-startMeters;
    // Fingerprint only the actually used climb; edits elsewhere on the loop don't split records.
    let fp=2166136261;
    for(const c of JSON.stringify(profile.filter(([d])=>d>=startMeters&&d<=summitMeters)))fp=Math.imul(fp^c.charCodeAt(0),16777619)>>>0;
    return [{id,name,segmentId:segment.id,startMeters,summitMeters,lengthMeters,
      ascentMeters:Math.round((summit[1]-start[1])*10)/10,summitElevationMeters:summit[1],
      profileKey:[id,'forward',startMeters,summitMeters,fp.toString(16)].join(':')}];
  });
}
export function createClimbTracker(climbs,{previewMeters=200,maxStepMeters=100}={}) {
  let prev=null,attempt=null;
  const reset=()=>{prev=null;attempt=null;};
  return {reset,tick(next){
    const blank={upcoming:null,active:null,finished:null};
    const {progressMeters:d,elapsedSeconds:t,direction,lap,segmentId}=next;
    if(direction!=='forward'||!Number.isFinite(d)||!Number.isFinite(t)){reset();return blank;}
    const same=prev&&prev.lap===lap&&prev.segmentId===segmentId;
    const dx=same?d-prev.progressMeters:0;
    const contiguous=same&&dx>=0&&dx<=maxStepMeters&&t>=prev.elapsedSeconds;
    if(!contiguous)attempt=null;
    const within=climbs.filter(c=>c.segmentId===segmentId);
    const cross=bound=>prev.elapsedSeconds+(t-prev.elapsedSeconds)*(bound-prev.progressMeters)/dx;
    if(contiguous&&dx>0&&!attempt){
      const c=within.find(x=>prev.progressMeters<=x.startMeters&&d>x.startMeters);
      if(c)attempt={climb:c,lap,startedElapsed:cross(c.startMeters)};
    }
    let finished=null;
    if(attempt&&contiguous&&dx>0&&prev.progressMeters<attempt.climb.summitMeters&&d>=attempt.climb.summitMeters){
      const {climb,startedElapsed}=attempt, endedElapsed=cross(climb.summitMeters);
      if(endedElapsed>startedElapsed)finished={...climb,climbId:climb.id,lap,complete:true,direction:'forward',elapsedSeconds:endedElapsed-startedElapsed,startedElapsed,endedElapsed};
      attempt=null;
    }
    const active=attempt?{...attempt,distanceMeters:d-attempt.climb.startMeters,elapsedSeconds:t-attempt.startedElapsed}:null;
    const upcoming=within.find(c=>d<=c.startMeters&&c.startMeters-d<=previewMeters);
    prev={...next};
    return {upcoming:upcoming?{...upcoming,distanceMeters:upcoming.startMeters-d}:null,active,finished};
  }};
}
export function rankPersonalClimbAttempts(rides,profileKey,limit=3) {
  if(!profileKey) return [];
  const seen=new Set(), results=[];
  for(const ride of Array.isArray(rides)?rides:[]){
    if(!ride?.id)continue;
    for(const c of ride.climbResults||[]){
      if(c?.complete!==true||c.direction!=='forward'||c.profileKey!==profileKey||!Number.isFinite(c.elapsedSeconds)||c.elapsedSeconds<=0||!Number.isInteger(c.lap)||c.lap<1)continue;
      const attemptId=JSON.stringify([ride.id,c.lap,profileKey]);
      if(seen.has(attemptId))continue;
      seen.add(attemptId);
      results.push({...c,attemptId,rideId:ride.id,date:ride.startedAt||null});
    }
  }
  return results.sort((a,b)=>a.elapsedSeconds-b.elapsedSeconds||String(a.date||'').localeCompare(String(b.date||''))||a.attemptId.localeCompare(b.attemptId)).slice(0,Math.max(0,limit));
}
