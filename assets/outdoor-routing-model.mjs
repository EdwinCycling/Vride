// Coordinates in the routing contract are [longitude, latitude].
const rad=Math.PI/180, earth=6371008.8;
const number=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const point=p=>Array.isArray(p)&&p.length===2&&number(p[0],-180,180)&&number(p[1],-85,85);
const keys=(obj,allowed)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>allowed.includes(k));
export const ROUTING_PROFILES=Object.freeze(['road','regular','gravel']);
export const WIND_CHOICES=Object.freeze(['headwind_first','tailwind_first','crosswind','any']);
export function distanceMeters(a,b){
 const dy=(b[1]-a[1])*rad,dx=(b[0]-a[0])*rad;
 const h=Math.sin(dy/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dx/2)**2;
 return 2*earth*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export function destination(p,km,bearing){
 const d=km*1000/earth,b=bearing*rad,lat=p[1]*rad,lon=p[0]*rad;
 const y=Math.asin(Math.sin(lat)*Math.cos(d)+Math.cos(lat)*Math.sin(d)*Math.cos(b));
 const x=lon+Math.atan2(Math.sin(b)*Math.sin(d)*Math.cos(lat),Math.cos(d)-Math.sin(lat)*Math.sin(y));
 return [((x/rad+540)%360)-180,y/rad];
}
export function validateRoutingRequest(raw){
 if(!keys(raw,['mode','points','profile','avoidFerries','targetKm','speedKmh','wind','sendToRouter'])||
 raw.sendToRouter!==true||!['loop','via'].includes(raw.mode)||!ROUTING_PROFILES.includes(raw.profile)||
 typeof raw.avoidFerries!=='boolean'||!number(raw.speedKmh,15,45)||!Array.isArray(raw.points)||
 !raw.points.every(point)||raw.mode==='loop'&&(raw.points.length!==1||!number(raw.targetKm,5,200)||!WIND_CHOICES.includes(raw.wind))||
 raw.mode==='via'&&(raw.points.length<2||raw.points.length>8||raw.targetKm!==undefined||raw.wind!==undefined))
  throw new RangeError('Controleer de routepunten en instellingen.');
 let length=0;
 for(let i=1;i<raw.points.length;i++){const d=distanceMeters(raw.points[i-1],raw.points[i]);if(d<1||d>100000)throw new RangeError('Opeenvolgende punten moeten 1 m tot 100 km uit elkaar liggen.');length+=d;}
 if(length>300000)throw new RangeError('De gekozen routepunten liggen te ver uiteen.');
 return {...raw,points:raw.points.map(p=>p.slice())};
}
// Like Askbaro, generate candidate waypoints, then let a bicycle router follow roads.
export function loopWaypoints(start,km,bearing,variant=0){
 const side=variant%2===0?1:-1,spread=variant<2?27:42,radius=km*0.32;
 return [start.slice(),destination(start,radius,bearing-side*spread),
   destination(start,radius*1.08,bearing+side*spread),start.slice()];
}
export function routeMetrics(coordinates){
 if(!Array.isArray(coordinates)||coordinates.length<2||coordinates.length>100000)throw Error('Ongeldige routegeometrie.');
 let metres=0,ascent=0,hasElevation=true,previous=null;
 const points=coordinates.map(p=>{
  if(!Array.isArray(p)||!point(p.slice(0,2))||p.length<2||p.length>3||
     p.length===3&&p[2]!==null&&!number(p[2],-12000,10000))throw Error('Ongeldig routepunt.');
  const q=[p[0],p[1],p.length===3?p[2]:null];
  if(q[2]===null)hasElevation=false;
  if(previous){metres+=distanceMeters(previous,q);if(q[2]!==null&&previous[2]!==null)ascent+=Math.max(0,q[2]-previous[2]);}
  previous=q;return q;
 });
 if(metres<1||metres>400000)throw Error('Ongeldige routelengte.');
 return {coordinates:points,distanceKm:metres/1000,ascentM:hasElevation?Math.round(ascent):null};
}
export function routeGpx(route){
 const {coordinates}=routeMetrics(route.coordinates);
 const track=coordinates.map(([lon,lat,ele])=>'<trkpt lat="'+lat+'" lon="'+lon+'">'+(ele===null?'':'<ele>'+ele+'</ele>')+'</trkpt>').join('');
 return '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="vRide" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>vRide geplande route</name><trkseg>'+track+'</trkseg></trk></gpx>';
}
