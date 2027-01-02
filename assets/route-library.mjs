import {etaBasisLabel} from './route-eta.mjs?v=4';
import {resolveSimulatedContinuation,PRECOMPOSED_LABEL} from './simulated-continuations.mjs?v=1';
import {betaRouteGroups,mountBetaPreview} from './beta-route-preview.mjs?v=3';
import {filterLibraryRoutes,isRideSelectionOption,isTimeTrialRoute,routeCollectionRows,ROUTE_COLLECTIONS,SPECIAL_HIGHLIGHTS} from './route-library-data.mjs?v=28';
import {catalogueKindOf,landscapeAssessment,landscapeStars} from './route-landscape-rating.mjs';
import {ROUTE_COUNTRIES,routeFlagMarkup} from './route-countries.mjs?v=6';
import {quickPacerMarkup,readQuickPacers,changeQuickPacers,quickPacerPreset,focusQuickPacerAction} from './quick-pacers.mjs?v=3';
import {TIME_TRIAL_CATEGORIES,timeTrialGroups,timeTrialRecordFor,formatTimeTrialTime} from './time-trial-support.mjs?v=2';
import {isSwiftRoute} from './swift-street-layout.mjs?v=1';


const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(n,d=0)=>Number.isFinite(n)?new Intl.NumberFormat('nl-NL',{maximumFractionDigits:d}).format(n):'—';
import {routeEditorial} from './route-editorial.mjs?v=4';
import {ALBULA_ATTRIBUTION_HTML,isAlbulaGeographicSource} from './albula-runtime/attribution.mjs';
export function mergeStandaloneRouteRows(items,standaloneRows){return [...new Map([...(Array.isArray(items)?items:[]),...(Array.isArray(standaloneRows)?standaloneRows:[])].map(route=>[route.id,route])).values()];}
export function routeSourceCredits(route){
 if(isAlbulaGeographicSource(route))return ALBULA_ATTRIBUTION_HTML;
 const link=(url,label)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
 const osm=link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors · ODbL');
 const ign=link('https://geoservices.ign.fr/','© IGN · Licence Ouverte');
 if(route?.originKey==='limburg-matrix')return [osm,link('/assets/limburg-matrix/NOTICE.html','Bronnen en licenties')].join(' · ');
 if(route?.originKey==='siena-native')return [osm,link('https://doi.org/10.13127/tinitaly/1.1','INGV TINITALY 1.1'),link('/assets/siena-native-NOTICE.html','Bronnen en licenties')].join(' &middot; ');
 if(route?.originKey==='simulated-route'){
  const map=route.betaPackage==='france'?ign:['coast','sellaronda'].includes(route.betaPackage)?osm:'';
  return [map,link('https://www.copernicus.eu/en/access-data/copernicus-services','Copernicus WorldDEM-30'),link('/assets/simulated-routes/NOTICE.md','Bronnen en licenties')].filter(Boolean).join(' · ');
 }
 if(typeof route?.geographicSource==='string'&&route.geographicSource.includes('ign-osm'))
  return [osm,ign,link('/assets/ventoux-runtime/NOTICE.md','Bronnen en licenties')].join(' · ');
 return '';
}
import {routeDistanceLabel,routeProfileStationLabel} from './route-distance-format.mjs?v=1';
export {routeDistanceLabel};
const maps={collection:Object.fromEntries(ROUTE_COLLECTIONS.map(({id,name})=>[id,name])),terrain:{flat:'Vlak',hills:'Heuvelachtig',mountain:'Bergachtig'},surface:{road:'Verhard',mixed:'Gemengd',gravel:'Grind',trail:'Singletrack',sand:'Zand'},type:{circuit:'Ronde',collection:'Combinatieroute',standalone:'Losse rit',segment:'Traject','time-trial':'Tijdrit',climb:'Beklimmingen'},direction:{up:'Beklimming',down:'Afdaling'},duration:{short:'Korter dan 30 min',middle:'30–60 min',long:'Meer dan 60 min',unknown:'Duur onbekend'}};
const seconds=r=>Number.isFinite(r.estimatedSeconds)&&r.estimatedSeconds>0?r.estimatedSeconds:null;
const etaBasis=r=>seconds(r)===null?'':etaBasisLabel(r.estimateBasis??(r.estimateQuality==='personal'?'profile':'standard'),globalThis.window?.ICSA_I18N?.language||'nl');
export function orderRoutesByEta(rows, order) {
 if(order==='landscape-desc')return rows.slice().sort((a,b)=>(landscapeAssessment(b).stars??0)-(landscapeAssessment(a).stars??0)||String(a.name).localeCompare(String(b.name),'nl'));
 if(order!=='eta-asc'&&order!=='eta-desc')return rows;
 const sign=order==='eta-asc'?1:-1;
 // Unknown estimates stay last in both directions. Equal exact times retain the catalogue order.
 return rows.slice().sort((a,b)=>{
  const x=seconds(a), y=seconds(b);
  return x===null?(y===null?0:1):y===null?-1:sign*(x-y);
 });
}
function landscapeMarkup(route,detail=false){
 const score=landscapeAssessment(route),rating=score.stars;
 if(rating===null)return '<span class="rl-landscape-unknown">Landschapsscore onbekend</span>';
 const label='Landschap '+rating+' van 5 sterren';
 const stars='<span class="rl-landscape-stars" aria-label="'+label+'">'+landscapeStars(rating)+'</span>';
 if(!detail)return '<span class="rl-landscape-rating">'+stars+' <span>Landschap</span></span>';
 const relief=score.reliefMeters===null?'hoogteprofiel onbekend':Math.round(score.reliefMeters)+' m hoogteverschil';
 return '<section class="rl-panel rl-landscape-detail"><h4>Landschap '+stars+'</h4><p>'+escape(score.features.join(' · '))+' · '+escape(relief)+'</p></section>';
}
function duration(r) {
 const s=seconds(r); if(s===null)return 'Onbekend';
 const min=Math.round(s/60);
 return 'ca. '+(min<60?min+' min':Math.floor(min/60)+' u'+(min%60?' '+min%60+' min':''));
}
function etaRibbon(r) {
 const value=seconds(r);
 const text=value===null?'Duur onbekend':duration(r);
 return '<span class="rl-eta-ribbon'+(value===null?' rl-eta-unknown':'')+'"'+(value===null?'':' data-rl-eta="'+value+'"')+'><span class="rl-sr-only">'+(value===null?'':'Geschatte duur: ')+'</span>'+escape(text)+'</span>';
}
const readable=(key,v)=>maps[key]?.[v]||'Onbekend';
const catalogueLabels={full:'Volledige route',climb:'Klim',descent:'Afdaling',combination:'Combinatie','point-to-point':'Van A naar B'};
maps.country={...ROUTE_COUNTRIES,'world-tour':'World Tour (virtueel)',unassigned:'Geen geografische referentie'};
const flagEmoji=code=>/^[A-Z]{2}$/.test(code)?String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt(0))):'';
export const MIN_RECOMMENDED_METERS=8000;
export const isShortCatalogueRoute=route=>Number.isFinite(route?.distanceMeters)&&route.distanceMeters<MIN_RECOMMENDED_METERS;
// Papendal is the one intentional exception: its one-kilometre circuit is a training speciality.
export const isRecommendedLength=route=>route?.id==='track-one'||Number.isFinite(route?.distanceMeters)&&route.distanceMeters>=MIN_RECOMMENDED_METERS;
export function groupLibraryRoutes(rows,{deferShort=false}={}){
 const timed=rows.filter(isTimeTrialRoute),other=rows.filter(r=>!isTimeTrialRoute(r));
 const groups=[...betaRouteGroups(other),...(timed.length?[{key:'time-trials',label:'Tijdritten',rows:timed}]:[])];
 const short=[],unmeasured=[];
 const result=groups.map(group=>({...group,rows:group.rows.filter(route=>{
  const prominent=group.key==='simulated'||group.key==='recommended';
  if(isShortCatalogueRoute(route)&&route.id!=='track-one'&&(prominent||deferShort)){short.push(route);return false;}
  if(prominent&&!isRecommendedLength(route)){unmeasured.push(route);return false;}
  return true;
 })})).filter(group=>group.rows.length);
 if(unmeasured.length)result.push({key:'unmeasured',label:'Vrij rijden en losse ritten',rows:unmeasured});
 if(short.length)result.push({key:'short',label:'Korte ritten · minder dan 8 km',rows:short});
 return result;
}
export function betaCardLabels(route){
 if(route?.originKey!=='beta-preview')return null;
 const kind={full:'Volledige route',segment:'Traject',combination:'Combinatie'}[route.betaKind]||'Bronroute';
 return {kind,availability:route.betaRideDemo?'Demorit beschikbaar':route.betaPreviews?.length?'3D beschikbaar':'Bronkaart beschikbaar'};
}
const bounds=[['Afstand','minDistance','maxDistance','km'],['Klimmeters','minAscent','maxAscent','m'],['Steilste stijging','minGrade','maxGrade','%']];
const fields={country:'Land',view:'Routetype',scenery:'Minimaal landschap',collection:'Collectie',q:'Zoekterm',minDistance:'Afstand vanaf',maxDistance:'Afstand tot',minAscent:'Klimmeters vanaf',maxAscent:'Klimmeters tot',minGrade:'Helling vanaf',maxGrade:'Helling tot',duration:'Duur',terrain:'Terrein',surface:'Ondergrond',type:'Rittype',direction:'Richting'};
maps.view={climb:'Klimmen',descent:'Afdalingen',combination:'Combinaties','point-to-point':'Van A naar B','time-trial':'Tijdritten'};
maps.scenery={1:'1 ster',2:'2 sterren',3:'3 sterren',4:'4 sterren',5:'5 sterren'};
const quickGroups=[
 ['Geschatte duur','duration',[['short','<30 min'],['middle','30–60 min'],['long','>60 min']]],
 ['Terrein en richting','terrain',[['flat','Vlak'],['hills','Heuvelachtig'],['mountain','Bergachtig'],['down','Afdaling']]]
];
const quickIcons={duration:'M12 8v5l3 2 M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16 M9 2h6',flat:'M3 14h18',hills:'M3 15q4-8 9-3t9-1',mountain:'M3 17l5-8 3 4 4-8 6 12',down:'M4 6l12 10m-5 0h5v-5'};
const quickIcon=k=>'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+quickIcons[k]+'"/></svg>';
const quickButton=(group,value,label)=>{
 const key=value==='down'?'direction':group;
 return '<button type="button" class="rl-quick" data-rl-quick="'+key+'" data-rl-value="'+value+'" aria-pressed="false">'+quickIcon(group==='duration'?'duration':value)+'<span>'+escape(label)+'</span></button>';
};
export function toggleQuickRouteFilter(state,key,value){
 const group=quickGroups.find(([,k,options])=>options.some(([code])=>code===value&&(code==='down'?'direction':k)===key));
 if(!group)return null;
 const next={[key]:state[key]===value?'':value};
 if(next[key]&&key==='terrain'&&state.direction==='down')next.direction='';
 if(next[key]&&key==='direction')next.terrain='';
 return next;
}
export function quickRouteFilterPressed(state,key,value){return state[key]===value;}
function libraryConnections(route,routes){
 const ids=route?.rideOptions?.connectionIds;
 if(route?.startable===false||!Array.isArray(ids))return [];
 if(route.originKey==='simulated-route')return [...new Set(ids)].map(id=>resolveSimulatedContinuation(routes,route.id,id)?.selectedSimulation).filter(Boolean);
 return [...new Set(ids)].map(id=>routes.find(candidate=>id!==route.id&&candidate.id===id&&candidate.startable!==false)).filter(Boolean);
}
export function normalizeRouteRideOptions(route,routes,raw={}){
 const combination=libraryConnections(route,routes).find(candidate=>candidate.id===raw.combineRouteId);
 const canSetRoundGoal=route?.startable!==false&&Boolean((combination??route)?.rideOptions?.canSetRoundGoal===true);
 const goal=Number(raw.roundGoal);
 const hasGoal=raw.roundGoalEnabled===true&&canSetRoundGoal;
 const roundGoal=hasGoal&&Number.isInteger(goal)&&goal>=1&&goal<=99?goal:null;
 return {canSetRoundGoal,invalidRoundGoal:hasGoal&&roundGoal===null,
  roundGoal,afterGoal:roundGoal!==null&&raw.afterGoal==='stop'?'stop':'continue',combineRouteId:combination?.id??null};
}
/** Restore only validated choices after the devices step, not stale or unavailable combinations. */
export function restoreRouteRideOptions(route,routes,completed={}){const normalized=normalizeRouteRideOptions(route,routes,{roundGoalEnabled:Number.isInteger(completed.roundGoal),roundGoal:completed.roundGoal,afterGoal:completed.afterGoal,combineRouteId:completed.combineRouteId});return {roundGoalEnabled:normalized.roundGoal!==null,roundGoal:normalized.roundGoal??1,afterGoal:normalized.afterGoal,combineRouteId:normalized.combineRouteId};}
export function resolveRoutePlanPreview(route,routes,raw={}){
 const id=normalizeRouteRideOptions(route,routes,raw).combineRouteId;
 return routes.find(candidate=>candidate.id===id)??route;
}
export function routeLapGoalSummary(route,routes,raw={}){
 const plan=normalizeRouteRideOptions(route,routes,raw),active=resolveRoutePlanPreview(route,routes,raw);
 if(!plan.canSetRoundGoal||raw.roundGoalEnabled!==true)return null;
 if(plan.invalidRoundGoal)return {invalid:true};
 const count=plan.roundGoal,perLap=active?.durationPerLap===true;
 const total=(v)=>perLap&&Number.isFinite(v)&&v>=0?v*count:null;
 return {invalid:false,count,afterGoal:plan.afterGoal,distanceMeters:total(active?.distanceMeters),ascentMeters:total(active?.ascentMeters),estimatedSeconds:total(seconds(active)),routeId:active?.id??null,...(active?.estimateBasis?{estimateBasis:active.estimateBasis}:{})};
}
function lapGoalSummaryMarkup(route,routes,raw){
 const plan=routeLapGoalSummary(route,routes,raw);
 if(!plan)return '';
 if(plan.invalid)return '<p class="rl-plan-note">Kies 1 t/m 99 volledige rondes.</p>';
 const dist=Number.isFinite(plan.distanceMeters)?routeDistanceLabel(plan.distanceMeters):'Onbekend';
 const climb=Number.isFinite(plan.ascentMeters)?'+'+number(plan.ascentMeters)+' m':'Onbekend';
 return '<div class="rl-goal-total"><b>'+escape((plan.afterGoal==='stop'?'Geplande rit':'Tussendoel')+' · '+plan.count+' '+(plan.count===1?'ronde':'rondes'))+'</b><div class="rl-goal-metrics"><span><strong>'+escape(dist)+'</strong><small>Totale afstand</small></span><span><strong>'+escape(climb)+'</strong><small>Totaal klimmen</small></span><span><strong>'+escape(duration({estimatedSeconds:plan.estimatedSeconds}))+'</strong><small>Geschatte duur</small></span></div><p class="rl-plan-note">'+(plan.afterGoal==='stop'?'Je rit eindigt bij dit doel.':'Na dit doel rijd je verder; dit is geen geschatte eindtijd.')+(etaBasis(plan)?' '+escape(etaBasis(plan))+'.':'')+'</p></div>';
}
function rideOptionsMarkup(route,routes,raw){
 if(route.startable===false)return '';
 const connected=libraryConnections(route,routes), state=normalizeRouteRideOptions(route,routes,raw);
 const precomposed=route.originKey==='simulated-route';
 if(!state.canSetRoundGoal&&!connected.length)return '';
 const goalOn=raw.roundGoalEnabled===true&&state.canSetRoundGoal, goal=Number(raw.roundGoal);
 return '<fieldset class="rl-ride-plan"><legend>Jouw rit</legend>'+
  (connected.length?'<label class="rl-ride-combo">'+(precomposed?PRECOMPOSED_LABEL:'Doorrijden / combineren')+'<select data-rl-combine><option value="">Alleen '+escape(route.name)+'</option>'+
   connected.map(r=>'<option value="'+escape(r.id)+'"'+(state.combineRouteId===r.id?' selected':'')+'>'+escape(r.name+(Number.isFinite(r.distanceMeters)?' · '+routeDistanceLabel(r.distanceMeters):''))+'</option>').join('')+
   '</select></label><p class="rl-plan-note" role="status">'+(precomposed?'De volledige samengestelde route wordt bij de start geladen; er is geen live afslag of wissel van route.':'Alleen routes die via bestaande wegen aansluiten staan hier.')+'</p>':'')+
  '<div class="rl-lap-plan"'+(state.canSetRoundGoal?'':' hidden')+'><label class="rl-goal-toggle"><input data-rl-goal-enabled type="checkbox"'+(goalOn?' checked':'')+'> Rondedoel instellen</label>'+
  '<div class="rl-lap-fields"'+(goalOn?'':' hidden')+'><label>Aantal rondes<input data-rl-goal type="number" min="1" max="99" step="1" required value="'+(Number.isFinite(goal)?goal:1)+'"></label>'+
  '<label>Na je doel<select data-rl-after><option value="continue">Doorrijden</option><option value="stop"'+(raw.afterGoal==='stop'?' selected':'')+'>Rit beëindigen</option></select></label></div><div data-rl-lap-summary role="status" aria-live="polite">'+lapGoalSummaryMarkup(route,routes,raw)+'</div></div></fieldset>';
}
const ROUTE_WEATHERS={golden:'Zonnig',clear:'Onbewolkt',lightCloud:'Licht bewolkt',partlyCloudy:'Half bewolkt',overcast:'Bewolkt',drizzle:'Motregen',lightRain:'Lichte regen',rain:'Zware regen',storm:'Onweer',lightHail:'Lichte hagel',hail:'Hagel',heavyHail:'Zware hagel',mist:'Mist',cloudRide:'In de wolken',random:'Eenmalig willekeurig',cycling:'Wisselend'};
const ROUTE_WINDS={north:'Noord',east:'Oost',south:'Zuid',west:'West',random:'Wisselend'};
export function normalizeQuickRideSettings(raw={},capabilities={}){
 const bft=typeof raw.windBeaufort==='number'||(typeof raw.windBeaufort==='string'&&raw.windBeaufort.trim())?Number(raw.windBeaufort):NaN;
 const windBeaufort=Number.isInteger(bft)&&bft>=0&&bft<=7?bft:null;
 const weather=(Object.hasOwn(ROUTE_WEATHERS,raw.weather)||(capabilities.allowStarry&&raw.weather==='starry'))?raw.weather:null;
 const worldWindFrom=windBeaufort!==0&&Object.hasOwn(ROUTE_WINDS,raw.worldWindFrom)?raw.worldWindFrom:null;
 const peloton=capabilities.allowPeloton&&typeof raw.peloton==='boolean'?raw.peloton:null;
 const pacers=capabilities.allowPacers&&peloton!==true&&typeof raw.pacers==='boolean'?raw.pacers:null;
 return {weather,windBeaufort,worldWindFrom,peloton,pacers,...(capabilities.allowPacers&&peloton!==true&&Array.isArray(raw.pacerProfiles)?{pacerProfiles:raw.pacerProfiles}:{})};
}
const quickOptions=(options,value)=>Object.entries(options).map(([id,label])=>'<option value="'+id+'"'+(String(value)===id?' selected':'')+'>'+label+'</option>').join('');
function quickPacerControls(input,allowed){
 return {
  toggle:'<label><input data-rl-pacers type="checkbox"'+(allowed&&input.pacers?' checked':'')+(allowed?'':' disabled')+'> Pacers</label>',
  details:(allowed?'':'<p class="rl-plan-note" data-rl-pacers-note>Schakel eerst een pacer in bij de uitgebreide ritinstellingen.</p>')+
   (allowed?quickPacerMarkup(input.pacerProfiles,{disabled:false}):'')
 };
}
function quickRideMarkup(route,defaults,available,raw,open){
 if(route.startable===false||!available)return '';
 const input={...defaults,...raw}, enabled=Number(input.windBeaufort)>0;
 const allowPeloton=defaults.allowPeloton===true, racing=allowPeloton&&input.peloton===true;
 const pacerControls=racing?{toggle:'',details:''}:quickPacerControls(input,defaults.allowPacers===true);
 const weather=defaults.allowStarry?{...ROUTE_WEATHERS,starry:'Sterrennacht'}:ROUTE_WEATHERS;
 return '<details class="rl-ride-options"'+(open?' open':'')+'><summary>Snel instellen vóór je start</summary><div class="rl-ride-options-grid">'+
  '<label>Weer<select data-rl-weather>'+quickOptions(weather,input.weather)+'</select></label>'+
  '<label>Windkracht<select data-rl-wind-level>'+quickOptions(Object.fromEntries(Array.from({length:8},(_,n)=>[n,n===0?'Windstil':n+' Bft'])),input.windBeaufort)+'</select></label>'+
  '<label>Wind uit<select data-rl-wind-direction'+(enabled?'':' disabled')+'>'+quickOptions(ROUTE_WINDS,input.worldWindFrom)+'</select></label>'+
  (allowPeloton?'<label><input data-rl-peloton type="checkbox"'+(racing?' checked':'')+'> Peloton (wedstrijdmodus)</label>':'')+
  '<div data-rl-pacer-toggle style="display:contents">'+pacerControls.toggle+'</div></div>'+
  '<div data-rl-pacer-details>'+pacerControls.details+'</div></details>';
}
function betaMap(r){
 const parts=r.mapParts||[],pts=parts.flat();if(pts.length<2)return routeProfileArt(r);
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(1,Math.max(...xs)-x0),h=Math.max(1,Math.max(...ys)-y0),scale=Math.min(244/w,108/h);
 const at=p=>[Math.round(140+(p[0]-x0-w/2)*scale),Math.round(68+(p[1]-y0-h/2)*scale)];const start=at(pts[0]),end=at(pts.at(-1));
 return '<svg viewBox="0 0 280 136" role="img" aria-label="'+(r.originKey==='simulated-route'?'Bronkaart van de virtuele rijroute':'Volledige bronroute, onderbroken waar verbinding onzeker is')+'">'+parts.map(part=>'<polyline class="rl-map-line" points="'+part.filter((_,i)=>i%Math.max(1,Math.ceil(pts.length/1600))===0||i===part.length-1).map(p=>at(p).join(',')).join(' ')+'"/>').join('')+'<circle class="rl-map-start" cx="'+start[0]+'" cy="'+start[1]+'" r="4"/><circle class="rl-map-end" cx="'+end[0]+'" cy="'+end[1]+'" r="3"/></svg>';
}
function betaDetail(r){
 const options=r.betaPreviews?.map(p=>'<button type="button" class="rl-primary" data-rl-preview="'+escape(p.id)+'">'+(r.betaRideDemo?'Rijd demorit · ':'Bekijk in 3D · ')+escape(p.label)+'</button>').join('');
 const covered=r.coverage?.map(c=>'<div class="rl-beta-coverage"><strong>'+number(c.fromM/1000,2)+'–'+number(c.toM/1000,2)+' km</strong><span>'+escape(c.status==='visual'?'Visueel':'Nog in aanleg')+' · '+escape(c.reason)+'</span></div>').join('');
 return '<section class="rl-panel rl-beta-info"><h4>Beta · route in aanleg</h4><p>'+ (r.betaRideDemo?'Rijd zelf de volledige voorverkenning met instelbare demosnelheid. Het landschap is nog in aanleg. Geen trainer, weerstand, Strava of ritopslag.':'Bekijk de volledige bronkaart en de beschikbare 3D-beelden. Dit is geen volledige trainingsrit: er wordt geen trainer gekoppeld, weerstand ingesteld of activiteit opgeslagen. Onzekere verbindingen worden niet ingevuld.') +'</p><div class="rl-beta-actions">'+(options||'<p>3D-beelden volgen; de bronkaart is nu beschikbaar.</p>')+'</div><div class="rl-beta-viewer" data-rl-preview-host aria-busy="false" hidden></div><h4>Dekking</h4>'+covered+'<h4>Bronnen</h4><ul>'+r.betaSources.map(s=>'<li>'+escape(s.product)+' · '+escape(s.license)+' · '+escape(s.attribution)+' <a href="'+escape(s.sourceOffer)+'" target="_blank" rel="noopener noreferrer">Bron</a></li>').join('')+'</ul>'+(r.betaSourceOffer?'<p><a href="/assets/beta-route-packages/'+escape(r.betaPackage)+'/'+escape(r.betaSourceOffer)+'" target="_blank" rel="noopener noreferrer">Machineleesbaar bronaanbod</a></p>':'')+'</section>';
}
function miniMap(route){if(route.originKey==='beta-preview')return betaMap(route);
 if(['simulated-route','siena-native'].includes(route.originKey))return betaMap(route);
 const pts=route.map?.filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1]))||[];
 if(pts.length<2)return routeProfileArt(route);
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x0=Math.min(...xs),y0=Math.min(...ys);
 const w=Math.max(1,Math.max(...xs)-x0),h=Math.max(1,Math.max(...ys)-y0),s=Math.min(244/w,108/h);
 const at=p=>[Math.round(140+(p[0]-x0-w/2)*s),Math.round(68+(p[1]-y0-h/2)*s)];
 const start=at(pts[0]),end=at(pts.at(-1)),step=Math.max(1,Math.floor(pts.length/510));
 const path=pts.filter((_,i)=>i%step===0||i===pts.length-1).map(p=>at(p).join(',')).join(' ');
 return '<svg viewBox="0 0 280 136" role="img" aria-label="Schematische routekaart"><path class="rl-contours" d="M-20 100 Q57 25 133 59 T302 11 M-20 117 Q56 40 127 77 T305 25 M-25 134 Q40 66 132 94 T312 55 M-16 71 Q47 3 126 36 T301 -10 M-20 154 Q54 80 135 116 T300 83"/><polyline class="rl-map-line" points="'+path+'"/><circle class="rl-map-start" cx="'+start[0]+'" cy="'+start[1]+'" r="4"/><circle class="rl-map-end" cx="'+end[0]+'" cy="'+end[1]+'" r="3"/></svg>';
}
const artworkCache=new WeakMap(),cardBodyCache=new WeakMap(),trialCardBodyCache=new WeakMap();
function cardArt(route){
 // This table may be populated with internally captured vRide views only. A
 // row or URL from a data feed is not proof of an authentic route picture.
 const asset=VERIFIED_VRIDE_PREVIEWS[route.id];
 if(!artworkCache.has(route))artworkCache.set(route,asset?'<img src="'+escape(asset.previewImage)+'" alt="" loading="lazy" decoding="async">':miniMap(route));
 return artworkCache.get(route);
}
const VERIFIED_VRIDE_PREVIEWS=Object.freeze(Object.create(null));
const collectionIcons={
 'amstel-gold-race':'M2 23l7-9 5 5 7-11 9 15 M3 26h26',
 albulapas:'M2 23l8-14 6 8 6-13 8 19 M3 26h26',
 'mont-ventoux':'M2 23l8-13 4 5 7-12 10 20 M17 10l4 4 4-4 M3 25h27',
 'dutch-coast':'M2 12c3-4 5-4 8 0s5 4 8 0 5-4 8 0 M2 18c3-4 5-4 8 0s5 4 8 0 5-4 8 0',
 alps:'M2 22L10 8l5 8 7-13 9 19 M18 10l4 4 4-4',
 'off-road':'M3 23L14 12l5 4 9-11 M4 17l3 3 M12 9l4 5 M22 7l4 5',
 specials:'M16 3l3.8 7.8 8.6 1.2-6.2 6.1 1.5 8.6-7.7-4.1-7.7 4.1 1.5-8.6-6.2-6.1 8.6-1.2z',
 marmotte:'M3 22l8-14 6 9 6-12 7 17 M4 25h25',
 world:'M16 3a12 12 0 1 0 0 24 12 12 0 0 0 0-24z M4 15h24 M16 3c-7 6-7 18 0 24 7-6 7-18 0-24z',
 sellaronda:'M3 19l7-10 5 7 6-12 8 15 M7 23c4 4 14 5 19-1 M22 22l4 0 0 4'
};
export function collectionArtwork(group){
 if(group.representative)return '<span class="rl-collection-map" aria-hidden="true">'+cardArt(group.representative)+'</span>';
 return '<svg class="rl-collection-icon" viewBox="0 0 32 30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="'+(collectionIcons[group.id]??'M3 23l8-10 6 6 6-10 6 14')+'"/></svg>';
}
function tone(g){return g<-.5?'#71bdd8':g<2?'#b8e383':g<5?'#e4cb64':g<8?'#f39755':'#f46b61';}
function routeSummary(r){
 const kind=catalogueLabels[catalogueKindOf(r)]||readable('type',r.type);
 return [kind,r.region].filter(Boolean).join(' · ');
}
export function routeProfileArt(r){
 const p=(r.profile??[]).filter(v=>Number.isFinite(v.distance)&&Number.isFinite(v.elevation));
 if(p.length<2||!Number.isFinite(r.distanceMeters)||r.distanceMeters<=0)return '<svg viewBox="0 0 280 136" role="img" aria-label="Vrije rit zonder vaste kaart"><circle cx="140" cy="61" r="34" fill="none" stroke="#9bc2b6" stroke-width="2"/><path d="M140 31l11 30-11 30-11-30z" fill="#e9b579"/><path d="M106 61h68M140 27v68" stroke="#9bc2b6" stroke-width="1"/><text x="140" y="119" text-anchor="middle" fill="#d5e7df" font-size="11">Vrije rit · geen vaste routekaart</text></svg>';
 const lo=Math.min(...p.map(v=>v.elevation)),hi=Math.max(...p.map(v=>v.elevation));
 const step=Math.max(1,Math.ceil(p.length/180));
 const line=p.filter((_,i)=>i%step===0||i===p.length-1).map(v=>(12+v.distance/r.distanceMeters*256).toFixed(1)+','+(104-(v.elevation-lo)/Math.max(1,hi-lo)*75).toFixed(1)).join(' ');
 return '<svg viewBox="0 0 280 136" role="img" aria-label="Hoogteprofiel (geen geografische routekaart)"><path d="M12 29h256M12 66h256M12 104h256" stroke="#b4d2c530" stroke-width="1"/><polygon points="12,108 '+line+' 268,108" fill="#4c6f58"/><polyline points="'+line+'" fill="none" stroke="#e9b579" stroke-width="2.5"/><text x="12" y="18" fill="#d5e7df" font-size="10">Hoogteprofiel</text><text x="268" y="124" text-anchor="end" fill="#d5e7df" font-size="10">'+escape(routeDistanceLabel(r.distanceMeters))+'</text></svg>';
}
function chart(route,climbIndex){
 const p=route.profile;if(!p?.length)return '<p class="rl-muted">Er is geen hoogteprofiel beschikbaar.</p>';
 const W=800,H=190,x=d=>52+Math.min(route.distanceMeters,Math.max(0,d))/route.distanceMeters*734;
 const low=Math.floor((Math.min(...p.map(a=>a.elevation))-5)/10)*10,hi=Math.ceil((Math.max(...p.map(a=>a.elevation))+5)/10)*10;
 const y=e=>15+(hi-e)/Math.max(1,hi-low)*135;
 const chain=p.map(a=>x(a.distance)+','+y(a.elevation)).join(' ');
 const grid=[0,.5,1].map(t=>'<line x1="52" x2="786" y1="'+(15+t*135)+'" y2="'+(15+t*135)+'"/><text x="44" y="'+(20+t*135)+'" text-anchor="end">'+Math.round(hi-t*(hi-low))+' m</text>').join('');
 const ticks=[0,.25,.5,.75,1].map(t=>'<text x="'+(52+t*734)+'" y="178" text-anchor="'+(t===0?'start':t===1?'end':'middle')+'">'+escape(t===1?routeDistanceLabel(route.distanceMeters):routeProfileStationLabel(route.distanceMeters*t,route.distanceMeters))+'</text>').join('');
 const color=p.slice(1).map((a,i)=>'<line x1="'+x(p[i].distance)+'" x2="'+x(a.distance)+'" y1="'+y(p[i].elevation)+'" y2="'+y(a.elevation)+'" stroke="'+tone(a.grade)+'"/>').join('');
 const bands=(route.climbs||[]).map((c,i)=>'<rect x="'+x(c.start)+'" y="13" width="'+(x(c.end)-x(c.start))+'" height="137" fill="'+(climbIndex===i?'#fb784196':'#fb78412e')+'"/>').join('');
 return '<svg class="rl-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Hoogteprofiel over '+escape(routeDistanceLabel(route.distanceMeters))+'"><g class="rl-gridlines">'+grid+'</g>'+bands+'<polygon points="52,150 '+chain+' 786,150" fill="#709b673f"/><g stroke-width="3" stroke-linecap="round">'+color+'</g><g class="rl-gridlines">'+ticks+'</g></svg><div class="rl-chart-key"><span>● Afdaling</span><span>● Vlak</span><span>● 2–5%</span><span>● 5–8%</span><span>● 8%+</span><small>Helling gemeten over ca. 100 m</small></div>';
}
const metrics=r=>[[r.durationPerLap?'Afstand per ronde':'Afstand',Number.isFinite(r.distanceMeters)?routeDistanceLabel(r.distanceMeters):'—'],r.direction==='down'?['Daalmeters',Number.isFinite(r.descentMeters)?'−'+number(r.descentMeters)+' m':'—']:[r.durationPerLap?'Klimmeters per ronde':'Klimmeters',Number.isFinite(r.ascentMeters)?'+'+number(r.ascentMeters)+' m':'—'],[r.durationPerLap?'Duur per ronde':'Duurinschatting',duration(r)],['Steilste stijging',Number.isFinite(r.maxGrade)?number(r.maxGrade,1)+'%':'—']];
export function mountRouteLibrary({dialog,getRoutes,getInitialRoutes,estimateStandaloneRows=async rows=>rows,isCatalogueIncomplete,getQuickRideDefaults,renderRouteMap,onMap,allowWorldMap=false,onGpx,onCreateTimeTrial,getTimeTrialRecords,getTimeTrialAttempts,onSelect,onSettings,onStart}){
 if(!dialog)throw new TypeError('Routebibliotheek vereist een dialog.');
 if(dialog.parentElement!==document.body)document.body.append(dialog);
 dialog.classList.add('route-library');
 dialog.innerHTML='<header class="rl-top"><div><p>INDOOR RIDE · STAP 1 VAN 3</p><h2 id="rl-title">Routebibliotheek</h2><span>Kies je rit op tijd, terrein of klimwerk.</span></div><div class="rl-actions"><button type="button" class="rl-minor" data-vride-open-history>vRide historie</button>'+ (allowWorldMap?'<button type="button" class="rl-minor" data-rl-action="map">Wereldkaart</button>':'')+'<button type="button" class="rl-minor" data-rl-action="gpx">GPX importeren</button><button type="button" class="rl-minor" data-rl-action="close" aria-label="Routebibliotheek sluiten">×</button></div></header><main class="rl-content"><section class="rl-discover"><div class="rl-toolbar"><label class="rl-search"><span>Zoek een route</span><input autofocus type="search" name="q" form="rl-filter-form" placeholder="Naam, regio of landschap"></label><label class="rl-country-filter"><span>Land</span><select name="country" form="rl-filter-form"><option value="">Alle landen</option>'+Object.entries(maps.country).map(([code,name])=>'<option value="'+code+'">'+flagEmoji(code)+' '+name+'</option>').join('')+'</select></label><div class="rl-shortcuts">'+quickGroups.map(([label,group,options])=>'<div class="rl-quick-group" role="group" aria-label="'+label+'"><span class="rl-quick-label">'+label+'</span>'+options.map(([value,name])=>quickButton(group,value,name)).join('')+'</div>').join('')+'</div></div><details class="rl-filter-panel"><summary>Meer filters</summary><form id="rl-filter-form" class="rl-filters" aria-label="Routefilters"><input type="hidden" name="collection" value=""><input type="hidden" name="view" value=""><div class="rl-filter-ranges">'+bounds.map(([label,lo,hi,unit])=>'<fieldset><legend>'+label+' ('+unit+')</legend><div><label>Min<input name="'+lo+'" type="number" step="any" min="0"></label><label>Max<input name="'+hi+'" type="number" step="any" min="0"></label></div></fieldset>').join('')+'</div>'+['duration','terrain','surface','type','direction'].map(key=>'<label>'+fields[key]+'<select name="'+key+'"><option value="">Alles</option>'+Object.entries(maps[key]).map(([a,b])=>'<option value="'+a+'">'+b+'</option>').join('')+'</select></label>').join('')+'<label>Minimaal landschap<select name="scenery"><option value="">Alle scores</option><option value="1">1 ster</option><option value="2">2 sterren</option><option value="3">3 sterren</option><option value="4">4 sterren</option><option value="5">5 sterren</option></select></label></form></details><details class="rl-personal"><summary>Tijdrit samenstellen</summary><form data-rl-personal-form><label>Afstand (km)<input name="distance" type="number" min="5" max="120" step="0.1" value="50" required></label><label>Klimmeters<input name="ascent" type="number" min="0" max="4000" step="25" value="500" required></label><button type="submit" class="rl-minor">Maak tijdrit</button><span role="status" aria-live="polite"></span></form></details><section class="rl-collections" aria-labelledby="rl-collections-title" hidden><h3 id="rl-collections-title">Routecollecties</h3><div class="rl-collection-deck"></div></section><section class="rl-results" aria-label="Gevonden routes"><div class="rl-results-head"><h3>Ontdek de routes</h3><div class="rl-views" aria-label="Bibliotheeksectie"><button type="button" class="rl-minor" data-rl-view="all" aria-pressed="true">Alle routes</button> <button type="button" class="rl-minor" data-rl-view="climb" aria-pressed="false">Klimmen</button><button type="button" class="rl-minor" data-rl-view="descent" aria-pressed="false">Afdalingen</button><button type="button" class="rl-minor" data-rl-view="combination" aria-pressed="false">Combinaties</button><button type="button" class="rl-minor" data-rl-view="time-trial" aria-pressed="false">Tijdritten</button> <button type="button" class="rl-minor" data-rl-view="point-to-point" aria-pressed="false">Van A naar B</button></div><div class="rl-results-options"><label class="rl-sort">Sorteer op<select class="rl-sort-select" data-rl-sort><option value="">Standaard</option><option value="eta-asc">Kortste duur eerst</option><option value="eta-desc">Langste duur eerst</option><option value="landscape-desc">Hoogste landschapsscore</option></select></label><p class="rl-count" role="status" aria-live="polite"></p></div></div><div class="rl-active" hidden><div class="rl-chips" aria-label="Actieve filters"></div><button type="button" class="rl-minor rl-reset" data-rl-action="reset">Wis filters</button></div><div class="rl-grid"></div></section></section><section class="rl-detail" hidden></section></main>';
 dialog.setAttribute('aria-labelledby','rl-title');
 const el=s=>dialog.querySelector(s), form=el('form'), results=el('.rl-grid'), deck=el('.rl-discover'), detail=el('.rl-detail'), browse=el('.rl-content'), chipbox=el('.rl-chips');
 // Keep time trials above search, collections and optional filters.
 el('.rl-views [data-rl-view="all"]')?.remove();
 el('.rl-views [data-rl-view="time-trial"]')?.remove();
 el('.rl-toolbar').insertAdjacentHTML('beforebegin','<nav class="rl-main-views" aria-label="Routekeuze"><button type="button" class="rl-minor" data-rl-view="all" aria-pressed="true">Alle routes</button><button type="button" class="rl-minor rl-trial-tab" data-rl-view="time-trial" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="14" r="8"/><path d="M9 2h6m-3 0v4m0 4v4l3 2"/></svg>Tijdritten</button></nav>');
 el('.rl-toolbar').insertAdjacentHTML('afterend','<section class="rl-trial-tools" hidden aria-label="Tijdritten"><div><h3>Tijdritparcoursen</h3><p>Kies een parcours voor een getimede rit van start tot finish.</p></div><div class="rl-trial-categories" role="group" aria-label="Soort tijdrit"><button type="button" class="rl-minor" data-rl-trial-category="">Alles</button>'+TIME_TRIAL_CATEGORIES.map(([id,label])=>'<button type="button" class="rl-minor" data-rl-trial-category="'+id+'">'+label+'</button>').join('')+'</div><button type="button" class="rl-minor" data-rl-action="build-trial">+ Tijdrit samenstellen</button></section>');
 form.insertAdjacentHTML('beforeend','<input type="hidden" name="trialCategory" value="">');
 const version=document.createElement('span');version.className='rl-version';version.dataset.vrideVersion='';version.textContent=window.VRIDE_VERSION?'v'+window.VRIDE_VERSION:'';el('.rl-top > div').append(version);
 const more=document.createElement('button');more.type='button';more.className='rl-minor rl-more';more.hidden=true;results.after(more);
 const loadNotice=document.createElement('div');loadNotice.className='rl-load-notice';loadNotice.hidden=true;
 loadNotice.innerHTML='<span class="rl-load-spinner" aria-hidden="true"></span><div class="rl-load-content"><span class="rl-load-label" role="status" aria-live="polite"></span><div class="rl-load-track" role="progressbar" aria-label="Routelijst laden" hidden><span></span></div></div><span class="rl-load-count" aria-hidden="true"></span><span class="rl-load-action"></span>';
 el('.rl-top').after(loadNotice);
 const loadLabel=loadNotice.querySelector('.rl-load-label'),loadTrack=loadNotice.querySelector('.rl-load-track'),loadCount=loadNotice.querySelector('.rl-load-count'),loadAction=loadNotice.querySelector('.rl-load-action');
 const PAGE_SIZE=12;
 let standaloneRows=[],localLimburgCatalogue=null;
 let routes=[],selectable=[],visible=PAGE_SIZE,searchTimer=null,loadSequence=0,loadingCatalogue=false,current=null,chosen=null,climb=null,prevTop=0,previousCard=null,rideSetup={},quickSetup={},quickOpen=false,previewAbort=null,previewDispose=null;

 function closePreview(){previewAbort?.abort();previewAbort=null;try{previewDispose?.();}finally{previewDispose=null;}const host=detail.querySelector('[data-rl-preview-host]');if(host){host.replaceChildren();host.hidden=true;host.setAttribute('aria-busy','false');}}
 dialog.addEventListener('close',closePreview);
 function filters(){return Object.fromEntries(new FormData(form));}
 // Hidden input values also become their reset defaults when assigned.
 function resetFilters(view=''){
  form.reset();
  form.elements.collection.value='';
  form.elements.trialCategory.value='';
  form.elements.view.value=view;
 }
 function selectView(view){
  const previous=form.elements.view.value;
  if(view!==previous){
   if(view==='time-trial'){
    // Collections are hidden in the time-trial tab.
    form.elements.collection.value='';
   }
   form.elements.trialCategory.value='';
   form.elements.view.value=view;
  }
 }
 function render({keepPage=false}={}){
  if(!keepPage)visible=PAGE_SIZE;
  const f=filters(), trialMode=f.view==='time-trial', candidates=filterLibraryRoutes(selectable,{...f,collection:''});
  const records=getTimeTrialRecords?.()??new Map();
  el('.rl-trial-tools').hidden=!trialMode;
  el('.rl-personal').hidden=!trialMode;
  el('.rl-views').hidden=trialMode;
  dialog.querySelectorAll('[data-rl-trial-category]').forEach(x=>x.setAttribute('aria-pressed',String((f.trialCategory||'')===x.dataset.rlTrialCategory)));
  const rows=orderRoutesByEta(f.collection?filterLibraryRoutes(candidates,{collection:f.collection}):candidates,el('[data-rl-sort]').value);
  dialog.querySelectorAll('[data-rl-view]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.rlView==='all'?!trialMode:(f.view||'all')===x.dataset.rlView)));
  dialog.querySelectorAll('[data-rl-quick]').forEach(x=>x.setAttribute('aria-pressed',String(quickRouteFilterPressed(f,x.dataset.rlQuick,x.dataset.rlValue))));
  el('.rl-active').hidden=!Object.values(f).some(Boolean);
  const collectionDeck=el('.rl-collection-deck'),activeCollection=document.activeElement?.dataset.rlCollection,groups=routeCollectionRows(selectable,f,candidates);
  el('.rl-collections').hidden=trialMode||groups.length===0;
  collectionDeck.innerHTML=groups.map(group=>'<button type="button" class="rl-collection" data-rl-collection="'+group.id+'" aria-pressed="'+(f.collection===group.id)+'"'+(group.count===0&&f.collection!==group.id?' aria-disabled="true"':'')+'>'+collectionArtwork(group)+'<strong>'+escape(group.name)+'</strong><span>'+group.count+' '+(group.count===1?'route':'routes')+(group.startableCount<group.count?' · '+group.startableCount+' startbaar':'')+'</span></button>').join('');
  if(activeCollection)collectionDeck.querySelector('[data-rl-collection="'+activeCollection+'"]')?.focus({preventScroll:true});

  el('.rl-count').textContent=rows.length+' '+(trialMode?(rows.length===1?'tijdrit':'tijdritten'):(rows.length===1?'route':'routes'))+(loadingCatalogue?' beschikbaar':'');
  el('.rl-results-head h3').textContent=trialMode?'Kies een tijdrit':'Ontdek de routes';
  chipbox.innerHTML=Object.entries(f).filter(([,v])=>v!=='').map(([key,v])=>'<button type="button" data-rl-clear="'+key+'" class="rl-chip" aria-label="'+escape(fields[key]+' wissen')+'">'+escape(fields[key]+': '+(maps[key]?.[v]??v))+' ×</button>').join('');
  const card=r=>{const bodyCache=trialMode?trialCardBodyCache:cardBodyCache,beta=betaCardLabels(r),record=trialMode?timeTrialRecordFor(r,records):null;if(!bodyCache.has(r))bodyCache.set(r,'<span class="rl-tile-art" data-terrain="'+escape(r.terrain)+'">'+cardArt(r)+etaRibbon(r)+'</span><span class="rl-card-body"><small>'+escape(r.region||'Rit')+' · '+escape(beta?.kind??catalogueLabels[catalogueKindOf(r)]??readable('type',r.type))+(r.availability==='beta-preview'?' · Beta':r.availability==='map-only'?' · Kaart-only':r.availability==='partial'?' · Deelrit':r.availability==='rideable'?' · Berijdbaar':'')+'</small><strong>'+escape(r.name)+'</strong>'+(isSwiftRoute(r.id)?'<span class="rl-time-badge">Pelotonrit</span>':'')+(isTimeTrialRoute(r)?'<span class="rl-time-badge">'+(r.type==='time-trial'||trialMode?'Tijdrit':'Tijdrit mogelijk')+'</span>':'')+routeFlagMarkup(r)+'<span>'+metrics(r).slice(0,2).map(x=>escape(x[1])).join('  ·  ')+'</span>'+landscapeMarkup(r)+(beta?'<span class="rl-beta-card-badge">'+escape(beta.availability)+'</span>':'')+'</span>');return '<button type="button" class="rl-card" data-rl-route="'+escape(r.id)+'" data-rl-distance="'+(Number.isFinite(r.distanceMeters)?r.distanceMeters:'')+'" title="'+escape([routeEditorial(r,window.ICSA_I18N?.language),etaBasis(r)].filter(Boolean).join(' · '))+'"'+(chosen===r.id?' aria-current="true"':'')+'>'+bodyCache.get(r)+(record?'<span class="rl-card-record">Persoonlijk record · '+formatTimeTrialTime(record.timeSeconds)+'</span>':'')+'</button>';};
  const labels={'Volledige virtuele routes':'Volledige ritten','Trajecten van A naar B':'Losse trajecten','Trajecten van A naar B · getimed':'Tijdritten','Aanbevolen · volledige routes':'Aanbevolen ritten','Andere volledige bronroutes':'Volledige ritten'};
  const order=el('[data-rl-sort]').value;
  const highlighted=f.collection==='specials'&&order!=='eta-asc'&&order!=='eta-desc'&&order!=='landscape-desc'?SPECIAL_HIGHLIGHTS.map(id=>rows.find(r=>r.id===id)).filter(r=>r&&isRecommendedLength(r)):[];
  const remainder=highlighted.length?rows.filter(r=>!highlighted.includes(r)):rows;
  const allGroups=trialMode&&!order?timeTrialGroups(rows):order==='landscape-desc'?[{label:'Routes op landschapsscore',rows}]:order==='eta-asc'||order==='eta-desc'?[{label:order==='eta-asc'?'Kortste duur eerst':'Langste duur eerst',rows}]:groupLibraryRoutes(remainder,{deferShort:!Object.values(f).some(Boolean)}).map(g=>({...g,label:labels[g.label]||g.label})).sort((a,b)=>{const rank=g=>g.key==='simulated'?0:g.key==='recommended'?1:2;return rank(a)-rank(b);});
  if(highlighted.length)allGroups.unshift({label:'Uitgelichte specials',rows:highlighted});
  let remaining=visible;
  const betaGroups=allGroups.map(g=>{const shown=g.rows.slice(0,Math.max(0,remaining));remaining-=shown.length;return {...g,rows:shown};}).filter(g=>g.rows.length);

  results.innerHTML=rows.length?betaGroups.map(g=>'<h4 class="rl-group-heading">'+escape(g.label)+'</h4>'+g.rows.map(card).join('')).join(''):loadingCatalogue?'<p class="rl-empty">Nog geen passende routes gevonden. De bibliotheek wordt verder geladen.</p>':'<p class="rl-empty">Geen routes met deze filters. Probeer een ruimer bereik of wis je filters.</p>';
  more.hidden=rows.length<=visible;more.textContent='Toon meer routes ('+Math.min(visible,rows.length)+' van '+rows.length+')';
 }
 function showDetail(id,{focus=true,restore=null}={}){
  const base=routes.find(item=>item.id===id);if(!base)return;closePreview();
  if(current?.id!==base.id){rideSetup=base.defaultRoundGoal?{roundGoalEnabled:true,roundGoal:base.defaultRoundGoal,afterGoal:'stop'}:{};quickSetup={};quickOpen=false;}
  if(restore){rideSetup=restoreRouteRideOptions(base,routes,restore);quickSetup={};quickOpen=true;}
  current=base;
  const r=activeQuickRoute(base);
  const canTime=isTimeTrialRoute(r),defaultTimed=canTime&&(r.type==='time-trial'||form.elements.view.value==='time-trial');
  deck.hidden=true;detail.hidden=false;el('.rl-top p').textContent='INDOOR RIDE · STAP 2 VAN 3';
  if(r.originKey==='beta-preview'){
   el('.rl-top p').textContent='ROUTE · BETA';
   detail.innerHTML='<button type="button" class="rl-minor" data-rl-action="back">← Terug naar resultaten</button><div class="rl-hero"><div><p class="rl-eyebrow">'+escape(r.region)+' / '+escape(r.betaKind==='full'?'Volledige route':r.betaKind==='segment'?'Traject':'Combinatie')+'</p><h3 tabindex="-1">'+escape(r.name)+'</h3>'+routeFlagMarkup(r)+'<p>'+escape(r.description)+'</p><div class="rl-metrics"><div><strong>'+escape(Number.isFinite(r.distanceMeters)?routeDistanceLabel(r.distanceMeters):'Onbekend')+'</strong><span>Routeafstand</span></div><div><strong>'+escape(r.betaRideDemo&&Number.isFinite(r.ascentMeters)?number(r.ascentMeters)+' hm':'Onbekend')+'</strong><span>Hoogtemeters</span></div><div><strong>'+escape(r.betaRideDemo?'Instelbaar':'Onbekend')+'</strong><span>'+ (r.betaRideDemo?'Demosnelheid':'Duur') +'</span></div></div></div><div class="rl-detail-map">'+betaMap(r)+'</div></div>'+betaDetail(r);
   if(r.betaRideDemo&&r.profile?.length>1)detail.insertAdjacentHTML('beforeend','<section class="rl-panel"><h4>Hoogteprofiel</h4><div class="rl-chart-slot">'+chart(r,null)+'</div></section>');
   detail.insertAdjacentHTML('beforeend',landscapeMarkup(r,true));
   if(focus){browse.scrollTop=0;detail.querySelector('h3').focus();}return;
  }
  detail.innerHTML='<button type="button" class="rl-minor" data-rl-action="back">← Terug naar resultaten</button><div class="rl-hero"><div><p class="rl-eyebrow">'+escape(r.region||r.source)+' / '+escape(catalogueLabels[catalogueKindOf(r)]??readable('type',r.type))+'</p><h3 tabindex="-1">'+escape(r.name)+'</h3>'+(isTimeTrialRoute(r)?'<span class="rl-time-badge">'+(r.type==='time-trial'?'Tijdrit':'Tijdrit mogelijk')+'</span>':'')+routeFlagMarkup(r)+'<p>'+escape(routeEditorial(r,window.ICSA_I18N?.language))+'</p>'+'<div class="rl-metrics">'+metrics(r).map(([label,v])=>'<div><strong>'+escape(v)+'</strong><span>'+label+'</span></div>').join('')+'</div>'+rideOptionsMarkup(base,routes,rideSetup)+'<div class="rl-quick-ride-slot">'+renderQuickRide(base)+'</div>'+(r.startable===false?'<p class="rl-unavailable">'+(r.availability==='partial'?'Deelrit · nog niet startbaar':'Kaart-only · nog niet startbaar')+'</p>':'<div class="rl-actions"><button type="button" class="rl-primary" data-rl-action="'+(defaultTimed?'start-trial':'start')+'">'+(defaultTimed?'Verder met tijdrit →':'Verder naar apparaten →')+'</button>'+(canTime&&!defaultTimed?'<button type="button" class="rl-minor" data-rl-action="start-trial">Rijd als tijdrit</button>':'')+'</div>')+'</div><div class="rl-detail-map" data-terrain="'+escape(r.terrain)+'">'+(renderRouteMap?.(r) || ((r.mapParts?.length||r.map?.length>1)?cardArt(r):routeProfileArt(r)))+'</div></div><section class="rl-panel"><h4>Hoogteprofiel</h4><div class="rl-chart-slot">'+chart(r,climb)+'</div></section><div class="rl-subpanels"><section class="rl-panel"><h4>Routekenmerken</h4><dl><div><dt>Terrein</dt><dd>'+escape(readable('terrain',r.terrain))+'</dd></div><div><dt>Ondergrond</dt><dd>'+escape(readable('surface',r.surface))+'</dd></div><div><dt>Duur</dt><dd>'+escape(duration(r))+' '+(seconds(r)!==null?'· '+escape(etaBasis(r))+(r.durationPerLap?' · per ronde':''):'')+'</dd></div>'+ (r.start&&r.end?'<div><dt>Van → naar</dt><dd>'+escape(r.start)+' → '+escape(r.end)+'</dd></div>':'') +'</dl></section><section class="rl-panel"><h4>Klimsegmenten</h4>'+((r.climbs||[]).length?r.climbs.map((c,i)=>'<button type="button" class="rl-segment" data-rl-climb="'+i+'" aria-pressed="'+(climb===i)+'"><b>'+escape(c.name)+'</b><span>'+number(c.start/1000,2)+'–'+number(c.end/1000,2)+' km'+(c.category?' · '+(c.categoryStatus==='virtual'?'Virtuele cat. ':'Cat. ')+escape(c.category):'')+'</span></button>').join(''):'<p>Nog geen benoemde klimsegmenten beschikbaar.</p>')+'</section>'+(r.startable===false||r.direction==='down'||canTime?'':'<section class="rl-panel"><h4>Persoonlijke top 3</h4><p>Geen geverifieerde persoonlijke tijden beschikbaar.</p></section>')+'</div>';

  if(r.betaRideDemo&&r.profile?.length>1)detail.insertAdjacentHTML('beforeend','<section class="rl-panel"><h4>Hoogteprofiel</h4><div class="rl-chart-slot">'+chart(r,null)+'</div></section>');
   detail.insertAdjacentHTML('beforeend',landscapeMarkup(r,true));
  const credits=routeSourceCredits(r);
  if(credits)detail.insertAdjacentHTML('beforeend','<p class="rl-source-note">'+credits+'</p>');
  if(canTime){
   const attempts=getTimeTrialAttempts?.(r)??[],record=timeTrialRecordFor(r,getTimeTrialRecords?.());
   const date=value=>value?new Date(value).toLocaleDateString(window.ICSA_I18N?.language||'nl-NL'):'';
   detail.insertAdjacentHTML('beforeend','<section class="rl-panel rl-trial-records"><h4>Persoonlijke tijdritrecords</h4>'+(record?'<p>Beste tijd <strong>'+formatTimeTrialTime(record.timeSeconds)+'</strong>'+(record.startedAt?' · '+escape(date(record.startedAt)):'')+'</p>':'<p>Nog geen opgeslagen tijd. Voltooi en bewaar deze tijdrit om een record te zetten.</p>')+(attempts.length>1?'<ol>'+attempts.map(a=>'<li>'+formatTimeTrialTime(a.timeSeconds)+(a.startedAt?' · '+escape(date(a.startedAt)):'')+'</li>').join('')+'</ol>':'')+'</section>');
  }
  if(['time-trial','world-mountain'].includes(r.originKey)&&r.startLabel&&r.finishLabel)detail.insertAdjacentHTML('beforeend','<section class="rl-panel"><h4>Van A naar B</h4><p>'+escape(r.startLabel)+' → '+escape(r.finishLabel)+'</p><p>De route eindigt bij de finish.</p></section>');
  if(r.viewMode==='train')detail.insertAdjacentHTML('beforeend','<section class="rl-panel"><h4>Uitzicht uit de trein</h4><p>Je trapt met je eigen fietssnelheid. De camera kijkt vanuit de cabine over het spoor en de weerstand volgt de spoorhelling.</p></section>');
  if(r.sourceIds?.length>1){const parts=r.sourceIds.map(id=>routes.find(x=>x.originKey==='simulated-route'&&x.sourceId===id&&!x.sourceIds));if(parts.every(Boolean))detail.insertAdjacentHTML('beforeend','<section class="rl-panel"><h4>Onderdelen van deze combinatie</h4><div class="rl-beta-actions">'+parts.map(p=>'<button type="button" class="rl-minor" data-rl-route="'+escape(p.id)+'">'+escape(p.name)+'</button>').join('')+'</div></section>');}
  if(isSwiftRoute(r.id))detail.insertAdjacentHTML('afterbegin','<p class="rl-plan-note"><strong>Swift landscapes · Pelotonrit</strong> · Standaard met peloton. Je kunt dit uitschakelen bij Snel instellen. Losse pacers rijden alleen mee als het peloton uit staat.</p>');
  if(focus){browse.scrollTop=0;detail.querySelector('h3').focus();}
 }
 function showResults(){closePreview();current=null;climb=null;deck.hidden=false;detail.hidden=true;el('.rl-top p').textContent='INDOOR RIDE · STAP 1 VAN 3';render({keepPage:true});browse.scrollTop=prevTop;[...results.querySelectorAll('button')].find(x=>x.dataset.rlRoute===previousCard)?.focus({preventScroll:true});}
 function setRoutes(items){routes=Array.isArray(items)?items:[];selectable=routes.filter(isRideSelectionOption);if(current&&routes.some(r=>r.id===current.id))showDetail(current.id,{focus:false});else render();}
 function updateCatalogue(items,{partial=false}={}){
  const incoming=mergeStandaloneRouteRows(items,standaloneRows);
  if(partial){
   const byId=new Map(incoming.map(route=>[route.id,route]));
   routes=[...routes.map(route=>{const next=byId.get(route.id)??route;byId.delete(route.id);return next;}),...byId.values()];
  }else routes=incoming;
  selectable=routes.filter(isRideSelectionOption);
  if(!current){
   const focused=results.contains(document.activeElement)?document.activeElement?.dataset.rlRoute:null,top=browse.scrollTop;
   render({keepPage:true});
   if(focused)results.querySelectorAll('[data-rl-route]').forEach(card=>{if(card.dataset.rlRoute===focused)card.focus({preventScroll:true});});
   browse.scrollTop=top;
  }
 }
 function showLoadNotice(status,retry){
  loadingCatalogue=!!status&&status.phase!=='error';
  loadNotice.hidden=!status;
  if(!status){loadAction.replaceChildren();return;}
  const labels={preparing:'Routebibliotheek voorbereiden…',world:'Wereldroutes en tijdritten laden…',extras:'Aanvullende routes laden…',finishing:'Rijtijden en routegegevens voorbereiden…',error:'Een deel van de routes kon niet worden geladen.'};
  const label=status.phase==='error'&&!selectable.length?'De routebibliotheek kon niet worden geladen.':labels[status.phase]??labels.preparing;
  if(loadLabel.textContent!==label)loadLabel.textContent=label;
  loadNotice.dataset.state=status.phase==='error'?'error':'loading';
  const measured=Number.isFinite(status.loaded)&&Number.isFinite(status.total)&&status.total>0;
  loadTrack.hidden=!measured;
  loadCount.textContent=measured?status.loaded+' / '+status.total:'';
  if(measured){
   const value=Math.min(status.total,Math.max(0,status.loaded));
   loadTrack.setAttribute('aria-valuemin','0');loadTrack.setAttribute('aria-valuemax',String(status.total));loadTrack.setAttribute('aria-valuenow',String(value));
   loadTrack.querySelector('span').style.width=(100*value/status.total)+'%';
  }else{loadTrack.removeAttribute('aria-valuenow');loadTrack.removeAttribute('aria-valuemax');}
  loadAction.replaceChildren();
  if(retry){const button=document.createElement('button');button.type='button';button.className='rl-minor';button.textContent='Opnieuw proberen';button.addEventListener('click',retry,{once:true});loadAction.append(button);}
 }
 dialog.addEventListener('close',()=>showLoadNotice(null));
 async function open(preferred=null,{restore=null,view=null}={}) {
  closePreview();chosen=preferred||chosen; current=null; climb=null; deck.hidden=false; detail.hidden=true;el('.rl-top p').textContent='INDOOR RIDE · STAP 1 VAN 3';
  if(view)selectView(view==='all'?'':view);
  if(!dialog.open)dialog.showModal();
  browse.scrollTop=0;
  const sequence=++loadSequence;
  showLoadNotice({phase:'preparing'});
  if(!selectable.length){results.innerHTML='';more.hidden=true;}
  try {
   // Yield once so the loading state can paint even when animation frames are suspended.
   await new Promise(resolve=>setTimeout(resolve,0));
   localLimburgCatalogue??=import('./limburg-matrix/catalogue.mjs?v=1').then(m=>m.loadMatrixCatalogue())
    .catch(error=>{localLimburgCatalogue=null;console.warn('Limburg-routes tijdelijk niet beschikbaar',error);return [];});
   const [items,extraRows]=await Promise.all([(getInitialRoutes??getRoutes)(),localLimburgCatalogue.then(rows=>estimateStandaloneRows(rows))]);
   if(sequence!==loadSequence||!dialog.open)return;
   standaloneRows=mergeStandaloneRouteRows(extraRows,items.filter(r=>r.originKey==='siena-native'));
   updateCatalogue(items);
   if(restore&&routes.some(r=>r.id===preferred&&r.startable!==false))showDetail(preferred,{restore});
   if(getInitialRoutes){
    showLoadNotice({phase:'preparing'});
    const complete=async()=>{
     try{
      const all=await getRoutes(partial=>{if(sequence===loadSequence&&dialog.open)updateCatalogue(partial,{partial:true});},status=>{if(sequence===loadSequence&&dialog.open)showLoadNotice(status);});
      if(sequence!==loadSequence||!dialog.open)return;
      if(isCatalogueIncomplete?.())showLoadNotice({phase:'error'},()=>{showLoadNotice({phase:'preparing'});void complete();});
      else showLoadNotice(null);
      updateCatalogue(all);
      if(restore&&!current&&routes.some(r=>r.id===preferred&&r.startable!==false))showDetail(preferred,{restore});
     }catch{
      if(sequence===loadSequence&&dialog.open)showLoadNotice({phase:'error'},()=>{showLoadNotice({phase:'preparing'});void complete();});
     }
    };
    void complete();
   }else showLoadNotice(null);
  }catch{
   if(sequence===loadSequence&&dialog.open){
    results.innerHTML='<p class="rl-empty" role="alert">Routedata kon niet worden geladen.</p>';more.hidden=true;
    showLoadNotice({phase:'error'},()=>void open(preferred,{restore,view}));
   }
  }
  if(current)return;

  if(dialog.open)(view==='time-trial'?el('[data-rl-view="time-trial"]'):form.elements.q)?.focus({preventScroll:true});
 }
 more.addEventListener('click',()=>{visible+=PAGE_SIZE;render({keepPage:true});});
 el('[data-rl-sort]').addEventListener('change',render);
 const personal=el('[data-rl-personal-form]');
 personal?.addEventListener('submit',async event=>{
  event.preventDefault();const button=personal.querySelector('button'),status=personal.querySelector('[role="status"]');
  if(!personal.reportValidity()||!onCreateTimeTrial)return;
  button.disabled=true;status.textContent='Tijdrit wordt berekend…';
  try{
   const route=await onCreateTimeTrial(Number(personal.elements.distance.value),Number(personal.elements.ascent.value));
   if(!route)throw Error('Geen aangesloten route gevonden voor deze afstand.');
   updateCatalogue([...routes.filter(r=>r.id!==route.id),route]);status.textContent='Tijdrit toegevoegd aan de bibliotheek.';
   showDetail(route.id);
  }catch(error){status.textContent=error.message||'Tijdrit kon niet worden gemaakt.';}
  finally{button.disabled=false;}
 });
 form.addEventListener('submit',e=>e.preventDefault());
 dialog.addEventListener('input',e=>{if(e.target.form!==form||e.target.tagName==='SELECT')return;clearTimeout(searchTimer);searchTimer=setTimeout(()=>render(),120);});
 dialog.addEventListener('change',e=>{if(e.target.form===form&&e.target.tagName==='SELECT')render();});
 function activeQuickRoute(route){
  return resolveRoutePlanPreview(route,routes,rideSetup);
 }
 function quickDefaults(route){return getQuickRideDefaults?.(activeQuickRoute(route))??{};}
 function renderQuickRide(route){return quickRideMarkup(route,quickDefaults(route),Boolean(getQuickRideDefaults),quickSetup,quickOpen);}
 function readQuickRide(){
  const panel=detail.querySelector('.rl-ride-options');
  if(!panel||!current)return null;
  const get=selector=>panel.querySelector(selector);
  quickOpen=panel.open;
  const prior=quickSetup, pacers=get('[data-rl-pacers]'), editor=get('[data-quick-pacer-editor]'), defaults=quickDefaults(current);
  const raw={weather:get('[data-rl-weather]').value,windBeaufort:get('[data-rl-wind-level]').value,worldWindFrom:get('[data-rl-wind-direction]').value,
   peloton:get('[data-rl-peloton]')?.checked,pacers:pacers?.checked??prior.pacers??defaults.pacers,
   ...(editor?{pacerProfiles:readQuickPacers(panel)}:prior.pacerProfiles?{pacerProfiles:prior.pacerProfiles}:{})};
  const racing=defaults.allowPeloton&&raw.peloton===true, toggle=get('[data-rl-pacer-toggle]'), details=get('[data-rl-pacer-details]');
  if(racing){toggle.replaceChildren();details.replaceChildren();}
  else if(!pacers){
   const controls=quickPacerControls({...defaults,...raw},defaults.allowPacers===true);
   toggle.innerHTML=controls.toggle;details.innerHTML=controls.details;
  }
  quickSetup=raw;
  const result=normalizeQuickRideSettings(raw,defaults);
  get('[data-rl-wind-direction]').disabled=result.windBeaufort===0;
  return result;
 }
 function readRideSetup(){
  rideSetup={
   combineRouteId:detail.querySelector('[data-rl-combine]')?.value??null,
   roundGoalEnabled:detail.querySelector('[data-rl-goal-enabled]')?.checked===true,
   roundGoal:detail.querySelector('[data-rl-goal]')?.value??1,
   afterGoal:detail.querySelector('[data-rl-after]')?.value??'continue'
  };
  return normalizeRouteRideOptions(current,routes,rideSetup);
 }
 function updateLapGoalSummary(){const slot=detail.querySelector('[data-rl-lap-summary]');if(slot&&current)slot.innerHTML=lapGoalSummaryMarkup(current,routes,rideSetup);}
 detail.addEventListener('input',event=>{if(current&&event.target.matches('[data-rl-goal]')){readRideSetup();updateLapGoalSummary();}});
 detail.addEventListener('change',event=>{
  if(!current)return;
  if(event.target.closest('.rl-ride-options')){readQuickRide();return;}
  if(!event.target.matches('[data-rl-combine],[data-rl-goal-enabled],[data-rl-after]'))return;
  const combinationChanged=event.target.matches('[data-rl-combine]');
  if(combinationChanged){readQuickRide();delete quickSetup.peloton;}
  const state=readRideSetup(), toggle=detail.querySelector('[data-rl-goal-enabled]');
  if(combinationChanged){
   climb=null;showDetail(current.id,{focus:false});
   detail.querySelector('[data-rl-combine]')?.focus({preventScroll:true});
   return;
  }
  detail.querySelector('.rl-lap-plan').hidden=!state.canSetRoundGoal;
  detail.querySelector('.rl-lap-fields').hidden=!state.canSetRoundGoal||!toggle.checked;updateLapGoalSummary();
 });
 dialog.addEventListener('click',async event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.matches('[data-quick-pacer-add],[data-quick-pacer-remove],[data-quick-pacer-preset]')){
   const editor=button.closest('[data-quick-pacer-editor]');
   const host=editor.parentElement,action=button.matches('[data-quick-pacer-add]')?'add':button.matches('[data-quick-pacer-preset]')?'preset':'remove';
   const removedIndex=action==='remove'?[...editor.querySelectorAll('[data-quick-pacer-id]')].indexOf(button.closest('[data-quick-pacer-id]')):0;
   const profiles=action==='preset'?quickPacerPreset():changeQuickPacers(button,readQuickPacers(editor));
   editor.outerHTML=quickPacerMarkup(profiles,{open:true});readQuickRide();focusQuickPacerAction(host,action,removedIndex);return;
  }
  if(button.dataset.rlCollection){
   if(button.getAttribute('aria-disabled')==='true')return;
   const field=form.elements.collection;
   field.value=field.value===button.dataset.rlCollection?'':button.dataset.rlCollection;
   render();return;
  }
  if(button.dataset.rlQuick){
   const next=toggleQuickRouteFilter(filters(),button.dataset.rlQuick,button.dataset.rlValue);
   if(next){Object.entries(next).forEach(([key,value])=>{form.elements[key].value=value;});render();}
   return;
  }
  if(button.dataset.rlTrialCategory!==undefined){
   form.elements.trialCategory.value=button.dataset.rlTrialCategory;render();return;
  }
  if(button.dataset.rlView){
   const next=button.dataset.rlView==='all'?'':button.dataset.rlView;
   selectView(next);render();return;
  }
  if(button.dataset.rlRoute){prevTop=browse.scrollTop;previousCard=button.dataset.rlRoute;climb=null;showDetail(previousCard);return;}
  if(button.dataset.rlPreview){
   const route=current?.originKey==='simulated-route'?routes.find(row=>row.id===current.sourceId&&row.originKey==='beta-preview'):current;
   if(route?.originKey!=='beta-preview')return;closePreview();const host=detail.querySelector('[data-rl-preview-host]'),abort=new AbortController();previewAbort=abort;host.hidden=false;host.setAttribute('aria-busy','true');host.innerHTML='<p class="rl-beta-loading" role="status">3D-beelden worden geladen…</p>';
   try{const dispose=await mountBetaPreview({host,route,previewId:button.dataset.rlPreview,signal:abort.signal,onExit:()=>{if(previewAbort===abort){closePreview();button.focus({preventScroll:true});}}});if(abort.signal.aborted||previewAbort!==abort){dispose();return;}previewDispose=dispose;host.setAttribute('aria-busy','false');host.scrollIntoView({block:'start'});}
   catch(error){if(!abort.signal.aborted){host.setAttribute('aria-busy','false');host.textContent='De 3D-preview kon niet worden geopend. De volledige bronkaart blijft beschikbaar.';}}return;
  }
  if(button.dataset.rlClimb!==undefined){
   const next=Number(button.dataset.rlClimb);climb=climb===next?null:next;
   detail.querySelector('.rl-chart-slot').innerHTML=chart(activeQuickRoute(current),climb);
   detail.querySelectorAll('[data-rl-climb]').forEach(x=>x.setAttribute('aria-pressed',String(Number(x.dataset.rlClimb)===climb)));return;
  }
  if(button.dataset.rlClear){
   const key=button.dataset.rlClear, previous=form.elements[key].value;form.elements[key].value='';render();
   if(key==='collection'){(dialog.querySelector('[data-rl-collection="'+previous+'"]')??form.elements.q).focus();return;}
   const quick=dialog.querySelector('[data-rl-quick="'+key+'"]');
   (key==='q'?form.elements.q:quick??el('.rl-filter-panel summary')).focus();return;
  }
  switch(button.dataset.rlAction){
   case 'back':showResults();break;
   case 'reset':{const view=form.elements.view.value==='time-trial'?'time-trial':'';resetFilters(view);render();form.elements.q.focus();break;}
   case 'close':dialog.close();break;
   case 'map':if(!allowWorldMap)break;dialog.close();await onMap?.((current?activeQuickRoute(current).id:null)??chosen);break;
   case 'gpx':dialog.close();await onGpx?.();break;
   case 'build-trial':{const builder=el('.rl-personal');builder.open=true;builder.scrollIntoView({block:'nearest'});personal.elements.distance.focus();break;}
   case 'select':case 'settings':case 'start':case 'start-trial': {
    if(!current||current.startable===false)return;
    const {roundGoal,afterGoal,combineRouteId,invalidRoundGoal}=readRideSetup();
    if(invalidRoundGoal){detail.querySelector('[data-rl-goal]')?.reportValidity();return;}
    if(current.originKey==='simulated-route'&&rideSetup.combineRouteId&&!combineRouteId){const note=detail.querySelector('.rl-plan-note');if(note)note.textContent='Combinatie niet meer beschikbaar; kies opnieuw.';return;}
    const timeTrial=button.dataset.rlAction==='start-trial'||current.type==='time-trial';
    chosen=combineRouteId??current.id;dialog.close();await ({select:onSelect,settings:onSettings,start:onStart,'start-trial':onStart}[button.dataset.rlAction])?.(current,{roundGoal,afterGoal,combineRouteId,timeTrial,quickSettings:readQuickRide()});break;
   }
  }
 });
 return {open,setRoutes};
}
