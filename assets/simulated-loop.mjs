// Only the two explicitly verified full Sellaronda rings may repeat. Never
// infer a loop from near endpoints of another region or out-and-back.
export const isSimulatedLoopId=id=>id==='sim-sellaronda-forward'||id==='sim-sellaronda-reverse';
const wrap=(s,len)=>((s%len)+len)%len;
export function periodicStation(s,len){return Number.isFinite(s)?s>=0&&s<=len?s:wrap(s,len):0;}
export function closeSimulatedLoop(road){
 if(!Array.isArray(road)||road.length<4)throw Error('Invalid virtual loop');
 const a=road[0],b=road.at(-1),p=road[1],q=road.at(-2),gap=Math.hypot(a[0]-b[0],a[2]-b[2]),dy=Math.abs(a[1]-b[1]);
 const u=[p[0]-a[0],p[2]-a[2]],v=[b[0]-q[0],b[2]-q[2]],run=Math.hypot(...u)*Math.hypot(...v),turn=Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/run)))*180/Math.PI;
 if(gap>.01||dy>.5||!Number.isFinite(turn)||turn>20)throw Error('Virtual loop seam not verified');
 const result=road.map(p=>[...p]),height=(a[1]+b[1])/2,range=64;
 for(const reverse of [false,true]){let distance=0;const start=reverse?result.length-1:0,delta=height-result[start][1];for(let i=start;i>=0&&i<result.length&&distance<range;i+=reverse?-1:1){if(i!==start){const prev=result[i+(reverse?1:-1)];distance+=Math.hypot(result[i][0]-prev[0],result[i][2]-prev[2]);}const t=Math.max(0,1-distance/range);result[i][1]+=delta*t*t*(3-2*t);}}
 return {road:result,seam:{gapM:gap,originalHeightDifferenceM:dy,turnDegrees:turn,maximumElevationAdjustmentM:dy/2}};
}
// Limit to the next start line so the runtime can finish the previous climb,
// account for elevation and reset the next lap before applying any remainder.
export function advanceSimulatedLoop(station,requested,len){
 if(!Number.isFinite(len)||len<=0||!Number.isFinite(station)||station<0||station>=len)throw Error('Invalid loop position');
 const distance=Number.isFinite(requested)?Math.max(0,requested):0,first=Math.min(distance,len-station),crossed=station+first>=len-1e-8;
 return {first,crossed,station:crossed?0:station+first,remainder:crossed?Math.max(0,distance-first):0};
}
