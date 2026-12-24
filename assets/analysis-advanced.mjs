import {timeSpanQuery,compareHistoricalPeriods,comparisonYears,matchedYearToDatePeriods,recordedRideEfforts,trendPeriods,ADVANCED_METRICS,highestComparisonSide} from './analysis-advanced-model.mjs?v=3';
import {filterSummaries,nextDay} from './analytics-summary.mjs';
import {attachStravaLiveStreams} from './strava-live-details.mjs';
import {stravaAnalysisCandidate} from './strava-stream-analysis.mjs';
import {sortRecordRows,nextRecordSort,sortableHeading,mobileSortControls,sortableDataTable} from './analysis-table-sort.mjs';
export const ADVANCED_ANALYSIS_PAGES=Object.freeze([{id:'timespan',label:'Shortest period'},{id:'efforts',label:'Recorded best efforts'},{id:'compare',label:'Compare periods'},{id:'trends',label:'Weekly & monthly trends'}]);
const LABEL={distanceMeters:'Distance',movingSeconds:'Moving time',ascentMeters:'Elevation gain',activeDays:'Active days',sessions:'Rides',averageSpeedKmh:'Average speed',averagePower:'Average power',averageHeartRate:'Average heart rate'};
const TYPE=[['','All ride types'],['vride','vRide'],['indoor','Other indoor'],['outdoor','Outdoor']];
const SOURCE_LABEL={'vride':'vRide','native':'vRide','strava-export':'Own Strava archive','strava-api':'Strava sync','rouvy-export':'Own Rouvy archive'};
const finite=v=>typeof v==='number'&&Number.isFinite(v);
function el(tag,cls='',str=null){const n=document.createElement(tag);if(cls)n.className=cls;if(str!==null)n.textContent=String(str);return n;}
function btn(text,fn){const b=el('button','a2-button',text);b.type='button';b.onclick=fn;return b;}
function select(items,value){const s=el('select');for(const [v,label] of items){const o=el('option','',label);o.value=v;s.append(o);}s.value=value;return s;}
function labeled(label,control){const box=el('label','a2-field');box.append(el('span','',label),control);return box;}
function trendSvg(rows,metric,format,label,rolling){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 const add=(tag,attrs,text=null,parent=svg)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!==null)n.textContent=text;parent.append(n);return n;};
 svg.setAttribute('viewBox','0 0 900 330');svg.setAttribute('role','img');svg.setAttribute('aria-label',label);svg.classList.add('a2-trend-svg');
 const L=125,R=882,T=22,B=272,max=Math.max(1,...rows.flatMap(r=>[r.value??0,rolling?r.rolling4??0:0])),y=v=>B-(B-T)*v/max,slot=(R-L)/rows.length,x=i=>L+slot*(i+.5);
 for(let i=0;i<=4;i++){const v=max*i/4,yy=y(v);add('line',{x1:L,x2:R,y1:yy,y2:yy,stroke:'#dce7e2'});add('text',{x:L-9,y:yy+4,'text-anchor':'end',fill:'#38594f','font-size':14},format(metric,v));}
 let path='',active=false;
 rows.forEach((r,i)=>{if(r.value!==null){const bar=add('rect',{x:x(i)-slot*.32,y:y(r.value),width:slot*.64,height:Math.max(1,B-y(r.value)),rx:3,fill:'#147d86'});add('title',{},r.key+': '+format(metric,r.value),bar);}if(rolling&&r.rolling4!=null){path+=(active?'L':'M')+x(i)+' '+y(r.rolling4)+' ';active=true;}else active=false;if(i%Math.max(1,Math.ceil(rows.length/6))===0||i===rows.length-1)add('text',{x:x(i),y:B+22,'text-anchor':'middle',fill:'#38594f','font-size':13},r.key);});
 if(path)add('path',{d:path,stroke:'#b76723','stroke-width':3,fill:'none','stroke-linejoin':'round'});
 return svg;
}
const timeText=s=>!finite(s)?'—':`${Math.floor(s/3600)} h ${Math.floor(s%3600/60)} min${Math.floor(s%60)>0?' '+Math.floor(s%60)+' s':''}`;
const fmtEffortTime=s=>{if(!finite(s))return '—';const tenths=Math.round(s*10),mins=Math.floor(tenths/600),sec=Math.floor(tenths%600/10),fraction=tenths%10;return `${mins}:${String(sec).padStart(2,'0')}${fraction?'.'+fraction:''}`;};
/** Mount one independent historical analysis panel. The host supplies the owner
 * summary index/shared filter and owner-guarded detail reader, never API data. */
