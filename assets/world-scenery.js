/** Distance-based lookup for a static polyline. Build once and reuse per frame. */
export function createPolylineSampler(points) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('At least two points required');
  const lengths = new Float64Array(points.length);
  for (let i=1; i<points.length; i++) lengths[i] = lengths[i-1] + Math.hypot(points[i][0]-points[i-1][0], points[i][1]-points[i-1][1]);
  const total=lengths[lengths.length-1];
  return ratio => {
    const target=total*Math.max(0,Math.min(1,Number(ratio)||0));
    let low=1, high=points.length-1;
    while(low<high) { const mid=(low+high)>>1; if(lengths[mid]<target) low=mid+1; else high=mid; }
    const start=points[low-1], end=points[low], span=lengths[low]-lengths[low-1];
    const t=span>1e-9 ? (target-lengths[low-1])/span : 0;
    return [start[0]+(end[0]-start[0])*t, start[1]+(end[1]-start[1])*t];
  };
}
export function worldRoadStep(kind) { return kind === 'trail' ? 1.25 : 2; }
function smoothRange(a,b,value) { const t=Math.max(0,Math.min(1,(value-a)/(b-a))); return t*t*(3-2*t); }
/** Art direction uses virtual altitude, not a claim about the real Stelvio snow line. */
export function worldAltitudeScenery(elevation) {
  const h=Number.isFinite(elevation)?elevation:0;
  return { treeDensity:1-smoothRange(300,1100,h), rock:smoothRange(400,1050,h), snow:smoothRange(800,1200,h) };
}
/** A small bounded terrain tile is built off the ride loop and follows the rider. */
export function worldTerrainPatchConfig() {
  const halfSize=160, subdivisions=64;
  return {halfSize, subdivisions, spacing:halfSize*2/subdivisions, updateDistance:48, snap:24};
}
/** Keep seams hidden, leave the road clear and bound the offset of existing scenery. */
export function terrainPatchHeight(base, target, edgeDistance, closeToRoad) {
  const fade=smoothRange(0,35,edgeDistance);
  const detail=closeToRoad ? 0 : Math.max(0,Math.min(.25,target-base));
  return base + fade*(.025+detail);
}

/** Blend both elevated and sunken trail beds into the shared terrain. */
export function trailTerrainHeight(baseHeight, trailElevation, distanceMeters) {
  const t=Math.max(0,Math.min(1,(distanceMeters-18)/92));
  const blend=t*t*(3-2*t);
  return (trailElevation-.6)*(1-blend)+baseHeight*blend;
}
