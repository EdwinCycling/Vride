import {isVrideRide} from './vride-history-store.mjs';
import {isStravaImport} from './strava-history-store.mjs?v=1';

const dateMs=r=>typeof r?.startedAt==='string'?Date.parse(r.startedAt):NaN;
const valid=r=>r&&!r.archiveDeletedPending&&!r.archiveDeleteRetryOnly&&Number.isFinite(dateMs(r));
const newest=rows=>rows.filter(valid).sort((a,b)=>dateMs(b)-dateMs(a)||String(b.id).localeCompare(String(a.id)))[0]??null;
const externalId=r=>String(r?.stravaActivityId??'');

// Only the archive needs a server summary. Native rides are already hydrated
// into the owner's local storage by account bootstrap.
export function createLandingArchiveSummary({getOwner,loadLatest}){
 let owner=null,generation=0,cached=null,pending=null;
 function reset(){owner=getOwner();generation++;cached=null;pending=null;}
 function invalidate(){generation++;cached=null;}
 async function load(){
  if(owner!==getOwner())reset();
  const uid=owner,gen=generation;if(!uid)return null;
  if(cached)return cached;
  if(pending){await pending;return uid===getOwner()?load():null;}
  const job=(async()=>{
   let result;try{result={ride:await loadLatest(uid),partial:false};}
   catch{result={ride:null,partial:true};}
   if(uid!==getOwner()||gen!==generation)return null;
   cached=result;return result;
  })();
  pending=job;
  try{return await job;}finally{if(pending===job)pending=null;}
 }
 return {reset,invalidate,load};
}

export function sameLandingRide(native,strava,confirmedId){
 if(!native||!strava)return false;
 if(native.id===strava.id)return true;
 if(confirmedId&&externalId(strava))return externalId(strava)===String(confirmedId);
 // Older uploads may have no saved Strava ID. Only merge close start times
 // with closely matching distance, so unrelated rides remain visible.
 const a=Number(native.distanceMeters),b=Number(strava.distanceMeters);
 return Number.isFinite(dateMs(native))&&Number.isFinite(dateMs(strava))&&
  Math.abs(dateMs(native)-dateMs(strava))<=60000&&a>0&&b>0&&Math.abs(a-b)<=Math.max(100,a*.02);
}

export function selectLandingRides(rows,{confirmedId=()=>null}={}){
 const all=Array.isArray(rows)?rows:[];
 const vride=newest(all.filter(isVrideRide));
 let strava=newest(all.filter(r=>isStravaImport(r)||r?.source==='strava-api'));
 // A confirmed upload can be newer than the last imported Strava summary.
 // Its original vRide record supplies the available metrics and detail view.
 const uploaded=all.filter(r=>isVrideRide(r)&&valid(r)&&(!strava||dateMs(r)>=dateMs(strava)))
  .sort((a,b)=>dateMs(b)-dateMs(a)).find(r=>/^\d+$/.test(String(confirmedId(r.id)||'')));
 if(uploaded)strava=uploaded;
 return {vride,strava:sameLandingRide(vride,strava,vride?confirmedId(vride.id):null)?null:strava};
}

export function rideDaysAgo(value,now=new Date()){
 const d=new Date(value),n=new Date(now);
 if(!Number.isFinite(+d)||!Number.isFinite(+n))return null;
 const day=x=>Date.UTC(x.getFullYear(),x.getMonth(),x.getDate());
 return Math.max(0,Math.round((day(n)-day(d))/86400000));
}

export function landingRideMetrics(ride,locale='nl-NL'){
 const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
 const avg=key=>{const values=(Array.isArray(ride?.samples)?ride.samples:[]).map(s=>s?.[key]).filter(finite);
  return values.length?values.reduce((a,b)=>a+b,0)/values.length:null;};
 const metric=(key,sample)=>{
  const stored=[ride?.summaryMetrics?.[key],ride?.[key]].find(finite);
  return stored??(sample?avg(sample):null);
 };
 const duration=metric('durationSeconds'),distance=metric('distanceMeters'),gain=metric('ascentMeters');
 const number=(v,d=0)=>v===null?'—':v.toLocaleString(locale,{maximumFractionDigits:d});
 const speed=metric('averageSpeedKmh','speed')??(distance!==null&&duration>0?distance/1000/duration*3600:null);
 const durationText=duration===null?'—':Math.floor(duration/3600)+':'+String(Math.floor(duration%3600/60)).padStart(2,'0')+':'+String(Math.floor(duration%60)).padStart(2,'0');
 return {distance:number(distance===null?null:distance/1000,1)+' km',duration:durationText,
  gain:number(gain)+' m',speed:number(speed,1)+' km/h',
  power:number(metric('averagePower','power'))+' W',heart:number(metric('averageHeartRate','heartRate'))+' bpm',
  cadence:number(metric('averageCadence','cadence'))+' rpm',calories:number(metric('calories'))+' kcal'};
}

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// The landing page shows one ride, whichever source recorded it most recently.
export function latestLandingRide(selection){
 const native=selection?.vride,strava=selection?.strava;
 if(strava&&(!native||dateMs(strava)>dateMs(native)))return {ride:strava,source:'strava'};
 return native?{ride:native,source:'vride'}:null;
}

export function landingRidesMarkup(selection,{language='nl',now=new Date()}={}){
 const lang=['nl','de'].includes(language)?language:'en';
 const locale={nl:'nl-NL',de:'de-DE',en:'en-GB'}[lang];
 const t=(en,nl,de)=>({en,nl,de}[lang]);
 const selected=latestLandingRide(selection);
 if(!selected)return '<div class="last-ride-empty"><span>'+t('No saved ride available','Geen opgeslagen rit beschikbaar','Keine gespeicherte Fahrt verf\u00fcgbar')+'</span></div>';
 const {ride,source}=selected;
 const label=source==='vride'?'vRide':isVrideRide(ride)?t('Strava · vRide upload','Strava · vRide-upload','Strava · vRide-Upload'):'Strava';
 const days=rideDaysAgo(ride.startedAt,now),date=new Date(ride.startedAt).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'});
 const ago=days===0?t('today','vandaag','heute'):days===1?t('yesterday','gisteren','gestern'):
  lang==='de'?`vor ${days} Tagen`:days+' '+t('days ago','dagen geleden','Tage her');
 const m=landingRideMetrics(ride,locale);
 const metrics=[[t('Distance','Afstand','Distanz'),m.distance],[t('Time','Tijd','Zeit'),m.duration],[t('Elevation','Klimmeters','H\u00f6henmeter'),m.gain],
  [t('Avg. speed','Gem. snelheid','Ø Tempo'),m.speed],[t('Avg. power','Gem. vermogen','Ø Leistung'),m.power],[t('Avg. heart rate','Gem. hartslag','Ø Puls'),m.heart],
  [t('Cadence','Cadans','Trittfrequenz'),m.cadence],[t('Energy','Energie','Energie'),m.calories]];
 return '<button type="button" class="last-ride-card" data-last-ride="'+source+'"><span class="last-ride-heading"><b>'+label+'</b><span>'+escape(date)+' · '+escape(ago)+'</span></span>'+
  '<strong>'+escape(ride.routeName||t('Ride','Rit','Fahrt'))+'</strong><span class="last-ride-metrics">'+metrics.map(([k,v])=>'<span><small>'+escape(k)+'</small><b>'+escape(v)+'</b></span>').join('')+'</span></button>';
}
