/** Canyon wind follows the road, modelling wind funnelled through a twisting gorge. */
export function windyCanyonWind(distanceMeters) {
  const d = Math.max(0, Number(distanceMeters) || 0);
  const beaufort = 4 + Math.min(3, Math.floor((d % 4000) / 1000));
  const speed = [0, 1, 3, 5, 7, 10, 12, 15][beaufort];
  const angle = Math.sin(d / 400) * 0.25;
  return { beaufort, speed, angle, along: speed * Math.cos(angle), across: speed * Math.sin(angle) };
}

// Wind is specified by its source. Three.js rotates local +X to (cos yaw, -sin yaw).
export function windMarkerPose(marker,sign=1,source=[0,-1],speed=0){
 const dir=sign<0?-1:1;
 let [sx,sz]=source;
 if(marker.canyon){
  const d=dir<0?marker.length-marker.m:marker.m;
  const w=windyCanyonWind(d);
  sx=dir*(marker.tx*w.along-marker.tz*w.across);sz=dir*(marker.tz*w.along+marker.tx*w.across);
  speed=w.speed;
 }
 const norm=Math.hypot(sx,sz)||1;
 return {yaw:Math.atan2(sz,-sx),speed,downX:-sx/norm,downZ:-sz/norm};
}

/** Convert source bearing into air movement on the forward-facing ride screen. */
export function windScreenFlow(sourceBearing, riderBearing) {
 const relative=(sourceBearing-riderBearing)*Math.PI/180;
 const zero=value=>Math.abs(value)<1e-8?0:value;
 const x=zero(-Math.sin(relative)), y=zero(Math.cos(relative));
 return {x,y,angle:Math.atan2(y,x)*180/Math.PI};
}

/** Perspective-only streak movement. Depth fans out towards the rider (or inwards for tailwind); crosswind remains lateral. */
export function windStreakProjection(flow,lane=1){
 const side=lane<0?-1:1, x=flow.x+side*.64*flow.y,y=.24*flow.y;
 return {x,y,angle:Math.atan2(y,x)*180/Math.PI};
}
export function windHeadingUp(source,heading){return {cardinalAngle:-heading||0,sourceAngle:source-heading};}
export function unwrapWindAngle(previous,next){return previous+(((next-previous+180)%360+360)%360-180);}
