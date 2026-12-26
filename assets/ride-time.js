// Approximate celestial display for scenery, not an astronomical almanac.
const rad=Math.PI/180,deg=180/Math.PI,day=86400000;
// Virtual rides repeat a Dutch early-May day, in summer time (CEST).
export const virtualSkyLocation=Object.freeze({lat:52.08,lon:4.30,timezone:'Europe/Amsterdam'});
const virtualMidnight=Date.UTC(2026,4,1,0)-2*3600000;
export const normalizeRideTime=value=>['real','virtual','dark','noon'].includes(value)?value:'standard';
const regions={
 glandon:{lat:45.23,lon:6.17,timezone:'Europe/Paris'},
 croix:{lat:45.23,lon:6.16,timezone:'Europe/Paris'},
 galibier:{lat:45.07,lon:6.41,timezone:'Europe/Paris'},
 telegraphe:{lat:45.21,lon:6.44,timezone:'Europe/Paris'},
 huez:{lat:45.09,lon:6.07,timezone:'Europe/Paris'},
 stelvio:{lat:46.53,lon:10.45,timezone:'Europe/Rome'},
 pienza:{lat:43.08,lon:11.68,timezone:'Europe/Rome'},
 leuven:{lat:50.88,lon:4.70,timezone:'Europe/Brussels'},
 flanders:{lat:50.84,lon:3.60,timezone:'Europe/Brussels'},
 leckhampton:{lat:51.87,lon:-2.06,timezone:'Europe/London'},
 sahara:{lat:31.14,lon:-4.02,timezone:'Africa/Casablanca'},
 default:{lat:51.52,lon:3.58,timezone:'Europe/Amsterdam'}
};
export function routeSkyLocation(route){
 const id=String(route??'').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
 return regions[Object.keys(regions).find(k=>id.includes(k))]??regions.default;
}
export function rideSkyClock(mode,elapsed,now,loc){
 mode=normalizeRideTime(mode);
 if(mode==='standard')return null;
 if(mode==='dark')return {mode};
 if(mode==='noon')return {mode,hours:12,utc:virtualMidnight+12*3600000,timezone:virtualSkyLocation.timezone};
 now=Number.isFinite(now)?now:Date.now();
 if(mode==='real')return {mode,utc:now,timezone:loc.timezone};
 const s=Math.max(0,Number(elapsed)||0),h=(12+s/150)%24;
 // One virtual hour lasts 150 seconds. Repeat the same season at midnight.
 return {mode,hours:h,utc:virtualMidnight+h*3600000,timezone:virtualSkyLocation.timezone};
}
const formatters=new Map();
export function formatRideClock(clock){
 if(!clock||clock.mode==='dark')return '';
 if(clock.mode==='virtual'||clock.mode==='noon'){
  const total=Math.floor(clock.hours*60+1e-8)%1440;
  return String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
 }
 if(!formatters.has(clock.timezone))formatters.set(clock.timezone,new Intl.DateTimeFormat('nl-NL',{timeZone:clock.timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
 return formatters.get(clock.timezone).format(clock.utc);
}
const sin=Math.sin,cos=Math.cos,atan2=Math.atan2,asin=Math.asin;
function equatorial(l,b,e){
 return {a:atan2(sin(l)*cos(e)-Math.tan(b)*sin(e),cos(l)),d:asin(sin(b)*cos(e)+cos(b)*sin(e)*sin(l))};
}
function horizontal(object,t,lat){
 const h=t-object.a, d=object.d;
 return {altitude:asin(Math.max(-1,Math.min(1,sin(lat)*sin(d)+cos(lat)*cos(d)*cos(h))))*deg,
  azimuth:(180+atan2(sin(h),cos(h)*sin(lat)-Math.tan(d)*cos(lat))*deg+360)%360};
}
export function approximateSky(clock,loc){
 if(clock.mode==='dark')return {sun:{altitude:-48,azimuth:245},moon:{altitude:29,azimuth:144,phase:.42,waxing:true}};
 if(clock.mode==='virtual'||clock.mode==='noon')loc=virtualSkyLocation;
 const n=(clock.utc-Date.UTC(2000,0,1,12))/day, e=23.4393*rad;
 const sideral=(280.46061837+360.98564736629*n+loc.lon)*rad, lat=loc.lat*rad;
 const m=(357.5291+.98560028*n)*rad;
 const sunLon=(280.46646+.98564736*n)*rad+(1.9146*sin(m)+.01999*sin(2*m)+.00029*sin(3*m))*rad;
 const lm=(218.316+13.176396*n)*rad, mm=(134.963+13.064993*n)*rad, ff=(93.272+13.229350*n)*rad;
 const moonLon=lm+6.289*rad*sin(mm), moonLat=5.128*rad*sin(ff);
 const sun=horizontal(equatorial(sunLon,0,e),sideral,lat);
 sun.rising=horizontal(equatorial(sunLon,0,e),sideral+.25*rad,lat).altitude>sun.altitude;
 const moon={...horizontal(equatorial(moonLon,moonLat,e),sideral,lat),phase:(1-cos(moonLon-sunLon)*cos(moonLat))/2,waxing:sin(moonLon-sunLon)>=0};
 return {sun,moon};
}
const ease=(lo,hi,x)=>{const u=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));return u*u*(3-2*u);};
export function skyBlend(altitude){
 return {day:ease(-6,8,altitude),night:1-ease(-18,-6,altitude),twilight:ease(-12,-3,altitude)*(1-ease(0,11,altitude)),lamp:1-ease(-8,2,altitude)};
}
export function solarPhase(sun){
 if(!sun||!Number.isFinite(sun.altitude))return 'night';
 const a=sun.altitude;
 if(a < -18)return 'night';
 if(a < -0.833)return sun.rising?'dawn':'dusk';
 return 'day';
}
export function skyVector(altitude,azimuth){
 const a=altitude*rad,b=azimuth*rad;
 return [sin(b)*cos(a),sin(a),-cos(b)*cos(a)];
}
