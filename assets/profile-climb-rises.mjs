// A 4 m descent separates hills. Shorter rises need a higher sustained grade.
// These are profile-derived training hills, without a race category.
export const PROFILE_CLIMB_RULES=Object.freeze({
  step:10,descent:4,minDistance:150,minGain:10,minGrade:2.5,
  shortDistance:80,shortGain:6,shortGrade:5
});
export const profileHash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h.toString(16);};
export function detectProfileRises(points,rules=PROFILE_CLIMB_RULES){
  const result=[];let valley=null,peak=null,previous=null;
  function emit(){
    if(!valley||!peak)return;
    const length=peak[0]-valley[0],gain=peak[1]-valley[1],grade=100*gain/length;
    if((length>=rules.minDistance&&gain>=rules.minGain&&grade>=rules.minGrade)||
       (length>=rules.shortDistance&&gain>=rules.shortGain&&grade>=rules.shortGrade))
      result.push({startMeters:valley[0],summitMeters:peak[0],lengthMeters:length,ascentMeters:Math.round(gain*10)/10,grade});
  }
  for(const p of points){
    if(!p||!p.every(Number.isFinite)||(previous&&p[0]<=previous[0])){
      emit();valley=peak=previous=null;continue;
    }
    if(!valley){valley=peak=p;}
    else if(p[1]<valley[1]||Math.abs(p[1]-valley[1])<.02&&peak[1]-valley[1]<.02){valley=peak=p;}
    else if(p[1]>peak[1])peak=p;
    else if(peak[1]-p[1]>=rules.descent){emit();valley=peak=p;}
    previous=p;
  }
  emit();return result;
}

/** Supplement existing named gates on a route's actual station
 * profile. The 1 m margins allow a normal ride to cross both timing gates. */
export function profileClimbsFromStations({routeId,stations,named=[],direction='forward',kind='simulated',includeProfile=false}){
  const length=stations?.lengthM;
  if(!(length>2)||typeof stations.elevationAt!=='function')return [];
  const ranges=named.map(c=>[c.startMeters,c.summitMeters]).filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&b>a);
  const cuts=[1,length-1,...ranges.flat()].filter(d=>d>=1&&d<=length-1).sort((a,b)=>a-b);
  const result=[];
  for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1],b=cuts[i],mid=(a+b)/2;
    if(b<=a||ranges.some(([lo,hi])=>mid>=lo&&mid<=hi))continue;
    const points=[[a,stations.elevationAt(a)]];
    for(let d=Math.ceil(a/PROFILE_CLIMB_RULES.step)*PROFILE_CLIMB_RULES.step;d<b;d+=PROFILE_CLIMB_RULES.step)
      if(d>a)points.push([d,stations.elevationAt(d)]);
    points.push([b,stations.elevationAt(b)]);
    for(const c of detectProfileRises(points)){
      const {startMeters:start,summitMeters:end}=c;
      const profile=points.filter(([d])=>d>=start&&d<=end).map(([d,y])=>[+(d-start).toFixed(3),+y.toFixed(3)]);
      const fp=profileHash(JSON.stringify(profile));
      const id=routeId+':profile-'+Math.round(start)+'-'+Math.round(end);
      result.push({...c,id,name:'Klim '+(result.length+1),segmentId:routeId,direction,category:null,
        categoryStatus:'profile',sourceKind:'terrain-profile',profileKey:[kind+'-profile-v1',routeId,start,end,fp].join(':'),
        ...(includeProfile?{profile}:{})});
    }
  }
  return result;
}

export const simulatedProfileClimbs=profileClimbsFromStations;

// Match the ride ribbon's station-to-row mapping, including fractional rows.
export function rowElevationSampler(points,rowAt,{loop=false}={}){
  return distance=>{
    const row=rowAt(distance);
    if(!Number.isFinite(row)||!points.length)return NaN;
    const r=loop?((row%points.length)+points.length)%points.length:Math.max(0,Math.min(points.length-1,row));
    const a=Math.floor(r),b=loop?(a+1)%points.length:Math.min(points.length-1,a+1);
    return points[a].y+(points[b].y-points[a].y)*(r-a);
  };
}
