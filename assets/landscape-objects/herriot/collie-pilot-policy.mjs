// Normal collie pilot gate: one exact native-surveyed reverse itinerary,
// physical Upper Dale forward. Unknown mode or incomplete source fails closed.
export const COLLIE_PILOT=Object.freeze({
 routeId:'herriot-high-dales-reverse',recordKey:'herriot-high-dales-reverse@herriot-dales-r2-485ae6673f934f6b',length:28837.287371616414,
 edge:'herriot-upper-dale',station:1020,side:1,sourceId:'["herriot-upper-dale","solo-collie-retreat-1020"]',
 start:Object.freeze({x:-14627.568205281796,z:-15543.598000221371}),end:Object.freeze({x:-14634.764435477384,z:-15540.103108095409})
});
export const isColliePilotRoute=route=>route?.id===COLLIE_PILOT.routeId&&route.recordKey===COLLIE_PILOT.recordKey&&Number.isFinite(route.distanceMeters)&&Math.abs(route.distanceMeters-COLLIE_PILOT.length)<.02;
export const allowsCollieSession=s=>s?.mode==='single'&&s.peloton===false&&s.live===false&&s.activity==='free-ride'&&s.paused===false;
export function allowsCollieNormalStart({route,graphicsDetail,progress,session}={}){
 return isColliePilotRoute(route)&&Number.isFinite(graphicsDetail)&&graphicsDetail>=85&&graphicsDetail<=100&&Number.isFinite(progress)&&progress>=0&&progress<=50&&allowsCollieSession(session);
}
