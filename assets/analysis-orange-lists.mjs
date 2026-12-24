import {skcOverview} from './analysis-skc-model.mjs';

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
const table=(heads,rows)=>{const wrap=el('div','aw-table-wrap'),tb=el('table','aw-table'),h=el('thead'),hr=el('tr'),body=el('tbody');hr.append(...heads.map(s=>el('th','',s)));h.append(hr);tb.append(h);for(const cells of rows){const tr=el('tr');cells.forEach((v,i)=>{const td=el('td');td.dataset.label=heads[i];if(v instanceof Node)td.append(v);else td.textContent=String(v??'—');tr.append(td);});body.append(tr);}tb.append(body);wrap.append(tb);return wrap;};

/** The page uses the shared workspace selection and opens the existing ride detail. */
export function mountOrangeList({kind,host,rows,language='en',panel,format,openRide,readRide,eligibleIds=[],getOwner=()=>null}){
 const t=(nl,en)=>language.startsWith('nl')?nl:en,n=(v,d=0)=>finite(v)?new Intl.NumberFormat(language,{maximumFractionDigits:d}).format(v):'—';
 const labels=new Map(TOP_LISTS.map(([k,n,e])=>[k,t(n,e)]));
 const fmt=(key,v)=>!finite(v)?'—':key==='averageCadence'?`${n(v)} rpm`:key==='wattsPerKg'?`${n(v,2)} W/kg`:
  ['sufferScore','prCount','kudosCount'].includes(key)?n(v):key==='maxElevationMeters'?`${n(v)} m`:
  key==='maximumSpeedKmh'?`${n(v,1)} km/h`:key==='maximumPower'?`${n(v)} W`:format(key,v);
 const rideLink=r=>{const b=el('button','aw-ride-link',r.routeName||t('Rit','Ride'));b.type='button';b.onclick=()=>openRide(r.id);return b;};
 const title=kind==='top10'?'Top 10':kind==='speedy'?'Speedy 100':'Max';
 const box=panel(title,kind==='top10'?t('Ranglijsten van gemeten ritwaarden binnen de gedeelde filters.','Rankings of recorded ride values within the shared filters.'):
  kind==='speedy'?t('De 100 buitenritten met de hoogste gemeten gemiddelde snelheid.','The 100 outdoor rides with the highest recorded average speed.'):
  t('Alle ritten die een instelbare grens halen, per categorie uit OrangeStats.','All rides meeting an adjustable OrangeStats category threshold.'));
 host.append(box);
 const controls=el('div','aw-list-controls'),result=el('div');box.append(controls,result);
 let metric='distanceMeters',preset=MAX_PRESETS[0],minimum=preset[3],type='outdoor',page=0;
 const scope=selector([['all',t('Alle rittypen','All ride types')],['outdoor',t('Buiten','Outdoor')],['indoor',t('Indoor','Indoor')],['vride','vRide']],type);
 const render=()=>{
  result.replaceChildren();
  const types=type==='all'?TYPES:type==='indoor'?['indoor','vride']:[type];
  const ranked=kind==='speedy'?speedy100(rows):orangeRank(rows,metric,{types,limit:kind==='top10'?10:Math.max(1,rows.length),minimum:kind==='max'?minimum:null});
  result.append(el('p','aw-muted',`${n(ranked.measured)}/${n(ranked.scope)} ${t('ritten met deze meting','rides with this measurement')} · ${n(ranked.matched)} ${t('passend','matching')}`));
  if(!ranked.rows.length){result.append(el('p','aw-empty',t('Geen gemeten waarden binnen deze selectie.','No recorded values in this selection.')));return;}
  const size=kind==='top10'?10:25,pages=Math.ceil(ranked.rows.length/size);page=Math.min(page,pages-1);
  const shown=ranked.rows.slice(page*size,(page+1)*size);
  const heads=kind==='speedy'?['#',t('Rit','Ride'),t('Datum','Date'),t('Gem. snelheid','Avg. speed'),t('Afstand','Distance'),t('Snelheid × afstand','Speed × distance'),t('Hartslag','Heart rate'),t('Suffer score','Suffer score')]:
   ['#',t('Rit','Ride'),t('Datum','Date'),labels.get(metric)];
  result.append(table(heads,shown.map(r=>kind==='speedy'?[r.rank,rideLink(r),r.day,fmt('averageSpeedKmh',r.value),fmt('distanceMeters',r.distanceMeters),n(r.speedDistance,1),fmt('averageHeartRate',r.averageHeartRate),fmt('sufferScore',r.sufferScore)]:
   [r.rank,rideLink(r),r.day,fmt(metric,r.value)])));
  if(pages>1){const nav=el('div','aw-pagination'),prev=btn(t('Vorige','Previous'),()=>{page--;render();}),next=btn(t('Volgende','Next'),()=>{page++;render();});prev.disabled=page===0;next.disabled=page===pages-1;nav.append(prev,el('span','',`${page+1}/${pages}`),next);result.append(nav);}
 };
 if(kind==='top10'){
  const pick=selector([...labels],metric);pick.onchange=()=>{metric=pick.value;page=0;render();};scope.value='all';type='all';scope.onchange=()=>{type=scope.value;page=0;render();};
  controls.append(field(t('Meting','Metric'),pick),field(t('Rittype','Ride type'),scope));
 }else if(kind==='max'){
  const pick=selector(MAX_PRESETS.map(([k,m,y,v,nl,en])=>[k,t(nl,en)]),preset[0]),input=el('input','aw-list-select');input.type='number';input.min='0';input.step='any';
  const scale=k=>k==='distanceMeters'?1000:k==='movingSeconds'?3600:1,update=()=>{input.value=String(minimum/scale(metric));unit.textContent=scale(metric)===1000?'km':scale(metric)===3600?'h':metric==='ascentMeters'?'m':metric==='workKj'?'kJ':metric==='wattsPerKg'?'W/kg':t('punten','points');};
  const unit=el('span','aw-muted');metric=preset[1];type=preset[2];update();
  pick.onchange=()=>{preset=MAX_PRESETS.find(p=>p[0]===pick.value);[,metric,type,minimum]=preset;page=0;update();render();};
  input.onchange=()=>{const v=Number(input.value);if(input.value===''||!finite(v)||v<0){update();return;}minimum=v*scale(metric);page=0;render();};
  controls.append(field(t('Categorie','Category'),pick),field(t('Minimum','Minimum'),input),unit);
 }else if(kind!=='speedy')throw RangeError('Unknown list');
 render();
 if(kind==='speedy')box.append(el('p','aw-muted',t('Weerwaarden staan op Ritweer & plaatsen wanneer voor de rit een geschikte meting of toegestane schatting beschikbaar is. De rangschikking gebruikt de gemeten snelheid.','Weather values are available in Ride weather & places when a suitable observation or permitted estimate exists. Ranking uses recorded speed.')));
 // Original sample intervals are optional and explicitly requested. Summaries cannot supply them.
 if(kind!=='max'&&typeof readRide==='function'){
  const extra=panel(t('Gemeten deelafstanden','Recorded distance efforts'),t('Top 1 km, 1 mile, 10 km, 10 mile en 30 km uit aaneengesloten originele meetpunten.','Top 1 km, 1 mile, 10 km, 10 mile and 30 km from continuous original samples.'));
  const output=el('div'),action=btn(t('Bereken deelafstanden','Calculate distance efforts'),async()=>{
   const uid=getOwner();if(!uid)return;action.disabled=true;output.replaceChildren();let checked=0,failed=0;const efforts=[];
   const allowed=new Set(rows.filter(r=>kind!=='speedy'||r.type==='outdoor'&&speedyIds.has(r.id)).map(r=>r.id));
   const ids=eligibleIds.filter(r=>allowed.has(r.id));
   for(const r of ids){if(!extra.isConnected||uid!==getOwner())return;try{const ride=await readRide(r.id,uid);const {recordedRideEfforts}=await import('./analysis-advanced-model.mjs?v=3');for(const e of recordedRideEfforts(ride).distance.efforts)if(e.best)efforts.push({id:r.id,routeName:r.routeName,day:r.day,...e.best});checked++;}catch{failed++;}output.textContent=`${checked+failed}/${ids.length}`;}
   if(!extra.isConnected||uid!==getOwner())return;output.replaceChildren(el('p','aw-muted',`${checked} ${t('ritten gelezen','rides read')} · ${failed} ${t('onbeschikbaar','unavailable')}`));
   for(const distance of [1000,1609.344,10000,16093.44,30000]){const list=efforts.filter(e=>e.distanceMeters===distance).sort((a,b)=>a.timeSeconds-b.timeSeconds).slice(0,10);output.append(el('h3','',distance===1609.344?'1 mi':distance===16093.44?'10 mi':`${n(distance/1000)} km`));if(!list.length){output.append(el('p','aw-empty',t('Geen gemeten interval.','No recorded interval.')));continue;}output.append(table(['#',t('Rit','Ride'),t('Tijd (s)','Time (s)'),t('Snelheid','Speed')],list.map((r,i)=>[i+1,rideLink(r),n(r.timeSeconds,1),fmt('averageSpeedKmh',r.averageSpeedKmh)])));}
   action.disabled=false;
  });
  const speedyIds=new Set(kind==='speedy'?speedy100(rows).rows.map(r=>r.id):rows.map(r=>r.id));
  const count=eligibleIds.filter(r=>speedyIds.has(r.id)).length;extra.append(el('p','aw-muted',`${n(count)} ${t('ritten met beschikbare detailreeksen binnen de gedeelde filters','rides with available detail series within shared filters')}`));action.disabled=!count;extra.append(action,output);host.append(extra);
 }
 return box;
}
