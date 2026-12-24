import { createElevationProfileSampler } from './world-route-runtime.js?v=22';
const PIENZA_FOOTPRINTS = [
  {id:'pienza-1',name:'La Balza della Val d\u2019Orcia',foot:[5100,6100],top:[8000,8900]},
  {id:'pienza-2',name:'La Rampa dei Cipressi',foot:[13400,14200],top:[15000,15700]}
];
const PIENZA_REVERSE_FOOTPRINTS = [
  {id:'pienza-r1',name:'Il Dosso dei Poderi',foot:[0,200],top:[900,1600]},
  {id:'pienza-r2',name:'La Costa di Pienza',foot:[4500,5100],top:[5800,6300]},
  {id:'pienza-r3',name:'La Salita delle Crete',foot:[10700,11200],top:[14000,14600]}
];
export function getPienzaClimbs(segment,direction='forward') {
  if (!['pienza-route','pienza-close'].includes(segment?.id) || !Array.isArray(segment.elevationProfile)) return [];
  if(!['forward','reverse'].includes(direction))return [];
  const profile=direction==='reverse'
    ? segment.elevationProfile.map(([d,y])=>[segment.lengthMeters-d,y]).reverse()
    : segment.elevationProfile;
  if(Array.isArray(segment.pienzaClimbRecords)){
    const sampler=createElevationProfileSampler(profile);
    return segment.pienzaClimbRecords.filter(record=>record?.direction===direction).flatMap(record=>{
      const {id,name,profileNamespace='pienza-authored-v2'}=record;
      const startMeters=Number(record.startMeters),summitMeters=Number(record.summitMeters);
      if(!Number.isFinite(startMeters)||!Number.isFinite(summitMeters)||startMeters<0||summitMeters>segment.lengthMeters||summitMeters<=startMeters)return [];
      const startElevationMeters=sampler(startMeters),summitElevationMeters=sampler(summitMeters);
      if(!(summitElevationMeters>startElevationMeters))return [];
      let fp=2166136261;
      for(const c of JSON.stringify(profile.filter(([d])=>d>=startMeters&&d<=summitMeters)))fp=Math.imul(fp^c.charCodeAt(0),16777619)>>>0;
      return [{id,name,direction,segmentId:segment.id,startMeters,summitMeters,lengthMeters:summitMeters-startMeters,
        ascentMeters:Math.round((summitElevationMeters-startElevationMeters)*10)/10,summitElevationMeters,
        ...(Number.isInteger(record.category)&&record.category>=1&&record.category<=4?{category:record.category,categoryStatus:record.categoryStatus==='provisional'?'provisional':undefined}:{}),
        profileKey:[profileNamespace,id,direction,startMeters,summitMeters,fp.toString(16)].join(':')}];
    });
  }
  const extremum=([l,h],sign)=>profile.filter(([d,y])=>d>=l&&d<=h&&Number.isFinite(y))
    .reduce((acc,p)=>!acc||sign*p[1]>sign*acc[1]?p:acc,null);
  return (direction==='reverse'?PIENZA_REVERSE_FOOTPRINTS:PIENZA_FOOTPRINTS).flatMap(({id,name,foot,top})=>{
    const start=extremum(foot,-1),summit=extremum(top,1);
    if(!start||!summit||summit[1]<=start[1]||summit[0]<=start[0])return [];
    const startMeters=start[0], summitMeters=summit[0], lengthMeters=summitMeters-startMeters;
    // Fingerprint only the actually used climb; edits elsewhere on the loop don't split records.
    let fp=2166136261;
    for(const c of JSON.stringify(profile.filter(([d])=>d>=startMeters&&d<=summitMeters)))fp=Math.imul(fp^c.charCodeAt(0),16777619)>>>0;
    return [{id,name,direction,segmentId:segment.id,startMeters,summitMeters,lengthMeters,
      ascentMeters:Math.round((summit[1]-start[1])*10)/10,summitElevationMeters:summit[1],
      profileKey:[id,direction,startMeters,summitMeters,fp.toString(16)].join(':')}];
  });
}
// Authored connector climb: timing gates are set inside the rounded foot and crest
// so a normal streamed entry/exit has samples either side of both boundaries.
// This is a virtual connector, not one of the recorded Pienza GPX climbs.
export function getConnectorClimbs(segment,direction='forward') {
  if(segment?.id!=='border-pienza-common-tail'||segment.kind!=='gpx-connector'||direction!=='forward'||!Array.isArray(segment.elevationProfile))return [];
  const startMeters=25,summitMeters=segment.lengthMeters-25,profile=segment.elevationProfile;
  if(!Number.isFinite(summitMeters)||summitMeters<=startMeters)return [];
  const sample=createElevationProfileSampler(profile),startElevationMeters=sample(startMeters),summitElevationMeters=sample(summitMeters);
  if(!(summitElevationMeters>startElevationMeters))return [];
  const timingProfile=[[startMeters,startElevationMeters],...profile.filter(([d])=>d>startMeters&&d<summitMeters),[summitMeters,summitElevationMeters]];
  let fp=2166136261;
  for(const c of JSON.stringify(timingProfile))fp=Math.imul(fp^c.charCodeAt(0),16777619)>>>0;
  const id='poggio-della-toscana';
  return [{id,name:'Poggio della Toscana',direction,segmentId:segment.id,startMeters,summitMeters,lengthMeters:summitMeters-startMeters,
    ascentMeters:Math.round((summitElevationMeters-startElevationMeters)*10)/10,summitElevationMeters,category:4,categoryStatus:'provisional',sourceKind:'authored-virtual',
    profileKey:['virtual-connector-v1',id,segment.id,direction,startMeters,summitMeters,fp.toString(16)].join(':')}];
}
export function createClimbTracker(climbs,{previewMeters=200,maxStepMeters=100}={}) {
  let prev=null,attempt=null;
  const reset=()=>{prev=null;attempt=null;};
  return {reset,tick(next){
    const blank={upcoming:null,active:null,finished:null};
    const {progressMeters:d,elapsedSeconds:t,direction,lap,segmentId}=next;
    if(!['forward','reverse'].includes(direction)||!Number.isFinite(d)||!Number.isFinite(t)){reset();return blank;}
    const same=prev&&prev.lap===lap&&prev.segmentId===segmentId&&prev.direction===direction;
    const dx=same?d-prev.progressMeters:0;
    const contiguous=same&&dx>=0&&dx<=maxStepMeters&&t>=prev.elapsedSeconds;
    if(!contiguous)attempt=null;
    const within=climbs.filter(c=>c.segmentId===segmentId&&(c.direction||'forward')===direction);
    const fraction=bound=>(bound-prev.progressMeters)/dx;
    const cross=bound=>prev.elapsedSeconds+(t-prev.elapsedSeconds)*fraction(bound);
    const sampleCross=bound=>Number.isFinite(prev?.sampleElapsedSeconds)&&Number.isFinite(next.sampleElapsedSeconds)?prev.sampleElapsedSeconds+(next.sampleElapsedSeconds-prev.sampleElapsedSeconds)*fraction(bound):null;
    if(contiguous&&dx>0&&!attempt){
      const c=within.find(x=>prev.progressMeters<=x.startMeters&&d>x.startMeters);
      if(c)attempt={climb:c,lap,startedElapsed:cross(c.startMeters),sampleStartedElapsed:sampleCross(c.startMeters)};
    }
    let finished=null;
    if(attempt&&contiguous&&dx>0&&prev.progressMeters<attempt.climb.summitMeters&&d>=attempt.climb.summitMeters){
      const {climb,startedElapsed}=attempt, endedElapsed=cross(climb.summitMeters);
      if(endedElapsed>startedElapsed)finished={...climb,climbId:climb.id,lap,complete:true,direction,elapsedSeconds:endedElapsed-startedElapsed,startedElapsed,endedElapsed,sampleStartedElapsed:attempt.sampleStartedElapsed,sampleEndedElapsed:sampleCross(climb.summitMeters)};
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
      if(c?.complete!==true||!['forward','reverse'].includes(c.direction)||c.profileKey!==profileKey||!Number.isFinite(c.elapsedSeconds)||c.elapsedSeconds<=0||!Number.isInteger(c.lap)||c.lap<1)continue;
      const attemptId=JSON.stringify([ride.id,c.lap,profileKey]);
      if(seen.has(attemptId))continue;
      seen.add(attemptId);
      results.push({...c,attemptId,rideId:ride.id,date:ride.startedAt||null});
    }
  }
  return results.sort((a,b)=>a.elapsedSeconds-b.elapsedSeconds||String(a.date||'').localeCompare(String(b.date||''))||a.attemptId.localeCompare(b.attemptId)).slice(0,Math.max(0,limit));
}
