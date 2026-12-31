// Bounded normal pilot: one exact native-surveyed reverse itinerary, no
// general Herriot or forward-route activation. Unknown data fails closed.
export const HERRIOT_REVERSE_PILOT_RECORD='herriot-swaledale-reverse@herriot-dales-r2-e397105b1e9c47df';
const DISTANCE=22470.675681683344;
export function isHerriotReversePilotRoute(route){
  return route?.id==='herriot-swaledale-reverse'&&route.recordKey===HERRIOT_REVERSE_PILOT_RECORD&&
    Number.isFinite(route.distanceMeters)&&Math.abs(route.distanceMeters-DISTANCE)<.02;
}
export function allowsHerriotReversePilotStart({route,graphicsDetail,progress,session}={}){
  return isHerriotReversePilotRoute(route)&&Number.isFinite(graphicsDetail)&&graphicsDetail>=85&&graphicsDetail<=100&&
    Number.isFinite(progress)&&progress>=0&&progress<=50&&session?.mode==='single'&&session.peloton===false&&session.live===false&&
    session.activity==='free-ride'&&session.paused===false;
}
