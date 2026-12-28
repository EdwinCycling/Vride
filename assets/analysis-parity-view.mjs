// Integrated views for personal training goals, similar rides and measured power.
import {GOAL_METRICS,GOAL_PERIODS,loadGoals,saveGoals,goalProgress,matchRides,compareRides,powerProfile} from './analysis-parity-model.mjs';

const NS='http://www.w3.org/2000/svg';
const GOAL_INFO={
 distanceMeters:['Afstand','Distance','Distanz','km',1000],
 movingSeconds:['Beweegtijd','Moving time','Bewegungszeit','uur',3600],
 ascentMeters:['Stijging','Elevation gain','Höhenmeter','m',1],
 rides:['Ritten','Rides','Fahrten','ritten',1]
};
const PERIOD_INFO={week:['Week','Week','Woche'],month:['Maand','Month','Monat'],year:['Jaar','Year','Jahr']};
const RIDE_INFO={
 distanceMeters:['Afstand','Distance','Distanz'],movingSeconds:['Beweegtijd','Moving time','Bewegungszeit'],
 ascentMeters:['Stijging','Elevation gain','Höhenmeter'],averageSpeedKmh:['Gem. snelheid','Avg speed','Ø Geschwindigkeit'],
 averagePower:['Gem. vermogen','Avg power','Ø Leistung'],averageHeartRate:['Gem. hartslag','Avg heart rate','Ø Herzfrequenz']
};
function element(tag,cls='',content=''){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(content!==''&&content!==null)node.textContent=String(content);
 return node;
}
function button(label,fn,kind=''){
 const node=element('button','ap-button '+kind,label);
 node.type='button';node.addEventListener('click',fn);return node;
}
function field(label,control){
 const wrapper=element('label','ap-field');wrapper.append(element('span','',label),control);return wrapper;
}
function select(options,value){
 const node=element('select');
 for(const [key,label] of options){const option=element('option','',label);option.value=key;node.append(option);}
 node.value=value;return node;
}
function svg(tag,attrs={},label=''){
 const node=document.createElementNS(NS,tag);
 for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
 if(label)node.textContent=label;
 return node;
}

