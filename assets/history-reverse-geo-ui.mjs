import {matchedStravaCheckpoints} from './history-strava-geo-policy.mjs';
const el=(tag,cls='',value='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=='')n.textContent=value;return n;};
const btn=(label,fn)=>{const b=el('button','aw-button aw-secondary',label);b.type='button';b.onclick=fn;return b;};
const kinds={start:['Start','Start'],midpoint:['Midden','Middle'],end:['Finish','Finish']};
export function geoCountry(code,locale='nl'){
 if(!/^[A-Z]{2}$/.test(code??''))return '—';
 try{return new Intl.DisplayNames([locale],{type:'region'}).of(code)||code;}catch{return code;}
}
export function geoLabelText(label,locale='nl'){
 const nl=locale.startsWith('nl'),p=label.place,parts=[];
 if(p)parts.push(p.name);
 if(p?.region&&p.region!==p.name)parts.push(p.region);
 const code=label.countryCode||p?.countryCode;
 if(code)parts.push(geoCountry(code,locale)+(label.countryCode?'':nl?' (bij dichtstbijzijnde plaats)':' (nearest place)'));
 return parts.join(' · ')||'—';
}
export function mountReverseGeoPage({host,manager,owner,service,rows,years,alive,locale='nl',openRide}){
 const nl=locale.startsWith('nl'),tr=(a,b)=>nl?a:b,number=n=>new Intl.NumberFormat(locale).format(n);
 const box=el('section','aw-panel aw-geo-panel');
 box.append(el('h3','',tr('Geografie & plaatsen','Geography & places')),
  el('p','aw-muted',tr('Bepaal lokaal de plaatsen bij start, midden en finish van buitenritten met opgeslagen originele GPS. Zonder origineel kun je in de ritdetails tijdelijk start- en eindplaatsen via Strava laden.','Find places locally at the start, middle and finish of outdoor rides with saved original GPS. Without an original, you can temporarily load start and finish places from Strava in the ride details.')));
 const info=el('details','aw-geo-info');info.append(el('summary','',tr('Bronnen en privacy','Sources and privacy')),
  el('p','',tr('Nederland gebruikt BAG-grenzen. Wereldwijd wordt de dichtstbijzijnde GeoNames-plaats binnen 30 km getoond. Landgrenzen zijn gegeneraliseerd. Bij grenzen en kust kunnen landen onbekend blijven. Plaatsen zijn benaderingen en kunnen historisch afwijken.','Dutch locations use BAG boundaries. Worldwide, the nearest GeoNames place within 30 km is shown. Country boundaries are generalized. Countries may remain unknown near borders and coasts. Places are approximate and may differ historically.')),
  el('p','',tr('GPS blijft op dit apparaat tijdens de berekening. Alleen plaatsnamen, landcodes en een controlewaarde worden lokaal opgeslagen. Er worden geen locaties naar een geocoder gestuurd.','GPS stays on this device during calculation. Only place names, country codes and a source hash are stored locally. No locations are sent to a geocoder.')));
 for(const [label,url] of [['GeoNames · CC BY 4.0','https://www.geonames.org/'],['BAG / Kadaster / PDOK','https://www.pdok.nl/introductie/-/article/basisregistratie-adressen-en-gebouwen-ba-1'],['Natural Earth · public domain','https://www.naturalearthdata.com/']]){
  const a=el('a','aw-geo-credit',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';info.append(a);
 }
 box.append(info);
 const controls=el('div','aw-geo-controls'),auto=el('input');auto.type='checkbox';auto.checked=manager.auto(owner);
 const autoLabel=el('label','aw-geo-consent');autoLabel.append(auto,el('span','',tr('Nieuwe ontbrekende plaatsen automatisch berekenen bij het openen van de geselecteerde periode.','Automatically calculate missing places when the selected period is opened.')));
 const status=el('p','aw-muted');status.setAttribute('role','status');
 const results=el('div','aw-geo-results');let snapshot=null,disposed=false,revision=0,page=1;
 const valid=()=>!disposed&&alive();
 const start=()=>{if(!valid()||!snapshot)return;void manager.start({owner,rows,years,service,confirmed:true});};
 const run=btn(tr('Bereken plaatsen','Calculate places'),start);
 const stop=btn(tr('Stop','Stop'),()=>manager.stop());
 const clear=btn(tr('Wis lokale plaatsgegevens','Clear local place data'),async()=>{
  if(!valid()||!window.confirm(tr('Alle lokaal opgeslagen plaatslabels van dit account wissen? Automatisch berekenen wordt uitgezet.','Clear all local place labels for this account? Automatic calculation will be disabled.')))return;
  try{await manager.clear(owner);if(valid()){auto.checked=false;await reload();}}catch{if(valid())status.textContent=tr('Lokale gegevens konden niet worden gewist.','Could not clear local data.');}
 });
 auto.onchange=()=>{try{manager.setAuto(owner,auto.checked);if(auto.checked)start();}catch{auto.checked=false;status.textContent=tr('Instelling kon niet worden opgeslagen.','Could not save setting.');}};
 controls.append(run,stop,clear,autoLabel);box.append(controls,status);
 const view=el('div','aw-geo-view'),search=el('input'),group=el('select');search.type='search';search.placeholder=tr('Zoek plaats of rit…','Search place or ride…');search.setAttribute('aria-label',search.placeholder);
 group.setAttribute('aria-label',tr('Overzicht','Overview'));
 for(const [value,label] of [['rides',tr('Ritten','Rides')],['countries',tr('Landen','Countries')],['regions',tr('Regio’s','Regions')],['places',tr('Plaatsen','Places')]]){
  const o=el('option','',label);o.value=value;group.append(o);
 }
 view.append(group,search);box.append(view,results);host.append(box);
 function draw(){
  if(!valid()||!snapshot)return;
  results.replaceChildren();
  const {candidates,records}=snapshot,query=search.value.normalize('NFC').trim().toLocaleLowerCase(locale);
  const outdoor=rows.filter(r=>r.type==='outdoor').length;
  results.append(el('p','aw-muted',number(records.length)+' / '+number(candidates.length)+' '+tr('ritten met plaatsgegevens uit originele GPS','rides with original GPS place data')+' · '+number(outdoor)+' '+tr('buitenritten geselecteerd','outdoor rides selected')));
  if(outdoor>candidates.length)results.append(el('p','aw-muted',number(outdoor-candidates.length)+' '+tr('buitenritten zonder gekoppelde originele GPS voor deze berekening. Open een Strava-rit om beschikbare plaatsen tijdelijk te laden.','outdoor rides lack linked original GPS for this calculation. Open a Strava ride to temporarily load available places.')));
  if(!candidates.length){results.append(el('p','aw-empty',tr('Geen opgeslagen originele GPS voor deze selectie. Koppel eigen GPX-, TCX- of FIT-bestanden via Ontdekken → Mijn GPS-historie.','No saved original GPS for this selection. Attach your own GPX, TCX or FIT files through Explore → My GPS history.')));return;}
  if(!records.length){results.append(el('p','aw-empty',tr('Start de berekening om plaatsgegevens te zien.','Start the calculation to see place data.')));return;}
  let items=[];
  if(group.value==='rides'){
   items=records.filter(r=>!query||[r.routeName,...r.labels.map(l=>geoLabelText(l,locale))].join(' ').normalize('NFC').toLocaleLowerCase(locale).includes(query)).map(r=>({name:r.routeName||tr('Naamloze rit','Unnamed ride'),sub:r.day+' · '+r.labels.map(l=>(kinds[l.kind]?.[nl?0:1]||l.kind)+': '+geoLabelText(l,locale)).join(' | '),id:r.id}));
  }else{
   const buckets=new Map();
   for(const r of records){const keys=new Set();for(const l of r.labels){
    const p=l.place,code=l.countryCode;
    const key=group.value==='countries'?code:group.value==='regions'&&p?.region?p.countryCode+'|'+p.region:group.value==='places'&&p?p.countryCode+'|'+p.region+'|'+p.name:null;
    if(!key||keys.has(key))continue;keys.add(key);
    const name=group.value==='countries'?geoCountry(code,locale):group.value==='regions'?p.region+' · '+geoCountry(p.countryCode,locale):p.name+' · '+geoCountry(p.countryCode,locale);
    const b=buckets.get(key)||{name,count:0,ids:[]};b.count++;b.ids.push(r.id);buckets.set(key,b);
   }}
   items=[...buckets.values()].filter(b=>b.name.normalize('NFC').toLocaleLowerCase(locale).includes(query)).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,locale)).map(b=>({name:b.name,sub:number(b.count)+' '+tr('ritten','rides'),ids:b.ids}));
  }
  if(!items.length){results.append(el('p','aw-empty',tr('Geen resultaten.','No results.')));return;}
  const pages=Math.ceil(items.length/30);page=Math.min(page,pages);
  for(const item of items.slice((page-1)*30,page*30)){
   const line=el('div','aw-geo-row'),body=el('div');
   body.append(item.id?btn(item.name,()=>openRide(item.id)):el('strong','',item.name),el('small','aw-muted',item.sub));line.append(body);
   if(item.ids){const b=btn(tr('Toon ritten','Show rides'),()=>{const detail=el('div','aw-geo-related');if(line.querySelector('.aw-geo-related')){line.querySelector('.aw-geo-related').remove();return;}
    for(const id of item.ids.slice(0,30)){const r=records.find(x=>x.id===id);if(r)detail.append(btn(r.routeName||id,()=>openRide(id)));}if(item.ids.length>30)detail.append(el('small','aw-muted',tr('Gebruik het rittenoverzicht voor alle resultaten.','Use the rides overview for all results.')));line.append(detail);
   });line.append(b);}
   results.append(line);
  }
  if(pages>1){const bar=el('div','aw-pagination'),prev=btn('‹ '+tr('Vorige','Previous'),()=>{page--;draw();}),next=btn(tr('Volgende','Next')+' ›',()=>{page++;draw();});prev.disabled=page<=1;next.disabled=page>=pages;bar.append(prev,el('span','',page+' / '+pages),next);results.append(bar);}
 }
 async function reload(){const rev=++revision;try{const data=await manager.inspect({owner,rows,years,service,alive:valid});if(!valid()||rev!==revision)return;snapshot=data;draw();}
  catch{if(valid()&&rev===revision){results.replaceChildren(el('p','aw-empty',tr('GPS-overzicht of lokale opslag niet beschikbaar.','GPS overview or local storage unavailable.')));run.disabled=true;}}}
 search.oninput=group.onchange=()=>{page=1;draw();};
 const unsubscribe=manager.subscribe(s=>{
  if(!valid())return;const busy=['scanning','running'].includes(s.phase);
  run.disabled=busy||!snapshot?.candidates.length;stop.disabled=!busy;clear.disabled=busy;
  status.textContent=s.phase==='scanning'?tr('GPS-overzicht controleren…','Checking GPS archive…'):
   s.phase==='running'?number(s.done)+' / '+number(s.total)+' · '+number(s.skipped)+' '+tr('al berekend','cached'):
   s.phase==='complete'?number(s.done)+' / '+number(s.total)+' · '+number(s.failed)+' '+tr('mislukt','failed'):
   s.phase==='stopped'?tr('Berekening gestopt. Opgeslagen resultaten blijven beschikbaar.','Calculation stopped. Saved results remain available.'):
   s.phase==='error'?tr('Berekening onderbroken. Controleer verbinding en lokale opslag.','Calculation interrupted. Check connection and local storage.'):tr('Klaar om te berekenen.','Ready to calculate.');
  if(['complete','stopped','error'].includes(s.phase))void reload();
 });
 void reload().then(()=>{if(valid()){run.disabled=!snapshot?.candidates.length||['scanning','running'].includes(manager.state.phase);}});
 return ()=>{disposed=true;revision++;unsubscribe();};
}
export function mountReverseGeoRide({host,record,locale='nl'}){
 if(!record?.labels?.length)return;
 const nl=locale.startsWith('nl'),box=el('section','aw-panel aw-geo-panel');
 box.append(el('h3','',nl?'Plaatsen langs deze rit':'Places along this ride'));
 for(const label of record.labels){const row=el('div','aw-geo-row');row.append(el('strong','',kinds[label.kind]?.[nl?0:1]||label.kind),el('span','',geoLabelText(label,locale)));box.append(row);}
 box.append(el('small','aw-muted',nl?'BAG / GeoNames · plaatsen zijn waar nodig benaderd.':'BAG / GeoNames · places are approximate where applicable.'));
 host.append(box);
}


