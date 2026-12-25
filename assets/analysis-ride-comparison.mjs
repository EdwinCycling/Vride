const METRICS=Object.freeze([
 ['distanceMeters','Distance'],['movingSeconds','Moving time'],['ascentMeters','Elevation gain'],
 ['averageSpeedKmh','Average speed'],['averagePower','Average power'],['averageHeartRate','Average heart rate'],
 ['workKj','Work'],['calories','Calories']
]);
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;

/** Compare only the selected, owner-scoped summaries. Missing values and a
 * zero baseline never produce a percentage change. */
export function compareRideSummaries(rows,ids,baselineId){
 if(!Array.isArray(rows)||!Array.isArray(ids)||ids.length>4||new Set(ids).size!==ids.length)throw TypeError('Invalid ride selection.');
 const index=new Map(rows.map(r=>[r.id,r])),rides=ids.map(id=>index.get(id)).filter(Boolean);
 const baseline=rides.find(r=>r.id===baselineId)??rides[0]??null;
 const measurement=(r,key)=>{
  if(valid(r?.[key]))return {value:r[key],derived:false};
  if(key==='averageSpeedKmh'&&valid(r?.distanceMeters)&&valid(r?.movingSeconds)&&r.movingSeconds>0)
   return {value:3.6*r.distanceMeters/r.movingSeconds,derived:true};
  return {value:null,derived:false};
 };
 const metrics=METRICS.map(([key,label])=>{
  const base=measurement(baseline,key).value;
  return {key,label,values:rides.map(r=>{
   const {value,derived}=measurement(r,key),delta=value!==null&&base!==null?value-base:null;
   return {id:r.id,value,derived,delta,percent:delta!==null&&base>0?100*delta/base:null};
  })};
 });
 return {rides,baselineId:baseline?.id??null,metrics};
}