export function mountAnalysisParity({host,page,rows,period,asOfDay,archivePartial,owner,getOwner,
 state={},polylines=new Map(),effortResults=[],eligibleCount,loadProfile,openRide,navigate,language='nl'}){
 const lang=typeof language==='function'?language():language;
 const locale=String(lang).startsWith('nl')?'nl-NL':String(lang).startsWith('de')?'de-DE':'en-GB';
 const tr=(nl,en,de=en)=>locale==='nl-NL'?nl:locale==='de-DE'?de:en;
 const label=items=>items[locale==='nl-NL'?0:locale==='de-DE'?2:1];
 const num=(value,digits=0)=>Number.isFinite(value)?new Intl.NumberFormat(locale,{maximumFractionDigits:digits}).format(value):'—';
 const date=day=>{
  if(!day||!/^\d{4}-\d{2}-\d{2}$/.test(day))return '—';
  const d=new Date(day+'T12:00:00Z');
  return Number.isFinite(+d)?new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(d):'—';
 };
 const metricValue=(key,value)=>{
  if(!Number.isFinite(value))return '—';
  if(key==='distanceMeters')return num(value/1000,1)+' km';
  if(key==='movingSeconds'){const m=Math.round(value/60);return num(Math.floor(m/60))+' h '+num(m%60)+' min';}
  if(key==='ascentMeters')return num(value)+' m';
  if(key==='averageSpeedKmh')return num(value,1)+' km/h';
  if(key==='averagePower')return num(value)+' W';
  if(key==='averageHeartRate')return num(value)+' bpm';
  return num(value);
 };
 const goalValue=(key,value)=>{
  if(!Number.isFinite(value))return '—';
  if(key==='distanceMeters')return num(value/1000,1)+' km';
  if(key==='movingSeconds')return num(value/3600,1)+' h';
  if(key==='ascentMeters')return num(value)+' m';
  return num(value)+' '+tr('ritten','rides','Fahrten');
 };
 const alive=()=>!!owner&&getOwner?.()===owner;
 const root=element('div','ap-root');
 host.append(root);
 let controller=null,disposed=false,resizeObserver=null,resizeFallback=null;
 const clearObserver=()=>{resizeObserver?.disconnect();resizeObserver=null;if(resizeFallback)window.removeEventListener('resize',resizeFallback);resizeFallback=null;};
 const eyebrow=text=>element('p','ap-eyebrow',text);
 function intro(kicker,title,description){
  const header=element('header','ap-intro');
  header.append(eyebrow(kicker),element('h3','ap-title',title),element('p','ap-lead',description));
  root.append(header);return header;
 }
 function notice(message,kind='info'){
  const node=element('p','ap-notice '+kind,message);node.setAttribute('role','status');return node;
 }
 const rideName=r=>r?.routeName||tr('Naamloze rit','Unnamed ride','Fahrt ohne Namen');
 const rideLabel=r=>rideName(r)+' · '+date(r.day);
 const periodName=p=>label(PERIOD_INFO[p]||[p,p,p]);

 function goalsPage(){
  let goals=[],editing=null,error='',storageError=false;
  const getStorage=()=>globalThis.localStorage;
  try{if(alive())goals=loadGoals(getStorage(),owner);}catch{storageError=true;}
  function persist(next){
   if(!alive())return false;
   try{saveGoals(getStorage(),owner,next);goals=next;error='';storageError=false;return true;}
   catch{error=tr('Opslaan is niet gelukt. Controleer of lokale opslag beschikbaar is.','Could not save. Check that local storage is available.','Speichern fehlgeschlagen. Prüfe den lokalen Speicher.');return false;}
  }
  function draw(){
   root.replaceChildren();
   intro(tr('TRAININGSDOELEN','TRAINING GOALS','TRAININGSZIELE'),tr('Volg je voortgang','Track your progress','Fortschritt verfolgen'),
    tr('Stel doelen per week, maand of jaar. Je gedeelde periode en rittypefilters bepalen welke ritten meetellen.',
     'Set weekly, monthly or yearly goals. The shared period and ride-type filters determine which rides count.',
     'Lege Wochen-, Monats- oder Jahresziele fest. Zeitraum und Fahrtarten bestimmen die berücksichtigten Fahrten.'));
   const toolbar=element('div','ap-toolbar');
   toolbar.append(element('p','ap-muted',tr('Doelen worden alleen op dit apparaat bewaard.','Goals are stored on this device only.','Ziele werden nur auf diesem Gerät gespeichert.')),
    button(tr('+ Doel toevoegen','+ Add goal','+ Ziel hinzufügen'),()=>{if(alive()){editing={};error='';draw();root.querySelector('.ap-form select')?.focus();}},'primary'));
   root.append(toolbar);
   if(storageError||error)root.append(notice(error||tr('Lokale doelen konden niet worden geladen.','Local goals could not be loaded.','Lokale Ziele konnten nicht geladen werden.'),'warning'));
   if(editing)drawForm();
   if(!goals.length&&!editing)root.append(empty(tr('Nog geen doelen ingesteld','No goals yet','Noch keine Ziele'),
    tr('Voeg een doel toe om je voortgang voor de gekozen periode te volgen.','Add a goal to follow progress for the selected period.','Füge ein Ziel hinzu, um deinen Fortschritt zu verfolgen.')));
   const list=element('div','ap-goal-list');
   for(const goal of goals){
    const progress=goalProgress(goal,rows,{...period,asOfDay,archivePartial});
    const card=element('article','ap-goal-card');
    const top=element('div','ap-card-top'),heading=element('div');
    heading.append(eyebrow(periodName(goal.period)),element('h4','',label(GOAL_INFO[goal.metric])+' '+tr('doel','goal','Ziel')));
    const actions=element('div','ap-actions');
    actions.append(button(tr('Bewerk','Edit','Bearbeiten'),()=>{if(alive()){editing={...goal};error='';draw();root.querySelector('.ap-form select')?.focus();}}),
     button(tr('Verwijder','Remove','Löschen'),()=>{
      if(!alive())return;
      if(!window.confirm(tr('Dit doel verwijderen?','Remove this goal?','Dieses Ziel löschen?')))return;
      if(persist(goals.filter(g=>g.id!==goal.id))){editing=null;draw();}else draw();
     },'quiet'));
    top.append(heading,actions);card.append(top);
    const values=element('div','ap-goal-values');
    values.append(element('strong','ap-big',goalValue(goal.metric,progress.value)),
     element('span','ap-muted',tr('van','of','von')+' '+goalValue(goal.metric,goal.target)));
    if(Number.isFinite(progress.percent))values.append(element('b','ap-percent',num(progress.percent)+'%'));
    card.append(values);
    const track=element('div','ap-track');track.setAttribute('role','progressbar');track.setAttribute('aria-label',label(GOAL_INFO[goal.metric]));
    if(Number.isFinite(progress.percent)){
     track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');
     track.setAttribute('aria-valuenow',String(Math.min(100,Math.max(0,progress.percent))));
     track.setAttribute('aria-valuetext',num(progress.percent)+'%');
     const fill=element('i');fill.style.width=Math.min(100,Math.max(0,progress.percent))+'%';track.append(fill);
    }else track.setAttribute('aria-valuetext',tr('Geen metingen','No measurements','Keine Messungen'));
    card.append(track);
    const foot=element('div','ap-goal-foot');
    foot.append(element('span','',date(progress.start)+' – '+date(progress.through)),
     element('span','',num(progress.measuredCount)+' / '+num(progress.rideCount)+' '+tr('ritten gemeten','rides measured','Fahrten gemessen')));
    card.append(foot);
    if(!progress.complete)card.append(notice(tr('De selectie of metingen zijn onvolledig. De voortgang kan hoger zijn.',
     'The selection or measurements are incomplete. Actual progress may be higher.','Die Auswahl oder Messungen sind unvollständig. Der Fortschritt kann höher sein.'),'warning'));
    list.append(card);
   }
   root.append(list);
  }
  function drawForm(){
   const form=element('form','ap-form'),metric=select(GOAL_METRICS.map(k=>[k,label(GOAL_INFO[k])]),editing.metric||'distanceMeters');
   const frequency=select(GOAL_PERIODS.map(k=>[k,periodName(k)]),editing.period||'week');
   const target=element('input');target.type='number';target.min='0.01';target.step='any';target.required=true;
   const targetField=field('',target);
   const updateTarget=()=>{
    const info=GOAL_INFO[metric.value],unit=metric.value==='movingSeconds'?tr('uur','hours','Stunden'):
     metric.value==='rides'?tr('ritten','rides','Fahrten'):info[3];
    targetField.firstChild.textContent=tr('Doel','Target','Ziel')+' ('+unit+')';
    target.step=metric.value==='rides'?'1':'any';target.min=metric.value==='rides'?'1':'0.01';
   };
   if(editing.metric&&Number.isFinite(editing.target))target.value=String(editing.target/GOAL_INFO[editing.metric][4]);
   metric.addEventListener('change',()=>{target.value='';updateTarget();});updateTarget();
   form.append(element('h4','',editing.id?tr('Doel bewerken','Edit goal','Ziel bearbeiten'):tr('Nieuw doel','New goal','Neues Ziel')));
   const fields=element('div','ap-form-fields');fields.append(field(tr('Meting','Metric','Messwert'),metric),
    field(tr('Periode','Period','Zeitraum'),frequency),targetField);form.append(fields);
   const actions=element('div','ap-actions'),save=element('button','ap-button primary',tr('Opslaan','Save','Speichern'));
   save.type='submit';actions.append(save,button(tr('Annuleren','Cancel','Abbrechen'),()=>{editing=null;error='';draw();}));form.append(actions);
   form.addEventListener('submit',event=>{
    event.preventDefault();if(!alive()||!form.reportValidity())return;
    const value=Number(target.value)*GOAL_INFO[metric.value][4];
    if(!Number.isFinite(value)||value<=0||(metric.value==='rides'&&!Number.isInteger(value)))return;
    const id=editing.id||(globalThis.crypto?.randomUUID?.()||'goal-'+Date.now()+'-'+Math.random().toString(36).slice(2));
    const next=goals.filter(g=>g.id!==id);next.push({id,metric:metric.value,period:frequency.value,target:value});
    if(persist(next)){editing=null;draw();root.querySelector('.ap-toolbar button')?.focus();}
    else {const old=form.querySelector('[role=status]');old?.remove();form.append(notice(error,'warning'));}
   });
   root.append(form);
  }
  draw();
 }
 function empty(title,description){
  const box=element('div','ap-empty');box.append(element('h4','',title),element('p','',description));return box;
 }
 function matchedPage(){
  const sorted=rows.slice().sort((a,b)=>String(b.startedAt||b.day).localeCompare(String(a.startedAt||a.day)));
  if(!sorted.some(r=>r.id===state.referenceId))state.referenceId='';
  let search='',limit=20;
  function draw(){
   root.replaceChildren();
   intro(tr('RITVERGELIJKING','RIDE COMPARISON','FAHRTVERGLEICH'),tr('Vergelijk soortgelijke ritten','Compare similar rides','Ähnliche Fahrten vergleichen'),
    tr('Bekijk hoe een rit zich verhoudt tot eerdere of latere ritten in je selectie.',
     'See how a ride compares with earlier or later rides in your selection.','Vergleiche eine Fahrt mit früheren oder späteren Fahrten deiner Auswahl.'));
   const controls=element('section','ap-section');
   controls.append(element('h4','',tr('Kies een referentierit','Choose a reference ride','Referenzfahrt wählen')));
   const inputs=element('div','ap-match-inputs'),query=element('input');query.type='search';query.value=search;
   query.placeholder=tr('Naam of datum','Name or date','Name oder Datum');
   const picker=select([['',tr('Kies een rit','Choose a ride','Fahrt wählen')]],state.referenceId);
   const count=element('p','ap-muted');count.setAttribute('role','status');
   function fill(){
    const q=query.value.trim().toLocaleLowerCase(locale);
    const matches=sorted.filter(r=>!q||((r.routeName||'')+' '+r.day).toLocaleLowerCase(locale).includes(q));
    const current=sorted.find(r=>r.id===state.referenceId);
    const options=matches.slice(0,100);
    if(current&&!options.some(r=>r.id===current.id))options.unshift(current);
    picker.replaceChildren();
    const add=(id,name)=>{const o=element('option','',name);o.value=id;picker.append(o);};
    add('',tr('Kies een rit','Choose a ride','Fahrt wählen'));
    for(const r of options)add(r.id,rideLabel(r));
    picker.value=state.referenceId||'';
    count.textContent=matches.length>100?tr('Eerste 100 van ','First 100 of ','Erste 100 von ')+num(matches.length)+tr(' resultaten. Verfijn je zoekopdracht.',' matches. Refine your search.',' Ergebnissen. Suche weiter eingrenzen.'):'';
   }
   query.addEventListener('input',()=>{search=query.value;fill();});
   picker.addEventListener('change',()=>{if(!alive())return;state.referenceId=picker.value;state.matchId='';limit=20;draw();root.querySelector('select')?.focus();});
   inputs.append(field(tr('Zoek rit','Search rides','Fahrten suchen'),query),field(tr('Referentierit','Reference ride','Referenzfahrt'),picker));
   controls.append(inputs,count);fill();root.append(controls);
   const reference=sorted.find(r=>r.id===state.referenceId);
   if(!reference){root.append(empty(tr('Kies een referentierit','Choose a reference ride','Referenzfahrt wählen'),
    tr('Vergelijkbare ritten verschijnen hier zodra je een rit kiest.','Similar rides appear here after you choose a ride.','Nach der Auswahl erscheinen ähnliche Fahrten hier.')));return;}
   const matches=matchRides(rows,reference.id,polylines);
   if(!matches.some(m=>m.row.id===state.matchId))state.matchId=matches[0]?.row.id||'';
   const ref=element('div','ap-reference');
   ref.append(eyebrow(tr('REFERENTIERIT','REFERENCE RIDE','REFERENZFAHRT')),element('strong','',rideLabel(reference)),
    button(tr('Open rit','Open ride','Fahrt öffnen'),()=>{if(alive())openRide?.(reference.id);},'quiet'));
   root.append(ref);
   const note=element('p','ap-muted',tr('Routevorm gebruikt beschikbare GPS-punten. Zonder beide routes zijn gelijke naam en afstand alleen aanwijzingen voor een match.',
    'Route shape uses available GPS points. Without both routes, matching names and distances only suggest a match.',
    'Die Streckenform nutzt verfügbare GPS-Punkte. Ohne beide Strecken sind gleiche Namen und Distanzen nur Hinweise.'));
   root.append(note);
   if(!matches.length){root.append(empty(tr('Geen vergelijkbare ritten','No similar rides','Keine ähnlichen Fahrten'),
    tr('Binnen de gekozen filters is geen rit met voldoende overeenkomst gevonden. Verruim de periode of kies een andere rit.',
     'No sufficiently similar ride was found in the selected filters. Expand the period or choose another ride.',
     'In der Auswahl wurde keine ausreichend ähnliche Fahrt gefunden. Erweitere den Zeitraum oder wähle eine andere Fahrt.')));return;}
   const result=element('section','ap-section'),list=element('div','ap-match-list');
   result.append(element('h4','',tr('Gevonden ritten','Matching rides','Passende Fahrten')+' · '+num(matches.length)));
   for(const match of matches.slice(0,limit)){
    const r=match.row,b=button('',()=>{if(!alive())return;state.matchId=r.id;draw();root.querySelector('.ap-compare-focus')?.focus();},'match');
    b.setAttribute('aria-pressed',String(r.id===state.matchId));
    const details=element('span','ap-match-details');
    details.append(element('strong','',rideName(r)),element('small','',date(r.day)+' · '+metricValue('distanceMeters',r.distanceMeters)));
    b.append(details,element('span','ap-match-tag',match.method==='route-shape'?tr('Routevorm','Route shape','Streckenform'):tr('Naamsuggestie','Name suggestion','Namensvorschlag')));
    list.append(b);
   }
   result.append(list);
   if(matches.length>limit)result.append(button(tr('Meer ritten tonen','Show more rides','Mehr Fahrten anzeigen'),()=>{limit+=20;draw();},'quiet'));
   const other=matches.find(m=>m.row.id===state.matchId)?.row;
   if(!other){root.append(result);return;}
   const compare=element('section','ap-section'),head=element('div','ap-card-top'),heading=element('div');
   compare.tabIndex=-1;compare.classList.add('ap-compare-focus');
   heading.append(eyebrow(tr('DETAILVERGELIJKING','DETAILED COMPARISON','DETAILVERGLEICH')),
    element('h4','',tr('Verschil per meting','Difference by metric','Unterschied je Messwert')));
   head.append(heading,button(tr('Open vergeleken rit','Open compared ride','Verglichene Fahrt öffnen'),()=>{if(alive())openRide?.(other.id);},'quiet'));
   compare.append(head);
   const wrap=element('div','ap-table-wrap'),table=element('table','ap-table'),thead=element('thead'),hr=element('tr'),body=element('tbody');
   for(const title of [tr('Meting','Metric','Messwert'),tr('Referentie','Reference','Referenz'),tr('Vergelijking','Compared','Vergleich'),tr('Verschil','Difference','Unterschied')]){
    const th=element('th','',title);th.scope='col';hr.append(th);
   }
   thead.append(hr);table.append(thead);
   for(const line of compareRides(reference,other)){
    const row=element('tr'),th=element('th','',label(RIDE_INFO[line.key]||[line.key,line.key,line.key]));th.scope='row';row.append(th);
    const difference=Number.isFinite(line.delta)?(line.delta>0?'+':line.delta<0?'−':'')+metricValue(line.key,Math.abs(line.delta)):'—';
    const diff=element('td','',difference);
    if(Number.isFinite(line.percent))diff.append(element('small','ap-muted',(line.percent>0?'+':'')+num(line.percent,1)+'%'));
    row.append(element('td','',metricValue(line.key,line.reference)),element('td','',metricValue(line.key,line.other)),diff);body.append(row);
   }
   table.append(body);wrap.append(table);compare.append(wrap);root.append(compare,result);
  }
  draw();
 }
 function durationLabel(seconds){
  if(seconds<60)return num(seconds)+' s';
  return num(seconds/60,1)+' min';
 }
 function powerChart(container,profile){
  clearObserver();
  function drawChart(){
   if(disposed||!container.isConnected)return;
   const width=Math.max(280,Math.min(1100,Math.round(container.clientWidth||760))),height=width<500?260:340;
   const l=width<500?49:66,r=width-18,t=22,b=height-45;
   const valid=profile.filter(p=>Number.isFinite(p.watts)&&p.watts>=0);
   const max=Math.max(1,...valid.map(p=>p.watts)),step=max>200?50:max>80?25:max>20?10:5,ceiling=Math.ceil(max*1.08/step)*step;
   const x=s=>l+(r-l)*(Math.log(s/5)/Math.log(3600/5)),y=w=>b-(b-t)*w/ceiling;
   const chart=svg('svg',{viewBox:'0 0 '+width+' '+height,role:'img','aria-label':tr('Vermogen per duur in watt','Power by duration in watts','Leistung nach Dauer in Watt'),class:'ap-chart'});
   const add=(tag,attrs,text)=>{const node=svg(tag,attrs,text);chart.append(node);return node;};
   for(let i=0;i<=4;i++){
    const w=ceiling*i/4,yy=y(w);
    add('line',{x1:l,x2:r,y1:yy,y2:yy,class:'ap-gridline'});
    add('text',{x:l-7,y:yy+4,'text-anchor':'end',class:'ap-axis'},num(w)+' W');
   }
   const ticks=width<500?[5,30,300,3600]:[5,15,30,60,300,1200,3600];
   for(const s of ticks){
    const xx=x(s);add('line',{x1:xx,x2:xx,y1:t,y2:b,class:'ap-vgrid'});
    add('text',{x:xx,y:b+20,'text-anchor':s===5?'start':s===3600?'end':'middle',class:'ap-axis'},s<60?num(s)+' s':num(s/60)+' m');
   }
   add('line',{x1:l,x2:r,y1:b,y2:b,class:'ap-baseline'});
   let group=[];
   function finish(){
    if(group.length>1){
     const points=group.map(p=>x(p.durationSeconds)+','+y(p.watts)).join(' ');
     add('polygon',{points:x(group[0].durationSeconds)+','+b+' '+points+' '+x(group.at(-1).durationSeconds)+','+b,class:'ap-area'});
     add('polyline',{points,class:'ap-curve'});
    }
    group=[];
   }
   for(const p of profile){if(Number.isFinite(p.watts)&&p.watts>=0)group.push(p);else finish();}
   finish();
   for(const p of valid){
    const point=add('circle',{cx:x(p.durationSeconds),cy:y(p.watts),r:5,class:'ap-point'});
    point.append(svg('title',{},durationLabel(p.durationSeconds)+' · '+num(p.watts)+' W · '+rideName(p)));
   }
   container.replaceChildren(chart);
  }
  drawChart();
  if(typeof ResizeObserver==='function'){
   let lastWidth=container.clientWidth;
   resizeObserver=new ResizeObserver(()=>{const width=container.clientWidth;if(width!==lastWidth){lastWidth=width;drawChart();}});
   resizeObserver.observe(container);
  }
  else{resizeFallback=drawChart;window.addEventListener('resize',resizeFallback);}
 }
 function profilePage(){
  intro(tr('VERMOGENSPROFIEL','POWER PROFILE','LEISTUNGSPROFIL'),tr('Je beste vermogen per duur','Your best power by duration','Deine beste Leistung nach Dauer'),
   tr('Vergelijk je beste aaneengesloten vermogensintervallen uit gemeten ritten binnen de gekozen periode.',
    'Compare your best continuous recorded power intervals within the selected period.',
    'Vergleiche deine besten durchgehend gemessenen Leistungsintervalle im gewählten Zeitraum.'));
  const profile=powerProfile(effortResults,rows);
  const section=element('section','ap-section'),head=element('div','ap-card-top'),heading=element('div');
  heading.append(eyebrow(tr('GEMETEN INTERVALLEN','RECORDED INTERVALS','GEMESSENE INTERVALLE')),
   element('h4','',tr('Vermogenscurve','Power curve','Leistungskurve')));
  const actions=element('div','ap-actions'),progress=element('p','ap-muted');
  progress.setAttribute('role','status');progress.setAttribute('aria-live','polite');
  const start=button(tr('Start berekening','Start calculation','Berechnung starten'),()=>void calculate(false),'primary');
  const retry=button(tr('Probeer mislukte ritten opnieuw','Retry failed rides','Fehlgeschlagene Fahrten wiederholen'),()=>void calculate(true));
  const cancel=button(tr('Stop','Stop','Stoppen'),()=>controller?.abort(),'quiet');
  cancel.hidden=true;
  const scope=JSON.stringify([period.start,period.end,rows.map(r=>r.id)]);
  const last=state.profileScope===scope?state.profileStatus:null;
  const statusText=p=>{
   if(!p)return '';
   const base=num(p.completed)+' / '+num(p.total)+' '+tr('ritten verwerkt','rides processed','Fahrten verarbeitet');
   return base+(p.failed?' · '+num(p.failed)+' '+tr('mislukt','failed','fehlgeschlagen'):'')+
    (p.rateLimited?' · '+tr('Limiet bereikt. Probeer later opnieuw.','Rate limit reached. Try again later.','Limit erreicht. Später erneut versuchen.')+
     (Number.isFinite(p.retryAt)&&Number.isFinite(+new Date(p.retryAt))?' '+tr('Vanaf','From','Ab')+' '+
      new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'}).format(new Date(p.retryAt)):''):'')+
    (p.authRequired?' · '+tr('Controleer je Strava-koppeling en toestemming.','Check your Strava connection and permission.','Prüfe deine Strava-Verbindung und Berechtigung.'):'')+
    (p.stopped?' · '+tr('Gestopt. Je kunt later doorgaan.','Stopped. You can resume later.','Gestoppt. Du kannst später fortfahren.'):'')+
    (p.stalled?' · '+tr('Geen voortgang. Probeer opnieuw.','No progress. Try again.','Kein Fortschritt. Versuche es erneut.'):'');
  };
  const count=Number.isFinite(eligibleCount)?eligibleCount:rows.length;
  const rowIds=new Set(rows.map(r=>r.id)),measuredIds=new Set(effortResults.filter(r=>
   rowIds.has(r.id)&&r.power?.some(p=>Number.isFinite(p.watts)&&p.watts>0)).map(r=>r.id));
  progress.textContent=last?statusText(last):num(measuredIds.size)+' / '+num(count)+' '+tr('ritten met berekend profiel','rides with a calculated profile','Fahrten mit berechnetem Profil');
  if((last?.completed||measuredIds.size)>0)start.textContent=tr('Doorgaan met berekenen','Resume calculation','Berechnung fortsetzen');
  retry.hidden=!(last?.failed>0);
  start.disabled=typeof loadProfile!=='function'||count===0||!!last&&last.completed>=last.total&&!last.rateLimited&&!last.authRequired;
  async function calculate(retryFailed){
   if(!alive()||typeof loadProfile!=='function'||controller)return;
   controller=new AbortController();const current=controller;
   start.disabled=true;retry.disabled=true;cancel.hidden=false;
   progress.textContent=tr('Metingen worden berekend…','Calculating measurements…','Messungen werden berechnet…');
   let latest=null,retryFirst=retryFailed;
   const retain=p=>{latest=p;state.profileStatus=p;state.profileScope=scope;};
   try{
    while(alive()&&!disposed&&!current.signal.aborted){
     let initial=null;
     const result=await loadProfile({signal:current.signal,retryFailed:retryFirst,onProgress:p=>{
      if(!alive()||disposed||current.signal.aborted)return;
      if(initial===null)initial=p.completed;
      retain(p);progress.textContent=statusText(p);
     }});
     retryFirst=false;
     if(!alive()||disposed)return;
     retain(result);
     if(result.rateLimited||result.authRequired||result.completed>=result.total)break;
     if(initial===null||result.completed<=initial){retain({...result,stalled:true});break;}
    }
    if(!alive()||disposed)return;
    if(current.signal.aborted)retain({...latest,stopped:true});
    if(navigate){navigate('power-profile');return;}
    progress.textContent=statusText(latest);
   }catch(error){
    if(!alive()||disposed)return;
    if(current.signal.aborted){
     if(latest)retain({...latest,stopped:true});
     if(navigate){navigate('power-profile');return;}
     progress.textContent=tr('Berekening gestopt.','Calculation stopped.','Berechnung gestoppt.');
    }else progress.textContent=tr('Berekening niet gelukt. Probeer opnieuw.','Calculation failed. Try again.','Berechnung fehlgeschlagen. Versuche es erneut.');
   }finally{
    if(controller===current)controller=null;
    if(!disposed){start.disabled=false;retry.disabled=false;cancel.hidden=true;}
   }
  }
  if(typeof loadProfile==='function'){
  actions.append(start,retry,cancel);head.append(heading,actions);section.append(head,progress,
   element('p','ap-muted',tr('Met je toestemming kan Vride detailmetingen van je eigen Strava-ritten ophalen, in reeksen van maximaal 25. Dit kan even duren. Je kunt stoppen en later doorgaan. Resultaten blijven alleen in deze sessie. Ontbrekende metingen blijven leeg.',
    'With your permission, Vride can request details for your own Strava rides in batches of up to 25. This may take a while. You can stop and resume later. Results remain in this session only. Missing measurements remain blank.',
    'Mit deiner Zustimmung kann Vride Details deiner Strava-Fahrten in Reihen von bis zu 25 abrufen. Das kann dauern. Du kannst stoppen und später fortfahren. Ergebnisse bleiben nur in dieser Sitzung. Fehlende Messwerte bleiben leer.')));
  }else{
   head.append(heading);section.append(head,progress,element('p','ap-muted',tr('Opgeslagen vermogensprofielen blijven zichtbaar. Nieuwe berekeningen zijn tijdelijk gepauzeerd.','Saved power profiles remain visible. New calculations are temporarily paused.','Gespeicherte Leistungsprofile bleiben sichtbar. Neue Berechnungen sind vorübergehend pausiert.')));
  }
  const chart=element('div','ap-chart-wrap');section.append(chart);root.append(section);
  if(profile.some(p=>Number.isFinite(p.watts)))powerChart(chart,profile);
  else chart.append(empty(tr('Nog geen vermogenscurve','No power curve yet','Noch keine Leistungskurve'),
   tr('Start de berekening om beschikbare vermogensintervallen voor deze selectie te tonen.',
    'Start the calculation to show available power intervals for this selection.',
    'Starte die Berechnung, um verfügbare Leistungsintervalle dieser Auswahl anzuzeigen.')));
  const details=element('section','ap-section');
  details.append(element('h4','',tr('Exacte waarden per duur','Exact values by duration','Exakte Werte je Dauer')));
  const wrap=element('div','ap-table-wrap'),table=element('table','ap-table'),thead=element('thead'),hr=element('tr'),body=element('tbody');
  for(const name of [tr('Duur','Duration','Dauer'),tr('Beste vermogen','Best power','Beste Leistung'),tr('Rit','Ride','Fahrt'),tr('Datum','Date','Datum')]){
   const th=element('th','',name);th.scope='col';hr.append(th);
  }
  thead.append(hr);table.append(thead);
  for(const p of profile){
   const row=element('tr'),th=element('th','',durationLabel(p.durationSeconds));th.scope='row';row.append(th);
   row.append(element('td','ap-number',Number.isFinite(p.watts)?num(p.watts,1)+' W':'—'));
   const ride=element('td');
   if(p.rideId)ride.append(button(rideName(p),()=>{if(alive())openRide?.(p.rideId);},'link'));
   else ride.textContent='—';
   row.append(ride,element('td','',date(p.day)));body.append(row);
  }
  table.append(body);wrap.append(table);details.append(wrap,
   button(tr('Bekijk gemeten beste prestaties','View recorded best efforts','Gemessene Bestleistungen ansehen'),()=>{if(alive())navigate?.('efforts');},'quiet'));
  root.append(details);
 }
 if(page==='goals')goalsPage();
 else if(page==='matched')matchedPage();
 else if(page==='power-profile')profilePage();
 return ()=>{disposed=true;controller?.abort();clearObserver();root.remove();};
}
