// All stations are metres along the ridden course. They are never timing triggers.
export function raceMarkers({length,laps=1,reverse=false,distances=[5000,3000,2000,1000,500,300,200,100]}){
  if(!Number.isFinite(length)||length<=0||!Number.isInteger(laps)||laps<1||laps>99)
    throw RangeError('Check length and lap count');
  if(!distances.every(d=>Number.isSafeInteger(d)&&d>0))throw RangeError('Invalid distance');
  const finish=length*laps;
  return [...new Set(distances),0].filter(d=>d<finish).sort((a,b)=>b-a).map(meters=>{
    const station=finish-meters;
    const lap=meters===0?laps:Math.floor(station/length)+1;
    const local=station-(lap-1)*length;
    return {meters,station,lap,source:reverse?length-local:local,
      kind:meters===0?'inflatable':meters===1000?'arch':'distanceBoard'};
  });
}

// Conservative rectangles in metres from the asphalt edge. Includes anchors and swept cloth.
// Each sample must describe the entire rectangle, including obstacles on neighbouring roads.
export const footprints=Object.freeze({
  arch:[.45,1.79,1],inflatable:[.48,2.65,2],distanceBoard:[.48,1.54,.4],
  feather:[1.68,2.9,.65],grandstand:[.99,5.75,4.2],row:[.17,.77,1.25],crowd:[.38,1.98,1.25]
});

export function checkRaceSite(kind,measure){
  const area=footprints[kind];
  if(!area)throw RangeError('Unknown race object');
  const gate=kind==='arch'||kind==='inflatable';
  const reasons=[];
  const sides=gate?[-1,1]:[measure?.side];
  for(const side of sides){
    const sample=measure?.[side];
    if(![-1,1].includes(side)||!sample){reasons.push('missing side');continue;}
    const {freeWidth,relief,clear,visible,grounded}=sample;
    if(!Number.isFinite(freeWidth)||freeWidth<area[1])reasons.push('width');
    if(!Number.isFinite(relief)||relief<0||relief>(kind==='grandstand'?.08:.12))reasons.push('terrain');
    if(clear!==true)reasons.push('obstacle');
    if(visible!==true)reasons.push('sightline');
    if(grounded!==true)reasons.push('ground contact');
  }
  if(gate&&measure?.overheadClear!==true)reasons.push('overhead');
  return {ok:!reasons.length,reasons:[...new Set(reasons)]};
}
