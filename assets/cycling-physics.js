const DEFAULT_AIR_DENSITY_KG_M3 = 1.2;
const DEFAULT_DRAG_AREA_M2 = 0.32;

/** Longitudinal aerodynamic force with wind resolved along and across the road. */
export function aerodynamicDragForceN(
  speedMps,
  windAlongRoadMps = 0,
  windAcrossRoadMps = 0,
  airDensityKgM3 = DEFAULT_AIR_DENSITY_KG_M3,
  dragAreaM2 = DEFAULT_DRAG_AREA_M2
) {
  const speed = Number.isFinite(Number(speedMps)) ? Math.max(0, Number(speedMps)) : 0;
  const along = Number.isFinite(Number(windAlongRoadMps)) ? Number(windAlongRoadMps) : 0;
  const across = Number.isFinite(Number(windAcrossRoadMps)) ? Number(windAcrossRoadMps) : 0;
  const relativeAlong = speed + along;
  const relativeAirSpeed = Math.hypot(relativeAlong, across);
  return 0.5 * airDensityKgM3 * dragAreaM2 * relativeAirSpeed * relativeAlong;
}

/**
 * Convert a two-dimensional wind vector to FTMS's one-dimensional signed wind
 * setting, preserving the same longitudinal aerodynamic force at current speed.
 */
export function equivalentWindSpeedMps(speedMps, windAlongRoadMps = 0, windAcrossRoadMps = 0) {
  const speed = Number.isFinite(Number(speedMps)) ? Math.max(0, Number(speedMps)) : 0;
  const along = Number.isFinite(Number(windAlongRoadMps)) ? Number(windAlongRoadMps) : 0;
  const across = Number.isFinite(Number(windAcrossRoadMps)) ? Number(windAcrossRoadMps) : 0;
  const relativeAlong = speed + along;
  const equivalentRelativeSpeed = Math.sign(relativeAlong)
    * Math.sqrt(Math.abs(relativeAlong) * Math.hypot(relativeAlong, across));
  return equivalentRelativeSpeed - speed;
}

/** Bound low-speed force while allowing a rider to restart on steep ground. */
export function pedalDrivingForceN(powerWatts, speedMps) {
  const power = Number.isFinite(Number(powerWatts)) ? Math.max(0, Number(powerWatts)) : 0;
  const speed = Number.isFinite(Number(speedMps)) ? Math.max(0, Number(speedMps)) : 0;
  return power / Math.max(speed, 1);
}
