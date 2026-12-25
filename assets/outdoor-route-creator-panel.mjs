import {mountOwnerOriginalGpxPanel} from './outdoor-owner-gpx-panel.mjs';
import {NEW_ROAD_SETUP} from './outdoor-new-road-provider.mjs';
import {mountKnownRoadPanel} from './outdoor-known-road-panel.mjs';
import {ROUTE_CREATOR_DEFAULTS as D, ROUTE_SHAPES,compileRouteCreatorIntent,rankRouteCandidates} from './outdoor-route-creator.mjs';
import {compileOutdoorRoute,createStartWindows,forecastCheckpoints,evaluateForecastWindow,rankForecastWindows} from './outdoor-route-weather.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const number=(v,d=0)=>Number.isFinite(v)?new Intl.NumberFormat('nl-NL',{maximumFractionDigits:d}).format(v):'–';
const names={loop:'Ronde',figure8:'Achtje',square:'Vierkant',triangle:'Driehoek',star:'Ster',hexagon:'Zeshoek',zigzag:'Zigzag',boomerang:'Boomerang',kerstboom:'Kerstboom',kerstman:'Kerstman',pashaas:'Paashaas',dieren:'Dieren'};
const warningLabels={'not-road-verified':'Geen geverifieerde wegroute','road-verification-missing':'Wegverbinding onbekend','not-closed':'Geen gesloten ronde','closure-unknown':'Sluiting onbekend','turnaround-not-reached':'Keerpunt niet bereikt','turnaround-unverified':'Keerpunt niet bevestigd','distance-missing':'Afstand onbekend','distance-outside-tolerance':'Afstand buiten tolerantie','ferry-present':'Veerpont aanwezig','ferry-status-unknown':'Veerpontstatus onbekend','elevation-missing':'Hoogtedata ontbreekt','surface-missing':'Ondergrond ontbreekt','surface-below-minimum':'Ondergrond past niet','surface-unverified':'Ondergrond niet volledig bekend','route-wind-forecast-missing':'Windvoorspelling ontbreekt','headwind-first-not-achieved':'Tegenwind eerst niet bereikt','tailwind-first-not-achieved':'Rugwind eerst niet bereikt','crosswind-not-dominant':'Zijwind niet dominant'};
const winds={headwind_first:'Tegenwind eerst',tailwind_first:'Rugwind eerst',crosswind:'Zijwind',custom:'Eigen keerpunt',no_preference:'Geen voorkeur'};
const fmtDuration=s=>Number.isFinite(s)?`${Math.floor(Math.round(s/60)/60)} u ${Math.round(s/60)%60} min`:'–';
const attr=(s)=>esc(s);
const selected=(a,b)=>a===b?' selected':'';
const field=(label,name,value,options='')=>`<label class="oc-field"><span>${esc(label)}</span><input name="${attr(name)}" value="${attr(value)}" ${options}></label>`;
const slider=(label,name,value,min,max,step=1,unit='')=>`<label class="oc-field oc-slider"><span>${esc(label)} <output data-value-for="${name}">${value}${esc(unit)}</output></span><input name="${name}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${esc(unit)}"></label>`;
const select=(label,name,choices,value)=>`<label class="oc-field"><span>${esc(label)}</span><select name="${name}">${Object.entries(choices).map(([k,v])=>`<option value="${attr(k)}"${selected(k,value)}>${esc(v)}</option>`).join('')}</select></label>`;
const checkbox=(label,name,checked)=>`<label class="oc-check"><input type="checkbox" name="${name}"${checked?' checked':''}><span>${esc(label)}</span></label>`;
const coords=(lon,lat)=>[lon,lat].map(v=>{if(typeof v!=='string'||!v.trim())throw new RangeError('Kies een geldige start-/keerpuntcoördinaat.');return Number(v);});
const allowed=new Set(['owner-original-file','owner-saved-outdoor-route']);
export function eligiblePriorRouteRows(rows){
 if(!Array.isArray(rows))return [];
 const ids=new Set();
 return rows.filter(r=>r&&typeof r.id==='string'&&r.id.trim()&&!ids.has(r.id)&&r.permission===true&&r.world==='outdoor'&&allowed.has(r.source)&&(ids.add(r.id),true))
 .map(r=>({id:r.id,name:typeof r.name==='string'?r.name:'Naamloze route',source:r.source,permission:true,world:'outdoor',distanceKm:finite(r.distanceKm,0,2000)?r.distanceKm:null,ascentMeters:finite(r.ascentMeters,0,100000)?r.ascentMeters:null}));
}
export function normalizeCreatorForm(form,priorRows=[]){
 const raw=typeof form.get==='function'?Object.fromEntries(form.entries()):form;
 const priorIds=typeof form.getAll==='function'?form.getAll('priorIds'):Array.isArray(raw.priorIds)?raw.priorIds:[];
 const rows=eligiblePriorRouteRows(priorRows);
 const picked=priorIds.map(id=>{const r=rows.find(x=>x.id===id);if(!r)throw new RangeError('Een gekozen eerdere route heeft geen toegestane originele GPS-bron.');return r;});
 const kind=raw.sourceKind??'new';
 const numeric=k=>{const v=raw[k];if(typeof v==='number')return v;if(typeof v!=='string'||!v.trim())throw new RangeError('Vul de filterwaarden in.');return Number(v);};
 const departure=raw.departureAt?.trim()||null;
 const input={source:{kind,references:kind==='new'?[]:picked},start:coords(String(raw.startLon??''),String(raw.startLat??'')),
   ...(raw.windStrategy==='custom'?{turnaround:coords(String(raw.turnLon??''),String(raw.turnLat??''))}:{}),
   distanceKm:numeric('distanceKm'),averageSpeedKmh:numeric('averageSpeedKmh'),windStrategy:raw.windStrategy,shape:raw.shape,
   bendingOutbound:numeric('bendingOutbound'),bendingInbound:numeric('bendingInbound'),randomnessOutbound:numeric('randomnessOutbound'),randomnessInbound:numeric('randomnessInbound'),
   distanceTolerancePct:numeric('distanceTolerancePct'),minPavedPct:numeric('minPavedPct'),minUnpavedPct:numeric('minUnpavedPct'),
   surfacePreference:raw.surfacePreference,avoidFerries:raw.avoidFerries===true||raw.avoidFerries==='on',
   maximizeElevation:raw.maximizeElevation===true||raw.maximizeElevation==='on',departureAt:departure};
 // Source selector contains only owner-authorized refs; no real GPS read or provider invocation here.
 const priorAction=raw.priorAction??'repeat',newRoadTargetPct=numeric('newRoadTargetPct'),beforeMinutes=numeric('beforeMinutes'),afterMinutes=numeric('afterMinutes');
 if(!['repeat','edit','combine'].includes(priorAction)||!finite(newRoadTargetPct,0,100)||!Number.isInteger(beforeMinutes)||!Number.isInteger(afterMinutes)||!finite(beforeMinutes,0,1440)||!finite(afterMinutes,0,1440))throw new RangeError('Controleer routebewerking of vertrekvenster.');
 return {intent:compileRouteCreatorIntent(input),options:{priorAction,discoverNew:raw.discoverNew===true||raw.discoverNew==='on',newRoadTargetPct,beforeMinutes,afterMinutes}};
}
const dummyRows=Object.freeze([{id:'synthetic-a',name:'Voorbeeldrit A (fictief)',source:'owner-original-file',permission:true,world:'outdoor',distanceKm:48,ascentMeters:250},{id:'synthetic-b',name:'Voorbeeldrit B (fictief)',source:'owner-original-file',permission:true,world:'outdoor',distanceKm:32,ascentMeters:120}]);
const points=[[0,0],[1,.1],[1.3,.75],[.6,1.15],[-.2,.65],[0,0]];
function fixtureWeather(route,window,strategy,strength){
 const startMs=Date.parse(window.startAt),issuedAt=new Date(startMs-86400000).toISOString();
 return evaluateForecastWindow({route,window,forecasts:forecastCheckpoints(route,window).map(p=>{
   const first=p.distanceMeters<route.distanceMeters/2,heading=p.bearingDeg??0;
   const offset=strategy==='crosswind'?90:strategy==='tailwind_first'?(first?180:0):(first?0:180);
   return {checkpointId:p.id,validAt:p.at,sourceKind:'forecast',model:'synthetic-fixture',issuedAt,temperatureC:14,windSpeedKmh:strength,windFromDeg:(heading+offset)%360,rainProbabilityPct:Math.min(100,Math.abs(window.offsetMinutes)+5),lightState:'day'};
 })});
}
export function buildSyntheticCandidates(intent){
 const d=intent.filters.distanceKm??50,speed=intent.filters.averageSpeedKmh;
 return [
  {id:'sample-a',title:'Rustige ronde',color:'#9de687',ratio:1,ascent:260,surface:{pavedPct:95,unpavedPct:5,unknownPct:0},wind:10,newTiles:14,points},
  {id:'sample-b',title:'Meer hoogte',color:'#ffad75',ratio:1.04,ascent:620,surface:{pavedPct:92,unpavedPct:8,unknownPct:0},wind:12,newTiles:23,points:[[0,0],[.7,-.15],[1.3,.6],[.9,1.2],[0,1.1],[-.25,.4],[0,0]]},
  {id:'sample-c',title:'Andere wegen',color:'#70c8e8',ratio:1.07,ascent:340,surface:{pavedPct:35,unpavedPct:60,unknownPct:5},wind:6,newTiles:null,points:[[0,0],[.45,-.2],[1.25,.25],[.8,.7],[1.05,1.2],[.1,1],[-.2,.4],[0,0]]}
 ].map(c=>{
   const geo=c.points.map(p=>[p[0],p[1]]),base=compileOutdoorRoute(geo,{speedKmh:speed});
   const scale=d*1000*c.ratio/base.distanceMeters,geometryCoordinates=geo.map(([x,y])=>[x*scale,y*scale]),actual=compileOutdoorRoute(geometryCoordinates,{speedKmh:speed});
   const window={startAt:intent.departureAt??'2026-12-24T09:00:00.000Z',offsetMinutes:0};
   const weather=fixtureWeather(actual,window,intent.filters.windStrategy,c.wind);
   const rawProfile=[0,.13,.06,.36,.25,.78,.42,.6,.21,.03,0],up=rawProfile.reduce((a,v,i)=>a+(i?Math.max(0,v-rawProfile[i-1]):0),0);
   const f={id:c.id,title:c.title,color:c.color,roadVerified:true,closed:true,turnaroundVerified:true,actualDistanceKm:actual.distanceMeters/1000,durationSeconds:actual.durationSeconds,actualAscentMeters:c.ascent,surface:c.surface,hasFerries:false,
      windFirstHalfHeadwindKmh:weather.windFirstHalfHeadwindKmh,windSecondHalfHeadwindKmh:weather.windSecondHalfHeadwindKmh,windAverageCrosswindKmh:weather.windAverageCrosswindKmh,fixtureWindStrength:c.wind,newTiles:c.newTiles,
      geometryCoordinates,previewPoints:c.points,profile:rawProfile.map(x=>x*c.ascent/up),synthetic:true};
   return f;
 });
}
function shapeSvg(points,color='#9de687'){
 if(!Array.isArray(points)||points.length<2||points.length>10000||points.some(p=>!Array.isArray(p)||!finite(p[0],-1e9,1e9)||!finite(p[1],-1e9,1e9)))return '<p>Geen kaartpreview</p>';
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;for(const [x,y] of points){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 const w=Math.max(.001,right-left),h=Math.max(.001,bottom-top),scale=Math.min(275/w,150/h),ox=(320-w*scale)/2,oy=(190-h*scale)/2;
 const poly=points.map(([x,y])=>[(ox+(x-left)*scale).toFixed(2),(oy+(y-top)*scale).toFixed(2)].join(',')).join(' ');
 const [x0,y0]=poly.split(' ')[0].split(',');
 const stroke=/^#[0-9a-f]{6}$/i.test(color)?color:'#9de687';
 return `<svg role="img" aria-label="Schematische routepreview" viewBox="0 0 320 190"><defs><pattern id="oc-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#88a9a0" stroke-opacity=".16"/></pattern></defs><rect width="320" height="190" fill="url(#oc-grid)"/><polyline points="${poly}" fill="none" stroke="#0a131a" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${poly}" fill="none" stroke="${stroke}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x0}" cy="${y0}" r="6" fill="#e1ffb1" stroke="#101c23" stroke-width="2"/></svg>`;
}
function profileSvg(values,label='Hoogteprofiel'){
 if(!Array.isArray(values)||values.length<2||values.length>10000||values.some(v=>!finite(v,-12000,15000)))return '<p>Geen hoogtedata</p>';
 const min=Math.min(...values),max=Math.max(...values),range=Math.max(max-min,1);
 const pts=values.map((v,i)=>`${(12+i*296/(values.length-1)).toFixed(2)},${(78-(v-min)/range*64).toFixed(2)}`).join(' ');
 return `<svg role="img" aria-label="${esc(label)}" viewBox="0 0 320 88"><path d="M12 78H308M12 45H308M12 14H308" stroke="#92b9b550" fill="none"/><polygon points="12,78 ${pts} 308,78" fill="#b9dd8350"/><polyline points="${pts}" stroke="#c1fa8a" stroke-width="2.6" fill="none"/><text x="12" y="12" fill="#ccdfdc" font-size="10">${number(max)} m</text></svg>`;
}
function candidateCard(row,assessment,selectedId){
 const label={qualified:'Past bij filters',unverified:'Nog niet geverifieerd',rejected:'Wijkt af'}[assessment.state];
 return `<button type="button" class="oc-candidate" data-candidate="${attr(row.id)}" aria-pressed="${row.id===selectedId}"><div class="oc-tile"><div class="oc-map">${shapeSvg(row.previewPoints,row.color)}</div><span class="oc-badge">${row.synthetic?'VOORBEELD':'ONTWERP'}</span><span class="oc-state ${assessment.state}">${label}</span></div><div class="oc-card-content"><strong>${esc(row.title)}</strong><div class="oc-stats"><div><b>${number(row.actualDistanceKm,1)}</b><small>km</small></div><div><b>${number(row.actualAscentMeters)}</b><small>hoogtemeters</small></div><div><b>${fmtDuration(row.durationSeconds)}</b><small>verwachte duur</small></div></div><div class="oc-mini">Verhard: ${number(row.surface?.pavedPct)}% · Nieuwe kaarttegels: ${row.newTiles==null?'onbekend':number(row.newTiles)}</div><div class="oc-mini">Wind heen: ${number(row.windFirstHalfHeadwindKmh,1)} km/u (tegenwind +)</div></div></button>`;
}
function readSafeDate(raw){try{return new Date(raw).toLocaleString('nl-NL',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'})+' UTC';}catch{return '–';}}
/** An inactive provider never offers a fake form in the normal product. */
export function routeCreatorPresentation({providerAvailable=false,onSubmit=null,allowSyntheticPreview=false}={}){
 return providerAvailable===true&&typeof onSubmit==='function'?'provider':allowSyntheticPreview===true?'qa':'unavailable';
}
function mountOutdoorRouteCreatorBase(container,{priorRoutes=[],providerAvailable=false,allowSyntheticPreview=false,onSubmit=null,onChooseKnown=null,onChooseOriginal=null,hideOriginalInputs=false}={}){
 if(!container||typeof container.querySelector!=='function')throw new TypeError('mount container required');
 const presentation=routeCreatorPresentation({providerAvailable,onSubmit,allowSyntheticPreview});
 providerAvailable=presentation==='provider';allowSyntheticPreview=allowSyntheticPreview===true;
 if(presentation==='unavailable'){
  container.innerHTML=`<section class="outdoor-creator"><header class="oc-header"><div><p class="oc-kicker">vRide / Ontdekken</p><h2>Nieuwe route plannen</h2><p>Plan een nieuwe buitenrit zodra een echte routebron beschikbaar is.</p></div><div class="oc-status" role="status">Echte routeprovider niet aangesloten</div></header><main class="oc-results"><div class="oc-intro"><h3>Wat kan ik nu al doen?</h3><p>Nieuwe, nog niet gereden wegen kunnen hier nog niet worden berekend. Wel kun je met je eigen routegeometrie werken. Kies een beschikbare bron:</p></div>${typeof onChooseKnown==='function'?'<section class="oc-detail"><h3>Mijn bekende GPS-wegen</h3><p>Herhaal een eigen, eerder geopende GPS-rit of combineer exact bevestigde aansluitingen. De route volgt uitsluitend die oorspronkelijke geometrie.</p><button class="oc-secondary" type="button" data-unavailable-known>Open mijn bekende GPS-wegen</button></section>':''}${typeof onChooseOriginal==='function'?'<section class="oc-detail"><h3>Eigen GPX-route</h3><p>Open een eigen of toegestaan GPX-bestand lokaal. Bekijk de aangeleverde route, bewaar deze desgewenst en exporteer de geometrie.</p><button class="oc-secondary" type="button" data-unavailable-gpx>Open eigen GPX-route</button></section>':''}<p class="oc-hint">Er wordt niets verzonden, berekend of opgeslagen door dit scherm te openen.</p></main></section>`;
  container.querySelector('[data-unavailable-known]')?.addEventListener('click',()=>onChooseKnown?.());container.querySelector('[data-unavailable-gpx]')?.addEventListener('click',()=>onChooseOriginal?.());return {destroy(){container.replaceChildren();}};
 }
 const realRows=eligiblePriorRouteRows(priorRoutes);
 let demo=false,rows=realRows,candidates=[],assessments=[],selectedId=null,lastIntent=null,lastOptions=null;
 container.innerHTML=`<section class="outdoor-creator"><header class="oc-header"><div><p class="oc-kicker">vRide / Ontdekken</p><h2>Jouw volgende buitenrit</h2><p>Maak een route, hergebruik een eerdere GPS-rit of ontdek nieuwe wegen.</p></div><div class="oc-status" role="status" data-provider>${providerAvailable?'Routeprovider gereed':'Echte routeprovider niet aangesloten'}</div></header>
 <div class="oc-layout"><form class="oc-filters" data-filter-form><section class="oc-section"><h3>1 · Beginpunt & bron</h3>${select('Routebron','sourceKind',hideOriginalInputs?{new:'Nieuwe route',ride:'Eerder gereden route',combine:'Routes combineren'}:{new:'Nieuwe route',ride:'Eerder gereden route',gpx:'Eigen GPX-route',combine:'Routes combineren'},'new')}<div data-prior hidden>${select('Bewerking','priorAction',{repeat:'Herhalen',edit:'Bewerken',combine:'Combineren'},'repeat')}<label class="oc-field"><span>Toegestane eerdere buitenroutes</span><select name="priorIds" multiple size="3"></select></label><p class="oc-hint" data-prior-hint></p></div>
 <div class="oc-row">${field('Start lengtegraad','startLon','','type="number" step="any" min="-180" max="180" required')}${field('Start breedtegraad','startLat','','type="number" step="any" min="-90" max="90" required')}</div><p class="oc-hint">Kaart-/plaatszoeker volgt zodra de provider is aangesloten. Geen huidige locatie gebruikt.</p><div data-turnaround hidden><div class="oc-row">${field('Keerpunt lengtegraad','turnLon','','type="number" step="any" min="-180" max="180"')}${field('Keerpunt breedtegraad','turnLat','','type="number" step="any" min="-90" max="90"')}</div></div></section>
 <section class="oc-section"><h3>2 · Afstand & ondergrond</h3><div data-distance>${slider('Gewenste afstand','distanceKm',D.distanceKm,25,200,5,' km')}</div>${slider('Gemiddelde snelheid','averageSpeedKmh',D.averageSpeedKmh,15,45,1,' km/u')}${select('Ondergrond','surfacePreference',{paved:'Verhard',any:'Gemengd',unpaved:'Onverhard'},D.surfacePreference)}${checkbox('Vermijd veerponten','avoidFerries',D.avoidFerries)}${checkbox('Maximaliseer hoogtemeters','maximizeElevation',D.maximizeElevation)}</section>
 <section class="oc-section"><h3>3 · Wind & vertrek</h3>${select('Windstrategie','windStrategy',winds,D.windStrategy)}${field('Vertrek (datum, tijd en UTC-offset)','departureAt','','placeholder="2026-12-24T10:00:00+01:00"')}<div class="oc-row">${field('Eerder (min)','beforeMinutes','60','type="number" min="0" max="1440" step="15"')}${field('Later (min)','afterMinutes','180','type="number" min="0" max="1440" step="15"')}</div><p class="oc-hint">Exact startvenster met minuten, tijdzone en daglicht; voorspelling vereist.</p></section>
 <details class="oc-section oc-advanced" open><summary>4 · Vorm & avontuur</summary><div data-shape>${select('Vorm','shape',names,D.shape)}</div>${slider('Buiging heen','bendingOutbound',D.bendingOutbound,0,45)}${slider('Buiging terug','bendingInbound',D.bendingInbound,0,45)}${slider('Avontuur heen','randomnessOutbound',D.randomnessOutbound,0,10)}${slider('Avontuur terug','randomnessInbound',D.randomnessInbound,0,10)}${checkbox('Nieuwe wegen ontdekken','discoverNew',false)}${slider('Gewenst aandeel nieuw','newRoadTargetPct',30,0,100,5,'%')}<details><summary>Controlegrenzen</summary>${slider('Afstandstolerantie','distanceTolerancePct',10,0,50,5,'%')}${slider('Minimaal verhard','minPavedPct',90,0,100,5,'%')}${slider('Minimaal onverhard','minUnpavedPct',70,0,100,5,'%')}</details></details>
 <div class="oc-submit"><button type="submit" class="oc-primary" data-submit ${providerAvailable?'':'disabled'}>Bereken routes</button>${allowSyntheticPreview?'<button type="button" class="oc-secondary" data-demo>Voorbeeldmodus openen</button>':''}<p class="oc-error" role="alert" data-error></p></div></form>
 <main class="oc-results"><div class="oc-intro" data-banner><p class="oc-kicker">Routevergelijking</p><h3>Ontdek de route die bij je past</h3><p>Afstand, hoogte, wegdek, wind en verwacht vertrekvenster. Een niet-geverifieerde route is nooit klaar om te rijden.</p></div><div data-empty class="oc-empty"><span class="oc-empty-icon">↗</span><h3>Nog geen routes berekend</h3><p>${providerAvailable?'Kies je wensen en bereken routes.':esc(NEW_ROAD_SETUP.message)}</p></div><section data-results hidden><div class="oc-result-head"><h3>Vergelijk alternatieven</h3><span data-count aria-live="polite"></span></div><div class="oc-cards" data-cards></div><div data-details class="oc-detail"></div></section></main></div></section>`;
 const form=container.querySelector('[data-filter-form]'),get=name=>form.elements.namedItem(name),prior=container.querySelector('[data-prior]'),results=container.querySelector('[data-results]'),empty=container.querySelector('[data-empty]'),error=container.querySelector('[data-error]');
 function setPrior(){
  const kind=get('sourceKind').value;
  prior.hidden=kind==='new';get('priorIds').multiple=kind==='combine';
  get('priorIds').innerHTML=rows.filter(r=>kind!=='ride'||r.source==='owner-original-file').map(r=>`<option value="${attr(r.id)}">${esc(r.name)} · ${number(r.distanceKm,1)} km</option>`).join('');
  container.querySelector('[data-prior-hint]').textContent=rows.length?'Selecteer een route met toegestane originele GPS. Het bronbestand blijft ongewijzigd.':'Geen toegestane originele buitenroutes beschikbaar. Importeer eerst een eigen GPS-bestand.';
 }
 function setWind(){
  const custom=get('windStrategy').value==='custom';
  container.querySelector('[data-turnaround]').hidden=!custom;container.querySelector('[data-distance]').hidden=custom;container.querySelector('[data-shape]').hidden=custom;
 }
 function showDetail(){
  const r=candidates.find(x=>x.id===selectedId);if(!r)return;
  const a=assessments.find(x=>x.id===r.id);
  const target=new Date('2026-12-24T10:00:00+01:00').toISOString();
  const geometry=compileOutdoorRoute(r.geometryCoordinates,{speedKmh:lastIntent.filters.averageSpeedKmh});
  const forecastWindows=createStartWindows({targetStart:lastIntent.departureAt??target,beforeMinutes:lastOptions.beforeMinutes,afterMinutes:lastOptions.afterMinutes,stepMinutes:30});
  const wx=rankForecastWindows(forecastWindows.map(window=>fixtureWeather(geometry,window,lastIntent.filters.windStrategy,r.fixtureWindStrength)));
  const warnings=[...a.rejected,...a.unknown];
  container.querySelector('[data-details]').innerHTML=`<div class="oc-detail-head"><div><p class="oc-kicker">Geselecteerd · ${r.synthetic?'synthetisch voorbeeld':'concept'}</p><h3>${esc(r.title)}</h3></div><span class="oc-status">Niet exporteerbaar / geen echte route</span></div><div class="oc-detail-grid"><div><h4>Routepreview (schematisch)</h4><div class="oc-detail-map">${shapeSvg(r.previewPoints,r.color)}</div></div><div><h4>Hoogteprofiel (fictief)</h4><div class="oc-profile">${profileSvg(r.profile)}</div><p>Verhard ${number(r.surface.pavedPct)}% · Onverhard ${number(r.surface.unpavedPct)}% · Onbekend ${number(r.surface.unknownPct)}%</p><p>Wind: heen ${number(r.windFirstHalfHeadwindKmh,1)} km/u, terug ${number(r.windSecondHalfHeadwindKmh,1)} km/u (tegenwind +).</p>${warnings.length?`<p class="oc-warn">${esc(warnings.map(w=>warningLabels[w]??w).join(' · '))}</p>`:''}</div></div><div class="oc-window"><h4>Vertrekvenster (fictieve weerswaarden)</h4><div class="oc-window-grid">${wx.slice(0,5).map(w=>`<div><b>${number(w.score,1)}/10</b><span>${esc(readSafeDate(w.window.startAt))}</span></div>`).join('')}</div></div><p class="oc-hint">Voorbeeldgeometrie en weer zijn verzonnen om het scherm te testen. Geen GPX-export, routeprovider of locatieverkeer in deze modus.</p>`;
 }
 function renderCandidates(){
  results.hidden=false;empty.hidden=true;container.querySelector('[data-count]').textContent=candidates.length+' fictieve alternatieven';const cards=container.querySelector('[data-cards]');
  cards.innerHTML=assessments.map(a=>candidateCard(candidates.find(c=>c.id===a.id),a,selectedId)).join('');showDetail();
 }
 form.addEventListener('input',event=>{const el=event.target;if(el.matches('input[type="range"]')){const output=container.querySelector(`[data-value-for="${el.name}"]`);if(output)output.textContent=el.value+(el.dataset.unit||'');}});
 form.addEventListener('change',event=>{if(event.target.name==='sourceKind')setPrior();if(event.target.name==='windStrategy')setWind();});
 container.addEventListener('click',event=>{const demoButton=event.target.closest('[data-demo]');if(demoButton){
   demo=!demo;rows=demo?dummyRows:realRows;get('sourceKind').value='new';setPrior();demoButton.textContent=demo?'Voorbeeldmodus sluiten':'Voorbeeldmodus openen';
   container.querySelector('[data-provider]').textContent=demo?'SYNTHETISCH · geen echte routes':providerAvailable?'Routeprovider gereed':'Echte routeprovider niet aangesloten';
   container.querySelector('[data-banner]').classList.toggle('oc-demo',demo);get('startLon').value=demo?'0':'';get('startLat').value=demo?'0':'';get('departureAt').value=demo?'2026-12-24T10:00:00+01:00':'';container.querySelector('[data-submit]').disabled=!demo&&!(providerAvailable&&typeof onSubmit==='function');error.textContent='';results.hidden=true;empty.hidden=false;
   if(demo)form.requestSubmit();return;
 }const button=event.target.closest('[data-candidate]');if(button){selectedId=button.dataset.candidate;renderCandidates();}});
 form.addEventListener('submit',async event=>{event.preventDefault();error.textContent='';try{
   const {intent,options}=normalizeCreatorForm(new FormData(form),rows);lastIntent=intent;lastOptions=options;
   if(demo){candidates=buildSyntheticCandidates(intent);assessments=rankRouteCandidates(intent,candidates);selectedId=assessments[0].id;renderCandidates();}
   else if(providerAvailable&&typeof onSubmit==='function'){await onSubmit({intent,options});}
   else error.textContent='Echte routeprovider ontbreekt. Geen route berekend.';
 }catch(e){error.textContent=e.message||'Controleer de routekeuze.';}});
 setPrior();setWind();
 return {destroy(){container.replaceChildren();}};
}

/** Actual Explore hub can offer owner-loaded GPS planning independently of a missing external route provider. */
export function mountOutdoorRouteCreator(container,opts={}){
 if(typeof opts.getLoadedGeometries!=='function'||typeof opts.getOwner!=='function'||!opts.ownerId)return mountOutdoorRouteCreatorBase(container,opts);
 const doc=container.ownerDocument,win=doc.defaultView,host=doc.createElement('div'),navigation=doc.createElement('nav');
 navigation.className='okr-mode-nav';navigation.setAttribute('aria-label','Routecreator modus');
 const local=doc.createElement('button'),general=doc.createElement('button'),offline=doc.createElement('button'),original=doc.createElement('button');local.type=general.type=offline.type=original.type='button';local.className=general.className=offline.className=original.className='oc-secondary';local.textContent='Mijn bekende GPS-wegen';general.textContent=opts.allowSyntheticPreview===true?'Routecreator / voorbeeld':'Nieuwe route plannen';offline.textContent='Offline regio Delft (proef)';original.textContent='Eigen GPX (lokaal)';
 navigation.append(...(opts.hideOriginalInputs===true?[general]:[local,general]));if(opts.allowOfflineOsmRegion===true)navigation.append(offline);if(opts.hideOriginalInputs!==true&&(opts.allowOwnerOriginalGpx===true||opts.allowOfflineOsmRegion===true))navigation.append(original);container.replaceChildren(navigation,host);
 let current=null,dead=false,modeToken=0;
 function show(mode){const known=mode===true,offlineMode=mode==='offline'&&opts.allowOfflineOsmRegion===true,originalMode=mode==='original'&&(opts.allowOwnerOriginalGpx===true||opts.allowOfflineOsmRegion===true);if(dead||opts.getOwner()!==opts.ownerId){destroy();return;}const thisMode=++modeToken;current?.destroy();current=null;host.replaceChildren();
   local.setAttribute('aria-pressed',String(known));general.setAttribute('aria-pressed',String(!known&&!offlineMode&&!originalMode));offline.setAttribute('aria-pressed',String(offlineMode));original.setAttribute('aria-pressed',String(originalMode));
   if(offlineMode){host.textContent='Private offline regioplanner laden...';void import('./outdoor-offline-region-panel.mjs').then(m=>{if(dead||thisMode!==modeToken||opts.getOwner()!==opts.ownerId)return;current=m.mountOfflineRegionPanel(host,{ownerId:opts.ownerId,getOwner:opts.getOwner});}).catch(()=>{if(!dead&&thisMode===modeToken)host.textContent='Private regiobron niet beschikbaar.';});return;}current=originalMode?mountOwnerOriginalGpxPanel(host,{ownerId:opts.ownerId,getOwner:opts.getOwner}):known?mountKnownRoadPanel(host,{ownerId:opts.ownerId,getOwner:opts.getOwner,getLoadedGeometries:opts.getLoadedGeometries,onExit:()=>show(false)}):mountOutdoorRouteCreatorBase(host,{...opts,onChooseKnown:()=>show(true),onChooseOriginal:opts.allowOwnerOriginalGpx===true||opts.allowOfflineOsmRegion===true?()=>show('original'):null});
 }
 function destroy(){if(dead)return;dead=true;modeToken++;win.removeEventListener('vride-auth-state-changing',destroy);win.removeEventListener('pagehide',destroy);current?.destroy();current=null;container.replaceChildren();}
 local.onclick=()=>show(true);general.onclick=()=>show(false);offline.onclick=()=>show('offline');original.onclick=()=>show('original');win.addEventListener('vride-auth-state-changing',destroy);win.addEventListener('pagehide',destroy);
 show(false);return {destroy};
}
