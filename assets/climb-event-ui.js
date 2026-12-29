import {climbProgressMetrics} from './climb-telemetry.mjs?v=1';
const formatTime = seconds => {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
};

// A summit result occupies the climb rail briefly, then gives the minimap back.
// A repeated render of the same completed attempt must not restart its timer.
export function createClimbHudPresentation(summaryMs=8500) {
  let lastComplete=null, shownUntil=0;
  return (data,now)=>{
    if(data?.complete){
      if(data!==lastComplete){lastComplete=data;shownUntil=now+summaryMs;}
      if(now>=shownUntil) data=null;
    }else{lastComplete=null;shownUntil=0;}
    const active=!!data&&!data.complete&&!Number.isFinite(data.upcomingMeters);
    return {data,active,occupies:active||!!data?.complete};
  };
}

export function mountClimbEventHud(display) {
  const fmt=(value,unit,digits=0)=>display?.().withUnit(value,unit,digits) ?? (Number.isFinite(value)?value.toFixed(digits)+' '+unit:'-');
  const decimal=(value,digits=1)=>display?.().number(value,digits) ?? Number(value).toFixed(digits);
  const style = document.createElement('style');
  style.textContent = `
    #climbEventHud{position:fixed;z-index:7;top:64px;right:18px;width:min(310px,calc(100vw - 28px));padding:13px 14px 12px;border:1px solid #ffffff38;border-radius:14px;color:#f8f5ef;background:linear-gradient(145deg,#171a18ed,#101311e8);box-shadow:0 10px 34px #0006;backdrop-filter:blur(8px);font:12px/1.35 system-ui,sans-serif;transition:top .2s ease}
    #climbEventHud[hidden],#landing:not(.hidden)~#climbEventHud{display:none}
    body.clean #climbEventHud{display:none!important}
    #climbKmMarker{position:fixed;z-index:7;top:322px;left:22px;display:grid;gap:8px;width:min(270px,calc(100vw - 40px));padding:11px 12px 10px;border:1px solid #ffffff45;border-left:4px solid #d4f268;border-radius:8px;color:#f8f5ef;background:linear-gradient(145deg,#12282be8,#101714ed);box-shadow:0 10px 30px #0006;backdrop-filter:blur(9px);font:12px/1.25 system-ui,sans-serif;font-variant-numeric:tabular-nums}
    #climbKmMarker[hidden],#landing:not(.hidden)~#climbKmMarker{display:none}
    body.clean #climbKmMarker,body.all-metrics-open #climbKmMarker{display:none!important}
    .climb-km-head{display:grid;grid-template-columns:56px minmax(0,1fr);align-items:center;gap:10px}
    .climb-km-badge{display:grid;place-items:center;min-height:50px;padding:4px;border:1px solid #d4f2689c;border-radius:5px;color:#d4f268;background:#d4f26812;font-size:12px;font-weight:900;letter-spacing:.04em;text-align:center}
    .climb-km-grade-label{display:block;color:#c7d2c8;font-size:9px;font-weight:750;letter-spacing:.12em;text-transform:uppercase}
    .climb-km-grade{display:block;margin-top:2px;color:#fff;font-size:25px;font-weight:850;line-height:1;letter-spacing:-.04em}
    .climb-km-grade small{margin-left:4px;color:#d4f268;font-size:10px;font-weight:750;letter-spacing:.02em}
    .climb-km-meta{display:flex;justify-content:space-between;gap:8px;padding-top:7px;border-top:1px solid #ffffff28;color:#f0f1e8;font-size:10px;font-weight:650}
    .climb-km-meta span{min-width:0}
    .climb-km-meta span:last-child{text-align:right;color:#d4f268}
    .climb-km-route{display:block;color:#c1d0c8;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
    body.junction-sign-visible #climbEventHud{top:296px}
    body.junction-sign-visible #pacerPanel{top:auto;bottom:186px;transform:none}
    .climb-event-head{display:flex;justify-content:space-between;align-items:center;gap:8px;color:#d4f268;font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
    .climb-event-head-copy{display:flex;justify-content:space-between;align-items:center;gap:8px;min-width:0;flex:1}
    .climb-event-toggle{flex:none;width:26px;height:26px;display:grid;place-items:center;padding:0;border:1px solid #ffffff45;border-radius:50%;color:#fff;background:#ffffff12;font:700 16px/1 system-ui,sans-serif;cursor:pointer}
    .climb-event-toggle:hover,.climb-event-toggle:focus-visible{background:#ffffff28;outline:2px solid #d4f268;outline-offset:2px}
    .climb-event-state{color:#d8d8ce;font-size:10px;letter-spacing:0}
    .climb-event-title{display:block;margin-top:4px;font-size:17px;font-weight:750;letter-spacing:-.02em}
    .climb-event-meta{display:block;margin-top:2px;color:#c4c5bc;font-size:10px}
    .climb-event-details{margin-top:7px}
    #climbEventHud:not(.expanded) .climb-event-details{display:none}
    #climbEventHud.expanded{z-index:31!important;max-height:none;overflow:visible}
    #climbEventHud:not(.expanded) .climb-event-time{font-size:25px;margin:6px 0 5px}#climbEventHud:not(.expanded) .climb-event-progress{margin-bottom:2px}
    .climb-event-time{display:block;margin:9px 0 7px;color:#fff;font-size:31px;font-variant-numeric:tabular-nums;font-weight:800;line-height:1}
    .climb-event-progress{height:4px;margin:0 0 9px;overflow:hidden;border-radius:5px;background:#ffffff20}
    .climb-event-progress i{display:block;width:0;height:100%;border-radius:5px;background:#d4f268;transition:width .25s linear}
    .climb-event-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}.climb-event-progress-labels{display:flex;justify-content:space-between;font-size:10px;font-weight:700;color:#d4f268;margin:4px 0}.climb-event-value strong{color:#d4f268}.climb-event-value b{overflow:hidden;text-overflow:ellipsis}
    .climb-event-value{min-width:0;padding:6px 7px;border-radius:7px;background:#ffffff0c}
    .climb-event-value span{display:block;color:#bcbeb5;font-size:9px;letter-spacing:.04em;text-transform:uppercase}
    .climb-event-value b{display:block;margin-top:2px;color:#fff;font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
    .climb-event-value small{display:block;margin-top:1px;color:#d4f268;font-size:9px}
    @media(max-width:900px){#climbEventHud{top:202px;left:12px;right:auto;width:min(320px,calc(100vw - min(250px,43vw,32vh) - 48px));padding:9px 10px}.climb-event-title{margin-top:2px;font-size:14px}.climb-event-meta{font-size:9px}.climb-event-toggle{width:24px;height:24px}.climb-event-details{margin-top:8px}#climbEventHud.expanded{max-height:none;overflow:visible}#climbKmMarker{display:none!important}body.junction-sign-visible #climbEventHud{display:none!important}}
    @media(max-height:700px) and (max-width:900px){#climbEventHud{top:166px}}
    @media(max-width:480px){#climbEventHud{display:none!important}}
  `;
  document.head.append(style);
  const panel = document.createElement('aside');
  panel.id = 'climbEventHud';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Live climb data');
  panel.innerHTML = `
    <div class="climb-event-head"><div class="climb-event-head-copy"><span id="climbEventCategory">CLIMB</span><span class="climb-event-state" id="climbEventState">Ready</span></div><button class="climb-event-toggle" id="toggleClimbDetails" type="button" aria-controls="climbEventDetails" aria-expanded="true" aria-label="Collapse climb details">−</button></div>
    <strong class="climb-event-title" id="climbEventTitle"></strong>
    <span class="climb-event-meta" id="climbEventMeta"></span>
    <strong class="climb-event-time" id="climbEventTime">00:00</strong>
    <div class="climb-event-progress-labels"><span data-i18n="Distance progress">Distance progress</span><strong id="climbEventDistancePct">0%</strong></div><div class="climb-event-progress" aria-hidden="true"><i id="climbEventProgress"></i></div>
    <div class="climb-event-details" id="climbEventDetails">
    <div class="climb-event-grid">
      <div class="climb-event-value"><span data-i18n="Avg power">Avg power</span><b id="climbEventPowerAvg">-</b></div>
      <div class="climb-event-value"><span data-i18n="Avg HR">Avg HR</span><b id="climbEventHeartRateAvg">-</b></div>
      <div class="climb-event-value"><span data-i18n="Avg cadence">Avg cadence</span><b id="climbEventCadenceAvg">-</b></div>
      <div class="climb-event-value"><span data-i18n="Avg speed">Avg speed</span><b id="climbEventSpeedAvg">-</b></div>
      <div class="climb-event-value"><span data-i18n="Distance completed">Distance completed</span><b id="climbEventDistance">-</b></div>
      <div class="climb-event-value"><span data-i18n="Distance remaining">Distance remaining</span><b id="climbEventRemaining">-</b></div>
      <div class="climb-event-value"><span data-i18n="Climbed">Climbed</span><b id="climbEventGain">-</b></div>
      <div class="climb-event-value"><span data-i18n="Ascent remaining">Ascent remaining</span><b id="climbEventAscentRemaining">-</b></div>
      <div class="climb-event-value"><span data-i18n="Climb elevation progress">Climb elevation progress</span><b id="climbEventElevationPct">-</b></div>
      <div class="climb-event-value"><span data-i18n="ETA">ETA</span><b id="climbEventETA">-</b></div>
    </div></div>`;
  const toggle = panel.querySelector('#toggleClimbDetails');
  const compactLayout = window.matchMedia('(max-width: 1200px), (max-height: 800px)');
  const syncExpandedState = () => {
    const expanded = document.body.classList.contains('climb-active') || !compactLayout.matches;
    panel.classList.toggle('expanded', expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? 'Collapse climb details' : 'Expand climb details');
    toggle.textContent = expanded ? '−' : '+';
  };
  syncExpandedState();
  toggle.addEventListener('click', () => {
    const expanded = !panel.classList.contains('expanded');
    panel.classList.toggle('expanded', expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? 'Collapse climb details' : 'Expand climb details');
    toggle.textContent = expanded ? '−' : '+';
  });
  compactLayout.addEventListener?.('change', syncExpandedState);
  document.body.append(panel);
  const kmMarker = document.createElement('aside');
  kmMarker.id = 'climbKmMarker';
  kmMarker.hidden = true;
  kmMarker.setAttribute('aria-label', 'Upcoming kilometer of the climb');
  kmMarker.setAttribute('aria-live', 'polite');
  kmMarker.innerHTML = `
    <div class="climb-km-head">
      <strong class="climb-km-badge" id="climbKmBadge">KM 1</strong>
      <div><span class="climb-km-route" id="climbKmRoute">UPCOMING KILOMETER</span><span class="climb-km-grade-label">AVERAGE CLIMB</span><strong class="climb-km-grade" id="climbKmGrade">—<small>%</small></strong></div>
    </div>
    <div class="climb-km-meta"><span id="climbKmRemaining">— km to summit</span><span id="climbKmSummit">Summit — m</span></div>`;
  document.body.append(kmMarker);
  const set = (id, value) => { const element = document.getElementById(id); if (element) element.textContent = value; };

  function renderKilometer(data) {
    if (!data) { kmMarker.hidden = true; return; }
    kmMarker.hidden = false;
    set('climbKmBadge', `KM ${data.kilometerNumber}/${data.kilometerCount}`);
    set('climbKmRoute', `${data.name || 'CLIMB'} · NEXT ${data.kilometerLengthMeters >= 1000 ? '1.0 KM' : `${Math.round(data.kilometerLengthMeters)} M`}`);
    set('climbKmGrade', `${data.averageGradePercent >= 0 ? '+' : ''}${decimal(data.averageGradePercent)}%`);
    set('climbKmRemaining', `${fmt(Math.max(0,data.remainingMeters)/1000,'km',1)} to summit`);
    set('climbKmSummit', `Summit ${fmt(data.summitElevationMeters,'m')}`);
  }

  let wasActive=false;
  const presentation=createClimbHudPresentation();
  function render(data, kilometerData = null) {
    // The full climb panel is the sole source of climb statistics. The
    // separate kilometre card used to duplicate it in the left rail.
    renderKilometer(null);
    const state=presentation(data,performance.now());
    data=state.data;const active=state.active;
    document.body.classList.toggle('climb-active',active);
    document.body.classList.toggle('climb-card-occupies',state.occupies);
    if(active&&!wasActive){panel.classList.add('expanded');toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','Collapse climb details');toggle.textContent='-';}
    wasActive=active;
    if (!data) { panel.hidden = true; return; }
    panel.hidden = false;
    set('climbEventCategory', `${data.categoryLabel || 'CLIMB'} · ${data.category || '—'}`);
    set('climbEventState', (Number.isFinite(data.upcomingMeters) ? (window.ICSA_I18N?.language==='nl'?'Klim over ':'Climb in ')+fmt(data.upcomingMeters,'m') : data.partialCompletion ? (window.ICSA_I18N?.language==='nl'?'Top bereikt · deelrit':'Summit reached · partial ride') : data.complete ? (data.personalBest ? (window.ICSA_I18N?.language==='nl'?'Top bereikt · Nieuw PR':'Summit · New PR') : (data.category==='GPX'?(window.ICSA_I18N?.language==='nl'?'Top bereikt':'Summit reached'):'Summit reached · saved')) : (window.ICSA_I18N?.language==='nl'?'Klim bezig':'Climb in progress')));
    set('climbEventTitle', data.name || 'Climb');
    set('climbEventMeta', `${fmt(data.totalDistanceMeters / 1000,'km',1)} · +${fmt(data.expectedAscentMeters,'m')}`);
    set('climbEventTime', formatTime(data.elapsedSeconds));
    document.getElementById('climbEventProgress').style.width = `${Math.max(0, Math.min(100, data.progress * 100))}%`;
    const metrics=climbProgressMetrics(data),f=(v,unit,digits=0)=>Number.isFinite(v)?fmt(v,unit,digits):'-';
    const percent=v=>Number.isFinite(v)?decimal(v,0)+'%':'-';
    set('climbEventPowerAvg',f(data.averagePower,'W'));
    set('climbEventHeartRateAvg',f(data.averageHeartRate,'bpm'));
    set('climbEventCadenceAvg',f(data.averageCadence,'rpm'));
    set('climbEventSpeedAvg',f(data.averageSpeed,'km/h',1));
    set('climbEventDistance',f(metrics.distance===null?null:metrics.distance/1000,'km',1));
    set('climbEventRemaining',f(metrics.remaining===null?null:metrics.remaining/1000,'km',1));
    set('climbEventGain',f(metrics.climbed,'m'));
    set('climbEventAscentRemaining',f(metrics.elevationRemaining,'m'));
    set('climbEventDistancePct',percent(metrics.percent));
    set('climbEventElevationPct',percent(metrics.elevationPercent));
    set('climbEventETA',Number.isFinite(metrics.etaSeconds)?formatTime(metrics.etaSeconds):'-');

  }

  return { panel, kmMarker, render };
}
