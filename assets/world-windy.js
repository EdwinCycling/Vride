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
 const side=lane<0?-1:1, projectedX=flow.x+side*.64*flow.y;
 // A perspective fan can cancel the lateral movement on one lane at an
 // oblique bearing. Never turn that cancellation into a vertical rain-like
 // streak: retain horizontal sign, limit the depth angle, and fade smoothly
 // until that lane has directional movement again. The other lane continues.
 const x=Math.abs(projectedX)<1e-8?0:projectedX;
 const y=Math.sign(flow.y)*Math.min(Math.abs(.24*flow.y),.45*Math.abs(x));
 const u=Math.min(1,Math.abs(x)/.18),visibility=u*u*(3-2*u);
 return {x,y,angle:x===0?0:Math.atan2(y,x)*180/Math.PI,visibility};
}
export function windHeadingUp(source,heading){return {cardinalAngle:-heading||0,sourceAngle:source-heading};}
export function unwrapWindAngle(previous,next){return previous+(((next-previous+180)%360+360)%360-180);}

/** A planned ride may include the forced canyon even with global wind off. */
export function windRouteSummary({itinerary=null,globalText='',language='en',free=false}={}){
 const words={
  nl:{fixed:'Windkloof: vast 4–7 Bft tegenwind',elsewhere:'Elders',ifFree:'Bij Windkloof: vast 4–7 Bft tegenwind'},
  de:{fixed:'Schlucht: fester Gegenwind 4–7 Bft',elsewhere:'Sonst',ifFree:'In der Schlucht: fester Gegenwind 4–7 Bft'},
  en:{fixed:'Fixed canyon headwind: 4–7 Bft',elsewhere:'Elsewhere',ifFree:'In the canyon: fixed headwind 4–7 Bft'}
 }[language]??{fixed:'Fixed canyon headwind: 4–7 Bft',elsewhere:'Elsewhere',ifFree:'In the canyon: fixed headwind 4–7 Bft'};
 const ids=(itinerary?.legs??itinerary?.edges??[]).map(leg=>typeof leg==='string'?leg.replace(/^-/,''):leg.edgeId);
 if(ids.includes('windy-canyon')) return ids.some(id=>id!=='windy-canyon')?`${words.fixed} · ${words.elsewhere}: ${globalText}`:words.fixed;
 return free?`${globalText} · ${words.ifFree}`:globalText;
}
