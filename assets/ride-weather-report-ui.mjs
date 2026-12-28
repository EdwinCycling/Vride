import {weatherRideId,modelWeatherReport,stationWeatherReport,weatherCondition,windCompass,summarizeModelWeather,summarizeStationWeather,summarizeStravaTemperatures} from './ride-weather-report.mjs';
import {createReverseGeoWorkerClient} from './history-reverse-geo-job.mjs';
import {renderEnvironmentColumns} from './ride-environment-ui.mjs';
import {stravaCheckpointColumns} from './strava-enrichment-columns.mjs';
import {localDateKey} from './analytics-summary.mjs';
import {matchedStravaCheckpoints} from './history-strava-geo-policy.mjs';
import {createStravaStationWeather} from './strava-station-weather-client.mjs';
import {fetchPublicPlaceWeather,sessionPlaceWeather,sessionPlaceWeatherRecords,saveSessionPlaceWeather} from './strava-place-weather.mjs';
import {DETAIL_DATA_PAUSED,detailWorkNotice} from './detail-data-pause.mjs';

const make=(tag,cls='',value='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=='')n.textContent=value;return n;};
const btn=(label,fn)=>{const b=make('button','aw-button aw-secondary',label);b.type='button';b.onclick=fn;return b;};
const names={clear:'Helder','mostly-clear':'Overwegend helder','partly-cloudy':'Half bewolkt',overcast:'Bewolkt',fog:'Mist',drizzle:'Motregen',
 'freezing-drizzle':'Aanvriezende motregen',rain:'Regen','freezing-rain':'Aanvriezende regen',snow:'Sneeuw','rain-showers':'Regenbuien',
 'snow-showers':'Sneeuwbuien',thunderstorm:'Onweer','thunderstorm-hail':'Onweer met hagel'};
const english={clear:'Clear','mostly-clear':'Mostly clear','partly-cloudy':'Partly cloudy',overcast:'Overcast',fog:'Fog',drizzle:'Drizzle',
 'freezing-drizzle':'Freezing drizzle',rain:'Rain','freezing-rain':'Freezing rain',snow:'Snow','rain-showers':'Rain showers',
 'snow-showers':'Snow showers',thunderstorm:'Thunderstorm','thunderstorm-hail':'Thunderstorm with hail'};
const translate=locale=>locale?.startsWith('nl')?(nl,en)=>nl:(nl,en)=>en;
const fmt=(v,unit,locale)=>typeof v==='number'&&Number.isFinite(v)?new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(v)+' '+unit:'—';
const time=(v,locale,utc=false)=>{if(!v||!Number.isFinite(Date.parse(v)))return '—';return new Intl.DateTimeFormat(locale,{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',...(utc?{timeZone:'UTC'}:{})}).format(new Date(v))+(utc?' UTC':'');};
const kindLabel=(kind,tr)=>({start:tr('Start','Start'),midpoint:tr('Midden','Middle'),end:tr('Einde','End')})[kind];
function styles(){if(document.querySelector('link[data-vride-weather-report]'))return;const link=document.createElement('link');
 link.rel='stylesheet';link.href=new URL('./ride-weather-report.css',import.meta.url).href;link.dataset.vrideWeatherReport='true';document.head.append(link);}

/** Render model estimates and station observations with their distinct provenance. */
export function renderRideWeatherReport(host,report,locale='nl'){
 if(!report)return;styles();const tr=translate(locale),nl=locale.startsWith('nl'),section=make('section','vw-report-cards');
 section.append(make('p','aw-muted',report.source==='model'?
  (report.modelName||'Open-Meteo ERA5')+' · '+(report.modelName?.includes('plaatscentrum')?
   tr('schatting voor het publieke plaatscentrum. Tijden op dit apparaat en in UTC.','estimate for the public city center. Device time and UTC.'):
   tr('modelwaarden op geregistreerde GPS-punten. Tijden op dit apparaat en in UTC.','model values at recorded GPS points. Device time and UTC.')):
  tr('Nabijgelegen weerstation · rittijden op dit apparaat en in UTC. Controleer stationstijd en afstand.','Nearby weather station · ride times use device time and UTC. Check station time and distance.')));
 const grid=make('div','aw-checkpoint-grid');
 for(const p of report.checkpoints){const card=make('article','aw-checkpoint-card');card.append(make('h4','',kindLabel(p.kind,tr)));
  card.append(make('p','aw-checkpoint-time',p.at?time(p.at,locale):tr('Rittijd onbekend','Ride time unknown')),
   make('p','aw-checkpoint-place',[p.place||p.municipality,p.region,p.country].filter(Boolean).join(' · ')||tr('Plaats onbekend','Place unknown')));
  if(p.at)card.append(make('p','aw-checkpoint-time',time(p.at,locale,true)));
  const condition=weatherCondition(p.weatherCode);if(condition)card.append(make('strong','', (nl?names:english)[condition]));
  const dl=make('dl','aw-checkpoint-metrics'),direction=windCompass(p.windFromDeg);
  const dir=direction?(nl?direction:direction.replace(/O/g,'E').replace(/Z/g,'S')):null;
  const wind=p.windKmh===null?'—':fmt(p.windKmh,'km/u',locale)+(dir?' · '+dir:'')+(p.windBft!==null?' · '+p.windBft+' Bft':'');
  const rain=p.precipitationTrace?tr('Sporen','Trace'):fmt(p.precipitationMm,'mm',locale);
  const rainPeriod=report.source==='model'?tr('Neerslag voorafgaand uur','Precipitation, preceding hour'):
   tr('Neerslag','Precipitation')+(p.precipitationPeriodMinutes!==null&&p.precipitationPeriodMinutes!==undefined?' · '+p.precipitationPeriodMinutes+' min':'');
  const entries=[[tr('Temperatuur','Temperature'),fmt(p.temperatureC,'°C',locale)],[tr('Gevoelstemperatuur','Feels like'),fmt(p.feelsLikeC,'°C',locale)],
   [tr('Wind','Wind'),wind],[tr('Windstoten','Gusts'),fmt(p.gustKmh,'km/u',locale)],[rainPeriod,rain],
   [tr('Luchtvochtigheid','Humidity'),fmt(p.humidityPct,'%',locale)],[tr('Windchill','Wind chill'),fmt(p.windChillC,'°C',locale)]];
  for(const [label,value] of entries)dl.append(make('dt','',label),make('dd','',value));card.append(dl);
  if(report.source==='station')card.append(make('p','aw-checkpoint-source',[p.station||tr('Station onbekend','Unknown station'),p.stationDistanceKm!=null?fmt(p.stationDistanceKm,'km',locale):null,
   p.observedAt?tr('Meting ','Observed ')+time(p.observedAt,locale):null].filter(Boolean).join(' · ')));
  else if(p.precipitationHourEnd)card.append(make('p','aw-checkpoint-source',tr('Neerslaguur eindigt ','Rain hour ends ')+time(p.precipitationHourEnd,locale)));
  grid.append(card);
 }
 section.append(grid);if(report.source==='model'){const source=make('p','aw-muted',tr('Bron en methode ','Source and method ')),a=make('a','',report.modelName||'Open-Meteo ERA5');
  a.href=report.modelName?.startsWith('Open-Meteo Forecast')?'https://open-meteo.com/en/docs':'https://open-meteo.com/en/docs/historical-weather-api';a.target='_blank';a.rel='noopener noreferrer';source.append(a);section.append(source);}
 host.append(section);
}

function renderRideContext(host,ride,detail,locale){
 if(!ride)return;const tr=translate(locale),number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
 const metric=k=>number(ride.summaryMetrics?.[k]??ride[k]),entries=[];
 const add=(label,value,unit)=>{if(value!==null)entries.push([label,fmt(value,unit,locale)]);};
 const distance=number(ride.distanceMeters),duration=number(ride.movingSeconds);
 add(tr('Afstand','Distance'),distance===null?null:distance/1000,'km');
 add(tr('Beweegtijd','Moving time'),duration===null?null:duration/60,'min');
 add(tr('Hoogtemeters','Elevation gain'),number(ride.ascentMeters),'m');
 add(tr('Gemiddeld vermogen','Average power'),metric('averagePower'),'W');
 const heart=metric('averageHeartRate');add(tr('Gemiddelde hartslag','Average heart rate'),heart>0?heart:null,'bpm');
 for(const seconds of [300,1200]){const e=detail?.power?.find(p=>p.durationSeconds===seconds);
  add(tr('Beste '+seconds/60+' min','Best '+seconds/60+' min'),number(e?.watts),'W');}
 if(!entries.length)return;const box=make('details','aw-env-info'),dl=make('dl','aw-checkpoint-metrics');
 box.append(make('summary','',tr('Trainingscontext van deze rit','Training context for this ride')),
  make('p','aw-muted',tr('Strava-ritgegevens en beschikbare diepdive-waarden voor deze ene rit.','Strava ride data and available detailed values for this ride.')));
 for(const [label,value] of entries)dl.append(make('dt','',label),make('dd','',value));box.append(dl);host.append(box);
}

/** Show the existing owner-scoped Strava enrichment first. No file import is needed. */
export function mountRideWeatherReport({host,id,ride,owner,getOwner,request,requestStravaPlaces,getStravaAutoResults=()=>[],checkpointTimes=new Map(),locale='nl',showPauseNotice=true}){
 if(!weatherRideId(id)||(ride&&(ride.rideType||ride.type)!=='outdoor'))return {destroy(){}};
 styles();const tr=translate(locale),root=make('section','vw-report aw-panel aw-environment');host.append(root);
 root.append(make('h3','',tr('Weer onderweg','Weather along the ride')));
 if(DETAIL_DATA_PAUSED&&showPauseNotice)root.append(detailWorkNotice(document,locale));
 const body=make('div'),status=make('p','aw-muted');status.setAttribute('role','status');root.append(body,status);
 const ctl=new AbortController();let alive=true,saved=null,geo=null,stationClient=null,busy=false;
 let detail=getStravaAutoResults(owner)?.find?.(r=>r.id===id)||null;
 let station=stationWeatherReport(detail?.checkpoints,checkpointTimes.get(id));
 const valid=()=>alive&&!ctl.signal.aborted&&!!owner&&getOwner?.()===owner&&root.isConnected;
 renderRideContext(root,ride,detail,locale);
 function draw(){if(!valid())return;body.replaceChildren();
  const temp=detail?.metadata?.averageTemperatureC;
  if(typeof temp==='number'&&Number.isFinite(temp)&&temp>=-100&&temp<=75){
   const note=make('p','aw-muted',tr('Strava-detail, gemiddelde rittemperatuur','Strava detail, average ride temperature')+' '+fmt(temp,'\u00b0C',locale)+' · '+tr('geen afzonderlijke meting per punt','no separate measurement per point'));
   body.append(note);
  }
  if(station)renderRideWeatherReport(body,station,locale);
  const model=modelWeatherReport(saved);
  if(model&&model.checkpoints.some(p=>p.temperatureC!==null||p.windKmh!==null||p.precipitationMm!==null)){
   renderRideWeatherReport(body,model,locale);
   const raw=make('details','aw-env-raw');raw.append(make('summary','',tr('Opgeslagen model- en plaatskolommen','Saved model and place columns')));
   renderEnvironmentColumns(raw,saved,locale);body.append(raw);
  }
  const globalModel=modelWeatherReport(sessionPlaceWeather(owner,id));
  if(globalModel)renderRideWeatherReport(body,globalModel,locale);
  updateGlobal();
  if(!body.childNodes.length)body.append(make('p','aw-muted',tr('Voor deze rit zijn nog geen weer- of plaatsgegevens beschikbaar.','No weather or place data are available for this ride yet.')));
 }
 async function loadLocations(refresh=false){if(DETAIL_DATA_PAUSED||!valid()||busy||!ride||typeof requestStravaPlaces!=='function')return;
  busy=true;status.textContent=tr('Bestaande Strava-detailpunten laden.','Loading Strava detail points.');
  try{const response=await requestStravaPlaces(id.slice(14),owner,ctl.signal,false);if(!valid())return;
   if(!response?.ok)throw Error('Strava unavailable');
   const points=matchedStravaCheckpoints({...ride,id,rideType:ride.rideType||ride.type},response.data).filter(p=>Number.isSafeInteger(p.at));
   checkpointTimes.set(id,points.map(({kind,at})=>({kind,at})));
   const metadata=response.data?.activity?.stravaDetailMetadata;
   if(metadata)detail={...detail,id,metadata};
   if(!points.length){draw();throw Error('No recorded locations');}
   if(!refresh&&station&&station.checkpoints.some(p=>p.temperatureC!==null||p.windKmh!==null||p.precipitationMm!==null||p.precipitationTrace)&&Array.isArray(detail?.checkpoints)){
    station=stationWeatherReport(detail.checkpoints,points);draw();status.textContent='';return;
   }
   let labels=[],observations=[];
   try{geo=createReverseGeoWorkerClient();labels=await geo.lookupStravaOwner(points);}catch{}finally{geo?.close();geo=null;}
   if(!valid())return;
   try{stationClient=createStravaStationWeather();const result=await stationClient.request(points,{signal:ctl.signal});observations=result?.checkpoints||[];}finally{stationClient?.reset();stationClient=null;}
   if(!valid())return;
   const columns=points.map(p=>({kind:p.kind,...stravaCheckpointColumns(labels.find(l=>l.kind===p.kind),observations.find(o=>o.kind===p.kind))}));
   station=stationWeatherReport(columns,points);draw();
   status.textContent=station?tr('Strava-plaatsen en stationsgegevens geladen.','Strava places and station data loaded.'):tr('Geen passende stationsmeting beschikbaar.','No matching station observation available.');
  }catch{if(valid())status.textContent=tr('Aanvullende Strava-detailpunten zijn niet beschikbaar. Opgeslagen gegevens blijven zichtbaar.','Additional Strava detail points are unavailable. Saved data remain visible.');}
  finally{busy=false;}
 }
 if(!DETAIL_DATA_PAUSED&&ride&&typeof requestStravaPlaces==='function'){
  root.append(btn(tr('Ververs Strava-plaatsen en stationsweer','Refresh Strava places and station weather'),()=>void loadLocations(true)));
 }
 const globalBox=make('details','aw-env-info'),globalCheck=make('input'),globalLabel=make('label'),globalStatus=make('p','aw-muted');
 globalCheck.type='checkbox';globalLabel.append(globalCheck,document.createTextNode(' '+tr('Ik geef toestemming voor deze rit.','I consent for this ride.')));
 const globalGo=btn(tr('Wereldwijd weer ophalen','Get worldwide weather'),()=>void loadGlobal());
 globalBox.append(make('summary','',tr('Aanvullend wereldwijd weer','Additional worldwide weather')),
  make('p','aw-muted',tr('Open-Meteo ontvangt plaatsnamen en landcodes voor geocodering en publieke plaatscentrumcoordinaten en UTC-tijden voor weerdata. De gratis dienst is voor niet-commercieel gebruik. De uitkomst blijft alleen in deze sessie.','Open-Meteo receives city names and country codes for geocoding, and public city-center coordinates and UTC times for weather. The free service is for non-commercial use. Results remain in this session only.')),globalLabel,globalGo,globalStatus);
 if(!DETAIL_DATA_PAUSED)root.append(globalBox);let globalBusy=false;
 function updateGlobal(){globalGo.disabled=globalBusy||!globalCheck.checked||!station?.checkpoints.some(p=>p.at&&(p.municipality||p.place)&&/^[A-Z]{2}$/.test(p.country||''));}
 globalCheck.onchange=updateGlobal;
 async function loadGlobal(){if(DETAIL_DATA_PAUSED||!valid()||globalGo.disabled)return;globalBusy=true;updateGlobal();
  globalStatus.textContent=tr('Wereldwijd weer ophalen.','Loading worldwide weather.');
  try{const result=await fetchPublicPlaceWeather(id,station.checkpoints,{signal:AbortSignal.any([ctl.signal,AbortSignal.timeout(30000)])});
   if(!valid())return;if(!result)throw Error('No matching public city weather');
   saveSessionPlaceWeather(owner,result);draw();globalStatus.textContent=tr('Plaatscentrumschatting geladen.','City-center estimate loaded.');
  }catch{if(valid())globalStatus.textContent=tr('Geen passende publieke plaats of weergegevens beschikbaar.','No matching public city or weather data available.');}
  finally{globalBusy=false;if(valid()){globalCheck.checked=false;updateGlobal();}}
 }
 async function loadSaved(){if(typeof request!=='function'||!valid())return;
  try{const data=await request('?id='+encodeURIComponent(id),null,ctl.signal);if(valid()){saved=data?.ride??null;draw();}}catch{}
 }
 draw();
 if(DETAIL_DATA_PAUSED&&typeof request==='function'){
  const savedButton=btn(tr('Toon opgeslagen weergegevens','Show saved weather data'),()=>void loadSaved());
  root.append(savedButton);
 }else if(!DETAIL_DATA_PAUSED)void loadSaved();
 // Older synchronized checkpoints omit ride timestamps. Resolve them for this selected ride only.
 if(!DETAIL_DATA_PAUSED&&ride&&station&&!checkpointTimes.has(id)&&typeof requestStravaPlaces==='function'&&station.checkpoints.some(p=>!p.at))void loadLocations(false);
 return {destroy(){alive=false;ctl.abort();geo?.close();stationClient?.reset();root.remove();}};
}

/** Browse individual rides and explicitly load independent model-weather summaries. */
export function mountRideWeatherBrowser({host,rows=[],owner,getOwner,request,requestStravaPlaces,getStravaAutoResults,openRide,locale='nl'}){
 styles();const tr=translate(locale),root=make('section','vw-report-browser aw-panel'),controls=make('div','vw-report-controls');host.append(root);
 root.append(make('h3','',tr('Weer bij je ritten','Weather on your rides')),
  make('p','aw-muted',tr('Vergelijk weer bij start, tijdsmidden en einde. Strava-detail, stationsmetingen en modelschattingen blijven herkenbaar gescheiden.','Compare weather at the start, time midpoint and end. Strava detail, station observations and model estimates are identified separately.')));
 if(DETAIL_DATA_PAUSED)root.append(detailWorkNotice(document,locale));
 const normalized=rows.map(r=>({...r,type:r?.type??r?.rideType,day:r?.day??localDateKey(r?.startedAt,Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC')}));
 const list=[...new Map(normalized.filter(r=>r?.type==='outdoor'&&['strava-api','strava-export'].includes(r.source)&&weatherRideId(r.id)&&r.day).map(r=>[r.id,r])).values()]
  .sort((a,b)=>String(b.startedAt||b.day).localeCompare(String(a.startedAt||a.day))||a.id.localeCompare(b.id));
 const search=make('input'),year=make('select'),select=make('select'),searchLabel=make('label','',tr('Zoek rit','Search rides')),
  yearLabel=make('label','',tr('Jaar','Year')),rideLabel=make('label','',tr('Rit','Ride'));
 search.type='search';search.placeholder=tr('Naam of datum','Name or date');searchLabel.append(search);yearLabel.append(year);rideLabel.append(select);
 const option=(value,label)=>{const o=make('option','',label);o.value=value;return o;};
 year.append(option('',tr('Alle jaren','All years')),...[...new Set(list.map(r=>String(r.day||r.startedAt||'').slice(0,4)).filter(y=>/^\d{4}$/.test(y)))].sort().reverse().map(y=>option(y,y)));
 controls.append(searchLabel,yearLabel,rideLabel);root.append(controls);
 const detail=make('div'),overview=make('div','vw-report-overview'),status=make('p','aw-muted');status.setAttribute('role','status');root.append(detail,status,overview);
 const ctl=new AbortController(),checkpointTimes=new Map();let alive=true,report=null,overviewCtl=null,filtered=[],syncTimer=null,stamp='';
 const valid=()=>alive&&!ctl.signal.aborted&&!!owner&&getOwner?.()===owner&&root.isConnected;
 const detailStamp=id=>JSON.stringify(getStravaAutoResults?.(owner)?.find?.(r=>r.id===id)||null);
 function choose(){report?.destroy();report=null;detail.replaceChildren();if(!valid()||!select.value)return;
  stamp=detailStamp(select.value);
  report=mountRideWeatherReport({host:detail,id:select.value,ride:filtered.find(r=>r.id===select.value),owner,getOwner,request,requestStravaPlaces,getStravaAutoResults,checkpointTimes,locale,showPauseNotice:false});
  if(openRide){const id=select.value;detail.append(btn(tr('Open ritdetails','Open ride details'),()=>{if(valid())openRide(id);}));}
 }
 function fill(){const old=select.value,q=search.value.trim().toLocaleLowerCase(locale),y=year.value;
  filtered=list.filter(r=>(!y||String(r.day||r.startedAt).startsWith(y))&&(!q||[r.routeName,r.day].some(v=>String(v||'').toLocaleLowerCase(locale).includes(q))));
  // Keep the selector responsive for large archives. Search narrows the available choices.
  const visible=filtered.slice(0,250);select.replaceChildren(...visible.map(r=>option(r.id,[r.day,r.routeName||tr('Rit','Ride')].filter(Boolean).join(' · '))));
  if(visible.some(r=>r.id===old))select.value=old;select.disabled=!visible.length;summaryButton.disabled=!filtered.length;
  overviewCtl?.abort();overviewCtl=null;overview.replaceChildren();status.textContent=filtered.length>250?tr('Eerste 250 ritten in de keuzelijst. Verfijn je zoekopdracht voor oudere ritten.','First 250 rides shown. Refine the search for older rides.'):'';choose();
 }
 const summaryButton=btn(tr('Weeroverzicht voor selectie','Weather summary for selection'),()=>void summarize());root.append(summaryButton);
 async function summarize(){if(!valid()||!filtered.length)return;
  overviewCtl?.abort();const job=overviewCtl=new AbortController(),selection=[...filtered],records=[];summaryButton.disabled=true;overview.replaceChildren();
  const current=()=>valid()&&!job.signal.aborted&&overviewCtl===job;
  try{let modelAvailable=!DETAIL_DATA_PAUSED&&typeof request==='function';
   if(modelAvailable)try{for(let i=0;i<selection.length;i+=25){if(!current())return;const ids=selection.slice(i,i+25).map(r=>r.id);
    status.textContent=tr('Weerrecords laden ','Loading weather records ')+Math.min(i+25,selection.length)+' / '+selection.length;
    const data=await request('',{action:'lookup',ids},job.signal);if(!current())return;
    if(!Array.isArray(data?.rides))throw Error('Missing weather records');records.push(...data.rides);
   }}catch{modelAvailable=false;records.length=0;}
   if(!current())return;
   const result=summarizeModelWeather(records),box=make('section','vw-report-summary');
   if(DETAIL_DATA_PAUSED){
    box.append(make('p','aw-muted',tr('Historisch modelweer kan tijdelijk per rit worden bekeken.','Historical model weather can temporarily be viewed per ride.')));
   }else{
   box.append(make('h4','',tr('Historisch weer per maand','Historical weather by month')),
    make('p','aw-muted',tr('Alleen opgeslagen Open-Meteo-modellen op oorspronkelijke GPS-punten. Elke waarde heeft een eigen dekking. Neerslag telt natte meetpunten, geen opgetelde millimeters. Maanden zijn UTC.','Only saved Open-Meteo models at original GPS points. Each value has its own coverage. Rain counts wet checkpoints without summing millimetres. Months use UTC.')),
    make('p','',result.rides+' / '+selection.length+' '+tr('ritten met modelgegevens','rides with model records')));
   if(result.months.length){const table=make('table'),head=make('thead'),hr=make('tr'),tb=make('tbody');
    for(const s of [tr('Maand','Month'),tr('Ritten','Rides'),tr('Gem. temp.','Avg. temp.'),tr('Gem. wind','Avg. wind'),tr('Natte punten','Wet points')])hr.append(make('th','',s));head.append(hr);table.append(head);
    for(const m of result.months){const row=make('tr');for(const s of [m.month,String(m.rides),fmt(m.temperatureC,'°C',locale)+' ('+m.temperatureCount+')',
      fmt(m.windKmh,'km/u',locale)+' ('+m.windCount+')',m.wet+' / '+m.rainCount])row.append(make('td','',s));tb.append(row);}table.append(tb);box.append(table);
    const bands=(title,labels,values)=>{const group=make('section','vw-weather-bands'),max=Math.max(1,...values);group.append(make('h5','',title));
     values.forEach((v,i)=>{const row=make('div','vw-weather-band'),bar=make('span','vw-weather-band-bar');bar.style.width=100*v/max+'%';bar.setAttribute('aria-hidden','true');
      const track=make('span','vw-weather-band-track');track.append(bar);row.append(make('span','',labels[i]),track,make('strong','',String(v)));group.append(row);});box.append(group);};
    bands(tr('Temperatuur per GPS-punt','Temperature per GPS point'),['< 0 °C','0–<10 °C','10–<20 °C','20–<30 °C','≥ 30 °C'],result.temperatureBands);
    bands(tr('Wind per GPS-punt','Wind per GPS point'),['0–2 Bft','3–4 Bft','≥ 5 Bft'],result.windBands);
   }else box.append(make('p','aw-muted',tr('Geen opgeslagen modelweer voor deze selectie. Strava-detail en stationsmetingen staan hieronder.','No saved model weather for this selection. Strava detail and station observations appear below.')));
   }
   if(!modelAvailable&&!DETAIL_DATA_PAUSED)box.append(make('p','aw-muted',tr('Opgeslagen modelgegevens konden niet volledig worden geladen.','Saved model data could not be fully loaded.')));
   const selectedIds=new Set(selection.map(r=>r.id));
   const globalWeather=summarizeModelWeather(sessionPlaceWeatherRecords(owner).filter(r=>selectedIds.has(r.id)));
   if(globalWeather.rides){const section=make('section','vw-report-summary');
    section.append(make('h4','',tr('Wereldwijd modelweer per plaatscentrum','Worldwide model weather by city center')),
     make('p','aw-muted',tr('Tijdelijke Open-Meteo-schattingen uit deze sessie. Maanden zijn UTC.','Temporary Open-Meteo estimates from this session. Months use UTC.')));
    const table=make('table'),head=make('thead'),hr=make('tr'),tb=make('tbody');
    for(const s of [tr('Maand','Month'),tr('Ritten','Rides'),tr('Gem. temp.','Avg. temp.'),tr('Gem. wind','Avg. wind'),tr('Natte punten','Wet points')])hr.append(make('th','',s));
    head.append(hr);table.append(head);
    for(const m of globalWeather.months){const row=make('tr');for(const s of [m.month,String(m.rides),fmt(m.temperatureC,'°C',locale)+' ('+m.temperatureCount+')',
     fmt(m.windKmh,'km/u',locale)+' ('+m.windCount+')',m.wet+' / '+m.rainCount])row.append(make('td','',s));tb.append(row);}
    table.append(tb);section.append(table);box.append(section);
   }
   const stations=summarizeStationWeather(getStravaAutoResults?.(owner)||[],selection);
   if(stations.rides){const section=make('section','vw-report-summary');
    section.append(make('h4','',tr('Stationsmetingen per ritmaand','Station observations by ride month')),
     make('p','aw-muted',tr('Metingen van nabijgelegen stations. De meettijd kan afwijken van de rittijd. Natte punten tellen mee zonder overlappende neerslag op te tellen.','Nearby station observations. Observation times can differ from ride times. Wet points are counted without adding overlapping precipitation periods.')),
     make('p','',stations.rides+' '+tr('ritten met stationsgegevens','rides with station data')));
    const table=make('table'),head=make('thead'),hr=make('tr'),tb=make('tbody');
    for(const s of [tr('Maand','Month'),tr('Ritten','Rides'),tr('Gem. temp.','Avg. temp.'),tr('Gem. wind','Avg. wind'),tr('Natte punten','Wet points')])hr.append(make('th','',s));
    head.append(hr);table.append(head);
    for(const m of stations.months){const row=make('tr');for(const s of [m.month,String(m.rides),fmt(m.temperatureC,'°C',locale)+' ('+m.temperatureCount+')',
     fmt(m.windKmh,'km/u',locale)+' ('+m.windCount+')',m.wet+' / '+m.rainCount])row.append(make('td','',s));tb.append(row);}
    table.append(tb);section.append(table);box.append(section);
   }
   const temps=summarizeStravaTemperatures(getStravaAutoResults?.(owner)||[],selection);
   if(temps.rides){const section=make('section','vw-report-summary');
    section.append(make('h4','',tr('Strava-rittemperatuur per maand','Strava ride temperature by month')),
     make('p','aw-muted',tr('Gemiddelde temperatuur uit Strava-detail per rit. Deze waarde beschrijft de hele rit en is geen start-, midden- of eindmeting.','Average temperature from Strava detail per ride. This is a whole-ride value, not a start, middle or end observation.')));
    const table=make('table'),head=make('thead'),hr=make('tr'),tb=make('tbody');
    for(const s of [tr('Maand','Month'),tr('Ritten','Rides'),tr('Gem. temp.','Avg. temp.')])hr.append(make('th','',s));
    head.append(hr);table.append(head);
    for(const m of temps.months){const row=make('tr');for(const s of [m.month,String(m.rides),fmt(m.temperatureC,'°C',locale)])row.append(make('td','',s));tb.append(row);}
    table.append(tb);section.append(table);box.append(section);
   }
   overview.append(box);status.textContent='';
  }catch{if(current())status.textContent=tr('Het weeroverzicht kon niet worden geladen. Probeer opnieuw.','The weather summary could not be loaded. Try again.');}
  finally{if(current())summaryButton.disabled=!filtered.length;}
 }
 const onSync=event=>{if(event.detail?.uid!==owner||!valid())return;clearTimeout(syncTimer);
  syncTimer=setTimeout(()=>{if(!valid())return;if(select.value&&stamp!==detailStamp(select.value))choose();
   if(overview.childNodes.length)status.textContent=tr('Strava-synchronisatie bijgewerkt. Ververs het weeroverzicht voor de nieuwste waarden.','Strava sync updated. Refresh the weather summary for the latest values.');},1000);};
 globalThis.addEventListener?.('vride-strava-auto-results',onSync);
 search.oninput=fill;year.onchange=fill;select.onchange=choose;fill();
 return {destroy(){alive=false;clearTimeout(syncTimer);globalThis.removeEventListener?.('vride-strava-auto-results',onSync);ctl.abort();overviewCtl?.abort();report?.destroy();root.remove();}};
}
