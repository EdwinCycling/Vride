import {validatedOriginalElevation} from './original-gps-elevation.mjs';
/** Owner-bound, temporary adapter from already loaded validated original files. No file/network access. */
const SOURCE='user-supplied-original-gps';
const accepted=new Set(['user-original-gpx','user-original-tcx','user-original-fit']);
const R=Math.PI/180, E=6371008.8;
const valid=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const safeId=id=>typeof id==='string'&&id.trim()&&id.length<=128;
function distance(a,b){const x=(b[1]-a[1])*R,y=(b[0]-a[0])*R,h=Math.sin(x/2)**2+Math.cos(a[1]*R)*Math.cos(b[1]*R)*Math.sin(y/2)**2;return 2*E*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));}
const instant=x=>typeof x==='number'&&Number.isFinite(x)?x:typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(x)&&Number.isFinite(Date.parse(x))?Date.parse(x):null;
export function buildLoadedKnownGeometryBundle({ownerId,getOwner,loadedRecords=[],catalog=[],revision='empty'}={}){
 if(typeof getOwner!=='function'||getOwner()!==ownerId||!ownerId||!Array.isArray(loadedRecords)||!Array.isArray(catalog)||typeof revision!=='string')return null;
 const tracks=[],metadata=[],seen=new Set();let total=0,omitted=0;
 if(loadedRecords.length>100)throw new RangeError('Maximum 100 tijdelijk geladen GPS-bestanden.');
 for(const loaded of loadedRecords){
   const ride=loaded?.ride;
   if(loaded?.sourceKind!==SOURCE||loaded.persistence!=='none'||!valid(loaded.validation?.startDifferenceSeconds,0,120)||!valid(loaded.validation?.durationDifferenceSeconds,0,120)||!accepted.has(ride?.source)||ride.ownerId!==ownerId||ride.rideType!=='outdoor'||ride.virtual===true||!safeId(ride.id)||seen.has(ride.id)||!Array.isArray(ride.segments)){omitted++;continue;}
   seen.add(ride.id);const segments=[],spans=[];let sourcePointCount=0;
   for(const rawSegment of ride.segments){
     if(!Array.isArray(rawSegment))continue;
     let points=[],previousAt=null,firstAt=null;
     const flush=()=>{if(points.length>1&&points.some((p,i)=>i>0&&distance(points[i-1],p)>0.01)){segments.push({points,direction:'observed-forward'});spans.push((previousAt-firstAt)/1000);}points=[];previousAt=null;firstAt=null;};
     for(const pt of rawSegment){
       sourcePointCount++;if(++total>200000)throw new RangeError('Te veel tijdelijke GPS-punten; open minder ritten.');
       const time=instant(pt?.recordedAt),lon=pt?.lon,lat=pt?.lat,ele=validatedOriginalElevation(pt,ride.source);
       if(time===null||!valid(lon,-180,180)||!valid(lat,-90,90)){flush();continue;}
       const p=[lon,lat,valid(ele,-12000,10000)?ele:null];
       if(points.length){
         const m=distance(points.at(-1),p),dt=(time-previousAt)/1000;
         if(dt<=0||dt>120||m>250||m/dt*3.6>120)flush();
       }
       if(!points.length)firstAt=time;points.push(p);previousAt=time;
     }flush();
   }
   if(!segments.length){omitted++;continue;}
   const summary=catalog.find(c=>c.id===ride.id),name=String(summary?.routeName??'Originele buitenrit').slice(0,200);
   tracks.push({id:ride.id,source:'owner-original-file',permission:true,world:'outdoor',segments});
   metadata.push({id:ride.id,name,source:'owner-original-file',permission:true,world:'outdoor',distanceKm:valid(summary?.distanceMeters,0,2e6)?summary.distanceMeters/1000:null,recordedSpanSeconds:ride.segments.length===1&&segments.length===1&&segments[0].points.length===sourcePointCount&&valid(spans[0],.001,7*86400)?spans[0]:null,recordedSpanPointCount:segments.length===1&&segments[0].points.length===sourcePointCount?sourcePointCount:null});
 }
 if(getOwner()!==ownerId)return null;
 return {ownerId,sourceKind:SOURCE,ownerDataConfirmed:true,persistence:'none',revision,tracks,metadata,omitted};
}
const xml=s=>String(s??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[x]));
export function exportPlannedKnownGpx(route,{name='vRide bekende GPS-route'}={}){
 if(route?.status!=='known-route'||route.kind!=='recorded-gps-geometry'||route.newRoadMeters!==0||route.currentAccessVerified!==false||!Array.isArray(route.coordinates)||route.coordinates.length<2||route.coordinates.length>200000||typeof name!=='string'||!name.trim()||name.length>200)throw new RangeError('Alleen een bekende geplande GPS-route kan worden geëxporteerd.');
 if(!Array.isArray(route.sourceEdges)||route.sourceEdges.length!==route.coordinates.length-1)throw new RangeError('Bekende originele routebron ontbreekt.');
 const points=route.coordinates.map((c,i)=>{
   if(!Array.isArray(c)||!valid(c[0],-180,180)||!valid(c[1],-90,90)||(c[2]!=null&&!valid(c[2],-12000,10000)))throw new RangeError('Ongeldige bekende GPS-geometrie.');
   const adjacent=[i>0?route.sourceEdges[i-1]?.originalEnd:null,i<route.sourceEdges.length?route.sourceEdges[i]?.originalStart:null].filter(Boolean);
   if(adjacent.length!==(i===0||i===route.coordinates.length-1?1:2)||adjacent.some(p=>p[0]!==c[0]||p[1]!==c[1])||(c[2]!=null&&adjacent.some(p=>p[2]!==c[2])))throw new RangeError('Geometrie/hoogte komt niet overeen met oorspronkelijke GPS-bron.');
   return '<trkpt lat="'+c[1]+'" lon="'+c[0]+'">'+(c[2]==null?'':'<ele>'+c[2]+'</ele>')+'</trkpt>';
 });
 const title=xml(name);
 return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="vRide planned known GPS route" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>'+title+'</name><desc>Planned route from owner-authorized original recorded coordinates; current access unverified; no activity measurements.</desc></metadata><trk><name>'+title+'</name><type>planned cycling route</type><trkseg>'+points.join('\n')+'</trkseg></trk></gpx>';
}
