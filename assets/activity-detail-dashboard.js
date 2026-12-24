import { bestRecordedDistance, bestRecordedPower } from './analytics-efforts.mjs?v=1';
import { recordedClimbs } from './analysis-recorded-climbs.mjs?v=2';
import { scoreSkc } from './analytics-summary.mjs';

export const detailMetrics = [
  ['power','Power','W','#d84930'], ['speed','Speed','km/h','#32794c'],
  ['heartRate','Heart rate','bpm','#b34579'], ['cadence','Cadence','rpm','#7956b0'],
  ['elevation','Elevation','m','#277dae'], ['grade','Gradient','%','#aa651b']
];
export const detailNumber = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const seconds = s => `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
const colors=['#7c909c','#4276a4','#458659','#b3831b','#cf7135','#c74939','#8b51a2'];
const esc = s => String(s).replace(/[&<>"']/g, x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
// Display-only trailing slope from recorded elevation and distance. Never
// interpolate across missing points, distance resets or recording gaps.
export function withStravaDisplayGrade(samples){
 if(!Array.isArray(samples))return [];
 let run=[],left=0,previous=null;
 return samples.map(p=>{
  const valid=Number.isFinite(p?.elapsed)&&Number.isFinite(p.distanceMeters)&&p.distanceMeters>=0&&Number.isFinite(p.elevation);
  if(!valid){run=[];left=0;previous=null;return p;}
  const dt=previous?p.elapsed-previous.elapsed:0,dx=previous?p.distanceMeters-previous.distanceMeters:0;
  if(previous&&(dt<=0||dt>15||dx<0||dx>dt*55||(p.segment??null)!==(previous.segment??null))){run=[];left=0;}
  run.push(p);previous=p;
  while(left+1<run.length&&run[left+1].distanceMeters<=p.distanceMeters-30)left++;
  const span=p.distanceMeters-run[left].distanceMeters;
  if(Number.isFinite(p.grade)||span<30)return p;
  const grade=100*(p.elevation-run[left].elevation)/span;
  return {...p,grade:Math.abs(grade)<=50?grade:null};
 });
}
export function summarizeDetail(samples, thresholds = [], heartThresholds = []) {
  const rows=(Array.isArray(samples)?samples:[]).filter(s=>detailNumber(s?.elapsed)>=0 && detailNumber(s?.elapsed)!==null)
    .map(s=>({...s,elapsed:Number(s.elapsed)})).sort((a,b)=>a.elapsed-b.elapsed);
  const powerZones=Array(thresholds.length+1).fill(0), hrZones=Array(heartThresholds.length+1).fill(0), bins=new Map(), buckets=new Map();
  let recorded=0, hrRecorded=0, climbing=0, descending=0, gradeRecorded=0;
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1], b=rows[i], dt=b.elapsed-a.elapsed;
    if(!(dt>0&&dt<=15)||(a.segment??null)!==(b.segment??null))continue;
    const w=detailNumber(a.power), hr=detailNumber(a.heartRate), grade=detailNumber(a.grade), distance=detailNumber(a.distanceMeters);
    if(w!==null&&w>=0){
      recorded+=dt;
      powerZones[thresholds.filter(limit=>w>=limit).length]+=dt;
      const bin=Math.floor(w/25)*25; bins.set(bin,(bins.get(bin)||0)+dt);
    }
    if(hr!==null&&hr>0){hrRecorded+=dt;hrZones[heartThresholds.filter(limit=>hr>=limit).length]+=dt;}
    if(grade!==null){gradeRecorded+=dt;if(grade>1)climbing+=dt;else if(grade< -1)descending+=dt;}
    if(distance===null||distance<0)continue;
    const next=detailNumber(b.distanceMeters);
    const span=next!==null&&next>distance&&next-distance<=250?next-distance:0;
    for(let start=distance, once=true;once||start<distance+span;once=false){
      const km=Math.floor(start/1000), end=span?Math.min(distance+span,(km+1)*1000):start;
      const used=span?dt*(end-start)/span:dt;
      const row=buckets.get(km)||{km:km+1,time:0,distance:0,work:0,powerTime:0,climb:0};
      row.time+=used;row.distance+=end-start;
      if(w!==null&&w>=0){row.work+=w*used;row.powerTime+=used;}
      const alt=detailNumber(a.elevation), nextAlt=detailNumber(b.elevation);
      if(alt!==null&&nextAlt!==null&&nextAlt>alt&&span)row.climb+=(nextAlt-alt)*(end-start)/span;
      buckets.set(km,row);
      if(!span)break;
      start=end;
    }
  }
  return {rows,powerZones,hrZones,recorded,hrRecorded,bins:[...bins].sort((a,b)=>a[0]-b[0]),splits:[...buckets.values()].sort((a,b)=>a.km-b.km),climbing,descending,gradeRecorded};
}
const exportMetricKeys = new Set(['averagePower','maximumPower','averageSpeedKmh','maximumSpeedKmh','averageCadence','maximumCadence','averageHeartRate','maximumHeartRate','weightedAveragePower']);
// A user-supplied Strava bulk export can contain genuine summary metrics but no samples.
export function recordedOverviewMetric(activity,key){
  if(!['strava-export','strava-api'].includes(activity?.source)||!exportMetricKeys.has(key))return null;
  const n=activity.summaryMetrics?.[key];
  return typeof n==='number'&&Number.isFinite(n)&&n>=0&&(!key.endsWith('HeartRate')||n>0)?n:null;
}
// Use only the metrics actually captured in this ride. Keep zero power/cadence,
// but a zero heart-rate sample represents no active sensor reading.
export function summarizeRideOverview(activity = {}) {
  const valid=(value,positive=false)=>{
    const n=typeof value==='boolean'||(typeof value==='string'&&!value.trim())?null:detailNumber(value);return n!==null&&n>=0&&(!positive||n>0)?n:null;
  };
  const rows=Array.isArray(activity.samples)?activity.samples:[];
  const values=(key,positive=false)=>rows.map(r=>valid(r?.[key],positive)).filter(n=>n!==null);
  const avg=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
  const max=xs=>xs.length?xs.reduce((a,b)=>Math.max(a,b)):null;
  const watts=values('power'),hr=values('heartRate',true),cadence=values('cadence');
  const limits=xs=>Array.isArray(xs)&&xs.length>0&&xs.every((v,i)=>Number.isFinite(v)&&v>0&&(!i||v>xs[i-1]))?xs:null;
  const power=limits(activity.analysisThresholds?.power),heart=limits(activity.analysisThresholds?.heartRate);
  const zones=summarizeDetail(rows,power||[],heart||[]);
  const dominant=(kind,values,total)=>{
    const best=Math.max(...values);
    return total>0&&best>0?{kind,zones:values.flatMap((v,i)=>Math.abs(v-best)<1e-6?[i+1]:[]),percentage:Math.round(best/total*100)}:null;
  };
  let intensity=power?dominant('power',zones.powerZones,zones.recorded):null;
  if(!intensity&&heart)intensity=dominant('heartRate',zones.hrZones,zones.hrRecorded);
  const metres=valid(activity.distanceMeters);
  return {distanceKm:metres===null?null:metres/1000,durationSeconds:valid(activity.durationSeconds),ascentMeters:valid(activity.ascentMeters),
    calories:valid(activity.calories),workKj:valid(activity.workKj),averagePower:recordedOverviewMetric(activity,'averagePower')??avg(watts),maximumPower:recordedOverviewMetric(activity,'maximumPower')??max(watts),
    averageHeartRate:recordedOverviewMetric(activity,'averageHeartRate')??avg(hr),averageCadence:recordedOverviewMetric(activity,'averageCadence')??avg(cadence),intensity};
}
const summaryTime=n=>{const whole=Math.floor(n);return `${Math.floor(whole/3600)}:${String(Math.floor(whole/60)%60).padStart(2,'0')}:${String(whole%60).padStart(2,'0')}`;};
export function renderRideSummary(activity, {t,format}){
  const d=summarizeRideOverview(activity),missing=t('Not recorded');
  const v=(n,unit,digits=0,prefix='')=>n===null?missing:prefix+format(n,unit,digits);
  const group=(title,rows)=>`<section class="ride-summary-group"><h4>${esc(t(title))}</h4><dl>${rows.map(([key,value])=>`<div><dt>${esc(t(key))}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl></section>`;
  const totals=group('Ride totals',[['Distance',v(d.distanceKm,'km',2)],['Duration',d.durationSeconds===null?missing:summaryTime(d.durationSeconds)],['Elevation gain',v(d.ascentMeters,'m')],['Estimated calories',v(d.calories,'kcal',0,'~')]]);
  const effort=group('Recorded effort',[['Average power',v(d.averagePower,'W')],['Maximum power',v(d.maximumPower,'W')],['Average heart rate',v(d.averageHeartRate,'bpm')],['Average cadence',v(d.averageCadence,'rpm')],['Work',v(d.workKj,'kJ',1)]]);
  const intensity=d.intensity? t(d.intensity.kind==='power'?'Most recorded power time: {zones} ({percentage}% of recorded time)':'Most recorded heart-rate time: {zones} ({percentage}% of recorded time)',{zones:d.intensity.zones.map(z=>`Z${z}`).join(' / '),percentage:d.intensity.percentage}):t('Intensity cannot be determined from the recorded zones.');
  const imported=['strava-api','strava-export'].includes(activity.source)?`<p>${esc(t(activity.stravaLiveDetails?'Strava measurements are loaded for this view only. Stream resolution may differ from the original recording.':activity.stravaOriginalDetails?'Imported Strava activity: original recorded details attached. CSV summary metrics retained where available.':activity.source==='strava-api'?'Strava activity: summary data only.':'Imported Strava activity: summary data only.'))}</p>`:'';
  return `<article class="ride-summary"><h3>${esc(t('Ride summary'))}</h3>${imported}<div class="ride-summary-groups">${totals}${effort}</div><p class="ride-summary-intensity"><strong>${esc(t('Intensity'))}:</strong> ${esc(intensity)}</p></article>`;
}
function panel(title,body){return `<article class="detail-card"><h4>${esc(title)}</h4>${body}</article>`;}
function skcPanel(activity,t){
  const score=scoreSkc({type:activity.rideType,movingSeconds:activity.movingSeconds,elapsedSeconds:activity.elapsedSeconds});
  if(activity.rideType!=='outdoor')return '';
  const n=v=>new Intl.NumberFormat(globalThis.document?.documentElement?.lang||'en',{maximumFractionDigits:1}).format(v);
  const body=score.eligible?`<p>Stevie <strong>${n(score.steviePoints)}</strong> · On Par <strong>${n(score.onParPoints)}</strong> · ${esc(t('Stop ratio'))} <strong>${n(score.pauseRatioPercent)}%</strong></p><p class="detail-muted">${esc(t('Based on elapsed and moving time. This does not establish a café visit.'))}</p>`:`<p class="detail-muted">${esc(t('Missing or invalid times receive no score.'))}</p>`;
  return panel('SKC',body);
}
function bars(rows,t, empty, denom=0){
  if(!rows.some(r=>r[1]>0))return `<p class="detail-muted">${esc(t(empty))}</p>`;
  const max=denom||Math.max(1,...rows.map(r=>r[1]));
  return `<ul class="detail-bars">${rows.map(([name,value,color,label])=>`<li><span>${esc(name)}</span><meter min="0" max="${max}" value="${value}" style="--bar:${color}">${value}</meter><strong>${esc(label)}</strong></li>`).join('')}</ul>`;
}
function line(rows,key,color,unit,end,t){
  const values=rows.map(s=>detailNumber(s[key])).filter(x=>x!==null && (key!=='heartRate'||x>0));
  if(values.length<2)return `<p class="detail-muted">${esc(t('Not enough recorded samples for this metric'))}</p>`;
  const min=Math.min(...values),max=Math.max(...values),span=Math.max(1,max-min),mid=(min+max)/2;
  const x = n=>55+Math.min(1,n/Math.max(1,end))*525, y=n=>12+(max-n)/span*84;
  let prior=null,priorSegment=null; const path=[];
  for(const s of rows){
    const value=detailNumber(s[key]);
    if(value===null||(key==='heartRate'&&value<=0)){prior=null;priorSegment=null;continue;}
    path.push(`${prior!==null && s.elapsed-prior<=15 && (s.segment??null)===priorSegment?'L':'M'}${x(s.elapsed).toFixed(2)},${y(value).toFixed(2)}`);
    prior=s.elapsed;priorSegment=s.segment??null;
  }
  return `<div class="detail-trace"><svg viewBox="0 0 595 122" preserveAspectRatio="none" role="img" aria-label="${esc(unit)}"><path class="detail-gridlines" d="M55,12H580 M55,54H580 M55,96H580"/><text x="0" y="16">${esc(max.toFixed(1))}</text><text x="0" y="58">${esc(mid.toFixed(1))}</text><text x="0" y="100">${esc(min.toFixed(1))}</text><text x="55" y="116">0:00</text><text x="580" y="116" text-anchor="end">${seconds(end)}</text><path d="${path.join(' ')}" fill="none" stroke="${color}" stroke-width="2.1" vector-effect="non-scaling-stroke"/><line data-detail-cursor x1="55" x2="55" y1="8" y2="100" stroke="#1b2b29" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/></svg></div>`;
}
export function renderRideDetail(root, activity, { t, thresholds=[], heartThresholds=[], referenceLabel='', onLoadStrava=null }){
  const strava=['strava-api','strava-export'].includes(activity.source);
  const deriveGrade=strava&&Array.isArray(activity.samples)&&!activity.samples.some(p=>Number.isFinite(p?.grade));
  const d=summarizeDetail(deriveGrade?withStravaDisplayGrade(activity.samples):activity.samples,thresholds,heartThresholds);
  if(d.rows.length<2){
    root.innerHTML=panel(t('Detailed analysis'),`<p class="detail-muted">${esc(t('This ride has summary data only. Recorded time-series are needed for profiles, zones, splits and interval records.'))}</p>${onLoadStrava?`<button type="button" class="detail-load" data-load-strava>${esc(t('Load Strava measurements'))}</button><p class="detail-muted" data-load-status role="status">${esc(t('Loads measurements for this ride from your connected Strava account for this view only.'))}</p>`:''}${strava?`<p class="detail-muted">${esc(t('For a Strava ride, add its matching original GPX, TCX or FIT file using the button below the overview.'))}</p>`:''}`)+skcPanel(activity,t);
    const button=root.querySelector('[data-load-strava]'),status=root.querySelector('[data-load-status]');
    if(button&&status)button.onclick=async()=>{button.disabled=true;status.textContent=t('Loading Strava measurements…');try{await onLoadStrava();}catch(error){if(!button.isConnected)return;button.disabled=false;status.textContent=t(error?.status===429?'Strava rate limit reached. Try again later.':error?.status===403||error?.status===401?'Enable Strava ride sync and reconnect if needed.':error?.status===404||error?.status===503?'Strava service is unavailable here. Check the connection or use the Netlify functions.':'Strava measurements could not be loaded or did not match this ride.');}};
    return;
  }
  const end=Math.max(d.rows.at(-1).elapsed,detailNumber(activity.durationSeconds)||0);
  const efforts=bestRecordedPower(activity.samples,[5,15,30,60,120,300,600,1200,1800,3600]).efforts.map(e=>e.best).filter(Boolean);
  const effortButtons=efforts.length?`<div class="detail-efforts">${efforts.map(e=>`<button type="button" data-effort="${e.startSeconds}"><small>${seconds(e.durationSeconds)}</small><strong>${Math.round(e.averageWatts)} W</strong><small>${seconds(e.startSeconds)} – ${seconds(e.endSeconds)}</small></button>`).join('')}</div>`:'';
  const distanceEfforts=bestRecordedDistance(activity.samples).efforts.map(e=>e.best).filter(Boolean);
  const number=(n,digits=1)=>new Intl.NumberFormat(globalThis.document?.documentElement?.lang||'en',{maximumFractionDigits:digits}).format(n);
  const distanceButtons=distanceEfforts.length?`<div class="detail-efforts">${distanceEfforts.map(e=>`<button type="button" data-effort="${e.startSeconds}"><small>${number(e.distanceMeters/1000,3)} km</small><strong>${seconds(e.timeSeconds)}</strong><small>${number(e.averageSpeedKmh)} km/h</small></button>`).join('')}</div>`:`<p class="detail-muted">${esc(t('No complete recorded distance intervals'))}</p>`;
  let climbs=[];try{climbs=recordedClimbs(activity);}catch{}
  const climbButtons=climbs.length?`<div class="detail-efforts">${climbs.slice(0,20).map(c=>`<button type="button" data-effort="${c.start}"><strong>${number(c.gain,0)} m · ${number(c.grade)}%</strong><small>${number(c.distance/1000,2)} km</small><small>${seconds(c.start)} – ${seconds(c.end)}</small></button>`).join('')}</div>`:`<p class="detail-muted">${esc(t('No qualifying recorded climbs'))}</p>`;
  const timeline=detailMetrics.map(([key,label,unit,color])=>panel(`${t(label)} · ${unit}`,line(d.rows,key,color,unit,end,t))).join('');
  const zoneRows=(values, limits, total, unit)=>values.map((n,i)=>{
    const hi=limits[i],lo=limits[i-1];
    const range=lo==null?`< ${Math.round(hi)}`:hi==null?`≥ ${Math.round(lo)}`:`${Math.round(lo)}–${Math.round(hi)}`;
    return [`Z${i+1} · ${range} ${unit}`,n,colors[i%colors.length],`${seconds(n)} · ${total?Math.round(n/total*100):0}%`];
  });
  const statTable=d.splits.length?`<div class="detail-table"><table><thead><tr><th>km</th><th>${esc(t('Distance'))}</th><th>${esc(t('Time'))}</th><th>${esc(t('Average power'))}</th><th>${esc(t('Elevation gain'))}</th></tr></thead><tbody>${d.splits.map(q=>`<tr><th>${q.km}</th><td>${Math.round(q.distance)} m</td><td>${seconds(q.time)}</td><td>${q.powerTime?`${Math.round(q.work/q.powerTime)} W`:'–'}</td><td>${q.climb.toFixed(1)} m</td></tr>`).join('')}</tbody></table></div>`:`<p class="detail-muted">${esc(t('Not enough recorded samples for this metric'))}</p>`;
  root.innerHTML=`<div class="detail-scrub"><label for="analysisScrubber">${esc(t('Inspect a moment'))}</label><output id="analysisMoment"></output><input id="analysisScrubber" type="range" min="0" max="${Math.max(1,Math.ceil(end))}" step="1" value="0"><div id="analysisMomentValues"></div></div><div class="detail-layout">${timeline}</div><div class="detail-layout">${panel(t('Best efforts'),bars(efforts.map(e=>[seconds(e.durationSeconds),e.averageWatts,'#d84930',`${Math.round(e.averageWatts)} W`]),t,'No complete recorded power intervals')+effortButtons)}${panel(t('Power distribution'),bars(d.bins.map(([w,s])=>[`${w}–${w+24} W`,s,'#477c61',seconds(s)]),t,'No recorded power samples'))}${panel(t('Power zones'),`<p class="detail-muted">${esc(referenceLabel)}</p>`+bars(zoneRows(d.powerZones,thresholds,d.recorded,'W'),t,'No recorded power samples',d.recorded))}${panel(t('Heart-rate zones'),bars(zoneRows(d.hrZones,heartThresholds,d.hrRecorded,'bpm'),t,'No heart-rate sensor data',d.hrRecorded))}${panel(t('Climbing and descent'),bars([[t('Climbing'),d.climbing,'#b36327',seconds(d.climbing)],[t('Flat'),Math.max(0,d.gradeRecorded-d.climbing-d.descending),'#51734e',seconds(Math.max(0,d.gradeRecorded-d.climbing-d.descending))],[t('Descending'),d.descending,'#3477b8',seconds(d.descending)]],t,'No recorded grade samples',d.gradeRecorded))}${panel(t('Kilometre splits'),statTable)}</div>`;
  root.insertAdjacentHTML('beforeend',`<div class="detail-layout">${panel(t('Fastest distance intervals'),distanceButtons)}${panel(t('Recorded climbs'),climbButtons)}${skcPanel(activity,t)}</div>`);
  if(deriveGrade&&d.gradeRecorded>0)root.insertAdjacentHTML('afterbegin',`<p class="detail-muted">${esc(t('Gradient is calculated from recorded elevation over at least the preceding 30 m.'))}</p>`);
  if(activity.stravaLiveDetails)root.insertAdjacentHTML('afterbegin',`<p class="detail-muted">${esc(t('Strava measurements are loaded for this view only. Stream resolution may differ from the original recording.'))}</p>`);
  const range=root.querySelector('input'), output=root.querySelector('output'), values=root.querySelector('#analysisMomentValues');
  const update=()=>{
    const point=+range.value;
    let left=0,right=d.rows.length-1;
    while(left<right){const mid=(left+right)>>1; if(d.rows[mid].elapsed<point)left=mid+1; else right=mid;}
    const r=left>0&&Math.abs(d.rows[left-1].elapsed-point)<Math.abs(d.rows[left].elapsed-point)?d.rows[left-1]:d.rows[left];
    output.textContent=seconds(Math.max(0,point));
    let samples='';
    for(const [key,label,unit] of detailMetrics){const n=detailNumber(r[key]);samples+=`<span>${esc(t(label))} <b>${n==null||(key==='heartRate'&&n<=0)?'–':n.toFixed(key==='speed'||key==='grade'?1:0)+' '+unit}</b></span>`;}
    values.innerHTML=samples;
    for(const line of root.querySelectorAll('[data-detail-cursor]')) {const x=55+Math.min(1,point/Math.max(1,end))*525;line.setAttribute('x1',x);line.setAttribute('x2',x);}
  };
  range.addEventListener('input',update);update();
  for(const b of root.querySelectorAll('[data-effort]'))b.onclick=()=>{range.value=String(Math.round(Number(b.dataset.effort)));update();range.focus();};
}
