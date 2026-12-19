/** A virtual map placement, not the physical location of the rider. */
export const SAHARA_VIRTUAL_ROUTE = 'sahara-dunes-v1';
const anchor = { lat: 31.104, lon: -3.968 };
const metrePerLatitude = Math.PI * 6371008.8 / 180;
const metrePerLongitude = metrePerLatitude * Math.cos(anchor.lat * Math.PI / 180);
export function saharaVirtualOffset(world, origin) {
  if (world?.segmentId !== 'sahara-dunes' || ![world?.x,world?.z,origin?.x,origin?.z].every(Number.isFinite)) return null;
  const x = world.x - origin.x, z = world.z - origin.z;
  if (Math.hypot(x,z) > 15000) return null;
  return [Math.round(x),Math.round(z)];
}
export function saharaVirtualPosition(offset) {
  if (!Array.isArray(offset) || offset.length !== 2 || !offset.every(Number.isFinite) || Math.hypot(...offset) > 15000) return null;
  return { lat: anchor.lat - offset[1] / metrePerLatitude, lon: anchor.lon + offset[0] / metrePerLongitude };
}
/** Keeps every telemetry trackpoint. Attach virtual positions only to recorded samples. */
export function stravaSaharaPayload(activity, tcx) {
  const ordinary = { id:activity.id, name:activity.routeName, tcx };
  if (activity.stravaVirtualRoute !== SAHARA_VIRTUAL_ROUTE || !Array.isArray(activity.samples)) return ordinary;
  const positions = activity.samples.map(sample => saharaVirtualPosition(sample?.virtualSaharaOffset));
  const distinct = new Set(positions.filter(Boolean).map(p=>p.lat.toFixed(7)+','+p.lon.toFixed(7)));
  if (distinct.size < 2) return ordinary;
  let index = 0;
  let attached = 0;
  const mapped = tcx.replace(/<Trackpoint><Time>[^<]+<\/Time>/g, head => {
    const current = index++, p = positions[current];
    if (!p) return head;
    const elevation = activity.samples[current].elevation;
    const alt = Number.isFinite(elevation) ? '<AltitudeMeters>'+elevation.toFixed(1)+'</AltitudeMeters>' : '';
    attached++;
    return head+'<Position><LatitudeDegrees>'+p.lat.toFixed(7)+'</LatitudeDegrees><LongitudeDegrees>'+p.lon.toFixed(7)+'</LongitudeDegrees></Position>'+alt;
  });
  return index !== positions.length || attached < 2 || mapped.length > 900000 ? ordinary
    : { ...ordinary, tcx:mapped, virtualRoute:SAHARA_VIRTUAL_ROUTE };
}