export function mountAdvancedAnalysis({container,getIndex,getSharedFilter,getOwner,getCandidates=()=>[],readRide,requestStravaStreams,getStravaResults=()=>[],navigate,openRide,ensureYears=null,display,t=x=>x,now=()=>new Date()}){
 if(!container||typeof getIndex!=='function'||typeof getSharedFilter!=='function'||typeof getOwner!=='function')throw TypeError('Analysis host contract missing.');
 const text=x=>t(x)||x;let generation=0,owner=null,page='timespan',effortController=null,state={metric:'distanceMeters',threshold:100,trend:'week',trendMetric:'distanceMeters',comparison:null,selectedRide:'',effortResults:new Map()};
 const n=(v,d=0)=>finite(v)?display().number(v,d):'—';const units=()=>display().preferences?.rideUnitFormat||'metric';
 const format=(key,x)=>{if(!finite(x))return '—';if(key==='distanceMeters')return display().withUnit(x/1000,'km',1);if(key==='movingSeconds')return timeText(x);if(key==='ascentMeters')return display().withUnit(x,'m');if(key==='averageSpeedKmh')return display().withUnit(x,'km/h',1);if(key==='averagePower')return n(x,0)+' W';if(key==='averageHeartRate')return n(x,0)+' bpm';return n(x);};
 const date=d=>display().date(d+'T12:00:00');
 function current(){return owner&&getOwner()===owner;}
 function section(title,description){const s=el('section','a2-panel');s.append(el('h3','a2-title',text(title)));if(description)s.append(el('p','a2-description',text(description)));return s;}
 function stat(label,value,note=''){const s=el('article','a2-stat');s.append(el('span','',text(label)),el('strong','',value),el('small','',note));return s;}
 function message(target,message,kind='info'){const p=el('p','a2-message '+kind,text(message));p.setAttribute('role','status');target.replaceChildren(p);}
 function sharedScope(){const f=getSharedFilter();return f&&f.start&&f.end?`${date(f.start)} – ${date(nextDay(f.end,-1))}`:text('Selected archive scope');}
 function header(title,desc){const s=section(title,desc);const scope=el('small','a2-scope',`${text('Shared period')}: ${sharedScope()}`);s.append(scope);container.append(s);return s;}
 function unitFor(metric){if(metric==='distanceMeters')return display().unit('km');if(metric==='movingSeconds')return 'min';if(metric==='ascentMeters')return display().unit('m');return text('days');}
 function metricSelect(value){return select(ADVANCED_METRICS.map(k=>[k,text(LABEL[k])]),value);}
 function timeSpanPage(){const box=header('Shortest historical period','Find the shortest inclusive calendar interval that reached a measured threshold. This is a look back, not a training target.');const controls=el('div','a2-controls'),metric=metricSelect(state.metric),input=el('input');input.type='number';input.min='0.01';input.step='any';input.value=String(state.threshold);const valueLabel=labeled(`${text('Historical threshold')} (${unitFor(state.metric)})`,input);controls.append(labeled(text('Metric'),metric),valueLabel);const result=el('div','a2-result');const run=()=>{if(!current())return;try{state.metric=metric.value;state.threshold=Number(input.value);const found=timeSpanQuery(getIndex(),getSharedFilter(),state.metric,state.threshold,units());result.replaceChildren();if(found.status==='reached'){const cards=el('div','a2-stat-grid');cards.append(stat('Shortest calendar interval',`${found.calendarDays} ${text('days')}`,`${date(found.startDay)} – ${date(found.endDay)}`),stat('Observed total',format(found.metric,found.value),`${found.sessions} ${text('rides')}`),stat('Active days',n(found.activeDays),`${found.windowMeasuredSessions}/${found.sessions} ${text('rides measured')}`));result.append(cards,el('p','a2-coverage',`${text('Measured rides')}: ${found.measuredSessions}/${found.eligibleSessions} · ${text('Missing in interval')}: ${found.missingSessions}`));if(found.comparisonLimitedByMissing)result.append(el('p','a2-message warning',text('Some rides lack this metric. The result is the shortest interval reached by observed values only.')));}else{message(result,found.status==='insufficient-data'?'There are no measured values for this metric.':'The threshold was not reached by recorded values in this selection.','warning');result.append(el('p','a2-coverage',`${text('Measured rides')}: ${found.measuredSessions}/${found.eligibleSessions} · ${text('Observed total')}: ${format(found.metric,found.totalMeasured)}`));}}catch(e){message(result,e.message||'Invalid threshold.','warning');}};
  metric.onchange=()=>{state.metric=metric.value;input.value=({distanceMeters:100,movingSeconds:120,ascentMeters:1000,activeDays:5})[state.metric];valueLabel.querySelector('span').textContent=`${text('Historical threshold')} (${unitFor(state.metric)})`;input.step=state.metric==='activeDays'?'1':'any';run();};controls.append(btn(text('Find shortest interval'),run));box.append(controls,result);run();}
 function effortPage(){
  const nl=String(document.documentElement.lang).startsWith('nl'),tr=(a,b)=>nl?a:b;
  const box=header(tr('Gemeten beste prestaties','Recorded best efforts'),tr('Vermogens- en afstandsprestaties gebruiken aaneengesloten gemeten intervallen. Een ritgemiddelde geldt niet als beste prestatie.','Power and distance efforts use actual contiguous recorded sample intervals. A summary average is never a best effort.'));
  const rows=filterSummaries(getIndex(),getSharedFilter()),byId=new Map(rows.map(r=>[r.id,r]));
  const local=new Set((getCandidates()||[]).filter(r=>r?.hasRecordedDetails).map(r=>r.id));
  const remote=rows.filter(stravaAnalysisCandidate),choices=rows.filter(r=>local.has(r.id)||typeof requestStravaStreams==='function'&&stravaAnalysisCandidate(r)).slice().reverse();
  const controls=el('div','a2-controls a2-efforts-controls'),result=el('div','a2-result');
  const search=el('input');search.type='search';search.placeholder=tr('Zoek ritnaam of datum…','Search ride name or date…');
  const selected=select([['',tr('Kies een rit','Choose a ride')]],'');
  const action=btn(tr('Analyseer geselecteerde rit','Analyse selected ride'),run);action.disabled=true;
  const status=el('p','a2-coverage');status.setAttribute('role','status');
  function options(){
   const q=search.value.trim().toLocaleLowerCase(),matches=choices.filter(r=>!q||(r.routeName+' '+r.day).toLocaleLowerCase().includes(q));
   const previous=selected.value;selected.replaceChildren();
   const add=(id,label)=>{const o=el('option','',label);o.value=id;selected.append(o);};
   add('',tr('Kies een rit','Choose a ride'));
   for(const r of matches.slice(0,100))add(r.id,(r.routeName||r.id)+' · '+r.day+(local.has(r.id)?'':' · Strava'));
   if(previous&&matches.some(r=>r.id===previous)&&!matches.slice(0,100).some(r=>r.id===previous)){const r=byId.get(previous);add(r.id,(r.routeName||r.id)+' · '+r.day);}
   selected.value=matches.some(r=>r.id===previous)?previous:'';
   action.disabled=!selected.value;
   status.textContent=matches.length>100?tr('Eerste 100 van ','First 100 of ')+n(matches.length)+tr(' resultaten. Verfijn je zoekopdracht.',' matches. Refine your search.'):'';
  }
  search.oninput=options;
  selected.onchange=()=>{generation++;effortController?.abort();action.disabled=!selected.value;state.selectedRide=selected.value;result.replaceChildren();};
  async function run(){
   const id=selected.value,uid=owner;if(!id||!current())return;
   const gen=++generation;effortController?.abort();const controller=effortController=new AbortController();
   const valid=()=>!controller.signal.aborted&&gen===generation&&getOwner()===uid&&owner===uid&&container.isConnected;
   action.disabled=true;message(result,tr('Gemeten gegevens worden opgehaald…','Reading recorded samples…'));
   try{
    let ride;
    if(local.has(id))ride=await readRide(id,uid);
    else{
     const r=byId.get(id),response=await requestStravaStreams(id.slice(14),uid,controller.signal);
     if(!response.ok)throw Error(response.status===429?tr('Strava-limiet bereikt. Probeer later opnieuw.','Strava limit reached. Try again later.'):tr('Strava-metingen zijn niet beschikbaar. Controleer de koppeling.','Strava measurements are unavailable. Check the connection.'));
     ride=attachStravaLiveStreams({...r,rideType:r.type,stravaActivityId:id.slice(14),durationSeconds:r.movingSeconds},response.data);
    }
    if(!valid())return;if(ride?.id!==id)throw Error('Selected ride no longer matches.');
    const data=recordedRideEfforts(ride),summary={id,day:byId.get(id).day,routeName:byId.get(id).routeName,
     power:data.power.efforts.map(e=>({durationSeconds:e.durationSeconds,watts:e.best?.averageWatts??null})),
     distance:data.distance.efforts.map(e=>({distanceMeters:e.distanceMeters,seconds:e.best?.timeSeconds??null}))};
    state.effortResults.set(id,summary);result.replaceChildren();
    const source=data.source.kind==='native'?tr('Gemeten vRide-gegevens','Recorded native vRide telemetry'):data.source.kind==='strava-streams'?tr('Opgehaalde Strava-metingen','Fetched Strava measurements'):tr('Gecontroleerd eigen ritbestand','Verified own original ride file');
    result.append(el('p','a2-source',text(source)));
    const power=el('section','a2-effort-group');power.append(el('h4','',tr('Beste gemiddeld vermogen','Best mean power')));
    const pg=el('div','a2-stat-grid');
    for(const e of data.power.efforts)pg.append(stat(e.durationSeconds/60+' min',e.best?n(e.best.averageWatts,1)+' W':'—',e.best?tr('Verstreken tijd','Elapsed')+' '+fmtEffortTime(e.best.startSeconds)+' – '+fmtEffortTime(e.best.endSeconds):tr('Geen passend gemeten interval','No qualifying recorded interval')));
    power.append(pg,el('p','a2-coverage',tr('Gemeten punten','Recorded samples')+': '+data.power.coverage.validSamples+'/'+data.power.coverage.inputSamples));
    const distance=el('section','a2-effort-group');distance.append(el('h4','',tr('Snelste gemeten afstand','Fastest measured distance')));
    const dg=el('div','a2-stat-grid');
    for(const e of data.distance.efforts){const label=e.distanceMeters===1609.344?'1 mi':e.distanceMeters===16093.44?'10 mi':e.distanceMeters/1000+' km';
     dg.append(stat(label,e.best?fmtEffortTime(e.best.timeSeconds):'—',e.best?format('averageSpeedKmh',e.best.averageSpeedKmh):tr('Geen passend gemeten interval','No qualifying recorded interval')));}
    distance.append(dg,el('p','a2-coverage',tr('Gemeten punten','Recorded samples')+': '+data.distance.coverage.validSamples+'/'+data.distance.coverage.inputSamples));
    result.append(power,distance);drawRanking();
   }catch(e){if(valid())message(result,e.message||'Could not read reliable recorded details.','warning');}
   finally{if(valid())action.disabled=!selected.value;}
  }
  controls.append(labeled(tr('Zoek een rit','Find a ride'),search),labeled(tr('Gemeten rit','Recorded ride'),selected),action);
  box.append(controls,status,el('p','a2-description',tr('Voor een Strava-rit haalt de knop de eigen meetreeks op. Samenvattingen alleen zijn onvoldoende.','For a Strava ride the button fetches your own recorded stream. Summaries alone are insufficient.')),result);
  if(remote.length&&typeof requestStravaStreams!=='function')box.append(el('p','a2-message warning',tr('Koppel Strava om metingen op te halen.','Connect Strava to fetch measurements.')));
  if(typeof navigate==='function'&&remote.length)box.append(btn(tr('Verwerk Strava-ritten in batches','Process Strava rides in batches'),()=>navigate('strava-analysis')));
  const ranking=el('section','a2-effort-group'),rankResult=el('div');let rankSort={key:'value',direction:'descending'};
  const rankMetric=select([['power60',tr('Vermogen 1 min','Power 1 min')],['power1200',tr('Vermogen 20 min','Power 20 min')],['power3600',tr('Vermogen 60 min','Power 60 min')],
   ...[1000,1609.344,10000,16093.44,30000].map(d=>['distance'+d,d===1609.344?'1 mi':d===16093.44?'10 mi':d/1000+' km'])],'power60');
  ranking.append(el('h4','',tr('Beste prestaties in de selectie','Best efforts in selection')),labeled(tr('Meting','Metric'),rankMetric),rankResult);box.append(ranking);
  function drawRanking(){
   rankResult.replaceChildren();
   const all=new Map([...getStravaResults(owner),...state.effortResults.values()].filter(r=>byId.has(r.id)&&!r.unavailable).map(r=>[r.id,r]));
   const metric=rankMetric.value,dist=metric.startsWith('distance'),target=Number(metric.slice(dist?8:5));
   const values=[...all.values()].map(r=>({...r,value:dist?r.distance?.find(x=>x.distanceMeters===target)?.seconds:r.power?.find(x=>x.durationSeconds===target)?.watts})).filter(r=>finite(r.value));
   const ranked=sortRecordRows(values,'value',dist?'ascending':'descending').slice(0,10);
   if(!ranked.length){rankResult.append(el('p','a2-message info',tr('Bereken een rit of verwerk Strava-ritten in batches om hier gemeten records te vergelijken.','Analyse a ride or process Strava batches to compare recorded results here.')));return;}
   const ordered=sortRecordRows(ranked,rankSort.key,rankSort.direction),table=el('table','a2-table'),head=el('thead'),hr=el('tr'),body=el('tbody');
   const columns=[['routeName',tr('Rit','Ride')],['day',tr('Datum','Date')],['value',tr('Waarde','Value')]];
   const changeSort=(k,mobile=false)=>{rankSort=nextRecordSort(rankSort,k,k==='value'?(dist?'ascending':'descending'):'ascending');drawRanking();rankResult.querySelector(mobile?'.aw-mobile-sort-select':'[data-sort-key="'+k+'"]')?.focus();};
   for(const [key,label] of columns)hr.append(sortableHeading({label,key,sort:rankSort,sortLabel:tr('Sorteer op','Sort by'),onSort:changeSort}));
   head.append(hr);table.append(head);
   for(const r of ordered){const trEl=el('tr'),name=el('td'),link=el('button','aw-ride-link',r.routeName||r.id);link.type='button';link.onclick=()=>openRide?.(r.id);name.append(link);
    trEl.append(name,el('td','',r.day),el('td','',dist?fmtEffortTime(r.value):n(r.value,1)+' W'));body.append(trEl);}
   table.append(body);const wrap=el('div','a2-table-wrap');wrap.append(mobileSortControls({columns,sort:rankSort,onSort:changeSort,sortLabel:tr('Sorteer op','Sort by'),ascendingLabel:tr('Oplopend','Ascending'),descendingLabel:tr('Aflopend','Descending')}),table);rankResult.append(wrap);
  }
  rankMetric.onchange=()=>{rankSort={key:'value',direction:rankMetric.value.startsWith('distance')?'ascending':'descending'};drawRanking();};
  if(state.selectedRide&&choices.some(r=>r.id===state.selectedRide)){search.value=byId.get(state.selectedRide)?.routeName||'';}
  options();if(state.selectedRide&&choices.some(r=>r.id===state.selectedRide)){selected.value=state.selectedRide;action.disabled=false;}
  drawRanking();
 }
 function comparePage(){const box=section('Compare two periods','Each period has its own date, ride type and source. Totals and differences are calculated from observed records only.');container.append(box);const shared=getSharedFilter(),timezone=getIndex().timezone??'Europe/Amsterdam',initial=matchedYearToDatePeriods(now(),timezone,{type:shared.types?.length===1?shared.types[0]:'',source:shared.sources?.length===1?shared.sources[0]:''}),today=initial.b.end;const saved=state.comparison||initial;
  const controls=el('div','a2-compare-controls'),result=el('div','a2-result'),sources=[['',text('All sources')],...new Set(getIndex().rows.map(r=>r.source))].map(x=>Array.isArray(x)?x:[x,text(SOURCE_LABEL[x]||x)]);
  function fields(title,p){const group=el('fieldset','a2-period');group.append(el('legend','',text(title)));const start=el('input');start.type='date';start.value=p.start;start.max=today;const end=el('input');end.type='date';end.value=p.end;end.max=today;const type=select(TYPE.map(([v,l])=>[v,text(l)]),p.type);const source=select(sources,p.source);group.append(labeled(text('From'),start),labeled(text('Through'),end),labeled(text('Ride type'),type),labeled(text('Source'),source));return {group,get:()=>({start:start.value,end:end.value,type:type.value,source:source.value}),set:p=>{start.value=p.start;end.value=p.end;type.value=p.type;source.value=p.source;}};}
  const a=fields('Period A',saved.a),b=fields('Period B',saved.b);controls.append(a.group,b.group);const run=async()=>{if(!current())return;const uid=owner,gen=++generation,aa=a.get(),bb=b.get();state.comparison={a:aa,b:bb};const convert=p=>({start:p.start,end:p.end,types:p.type?[p.type]:null,sources:p.source?[p.source]:null});const pa=convert(aa),pb=convert(bb);action.disabled=true;message(result,'Loading comparison…');try{if(aa.end>today||bb.end>today)throw Error('Choose periods ending no later than today.');const years=comparisonYears(pa,pb);let ix=getIndex(),complete=false;if(typeof ensureYears==='function'){const loaded=await ensureYears(years,uid);if(getOwner()!==uid||gen!==generation)return;if(loaded?.index){ix=loaded.index;complete=loaded.complete===true;}else if(loaded?.rows){ix=loaded;complete=false;}else ix=getIndex();}if(getOwner()!==uid||gen!==generation)return;const compared=compareHistoricalPeriods(ix,pa,pb);result.replaceChildren();if(!complete)result.append(el('p','a2-message warning',text('Only loaded records are compared. Archive completeness is not confirmed.')));const table=el('table','a2-table'),h=el('thead'),hr=el('tr');for(const title of ['Metric','Period A','Period B','Difference B − A','Change'])hr.append(el('th','',text(title)));h.append(hr);table.append(h);const body=el('tbody');for(const [key,v] of Object.entries(compared.values)){const row=el('tr');row.append(el('th','',text(LABEL[key])));const winner=highestComparisonSide(v.a,v.b);for(const [side,val,cover,total,label] of [['a',v.a,v.coverageA,compared.a.sessions,'Period A'],['b',v.b,v.coverageB,compared.b.sessions,'Period B']]){const td=el('td',winner===side?'a2-highest':'');td.dataset.label=text(label);td.append(el('b','',format(key,val)),el('small','',cover+'/'+total+' '+text('rides measured')));if(winner===side)td.append(el('span','a2-highest-badge',String(document.documentElement.lang).startsWith('nl')?'↑ Hoogste':'↑ Highest'));row.append(td);}const comparable=complete||compared.a.sessions>0&&compared.b.sessions>0;const delta=el('td','',!comparable||v.delta===null?'—':(v.delta>=0?'+':'−')+format(key,Math.abs(v.delta)));delta.dataset.label=text('Difference B − A');const change=el('td','',!comparable||v.percent===null?'—':(v.percent>=0?'+':'')+n(v.percent,1)+'%');change.dataset.label=text('Change');row.append(delta,change);body.append(row);}table.append(body);const wrap=el('div','a2-table-wrap'),nl=String(document.documentElement.lang).startsWith('nl');const columns=[['metric',text('Metric')],['a',text('Period A')],['b',text('Period B')],['delta',text('Difference B − A')],['percent',text('Change')]],values=Object.entries(compared.values).map(([k,v])=>({metric:text(LABEL[k]),a:v.a,b:v.b,delta:v.delta,percent:v.percent}));wrap.append(sortableDataTable(table,{columns,values,locale:document.documentElement.lang||'en',sortLabel:nl?'Sorteer op':'Sort by',ascendingLabel:nl?'Oplopend':'Ascending',descendingLabel:nl?'Aflopend':'Descending',ascendingKeys:['metric']}),table);result.append(wrap);}catch(e){if(gen===generation&&getOwner()===uid)message(result,e.message||'Comparison unavailable.','warning');}finally{if(gen===generation)action.disabled=false;}};
  const action=btn(text('Compare measured periods'),run),ytd=btn(text('This year vs last year to date'),()=>{const {type,source}=b.get();const periods=matchedYearToDatePeriods(now(),timezone,{type,source});a.set(periods.a);b.set(periods.b);run();});controls.append(ytd,action);box.append(el('p','a2-description',text('The year-to-date shortcut uses the same calendar cutoff and ride filters for both years. February 29 is matched to February 28 in a non-leap year.')),controls,result);run();}
 function trendPage(){const box=header('Weekly & monthly trends','Actual calendar periods, including intervals without rides. Rolling view shows the last 52 weeks within the selection and a four-week measured total. Current week may be partial.');const controls=el('div','a2-controls'),kind=select([['week',text('Week')],['month',text('Month')],['rolling',text('Rolling 52 weeks')]],state.trend),metric=metricSelect(state.trendMetric);controls.append(labeled(text('Period'),kind),labeled(text('Metric'),metric));const result=el('div','a2-result');const render=()=>{if(!current())return;try{state.trend=kind.value;state.trendMetric=metric.value;const data=trendPeriods(getIndex(),getSharedFilter(),kind.value,metric.value);result.replaceChildren();const rows=data.points.slice(kind.value==='month'?-24:-52);if(!rows.length){message(result,'No calendar periods available.');return;}result.append(trendSvg(rows,data.metric,format,text('Actual measured trends'),kind.value==='rolling'));const edge=el('div','a2-trend-edge');edge.append(el('span','',rows[0].key),el('span','',rows.at(-1).key));result.append(edge);const legend=el('p','a2-coverage',kind.value==='rolling'?text('Green: recorded weekly total · Gold: rolling four-week observed total.'):text('Green bars: recorded totals. Empty intervals are not fabricated metrics.'));result.append(legend,el('p','a2-coverage',`${text('Calendar periods shown')}: ${rows.length}/${data.points.length} · ${text('Table shows the last 12 periods.')}`));const table=el('table','a2-table'),head=el('thead'),hr=el('tr');for(const l of ['Period','Recorded total','Measured rides',...(kind.value==='rolling'?['Rolling four weeks']:[])])hr.append(el('th','',text(l)));head.append(hr);table.append(head);const tbody=el('tbody');for(const p of rows.slice(-12).reverse()){const row=el('tr');const recorded=el('td','',p.noActivities?text('No rides'):format(data.metric,p.value));recorded.dataset.label=text('Recorded total');const measured=el('td','',`${p.measured}/${p.sessions}`);measured.dataset.label=text('Measured rides');row.append(el('th','',p.key),recorded,measured);if(kind.value==='rolling'){const td=el('td','');td.dataset.label=text('Rolling four weeks');td.append(el('b','',format(data.metric,p.rolling4)),el('small','',`${p.rolling4Measured}/${p.rolling4Sessions} · ${p.rollingWeeks} ${text('weeks')}`));row.append(td);}tbody.append(row);}table.append(tbody);const wrap=el('div','a2-table-wrap'),nl=String(document.documentElement.lang).startsWith('nl');const columns=[['period',text('Period')],['total',text('Recorded total')],['measured',text('Measured rides')],...(kind.value==='rolling'?[['rolling',text('Rolling four weeks')]]:[])],values=rows.slice(-12).reverse().map(p=>({period:p.key,total:p.value,measured:p.measured,rolling:p.rolling4}));wrap.append(sortableDataTable(table,{columns,values,locale:document.documentElement.lang||'en',sortLabel:nl?'Sorteer op':'Sort by',ascendingLabel:nl?'Oplopend':'Ascending',descendingLabel:nl?'Aflopend':'Descending'}),table);result.append(wrap);}catch(e){message(result,e.message||'Trend unavailable.','warning');}};kind.onchange=metric.onchange=render;box.append(controls,result);render();}
 function show(id){generation++;effortController?.abort();const uid=getOwner();if(!uid){container.replaceChildren();return;}if(owner!==uid){owner=uid;state={metric:'distanceMeters',threshold:100,trend:'week',trendMetric:'distanceMeters',comparison:null,selectedRide:'',effortResults:new Map()};}page=id;container.classList.add('analysis-advanced');container.replaceChildren();if(id==='timespan')timeSpanPage();else if(id==='efforts')effortPage();else if(id==='compare')comparePage();else if(id==='trends')trendPage();else throw RangeError('Unknown advanced analysis page.');}
 function destroy(){generation++;effortController?.abort();owner=null;state.effortResults.clear();container.replaceChildren();}
 function suspend(){generation++;effortController?.abort();container.replaceChildren();}
 return {show,refresh:()=>show(page),suspend,destroy};
}
