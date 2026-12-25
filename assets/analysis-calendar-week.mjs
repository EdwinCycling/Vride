import {nextDay,summaryTotals} from './analytics-summary.mjs';

const FIELDS=['distanceMeters','movingSeconds','ascentMeters','effort'];
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const monday=day=>nextDay(day,-((new Date(day+'T00:00:00Z').getUTCDay()+6)%7));

/** A calendar week over the existing shared scope. Partial observations remain
 * distinct from complete zero-activity days. Effort uses stored Strava scores. */
export function calendarWeekSummary(rows,day,{start,end,archiveComplete=false}){
 if(!Array.isArray(rows)||!start||!end||start>=end||day<start||day>=end)throw RangeError('Invalid calendar week.');
 const first=monday(day),days=[];
 const values=(group,key)=>{
  const measured=group.map(r=>key==='effort'?(['strava-api','strava-export'].includes(r.source)?r.sufferScore:null):r[key]).filter(valid);
  const known=measured.length?measured.reduce((a,b)=>a+b,0):group.length===0&&archiveComplete?0:null;
  return {known,measured:measured.length,complete:archiveComplete&&measured.length===group.length};
 };
 const scoped=rows.filter(r=>r.day>=first&&r.day<nextDay(first,7)&&r.day>=start&&r.day<end);
 for(let i=0;i<7;i++){
  const d=nextDay(first,i),inScope=d>=start&&d<end,group=inScope?scoped.filter(r=>r.day===d):[];
  days.push({day:d,inScope,rideCount:group.length,values:Object.fromEntries(FIELDS.map(k=>[k,inScope?values(group,k):null]))});
 }
 const totals=summaryTotals(scoped);
 return {start:first,end:nextDay(first,7),days,rideCount:scoped.length,activeDays:totals.activeDays,
  values:Object.fromEntries(FIELDS.map(k=>[k,values(scoped,k)]))};
}

export function mountCalendarWeek({host,rows,day,scope,archiveComplete,language,format,onDay,onWeek,selectedDay,state={}}){
 const doc=host.ownerDocument,lang=String(language||'en').slice(0,2),tr=(en,nl,de)=>lang==='nl'?nl:lang==='de'?de:en;
 const el=(tag,cls='',text=null)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==null)n.textContent=String(text);return n;};
 const button=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
 const date=d=>new Intl.DateTimeFormat(lang,{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
 const model=calendarWeekSummary(rows,day,{...scope,archiveComplete}),box=el('section','aw-calendar-week');
 const title=el('div','aw-calendar-week-head');title.append(el('h4','',tr('Week overview','Weekoverzicht','Wochenübersicht')),el('span','aw-muted',date(model.start)+' – '+date(nextDay(model.end,-1))));
 const nav=el('div','aw-calendar-week-nav');for(const offset of [-7,7]){
  const raw=nextDay(day,offset),target=raw<scope.start?scope.start:raw>=scope.end?nextDay(scope.end,-1):raw,b=button(offset<0?'‹':'›','aw-button aw-secondary',()=>onWeek(target));
  b.setAttribute('aria-label',offset<0?tr('Previous week','Vorige week','Vorherige Woche'):tr('Next week','Volgende week','Nächste Woche'));
  b.disabled=offset<0?model.start<=scope.start:model.end>=scope.end;nav.append(b);
 }title.append(nav);box.append(title);
 const stats=el('div','aw-calendar-week-stats');
 const labels={distanceMeters:tr('Distance','Afstand','Distanz'),movingSeconds:tr('Moving time','Beweegtijd','Bewegungszeit'),ascentMeters:tr('Elevation gain','Hoogtemeters','Höhenmeter'),effort:tr('Stored effort score','Opgeslagen inspanningsscore','Gespeicherter Belastungswert')};
 const valueText=(key,v)=>v===null?'—':key==='effort'?new Intl.NumberFormat(lang,{maximumFractionDigits:0}).format(v):format(key,v);
 for(const key of FIELDS){const v=model.values[key],card=el('div','aw-calendar-week-stat');card.append(el('span','',labels[key]),el('strong','',valueText(key,v.known)));
  if(!v.complete)card.append(el('small','',v.measured+' / '+model.rideCount+' '+tr('rides measured','ritten gemeten','Fahrten gemessen')));stats.append(card);
 }box.append(stats);
 const metric=el('select','aw-calendar-week-select');for(const k of FIELDS){const o=el('option','',labels[k]);o.value=k;metric.append(o);}metric.setAttribute('aria-label',tr('Daily metric','Dagmeting','Tagesmesswert'));
 metric.value=FIELDS.includes(state.metric)?state.metric:FIELDS[0];
 const plot=el('div','aw-calendar-week-plot');box.append(metric,plot);
 function draw(){plot.replaceChildren();const key=metric.value,max=Math.max(0,...model.days.map(d=>d.values[key]?.known??0));
  for(const d of model.days){const v=d.values[key],b=button('','aw-calendar-week-column',()=>onDay(d.day));b.disabled=!d.inScope;b.setAttribute('aria-pressed',String(d.day===selectedDay));
   const weekday=new Intl.DateTimeFormat(lang,{weekday:'short',timeZone:'UTC'}).format(new Date(d.day+'T12:00:00Z'));
   const desc=weekday+' '+date(d.day)+' · '+(d.inScope?valueText(key,v.known):'—');b.setAttribute('aria-label',desc);b.title=desc;
   const track=el('span','aw-calendar-week-track'),fill=el('i',v&&!v.complete?'aw-calendar-week-partial':'');fill.style.height=(max>0&&v&&v.known!==null?100*v.known/max:0)+'%';track.append(fill);
   b.append(el('span','',valueText(key,v?.known??null)),track,el('small','',weekday+' '+date(d.day)));plot.append(b);
  }
 }
 metric.addEventListener('change',()=>{state.metric=metric.value;draw();});draw();host.append(box);
}
