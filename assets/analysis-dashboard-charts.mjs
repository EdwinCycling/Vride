import {calendarSeries,summaryTotals} from './analytics-summary.mjs';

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
const en={distanceMeters:'Distance',movingSeconds:'Moving time',ascentMeters:'Elevation gain',sessions:'Rides',activeDays:'Active days'};
const word=(lang,nl,other)=>String(lang).startsWith('nl')?nl:other;
function make(doc,tag,cls='',str=null){const a=doc.createElement(tag);if(cls)a.className=cls;if(str!==null)a.textContent=str;return a;}
function shape(doc,root,tag,attrs,text=null){const a=doc.createElementNS(SVG,tag);for(const[k,v]of Object.entries(attrs))a.setAttribute(k,v);if(text!==null)a.textContent=String(text);root.append(a);return a;}
function canvas(doc,label){const svg=doc.createElementNS(SVG,'svg');svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.setAttribute('role','img');svg.setAttribute('aria-label',label);svg.style.cssText='display:block;width:100%;height:auto;max-height:380px';return svg;}
function maxAxis(values,count=false){const max=Math.max(0,...values.filter(isNumber));if(count)return Math.max(4,Math.ceil(max/4)*4);if(!max)return 1;const raw=max/4,p=10**Math.floor(Math.log10(raw));const step=(raw/p<=1?1:raw/p<=2?2:raw/p<=2.5?2.5:raw/p<=5?5:10)*p;return step*Math.ceil(max/step);}
function grid(doc,svg,max,metric,format){const seen=new Set();for(let i=0;i<=4;i++){const y=box.b-(box.b-box.y)*i/4;shape(doc,svg,'line',{x1:box.x,x2:box.r,y1:y,y2:y,stroke:i===0?'#99b3a8':'#e0eae5','stroke-width':i===0?1.5:1});const label=format(metric,max*i/4);if(!seen.has(label)){seen.add(label);shape(doc,svg,'text',{x:box.x-10,y:y+4,'text-anchor':'end',fill:'#557066','font-size':15},label);}}}
const title=(doc,node,s)=>shape(doc,node,'title',{},s);
function labels(doc,svg,x,y,label){shape(doc,svg,'text',{x,y,'text-anchor':'middle',fill:'#536e64','font-size':15},label);}
// Keep chart labels short. Exact durations remain available in the tooltips and table.
export function compactDuration(seconds,axisMax,lang='en'){
 const [divisor,unit]=axisMax>=3600?[3600,'h']:axisMax>=60?[60,'min']:[1,'s'];
 return new Intl.NumberFormat(lang,{maximumFractionDigits:1}).format(seconds/divisor)+' '+unit;
}
function fitsSlot(label,slot){return String(label).length*8.5<=slot-8;}
function chartBars(doc,buckets,k,format,lang,labelFor,label){
 const svg=canvas(doc,label),max=maxAxis(buckets.map(x=>x.total),countMetric(k)),chartFormat=k==='movingSeconds'?(_,v)=>compactDuration(v,max,lang):k==='distanceMeters'?(_,v)=>new Intl.NumberFormat(lang,{maximumFractionDigits:0}).format(v/1000)+' km':format;grid(doc,svg,max,k,chartFormat);const slot=(box.r-box.x)/Math.max(1,buckets.length),bw=Math.min(45,slot*.68),h=v=>(box.b-box.y)*v/max;
 const sparse=Math.max(1,Math.ceil(buckets.length/8));for(const[i,row]of buckets.entries()){
  const x=box.x+slot*(i+.5);if(isNumber(row.total)){
   if(countMetric(k)){const rect=shape(doc,svg,'rect',{x:x-bw/2,y:box.b-h(row.total),width:bw,height:Math.max(h(row.total),row.total===0?2:0),rx:3,fill:'#168477'});title(doc,rect,`${labelFor(row.key)}: ${format(k,row.total)} (${row.sessions})`);}
   else{let y=box.b;for(const t of TYPES){const v=row.types[t];if(!isNumber(v)||v===0)continue;const size=h(v);const rect=shape(doc,svg,'rect',{x:x-bw/2,y:y-size,width:bw,height:size,rx:2,fill:COLORS[t]});title(doc,rect,`${labelFor(row.key)} · ${t}: ${format(k,v)}`);y-=size;}if(row.total===0)shape(doc,svg,'circle',{cx:x,cy:box.b-2,r:3,fill:'#168477'});}
   if(buckets.length<=8&&row.total>0){const label=chartFormat(k,row.total);if(fitsSlot(label,slot))labels(doc,svg,x,Math.max(15,box.b-h(row.total)-7),label);}
  }else shape(doc,svg,'text',{x,y:box.b-7,'text-anchor':'middle',fill:'#91a99f','font-size':14},'–');
  if(i%sparse===0||i===buckets.length-1)labels(doc,svg,x,box.b+23,labelFor(row.key));
 }
 return svg;
}
function legend(doc,host,lang){const div=make(doc,'div','aw-legend');for(const t of TYPES){const s=make(doc,'span'),dot=make(doc,'i','aw-dot');dot.style.background=COLORS[t];s.append(dot,doc.createTextNode({vride:'vRide',indoor:word(lang,'Overig indoor','Other indoor'),outdoor:'Outdoor'}[t]));div.append(s);}host.append(div);}
const monthFmt=(key,lang)=>{if(!key.includes('-W')&&key.length===7)return new Intl.DateTimeFormat(lang,{month:'short',timeZone:'UTC'}).format(new Date(key+'-01T00:00:00Z'))+(key.slice(0,4)!==String(new Date().getFullYear())?' '+key.slice(2,4):'');if(key.includes('-W'))return word(lang,'W','W')+key.slice(-2);return key;};
function noValues(doc,lang){return make(doc,'p','aw-empty',word(lang,'Geen gemeten waarden binnen deze selectie.','No measured values in this selection.'));}
function table(doc,rows,metric,format,labelFor,lang){const d=make(doc,'details','aw-chart-values'),s=make(doc,'summary','',word(lang,'Toon exacte waarden','Show exact values'));d.append(s);const table=make(doc,'table','aw-table aw-chart-value-table'),h=make(doc,'thead'),hr=make(doc,'tr');const heads=[word(lang,'Periode','Period'),word(lang,'Gemeten','Observed'),word(lang,'Dekking','Coverage')];for(const x of heads)hr.append(make(doc,'th','',x));h.append(hr);table.append(h);const b=make(doc,'tbody');for(const r of rows){const tr=make(doc,'tr');[labelFor(r.key),isNumber(r.total)?format(metric,r.total):'–',`${r.coverage}/${r.sessions}`].forEach((v,i)=>{const c=make(doc,'td','',v);c.dataset.label=heads[i];tr.append(c);});b.append(tr);}table.append(b);const wrap=make(doc,'div','aw-table-wrap');wrap.append(table);d.append(wrap);return d;}
export function mountDashboardCharts({host,rows,period,format,language='en',panel}){
 const doc=host.ownerDocument,main=panel(word(language,'Activiteit door de tijd','Activity over time'),word(language,'Afstand, beweegtijd, hoogte en ritten in één grafiek.','Distance, moving time, elevation and rides in one chart.')),days=panel(word(language,'Jouw fietsweek','Your cycling week'),word(language,'Welke weekdagen leveren de meeste kilometers of tijd?','Which weekdays account for the most distance or time?'));
 main.classList.add('aw-chart-panel');days.classList.add('aw-chart-panel');const heading=main.querySelector('.aw-panel-head');heading.classList.add('aw-chart-head');const select=make(doc,'select','aw-chart-select');select.setAttribute('aria-label',word(language,'Grafiekwaarde','Chart metric'));for(const[k,v]of Object.entries(METRICS)){const o=make(doc,'option','',word(language,v,en[k]));o.value=k;select.append(o);}heading.append(select);const plot=make(doc,'div'),dayPlot=make(doc,'div');main.append(plot);days.append(dayPlot);host.append(main,days);
 function update(){const k=select.value||'distanceMeters',series=activitySeries(rows,period,k),week=weekdaySeries(rows,period,k),dayName=i=>new Intl.DateTimeFormat(language,{weekday:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2026,0,5+i))),labelFor=x=>monthFmt(x,language);plot.replaceChildren();dayPlot.replaceChildren();for(const [target,buckets,labeler,label]of [[plot,series.buckets,labelFor,word(language,'Activiteit door de tijd','Activity over time')],[dayPlot,week,dayName,word(language,'Activiteit per weekdag','Activity by weekday')]]){if(!buckets.some(r=>isNumber(r.total))){target.append(noValues(doc,language));continue;}target.append(chartBars(doc,buckets,k,format,language,labeler,label));if(!countMetric(k))legend(doc,target,language);target.append(table(doc,buckets,k,format,labeler,language));}}
 select.onchange=update;update();return {main,days};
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
