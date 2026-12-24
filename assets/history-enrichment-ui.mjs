import {geoLabelText} from './history-reverse-geo-ui.mjs?v=1';
import {normalizeThreeCheckpoints} from './history-enrichment-policy.mjs';
import {selectStationWeatherForRide,summarizeThreeStationSamples} from './history-station-weather.mjs';
import {estimateOptionalEra5At,planOptionalEra5Fallback,normalizeEra5ArchiveHourly} from './history-weather-era5-fallback.mjs';
export const HISTORY_WEATHER_PAGE=Object.freeze({id:'ride-weather',label:'Ride weather & places'});
/** Called only after the user explicitly opts in for this ride. No coordinates are stored. */
export async function loadOptionalWeatherModel(ride,stationResult,approval,now=new Date(),fetcher=fetch){
 const entries=await Promise.all(ride.checkpoints.map(async(point,i)=>{
  if(stationResult.checkpoints[i]?.status!=='missing')return null;
  const plan=planOptionalEra5Fallback({rideKind:'outdoor',checkpoint:point,missingStationResult:true,approval,asOf:now.toISOString()});
  if(plan.status!=='planned')return null;
  try{
   const response=await fetcher(plan.requestUrl,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});
   if(!response.ok)return null;
   return [point.kind,normalizeEra5ArchiveHourly(await response.json())];
  }catch{return null;}
 }));
 return Object.fromEntries(entries.filter(Boolean));
}
/** Pure enrichment of one owner-supplied outdoor ride. No provider request, raw coordinate output, or persistence. */
export function enrichHistoricalRide({ride,publicData,approval}){
 if(approval?.localLocationUse!==true||approval.stationArchiveLookup!==true)throw Error('Explicit local-location and station-archive approval required.');
 normalizeThreeCheckpoints(ride,approval);
 const fixed=selectStationWeatherForRide({ride,stations:publicData.stations,stationCatalog:publicData.stationCatalog,observations:publicData.observations,observationStore:publicData.observationStore,approval,rules:publicData.rules});
 const global=publicData.globalWeather&&approval.globalStationRequests===true?selectStationWeatherForRide({ride,stations:publicData.globalWeather.stations,observations:publicData.globalWeather.observations,approval,rules:{preferNearestStation:true}}):null;
 const checkpoints=fixed.checkpoints.map((c,i)=>c.status==='missing'&&global?.checkpoints[i]?.status!=='missing'&&global?.checkpoints[i]?global.checkpoints[i]:c);
 const station={...fixed,checkpoints,sampleSummary:summarizeThreeStationSamples(checkpoints)};
 return {kind:'historical-ride-enrichment',synthetic:publicData.synthetic!==false,globalUnavailable:publicData.globalWeatherUnavailable===true,midpointDefinition:station.midpointDefinition,checkpoints:station.checkpoints.map((c,i)=>{
  const point=ride.checkpoints[i];const place=publicData.geoIndex?.lookup(point,approval)||null;const bagPlace=publicData.bagPlaceIndex?.lookup(point,approval)||null;
  // Model-only source, never overwrite a measured station or mix into sampled means.
  const fallback=c.status==='missing'&&approval.optionalModelFallback===true&&approval.externalCoarseWeatherCoordinates===true&&approval.nonCommercialWeatherApiUse===true&&publicData.modelArchiveByKind?.[c.kind]?estimateOptionalEra5At(publicData.modelArchiveByKind[c.kind],c.requestedAt):null;
  return {...c,place,bagPlace,reverseGeo:publicData.reversePlaces?.find(x=>x.kind===c.kind)??null,modelEstimate:fallback&&fallback.status!=='missing'?fallback:null};
 }),summary:station.sampleSummary,audit:station.qualityAudit};
}
const el=(tag,cls='',text=null)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==null)a.textContent=String(text);return a;};
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const DIRECTIONS=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const PROVENANCE={'user-original-file':'Recorded original file','user-confirmed-manual-coarse':'Confirmed coarse location'};
const MID={'elapsed-time-route-sample':'Recorded sample nearest midpoint in elapsed time','moving-time-route-sample':'Recorded sample nearest midpoint in moving time','distance-route-sample':'Recorded sample nearest halfway distance','user-selected-actual-sample':'User-selected actual route sample'};
export function mountHistoryEnrichment({container,getOwner,getCandidates,readCheckpoints,getPublicData,display,allowModelFallback=false,allowGlobalStations=false,t=x=>x}){
 let generation=0,owner=null;const tr=x=>t(x)||x;const n=(x,d=1)=>finite(x)?display().number(x,d):'—';const date=value=>value?new Date(value).toLocaleString(display().locale||undefined,{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'})+' UTC':'—';
 function card(title,desc){const a=el('section','hw-card');a.append(el('h3','',tr(title)),el('p','hw-description',tr(desc)));return a;}
 function metric(label,value,sub=''){const a=el('div','hw-metric');a.append(el('span','',tr(label)),el('strong','',value),el('small','',sub));return a;}
 function wind(speed,deg,state){if(!finite(speed))return '—';const dir=state==='calm'||speed===0?tr('Calm'):state==='variable'?tr('Variable'):finite(deg)?`${tr(DIRECTIONS[Math.round(deg/22.5)%16])} ${n(deg,0)}°`:tr('Direction unknown');return `${n(speed*3.6)} km/h · ${dir}`;}
 function renderData(data,target){target.replaceChildren();if(data.globalUnavailable)target.append(el('p','hw-warning',tr('The worldwide station catalogue could not be loaded. Try again later.')));if(data.synthetic)target.append(el('p','hw-warning',tr('Synthetic demonstration — not real historical weather.')));target.append(el('p','hw-description',`${tr('Middle checkpoint')}: ${tr(MID[data.midpointDefinition]||data.midpointDefinition)}. ${tr('All times UTC; station measurements are nearby, not on-bike readings.')}`));const grid=el('div','hw-grid');for(const c of data.checkpoints){const title={start:'Start',midpoint:'Middle',end:'Finish'}[c.kind],status=c.status==='observed'?'Measured station':c.status==='partial'?'Partially measured':c.modelEstimate?'Model estimate only':'No qualifying station';const a=card(title,date(c.requestedAt));a.append(el('span','hw-badge '+(c.observation?'measured':c.modelEstimate?'estimate':'missing'),tr(status)));a.append(el('p','hw-description',tr(PROVENANCE[c.locationSource]||'Location provenance unavailable')));if(c.place){const p=c.place.nearestPlace,country=c.place.country;const line=p?`${p.name} (${n(p.distanceKm,0)} km ${tr('from nearest place')})`:'—';a.append(el('p','hw-place',`${tr('Approximate place')}: ${line}${country?' · '+country.name:''}`));if(!country&&c.place.countryCandidateFromPlace)a.append(el('small','hw-description',`${tr('Nearest place country, not confirmed')}: ${c.place.countryCandidateFromPlace.name}`));if(c.place.countryStatus==='border-uncertain')a.append(el('p','hw-warning',tr('Country border uncertain.')));a.append(el('small','hw-description',`GeoNames · CC BY 4.0 · ${c.place.metadata.snapshotDate}`));}
 if(c.reverseGeo){a.append(el('p','hw-place',geoLabelText(c.reverseGeo,display().locale||'nl')),el('small','hw-description',c.reverseGeo.place?.source==='BAG'?'BAG / Kadaster / PDOK':'GeoNames · CC BY 4.0 · Natural Earth'));}else if(c.bagPlace?.status==='matched'){const b=c.bagPlace;a.append(el('p','hw-place',`${tr('BAG residential place')}: ${b.name}`),el('small','hw-description',`${tr('Municipality')}: ${b.municipality} · ${b.province} · ${tr('Netherlands')}`));const link=el('a','hw-link',`BAG / Kadaster / PDOK · Public Domain Mark 1.0 · ${b.snapshotDate}`);link.href=b.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';a.append(link);}else if(c.bagPlace?.status==='boundary-uncertain')a.append(el('p','hw-warning',tr('Too close to a BAG boundary or overlapping polygons; no place name is assigned.')));else if(!c.place)a.append(el('small','hw-description',tr('Route place name unavailable; the station name is not the ride location.'))); const values=el('div','hw-metrics');if(c.observation){const o=c.observation,p=o.precipitation;const rain=o.phenomena?.rainObserved;const amount=p?(p.trace?tr('Trace below resolution'):finite(p.amountMm)?`${n(p.amountMm)} mm`:'—'):'—';values.append(metric('Temperature',finite(o.temperatureC)?`${n(o.temperatureC)} °C`:'—'),metric('Wind from',wind(o.windSpeedMps,o.windFromDeg,o.windDirectionStatus)),metric('Precipitation',amount,p?`${tr('Gauge total')} · ${p.periodMinutes} ${tr('minutes')}`:''),metric('Rain observed',rain===true?tr('Yes'):rain===false?tr('No'):tr('Unknown'),tr('Reported station phenomenon')));a.append(values);const station=el('div','hw-source');station.append(el('b','',`${c.station.name} · ${c.station.provider} ${c.station.id}`),el('span','',`${n(c.station.distanceKm)} km · ${tr(c.station.distanceBasis==='original-file-location'?'from recorded location':'from confirmed coarse location')}`),el('span','',`${tr('Observation')}: ${date(o.observedAt)} (${o.timeOffsetMinutes>=0?'+':''}${n(o.timeOffsetMinutes,0)} min)`),el('span','',`${tr('Quality')}: ${tr(o.datasetQuality==='validated'?'Validated':'Provisional')}`));if(c.station.elevationDifferenceM!==null)station.append(el('span','',`${tr('Elevation difference')}: ${n(c.station.elevationDifferenceM,0)} m`));const link=el('a','',c.attribution.label);link.href=c.attribution.url;link.target='_blank';link.rel='noopener noreferrer';station.append(link,el('small','',c.attribution.license));a.append(station);}
 else if(c.modelEstimate){const o=c.modelEstimate;values.append(metric('Temperature',finite(o.temperatureC)?`${n(o.temperatureC)} °C`:'—'),metric('Wind from',wind(o.windSpeedMps,o.windFromDeg)),metric('Estimated rain',finite(o.rainArchiveHour?.amountMm)?`${n(o.rainArchiveHour.amountMm)} mm`:'—',tr('Model archive hour')));a.append(values,el('p','hw-warning',tr('ERA5 gridded model estimate. No station measurement.')));if(o.rainArchiveHour)a.append(el('small','hw-description',`${date(o.rainArchiveHour.intervalStart)} – ${date(o.rainArchiveHour.intervalEnd)}`));const l=el('a','hw-link','ERA5 / Open-Meteo · CC BY 4.0');l.href=o.source.source;l.target='_blank';l.rel='noopener noreferrer';a.append(l);}
 else a.append(el('p','hw-warning',tr('No suitable station observation available. Missing does not mean dry, calm or zero.')));grid.append(a);}target.append(grid,el('p','hw-description',tr('Three station samples are not a full-ride average. Gauge intervals may overlap; ride rainfall is not summed.')));}
 function show(){
  generation++;owner=getOwner();container.replaceChildren();container.classList.add('history-enrichment');if(!owner)return;
  const box=card('Historical ride weather','Choose an outdoor ride. If its GPS is not saved, select your own original file for this lookup.');
  const wrap=el('div','hw-controls'),pick=el('select');pick.setAttribute('aria-label',tr('Select outdoor ride'));
  const search=el('input');search.type='search';search.placeholder=tr('Search outdoor rides');search.setAttribute('aria-label',tr('Search outdoor rides'));
  const candidates=(getCandidates()||[]).filter(r=>r.type==='outdoor'),byId=new Map(candidates.map(r=>[r.id,r]));
  function populate(){
   const placeholder=el('option','',tr('Choose an outdoor ride'));placeholder.value='';pick.replaceChildren(placeholder);
   const q=search.value.normalize('NFC').trim().toLocaleLowerCase();
   for(const r of candidates){if(q&&!(r.routeName+' '+r.day).normalize('NFC').toLocaleLowerCase().includes(q))continue;
    const o=el('option','',`${r.routeName||tr('Ride')} · ${r.day||''}${r.hasActualCheckpoints?' · '+tr('Saved GPS'):''}`);o.value=r.id;pick.append(o);}
  }
  populate();
  const file=el('input');file.type='file';file.accept='.gpx,.tcx,.fit';file.setAttribute('aria-label',tr('Select original GPX, TCX or FIT'));
  const fileLabel=el('label','hw-file',tr('Select original GPX, TCX or FIT'));fileLabel.append(file);
  const own=el('input');own.type='checkbox';const ownLabel=el('label','hw-consent');
  ownLabel.append(own,el('span','',tr('This is my original GPS file and it belongs to the selected ride.')));
  const local=el('div','hw-local');local.append(el('p','hw-description',tr('The file is checked on this device for matching start and duration. It is not uploaded or saved.')),fileLabel,ownLabel);
  const consent=el('input');consent.type='checkbox';const label=el('label','hw-consent');
  label.append(consent,el('span','',tr('Use the GPS locations from this ride locally to find places and nearby historical weather stations.')));
  const global=el('input');global.type='checkbox';const globalLabel=el('label','hw-consent');
  globalLabel.append(global,el('span','',tr('Optional: search worldwide NOAA stations when local archives have no observation. Only public station IDs and years are sent to NOAA.')));
  const model=el('input');model.type='checkbox';const modelLabel=el('label','hw-consent');
  modelLabel.append(model,el('span','',tr('Optional: show explicitly labelled ERA5 model estimates only when station observations are missing. A noncommercial provider request may contain coarse regional coordinates retained in logs for up to 90 days.')));
  const button=el('button','hw-button',tr('Show historical weather'));button.type='button';button.disabled=true;
  const result=el('div','hw-result');
  function change(){generation++;const chosen=byId.get(pick.value),saved=!!chosen?.hasActualCheckpoints;
   local.hidden=!chosen||saved;file.disabled=!chosen||saved;own.disabled=!chosen||saved;
   button.disabled=!(chosen&&consent.checked&&(saved||(file.files?.length&&own.checked)));result.replaceChildren();
  }
  function resetChoice(){file.value='';own.checked=consent.checked=global.checked=model.checked=false;change();}
  search.oninput=()=>{populate();resetChoice();};pick.onchange=resetChoice;
  file.onchange=own.onchange=consent.onchange=global.onchange=model.onchange=change;change();
  button.onclick=async()=>{
   const chosen=byId.get(pick.value);if(!chosen||!consent.checked||owner!==getOwner()||(!chosen.hasActualCheckpoints&&(!file.files?.length||!own.checked)))return;
   const uid=owner,id=chosen.id,g=++generation,selectedFile=chosen.hasActualCheckpoints?null:file.files[0];let locationReady=false;
   button.disabled=true;result.replaceChildren(el('p','hw-description',tr('Checking historical station coverage…')));
   try{
    const ride=await readCheckpoints(id,uid,selectedFile,own.checked);
    if(g!==generation||uid!==getOwner())return;
    if(ride?.rideId!==id)throw Error('Selected ride location could not be verified.');
    locationReady=true;
    const data=await getPublicData({owner:uid,rideId:id,ride,allowModelFallback:allowModelFallback&&model.checked,allowGlobalStations:allowGlobalStations&&global.checked});
    if(g!==generation||uid!==getOwner())return;
    const enriched=enrichHistoricalRide({ride,publicData:data,approval:{localLocationUse:true,stationArchiveLookup:true,globalStationRequests:allowGlobalStations&&global.checked,optionalModelFallback:allowModelFallback&&model.checked,externalCoarseWeatherCoordinates:allowModelFallback&&model.checked,nonCommercialWeatherApiUse:allowModelFallback&&model.checked}});
    renderData(enriched,result);
   }catch{
    if(g===generation&&uid===getOwner())result.replaceChildren(el('p','hw-warning',tr(locationReady?'Historical station information is unavailable; no estimated weather is substituted.':'The original GPS could not be matched to this ride. Check the file, start time and duration.')));
   }finally{if(g===generation)button.disabled=false;}
  };
  wrap.append(search,pick,local,label);if(allowGlobalStations)wrap.append(globalLabel);if(allowModelFallback)wrap.append(modelLabel);wrap.append(button);box.append(wrap);
  const info=el('button','hw-info','ⓘ '+tr('Weather information'));info.type='button';
  const modal=el('dialog','hw-info-dialog'),heading=el('h3','',tr('Weather information')),close=el('button','hw-button',tr('Close'));close.type='button';close.onclick=()=>modal.close();
  modal.append(heading,el('p','',tr('Public station coverage: nine KNMI stations across the Netherlands, 1 Jan 2011–21 Dec 2026; five stations through 22 Dec. Nearest qualifying station within 60 km and one hour. The fixed archives are loaded without sending ride coordinates or dates.')),el('p','',tr('Additional DWD stations: Aachen-Orsbach, Freiburg and Garmisch-Partenkirchen, through December 2025. Measurements are nearby station observations.')),el('p','',tr('Optional worldwide ERA5 estimates use a coarse regional location sent to Open-Meteo after consent. Estimates are model data and may be unavailable for the latest five days.')),el('p','',tr('NOAA GHCNh provides worldwide station observations where available. With permission, the app requests public station IDs and years from NOAA. Station files can be large. Location coordinates stay on this device.')),el('p','',tr('Dutch place boundaries use a current BAG snapshot and may differ from historical boundaries.')),close);
  info.onclick=()=>modal.showModal();box.append(info,modal);
  if(!candidates.length)box.append(el('p','hw-warning',tr('No supported outdoor rides in this selection. Change the period or ride type filter.')));
  container.append(box,result);
 }
 function destroy(){generation++;owner=null;container.replaceChildren();}return {show,destroy};
}
