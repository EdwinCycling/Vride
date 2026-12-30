/** Pick stable, evenly spaced road markers from nearby route samples. */
export function roadsideCandidates(points, x, z, radius = 360, spacing = 70) {
  const bins = new Map();
  for (const p of points) {
    if ((p.kind === 'trail' || p.kind === 'sand') || !Number.isFinite(p.segmentProgressMeters)) continue;
    if ((p.x-x)**2+(p.z-z)**2 > radius*radius) continue;
    const station = Math.round(p.segmentProgressMeters / spacing);
    const key = `${p.segmentId}:${station}`, error = Math.abs(p.segmentProgressMeters-station*spacing);
    if (!bins.has(key) || error < bins.get(key).error) bins.set(key,{point:p,error});
  }
  return [...bins.values()].map(entry=>entry.point).sort((a,b)=>((a.x-x)**2+(a.z-z)**2)-((b.x-x)**2+(b.z-z)**2));
}

// A modern roadside reflector is not a period Dales object. Leave the
// shared candidate available for natural verge stones and keep the access
// road contemporary. Placement remains tied to the physical segment ID.
export function allowModernRoadsideReflector(road){
  return !road.segmentId?.startsWith('herriot-') || road.segmentId==='herriot-access';
}
