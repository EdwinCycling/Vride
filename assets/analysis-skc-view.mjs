import {skcOverview} from './analysis-skc-model.mjs';
import {SKC_RULES} from './analytics-summary.mjs';
import {sortRecordRows,nextRecordSort,sortableHeading,mobileSortControls} from './analysis-table-sort.mjs';

/** SKC uses the same filtered ride summaries as the rest of Analyse. */
export function mountSkcDashboard({host,rows,language='en',panel,format,openRide,state={}}) {
  if(!state||typeof state!=='object')state={};
  const doc=host.ownerDocument;
  const nl=language.toLowerCase().startsWith('nl');
  const t=(d,e)=>nl?d:e;
  const number=(v,d=0)=>Number.isFinite(v)?new Intl.NumberFormat(language,{maximumFractionDigits:d}).format(v):'—';
  const percent=v=>Number.isFinite(v)?number(v,2)+'%':'—';
  const el=(tag,cls='',text=null)=>{const node=doc.createElement(tag);if(cls)node.className=cls;if(text!==null)node.textContent=String(text);return node;};
  const button=(label,action,cls='aw-button aw-secondary')=>{const b=el('button',cls,label);b.type='button';b.onclick=action;return b;};
  const date=day=>{if(typeof day!=='string')return '—';const d=new Date(day.slice(0,10)+'T12:00:00Z');return Number.isFinite(+d)?new Intl.DateTimeFormat(language,{dateStyle:'medium',timeZone:'UTC'}).format(d):'—';};
  const moving=v=>Number.isFinite(v)&&v>=0?(typeof format==='function'?format('movingSeconds',v):`${Math.floor(v/3600)} h ${Math.floor(v%3600/60)} min`):'—';
  const root=el('div','skc-dashboard');host.append(root);
  const addPanel=(title,description,cls='')=>{const p=panel(title,description);p.classList.add('skc-panel');if(cls)p.classList.add(cls);root.append(p);return p;};
  const empty=message=>el('p','skc-empty',message);
  const overview=skcOverview(rows,{period:'year'});
  const hero=addPanel('SKC',t('Stoptijd is verstreken tijd min beweegtijd. De verhouding is stoptijd / beweegtijd. Een score bewijst geen cafébezoek.','Stop time is elapsed time minus moving time. The ratio is stop time / moving time. A score does not establish a café visit.'),'skc-hero');
  const metrics=el('div','skc-metrics');
  const metric=(label,value,description,style)=>{const card=el('article','skc-metric '+style);card.append(el('span','skc-metric-label',label),el('strong','skc-metric-value',value),el('small','skc-metric-note',description));return card;};
  const coverage=t('buitenritten met geldige tijden','outdoor rides with valid times');
  const context=`${number(overview.eligible)} / ${number(overview.scope)} ${coverage}`;
  metrics.append(
    metric('Stevie',number(overview.steviePoints,1),t('Stevie-punten','Stevie points'),'skc-stevie'),
    metric('On Par',number(overview.onParPoints,1),t('On Par-punten','On Par points'),'skc-onpar'),
    metric(t('Gemiddelde stopratio','Average stop ratio'),percent(overview.averagePauseRatioPercent),t('Stoptijd / beweegtijd per rit. Score gebruikt de ongeronde ratio.','Stop time / moving time per ride. Scoring uses the unrounded ratio.'),'skc-ratio')
  );
  hero.append(metrics,el('p','skc-coverage',context+(overview.excluded?` · ${number(overview.excluded)} ${t('zonder geldige tijdmeting','without a valid time measurement')}`:'')));

  const trend=addPanel(t('Scoreoverzicht','Score overview'),t('Stevie- en On Par-punten per periode. De stopratio is het gemiddelde van de gemeten ritten.','Stevie and On Par points per period. The stop ratio is the mean of measured rides.'),'skc-trend');
  const controls=el('div','skc-chart-controls');
  const label=el('label','skc-field',t('Groeperen per','Group by'));
  const group=el('select','aw-list-select');
  for(const [key,name] of [['year',t('Jaar','Year')],['month',t('Maand','Month')],['weekday',t('Weekdag','Weekday')]]){const option=el('option','',name);option.value=key;group.append(option);}
  group.value=['year','month','weekday'].includes(state.group)?state.group:'year';state.group=group.value;label.append(group);controls.append(label);
  const legend=el('div','skc-legend');legend.append(el('span','skc-key skc-stevie','Stevie'),el('span','skc-key skc-onpar','On Par'));
  controls.append(legend);trend.append(controls);
  const chart=el('div','skc-chart');trend.append(chart);
  function groupName(key,period){
    if(period==='weekday'){
      const day=Number(key);if(!Number.isInteger(day)||day<0||day>6)return String(key);
      return new Intl.DateTimeFormat(language,{weekday:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2026,0,5+day)));
    }
    if(period==='month'&&/^\d{4}-\d{2}$/.test(key))return new Intl.DateTimeFormat(language,{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(key+'-01T12:00:00Z'));
    return String(key);
  }
  function niceMax(value){if(value<=1)return 1;const power=10**Math.floor(Math.log10(value));const scaled=value/power;return ([1,2,5,10].find(n=>n>=scaled)??10)*power;}
  function drawChart(){
    chart.replaceChildren();const period=group.value;
    const data=skcOverview(rows,{period}).groups;
    if(!data.length){chart.append(empty(t('Geen buitenritten in deze selectie.','No outdoor rides in this selection.')));return;}
    const groups=period==='weekday'?[...data]:[...data].reverse();
    const max=niceMax(Math.max(0,...groups.map(g=>(g.steviePoints??0)+(g.onParPoints??0))));
    const head=el('div','skc-chart-head');head.append(el('span','',t('Periode','Period')));
    const axis=el('div','skc-axis');for(let i=0;i<=4;i++)axis.append(el('span','',number(max*i/4,2)));head.append(axis);
    const cols=el('div','skc-chart-stats skc-stat-head');cols.append(el('span','','Stevie'),el('span','','On Par'),el('span','',t('Stopratio','Stop ratio')));head.append(cols);chart.append(head);
    const scroll=el('div','skc-chart-scroll');
    if(groups.length>12){scroll.tabIndex=0;scroll.setAttribute('aria-label',t('Scoreoverzicht, scrollbare perioden','Score overview, scrollable periods'));}
    for(const g of groups){
      const row=el('div','skc-chart-row'),track=el('div','skc-track');track.setAttribute('aria-hidden','true');
      if(g.eligible){for(const [v,cls] of [[g.steviePoints,'skc-seg-stevie'],[g.onParPoints,'skc-seg-onpar']]){if(Number.isFinite(v)&&v>0){const bar=el('i',cls);bar.style.width=(100*v/max)+'%';track.append(bar);}}}
      else track.append(el('span','skc-track-empty',t('Geen meting','No measurement')));
      const stats=el('div','skc-chart-stats');
      for(const [caption,value] of [['Stevie',g.eligible?number(g.steviePoints,1):'—'],['On Par',g.eligible?number(g.onParPoints,1):'—'],[t('Stopratio','Stop ratio'),percent(g.averagePauseRatioPercent)]]){
        const cell=el('span','skc-stat');cell.append(el('small','',caption),el('strong','',value));stats.append(cell);
      }
      row.append(el('strong','skc-period-label',groupName(g.key,period)),track,stats);scroll.append(row);
    }
    chart.append(scroll,el('p','skc-chart-unit',t('Schaal in punten · staven tonen de som van beide scores.','Scale in points · bars show the sum of both scores.')));
  }
  group.onchange=()=>{state.group=group.value;drawChart();};drawChart();

  const rankings=addPanel(t('Ranglijsten','Rankings'),t('Maximaal 100 ritten per lijst binnen de gedeelde filters.','Up to 100 rides per list within the shared filters.'),'skc-rankings');
  const tabs=el('div','skc-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label',t('Kies ranglijst','Choose ranking'));
  const tableHost=el('div','skc-table-host');let selected=['stevie','onpar','recent'].includes(state.ranking)?state.ranking:'stevie',rankPage=0;
  const sortByList={stevie:{key:'stevie',direction:'descending'},onpar:{key:'onpar',direction:'descending'},recent:{key:'day',direction:'descending'},detail:{key:'day',direction:'descending'}};
  state.ranking=selected;
  const choices=[['stevie',t('Top Stevie','Top Stevie')],['onpar',t('Top On Par','Top On Par')],['recent',t('Recente ritten','Recent rides')]];
  const tabButtons=new Map();
  for(const [key,name] of choices){const b=button(name,()=>{selected=key;state.ranking=key;rankPage=0;drawRanks();},'skc-tab');b.setAttribute('aria-pressed','false');tabs.append(b);tabButtons.set(key,b);}
  rankings.append(tabs,tableHost);
  const th=(label)=>{const n=el('th','',label);n.scope='col';return n;};
  const rideLink=r=>{const b=button(r.routeName||t('Rit','Ride'),()=>openRide?.(r.id),'aw-ride-link');return b;};
  const stopMinutes=r=>r.score?.eligible?number((r.elapsedSeconds-r.movingSeconds)/60,1)+' min':'—';
  function renderTable(target,items,{rank=false,detail=false,page=0,onPage,onSort}={}){
    target.replaceChildren();
    if(!items.length){target.append(empty(t('Geen passende ritten in deze selectie.','No matching rides in this selection.')));return;}
    const size=20,pages=Math.ceil(items.length/size),current=Math.min(page,pages-1);
    const wrap=el('div','skc-table-scroll');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',t('Rittentabel','Ride table')+` · ${number(current+1)} / ${number(pages)}`);
    const table=el('table','skc-table'),thead=el('thead'),head=el('tr'),body=el('tbody');
    const split=detail||selected==='recent';
    const stevieLabel=t('Stevie-punten','Stevie points'),onParLabel=t('On Par-punten','On Par points');
    const columns=[...(rank?[['rank',t('Rang','Rank')]]:[]),['day',t('Datum','Date')],['route',t('Rit','Ride')],...(split?[['stevie',stevieLabel],['onpar',onParLabel]]:[[selected,selected==='stevie'?stevieLabel:onParLabel]]),['moving',t('Beweegtijd','Moving time')],['stop',t('Stop','Stop')],['ratio',t('Stopratio','Stop ratio')]];
    const sort=sortByList[detail?'detail':selected],value=(r,k)=>({rank:r.rank,day:r.startedAt,route:r.routeName,stevie:r.score?.eligible?r.score.steviePoints:null,onpar:r.score?.eligible?r.score.onParPoints:null,moving:r.movingSeconds,stop:r.score?.eligible?r.elapsedSeconds-r.movingSeconds:null,ratio:r.score?.eligible?r.score.pauseRatioPercent:null})[k];
    const changeSort=(key,mobile=false)=>{sortByList[detail?'detail':selected]=nextRecordSort(sort,key,['route','rank'].includes(key)?'ascending':'descending');onSort();target.querySelector(mobile?'.aw-mobile-sort-select':'[data-sort-key="'+key+'"]')?.focus();};
    const headings=columns.map(([,label])=>label);
    head.append(...columns.map(([key,label])=>sortableHeading({key,label,sort,onSort:changeSort,sortLabel:t('Sorteer op','Sort by')})));thead.append(head);table.append(thead,body);
    const ordered=sortRecordRows(items,r=>value(r,sort.key),sort.direction,language);
    for(const r of ordered.slice(current*size,(current+1)*size)){
      const tr=el('tr'),values=[...(rank?[number(r.rank)]:[]),date(r.day),rideLink(r),...(split?[r.score?.eligible?number(r.score.steviePoints,1):'—',r.score?.eligible?number(r.score.onParPoints,1):'—']:[r.score?.eligible?number(selected==='stevie'?r.score.steviePoints:r.score.onParPoints,1):'—']),moving(r.movingSeconds),stopMinutes(r),percent(r.score?.eligible?r.score.pauseRatioPercent:null)];
      values.forEach((value,i)=>{const cell=el('td',i===0&&rank?'skc-rank':'');cell.dataset.label=headings[i];if(typeof value==='object')cell.append(value);else cell.textContent=value;tr.append(cell);});body.append(tr);
      if(detail&&!r.score?.eligible){tr.classList.add('skc-unmeasured');tr.title=t('Tijden ontbreken of zijn ongeldig','Times are missing or invalid');}
    }
    wrap.append(mobileSortControls({columns,sort,onSort:changeSort,sortLabel:t('Sorteer op','Sort by'),ascendingLabel:t('Oplopend','Ascending'),descendingLabel:t('Aflopend','Descending')}),table);target.append(wrap);
    if(pages>1){
      const changePage=p=>{onPage(p);const region=target.querySelector('.skc-table-scroll');if(region){region.focus({preventScroll:true});const pane=region.closest('.aw-scroll');if(pane)pane.scrollTop+=region.getBoundingClientRect().top-pane.getBoundingClientRect().top-10;}};
      const nav=el('div','skc-pagination'),prev=button(t('Vorige','Previous'),()=>changePage(current-1)),next=button(t('Volgende','Next'),()=>changePage(current+1));
      prev.disabled=current===0;next.disabled=current===pages-1;const pageStatus=el('span','',`${number(current+1)} / ${number(pages)}`);pageStatus.setAttribute('aria-live','polite');nav.append(prev,pageStatus,next);target.append(nav);
    }
  }
  function drawRanks(){
    for(const [key,b] of tabButtons)b.setAttribute('aria-pressed',String(key===selected));
    const data=selected==='stevie'?overview.topStevie:selected==='onpar'?overview.topOnPar:overview.recent;
    renderTable(tableHost,data,{rank:selected!=='recent',page:rankPage,onPage:p=>{rankPage=p;drawRanks();},onSort:()=>{rankPage=0;drawRanks();}});
  }
  drawRanks();
  const detail=addPanel(t('SKC per rit','SKC per ride'),t('Alle buitenritten in de selectie. Een streep betekent dat een geldige tijdmeting ontbreekt.','All outdoor rides in the selection. A dash means a valid time measurement is missing.'),'skc-details');
  const detailHost=el('div','skc-table-host');detail.append(detailHost);let detailPage=0;
  const drawDetails=()=>renderTable(detailHost,overview.rides,{detail:true,page:detailPage,onPage:p=>{detailPage=p;drawDetails();},onSort:()=>{detailPage=0;drawDetails();}});drawDetails();
  const rules=el('details','skc-rules'),summary=el('summary','',t('Scoregrenzen uit OrangeStats','OrangeStats scoring thresholds'));rules.append(summary);
  const ruleWrap=el('div','skc-table-scroll');ruleWrap.tabIndex=0;ruleWrap.setAttribute('aria-label',t('Tabel met scoregrenzen','Scoring threshold table'));
  const ruleTable=el('table','skc-table'),ruleHead=el('thead'),ruleRow=el('tr'),ruleBody=el('tbody');
  ruleRow.append(...[t('Hele uren','Whole hours'),'Stevie < %',t('Punten','Points'),'On Par < %',t('Punten','Points')].map(th));ruleHead.append(ruleRow);ruleTable.append(ruleHead,ruleBody);
  for(const [hour,stevieLimit,steviePoints,onParLimit,onParPoints] of SKC_RULES){const tr=el('tr');for(const value of [hour===10?'10+':number(hour),number(stevieLimit,1),number(steviePoints,1),number(onParLimit,1),number(onParPoints,1)])tr.append(el('td','',value));ruleBody.append(tr);}
  ruleWrap.append(ruleTable);rules.append(ruleWrap,el('p','skc-chart-unit',t('Hele uren worden naar beneden afgerond. Vanaf 10 uur geldt de laatste rij. Grenzen zijn strikt kleiner dan; Stevie heeft voorrang. De score gebruikt de ongeronde stopratio.','Whole hours are rounded down. The last row applies from 10 hours. Thresholds use strict less than; Stevie takes precedence. Scoring uses the unrounded stop ratio.')));detail.append(rules);
  return {destroy(){root.remove();}};
}
