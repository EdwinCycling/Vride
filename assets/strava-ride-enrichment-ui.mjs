import {matchedStravaCheckpoints} from './history-strava-geo-policy.mjs';
import {geoCountry,geoLabelText} from './history-reverse-geo-ui.mjs?v=2';
import {stravaCheckpointColumns} from './strava-enrichment-columns.mjs';

const el=(tag,cls='',value='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=='')n.textContent=value;return n;};
const kinds={start:['Start','Start'],midpoint:['Midden','Middle'],end:['Einde','Finish']};
const fields=[
 ['latitude','Breedtegraad','Latitude'],['longitude','Lengtegraad','Longitude'],
 ['geoPlace','Plaats','Place'],['geoCity','Gemeente / stad','Municipality / city'],
 ['geoCounty','Gebied / county','County / area'],['geoCountry','Land','Country'],['geoState','Regio','Region'],['geoSource','Plaatsbron','Place source'],
 ['weatherStationName','Weerstation','Weather station'],['weatherStationId','Station-ID','Station ID'],
 ['weatherObservedAt','Meettijd','Observation time'],['weatherHourUtc','Uur van meting (UTC)','Observation hour (UTC)'],['weatherStationDistanceKm','Afstand tot station (km)','Station distance (km)'],
 ['temperatureC','Temperatuur (°C)','Temperature (°C)'],['windSpeedKmh','Wind (km/u)','Wind (km/h)'],
 ['windFromDeg','Windrichting (°)','Wind direction (°)'],['precipitationMm','Neerslag (mm)','Precipitation (mm)'],
 ['precipitationPeriodMinutes','Neerslagperiode (min)','Precipitation period (min)'],
 ['windBft','Wind (Bft, berekend)','Wind (Bft, calculated)'],['windChillC','Gevoelstemperatuur (°C, berekend)','Wind chill (°C, calculated)'],
 ['orangeWindBft','Wind (Bft, OrangeStats-formule)','Wind (Bft, OrangeStats formula)'],['orangeWindChillC','Windchill (°C, OrangeStats-formule)','Wind chill (°C, OrangeStats formula)'],
 ['windGustKmh','Windstoot (km/u)','Wind gust (km/h)'],['pressureHpa','Luchtdruk (hPa)','Pressure (hPa)'],
 ['sunshineMinutes','Zonuren (min)','Sunshine (min)'],['weatherCode','Weercode','Weather code']
];

/** Resolve the selected owner's ride. Locations and derived columns stay in
 * memory and are discarded with the view. No manual GPS import is needed. */
export function mountStravaRidePlaces({host,ride,owner,getOwner,request,lookup,stationWeather,includeDetails=false,locale='nl'}){
 if(typeof request!=='function'||typeof lookup!=='function'||!['strava-api','strava-export'].includes(ride?.source)||
  ride.rideType!=='outdoor'||!/^strava-export-[1-9]\d{0,29}$/.test(ride.id))return ()=>{};
 const nl=locale.startsWith('nl'),tr=(a,b)=>nl?a:b,box=el('section','aw-panel aw-geo-panel aw-strava-enrichment');
 const output=el('div','aw-checkpoint-grid'),meta=el('div'),raw=el('div'),status=el('p','aw-muted');
 status.setAttribute('role','status');
 box.append(el('p','aw-checkpoint-kicker',tr('Strava · ritgegevens','Strava · ride data')),
  el('h3','',tr('Plaatsen & ritweer','Places & ride weather')),status,output,
  el('p','aw-muted',tr('Weer van nabijgelegen openbare stations. De dekking van KNMI en DWD is beperkt.',
   'Weather from nearby public stations. KNMI and DWD coverage is limited.')),meta,raw);host.append(box);
 const controller=new AbortController();let disposed=false,points=[],labels=[],observations=[],placesState='loading',weatherState='loading';
 const valid=()=>!disposed&&!controller.signal.aborted&&host.isConnected&&getOwner()===owner;
 const name=kind=>kinds[kind]?.[nl?0:1]||kind;
 const dateTime=value=>{try{return new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));}catch{return '—';}};
 const number=value=>Number.isFinite(value)?new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(value):'—';
 function drawRaw(){
  raw.replaceChildren();
  if(!labels.length&&!observations.length)return;
  const details=el('details','aw-env-info'),table=el('table','aw-table'),head=el('thead'),body=el('tbody'),header=el('tr');
  details.append(el('summary','',tr('Bekijk berekende en ruwe kolommen','View calculated and raw columns')),
   el('p','aw-muted',tr('Per meetpunt. Een streep betekent dat de bron geen waarde levert. Bft en gevoelstemperatuur worden lokaal berekend.',
    'Per checkpoint. A dash means the source provides no value. Beaufort and wind chill are calculated locally.')));
  header.append(el('th','',tr('Veld','Field')));
  for(const p of points)header.append(el('th','',name(p.kind)));
  head.append(header);table.append(head,body);
  const columns=points.map(p=>stravaCheckpointColumns(labels.find(l=>l.kind===p.kind),observations.find(o=>o.kind===p.kind),p));
  const mobile=el('div','aw-checkpoint-raw-mobile');
  function displayValue(key,c){
   const value=c[key];
   if(key==='geoCountry'&&value)return geoCountry(value,locale);
   if(key==='weatherObservedAt'&&value)return dateTime(value);
   if(key==='precipitationMm'&&c.precipitationTrace)return tr('Spoor','Trace');
   if(typeof value==='number'&&['latitude','longitude'].includes(key))return new Intl.NumberFormat(locale,{maximumFractionDigits:6}).format(value);
   return typeof value==='number'?number(value):value??'—';
  }
  for(const [key,nlName,enName] of fields){
   const row=el('tr');row.append(el('th','',nl?nlName:enName));
   const item=el('section','aw-checkpoint-raw-field'),list=el('dl');
   item.append(el('h5','',nl?nlName:enName),list);
   columns.forEach((c,i)=>{
    const value=displayValue(key,c);row.append(el('td','',value));
    const pair=el('div');pair.append(el('dt','',name(points[i].kind)),el('dd','',value));list.append(pair);
   });
   mobile.append(item);
   body.append(row);
  }
  const wrap=el('div','aw-table-wrap aw-checkpoint-raw-table');wrap.append(table);details.append(wrap,mobile,
   el('p','aw-muted',tr('OrangeStats gebruikt afgeronde temperatuur en windsnelheid voor de windformules. De standaard-Bft kan afwijken van de OrangeStats-tabel. Coördinaten en berekende kolommen zijn alleen in deze weergave beschikbaar.',
    'OrangeStats uses rounded temperature and wind speed in its formulas. Standard Beaufort may differ from the OrangeStats table. Coordinates and calculated columns are available only in this view.')));raw.append(details);
 }
 function drawMetadata(metadata){
  if(!metadata||typeof metadata!=='object')return;
  const values=[
   [tr('Fiets-ID','Gear ID'),metadata.gearId],
   [tr('Fiets','Gear'),metadata.gearName],
   [tr('Apparaat','Device'),metadata.deviceName],
   [tr('Gemiddelde temperatuur volgens Strava','Average temperature from Strava'),Number.isFinite(metadata.averageTemperatureC)?number(metadata.averageTemperatureC)+' °C':null],
   [tr('Laagste hoogte','Minimum elevation'),Number.isFinite(metadata.minimumElevationM)?number(metadata.minimumElevationM)+' m':null],
   [tr('Hoogste hoogte','Maximum elevation'),Number.isFinite(metadata.maximumElevationM)?number(metadata.maximumElevationM)+' m':null],
   [tr('Calorieën','Calories'),metadata.calories],
   [tr('Persoonlijke records','Personal records'),metadata.personalRecordCount],
   [tr('Prestaties','Achievements'),metadata.achievementCount],
   [tr('Kudos','Kudos'),metadata.kudosCount],
   [tr('Suffer score','Suffer score'),metadata.sufferScore],
   [tr('Aantal deelnemers','Athlete count'),metadata.athleteCount]
  ].filter(([,v])=>v!==null&&v!==undefined&&v!=='');
  if(!values.length)return;
  const section=el('details','aw-env-info'),list=el('dl','aw-geo-results');
  section.append(el('summary','',tr('Aanvullende Strava-velden','Additional Strava fields')));
  for(const [label,value] of values){const row=el('div','aw-geo-row');row.append(el('dt','',label),el('dd','',value));list.append(row);}
  section.append(list);meta.append(section);
 }
 function drawCards(){
  output.replaceChildren();
  for(const p of points){
   const card=el('article','aw-checkpoint-card'),label=labels.find(l=>l.kind===p.kind);
   const o=observations.find(c=>c.kind===p.kind),obs=o?.observation,s=o?.station;
   card.append(el('h4','',name(p.kind)),el('p','aw-checkpoint-time',dateTime(p.at)),
    el('p','aw-checkpoint-place',label?geoLabelText(label,locale):placesState==='loading'?
     tr('Plaats wordt bepaald…','Finding place…'):tr('Plaats niet beschikbaar','Place unavailable')));
   if(obs&&s){
    const metrics=el('dl','aw-checkpoint-metrics');
    const values=[
     [tr('Temperatuur','Temperature'),Number.isFinite(obs.temperatureC)?number(obs.temperatureC)+' °C':'—'],
     [tr('Wind','Wind'),Number.isFinite(obs.windSpeedMps)?number(obs.windSpeedMps*3.6)+' km/u':'—'],
     [tr('Neerslag','Precipitation'),obs.precipitation?.trace?tr('Spoor','Trace'):
      Number.isFinite(obs.precipitation?.amountMm)?number(obs.precipitation.amountMm)+' mm':'—']
    ];
    for(const [label,value] of values){const row=el('div');row.append(el('dt','',label),el('dd','',value));metrics.append(row);}
    const source=el('p','aw-checkpoint-source',s.name+' · '+tr('afstand ','distance ')+number(s.distanceKm)+' km · '+
     tr('meting ','observed ')+dateTime(obs.observedAt)+' · ');
    if(o.attribution?.url){const link=el('a','',s.provider);link.href=o.attribution.url;link.target='_blank';link.rel='noopener noreferrer';source.append(link);}
    card.append(metrics,source);
   }else card.append(el('p','aw-checkpoint-source',weatherState==='loading'?tr('Weer wordt opgehaald…','Loading weather…'):
    tr('Geen passende stationsmeting beschikbaar.','No matching station observation available.')));
   output.append(card);
  }
 }
 status.textContent=tr('Strava-locaties ophalen…','Loading Strava locations…');
 void (async()=>{
  try{
   const response=await request(ride.id.slice(14),owner,controller.signal,includeDetails);
   if(!valid())return;
   if(!response?.ok)throw Object.assign(Error('Strava unavailable'),{status:response?.status});
   const metadata=response.data?.activity?.stravaDetailMetadata;
   points=matchedStravaCheckpoints(ride,response.data).filter(p=>Number.isSafeInteger(p.at));
   drawMetadata(metadata);
   if(!points.length){status.textContent=tr('Strava heeft voor deze rit geen bruikbare locaties teruggegeven.','Strava returned no usable locations for this ride.');return;}
   status.textContent=tr('Plaatsen en stationsmetingen bepalen…','Finding places and station observations…');
   drawCards();
   await Promise.all([
    Promise.resolve().then(()=>lookup(owner,points)).then(value=>{
     if(!valid())return;labels=Array.isArray(value)?value:[];placesState='done';drawCards();drawRaw();
    },()=>{if(valid()){placesState='error';drawCards();}}),
    Promise.resolve().then(()=>stationWeather?.request(points,{signal:controller.signal})).then(value=>{
     if(!valid())return;observations=Array.isArray(value?.checkpoints)?value.checkpoints:[];weatherState='done';drawCards();drawRaw();
    },()=>{if(valid()){weatherState='error';drawCards();}})
   ]);
   if(!valid())return;
   status.textContent=tr('Gegevens voor deze rit','Data for this ride');drawRaw();
  }catch(error){if(valid())status.textContent=error?.message?.includes('Netlify functions required')?tr('Strava-details vereisen Netlify Functions. Start lokaal met Netlify Dev.','Strava details require Netlify Functions. Start locally with Netlify Dev.'):
   error?.message?.includes('permission declined')?tr('Ritdetails zijn niet toegestaan. Beheer toestemming via Data & privacy.','Ride details were not allowed. Manage permission in Data & privacy.'):
   error?.status===429?tr('Strava-limiet bereikt. Open de rit later opnieuw.','Strava limit reached. Open the ride again later.'):tr('Locaties niet beschikbaar. Controleer de Strava-koppeling.','Locations unavailable. Check the Strava connection.');}
 })();
 return ()=>{disposed=true;controller.abort();points=[];labels=[];observations=[];box.remove();};
}

