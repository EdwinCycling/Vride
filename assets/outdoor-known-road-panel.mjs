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
const ROUTE_COLORS=['#c1fa8a','#72d9f3','#ffad75','#d1abf6','#ffe17b','#f2a6ca'];
// One common geographic extent for comparison, never affects the exported geometry.
function compareMap(routes,selectedIndex=0,colors=ROUTE_COLORS){
 if(!routes?.length||routes.some(r=>!r.coordinates?.length))return '<p>Geen geografische route</p>';
 const base=routes[0].coordinates[0][0];let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 const unwrap=(x,last)=>{while(x-last>180)x-=360;while(x-last< -180)x+=360;return x;};
 const points=routes.map(r=>{let last=base;const list=[];const step=Math.max(1,Math.ceil(r.coordinates.length/3999));r.coordinates.forEach((v,i)=>{const x=unwrap(v[0],last),y=v[1];last=x;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);if(i%step===0||i===r.coordinates.length-1)list.push([x,y]);});return list;});
 const corr=Math.max(.001,Math.cos((minY+maxY)/2*Math.PI/180)),w=Math.max(.0000001,(maxX-minX)*corr),h=Math.max(.0000001,maxY-minY),scale=Math.min(450/w,240/h),ox=(500-w*scale)/2,oy=(290-h*scale)/2;
 const out=points.map((list,i)=>{const xy=list.map(([x,y])=>[(ox+(x-minX)*corr*scale).toFixed(2),(oy+(maxY-y)*scale).toFixed(2)]);const line=xy.map(p=>p.join(',')).join(' '),a=xy[0],b=xy.at(-1),color=colors[i%colors.length],chosen=i===selectedIndex;return {i,svg:`<polyline points="${line}" stroke="${color}" stroke-width="${chosen?5:3}" opacity="${chosen?1:.75}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>${chosen?`<circle cx="${a[0]}" cy="${a[1]}" r="6" fill="#d9ffa3"/><circle cx="${b[0]}" cy="${b[1]}" r="4" fill="#ff9870"/>`:''}`};});
 return `<svg role="img" aria-label="${routes.length>1?'Geografische vergelijking van bekende GPS-lijnen op één schaal; geen stratenkaart':'Geografische lijn van de oorspronkelijke GPS-punten; geen stratenkaart'}" viewBox="0 0 500 290"><rect width="500" height="290" fill="#16383e"/><path d="M0 58H500M0 116H500M0 174H500M0 232H500M100 0V290M200 0V290M300 0V290M400 0V290" stroke="#68898755" fill="none"/>${out.filter(x=>x.i!==selectedIndex).map(x=>x.svg).join('')}${out.find(x=>x.i===selectedIndex)?.svg??''}</svg>`;
}
const actualMap=(points,color=ROUTE_COLORS[0])=>compareMap([{coordinates:points}],0,[color]);
/** Evidence only: no route time/weather inferred from recorded history; whole forward original span is a separate reference. */
export function describeKnownAlternative(route,{index=0,speedKmh,targetKm=null,tolerancePct=0,operation='repeat',constraints={},metadata=[]}={}){
 const m=knownRouteToCreatorCandidate(route,{id:'local-'+index,speedKmh,title:'Bekende GPS-route'}),profile=summarizeOriginalElevationProfile(route.coordinates);
 const target=operation==='loop'&&Number.isFinite(targetKm)&&targetKm>0?targetKm:null,delta=target===null?null:m.actualDistanceKm-target;
 const edges=route.sourceEdges,source=route.sourceTrackIds.length===1?metadata.find(r=>r.id===route.sourceTrackIds[0]):null;
 const wholeForward=operation==='repeat'&&source&&Number.isFinite(source.recordedSpanSeconds)&&Number.isInteger(source.recordedSpanPointCount)&&source.recordedSpanPointCount===route.coordinates.length&&edges.length===route.coordinates.length-1&&edges.every((e,i)=>e.trackId===source.id&&e.segmentIndex===0&&e.edgeIndex===i&&!e.reverse);
 const recordedSpanSeconds=wholeForward?source.recordedSpanSeconds:null;
 const ferry=constraints.avoidFerries===true?(m.hasFerries===false?'confirmed':m.hasFerries===true?'mismatch':'unknown'):'not-requested';
 const surface=constraints.surfacePreference==='paved'||constraints.surfacePreference==='unpaved'?(m.surface.unknownPct>1e-6?'unknown':m.surface[constraints.surfacePreference+'Pct']>=100-1e-6?'confirmed':'mismatch'):'not-requested';
 const distance=target===null?'not-requested':Math.abs(delta)<=target*tolerancePct/100+1e-9?'confirmed':'mismatch';
 return {index,...m,distanceDeltaKm:delta,distanceDeltaPct:target===null?null:delta/target*100,targetKm:target,targetDurationSeconds:target===null?null:target*3600/speedKmh,expectedDurationDeltaSeconds:target===null?null:delta*3600/speedKmh,recordedSpanSeconds,elevationCoveragePct:profile.distanceCoverage*100,elevationPointCoveragePct:profile.pointCoverage*100,filterStatus:{distance,surface,ferry},weatherAvailable:false};
}
export function sortKnownAlternatives(rows,order){
 const rank=r=>order==='ascent'?(Number.isFinite(r.actualAscentMeters)?-r.actualAscentMeters:Infinity):order==='coverage'?(r.surface?.unknownPct??100):order==='length'?r.actualDistanceKm:order==='duration'?r.durationSeconds:Math.abs(r.distanceDeltaKm??0);
 return [...rows].sort((a,b)=>{const av=rank(a),bv=rank(b);return av<bv?-1:av>bv?1:a.index-b.index;});
}
const signed=(x,d=1,unit='')=>Number.isFinite(x)?`${Math.abs(x)<.005?'':x>0?'+':'−'}${number(Math.abs(x),d)}${unit}`:'onbekend';
const FILTER_LABEL={confirmed:'Bevestigd',unknown:'Onbekend',mismatch:'Wijkt af','not-requested':'Geen eis'};
function filterBadges(m){return Object.entries(m.filterStatus).map(([k,v])=>`<span class="okr-filter ${v}">${{distance:'Afstand',surface:'Ondergrond',ferry:'Veerpont'}[k]}: ${FILTER_LABEL[v]}</span>`).join('');}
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
/** Validate only controls that actually apply to the selected operation. */
export function readKnownRoadActiveControls(operation,{speed,target,tolerance}={}){
 const number=value=>typeof value==='number'?value:typeof value==='string'&&value.trim()!==''?Number(value):NaN;
 if(!['repeat','edit','combine','loop','turnaround'].includes(operation))throw new RangeError('Kies een geldige routebewerking.');
 const speedKmh=number(speed);if(!Number.isFinite(speedKmh)||speedKmh<1||speedKmh>100)throw new RangeError('Controleer je gemiddelde snelheid (1–100 km/u).');
 if(operation!=='loop')return {speedKmh,targetKm:null,tolerancePct:null};
 const targetKm=number(target),tolerancePct=number(tolerance);if(!Number.isFinite(targetKm)||targetKm<.1||targetKm>200||!Number.isFinite(tolerancePct)||tolerancePct<0||tolerancePct>50)throw new RangeError('Controleer de rondelengte (0,1–200 km) en afstandstolerantie (0–50%).');
 return {speedKmh,targetKm,tolerancePct};
}
/** Local map model: project exact original vertex indexes, including dateline wrapping. */
export function knownVertexPickerModel(points){
 if(!Array.isArray(points)||points.length<2||points.length>200000)throw new RangeError('Kies een begrensd bestaand GPS-segment.');
 let previous=null,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 const geo=points.map(p=>{if(!Array.isArray(p)||!Number.isFinite(p[0])||p[0]<-180||p[0]>180||!Number.isFinite(p[1])||p[1]<-90||p[1]>90)throw new RangeError('Ongeldig GPS-punt.');let x=p[0],y=p[1];if(previous!==null){while(x-previous>180)x-=360;while(x-previous< -180)x+=360;}previous=x;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);return [x,y];});
 const corr=Math.max(.001,Math.cos((minY+maxY)/2*Math.PI/180)),w=Math.max(1e-7,(maxX-minX)*corr),h=Math.max(1e-7,maxY-minY),scale=Math.min(450/w,240/h),ox=(500-w*scale)/2,oy=(290-h*scale)/2;
 return geo.map(([x,y])=>[ox+(x-minX)*corr*scale,oy+(maxY-y)*scale]);
}
export function pickKnownVertex(projected,x,y,radius){
 if(!Array.isArray(projected)||!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(radius)||radius<=0)return null;
 let index=null,best=radius*radius;for(let i=0;i<projected.length;i++){const [px,py]=projected[i],d=(px-x)**2+(py-y)**2;if(d<best){best=d;index=i;}}return index;
}
/** Wizard route source validation: only fields used by the selected operation. */
export function knownRoadWizardSourceError(operation,{ids=[],start=null,end=null}={}){
 if(operation==='repeat')return ids.length===1?null:'Kies één originele GPS-route.';
 if(operation==='combine')return ids.length>=2?null:'Kies minimaal twee originele routes.';
 if(!['edit','loop','turnaround'].includes(operation))return 'Kies een geldige routebewerking.';
 if(!start)return 'Kies een bekend startpunt.';if(operation!=='loop'&&!end)return 'Kies een bekend eind- of keerpunt.';return null;
}
/** Ordered, distinct original source IDs; never infer or change a junction. */
export function editKnownRouteOrder(ids,action,id,available){
 if(!Array.isArray(ids)||!Array.isArray(available)||ids.length>20||new Set(ids).size!==ids.length||ids.some(x=>!available.includes(x)))throw new RangeError('Ongeldige routevolgorde.');
 const next=[...ids],i=next.indexOf(id);
 if(action==='add'){if(!available.includes(id)||i>=0||next.length>=20)return next;next.push(id);}
 else if(action==='remove'){if(i>=0)next.splice(i,1);}
 else if(action==='up'||action==='down'){const j=i+(action==='up'?-1:1);if(i>=0&&j>=0&&j<next.length)[next[i],next[j]]=[next[j],next[i]];}
 else throw new RangeError('Ongeldige routebewerking.');
 return next;
}
export function mountKnownRoadPanel(container,{ownerId,getOwner,getLoadedGeometries,onExit}={}){
 const doc=container.ownerDocument,win=doc.defaultView;
 let bundle=null,tracks=[],graph=null,junctions=[],selected=[],candidates=[],selectedIndex=0,dead=false,revision=null,lastComparison=null;
 container.innerHTML=`<section class="outdoor-creator okr-panel"><header class="oc-header"><div><p class="oc-kicker">vRide / Ontdekken</p><h2>Mijn bekende GPS-wegen</h2><p>Herhaal, bewerk en combineer eerder opgenomen buitenroutes, volledig lokaal.</p></div><button type="button" class="oc-secondary" data-okr-exit>Terug naar routecreator</button></header><div class="okr-body">
 <div class="okr-notice"><strong>Geen externe routeprovider gebruikt.</strong> Alleen eigen geopende originele GPS-bestanden; actuele toegang, wegdek en weer zijn niet automatisch geverifieerd. Geen onbekende wegen of gefingeerde verbindingen.</div>
 <div data-okr-empty class="oc-empty"><h3>Geen tijdelijke originele GPS-ritten</h3><p>Ga naar Heatmap & Explorer en open je eigen originele GPX-, TCX- of FIT-bestand.</p><button class="oc-secondary" data-okr-refresh>Opnieuw laden</button></div>
 <div class="okr-grid" data-okr-content hidden><div class="okr-controls"><section class="oc-section"><h3>1 · Bron & routewens</h3><p class="oc-hint" data-okr-count></p>${selector('operation','Wat wil je doen?',{repeat:'Eerder traject herhalen',edit:'A/B via bekende GPS-punten',combine:'Eerdere routes combineren',loop:'Bekende ronde zoeken',turnaround:'Ronde via bekend keerpunt'},'repeat')}<div data-okr-sources><label class="oc-field" data-repeat-source><span>Kies originele route</span><select name="sourceIds"></select></label><div data-combine-source hidden><p class="oc-hint">Voeg routes toe in de gewenste rijvolgorde. Alleen expliciet bevestigde aansluitingen tussen de brontrajecten kunnen worden gebruikt.</p><label class="oc-field"><span>Originele route toevoegen</span><select name="addSourceId"></select></label><button type="button" class="oc-secondary" data-add-source>Voeg toe</button><ol class="okr-selected-sources" data-selected-sources aria-label="Gekozen rijvolgorde"></ol><p class="oc-hint" data-source-count aria-live="polite"></p></div></div><div data-okr-target>${field('targetKm','Gewenste rondelengte (km)','50','type="number" min=".1" max="200" step=".1"')}${field('tolerance','Afstandstolerantie (%)','10','type="number" min="0" max="50"')}</div>${field('speed','Gemiddelde snelheid (km/u)','25','type="number" min="1" max="100" step="1"')}${check('avoidFerries','Vermijd veerponten',true)}${check('unknown','Toon ook ongeverifieerde metadata (onbekende veerpont/ondergrond)',false)}${selector('surface','Ondergrondseis',{any:'Alleen bekende voorkeur beoordelen',paved:'Enkel bevestigde verharde segmenten',unpaved:'Enkel bevestigde onverharde segmenten'},'any')}${check('newRoads','Ik wil eventueel nieuwe wegen ontdekken (offline niet beschikbaar)')}</section>
 <section class="oc-section" data-okr-points><h3>2 · Bekende GPS-punten kiezen</h3><div data-picker="start"></div><div data-picker="end"></div><div data-picker="via"></div><p class="oc-hint">Geen automatisch vastklikken op de dichtstbijzijnde weg. De geselecteerde punten moeten echt in de geladen route staan. A/B gebruikt start, einde en optioneel tussenpunt; ronde gebruikt start en optioneel tussenpunt; keerpunt gebruikt start/einde.</p></section>
 <details class="oc-section" data-confirm-details><summary>3 · Aansluitingen en rijrichting bevestigen</summary><p class="oc-hint">Alleen exact overeenkomende GPS-coördinaten nadat je de fysieke aansluiting hebt bevestigd. Overlappingen en bruggen verbinden niet automatisch.</p><div data-picker="junctionA"></div><div data-picker="junctionB"></div>${check('confirmJunction','Ik bevestig dat deze exacte punten dezelfde berijdbare aansluiting op hetzelfde niveau zijn.')}<button type="button" class="oc-secondary" data-okr-junction>Bevestig aansluiting</button><div class="okr-junction-list" data-junction-list></div><div data-picker="direction"></div>${check('confirmDirection','Ik bevestig dat dit originele segment in beide richtingen gereden kan worden.')}<button type="button" class="oc-secondary" data-okr-direction>Bevestig beide richtingen</button><p class="oc-hint" data-direction-status></p>${check('reverse','Rijd geselecteerde eerdere route(s) in omgekeerde richting')}</details>
 <button type="button" class="oc-primary" data-okr-plan>Bereken bekende GPS-route</button><p class="oc-error" role="alert" data-okr-error></p></div>
 <div class="okr-results"><div class="oc-intro"><p class="oc-kicker">Lokale routeplanning</p><h3>Vergelijk echte opgenomen lijnen</h3><p>GPS-lengte, verwacht fietstijd, ruwe hoogte als aanwezig, bekende ondergrond en bron. Huidige wegtoegang blijft onbekend.</p></div><div class="oc-empty" data-okr-results-empty><h3>Nog geen lokaal routevoorstel</h3><p>Kies een eerder traject of expliciete bekende punten.</p></div><div data-okr-results hidden><h3>Routevoorstellen</h3><div class="okr-compare" data-okr-comparison></div><div class="okr-sort"><label class="oc-field"><span>Sorteer alternatieven</span><select name="alternativeSort"><option value="target">Dichtst bij afstandsdoel</option><option value="length">Kortste afstand</option><option value="duration">Kortste verwachte duur</option><option value="ascent">Meeste bekende hoogtemeters</option><option value="coverage">Meeste bekende ondergrond</option></select></label></div><div class="okr-cards" data-okr-cards></div><div class="oc-detail" data-okr-detail></div></div></div></div></div></section>`;
 const q=s=>container.querySelector(s),root=q('.okr-panel'),input=n=>q('[name="'+n+'"]'),error=q('[data-okr-error]');
 // Keep the existing graph inputs and validators; only present the relevant part per step.
 const controls=q('.okr-controls'),resultPane=q('.okr-results'),grid=q('[data-okr-content]'),oldSource=controls.querySelector('section'),pointsSection=q('[data-okr-points]'),advancedDetails=q('[data-confirm-details]'),planButton=q('[data-okr-plan]');
 const titles=['Wat wil je rijden?','Kies je bron en routepunten','Jouw voorkeuren','Bekijk je route'];let wizardStep=1;
 const makeStep=(number,title,hint)=>{const section=doc.createElement('section');section.className='oc-section';section.dataset.okrStep=String(number);const heading=doc.createElement('h3');heading.textContent=title;heading.tabIndex=-1;section.append(heading);if(hint){const p=doc.createElement('p');p.className='oc-hint';p.textContent=hint;section.append(p);}return section;};
 const step1=makeStep(1,titles[0],'Kies één ritvorm. Alleen de passende routeopties verschijnen in de volgende stappen.');step1.append(input('operation').closest('label'));
 const step2=makeStep(2,titles[1],'Gebruik alleen jouw reeds geopende oorspronkelijke GPS-bestanden; aansluitingen worden niet verzonnen.');oldSource.querySelector('h3').textContent='Originele GPS-bron';step2.append(q('[data-okr-count]'),q('[data-okr-sources]'),pointsSection);pointsSection.querySelector('h3').textContent='Kies GPS-punten';
 const step3=makeStep(3,titles[2],'Stel in wat voor rit je wilt plannen. Onbekende informatie wordt duidelijk gemarkeerd.');step3.append(q('[data-okr-target]'),input('speed').closest('label'),input('surface').closest('label'),input('avoidFerries').closest('label'),input('unknown').closest('label'));const newRoadNote=doc.createElement('p');newRoadNote.className='oc-hint';newRoadNote.textContent='Nieuwe, nog niet gereden wegen zijn niet beschikbaar in deze lokale planner.';step3.append(newRoadNote);input('newRoads').closest('label').hidden=true;input('newRoads').disabled=true;step3.append(input('newRoads').closest('label'),advancedDetails);advancedDetails.querySelector('summary').textContent='Geavanceerd · aansluitingen en rijrichting';step3.append(planButton);
 const step4=makeStep(4,titles[3],'Bekijk de berekende GPS-lijn en routegegevens. Download pas nadat je de actuele wegtoegang hebt gecontroleerd.');
 const nav=doc.createElement('div');nav.className='oc-detail';nav.style.cssText='display:flex;flex-direction:column;gap:8px';const progress=doc.createElement('div');progress.setAttribute('role','status');progress.style.cssText='font-weight:750;font-size:13px';const stepList=doc.createElement('ol');stepList.style.cssText='display:flex;gap:8px;flex-wrap:wrap;list-style:none;padding:0;margin:0;font-size:12px';for(const [i,title] of titles.entries()){const item=doc.createElement('li');item.textContent=(i+1)+'. '+title;item.style.cssText='border:1px solid #79918a;border-radius:8px;padding:5px 8px';stepList.append(item);}const actions=doc.createElement('div');actions.className='oc-row';const back=doc.createElement('button'),next=doc.createElement('button');back.type=next.type='button';back.className='oc-secondary';next.className='oc-primary';back.textContent='Vorige stap';next.textContent='Volgende stap';back.setAttribute('data-wizard-back','');next.setAttribute('data-wizard-next','');actions.append(back,next);nav.append(progress,stepList);controls.replaceChildren(nav,step1,step2,step3,step4,error,actions);grid.style.gridTemplateColumns='minmax(0,1fr)';
 function showWizardStep(step){wizardStep=step;for(const [i,section] of [step1,step2,step3,step4].entries())section.hidden=i+1!==step;for(const [i,item] of Array.from(stepList.children).entries()){if(i+1===step){item.setAttribute('aria-current','step');item.style.background='#355b54';item.style.color='#fff';}else{item.removeAttribute('aria-current');item.style.background='transparent';item.style.color='inherit';}}progress.textContent=`Stap ${step} van 4 · ${titles[step-1]}`;back.hidden=step===1;next.hidden=step>=3;resultPane.hidden=step!==4;}
 function advanceWizard(){error.textContent='';if(wizardStep===1){showWizardStep(2);return;}if(wizardStep!==2)return;const op=input('operation').value,prior=op==='repeat'||op==='combine',ids=prior?chosenSourceIds(op):[];const start=prior?null:picked('start'),end=prior||op==='loop'?null:picked('end');const problem=knownRoadWizardSourceError(op,{ids,start,end});if(problem)throw new RangeError(problem);if(!prior)picked('via');showWizardStep(3);}
 showWizardStep(1);
 const alive=()=>!dead&&typeof getOwner==='function'&&getOwner()===ownerId;
 function clearSensitive(){bundle=null;tracks=[];graph=null;junctions=[];candidates=[];selected=[];revision=null;lastComparison=null;for(const el of container.querySelectorAll('[data-picker]'))el.replaceChildren();input('sourceIds')?.replaceChildren();input('addSourceId')?.replaceChildren();q('[data-selected-sources]')?.replaceChildren();q('[data-source-count]').textContent='';q('[data-okr-detail]')?.replaceChildren();q('[data-okr-cards]')?.replaceChildren();q('[data-okr-comparison]')?.replaceChildren();q('[data-junction-list]')?.replaceChildren();if(q('[data-okr-content]'))q('[data-okr-content]').hidden=true;if(q('[data-okr-empty]'))q('[data-okr-empty]').hidden=false;if(q('[data-okr-results]'))q('[data-okr-results]').hidden=true;if(q('[data-okr-results-empty]'))q('[data-okr-results-empty]').hidden=false;}
 function ensureFresh(){if(!alive()){clearSensitive();return false;}const latest=readBundle(getLoadedGeometries,ownerId,getOwner);if(!latest||latest.revision!==revision){clearSensitive();return false;}return true;}
 function compile(){graph=compileKnownRoadGraph({tracks,junctions});}
 function label(id){return bundle?.metadata.find(m=>m.id===id)?.name??'Originele route';}
 function renderPicker(key,title){
   const host=q('[data-picker="'+key+'"]');host.innerHTML=`<fieldset class="okr-point"><legend>${esc(title)}</legend><label class="oc-field"><span>Originele route</span><select data-pick-track><option value="">Niet geselecteerd</option>${optionsHTML(tracks.map(t=>({id:t.id,name:label(t.id)})))}</select></label><div class="oc-row"><label class="oc-field"><span>Segment</span><select data-pick-segment disabled></select></label><label class="oc-field"><span>GPS-punt (1…n)</span><input data-pick-point type="number" min="1" value="1" disabled></label></div><p class="oc-hint" data-pick-info>Geen punt geselecteerd.</p></fieldset>`;
   const trackSelect=host.querySelector('[data-pick-track]'),segSelect=host.querySelector('[data-pick-segment]'),pointInput=host.querySelector('[data-pick-point]'),info=host.querySelector('[data-pick-info]');
   let pickerModel=null,pickerSvg=null,marker=null;const selectable=['start','end','via'].includes(key),mapToggle=doc.createElement('button'),mapHost=doc.createElement('div'),mapStatus=doc.createElement('p');mapToggle.type='button';mapToggle.className='oc-secondary';mapToggle.textContent='Kies GPS-punt op kaart';mapToggle.setAttribute('data-pick-map-toggle','');mapToggle.setAttribute('aria-expanded','false');mapToggle.disabled=true;mapHost.hidden=true;mapHost.setAttribute('data-pick-map','');mapStatus.className='oc-hint';mapStatus.setAttribute('role','status');if(selectable){const fieldset=host.querySelector('fieldset'),manual=doc.createElement('details'),summary=doc.createElement('summary');summary.textContent='GPS-puntnummer handmatig';manual.append(summary,pointInput.closest('label'));fieldset.append(mapToggle,mapHost,mapStatus,manual);}
   const currentSegment=()=>tracks.find(t=>t.id===trackSelect.value)?.segments[Number(segSelect.value)];
   const updateMarker=()=>{if(!marker||!pickerModel)return;const p=pickerModel[Number(pointInput.value)-1];marker.setAttribute('visibility',p?'visible':'hidden');if(p){marker.setAttribute('cx',p[0]);marker.setAttribute('cy',p[1]);}};
   const buildPickerMap=()=>{pickerModel=null;pickerSvg=null;marker=null;mapHost.replaceChildren();if(mapHost.hidden)return;const segment=currentSegment();if(!segment)return;pickerModel=knownVertexPickerModel(segment.points);const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg');pickerSvg=svg;svg.setAttribute('viewBox','0 0 500 290');svg.setAttribute('role','img');svg.setAttribute('aria-label','Oorspronkelijke GPS-lijn van gekozen segment; kies exact bestaand punt');svg.style.cssText='display:block;width:100%;height:auto;background:#16383e;border-radius:8px;cursor:crosshair;touch-action:manipulation';const add=(tag,attrs)=>{const a=doc.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))a.setAttribute(k,v);svg.append(a);return a;};const step=Math.max(1,Math.ceil(pickerModel.length/3999)),path=pickerModel.filter((_,i)=>i%step===0||i===pickerModel.length-1).map(p=>p.map(x=>x.toFixed(2)).join(',')).join(' ');add('polyline',{points:path,fill:'none',stroke:'#c1fa8a','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round'});marker=add('circle',{r:8,fill:'#f0a768',stroke:'#fff','stroke-width':2,'data-pick-current':''});mapHost.append(svg);updateMarker();mapStatus.textContent='Klik dicht bij een bestaand GPS-punt. Geen stratenkaart of nieuwe weg; je kunt het puntnummer ook handmatig kiezen.';
    svg.addEventListener('click',event=>{if(!ensureFresh()||!pickerModel||pickerSvg!==svg)return;const matrix=svg.getScreenCTM();if(!matrix||!matrix.a||!matrix.d)return;const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const a=p.matrixTransform(matrix.inverse()),index=pickKnownVertex(pickerModel,a.x,a.y,16/Math.min(Math.abs(matrix.a),Math.abs(matrix.d)));if(index===null){mapStatus.textContent='Geen bestaand GPS-punt dichtbij de klik. Kies dichter bij de originele lijn.';return;}pointInput.value=String(index+1);refreshPoint();pointInput.dispatchEvent(new win.Event('change',{bubbles:true}));mapStatus.textContent='GPS-punt '+(index+1)+' geselecteerd uit dit segment; geen nieuwe verbinding.';});
   };
   mapToggle.onclick=()=>{if(!ensureFresh()||!selectable||!currentSegment())return;mapHost.hidden=!mapHost.hidden;mapToggle.setAttribute('aria-expanded',String(!mapHost.hidden));mapToggle.textContent=mapHost.hidden?'Kies GPS-punt op kaart':'Sluit GPS-puntkaart';mapStatus.textContent='';buildPickerMap();};
   const refreshPoint=()=>{const t=tracks.find(t=>t.id===trackSelect.value),s=t?.segments[Number(segSelect.value)];pointInput.disabled=!s;mapToggle.disabled=!s;pointInput.max=s?.points.length??1;if(Number(pointInput.value)>Number(pointInput.max))pointInput.value='1';const p=s?.points[Number(pointInput.value)-1];info.textContent=p?`${p[1].toFixed(6)}, ${p[0].toFixed(6)} · hoogte ${p[2]==null?'onbekend':number(p[2])+' m'} · ${s.direction==='confirmed-two-way'?'beide richtingen bevestigd':'opgenomen richting'}`:'Geen punt geselecteerd.';updateMarker();};
   trackSelect.onchange=()=>{const t=tracks.find(t=>t.id===trackSelect.value);segSelect.disabled=!t;segSelect.innerHTML=t?t.segments.map((s,i)=>`<option value="${i}">Segment ${i+1} (${s.points.length} punten)</option>`).join(''):'';pointInput.value='1';refreshPoint();buildPickerMap();};
   segSelect.onchange=()=>{pointInput.value='1';refreshPoint();buildPickerMap();};pointInput.oninput=refreshPoint;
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
     input('sourceIds').innerHTML=optionsHTML(tracks.map(t=>({id:t.id,name:label(t.id)})));if(tracks.length){input('sourceIds').options[0].selected=true;selected=[tracks[0].id];}renderSourceOrder();
     for(const [k,v] of [['start','Startpunt'],['end','Eind- of keerpunt'],['via','Optioneel tussenpunt'],['junctionA','Aansluiting A'],['junctionB','Aansluiting B'],['direction','Segmentrichting']])renderPicker(k,v);updateOperation();showWizardStep(1);
   }catch(e){clearSensitive();q('[data-okr-empty] h3').textContent='Originele route niet beschikbaar';q('[data-okr-empty] p').textContent=e.message;}
 }
 function chosenSourceIds(op){return op==='combine'?[...selected]:input('sourceIds').value?[input('sourceIds').value]:[];}
 function renderSourceOrder(){
   const available=tracks.filter(t=>!selected.includes(t.id)),add=input('addSourceId'),prior=add.value;
   add.innerHTML=available.length?optionsHTML(available.map(t=>({id:t.id,name:label(t.id)}))):'<option value="">Geen overige routes</option>';
   if(available.some(t=>t.id===prior))add.value=prior;
   add.disabled=!available.length||selected.length>=20;q('[data-add-source]').disabled=add.disabled;
   q('[data-selected-sources]').innerHTML=selected.map((id,i)=>`<li class="okr-selected-source"><strong>${i+1}. ${esc(label(id))}</strong><div class="okr-source-actions"><button type="button" class="oc-secondary" data-source-action="up" data-source-index="${i}" aria-label="Verplaats ${esc(label(id))} omhoog" ${i===0?'disabled':''}>↑ Omhoog</button><button type="button" class="oc-secondary" data-source-action="down" data-source-index="${i}" aria-label="Verplaats ${esc(label(id))} omlaag" ${i===selected.length-1?'disabled':''}>↓ Omlaag</button><button type="button" class="oc-secondary" data-source-action="remove" data-source-index="${i}" aria-label="Verwijder ${esc(label(id))}">Verwijder</button></div></li>`).join('');
   q('[data-source-count]').textContent=selected.length+' gekozen routes (minimaal 2, maximaal 20).';
 }
 function updateOperation(){const op=input('operation').value,prior=op==='repeat'||op==='combine';q('[data-okr-sources]').hidden=!prior;q('[data-repeat-source]').hidden=op!=='repeat';q('[data-combine-source]').hidden=op!=='combine';q('[data-okr-target]').hidden=op!=='loop';input('targetKm').disabled=input('tolerance').disabled=op!=='loop';q('[data-okr-points]').hidden=prior;q('[data-picker="end"]').hidden=op==='loop';}
 function invalidateResults(){candidates=[];lastComparison=null;q('[data-okr-comparison]').replaceChildren();q('[data-okr-results]').hidden=true;q('[data-okr-results-empty]').hidden=false;q('[data-okr-detail]').replaceChildren();q('[data-okr-cards]').replaceChildren();}
 function selectedRoute(){return candidates[selectedIndex];}
 function describe(r,i){return describeKnownAlternative(r,{index:i,...lastComparison,metadata:bundle?.metadata??[]});}
 function renderDetail(){
   const r=selectedRoute();if(!r)return;
   const m=describe(r,selectedIndex);
   q('[data-okr-detail]').innerHTML=`<h3>Bekende GPS-route ${selectedIndex+1}</h3><div class="okr-notice">Geplande route uit oorspronkelijke GPS. Huidige berijdbaarheid en toegang niet geverifieerd.</div><div class="okr-evidence">${filterBadges(m)}<span class="okr-filter unknown">Actuele toegang: onbekend</span></div><p class="oc-hint">${m.targetKm!==null?`Afstandsdoel ${number(m.targetKm,2)} km · afwijking ${signed(m.distanceDeltaKm,2," km")} (${signed(m.distanceDeltaPct,1,"%")}) · verwachte tijd ${signed(m.expectedDurationDeltaSeconds/60,0," min")} t.o.v. doel.`:"Geen afstandsdoel voor deze bewerking."}</p><p class="oc-hint">${m.recordedSpanSeconds===null?"Geen gemeten referentieduur voor dit traject.":`Oorspronkelijk geregistreerde tijdspanne: ${duration(m.recordedSpanSeconds)} (inclusief eventuele stops, geen toekomstige rijtijd).`}</p><div class="oc-detail-grid"><div><h4>Geografische GPS-lijn</h4><div class="oc-detail-map">${actualMap(r.coordinates)}</div><p>Geen externe stratenkaart.</p></div><div><h4>Hoogteprofiel (ruwe GPS)</h4><div class="oc-profile">${actualProfile(r.coordinates)}</div><p>Verhard ${number(m.surface.pavedPct,1)}% · Onverhard ${number(m.surface.unpavedPct,1)}% · Onbekend ${number(m.surface.unknownPct,1)}%</p><p>Hoogtedekking over afstand: ${number(m.elevationCoveragePct,1)}%. ${m.actualAscentMeters===null?"Totaal hoogtemeters onbekend; ontbrekende hoogte wordt niet ingevuld.":"Ruwe hoogtemeters uit originele GPS."}</p><p>Veerpont: ${m.hasFerries===null?'onbekend':m.hasFerries?'in bron bevestigd':'geen in geverifieerde bron'}</p><p class="okr-weather-hold"><strong>Wind & vertrekadvies: niet beschikbaar.</strong> Geen toekomstige lokale routevoorspelling geladen. Historisch ritweer voorspelt dit vertrek niet; geen route- of locatiegegevens verzonden.</p><p>Oorspronkelijke routes: ${esc(r.sourceTrackIds.map(label).join(', '))}</p><p>Nieuwe fysieke wegen: 0 m · Nieuwe tegels: onbekend</p></div></div><div class="okr-export">${check('exportConfirm','Ik controleer zelf de actuele toegang, wegkwaliteit en verkeerssituatie; deze GPX bevat alleen een geplande GPS-route.')}<button type="button" class="oc-primary" data-okr-export disabled>Download geplande GPX</button><p class="oc-hint">Geen tijdstippen, vermogensdata of ritrecord. Bestand wordt alleen na deze klik lokaal gedownload.</p></div>`;
   input('exportConfirm').onchange=()=>{q('[data-okr-export]').disabled=!input('exportConfirm').checked;};
 }
 function renderResults(){
   q('[data-okr-results-empty]').hidden=true;q('[data-okr-results]').hidden=false;
   const evidence=candidates.map((r,i)=>describe(r,i)),shown=sortKnownAlternatives(evidence,input('alternativeSort').value);
   q('[data-okr-comparison]').innerHTML=candidates.length>1?`<div class="oc-detail-map">${compareMap(candidates,selectedIndex)}</div><div class="okr-map-legend">${candidates.map((r,i)=>`<span><i style="background:${ROUTE_COLORS[i%ROUTE_COLORS.length]}"></i>Route ${i+1}${i===selectedIndex?' · geselecteerd':''}</span>`).join('')}</div><p class="oc-hint">Vergelijk ${candidates.length} bekende GPS-lijnen op dezelfde schaal. Geen nieuwe weg of actuele stratenkaart. Beperkte lokale zoekresultaten.</p>`:'<p class="oc-hint">Eén lokaal voorstel voor de gekozen bewerking; alternatieven zijn alleen mogelijk op aangesloten bekende GPS-wegen.</p>';
   q('[data-okr-cards]').innerHTML=shown.map(m=>{const i=m.index,r=candidates[i];return `<button type="button" class="oc-candidate okr-card" data-result-index="${i}" aria-pressed="${i===selectedIndex}"><div class="oc-map">${actualMap(r.coordinates,ROUTE_COLORS[i%ROUTE_COLORS.length])}</div><div class="oc-card-content"><strong><i class="okr-dot" style="background:${ROUTE_COLORS[i%ROUTE_COLORS.length]}"></i>Bekende GPS-route ${i+1}</strong><div class="oc-stats"><div><b>${number(m.actualDistanceKm,2)}</b><small>GPS-km</small></div><div><b>${number(m.actualAscentMeters)}</b><small>hoogtemeters (ruw)</small></div><div><b>${duration(m.durationSeconds)}</b><small>verwachte duur</small></div></div>${m.targetKm!==null?`<div class="okr-delta">Doel ${number(m.targetKm,2)} km · ${signed(m.distanceDeltaKm,2,' km')} / ${signed(m.distanceDeltaPct,1,'%')}</div>`:''}<span class="oc-mini">Hoogtedekking ${number(m.elevationCoveragePct,1)}% · ${r.closed?'gesloten':'A/B'} · ${r.sourceTrackIds.length} bronroute(s)</span><div class="okr-evidence">${filterBadges(m)}<span class="okr-filter unknown">Weer onbekend</span></div></div></button>`;}).join('');renderDetail();
 }
 function plan(){
   error.textContent='';invalidateResults();if(!ensureFresh()){q('[data-okr-empty] p').textContent='Geopende GPS-selectie is gewijzigd. Laad de actuele bestanden opnieuw.';return;}
   const op=input('operation').value,ids=chosenSourceIds(op);
   const {speedKmh:speed,targetKm:target,tolerancePct:tol}=readKnownRoadActiveControls(op,{speed:input('speed').value,target:input('targetKm').value,tolerance:input('tolerance').value});
   const constraints={avoidFerries:input('avoidFerries').checked,allowUnknown:input('unknown').checked,surfacePreference:input('surface').value};
   const reverse=input('reverse').checked;lastComparison={operation:op,speedKmh:speed,targetKm:target,tolerancePct:tol,constraints};
   let results=[];
   if(op==='repeat') {if(ids.length!==1)throw new RangeError('Kies één originele GPS-route.');results=[repeatKnownTrack(graph,ids[0],{...constraints,reverse})];}
   else if(op==='combine'){if(ids.length<2)throw new RangeError('Kies minimaal twee originele routes.');results=[combineKnownRoutes(graph,ids.map(trackId=>({trackId,reverse})),constraints)];}
   else {
     const a=picked('start'),b=op==='loop'?null:picked('end'),v=picked('via');
     if(!a)throw new RangeError('Kies een bekend startpunt.');
     if(op==='loop')results=findKnownLoops(graph,{...constraints,startNodeId:a.nodeId,viaNodeIds:v?[v.nodeId]:undefined,targetKm:target,tolerancePct:tol,maxResults:6});
     else if(op==='turnaround'){if(!b)throw new RangeError('Kies een bekend keerpunt.');results=[routeKnownPath(graph,a.nodeId,a.nodeId,{...constraints,viaNodeIds:[...(v?[v.nodeId]:[]),b.nodeId]})];}
     else {if(!b)throw new RangeError('Kies een bekend eindpunt.');results=[routeKnownPath(graph,a.nodeId,b.nodeId,{...constraints,viaNodeIds:v?[v.nodeId]:[]})];}
   }
   candidates=results.filter(r=>r.status==='known-route');selectedIndex=0;
   if(!candidates.length)throw new RangeError(errors[results[0]?.status]??'Geen bekende ronde binnen de gewenste afstand gevonden.');
   if(input('newRoads').checked)error.textContent='Nieuwe, nog niet gereden wegen zijn offline niet beschikbaar; alleen bekende GPS-geometrie wordt getoond.';
   renderResults();showWizardStep(4);
 }
 root.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return;
   try{
    if(b.matches('[data-okr-exit]')){onExit?.();return;}
    if(b.matches('[data-okr-refresh]')){reload();return;}
    if(!ensureFresh()){clearSensitive();return;}
    if(b.matches('[data-wizard-next]')){advanceWizard();return;}if(b.matches('[data-wizard-back]')){error.textContent='';showWizardStep(Math.max(1,wizardStep-1));return;}
    if(b.matches('[data-okr-plan]')){plan();return;}
    if(b.matches('[data-add-source],[data-source-action]')){
      if(input('operation').value!=='combine')return;
      const action=b.matches('[data-add-source]')?'add':b.dataset.sourceAction,id=action==='add'?input('addSourceId').value:selected[Number(b.dataset.sourceIndex)];
      selected=editKnownRouteOrder(selected,action,id,tracks.map(t=>t.id));error.textContent='';renderSourceOrder();invalidateResults();return;
    }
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
 root.addEventListener('change',e=>{if(e.target.name==='alternativeSort'&&candidates.length){renderResults();return;}if(e.target.name==='operation')updateOperation();if(e.target.closest('.okr-controls')&&!e.target.matches('[name="confirmJunction"],[name="confirmDirection"]'))invalidateResults();});
 function destroy(){if(dead)return;dead=true;win.removeEventListener('vride-auth-state-changing',destroy);win.removeEventListener('pagehide',destroy);clearSensitive();root.remove();}
 win.addEventListener('vride-auth-state-changing',destroy);win.addEventListener('pagehide',destroy);
 reload();return {destroy};
}
