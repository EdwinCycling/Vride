import {parseOrangeStatsCSV} from './orangestats-environment-import.mjs';
const ID=/^strava-export-[1-9]\d{0,29}$/;
const el=(tag,cls='',value='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=='')n.textContent=value;return n;};
const button=(label,fn)=>{const b=el('button','aw-button aw-secondary',label);b.type='button';b.onclick=fn;return b;};
const fields=[['Place','Plaats'],['Municipality','Gemeente'],['Region','Regio'],['CountryCode','Landcode'],['PlaceSource','Plaatsbron'],['PlaceDistanceKm','Afstand tot plaats (km)'],
 ['TemperatureC','Temperatuur (°C)'],['FeelsLikeC','Gevoelstemperatuur (°C)'],['HumidityPct','Luchtvochtigheid (%)'],
 ['WindSpeedMps','Wind (m/s)'],['WindFromDeg','Windrichting (°)'],['GustMps','Windstoten (m/s)'],
 ['PrecipitationMm','Neerslag vorige uur (mm)'],['PrecipitationHourEnd','Einde neerslaguur (UTC)'],['WeatherCode','WMO-weercode']];
const kinds=['start','midpoint','end'];
const legacyLabels={legacyStationId:'Station-ID',legacyStationName:'Weerstation',legacyHour:'Uur',
 legacyTemperatureC:'Temperatuur (°C)',legacyWindSpeedKmh:'Wind (km/h)',legacyWindFromDeg:'Windrichting (°)',
 legacyWindGustKmh:'Windstoten (km/h)',legacyPrecipitationMm:'Neerslag (mm)',legacyPressureHpa:'Luchtdruk (hPa)',
 legacyConditionCode:'Weercode (OrangeStats)',legacyWindBft:'Wind (Bft)',legacyWindChillC:'Windchill (°C)',
 legacySunshineMinutes:'Zon (min)',legacyPlace:'Plaats',legacyCity:'Stad',legacyCounty:'Provincie/gebied',
 legacyCountry:'Land',legacyState:'Regio'};

function renderLegacy(host,raw,nl){
 const box=el('details','aw-env-raw'),title=el('summary','',nl?'OrangeStats · historische invoer':'OrangeStats · historical input');
 box.append(title,el('p','aw-muted',nl?'Overgenomen uit je bestand. Meetmoment en herkomst zijn niet onafhankelijk geverifieerd.':
  'Imported from your file. Sample time and provenance have not been independently verified.'));
 const dl=el('dl','aw-env-legacy');for(const [k,v] of Object.entries(raw)){dl.append(el('dt','',nl?legacyLabels[k]||k:k.replace(/([a-z])([A-Z])/g,'$1 $2')),el('dd','',String(v)));}
 box.append(dl,el('pre','',JSON.stringify(raw,null,2)));host.append(box);
}

/** Show the actual stored flat columns, including source and time, for a ride. */
export function renderEnvironmentColumns(host,record,locale='nl'){
 const nl=locale.startsWith('nl'),tr=(a,b)=>nl?a:b;
 if(!record?.raw)return;
 const box=el('div','aw-env-columns'),table=el('table'),head=el('thead'),hr=el('tr');
 hr.append(el('th','',tr('Kolom','Column')),...[tr('Start','Start'),tr('Midden','Middle'),tr('Einde','End')].map(x=>el('th','',x)));head.append(hr);table.append(head);
 const body=el('tbody');const fmt=v=>v==null?'—':typeof v==='number'?new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(v):String(v);
 for(const [key,label] of [['At',tr('Meetmoment (UTC)','Sample time (UTC)')],...fields.map(([k,l])=>[k,nl?l:k.replace(/([a-z])([A-Z])/g,'$1 $2')])]){
  const row=el('tr');row.append(el('th','',label),...kinds.map(k=>el('td','',fmt(record.raw[k+key]))));body.append(row);
 }
 table.append(body);box.append(table);host.append(box);
 const source=el('p','aw-muted',tr('Weer: Open-Meteo ERA5, modelschatting per uur. Plaatsen: BAG / GeoNames en Natural Earth.','Weather: Open-Meteo ERA5 hourly model estimate. Places: BAG / GeoNames and Natural Earth.'));
 const link=el('a','', ' Open-Meteo');link.href='https://open-meteo.com/en/docs/historical-weather-api';link.target='_blank';link.rel='noopener noreferrer';source.append(link);host.append(source);
 const raw=el('details','aw-env-raw');raw.append(el('summary','',tr('Opgeslagen kolommen','Stored columns')),el('pre','',JSON.stringify(record.raw,null,2)));host.append(raw);
}

export function mountRideEnvironmentPage({host,rows,owner,getOwner,request,locale='nl',openRide}){
 const nl=locale.startsWith('nl'),tr=(a,b)=>nl?a:b;
 const list=rows.filter(r=>r.type==='outdoor'&&ID.test(r.id)&&['strava-export','strava-api'].includes(r.source))
  .slice().sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt))||a.id.localeCompare(b.id));
 const root=el('section','aw-panel aw-environment'),head=el('div','aw-panel-head'),status=el('p','aw-muted'),actions=el('div','aw-geo-controls');
 head.append(el('h3','',tr('Ritweer & plaatsen','Ride weather & places')),
  el('p','',tr('Plaatsen en historisch weer worden automatisch aan je eigen oorspronkelijke GPS-ritten gekoppeld.','Places and historical weather are automatically added to your own original GPS rides.')));
 const disclosure=el('p','aw-muted',tr('Automatisch bijwerken controleert alle eigen Strava-buitenritten. Open-Meteo levert modelschattingen. Voor de opvraag worden afgeronde regio’s en datums verstuurd. De gratis dienst is voor niet-commercieel gebruik. Je kunt de taak pauzeren of de resultaten wissen.',
  'Automatic updates scan all your Strava outdoor rides. Open-Meteo provides model estimates. Rounded regions and dates are sent for requests. The free service is for non-commercial use. You can pause the task or erase results.'));
 const info=el('details','aw-env-info'),summary=el('summary','',tr('Bronnen en werking','Sources and how it works'));
 info.append(summary,el('p','aw-muted',tr('De geplande taak gebruikt echte GPS-punten bij start, het tijdsmidden en einde. Plaatsen worden lokaal op de server bepaald met BAG, GeoNames en Natural Earth. Weerwaarden zijn uurmodellen, geen metingen op de fiets. Neerslag hoort bij het voorafgaande modeluur.',
  'The scheduled task uses recorded GPS samples at the start, time midpoint and end. Places are resolved on the server using BAG, GeoNames and Natural Earth. Weather is an hourly model estimate. Precipitation covers the preceding model hour.')),
  el('p','aw-muted',tr('Voor ritten zonder oorspronkelijk GPS-bestand is geen werkelijk middenpunt bekend. Koppel bestanden via Ontdekken → GPS-archief beheren.','Rides without original GPS files have no known actual midpoint. Link files through Explore → Manage GPS archive.')));
 status.setAttribute('role','status');const tableHost=el('div','aw-env-list'),pager=el('div','aw-pagination');
 const legacyBox=el('details','aw-env-info'),file=el('input'),preview=el('p','aw-muted'),importButton=button(tr('Importeer selectie','Import selection'),importSelected);
 legacyBox.append(el('summary','',tr('Bestaande OrangeStats-gegevens importeren','Import existing OrangeStats data')),
  el('p','aw-muted',tr('Exporteer het tabblad RawData als CSV. Alleen de Strava-ID en geselecteerde weer- en plaatskolommen worden verwerkt. Coördinaten worden overgeslagen. Bestaande OrangeStats-invoer voor dezelfde rit wordt bijgewerkt.',
   'Export the RawData tab as CSV. Only the Strava ID and selected weather and place columns are processed. Coordinates are skipped. Existing OrangeStats input for the same ride is updated.')));
 file.type='file';file.accept='.csv,.tsv,text/csv,text/tab-separated-values';file.setAttribute('aria-label',tr('Kies OrangeStats CSV','Select OrangeStats CSV'));
 importButton.disabled=true;preview.setAttribute('role','status');legacyBox.append(file,preview,importButton);
 root.append(head,disclosure,actions,status,info,legacyBox,tableHost,pager);host.append(root);
 let active=true,page=0,state=null,serial=0,controller=new AbortController(),timer=null,busy=false;
 let selected=[],fileSerial=0;
 const valid=()=>active&&!!owner&&getOwner()===owner;
 const call=async(path='',body=null)=>{if(!valid())throw Error('owner-unavailable');if(typeof request!=='function')throw Error('request-disabled');
  const data=await request(path,body,controller.signal);if(!valid())throw Error('Account changed');return data;};
 const setStatus=(s)=>{state=s;const c=s.counts||{},count=n=>new Intl.NumberFormat(locale).format(n||0);
  const phase={off:tr('Staat uit.','Off.'),paused:tr('Gepauzeerd.','Paused.'),queued:tr('In wachtrij.','Queued.'),running:tr('Bezig.','Running.'),waiting:tr('Wacht op de volgende poging.','Waiting to retry.'),complete:tr('Controle afgerond.','Scan complete.'),purging:tr('Resultaten worden gewist.','Erasing results.')};
  status.textContent=(s.localPreview?tr('Lokale testmodus. Resultaten blijven op dit apparaat en de taak loopt zolang de app open is. ','Local preview. Results stay on this device and the task runs while the app is open. '):'')+
   (s.backgroundPaused&&s.phase!=='purging'?tr('Automatische verrijking tijdelijk gepauzeerd.','Automatic enrichment temporarily paused.'):(phase[s.phase]||tr('Status onbekend.','Unknown status.')))+' '+count(c.checked)+' '+tr('ritten gecontroleerd','rides checked')+' · '+count(c.withGps)+' '+tr('met originele GPS','with original GPS')+' · '+count((c.ready||0)+(c.partial||0))+' '+tr('met weerdata','with weather data')+'.';
  actions.replaceChildren();if(s.phase==='purging')return;
  if(s.enabled){actions.append(button(tr('Pauzeren','Pause'),()=>command('pause')));if(!s.backgroundPaused)actions.append(button(tr('Opnieuw controleren','Scan again'),()=>command('refresh')));}
  else if(!s.backgroundPaused)actions.append(button(tr('Automatisch bijwerken','Update automatically'),()=>command('enable')));
  actions.append(button(tr('Wis opgeslagen verrijking','Erase saved enrichment'),()=>{
   if(window.confirm(tr('Alle opgeslagen plaats- en weerresultaten inclusief OrangeStats-import voor je account wissen en de taak stoppen?','Erase all stored place and weather results, including OrangeStats imports, for your account and stop the task?')))void command('erase');}));
 };
 async function command(action){if(busy)return;busy=true;for(const b of actions.querySelectorAll('button'))b.disabled=true;
  try{const s=await call('',{action,...(action==='enable'?{usage:'non-commercial'}:{})});if(valid()){setStatus(s);await draw();}}
  catch{if(valid())status.textContent=tr('De taak kon niet worden aangepast. Probeer opnieuw.','The task could not be changed. Try again.');}
  finally{busy=false;if(valid())for(const b of actions.querySelectorAll('button'))b.disabled=false;}
 }
 file.onchange=async()=>{const token=++fileSerial;selected=[];importButton.disabled=true;preview.textContent='';
  const f=file.files?.[0];if(!f)return;
  if(f.size>20*1024*1024){preview.textContent=tr('Bestand is te groot (maximaal 20 MB).','File is too large (maximum 20 MB).');return;}
  try{const parsed=parseOrangeStatsCSV(await f.text());if(!valid()||token!==fileSerial)return;selected=parsed.records;
   preview.textContent=selected.length+' '+tr('records klaar voor import','records ready to import')+' · '+parsed.skipped+' '+tr('overgeslagen','skipped')+'.';
   importButton.disabled=!selected.length||busy;
  }catch{if(valid()&&token===fileSerial)preview.textContent=tr('CSV kon niet worden gelezen. Kies een RawData-export met de kop Strava ID.','Could not read the CSV. Select a RawData export with a Strava ID header.');}
 };
 async function importSelected(){if(busy||!selected.length||!valid())return;busy=true;file.disabled=true;importButton.disabled=true;
  let imported=0,skipped=0;try{
   for(let i=0;i<selected.length;i+=25){const result=await call('',{action:'import-legacy',rows:selected.slice(i,i+25)});
    imported+=result.imported;skipped+=result.skipped;preview.textContent=imported+' '+tr('geïmporteerd','imported')+' · '+skipped+' '+tr('overgeslagen','skipped')+'.';}
   selected=[];file.value='';await draw();
  }catch{if(valid())preview.textContent=tr('Import onderbroken. Reeds verwerkt','Import interrupted. Already processed')+' '+imported+'. '+tr('Probeer opnieuw om verder te gaan.','Retry to continue.');}
  finally{busy=false;if(valid()){file.disabled=false;importButton.disabled=!selected.length;}}
 }
 const metric=(v,suffix)=>typeof v==='number'&&Number.isFinite(v)?new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(v)+suffix:'—';
 async function draw(){const token=++serial,pages=Math.max(1,Math.ceil(list.length/25));page=Math.max(0,Math.min(pages-1,page));
  tableHost.replaceChildren(el('p','aw-muted',tr('Resultaten laden…','Loading results…')));pager.replaceChildren();
  const slice=list.slice(page*25,(page+1)*25);if(!slice.length){tableHost.replaceChildren(el('p','aw-empty',tr('Geen Strava-buitenritten in deze selectie.','No Strava outdoor rides in this selection.')));return;}
  try{const data=await call('',{action:'lookup',ids:slice.map(r=>r.id)});if(!valid()||token!==serial)return;
   const byId=new Map((data.rides||[]).map(r=>[r.id,r]));tableHost.replaceChildren();
   for(const ride of slice){const r=byId.get(ride.id)||{},raw=r.raw,details=el('details','aw-env-ride'),line=el('summary');
    const place=raw?.midpointPlace||tr('Plaats onbekend','Place unknown'),temp=metric(raw?.midpointTemperatureC,' °C'),
     label=raw?`${place} · ${temp}`:r.legacy?(`OrangeStats · ${r.legacy.legacyCity||r.legacy.legacyPlace||metric(r.legacy.legacyTemperatureC,' °C')}`):
      ({['no-gps']:tr('Geen originele GPS','No original GPS'),['invalid-source']:tr('GPS-middenpunt niet te verifiëren','GPS midpoint could not be verified'),
       queued:state?.enabled?tr('Wacht op verwerking','Awaiting processing'):tr('Nog niet gecontroleerd','Not checked yet')}[r.status]||tr('Niet beschikbaar','Unavailable'));
    line.append(el('strong','',ride.routeName||tr('Rit','Ride')),el('span','aw-muted',`${ride.day} · ${label}`));details.append(line);
    if(raw)renderEnvironmentColumns(details,r,locale);else if(!r.legacy)details.append(el('p','aw-muted',tr('Er zijn geen opgeslagen weer- of plaatskolommen voor deze rit.','No saved place or weather columns for this ride.')));
    if(r.legacy)renderLegacy(details,r.legacy,nl);
    if(openRide)details.append(button(tr('Open ritdetails','Open ride details'),()=>openRide(ride.id)));
    tableHost.append(details);
   }
  }catch{if(valid()&&token===serial)tableHost.replaceChildren(el('p','aw-muted',tr('Resultaten niet beschikbaar.','Results unavailable.')),button(tr('Opnieuw proberen','Retry'),draw));}
  if(pages>1&&valid()&&token===serial){const prev=button('‹ '+tr('Vorige','Previous'),()=>{page--;void draw();}),next=button(tr('Volgende','Next')+' ›',()=>{page++;void draw();});prev.disabled=page===0;next.disabled=page===pages-1;pager.append(prev,el('span','',`${page+1} / ${pages}`),next);}
 }
 async function poll(){try{const s=await call();if(!valid())return;const changed=state&&s.lastRunAt!==state.lastRunAt;setStatus(s);if(changed)await draw();}
  catch(error){if(valid()){status.textContent=error?.message==='request-disabled'?tr('De achtergrondservice is uitgeschakeld in deze testmodus.','The background service is disabled in this test mode.'):
   tr('De achtergrondservice is hier niet bereikbaar. Controleer de Netlify-verbinding.','Background service is unavailable here. Check the Netlify connection.');actions.replaceChildren(button(tr('Opnieuw proberen','Retry'),poll));}}}
 void (async()=>{await poll();if(valid())await draw();})();timer=setInterval(()=>{if(valid()&&!busy)void poll();},60000);
 return {destroy(){active=false;controller.abort();clearInterval(timer);root.remove();}};
}

export function mountRideEnvironmentSummary({host,id,owner,getOwner,request,locale='nl'}){
 const controller=new AbortController();let alive=true;const nl=locale.startsWith('nl');
 if(ID.test(id)&&owner&&typeof request==='function')void (async()=>{
  try{const data=await request('?id='+encodeURIComponent(id),null,controller.signal);if(!alive||getOwner()!==owner||(!data?.ride?.raw&&!data?.ride?.legacy)||!host.isConnected)return;
   const box=el('section','aw-panel aw-environment');box.append(el('h3','',nl?'Ritweer & plaatsen':'Ride weather & places'));
   if(data.ride.raw)renderEnvironmentColumns(box,data.ride,locale);if(data.ride.legacy)renderLegacy(box,data.ride.legacy,nl);host.append(box);
  }catch{}
 })();
 return ()=>{alive=false;controller.abort();};
}
