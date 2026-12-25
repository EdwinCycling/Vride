// Review-only fictional connector design, not surveyed geographic data.
// Derived by measuring the exact retained planar curve and replacement; the
// original logical/physical conversion is unchanged (no full-route rescale).
export const BAY_PIENZA_REVIEW=Object.freeze({
 id:'bay-to-pienza-high',baseLengthMeters:19408,baseMapLengthMeters:19426.251423237234,
 fromStation:10500,toStation:15100,lengthMeters:20861.95185164447,
 newMapLengthMeters:20881.57058169389,deltaMeters:1453.9518516444696
});
// Match the old physical station profile exactly before/after the new section.
// A cubic Hermite rise matches both old endpoint gradients while using the
// measured longer middle path. No real elevation profile is edited.
export function bayPienzaReviewProfile(fromHeight,toHeight){
 const r=BAY_PIENZA_REVIEW, slope=(toHeight-fromHeight)/r.baseLengthMeters;
 const start=r.fromStation,finish=r.toStation+r.deltaMeters,span=finish-start;
 const a=fromHeight+start*slope,b=fromHeight+r.toStation*slope;
 const lead=20,inner=span-2*lead,left=a+slope*lead,right=b-slope*lead;
 const profile=[[0,fromHeight],[start,a],[start+lead,left]],count=Math.ceil(inner/20);
 for(let i=1;i<count;i++){
  const t=i/count,t2=t*t,t3=t2*t;
  const y=(2*t3-3*t2+1)*left+(t3-2*t2+t)*inner*slope+(-2*t3+3*t2)*right+(t3-t2)*inner*slope;
  profile.push([start+lead+inner*t,y]);
 }
 profile.push([finish-lead,right],[finish,b],[r.lengthMeters,toHeight]);return profile;
}
