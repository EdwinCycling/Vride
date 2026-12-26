// All stations, ascent and categories below describe the generated virtual
// road, never official parcours or race statistics. Summit landmarks are
// verified by matching the corresponding existing named simulation endpoint.
export const SIMULATED_CLIMB_LANDMARKS=Object.freeze({
 france:Object.freeze([
  ['glandon','Col du Glandon','sim-glandon-north-forward'],
  ['croix','Col de la Croix de Fer','sim-croix-east-forward'],
  ['telegraphe','Col du Télégraphe','sim-telegraphe-north-forward'],
  ['galibier','Col du Galibier','sim-galibier-north-forward'],
  ['huez','Alpe d’Huez','sim-huez-classic-rifnel-forward']]),
 sellaronda:Object.freeze([
  ['sella','Passo Sella','sim-sella-gardena-sella-forward'],
  ['pordoi','Passo Pordoi','sim-sella-sella-pordoi-forward'],
  ['campolongo','Passo Campolongo','sim-sella-pordoi-campolongo-forward'],
  ['gardena','Passo Gardena','sim-sella-campolongo-gardena-forward']])
});

// App-defined difficulty score; not a Tour/Giro classification.
export function virtualClimbCategory(lengthM,ascentM){
 if(!(lengthM>=1500&&ascentM>=120))return null;
 const avg=100*ascentM/lengthM,score=lengthM/1000*avg*avg;
 if(avg<2||score<20)return null;
 return score>=500?'HC':score>=250?1:score>=120?2:score>=60?3:4;
}
const fingerprint=values=>{
 let hash=2166136261;
 for(const c of JSON.stringify(values))hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
 return hash.toString(16);
};
const round=x=>Math.round(x*10)/10;

// Each landmark carries the coordinates of the existing virtual named route's
// summit and (for French standalone routes) its approach endpoint. Opposite
// approaches infer a conservative low point from the actual virtual profile.
export function buildSimulatedClimbGates({routeId,road,stations,landmarks,region}){
 if(!landmarks?.length)return [];
 const direction=routeId.endsWith('-reverse')||routeId.endsWith('-return')||routeId.startsWith('sim-reverse-')?'reverse':'forward';
 const nearest=point=>{
  let best=6,i=-1;
  for(let j=0;j<road.length;j++){
   const q=road[j],d=Math.hypot(q[0]-point[0],q[2]-point[2]);
   if(d<best){best=d;i=j;}
  }
  return i;
 };
 const ordered=landmarks.flatMap(l=>{
  const top=nearest(l.top),foot=nearest(l.foot);
  return top<0?[]:[{...l,top,foot}];
 }).sort((a,b)=>a.top-b.top);
 const result=[];let previousTop=0;
 for(const {id,name,top,foot} of ordered){
  // A descent beginning on a pass must not become a climb. Start at the
  // verified approach when appropriate, otherwise use the preceding valley.
  const topStation=stations.stationAtRow(top);
  const first=Math.max(previousTop,Math.ceil(stations.rowAtStation(Math.max(0,topStation-35000))),region==='france'&&foot>=previousTop&&foot<top?foot:0);
  previousTop=top;
  if(top<=first)continue;
  let low=first;
  for(let i=first+1;i<top;i++)if(road[i][1]<road[low][1])low=i;
  // Keep the timing boundaries 1m inside finite course endpoints. Timing
  // cannot begin/finish on a teleport, nor after the route has finished.
  const startMeters=Math.max(1,stations.stationAtRow(low)),summitMeters=Math.min(stations.lengthM-1,topStation);
  const lengthMeters=summitMeters-startMeters;
  const startElevationMeters=stations.elevationAt(startMeters),summitElevationMeters=stations.elevationAt(summitMeters);
  const ascentMeters=round(summitElevationMeters-startElevationMeters),category=virtualClimbCategory(lengthMeters,ascentMeters);
  if(category===null)continue;
  const profile=road.slice(low,top+1).map((p,i)=>[round(stations.stationAtRow(low+i)-startMeters),p[1]]);
  const profileKey=['simulated-climb-v1',routeId,id,round(startMeters),round(summitMeters),fingerprint(profile)].join(':');
  result.push({id:`${routeId}:${id}`,name,segmentId:routeId,direction,startMeters,summitMeters,lengthMeters,ascentMeters,summitElevationMeters,category,categoryStatus:'virtual',sourceKind:'terrain-derived-virtual',profileKey});
 }
 return result;
}