export function mountStravaPlacesOverview({host,rows,owner,getOwner,request,lookup,stationWeather,locale='nl',weather=false}){
 const nl=locale.startsWith('nl'),tr=(a,b)=>nl?a:b;
 const box=el('section','aw-panel aw-geo-panel');
 box.append(el('h3','',weather?tr('Ritweer & plaatsen','Ride weather & places'):tr('Geografie & plaatsen','Geography & places')),
  el('p','aw-muted',tr('Kies een Strava-buitenrit. Beschikbare plaatsen en stationsmetingen worden automatisch getoond.',
   'Choose a Strava outdoor ride. Available places and station observations load automatically.')));
 const list=rows.filter(r=>r.type==='outdoor'&&['strava-api','strava-export'].includes(r.source)&&/^strava-export-[1-9]\d{0,29}$/.test(r.id))
  .slice().sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt))||a.id.localeCompare(b.id));
 const search=el('input');search.type='search';search.placeholder=tr('Zoek rit of datum…','Search ride or date…');
 search.setAttribute('aria-label',search.placeholder);
 const select=el('select');select.setAttribute('aria-label',tr('Strava-rit','Strava ride'));
 const details=el('div');let selected='',cleanup=()=>{};
 function options(){
  const query=search.value.trim().toLocaleLowerCase(locale),matches=list.filter(r=>(r.routeName+' '+r.day).toLocaleLowerCase(locale).includes(query));
  const option=(id,label)=>{const o=el('option','',label);o.value=id;return o;};
  select.replaceChildren(option('',tr('Kies een rit','Choose a ride')),...matches.map(r=>option(r.id,(r.day||'')+' · '+(r.routeName||r.id))));
  select.value=matches.some(r=>r.id===selected)?selected:'';
  if(!select.value&&selected){selected='';cleanup();details.replaceChildren();}
  select.disabled=!matches.length||typeof request!=='function';
 }
 function show(){
  cleanup();details.replaceChildren();selected=select.value;
  const r=list.find(r=>r.id===selected);if(!r)return;
  cleanup=mountStravaRidePlaces({host:details,ride:{...r,rideType:r.type,stravaActivityId:r.id.slice(14)},owner,getOwner,request,lookup,stationWeather,locale});
 }
 search.oninput=options;select.onchange=show;box.append(search,select,details);host.append(box);options();
 if(list.length&&typeof request==='function'&&owner){selected=list[0].id;select.value=selected;show();}
 else box.append(el('p','aw-empty',tr('Geen gekoppelde Strava-buitenritten beschikbaar voor deze selectie.','No connected Strava outdoor rides are available in this selection.')));
 return ()=>{cleanup();box.remove();};
}

