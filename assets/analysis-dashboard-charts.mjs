import {calendarSeries,calendarWeekKey,summaryTotals} from './analytics-summary.mjs';

// All charts consume the existing owner-scoped summary view; nothing is fetched,
// guessed or persisted here. The selected period remains the single source of truth.
const TYPES=['vride','indoor','outdoor'];
const COLORS={vride:'#168477',indoor:'#557fa8',outdoor:'#cf6d2e'};
const METRICS={distanceMeters:'Afstand',movingSeconds:'Beweegtijd',ascentMeters:'Hoogtemeters',sessions:'Ritten',activeDays:'Fietsdagen'};
const isNumber=v=>typeof v==='number'&&Number.isFinite(v);
const countMetric=k=>k==='sessions'||k==='activeDays';
const value=(s,k)=>countMetric(k)?s[k]:s.metrics[k];
const coverage=(s,k)=>countMetric(k)?s.sessions:s.coverage[k];
const observed=(rows,p)=>rows.filter(r=>r.day>=p.start&&r.day<p.end);
function bucket(s,key,k){return {key,total:s.sessions?value(s,k):null,coverage:coverage(s,k),sessions:s.sessions,types:Object.fromEntries(TYPES.map(t=>[t,s.byType?.[t]?.sessions?value(s.byType[t],k):null]))};}
export function activitySeries(rows,period,metric){
 if(!Object.hasOwn(METRICS,metric))throw new RangeError('Unsupported metric');
 const span=(Date.parse(period.end)-Date.parse(period.start))/86400000;
 const granularity=span<=93?'week':span<=731?'month':'year';
 return {granularity,buckets:calendarSeries(rows,{...period,period:granularity,splitType:true}).map(s=>bucket(s,s.key,metric))};
}
export function weekdaySeries(rows,period,metric){
 if(!Object.hasOwn(METRICS,metric))throw new RangeError('Unsupported metric');
 const groups=Array.from({length:7},()=>[]);
 for(const row of observed(rows,period)){const d=new Date(row.day+'T00:00:00Z');groups[(d.getUTCDay()+6)%7].push(row);}
 return groups.map((group,i)=>{const s=summaryTotals(group);s.byType=Object.fromEntries(TYPES.map(t=>[t,summaryTotals(group.filter(r=>r.type===t))]));return bucket(s,i,metric);});
}
export function recentSensorSeries(rows,metric){
 if(!['averagePower','averageHeartRate'].includes(metric))throw new RangeError('Unsupported sensor metric');
 return [...rows].sort((a,b)=>a.startedAt.localeCompare(b.startedAt)||a.id.localeCompare(b.id)).slice(-100).map(row=>({id:row.id,day:row.day,routeName:row.routeName||'',value:isNumber(row[metric])&&row[metric]>=0&&(metric!=='averageHeartRate'||row[metric]>0)?row[metric]:null}));
}
export function sensorMonthlySeries(rows,metric){
 if(!['averagePower','averageHeartRate'].includes(metric))throw RangeError('Unsupported sensor metric');
 const months=new Map();
 for(const r of rows){
  const month=r.day.slice(0,7);if(!months.has(month))months.set(month,[]);
  if(isNumber(r[metric])&&r[metric]>=0&&(metric!=='averageHeartRate'||r[metric]>0))months.get(month).push(r[metric]);
 }
 return [...months].sort(([a],[b])=>a.localeCompare(b)).map(([month,values])=>({month,count:values.length,mean:values.length?values.reduce((a,b)=>a+b,0)/values.length:null,min:values.length?Math.min(...values):null,max:values.length?Math.max(...values):null}));
}
const SVG='http://www.w3.org/2000/svg';
const W=600,H=300,box={x:83,y:22,r:582,b:244};
const WIDE={width:W,height:H,box,font:15,labelGap:23};
const COMPACT={width:360,height:224,box:{x:64,y:22,r:348,b:187},font:13,labelGap:19};
const en={distanceMeters:'Distance',movingSeconds:'Moving time',ascentMeters:'Elevation gain',sessions:'Rides',activeDays:'Active days'};
const word=(lang,nl,other)=>String(lang).startsWith('nl')?nl:other;
function make(doc,tag,cls='',str=null){const a=doc.createElement(tag);if(cls)a.className=cls;if(str!==null)a.textContent=str;return a;}
function shape(doc,root,tag,attrs,text=null){const a=doc.createElementNS(SVG,tag);for(const[k,v]of Object.entries(attrs))a.setAttribute(k,v);if(text!==null)a.textContent=String(text);root.append(a);return a;}
function canvas(doc,label,layout=WIDE){const svg=doc.createElementNS(SVG,'svg');svg.setAttribute('viewBox',`0 0 ${layout.width} ${layout.height}`);svg.setAttribute('class','aw-chart-svg');svg.setAttribute('role','img');svg.setAttribute('aria-label',label);svg.style.cssText='width:100%;height:auto;max-height:380px';return svg;}
function maxAxis(values,count=false){const max=Math.max(0,...values.filter(isNumber));if(count)return Math.max(4,Math.ceil(max/4)*4);if(!max)return 1;const raw=max/4,p=10**Math.floor(Math.log10(raw));const step=(raw/p<=1?1:raw/p<=2?2:raw/p<=2.5?2.5:raw/p<=5?5:10)*p;return step*Math.ceil(max/step);}
// Distance axes use the chosen display unit before choosing tick intervals.
// Values and bar heights remain in canonical metres.
export function dashboardDistanceAxis(values,units='metric'){
 const divisor=units==='us'?1609.344:1000,unit=units==='us'?'mi':'km';
 const largest=Math.max(0,...values.filter(isNumber))/divisor;
 const raw=(largest||4)/4,power=10**Math.floor(Math.log10(raw));
 let step=([1,2,2.5,5,10].find(n=>n*power>=raw)??10)*power;
 if(step>=1)step=Math.ceil(step);
 return {max:step*4*divisor,divisor,unit};
}
export function dashboardBucketRides(rows,key,granularity){
 if(key==null||key==='')return [];
 const group=r=>granularity==='weekday' ? String((new Date(r.day+'T00:00:00Z').getUTCDay()+6)%7)
  :granularity==='week'?calendarWeekKey(r.day)
  :granularity==='month'?r.day.slice(0,7):granularity==='year'?r.day.slice(0,4):null;
 return rows.filter(r=>group(r)===String(key)).sort((a,b)=>b.startedAt.localeCompare(a.startedAt)||a.id.localeCompare(b.id));
}
function grid(doc,svg,max,metric,format,layout=WIDE){const {box:b,font}=layout,seen=new Set();for(let i=0;i<=4;i++){const y=b.b-(b.b-b.y)*i/4;shape(doc,svg,'line',{x1:b.x,x2:b.r,y1:y,y2:y,stroke:i===0?'#99b3a8':'#e0eae5','stroke-width':i===0?1.5:1});const label=format(metric,max*i/4);if(!seen.has(label)){seen.add(label);shape(doc,svg,'text',{x:b.x-(layout===COMPACT?7:10),y:y+4,'text-anchor':'end',fill:'#557066','font-size':font},label);}}}
const title=(doc,node,s)=>shape(doc,node,'title',{},s);
function labels(doc,svg,x,y,label,font=15){shape(doc,svg,'text',{x,y,'text-anchor':'middle',fill:'#536e64','font-size':font},label);}
// Keep chart labels short. Exact durations remain available in the tooltips and table.
export function compactDuration(seconds,axisMax,lang='en'){
 const [divisor,unit]=axisMax>=3600?[3600,'h']:axisMax>=60?[60,'min']:[1,'s'];
 return new Intl.NumberFormat(lang,{maximumFractionDigits:1}).format(seconds/divisor)+' '+unit;
}
function fitsSlot(label,slot){return String(label).length*8.5<=slot-8;}
export function dashboardCompactAxisFormat(k,v,max,lang,units,format){
 if(k==='movingSeconds')return compactDuration(v,max,lang);
 const divisor=k==='distanceMeters'?(units==='us'?1609.344:1000):1;
 const value=k==='ascentMeters'&&units==='us'?v*3.280839895:v/divisor;
 const unit=k==='distanceMeters'?(units==='us'?'mi':'km'):k==='ascentMeters'?(units==='us'?'ft':'m'):'';
 if(!unit&&Math.abs(value)<10000)return format(k,v);
 const number=new Intl.NumberFormat(lang,{notation:Math.abs(value)>=10000?'compact':'standard',maximumFractionDigits:2}).format(value);
 return unit?number+' '+unit:number;
}
export function dashboardCompactTickLabel(key,group,lang,labelFor,multipleYears){
 if(group==='week')return 'W'+String(key).slice(-2);
 if(group==='month'){
  const date=new Date(String(key)+'-01T00:00:00Z');
  return new Intl.DateTimeFormat(lang,{month:'short',timeZone:'UTC'}).format(date)+(multipleYears?' ’'+String(key).slice(2,4):'');
 }
 return labelFor(key);
}
function chartBars(doc,buckets,k,format,lang,labelFor,label,units,onBucket,selected,layout=WIDE,group=''){
 const b=layout.box,compact=layout===COMPACT;
 const distanceAxis=k==='distanceMeters'?dashboardDistanceAxis(buckets.map(x=>x.total),units):null;
 const svg=canvas(doc,label,layout);svg.setAttribute('class','aw-chart-svg '+(compact?'aw-chart-compact':'aw-chart-wide'));
 const max=distanceAxis?.max??maxAxis(buckets.map(x=>x.total),countMetric(k));
 const chartFormat=compact?(_,v)=>dashboardCompactAxisFormat(k,v,max,lang,units,format):k==='movingSeconds'?(_,v)=>compactDuration(v,max,lang):distanceAxis?(_,v)=>new Intl.NumberFormat(lang,{maximumFractionDigits:2}).format(v/distanceAxis.divisor)+' '+distanceAxis.unit:format;
 grid(doc,svg,max,k,chartFormat,layout);
 const slot=(b.r-b.x)/Math.max(1,buckets.length),bw=Math.min(compact?31:45,slot*.68),h=v=>(b.b-b.y)*v/max;
 const sparse=Math.max(1,Math.ceil(buckets.length/8)),tickCount=Math.min(buckets.length,group==='weekday'?7:5);
 const compactTicks=new Set(Array.from({length:tickCount},(_,i)=>Math.round(i*(buckets.length-1)/Math.max(1,tickCount-1))));
 const multipleYears=group==='month'&&new Set(buckets.map(r=>String(r.key).slice(0,4))).size>1;
 for(const[i,row]of buckets.entries()){
  const x=b.x+slot*(i+.5);if(isNumber(row.total)){
   if(countMetric(k)){const rect=shape(doc,svg,'rect',{x:x-bw/2,y:b.b-h(row.total),width:bw,height:Math.max(h(row.total),row.total===0?2:0),rx:3,fill:'#168477'});title(doc,rect,`${labelFor(row.key)}: ${format(k,row.total)} (${row.sessions})`);}
   else{let y=b.b;for(const t of TYPES){const v=row.types[t];if(!isNumber(v)||v===0)continue;const size=h(v);const rect=shape(doc,svg,'rect',{x:x-bw/2,y:y-size,width:bw,height:size,rx:2,fill:COLORS[t]});title(doc,rect,`${labelFor(row.key)} · ${t}: ${format(k,v)}`);y-=size;}if(row.total===0)shape(doc,svg,'circle',{cx:x,cy:b.b-2,r:3,fill:'#168477'});}
   if(!compact&&buckets.length<=8&&row.total>0){const label=chartFormat(k,row.total);if(fitsSlot(label,slot))labels(doc,svg,x,Math.max(15,b.b-h(row.total)-7),label);}
  }else shape(doc,svg,'text',{x,y:b.b-7,'text-anchor':'middle',fill:'#91a99f','font-size':layout.font},'–');
  if(compact?compactTicks.has(i):i%sparse===0||i===buckets.length-1)
   labels(doc,svg,x,b.b+layout.labelGap,compact?dashboardCompactTickLabel(row.key,group,lang,labelFor,multipleYears):labelFor(row.key),layout.font);
  if(onBucket&&row.sessions){
   const hit=shape(doc,svg,'rect',{x:x-slot/2+1,y:b.y,width:Math.max(1,slot-2),height:b.b-b.y,fill:'transparent',stroke:String(row.key)===String(selected)?'#14776b':'none','stroke-width':2,'aria-hidden':'true',class:'aw-chart-hit'});
   title(doc,hit,labelFor(row.key)+' · '+row.sessions+' '+word(lang,'ritten','rides'));
   hit.addEventListener('click',()=>onBucket(String(row.key)));
  }
 }
 return svg;
}
function legend(doc,host,lang){const div=make(doc,'div','aw-legend');for(const t of TYPES){const s=make(doc,'span'),dot=make(doc,'i','aw-dot');dot.style.background=COLORS[t];s.append(dot,doc.createTextNode({vride:'vRide',indoor:word(lang,'Overig indoor','Other indoor'),outdoor:'Outdoor'}[t]));div.append(s);}host.append(div);}
const monthFmt=(key,lang)=>{if(!key.includes('-W')&&key.length===7)return new Intl.DateTimeFormat(lang,{month:'short',timeZone:'UTC'}).format(new Date(key+'-01T00:00:00Z'))+(key.slice(0,4)!==String(new Date().getFullYear())?' '+key.slice(2,4):'');if(key.includes('-W'))return word(lang,'W','W')+key.slice(-2);return key;};
function noValues(doc,lang){return make(doc,'p','aw-empty',word(lang,'Geen gemeten waarden binnen deze selectie.','No measured values in this selection.'));}
function table(doc,rows,metric,format,labelFor,lang){const d=make(doc,'details','aw-chart-values'),s=make(doc,'summary','',word(lang,'Toon exacte waarden','Show exact values'));d.append(s);const table=make(doc,'table','aw-table aw-chart-value-table'),h=make(doc,'thead'),hr=make(doc,'tr');const heads=[word(lang,'Periode','Period'),word(lang,'Gemeten','Observed'),word(lang,'Dekking','Coverage')];for(const x of heads)hr.append(make(doc,'th','',x));h.append(hr);table.append(h);const b=make(doc,'tbody');for(const r of rows){const tr=make(doc,'tr');[labelFor(r.key),isNumber(r.total)?format(metric,r.total):'–',`${r.coverage}/${r.sessions}`].forEach((v,i)=>{const c=make(doc,'td','',v);c.dataset.label=heads[i];tr.append(c);});b.append(tr);}table.append(b);const wrap=make(doc,'div','aw-table-wrap');wrap.append(table);d.append(wrap);return d;}
export function mountDashboardCharts({host,rows,period,format,language='en',units='metric',panel,openRide,state={}}){
 const doc=host.ownerDocument;
 const tr=(nl,en,de)=>language.startsWith('nl')?nl:language.startsWith('de')?de:en;
 const main=panel(tr('Activiteit door de tijd','Activity over time','Aktivität im Zeitverlauf'),
  tr('Kies een meting en selecteer een balk om de ritten te bekijken.','Choose a metric and select a bar to see its rides.','Wähle einen Messwert und einen Balken, um die Fahrten zu sehen.'));
 const days=panel(tr('Jouw fietsweek','Your cycling week','Deine Fahrradwoche'),
  tr('Vergelijk weekdagen en bekijk de bijbehorende ritten.','Compare weekdays and inspect the matching rides.','Vergleiche Wochentage und sieh die zugehörigen Fahrten an.'));
 main.classList.add('aw-chart-panel');days.classList.add('aw-chart-panel');
 const heading=main.querySelector('.aw-panel-head');heading.classList.add('aw-chart-head');
 const select=make(doc,'select','aw-chart-select');
 select.setAttribute('aria-label',tr('Grafiekwaarde','Chart metric','Diagrammwert'));
 for(const [k,v] of Object.entries(METRICS)){const o=make(doc,'option','',tr(v,en[k],({
  distanceMeters:'Distanz',movingSeconds:'Fahrzeit',ascentMeters:'Höhenmeter',sessions:'Fahrten',activeDays:'Aktive Tage'})[k]));o.value=k;select.append(o);}
 select.value=Object.hasOwn(METRICS,state.metric)?state.metric:'distanceMeters';
 heading.append(select);
 const plot=make(doc,'div'),dayPlot=make(doc,'div');main.append(plot);days.append(dayPlot);host.append(main,days);
 function drawTarget(target,buckets,labelFor,label,group,section){
  const metric=select.value;
  const available=buckets.filter(b=>b.sessions>0);
  if(state[section]&&!available.some(b=>String(b.key)===state[section])){delete state[section];delete state[section+'Page'];}
  const graph=make(doc,'div');target.append(graph);
  const renderGraph=()=>{
   graph.replaceChildren();
   if(!buckets.some(r=>isNumber(r.total))){graph.append(noValues(doc,language));return;}
   graph.append(
    chartBars(doc,buckets,metric,format,language,labelFor,label,units,choose,state[section],WIDE,group),
    chartBars(doc,buckets,metric,format,language,labelFor,label,units,choose,state[section],COMPACT,group)
   );
  };
  if(!available.length){renderGraph();return;}
  const details=make(doc,'details','aw-chart-drill');
  details.open=!!state[section+'Open']||!!state[section];
  details.append(make(doc,'summary','',tr('Bekijk ritten achter deze grafiek','Explore rides behind this chart','Fahrten hinter diesem Diagramm ansehen')));
  const controls=make(doc,'div','aw-chart-drill-controls'),labelNode=make(doc,'label','',tr('Periode of weekdag','Period or weekday','Zeitraum oder Wochentag'));
  const picker=make(doc,'select','aw-chart-select');
  const placeholder=make(doc,'option','',tr('Kies een balk','Choose a bar','Balken auswählen'));placeholder.value='';picker.append(placeholder);
  for(const b of available){const option=make(doc,'option','',labelFor(b.key)+' · '+b.sessions+' '+tr('ritten','rides','Fahrten'));option.value=String(b.key);picker.append(option);}
  picker.value=state[section]||'';labelNode.append(picker);controls.append(labelNode);details.append(controls);
  const result=make(doc,'div','aw-chart-drill-result');details.append(result);target.append(details);
  details.addEventListener('toggle',()=>{state[section+'Open']=details.open;});
  function drawList(){
   result.replaceChildren();
   if(!picker.value){result.append(make(doc,'p','aw-muted',tr('Selecteer een balk of kies een periode om ritten te bekijken.','Select a bar or choose a period to inspect rides.','Wähle einen Balken oder Zeitraum, um Fahrten anzusehen.')));return;}
   const matches=dashboardBucketRides(rows,picker.value,group),pageSize=10,pages=Math.max(1,Math.ceil(matches.length/pageSize));
   const page=Math.min(pages,Math.max(1,state[section+'Page']||1));state[section+'Page']=page;
   const list=make(doc,'div','aw-chart-drill-list');
   for(const ride of matches.slice((page-1)*pageSize,page*pageSize)){
    const row=make(doc,'div','aw-chart-drill-row'),button=make(doc,'button','aw-ride-link',ride.routeName||tr('Naamloze rit','Unnamed ride','Unbenannte Fahrt'));
    button.type='button';button.addEventListener('click',()=>openRide(ride.id));
    const date=new Intl.DateTimeFormat(language,{dateStyle:'medium',timeZone:'UTC'}).format(new Date(ride.day+'T12:00:00Z'));
    row.append(button,make(doc,'span','aw-muted',date),make(doc,'span','aw-muted',isNumber(ride.distanceMeters)?format('distanceMeters',ride.distanceMeters):'—'));list.append(row);
   }
   result.append(list);
   if(pages>1){
    const pager=make(doc,'div','aw-chart-drill-pagination');
    for(const [step,label] of [[-1,tr('Vorige','Previous','Zurück')],[1,tr('Volgende','Next','Weiter')]]){
     const button=make(doc,'button','aw-button aw-secondary',label);button.type='button';button.disabled=page+step<1||page+step>pages;
     button.addEventListener('click',()=>{state[section+'Page']=page+step;drawList();});pager.append(button);
    }
    const count=make(doc,'span','aw-muted',page+' / '+pages);count.setAttribute('aria-live','polite');pager.append(count);result.append(pager);
   }
  }
  function choose(key){
   picker.value=key;state[section]=key;state[section+'Page']=1;details.open=true;state[section+'Open']=true;
   renderGraph();drawList();
  }
  picker.addEventListener('change',()=>choose(picker.value));
  renderGraph();drawList();
 }
 function update(){
  const metric=select.value||'distanceMeters';state.metric=metric;
  const series=activitySeries(rows,period,metric),week=weekdaySeries(rows,period,metric);
  const dayName=i=>new Intl.DateTimeFormat(language,{weekday:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2026,0,5+Number(i))));
  const labelFor=key=>key.includes('-W')&&period.start.slice(0,4)!==period.end.slice(0,4)?'W'+key.slice(-2)+' · '+key.slice(0,4):monthFmt(key,language);
  plot.replaceChildren();dayPlot.replaceChildren();
  drawTarget(plot,series.buckets,labelFor,tr('Activiteit door de tijd','Activity over time','Aktivität im Zeitverlauf'),series.granularity,'activity');
  drawTarget(dayPlot,week,dayName,tr('Activiteit per weekdag','Activity by weekday','Aktivität nach Wochentag'),'weekday','weekday');
 }
 select.addEventListener('change',update);update();return {main,days};
}
export function mountRecentSensorChart({host,rows,metric,format,language='en',panel}){
 const doc=host.ownerDocument,values=sensorMonthlySeries(rows,metric),label=metric==='averagePower'?word(language,'Vermogen per maand','Power by month'):word(language,'Hartslag per maand','Heart rate by month'),p=panel(label,word(language,'Gemiddelde per rit, gegroepeerd per maand. De band toont minimum en maximum.','Ride averages grouped by month. The band shows minimum and maximum.'));host.append(p);
 const valid=values.filter(r=>isNumber(r.mean));if(!valid.length){p.append(noValues(doc,language));return p;}
 const svg=canvas(doc,label),max=maxAxis(valid.map(r=>r.max));grid(doc,svg,max,metric,format);
 const ordinal=m=>Number(m.slice(0,4))*12+Number(m.slice(5,7))-1,first=ordinal(values[0].month),last=ordinal(values.at(-1).month),x=m=>box.x+(box.r-box.x)*(last===first?.5:(ordinal(m)-first)/(last-first)),y=v=>box.b-(box.b-box.y)*v/max,color=metric==='averagePower'?'#168477':'#bd5929';
 const segments=[];let segment=[];for(const r of values){if(!isNumber(r.mean)){if(segment.length)segments.push(segment);segment=[];continue;}if(segment.length&&ordinal(r.month)!==ordinal(segment.at(-1).month)+1){segments.push(segment);segment=[];}segment.push(r);}if(segment.length)segments.push(segment);
 for(const seg of segments){const upper=seg.map(r=>x(r.month)+' '+y(r.max)),lower=[...seg].reverse().map(r=>x(r.month)+' '+y(r.min));if(seg.length>1)shape(doc,svg,'path',{d:'M'+upper.join(' L')+' L'+lower.join(' L')+' Z',fill:color,opacity:.18});let d=seg.map((r,i)=>(i?'L':'M')+x(r.month)+' '+y(r.mean)).join(' ');shape(doc,svg,'path',{d,stroke:color,fill:'none','stroke-width':3,'stroke-linejoin':'round'});for(const r of seg){const range=shape(doc,svg,'line',{x1:x(r.month),x2:x(r.month),y1:y(r.min),y2:y(r.max),stroke:color,'stroke-width':4,opacity:.35});const dot=shape(doc,svg,'circle',{cx:x(r.month),cy:y(r.mean),r:4,fill:color,stroke:'#fff','stroke-width':1});const detail=r.month+' · '+format(metric,r.mean)+' · '+r.count+' '+word(language,'ritten','rides');title(doc,range,detail);title(doc,dot,detail);}}
 const ticks=[...new Set(Array.from({length:Math.min(5,values.length)},(_,i)=>Math.round(i*(values.length-1)/Math.max(1,Math.min(5,values.length)-1))))];for(const i of ticks)labels(doc,svg,x(values[i].month),box.b+23,values[i].month);
 p.append(svg,make(doc,'small','aw-muted',word(language,'Lijn: maandgemiddelde · band: spreiding','Line: monthly mean · band: range')));return p;
}