/** Explicit, one-ride lookup. No API locations or derived labels are saved. */
export function mountStravaRidePlaces({host,ride,owner,getOwner,request,lookup,locale='nl'}){
 if(typeof request!=='function'||typeof lookup!=='function'||!['strava-api','strava-export'].includes(ride?.source)||
  ride.rideType!=='outdoor'||!/^strava-export-[1-9]\d{0,29}$/.test(ride.id))return ()=>{};
 const nl=locale.startsWith('nl'),tr=(a,b)=>nl?a:b,box=el('section','aw-panel aw-geo-panel');
 box.append(el('h3','',tr('Plaatsen uit Strava','Places from Strava')),
  el('p','aw-muted',tr('Vraag voor deze rit de beschikbare start- en eindlocatie op bij Strava. Plaatsnamen worden op dit apparaat berekend en niet opgeslagen.','Request the available start and finish locations for this ride from Strava. Place names are calculated on this device and are not saved.')));
 const output=el('div','aw-geo-results'),status=el('p','aw-muted');status.setAttribute('role','status');
 let controller=null,disposed=false;
 const valid=()=>!disposed&&host.isConnected&&getOwner()===owner;
 const clear=btn(tr('Wis weergave','Clear view'),()=>{controller?.abort();output.replaceChildren();status.textContent='';load.disabled=false;clear.disabled=true;});
 const load=btn(tr('Laad plaatsen van deze Strava-rit','Load places for this Strava ride'),async()=>{
  if(!valid())return;controller?.abort();controller=new AbortController();const signal=controller.signal;
  load.disabled=true;clear.disabled=true;output.replaceChildren();status.textContent=tr('Plaatsen ophalen…','Loading places…');
  try{
   const response=await request(ride.id.slice(14),owner,signal);
   if(!valid()||signal.aborted)return;
   if(!response.ok)throw Error('Strava unavailable');
   const points=matchedStravaCheckpoints(ride,response.data);
   if(!points.length){status.textContent=tr('Strava heeft voor deze rit geen bruikbare locaties teruggegeven.','Strava returned no usable locations for this ride.');return;}
   const labels=await lookup(owner,points);
   if(!valid()||signal.aborted||!labels)return;
   if(labels.length!==points.length)throw Error('Invalid place results');
   for(const label of labels){const row=el('div','aw-geo-row');row.append(el('strong','',kinds[label.kind]?.[nl?0:1]||label.kind),el('span','',geoLabelText(label,locale)));output.append(row);}
   status.textContent=tr('Tijdelijke weergave · BAG / GeoNames. Plaatsen kunnen benaderd zijn.','Temporary view · BAG / GeoNames. Places may be approximate.');clear.disabled=false;
  }catch{if(valid()&&!signal.aborted)status.textContent=tr('Plaatsen konden niet worden geladen. Controleer de Strava-koppeling en probeer opnieuw.','Could not load places. Check the Strava connection and try again.');}
  finally{if(valid()&&!signal.aborted)load.disabled=false;}
 });
 clear.disabled=true;box.append(load,clear,status,output);host.append(box);
 return ()=>{disposed=true;controller?.abort();output.replaceChildren();box.remove();};
}
