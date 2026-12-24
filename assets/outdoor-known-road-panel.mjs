import {summarizeOriginalElevationProfile} from './original-gps-elevation-profile.mjs';
import {compileKnownRoadGraph,knownNodeId,routeKnownPath,repeatKnownTrack,combineKnownRoutes,findKnownLoops,knownRouteToCreatorCandidate} from './outdoor-known-road-graph.mjs';
import {exportPlannedKnownGpx} from './outdoor-known-road-source.mjs';
const esc=s=>String(s??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const number=(v,d=0)=>Number.isFinite(v)?new Intl.NumberFormat('nl-NL',{maximumFractionDigits:d}).format(v):'onbekend';
const duration=s=>Number.isFinite(s)?Math.floor(Math.round(s/60)/60)+' u '+Math.round(s/60)%60+' min':'onbekend';
const errors={'unknown-track':'Originele route ontbreekt.','unknown-node':'Kies een exact bestaand GPS-punt.','reverse-unconfirmed':'De terugrichting is niet voor alle delen bevestigd.','constraints-unmet':'Deze bekende route voldoet niet aan de gekozen filters.','discontinuous-track':'De originele GPS-rit bevat een segmentbreuk; er wordt geen verbinding verzonnen.','no-known-route':'Geen aangesloten bekende GPS-weg die aan de voorwaarden voldoet.'};
function optionsHTML(rows){return rows.map(r=>`<option value="${esc(r.id)}">${esc(r.name??r.id)}</option>`).join('');}
function field(name,label,value,attrs=''){return `<label class="oc-field"><span>${esc(label)}</span><input name="${name}" value="${esc(value)}" ${attrs}></label>`;}
function selector(name,label,options,selected){return `<label class="oc-field"><span>${esc(label)}</span><select name="${name}">${Object.entries(options).map(([k,v])=>`<option value="${esc(k)}"${k===selected?' selected':''}>${esc(v)}</option>`).join('')}</select></label>`;}
function check(name,label,checked=false){return `<label class="oc-check"><input name="${name}" type="checkbox"${checked?' checked':''}><span>${esc(label)}</span></label>`;}
function readBundle(getLoadedGeometries,ownerId,getOwner){
 if(typeof getOwner!=='function'||getOwner()!==ownerId||!ownerId||typeof getLoadedGeometries!=='function')return null;
 const x=getLoadedGeometries();
 if(!x||x.ownerId!==ownerId||x.sourceKind!=='user-supplied-original-gps'||x.ownerDataConfirmed!==true||x.persistence!=='none'||typeof x.revision!=='string'||!Array.isArray(x.tracks)||!Array.isArray(x.metadata)||getOwner()!==ownerId)return null;
 return x;
}
function actualMap(points){
 if(!points?.length)return '<p>Geen geografische route</p>';
 // Display-only unwrap around the preceding point; no new coordinates in exporter.
 let last=points[0][0];const unwrapped=points.map(p=>{let x=p[0];while(x-last>180)x-=360;while(x-last< -180)x+=360;last=x;return [x,p[1]];});
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const [x,y] of unwrapped){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
 const corr=Math.max(.001,Math.cos((minY+maxY)/2*Math.PI/180)),w=Math.max(.0000001,(maxX-minX)*corr),h=Math.max(.0000001,maxY-minY),scale=Math.min(450/w,240/h),ox=(500-w*scale)/2,oy=(290-h*scale)/2;
 const xy=unwrapped.map(([x,y])=>[(ox+(x-minX)*corr*scale).toFixed(2),(oy+(maxY-y)*scale).toFixed(2)]);
 const line=xy.map(p=>p.join(',')).join(' '),a=xy[0],b=xy.at(-1);
 return `<svg role="img" aria-label="Geografische lijn van de oorspronkelijke GPS-punten; geen stratenkaart" viewBox="0 0 500 290"><rect width="500" height="290" fill="#16383e"/><path d="M0 58H500M0 116H500M0 174H500M0 232H500M100 0V290M200 0V290M300 0V290M400 0V290" stroke="#68898755" fill="none"/><polyline points="${line}" stroke="#0a1a1e" stroke-width="8" fill="none" stroke-linejoin="round"/><polyline points="${line}" stroke="#c1fa8a" stroke-width="4" fill="none" stroke-linejoin="round"/><circle cx="${a[0]}" cy="${a[1]}" r="6" fill="#d9ffa3"/><circle cx="${b[0]}" cy="${b[1]}" r="4" fill="#ff9870"/></svg>`;
}
function actualProfile(coords){
 const p=summarizeOriginalElevationProfile(coords);
 if(!p.knownPoints)return '<div class="okr-missing">Hoogte ontbreekt in het geladen GPS-bestand of is onbekend op een aansluiting. Geen fictief profiel.</div>';
 const min=p.minElevationMeters,max=p.maxElevationMeters,range=Math.max(max-min,1),dist=Math.max(p.distanceMeters,1);
 const paths=p.segments.map(run=>{
   const line=run.map(x=>[(10+x.distanceMeters/dist*300).toFixed(2),(85-(x.elevationMeters-min)/range*65).toFixed(2)].join(',')).join(' ');
   if(run.length===1){const [x,y]=line.split(',');return '<circle cx="'+x+'" cy="'+y+'" r="3" fill="#c1fa8a"/>';}
   return '<polyline points="'+line+'" stroke="#c1fa8a" stroke-width="2.5" fill="none"/>';
 }).join('');
 const svg='<svg role="img" aria-label="Ruw hoogteprofiel oorspronkelijke GPS; onderbreking betekent onbekende hoogte" viewBox="0 0 320 95"><path d="M10 85H310M10 55H310M10 25H310" stroke="#a9c5b650" fill="none"/>'+paths+'<text x="10" y="12" fill="#def0e7" font-size="10">'+number(max)+' m</text></svg>';
 const coverage='<p class="oc-hint">Oorspronkelijke hoogte: '+p.knownPoints+'/'+p.pointCount+' GPS-punten ('+number(p.pointCoverage*100,1)+'%). Gaten blijven leeg.</p>';
 const grade=p.gradeWindowCount?'<p class="oc-hint">Ruwe helling op werkelijk gemeten punten ≥100 m: stijging '+number(p.maxUphillPercent,1)+'% · afdaling '+number(p.maxDownhillPercent,1)+'% ('+p.gradeWindowCount+' vensters; geen terreincorrectie).</p>':'<p class="oc-hint">Ruw hellingspercentage onbekend: onvoldoende aaneengesloten hoogtepunten over minstens 100 m.</p>';
 return svg+coverage+grade;
}
export function mountKnownRoadPanel(container,{ownerId,getOwner,getLoadedGeometries,onExit}={}){
 const doc=container.ownerDocument,win=doc.defaultView;
 let bundle=null,tracks=[],graph=null,junctions=[],selected=[],candidates=[],selectedIndex=0,dead=false,revision=null;
 container.innerHTML=`<section class="outdoor-creator okr-panel"><header class="oc-header"><div><p class="oc-kicker">vRide / Ontdekken</p><h2>Mijn bekende GPS-wegen</h2><p>Herhaal, bewerk en combineer eerder opgenomen buitenroutes, volledig lokaal.</p></div><button type="button" class="oc-secondary" data-okr-exit>Terug naar routecreator</button></header><div class="okr-body">
 <div class="okr-notice"><strong>Geen externe routeprovider gebruikt.</strong> Alleen eigen geopende originele GPS-bestanden; actuele toegang, wegdek en weer zijn niet automatisch geverifieerd. Geen onbekende wegen of gefingeerde verbindingen.</div>
 <div data-okr-empty class="oc-empty"><h3>Geen tijdelijke originele GPS-ritten</h3><p>Ga naar Heatmap & Explorer en open je eigen originele GPX-, TCX- of FIT-bestand.</p><button class="oc-secondary" data-okr-refresh>Opnieuw laden</button></div>
 <div class="okr-grid" data-okr-content hidden><div class="okr-controls"><section class="oc-section"><h3>1 · Bron & routewens</h3><p class="oc-hint" data-okr-count></p>${selector('operation','Wat wil je doen?',{repeat:'Eerder traject herhalen',edit:'A/B via bekende GPS-punten',combine:'Eerdere routes combineren',loop:'Bekende ronde zoeken',turnaround:'Ronde via bekend keerpunt'},'repeat')}<div data-okr-sources><label class="oc-field"><span>Kies originele route(s)</span><select name="sourceIds" multiple size="4"></select></label><p class="oc-hint">Bij combineren worden gekozen routes in de getoonde volgorde gereden.</p><div class="oc-row"><button type="button" class="oc-secondary" data-order="up">Omhoog</button><button type="button" class="oc-secondary" data-order="down">Omlaag</button></div></div><div data-okr-target>${field('targetKm','Gewenste rondelengte (km)','50','type="number" min=".1" max="200" step=".1"')}${field('tolerance','Afstandstolerantie (%)','10','type="number" min="0" max="50"')}</div>${field('speed','Gemiddelde snelheid (km/u)','25','type="number" min="1" max="100" step="1"')}${check('avoidFerries','Vermijd veerponten',true)}${check('unknown','Toon ook ongeverifieerde metadata (onbekende veerpont/ondergrond)',false)}${selector('surface','Ondergrondseis',{any:'Alleen bekende voorkeur beoordelen',paved:'Enkel bevestigde verharde segmenten',unpaved:'Enkel bevestigde onverharde segmenten'},'any')}${check('newRoads','Ik wil eventueel nieuwe wegen ontdekken (offline niet beschikbaar)')}</section>
 <section class="oc-section" data-okr-points><h3>2 · Bekende GPS-punten kiezen</h3><div data-picker="start"></div><div data-picker="end"></div><div data-picker="via"></div><p class="oc-hint">Geen automatisch vastklikken op de dichtstbijzijnde weg. De geselecteerde punten moeten echt in de geladen route staan. A/B gebruikt start, einde en optioneel tussenpunt; ronde gebruikt start en optioneel tussenpunt; keerpunt gebruikt start/einde.</p></section>
 <details class="oc-section" data-confirm-details><summary>3 · Aansluitingen en rijrichting bevestigen</summary><p class="oc-hint">Alleen exact overeenkomende GPS-coördinaten nadat je de fysieke aansluiting hebt bevestigd. Overlappingen en bruggen verbinden niet automatisch.</p><div data-picker="junctionA"></div><div data-picker="junctionB"></div>${check('confirmJunction','Ik bevestig dat deze exacte punten dezelfde berijdbare aansluiting op hetzelfde niveau zijn.')}<button type="button" class="oc-secondary" data-okr-junction>Bevestig aansluiting</button><div class="okr-junction-list" data-junction-list></div><div data-picker="direction"></div>${check('confirmDirection','Ik bevestig dat dit originele segment in beide richtingen gereden kan worden.')}<button type="button" class="oc-secondary" data-okr-direction>Bevestig beide richtingen</button><p class="oc-hint" data-direction-status></p>${check('reverse','Rijd geselecteerde eerdere route(s) in omgekeerde richting')}</details>
 <button type="button" class="oc-primary" data-okr-plan>Bereken bekende GPS-route</button><p class="oc-error" role="alert" data-okr-error></p></div>
 <div class="okr-results"><div class="oc-intro"><p class="oc-kicker">Lokale routeplanning</p><h3>Vergelijk echte opgenomen lijnen</h3><p>GPS-lengte, verwacht fietstijd, ruwe hoogte als aanwezig, bekende ondergrond en bron. Huidige wegtoegang blijft onbekend.</p></div><div class="oc-empty" data-okr-results-empty><h3>Nog geen lokaal routevoorstel</h3><p>Kies een eerder traject of expliciete bekende punten.</p></div><div data-okr-results hidden><h3>Routevoorstellen</h3><div class="okr-cards" data-okr-cards></div><div class="oc-detail" data-okr-detail></div></div></div></div></div></section>`;
 const q=s=>container.querySelector(s),root=q('.okr-panel'),input=n=>q('[name="'+n+'"]'),error=q('[data-okr-error]');
 const alive=()=>!dead&&typeof getOwner==='function'&&getOwner()===ownerId;
 function clearSensitive(){bundle=null;tracks=[];graph=null;junctions=[];candidates=[];selected=[];revision=null;for(const el of container.querySelectorAll('[data-picker]'))el.replaceChildren();input('sourceIds')?.replaceChildren();q('[data-okr-detail]')?.replaceChildren();q('[data-okr-cards]')?.replaceChildren();q('[data-junction-list]')?.replaceChildren();if(q('[data-okr-content]'))q('[data-okr-content]').hidden=true;if(q('[data-okr-empty]'))q('[data-okr-empty]').hidden=false;if(q('[data-okr-results]'))q('[data-okr-results]').hidden=true;if(q('[data-okr-results-empty]'))q('[data-okr-results-empty]').hidden=false;}
 function ensureFresh(){if(!alive()){clearSensitive();return false;}const latest=readBundle(getLoadedGeometries,ownerId,getOwner);if(!latest||latest.revision!==revision){clearSensitive();return false;}return true;}
 function compile(){graph=compileKnownRoadGraph({tracks,junctions});}
 function label(id){return bundle?.metadata.find(m=>m.id===id)?.name??'Originele route';}
 function renderPicker(key,title){
   const host=q('[data-picker="'+key+'"]');host.innerHTML=`<fieldset class="okr-point"><legend>${esc(title)}</legend><label class="oc-field"><span>Originele route</span><select data-pick-track><option value="">Niet geselecteerd</option>${optionsHTML(tracks.map(t=>({id:t.id,name:label(t.id)})))}</select></label><div class="oc-row"><label class="oc-field"><span>Segment</span><select data-pick-segment disabled></select></label><label class="oc-field"><span>GPS-punt (1…n)</span><input data-pick-point type="number" min="1" value="1" disabled></label></div><p class="oc-hint" data-pick-info>Geen punt geselecteerd.</p></fieldset>`;
   const trackSelect=host.querySelector('[data-pick-track]'),segSelect=host.querySelector('[data-pick-segment]'),pointInput=host.querySelector('[data-pick-point]'),info=host.querySelector('[data-pick-info]');
   const refreshPoint=()=>{const t=tracks.find(t=>t.id===trackSelect.value),s=t?.segments[Number(segSelect.value)];pointInput.disabled=!s;pointInput.max=s?.points.length??1;if(Number(pointInput.value)>Number(pointInput.max))pointInput.value='1';const p=s?.points[Number(pointInput.value)-1];info.textContent=p?`${p[1].toFixed(6)}, ${p[0].toFixed(6)} · hoogte ${p[2]==null?'onbekend':number(p[2])+' m'} · ${s.direction==='confirmed-two-way'?'beide richtingen bevestigd':'opgenomen richting'}`:'Geen punt geselecteerd.';};
   trackSelect.onchange=()=>{const t=tracks.find(t=>t.id===trackSelect.value);segSelect.disabled=!t;segSelect.innerHTML=t?t.segments.map((s,i)=>`<option value="${i}">Segment ${i+1} (${s.points.length} punten)</option>`).join(''):'';pointInput.value='1';refreshPoint();};
   segSelect.onchange=()=>{pointInput.value='1';refreshPoint();};pointInput.oninput=refreshPoint;
 }
 function picked(key){
   const host=q('[data-picker="'+key+'"]'),trackId=host.querySelector('[data-pick-track]')?.value;
   if(!trackId)return null;
   const segmentIndex=Number(host.querySelector('[data-pick-segment]').value),pointIndex=Number(host.querySelector('[data-pick-point]').value)-1;
   const point=tracks.find(t=>t.id===trackId)?.segments[segmentIndex]?.points[pointIndex];
   if(!point||!Number.isInteger(pointIndex)||pointIndex<0)throw new RangeError('Kies een bestaand GPS-punt.');
   return {trackId,segmentIndex,pointIndex,nodeId:knownNodeId(trackId,segmentIndex,pointIndex),point};
 }
 function renderJunctions(){
   q('[data-junction-list]').innerHTML=junctions.map((j,i)=>`<div class="okr-junction"><span>${esc(label(j.members[0].trackId))} · punt ${j.members[0].pointIndex+1} ↔ ${esc(label(j.members[1].trackId))} · punt ${j.members[1].pointIndex+1}</span><button type="button" class="oc-secondary" data-remove-junction="${i}">Verwijder</button></div>`).join('');
 }
 function reload(){
   clearSensitive();if(!alive())return;
   try{bundle=readBundle(getLoadedGeometries,ownerId,getOwner);if(!bundle?.tracks.length)return;
     // Clone only normalized geometry/metadata supplied by the already authorized archive picker.
     tracks=bundle.tracks.map(t=>({id:t.id,source:t.source,permission:t.permission,world:t.world,segments:t.segments.map(s=>({points:s.points.map(p=>p.slice(0,3)),direction:'observed-forward',closureConfirmed:false,...(Array.isArray(s.edgeMetadata)?{edgeMetadata:s.edgeMetadata.map(e=>({surface:e?.surface,ferry:e?.ferry,provenance:e?.provenance}))}:{})}))}));revision=bundle.revision;compile();
     q('[data-okr-content]').hidden=false;q('[data-okr-empty]').hidden=true;q('[data-okr-count]').textContent=tracks.length+' tijdelijke originele buitenroute(s) · '+graph.sourceVertexCount+' bekende GPS-punten. Geen nieuwe weg.';
     input('sourceIds').innerHTML=optionsHTML(tracks.map(t=>({id:t.id,name:label(t.id)})));if(tracks.length)input('sourceIds').options[0].selected=true;
     for(const [k,v] of [['start','Startpunt'],['end','Eind- of keerpunt'],['via','Optioneel tussenpunt'],['junctionA','Aansluiting A'],['junctionB','Aansluiting B'],['direction','Segmentrichting']])renderPicker(k,v);updateOperation();
   }catch(e){clearSensitive();q('[data-okr-empty] h3').textContent='Originele route niet beschikbaar';q('[data-okr-empty] p').textContent=e.message;}
 }
 function updateOperation(){const op=input('operation').value,prior=op==='repeat'||op==='combine';q('[data-okr-sources]').hidden=!prior;q('[data-okr-target]').hidden=op!=='loop';q('[data-okr-points]').hidden=prior;q('[data-picker="end"]').hidden=op==='loop';}
 function invalidateResults(){candidates=[];q('[data-okr-results]').hidden=true;q('[data-okr-results-empty]').hidden=false;q('[data-okr-detail]').replaceChildren();q('[data-okr-cards]').replaceChildren();}
 function selectedRoute(){return candidates[selectedIndex];}
 function renderDetail(){
   const r=selectedRoute();if(!r)return;
   const m=knownRouteToCreatorCandidate(r,{id:'local-'+selectedIndex,speedKmh:Number(input('speed').value),title:'Bekende GPS-route'});
   q('[data-okr-detail]').innerHTML=`<h3>Bekende GPS-route ${selectedIndex+1}</h3><div class="okr-notice">Geplande route uit oorspronkelijke GPS. Huidige berijdbaarheid en toegang niet geverifieerd.</div><div class="oc-detail-grid"><div><h4>Geografische GPS-lijn</h4><div class="oc-detail-map">${actualMap(r.coordinates)}</div><p>Geen externe stratenkaart.</p></div><div><h4>Hoogteprofiel (ruwe GPS)</h4><div class="oc-profile">${actualProfile(r.coordinates)}</div><p>Verhard ${number(m.surface.pavedPct,1)}% · Onverhard ${number(m.surface.unpavedPct,1)}% · Onbekend ${number(m.surface.unknownPct,1)}%</p><p>Veerpont: ${m.hasFerries===null?'onbekend':m.hasFerries?'in bron bevestigd':'geen in geverifieerde bron'} · Weer: onbekend</p><p>Oorspronkelijke routes: ${esc(r.sourceTrackIds.map(label).join(', '))}</p><p>Nieuwe fysieke wegen: 0 m · Nieuwe tegels: onbekend</p></div></div><div class="okr-export">${check('exportConfirm','Ik controleer zelf de actuele toegang, wegkwaliteit en verkeerssituatie; deze GPX bevat alleen een geplande GPS-route.')}<button type="button" class="oc-primary" data-okr-export disabled>Download geplande GPX</button><p class="oc-hint">Geen tijdstippen, vermogensdata of ritrecord. Bestand wordt alleen na deze klik lokaal gedownload.</p></div>`;
   input('exportConfirm').onchange=()=>{q('[data-okr-export]').disabled=!input('exportConfirm').checked;};
 }
 function renderResults(){
   q('[data-okr-results-empty]').hidden=true;q('[data-okr-results]').hidden=false;
   q('[data-okr-cards]').innerHTML=candidates.map((r,i)=>{
     const m=knownRouteToCreatorCandidate(r,{id:'local-'+i,speedKmh:Number(input('speed').value),title:'Bekende GPS-route'});
     return `<button type="button" class="oc-candidate okr-card" data-result-index="${i}" aria-pressed="${i===selectedIndex}"><div class="oc-map">${actualMap(r.coordinates)}</div><div class="oc-card-content"><strong>Bekende GPS-route ${i+1}</strong><div class="oc-stats"><div><b>${number(m.actualDistanceKm,2)}</b><small>km</small></div><div><b>${number(m.actualAscentMeters)}</b><small>hoogtemeters (ruw)</small></div><div><b>${duration(m.durationSeconds)}</b><small>verwachte duur</small></div></div><span class="oc-mini">Wegtoegang: onbekend · ${m.surface.unknownPct>0?'ondergrond onbekend':'ondergrond uit bron'} · ${r.closed?'gesloten':'A/B'}</span></div></button>`;
   }).join('');renderDetail();
 }
 function plan(){
   error.textContent='';invalidateResults();if(!ensureFresh()){q('[data-okr-empty] p').textContent='Geopende GPS-selectie is gewijzigd. Laad de actuele bestanden opnieuw.';return;}
   const op=input('operation').value,ids=Array.from(input('sourceIds').selectedOptions).map(o=>o.value),speed=Number(input('speed').value),target=Number(input('targetKm').value),tol=Number(input('tolerance').value);
   if(!Number.isFinite(speed)||speed<1||speed>100||!Number.isFinite(target)||target<.1||target>200||!Number.isFinite(tol)||tol<0||tol>50)throw new RangeError('Controleer snelheid, rondelengte en tolerantie.');
   const constraints={avoidFerries:input('avoidFerries').checked,allowUnknown:input('unknown').checked,surfacePreference:input('surface').value};
   const reverse=input('reverse').checked;
   let results=[];
   if(op==='repeat') {if(ids.length!==1)throw new RangeError('Kies één originele GPS-route.');results=[repeatKnownTrack(graph,ids[0],{...constraints,reverse})];}
   else if(op==='combine'){if(ids.length<2)throw new RangeError('Kies minimaal twee originele routes.');results=[combineKnownRoutes(graph,ids.map(trackId=>({trackId,reverse})),constraints)];}
   else {
     const a=picked('start'),b=picked('end'),v=picked('via');
     if(!a)throw new RangeError('Kies een bekend startpunt.');
     if(op==='loop')results=findKnownLoops(graph,{...constraints,startNodeId:a.nodeId,viaNodeIds:v?[v.nodeId]:undefined,targetKm:target,tolerancePct:tol,maxResults:6});
     else if(op==='turnaround'){if(!b)throw new RangeError('Kies een bekend keerpunt.');results=[routeKnownPath(graph,a.nodeId,a.nodeId,{...constraints,viaNodeIds:[...(v?[v.nodeId]:[]),b.nodeId]})];}
     else {if(!b)throw new RangeError('Kies een bekend eindpunt.');results=[routeKnownPath(graph,a.nodeId,b.nodeId,{...constraints,viaNodeIds:v?[v.nodeId]:[]})];}
   }
   candidates=results.filter(r=>r.status==='known-route');selectedIndex=0;
   if(!candidates.length)throw new RangeError(errors[results[0]?.status]??'Geen bekende ronde binnen de gewenste afstand gevonden.');
   if(input('newRoads').checked)error.textContent='Nieuwe, nog niet gereden wegen zijn offline niet beschikbaar; alleen bekende GPS-geometrie wordt getoond.';
   renderResults();
 }
 root.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return;
   try{
    if(b.matches('[data-okr-exit]')){onExit?.();return;}
    if(b.matches('[data-okr-refresh]')){reload();return;}
    if(!ensureFresh()){clearSensitive();return;}
    if(b.matches('[data-okr-plan]')){plan();return;}
    if(b.matches('[data-order]')){const select=input('sourceIds'),items=Array.from(select.options),ordered=b.dataset.order==='up'?items:items.reverse();for(const option of ordered){if(!option.selected)continue;if(b.dataset.order==='up'&&option.previousElementSibling&&!option.previousElementSibling.selected)select.insertBefore(option,option.previousElementSibling);if(b.dataset.order==='down'&&option.nextElementSibling&&!option.nextElementSibling.selected)select.insertBefore(option.nextElementSibling,option);}invalidateResults();return;}
    if(b.matches('[data-okr-junction]')){
      if(!input('confirmJunction').checked)throw new RangeError('Bevestig eerst de fysieke aansluiting.');
      const a=picked('junctionA'),c=picked('junctionB');if(!a||!c)throw new RangeError('Kies beide bekende GPS-punten.');
      const proposed={id:'local-junction-'+Date.now()+'-'+junctions.length,confirmed:true,members:[a,c].map(({trackId,segmentIndex,pointIndex})=>({trackId,segmentIndex,pointIndex}))};
      const next=[...junctions,proposed],nextGraph=compileKnownRoadGraph({tracks,junctions:next});junctions=next;graph=nextGraph;input('confirmJunction').checked=false;renderJunctions();invalidateResults();error.textContent='Aansluiting tijdelijk bevestigd.';return;
    }
    if(b.matches('[data-remove-junction]')){junctions=junctions.filter((_,i)=>i!==Number(b.dataset.removeJunction));compile();renderJunctions();invalidateResults();return;}
    if(b.matches('[data-okr-direction]')){
      if(!input('confirmDirection').checked)throw new RangeError('Bevestig eerst de beide rijrichtingen.');
      const a=picked('direction');if(!a)throw new RangeError('Kies een oorspronkelijk segment.');
      const t=tracks.find(t=>t.id===a.trackId);t.segments[a.segmentIndex].direction='confirmed-two-way';compile();input('confirmDirection').checked=false;invalidateResults();q('[data-direction-status]').textContent='Beide richtingen bevestigd voor '+label(a.trackId)+' / segment '+(a.segmentIndex+1)+'.';return;
    }
    if(b.matches('[data-result-index]')){selectedIndex=Number(b.dataset.resultIndex);renderResults();return;}
    if(b.matches('[data-okr-export]')){
      if(!input('exportConfirm')?.checked||!selectedRoute())throw new RangeError('Bevestig de controle van de route voordat je downloadt.');
      const gpx=exportPlannedKnownGpx(selectedRoute()),blob=new win.Blob([gpx],{type:'application/gpx+xml'}),url=win.URL.createObjectURL(blob),link=doc.createElement('a');
      link.href=url;link.download='vride-geplande-bekende-gps-route.gpx';link.hidden=true;root.append(link);link.click();link.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),1000);return;
    }
   }catch(err){error.textContent=err.message??'Bekende route kon niet worden gemaakt.';}
 });
 // Filter/route edits invalidate a previously planned result and its export consent.
 root.addEventListener('change',e=>{if(e.target.name==='operation')updateOperation();if(e.target.closest('.okr-controls')&&!e.target.matches('[name="confirmJunction"],[name="confirmDirection"]'))invalidateResults();});
 function destroy(){if(dead)return;dead=true;win.removeEventListener('vride-auth-state-changing',destroy);win.removeEventListener('pagehide',destroy);clearSensitive();root.remove();}
 win.addEventListener('vride-auth-state-changing',destroy);win.addEventListener('pagehide',destroy);
 reload();return {destroy};
}
