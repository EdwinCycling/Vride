import {skcOverview} from './analysis-skc-model.mjs';
import {sortRecordRows,nextRecordSort,sortableHeading,mobileSortControls} from './analysis-table-sort.mjs';

const TYPES=['vride','indoor','outdoor'];
const finite=x=>typeof x==='number'&&Number.isFinite(x);
export const TOP_LISTS=Object.freeze([
 ['distanceMeters','Afstand','Distance'],['ascentMeters','Hoogtemeters','Elevation gain'],
 ['movingSeconds','Beweegtijd','Moving time'],['workKj','Arbeid','Work'],
 ['averageHeartRate','Hartslag','Heart rate'],['sufferScore','Suffer score','Suffer score'],
 ['averageSpeedKmh','Gemiddelde snelheid','Average speed'],['maximumSpeedKmh','Maximumsnelheid','Maximum speed'],
 ['averageCadence','Cadans','Cadence'],['wattsPerKg','W/kg','W/kg'],
 ['averagePower','Vermogen','Power'],['maximumPower','Maximumvermogen','Maximum power'],
 ['prCount','PR’s','PRs'],['kudosCount','Kudos','Kudos'],['maxElevationMeters','Hoogste punt','Highest elevation']
]);
export const MAX_PRESETS=Object.freeze([
 ['century','distanceMeters','outdoor',100000,'Eeuwritten buiten','Outdoor centuries'],
 ['longOutdoor','movingSeconds','outdoor',14400,'Lange buitenritten','Long outdoor rides'],
 ['longIndoor','movingSeconds','indoor',5400,'Lange indoorritten','Long indoor rides'],
 ['climbOutdoor','ascentMeters','outdoor',250,'Hoogtemeters buiten','Outdoor elevation'],
 ['climbIndoor','ascentMeters','indoor',750,'Hoogtemeters indoor','Indoor elevation'],
 ['sufferOutdoor','sufferScore','outdoor',300,'Suffer buiten','Outdoor suffer score'],
 ['sufferIndoor','sufferScore','indoor',150,'Suffer indoor','Indoor suffer score'],
 ['workOutdoor','workKj','outdoor',1750,'Arbeid buiten','Outdoor work'],
 ['workIndoor','workKj','indoor',1000,'Arbeid indoor','Indoor work'],
 ['weightIndoor','wattsPerKg','indoor',2.3,'W/kg indoor','Indoor W/kg']
]);
export function orangeRank(rows,key,{types=TYPES,limit=10,minimum=null,ascending=false,positive=false}={}){
 if(!TOP_LISTS.some(x=>x[0]===key)||!Array.isArray(types)||types.some(t=>!TYPES.includes(t))||!Number.isSafeInteger(limit)||limit<1||limit>Number.MAX_SAFE_INTEGER||minimum!==null&&(!finite(minimum)||minimum<0))throw RangeError('Invalid record list');
 const scope=rows.filter(r=>types.includes(r.type)),known=scope.filter(r=>finite(r[key])&&(!positive||r[key]>0));
 const sorted=known.filter(r=>minimum===null||r[key]>=minimum).sort((a,b)=>(ascending?a[key]-b[key]:b[key]-a[key])||b.startedAt.localeCompare(a.startedAt)||a.id.localeCompare(b.id));
 let rank=0,previous=null;
 return {scope:scope.length,measured:known.length,matched:sorted.length,rows:sorted.slice(0,limit).map((r,i)=>{if(!i||r[key]!==previous)rank=i+1;previous=r[key];return {...r,rank,value:r[key]};})};
}
export function speedy100(rows){
 const result=orangeRank(rows,'averageSpeedKmh',{types:['outdoor'],limit:100,positive:true});
 return {...result,rows:result.rows.map(r=>({...r,speedDistance:finite(r.distanceMeters)?r.averageSpeedKmh*r.distanceMeters/1000:null}))};
}
// Kept for callers that use the compact period shape.
export function skcPeriods(rows,period='year'){
 return skcOverview(rows,{period}).groups.map(g=>({
  key:g.key,scope:g.scope,measured:g.eligible,stevie:g.steviePoints,
  onPar:g.onParPoints,averageRatio:g.averagePauseRatioPercent,
  ratioSum:g.averagePauseRatioPercent===null?0:g.averagePauseRatioPercent*g.eligible
 }));
}
const el=(tag,cls='',value=null)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==null)n.textContent=String(value);return n;};
const btn=(label,fn)=>{const b=el('button','aw-button aw-secondary',label);b.type='button';b.onclick=fn;return b;};
const selector=(items,value)=>{const s=el('select','aw-list-select');for(const [k,l] of items){const o=el('option','',l);o.value=k;s.append(o);}s.value=value;return s;};
const field=(label,control)=>{const f=el('label','aw-list-field');f.append(el('span','',label),control);return f;};
/** Rankings are sorted across the complete result before pagination. */
export function mountOrangeList({kind,host,rows,language='en',panel,format,openRide,navigate,sharedTypes=TYPES,summaryEnricher}){
 const t=(nl,en)=>language.startsWith('nl')?nl:en,n=(v,d=0)=>finite(v)?new Intl.NumberFormat(language,{maximumFractionDigits:d}).format(v):'—';
 const labels=new Map(TOP_LISTS.map(([k,a,b])=>[k,t(a,b)]));
 const fmt=(key,v)=>!finite(v)?'—':key==='averageCadence'?n(v)+' rpm':key==='wattsPerKg'?n(v,2)+' W/kg':
  ['sufferScore','prCount','kudosCount'].includes(key)?n(v):key==='maxElevationMeters'?n(v)+' m':
  key==='maximumSpeedKmh'?n(v,1)+' km/h':key==='maximumPower'?n(v)+' W':format(key,v);
 const rideLink=r=>{const b=el('button','aw-ride-link',r.routeName||t('Rit','Ride'));b.type='button';b.onclick=()=>openRide(r.id);return b;};
 const title=kind==='top10'?'Top 10':kind==='speedy'?'Speedy 100':'Max';
 const box=panel(title,kind==='top10'?t('Ranglijsten van gemeten ritwaarden binnen de gedeelde filters.','Rankings of recorded ride values within shared filters.'):
  kind==='speedy'?t('De 100 buitenritten met de hoogste gemeten gemiddelde snelheid.','The 100 outdoor rides with the highest recorded average speed.'):
  t('Alle ritten die een instelbare grens halen, per categorie uit OrangeStats.','All rides meeting an adjustable OrangeStats category threshold.'));
 host.append(box);
 const controls=el('div','aw-list-controls'),result=el('div'),scoreStatus=el('div');box.append(controls,scoreStatus,result);
 let metric='distanceMeters',preset=MAX_PRESETS[0],minimum=preset[3],type=preset[2],page=0,sort={key:'rank',direction:'ascending'};
 const reset=()=>{page=0;sort={key:'rank',direction:'ascending'};};
 const render=()=>{
  result.replaceChildren();
  const currentRows=summaryEnricher?summaryEnricher.merge(rows):rows;
  const types=kind==='max'&&type==='indoor'?['indoor','vride']:[type];
  const ranked=kind==='speedy'?speedy100(currentRows):orangeRank(currentRows,metric,{types:kind==='top10'?TYPES:types,limit:kind==='top10'?10:Math.max(1,currentRows.length),minimum:kind==='max'?minimum:null});
  scoreStatus.replaceChildren();
  if(kind==='speedy'||metric==='sufferScore'){
   const state=summaryEnricher?.state,phase=state?.phase;
   if(phase==='running')scoreStatus.append(el('p','aw-muted',t('Strava-scores worden op de achtergrond opgehaald.','Strava scores are being fetched in the background.')));
   else if(phase==='waiting')scoreStatus.append(el('p','aw-muted',t('Strava-limiet bereikt. Ophalen gaat verder na ','Strava limit reached. Fetching resumes after ')+new Date(state.retryAt).toLocaleString(language)));
   else if(['authorization','error'].includes(phase)){
    scoreStatus.append(el('p','aw-muted',phase==='authorization'?t('Koppel Strava om ontbrekende scores op te halen.','Connect Strava to retrieve missing scores.'):t('Scores konden niet worden opgehaald.','Scores could not be fetched.')));
    if(phase==='error')scoreStatus.append(btn(t('Opnieuw proberen','Retry'),()=>void summaryEnricher.start()));
   }
   const detail=summaryEnricher?.detailState;
   const scope=kind==='speedy'?ranked.rows:currentRows.filter(r=>kind==='top10'||types.includes(r.type));
   const missing=summaryEnricher?.detailCandidates(scope)||[];
   if(detail?.phase==='running')scoreStatus.append(el('p','aw-muted',t('Strava-ritten afzonderlijk controleren','Checking individual Strava rides')+': '+n(detail.processed)+'/'+n(detail.total)));
   else if(detail?.phase==='waiting')scoreStatus.append(el('p','aw-muted',t('Strava-limiet bereikt. Verder na ','Strava limit reached. Resuming after ')+new Date(detail.retryAt).toLocaleString(language)));
   else if(detail?.phase==='authorization')scoreStatus.append(el('p','aw-muted',t('Controleer de Strava-koppeling om verder te gaan.','Check the Strava connection to continue.')));
   else if(detail?.phase==='error')scoreStatus.append(el('p','aw-muted',t('Het ophalen per rit is onderbroken.','Individual ride retrieval was interrupted.')));
   if(phase==='complete'&&summaryEnricher?.canFetchDetails&&missing.length&&!['running','waiting'].includes(detail?.phase)){
    scoreStatus.append(btn(t('Ontbrekende Strava-scores per rit ophalen','Fetch missing Strava scores per ride')+' ('+n(missing.length)+')',()=>void summaryEnricher.startDetails(missing)),
     el('p','aw-muted',t('Strava kan deze waarden weglaten. De app controleert de ritten op de achtergrond en gaat na een limiet verder zolang de app open is.','Strava may omit these values. The app checks rides in the background and resumes after limits while the app is open.')));
   }else if(detail?.phase==='complete'&&scope.some(r=>['strava-api','strava-export'].includes(r.source)&&!finite(r.sufferScore))){
    scoreStatus.append(el('p','aw-muted',t('Voor gecontroleerde ritten zonder Strava-score blijft de waarde leeg.','Checked rides without a Strava score remain blank.')));
   }
  }
  result.append(el('p','aw-muted',n(ranked.measured)+'/'+n(ranked.scope)+' '+t('ritten met deze meting','rides with this measurement')+' · '+n(ranked.matched)+' '+t('passend','matching')));
  if(!ranked.rows.length){
   const conflict=kind==='max'&&!types.some(x=>sharedTypes.includes(x));
   result.append(el('p','aw-empty',conflict?t('Deze categorie valt buiten de rittypen in de bovenste balk. Pas daar de selectie aan.','This category is outside the ride types selected above. Change the shared selection.'):
    ranked.measured?t('Geen gemeten waarden halen de gekozen grens.','No recorded values meet this threshold.'):
     t('Voor deze selectie is deze meting niet beschikbaar.','This measurement is unavailable for this selection.')));
   return;
  }
  const cols=kind==='speedy'?[
   ['rank','#',r=>r.rank,r=>r.rank],['routeName',t('Rit','Ride'),r=>r.routeName,rideLink],['day',t('Datum','Date'),r=>r.day,r=>r.day],
   ['value',t('Gem. snelheid','Avg. speed'),r=>r.value,r=>fmt('averageSpeedKmh',r.value)],
   ['distanceMeters',t('Afstand','Distance'),r=>r.distanceMeters,r=>fmt('distanceMeters',r.distanceMeters)],
   ['speedDistance',t('Snelheid × afstand','Speed × distance'),r=>r.speedDistance,r=>n(r.speedDistance,1)],
   ['averageHeartRate',t('Hartslag','Heart rate'),r=>r.averageHeartRate,r=>fmt('averageHeartRate',r.averageHeartRate)],
   ['sufferScore','Suffer score',r=>r.sufferScore,r=>fmt('sufferScore',r.sufferScore)]
  ]:[['rank','#',r=>r.rank,r=>r.rank],['routeName',t('Rit','Ride'),r=>r.routeName,rideLink],['day',t('Datum','Date'),r=>r.day,r=>r.day],
   ['value',labels.get(metric),r=>r.value,r=>fmt(metric,r.value)]];
  const col=cols.find(c=>c[0]===sort.key)||cols[0],ordered=sortRecordRows(ranked.rows,col[2],sort.direction,language);
  const size=kind==='top10'?10:25,pages=Math.ceil(ordered.length/size);page=Math.max(0,Math.min(page,pages-1));
  const wrap=el('div','aw-table-wrap'),tb=el('table','aw-table'),head=el('thead'),hr=el('tr'),body=el('tbody');
  const changeSort=(k,mobile=false)=>{
   sort=nextRecordSort(sort,k,['routeName','rank'].includes(k)?'ascending':'descending');page=0;render();
   result.querySelector(mobile?'.aw-mobile-sort-select':'[data-sort-key="'+k+'"]')?.focus();
  };
  for(const [key,label] of cols)hr.append(sortableHeading({label,key,sort,sortLabel:t('Sorteer op','Sort by'),onSort:changeSort}));
  head.append(hr);tb.append(head);
  for(const row of ordered.slice(page*size,(page+1)*size)){
   const tr=el('tr');for(const [,label,,value] of cols){const td=el('td');td.dataset.label=label;const v=value(row);if(v instanceof Node)td.append(v);else td.textContent=String(v??'—');tr.append(td);}body.append(tr);
  }
  tb.append(body);wrap.append(mobileSortControls({columns:cols.map(([key,label])=>[key,label]),sort,onSort:changeSort,sortLabel:t('Sorteer op','Sort by'),ascendingLabel:t('Oplopend','Ascending'),descendingLabel:t('Aflopend','Descending')}),tb);result.append(wrap);
  if(pages>1){const nav=el('div','aw-pagination'),prev=btn(t('Vorige','Previous'),()=>{page--;render();}),next=btn(t('Volgende','Next'),()=>{page++;render();});prev.disabled=page===0;next.disabled=page===pages-1;nav.append(prev,el('span','',page+1+'/'+pages),next);result.append(nav);}
 };
 if(kind==='top10'){
  const pick=selector([...labels],metric);pick.onchange=()=>{metric=pick.value;reset();if(metric==='sufferScore')void summaryEnricher?.start();render();};controls.append(field(t('Meting','Metric'),pick));
 }else if(kind==='max'){
  const pick=selector(MAX_PRESETS.map(([k,m,y,v,nl,en])=>[k,t(nl,en)]),preset[0]),input=el('input','aw-list-select');input.type='number';input.min='0';input.step='any';
  const unit=el('span','aw-muted'),scale=k=>k==='distanceMeters'?1000:k==='movingSeconds'?3600:1;
  const update=()=>{input.value=String(minimum/scale(metric));unit.textContent=scale(metric)===1000?'km':scale(metric)===3600?'h':metric==='ascentMeters'?'m':metric==='workKj'?'kJ':metric==='wattsPerKg'?'W/kg':t('punten','points');};
  metric=preset[1];type=preset[2];update();
  pick.onchange=()=>{preset=MAX_PRESETS.find(p=>p[0]===pick.value);[,metric,type,minimum]=preset;reset();update();if(metric==='sufferScore')void summaryEnricher?.start();render();};
  input.onchange=()=>{const v=Number(input.value);if(input.value===''||!finite(v)||v<0){update();return;}minimum=v*scale(metric);reset();render();};
  controls.append(field(t('Categorie','Category'),pick),field(t('Minimum','Minimum'),input),unit);
 }else if(kind!=='speedy')throw RangeError('Unknown list');
 const unsubscribe=summaryEnricher?.subscribe(()=>render());
 if(kind==='speedy'&&rows.some(r=>r.type==='outdoor'&&!finite(r.sufferScore)&&['strava-api','strava-export'].includes(r.source)))void summaryEnricher?.start();
 render();
 if(kind==='speedy'){
  box.append(el('p','aw-muted',t('Suffer score verschijnt wanneer Strava deze voor de rit levert. Ontbrekende waarden blijven leeg.','Suffer score appears when Strava supplies it for the ride. Missing values remain empty.')));
 }
 if(kind!=='max'&&typeof navigate==='function'){
  const go=btn(t('Open gemeten beste prestaties','Open recorded best efforts'),()=>navigate('efforts'));
  box.append(el('p','aw-muted',t('Deelafstanden en vermogensintervallen staan bij Gemeten beste prestaties.','Distance and power intervals are under Recorded best efforts.')),go);
 }
 return ()=>unsubscribe?.();
}
