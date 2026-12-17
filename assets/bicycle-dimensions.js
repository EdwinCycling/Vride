// A single metre-space reference for the artwork, open-course endpoints and tyre fitter.
// Local +Z points forward. The route station is the frame origin, not the midpoint of the axles.
export const BICYCLE_REAR_AXLE_Z = -.455;
export const BICYCLE_FRONT_AXLE_Z = .635;
export const BICYCLE_TIRE_RADIUS = .355;
export const BICYCLE_WHEELBASE = BICYCLE_FRONT_AXLE_Z-BICYCLE_REAR_AXLE_Z;
export function bicycleProbeStations(station,frontSpread){
  return [station+frontSpread*BICYCLE_REAR_AXLE_Z/BICYCLE_FRONT_AXLE_Z,station+frontSpread];
}