export function mountRideComparison({host,rows,state,language,format,dateText,openRide,partial=false}){
 const doc=host.ownerDocument,lang=String(language||'en').slice(0,2),tr=(en,nl,de)=>lang==='nl'?nl:lang==='de'?de:en;
 const el=(tag,cls='',text=null)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==null)n.textContent=String(text);return n;};
 const button=(label,cls,fn)=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
 const panel=title=>{const p=el('section','aw-panel aw-ride-compare-panel');p.append(el('h3','',title));return p;};
 const label=(title,control)=>{const l=el('label','aw-compare-field');l.append(el('span','',title),control);return l;};
 const ordered=rows.slice().sort((a,b)=>b.startedAt.localeCompare(a.startedAt)||a.id.localeCompare(b.id));
 if(!Array.isArray(state.ids))state.ids=ordered.slice(0,2).map(r=>r.id);
 const allowed=new Set(ordered.map(r=>r.id)),outside=state.ids.filter(id=>!allowed.has(id)).length;
 state.ids=state.ids.filter(id=>allowed.has(id));
 if(!METRICS.some(([key])=>key===state.metric))state.metric=METRICS[0][0];
 const root=el('div','aw-ride-compare'),controls=panel(tr('Select rides','Selecteer ritten','Fahrten auswählen'));
 controls.append(el('p','aw-muted',tr('Compare up to four rides in the shared period. Values come from the recorded ride summaries.','Vergelijk maximaal vier ritten in de gedeelde periode. De waarden komen uit de vastgelegde ritsamenvattingen.','Vergleiche bis zu vier Fahrten im gemeinsamen Zeitraum. Die Werte stammen aus den Fahrtzusammenfassungen.')));
 controls.append(el('p','aw-muted',tr('A speed marked ≈ is calculated from distance and moving time.','Een snelheid met ≈ is berekend uit afstand en beweegtijd.','Eine mit ≈ markierte Geschwindigkeit wird aus Distanz und Bewegungszeit berechnet.')));
 if(partial)controls.append(el('p','aw-empty',tr('The archive may be incomplete.','Het archief kan onvolledig zijn.','Das Archiv kann unvollständig sein.')));
 if(outside)controls.append(el('p','aw-muted',tr('Previously selected rides outside the shared filters were removed.','Eerder gekozen ritten buiten de gedeelde filters zijn uit de vergelijking gehaald.','Zuvor ausgewählte Fahrten außerhalb der gemeinsamen Filter wurden entfernt.')));
 const search=el('input');search.type='search';search.placeholder=tr('Search by name or date','Zoek op naam of datum','Nach Name oder Datum suchen');
 const choices=el('select'),add=button(tr('Add ride','Rit toevoegen','Fahrt hinzufügen'),'aw-button',()=>{
  if(choices.value&&state.ids.length<4&&!state.ids.includes(choices.value)){state.ids.push(choices.value);draw();}
 });
 function options(){const q=search.value.trim().toLocaleLowerCase(lang),available=ordered.filter(r=>!state.ids.includes(r.id)&&(!q||(r.routeName+' '+r.day).toLocaleLowerCase(lang).includes(q)));
  choices.replaceChildren();const empty=el('option','',tr('Choose a ride','Kies een rit','Fahrt auswählen'));empty.value='';choices.append(empty);
  for(const r of available.slice(0,80)){const o=el('option','',dateText(r.day)+' · '+(r.routeName||tr('Unnamed ride','Naamloze rit','Unbenannte Fahrt')));o.value=r.id;choices.append(o);}
  choices.disabled=state.ids.length>=4||!available.length;add.disabled=true;
 }
 search.addEventListener('input',options);choices.addEventListener('change',()=>{add.disabled=!choices.value||state.ids.length>=4;});
 const searchRow=el('div','aw-compare-controls');searchRow.append(label(tr('Search','Zoeken','Suche'),search),label(tr('Ride','Rit','Fahrt'),choices),add);controls.append(searchRow);
 const selected=el('div','aw-compare-selected'),results=el('div','aw-compare-results');controls.append(selected);root.append(controls,results);host.append(root);
 const colors=['#17796b','#547ea8','#b9652d','#805aa0'];
 const deltaText=v=>v===null?'—':(v>0?'+':v<0?'−':'')+format(state.metric,Math.abs(v));
 function draw(){
  options();selected.replaceChildren();results.replaceChildren();
  const comparison=compareRideSummaries(ordered,state.ids,state.baselineId);state.baselineId=comparison.baselineId;
  for(const [i,r] of comparison.rides.entries()){
   const card=el('article','aw-compare-card'),swatch=el('i','aw-compare-swatch');swatch.style.background=colors[i];
   const heading=el('div','aw-compare-card-head');heading.append(swatch,button(r.routeName||tr('Unnamed ride','Naamloze rit','Unbenannte Fahrt'),'aw-ride-link',()=>openRide(r.id)));
   const base=button(tr('Baseline','Referentie','Referenz'),'aw-button aw-secondary',()=>{state.baselineId=r.id;draw();});base.setAttribute('aria-pressed',String(r.id===state.baselineId));
   const remove=button(tr('Remove','Verwijder','Entfernen'),'aw-button aw-secondary',()=>{state.ids=state.ids.filter(id=>id!==r.id);draw();});
   card.append(heading,el('small','aw-muted',dateText(r.day)),base,remove);selected.append(card);
  }
  if(!comparison.rides.length){results.append(el('p','aw-empty',tr('Choose rides to compare.','Kies ritten om te vergelijken.','Wähle Fahrten zum Vergleichen.')));return;}
  const chart=panel(tr('Comparison chart','Vergelijkingsgrafiek','Vergleichsdiagramm')),metric=el('select');
  for(const m of comparison.metrics){const o=el('option','',metricLabel(m.key));o.value=m.key;metric.append(o);}metric.value=state.metric;
  metric.addEventListener('change',()=>{state.metric=metric.value;draw();root.querySelector('[data-compare-metric]')?.focus();});metric.dataset.compareMetric='';
  chart.append(label(tr('Metric','Meting','Messwert'),metric));
  const metricData=comparison.metrics.find(m=>m.key===state.metric),max=Math.max(0,...metricData.values.map(v=>v.value??0));
  const measurementText=(key,v)=>(v.derived?'≈ ':'')+format(key,v.value);
  for(const [i,v] of metricData.values.entries()){
   const r=comparison.rides[i],row=el('div','aw-compare-bar-row'),name=el('span','aw-compare-bar-name',r.routeName||dateText(r.day));
   const track=el('div','aw-compare-track'),fill=el('i');fill.style.width=(max&&v.value!==null?100*v.value/max:0)+'%';fill.style.background=colors[i];track.append(fill);
   const value=el('div','aw-compare-bar-value',measurementText(state.metric,v));
   if(r.id!==state.baselineId)value.append(el('small','',deltaText(v.delta)+(v.percent===null?'':' · '+new Intl.NumberFormat(lang,{maximumFractionDigits:1,signDisplay:'exceptZero'}).format(v.percent)+'%')));
   else value.append(el('small','',tr('Baseline','Referentie','Referenz')));
   row.append(name,track,value);chart.append(row);
  }
  results.append(chart);
  const tablePanel=panel(tr('All measurements','Alle metingen','Alle Messwerte')),wrap=el('div','aw-compare-table-wrap'),table=el('table','aw-compare-table'),head=el('thead'),hr=el('tr');
  hr.append(el('th','',tr('Metric','Meting','Messwert')));for(const r of comparison.rides)hr.append(el('th','',r.routeName||dateText(r.day)));head.append(hr);table.append(head);
  const body=el('tbody');for(const m of comparison.metrics){const row=el('tr'),th=el('th');th.append(button(metricLabel(m.key),'aw-ride-link',()=>{state.metric=m.key;draw();}));row.append(th);
   for(const v of m.values)row.append(el('td','',measurementText(m.key,v)));body.append(row);
  }table.append(body);wrap.append(table);tablePanel.append(wrap);results.append(tablePanel);
 }
 function metricLabel(key){const en=METRICS.find(m=>m[0]===key)?.[1];const labels={Distance:['Afstand','Distanz'],'Moving time':['Beweegtijd','Bewegungszeit'],'Elevation gain':['Hoogtemeters','Höhenmeter'],'Average speed':['Gemiddelde snelheid','Durchschnittsgeschwindigkeit'],'Average power':['Gemiddeld vermogen','Durchschnittsleistung'],'Average heart rate':['Gemiddelde hartslag','Durchschnittliche Herzfrequenz'],Work:['Arbeid','Arbeit'],Calories:['Calorieën','Kalorien']};return tr(en,labels[en][0],labels[en][1]);}
 draw();return ()=>root.remove();
}