/** Keep previously enabled background jobs manageable after moving to the
 * automatic per-ride view. Never enable the old external-weather job here. */
export function mountPreviousWeatherTask({host,owner,getOwner,request,locale='nl'}){
 if(!owner||typeof request!=='function')return ()=>{};
 const nl=locale.startsWith('nl'),tr=(a,b)=>nl?a:b;
 const box=el('details','aw-env-info'),summary=el('summary','',tr('Eerdere achtergrondtaak voor weer','Previous weather background task'));
 const status=el('p','aw-muted'),actions=el('div','aw-geo-controls');status.setAttribute('role','status');
 box.hidden=true;box.append(summary,el('p','aw-muted',tr(
  'Deze eerdere taak kan opgeslagen originele GPS gebruiken en afgeronde regio’s en datums naar Open-Meteo sturen. Je kunt de taak pauzeren of eerder opgeslagen verrijking wissen.',
  'This earlier task may use stored original GPS and send rounded regions and dates to Open-Meteo. You can pause it or erase previously stored enrichment.')),status,actions);
 host.append(box);const controller=new AbortController();let disposed=false,busy=false;
 const valid=()=>!disposed&&host.isConnected&&getOwner()===owner;
 const button=(label,action)=>{const b=el('button','aw-button aw-secondary',label);b.type='button';b.onclick=action;return b;};
 function show(state){
  const previous=state?.enabled||state?.lastRunAt||['paused','purging'].includes(state?.phase);
  box.hidden=!previous;if(!previous)return;
  status.textContent=state.phase==='purging'?tr('Opgeslagen gegevens worden gewist.','Stored data is being erased.'):
   state.enabled?tr('De eerdere taak is actief.','The previous task is active.'):tr('De eerdere taak is gepauzeerd of gestopt.','The previous task is paused or stopped.');
  actions.replaceChildren();if(state.phase==='purging')return;
  if(state.enabled)actions.append(button(tr('Pauzeer taak','Pause task'),()=>void command('pause')));
  actions.append(button(tr('Wis eerdere verrijking','Erase previous enrichment'),()=>{
   if(window.confirm(tr('De eerdere opgeslagen plaats- en weergegevens voor dit account wissen en de taak stoppen?','Erase previous stored place and weather data for this account and stop the task?')))void command('erase');
  }));
 }
 async function command(action){
  if(!valid()||busy)return;busy=true;for(const b of actions.querySelectorAll('button'))b.disabled=true;
  try{const state=await request('',{action},controller.signal);if(valid())show(state);}
  catch{if(valid())status.textContent=tr('De taak kon niet worden aangepast. Probeer opnieuw.','The task could not be changed. Try again.');}
  finally{busy=false;if(valid())for(const b of actions.querySelectorAll('button'))b.disabled=false;}
 }
 void request('',null,controller.signal).then(state=>{if(valid())show(state);},()=>{});
 return ()=>{disposed=true;controller.abort();box.remove();};
}

export function mountPreviousGeoTask({host,owner,getOwner,manager,locale='nl'}){
 if(!owner||!manager?.auto(owner))return ()=>{};
 const nl=locale.startsWith('nl'),box=el('details','aw-env-info'),status=el('p','aw-muted');
 box.append(el('summary','',nl?'Eerdere lokale plaatsberekening':'Previous local place calculation'),
  el('p','aw-muted',nl?'Een eerder ingeschakelde taak berekent plaatsen voor opgeslagen originele GPS-ritten.':'A previously enabled task calculates places for stored original GPS rides.'));
 const pause=el('button','aw-button aw-secondary',nl?'Zet automatische taak uit':'Disable automatic task');pause.type='button';
 pause.onclick=()=>{if(getOwner()!==owner)return;try{manager.setAuto(owner,false);manager.stop();pause.disabled=true;
  status.textContent=nl?'De automatische taak is uitgeschakeld.':'The automatic task is disabled.';
 }catch{status.textContent=nl?'De instelling kon niet worden aangepast.':'The setting could not be changed.';}};
 status.setAttribute('role','status');box.append(pause,status);host.append(box);return ()=>box.remove();
}
