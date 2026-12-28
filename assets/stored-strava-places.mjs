import {detailWorkNotice} from './detail-data-pause.mjs';
import {geoCountry} from './history-reverse-geo-ui.mjs?v=2';

const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};

// Display only checkpoints already held by the current owner. Opening or
// changing the selection never requests Strava, geocoding or weather data.
export function mountStoredStravaPlaces({host,rows,owner,getOwner,getStoredResults=()=>[],locale='nl'}){
 const nl=locale.startsWith('nl'),tr=(a,b)=>nl?a:b;
 const box=el('section','aw-panel aw-geo-panel');
 box.append(el('h3','',tr('Geografie & plaatsen','Geography & places')),detailWorkNotice(document,locale));
 const list=rows.filter(r=>(r.type||r.rideType)==='outdoor'&&['strava-api','strava-export'].includes(r.source)&&/^strava-export-[1-9]\d{0,29}$/.test(r.id))
  .slice().sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt))||a.id.localeCompare(b.id));
 const select=el('select'),output=el('div','aw-checkpoint-grid');
 select.setAttribute('aria-label',tr('Strava-rit','Strava ride'));
 const option=(id,label)=>{const o=el('option','',label);o.value=id;return o;};
 select.append(option('',tr('Kies een rit','Choose a ride')),...list.map(r=>option(r.id,(r.day||String(r.startedAt||'').slice(0,10))+' · '+(r.routeName||r.id))));
 box.append(select,output);host.append(box);
 const fmt=v=>new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(v);
 const kinds={start:tr('Start','Start'),midpoint:tr('Midden','Middle'),end:tr('Einde','Finish')};
 function show(){
  output.replaceChildren();if(!owner||getOwner()!==owner)return;
  const saved=getStoredResults(owner)?.find?.(r=>r.id===select.value);
  if(!saved||!Array.isArray(saved.checkpoints)||!saved.checkpoints.length){
   output.append(el('p','aw-muted',tr('Voor deze rit zijn geen opgeslagen plaatsgegevens beschikbaar.','No saved place data is available for this ride.')));return;
  }
  for(const p of saved.checkpoints){
   if(!p)continue;
   const card=el('article','aw-checkpoint-card');
   card.append(el('h4','',kinds[p.kind]||p.kind||tr('Meetpunt','Checkpoint')));
   const place=[p.geoPlace,p.geoCity,p.geoCountry?geoCountry(p.geoCountry,locale):null].filter(Boolean);
   card.append(el('p','aw-checkpoint-place',[...new Set(place)].join(', ')||tr('Plaats niet opgeslagen','Place not saved')));
   const metrics=el('dl','aw-checkpoint-metrics');
   for(const [label,value] of [
    [tr('Temperatuur','Temperature'),Number.isFinite(p.temperatureC)?fmt(p.temperatureC)+' °C':null],
    [tr('Wind','Wind'),Number.isFinite(p.windSpeedKmh)?fmt(p.windSpeedKmh)+' km/u':null],
    [tr('Neerslag','Precipitation'),p.precipitationTrace?tr('Spoor','Trace'):Number.isFinite(p.precipitationMm)?fmt(p.precipitationMm)+' mm':null],
    [tr('Weerstation','Weather station'),p.weatherStationName||null]
   ]){if(value===null)continue;const row=el('div');row.append(el('dt','',label),el('dd','',value));metrics.append(row);}
   if(metrics.childNodes.length)card.append(metrics);
   output.append(card);
  }
 }
 select.onchange=show;select.disabled=!list.length;
 if(list.length){select.value=list[0].id;show();}
 else output.append(el('p','aw-muted',tr('Geen Strava-buitenritten in deze selectie.','No Strava outdoor rides in this selection.')));
 return ()=>box.remove();
}
