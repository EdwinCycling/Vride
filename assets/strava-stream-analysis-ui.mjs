import {stravaAnalysisCandidate,STRAVA_ANALYSIS_BATCH_LIMIT,STRAVA_POWER_DURATIONS} from './strava-stream-analysis.mjs?v=2';
const el=(tag,cls='',value='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=='')n.textContent=value;return n;};
const btn=(value,fn)=>{const b=el('button','aw-button aw-secondary',value);b.type='button';b.onclick=fn;return b;};
export function mountStravaAnalysisPage({host,manager,owner,rows,alive,locale='nl',openRide,available}){
 const nl=locale.startsWith('nl'),tr=(a,b)=>nl?a:b,fmt=n=>new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(n);
 const candidates=rows.filter(stravaAnalysisCandidate),box=el('section','aw-panel aw-geo-panel');
 box.append(el('h3','',tr('Uitgebreide Strava-analyse','Extended Strava analysis')),
  el('p','aw-muted',tr('Haal meetreeksen van je eigen Strava-ritten op voor vermogensrecords, afstandsrecords en klimdetectie. Resultaten blijven in deze sessie.','Fetch your own Strava ride streams for power records, distance records and climb detection. Results stay in this session.')));
 const consent=el('input');consent.type='checkbox';const label=el('label','aw-geo-consent');
 label.append(consent,el('span','',tr('Ik geef toestemming om Strava-meetreeksen voor deze selectie op te halen.','I consent to fetching Strava streams for this selection.')));
 const status=el('p','aw-muted');status.setAttribute('role','status');
 const results=el('div','aw-geo-results'),metric=el('select');metric.setAttribute('aria-label',tr('Rangschikking','Ranking'));
 const choices=[...STRAVA_POWER_DURATIONS.map(s=>['power'+s,tr('Beste ','Best ')+(s<60?s+' s':s/60+' min')+tr(' vermogen',' power')]),
  ...[1000,10000,30000].map(m=>['distance'+m,tr('Snelste ','Fastest ')+fmt(m/1000)+' km']),
  ['climb',tr('Grootste gemeten klim','Largest measured climb')],['climbGrade',tr('Steilste gemeten klim','Steepest measured climb')],
  ['climbPower',tr('Hoogste klimvermogen','Highest climb power')],['climbHeart',tr('Hoogste klimhartslag','Highest climb heart rate')]];
 for(const [key,value] of choices){const o=el('option','',value);o.value=key;metric.append(o);}
 let disposed=false,page=1;const valid=()=>!disposed&&alive();
 const run=btn(tr('Haal volgende reeks op','Fetch next batch'),()=>{if(valid()&&consent.checked)void manager.start({owner,rows:candidates,confirmed:true}).catch(()=>{});});
 const stop=btn(tr('Stop','Stop'),()=>manager.stop());
 const clear=btn(tr('Wis sessieresultaten','Clear session results'),()=>{if(valid())manager.clear(owner);});
 const controls=el('div','aw-geo-controls');controls.append(run,stop,clear);
 box.append(label,el('p','aw-muted',tr('Maximaal ','Up to ')+STRAVA_ANALYSIS_BATCH_LIMIT+tr(' ritten per reeks. Strava-limieten worden gerespecteerd. GPS wordt niet opgevraagd of opgeslagen.',' rides per batch. Strava limits are respected. GPS is not requested or stored.')),controls,status,metric,results);host.append(box);
 function draw(){
  if(!valid())return;const all=manager.getResults(owner),ids=new Set(candidates.map(r=>r.id)),scoped=all.filter(r=>ids.has(r.id));
  results.replaceChildren(el('p','aw-muted',fmt(scoped.length)+' / '+fmt(candidates.length)+' '+tr('ritten verwerkt','rides processed')));
  const climbKey={climb:'gain',climbGrade:'grade',climbPower:'averagePower',climbHeart:'averageHeartRate'}[metric.value];
  const bestClimb=r=>climbKey?r.climbs?.filter(c=>Number.isFinite(c[climbKey])).sort((a,b)=>b[climbKey]-a[climbKey])[0]:null;
  const value=r=>metric.value.startsWith('power')?r.power?.find(p=>p.durationSeconds===+metric.value.slice(5))?.watts:
   metric.value.startsWith('distance')?r.distance?.find(d=>d.distanceMeters===+metric.value.slice(8))?.seconds:bestClimb(r)?.[climbKey];
  const descending=!metric.value.startsWith('distance'),ranked=scoped.filter(r=>Number.isFinite(value(r))).sort((a,b)=>(descending?value(b)-value(a):value(a)-value(b))||a.id.localeCompare(b.id));
  if(!ranked.length)results.append(el('p','aw-empty',tr('Geen beschikbare metingen voor deze rangschikking.','No measurements available for this ranking.')));
  const pages=Math.max(1,Math.ceil(ranked.length/20));page=Math.min(page,pages);
  for(const r of ranked.slice((page-1)*20,page*20)){
   const line=el('div','aw-geo-row');const name=btn(r.routeName||r.id,()=>openRide(r.id));
   const v=value(r),unit=metric.value.startsWith('power')?' W':metric.value.startsWith('distance')?' s':
    metric.value==='climbGrade'?'%':metric.value==='climbPower'?' W':metric.value==='climbHeart'?' bpm':' m';
   const valueBox=el('div');valueBox.append(el('strong','',r.day+' · '+fmt(v)+unit));
   const c=bestClimb(r);if(c){const parts=[fmt(c.distance/1000)+' km',fmt(c.gain)+' m',fmt(c.grade)+'%'];
    if(Number.isFinite(c.averagePower))parts.push(fmt(c.averagePower)+' W');
    if(Number.isFinite(c.averageHeartRate))parts.push(fmt(c.averageHeartRate)+' bpm');
    if(Number.isFinite(c.averageSpeedKmh))parts.push(fmt(c.averageSpeedKmh)+' km/h');
    valueBox.append(el('small','aw-muted',parts.join(' · ')));}
   line.append(name,valueBox);results.append(line);
  }
  if(pages>1){const bar=el('div','aw-pagination'),prev=btn('‹ '+tr('Vorige','Previous'),()=>{page--;draw();}),next=btn(tr('Volgende','Next')+' ›',()=>{page++;draw();});
   prev.disabled=page<=1;next.disabled=page>=pages;bar.append(prev,el('span','',page+' / '+pages),next);results.append(bar);}
  const missing=scoped.filter(r=>r.unavailable).length;if(missing)results.append(el('p','aw-muted',fmt(missing)+' '+tr('ritten zonder bruikbare meetreeksen','rides without usable streams')));
 }
 function update(s){
  if(!valid())return;const busy=s.phase==='running',remaining=candidates.some(r=>!manager.getResults(owner).some(x=>x.id===r.id));
  run.disabled=!available||!consent.checked||busy||!remaining||(s.phase==='rate-limit'&&Date.now()<s.retryAt);
  stop.disabled=!busy;clear.disabled=busy||!manager.getResults(owner).length;
  status.textContent= !available?tr('Strava is niet verbonden voor dit account.','Strava is not connected for this account.'):
   busy?fmt(s.done||0)+' / '+fmt(s.total||0)+' '+tr('in deze reeks','in this batch'):
   s.phase==='rate-limit'?tr('Strava-limiet bereikt. Probeer opnieuw na ','Strava limit reached. Try again after ')+new Date(s.retryAt).toLocaleString(locale):
   s.phase==='authorization'?tr('Controleer de Strava-verbinding en toestemming.','Check Strava connection and permissions.'):
   s.phase==='error'?tr('Ophalen onderbroken. Probeer opnieuw.','Fetch interrupted. Try again.'):
   s.phase==='stopped'?tr('Gestopt. Verwerkte resultaten blijven in deze sessie.','Stopped. Completed results remain in this session.'):
   s.phase==='batch-complete'||s.phase==='complete'?tr('Reeks afgerond.','Batch finished.'):tr('Klaar voor een nieuwe reeks.','Ready for a new batch.');
  draw();
 }
 consent.onchange=()=>update(manager.state);metric.onchange=()=>{page=1;draw();};
 const unsubscribe=manager.subscribe(update);
 // Enable retry when a rate-limit window expires while this page is open.
 const timer=setInterval(()=>{if(manager.state.phase==='rate-limit')update(manager.state);},15000);
 return ()=>{disposed=true;clearInterval(timer);unsubscribe();};
}
