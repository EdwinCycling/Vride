// History location consent boundary. Pure helpers: no storage, network or geocoding.
// A trusted importer/UI, not these functions, is responsible for authenticating
// the provenance and collecting actual consent. Strava API geo is never a source.
export const OWN_LOCATION_SOURCES=Object.freeze(['user-original-file','user-confirmed-manual-coarse']);
const CHECKPOINTS=['start','midpoint','end'];
export const MIDPOINT_DEFINITIONS=Object.freeze(['elapsed-time-route-sample','moving-time-route-sample','distance-route-sample','user-selected-actual-sample']);
const HOUR=3600000,DAY=24*HOUR;
export const HOUR_MS=HOUR,DAY_MS=DAY;
export function parseUtcInstant(value){
 if(typeof value!=='string')throw new Error('Explicit zoned timestamp required');
 const m=value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/);
 if(!m)throw new Error('Explicit zoned timestamp required');
 const [,yy,mo,dd,hh,mm,ss='00',,zone]=m;
 const base=`${yy}-${mo}-${dd}`;validateUtcDay(base);
 if(+hh>23||+mm>59||+ss>59||(zone!=='Z'&&(+zone.slice(1,3)>14||+zone.slice(4)>59||(zone.slice(1,3)==='14'&&zone.slice(4)!=='00'))))throw new Error('Invalid timestamp');
 const epoch=Date.parse(value);if(!Number.isFinite(epoch))throw new Error('Invalid timestamp');return epoch;
}
export function validateUtcDay(day){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw new Error('Invalid UTC day');
 const t=Date.parse(day+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==day)throw new Error('Invalid UTC day');return t;
}
export function finiteCoordinate(value,lower,upper){return typeof value==='number'&&Number.isFinite(value)&&value>=lower&&value<=upper;}
export function coordinatePair(point){
 if(!finiteCoordinate(point?.latitude,-90,90)||!finiteCoordinate(point?.longitude,-180,180))throw new Error('Invalid representative location');
 return {latitude:point.latitude,longitude:point.longitude};
}
export function ownLocation(point,approval){
 if(approval?.localLocationUse!==true)throw new Error('Location consent required');
 if(!OWN_LOCATION_SOURCES.includes(point?.sourceKind))throw new Error('Unsupported location provenance');
 // This explicit allowlist purposely excludes coordinates from any Strava API.
 return {...coordinatePair(point),sourceKind:point.sourceKind};
}
export function normalizeThreeCheckpoints({rideKind,midpointDefinition,checkpoints},approval){
 if(rideKind!=='outdoor')throw new Error('Actual outdoor ride locations required');
 if(!MIDPOINT_DEFINITIONS.includes(midpointDefinition))throw new Error('Explicit midpoint definition required from caller');
 if(!Array.isArray(checkpoints)||checkpoints.length!==3||!CHECKPOINTS.every((kind,i)=>checkpoints[i]?.kind===kind))throw new Error('Three ordered checkpoints required');
 const points=checkpoints.map(p=>({kind:p.kind,atMs:parseUtcInstant(p.at),...ownLocation(p,approval),elevationM:finiteCoordinate(p.elevationM,-450,9000)?p.elevationM:null}));
 if(!(points[0].atMs<points[1].atMs&&points[1].atMs<points[2].atMs))throw new Error('Checkpoint times must be strictly increasing');
 if(points[2].atMs-points[0].atMs>14*DAY)throw new Error('Ride duration exceeds bounded phase-2 lookup');
 return {midpointDefinition,points};
}
const rad=Math.PI/180;
export function unitSphere(latitude,longitude){const a=latitude*rad,b=longitude*rad,k=Math.cos(a);return [k*Math.cos(b),k*Math.sin(b),Math.sin(a)];}
export function chordSquared(a,b){return (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;}
export function distanceKmFromChord(squared){return 6371.0088*2*Math.asin(Math.min(1,Math.sqrt(Math.max(0,squared))/2));}
export function distanceKm(a,b){return distanceKmFromChord(chordSquared(unitSphere(a.latitude,a.longitude),unitSphere(b.latitude,b.longitude)));}
export function normalizeFromDegrees(degrees){return ((degrees%360)+360)%360;}
export function meteorologicalWindVector(speedMps,fromDegrees,status='known'){
 if(!finiteCoordinate(speedMps,0,100))return null;
 if(speedMps===0)return {eastwardMps:0,northwardMps:0};
 if(status!=='known'||!finiteCoordinate(fromDegrees,0,360))return null;
 const a=normalizeFromDegrees(fromDegrees)*rad;return {eastwardMps:-speedMps*Math.sin(a),northwardMps:-speedMps*Math.cos(a)};
}
export function vectorDirection(vec){
 if(!vec||!Number.isFinite(vec.eastwardMps)||!Number.isFinite(vec.northwardMps))return null;
 if(Math.hypot(vec.eastwardMps,vec.northwardMps)<1e-8)return null;
 return normalizeFromDegrees(Math.atan2(-vec.eastwardMps,-vec.northwardMps)/rad);
}
