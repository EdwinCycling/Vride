import {rideHistoryKind} from './strava-history-store.mjs?v=1';
import {localDayKey,RIDE_PERIODS,filterRideHistory,summarizeRideHistory,rideCalendarDays} from './ride-history-data.js?v=1';
const periodLabels={week:'This week',month:'This month',year:'This year',previousYear:'Previous year'};
export function mountRideHistory({dialog,getRides,openRide,deleteRide,t,language,display,onCount=()=>{},archiveYears=()=>[],loadArchiveYears=async()=>{}}) {
  const view=id=>dialog.querySelector('#'+id);
  const el=(kind,cls,text)=>{const a=document.createElement(kind);if(cls)a.className=cls;if(text!=null)a.textContent=text;return a;};
  const button=(cls,text,click)=>{const b=el('button',cls,text);b.type='button';b.onclick=click;return b;};
  const route=view('historyRoute'), period=view('historyPeriod'), query=view('historyQuery'), kind=view('historyRideKind'), yearSelect=view('historyYearSelect');
  const list=view('launcherActivityHistory'),calendar=view('historyCalendar'),notice=view('historyNotice'),removeDialog=document.getElementById('deleteRideDialog');
  let day='', mode='list', anchor=new Date(), candidate=null, priorFocus=null, deleteFeedback=null, request=0;
  const nowYear=()=>new Date().getFullYear();
  async function loadSelection(){const token=++request;const selected=yearSelect.value?Number(yearSelect.value):null;let needed=[nowYear(),nowYear()-1];if(mode!=='list')needed.push(anchor.getFullYear());else if(selected)needed.push(selected);else if(!period.value)needed.push(...archiveYears());notice.textContent=t('Loading account ride history…');try{await loadArchiveYears([...new Set(needed)]);if(token===request&&dialog.open){render();notice.textContent='';}}catch(e){if(token===request&&dialog.open){render();notice.textContent=t('Account archive could not be loaded. Local and native rides remain available.');}}}
  const kinds={vride:'vRide',outdoor:'Outdoor',indoor:'Indoor'};
  const badge=ride=>{const k=rideHistoryKind(ride);const b=el('span','history-kind history-kind-'+k,t(kinds[k]));b.setAttribute('data-kind',k);return b;};
  const n=(v,d=0)=>display?.().number(v,d) ?? new Intl.NumberFormat(language(),{maximumFractionDigits:d,minimumFractionDigits:d}).format(v);
  const bits=(m)=>Math.round(Math.max(0,m)/60);
  const hours=value=>{let m=bits(value);return (m>=60 ? n(Math.floor(m/60))+' h ' : '') + n(m%60)+' min';};
  const km=value=>display?.().withUnit(value/1000,'km',1) ?? (n(value/1000,1)+' km');
  const ascent=value=>value==null?'—':'+'+(display?.().withUnit(value,'m',0) ?? (n(value)+' m'));
  const date=value=>{const d=new Date(value);if(display)return display().date(value,true);return Number.isFinite(+d)?d.toLocaleString(language(),{dateStyle:'medium',timeStyle:'short'}):'—';};
  function options(select,items,label,format=x=>x){
    const was=select.value;
    select.replaceChildren(new Option(t(label),''),...items.map(key=>new Option(format(key),key)));
    select.value=items.includes(was)?was:'';
  }
  function askDelete(ride,from,feedback=null){
    candidate=ride; priorFocus=from;deleteFeedback=feedback;
    document.getElementById('deleteRideWhich').textContent=String(ride.routeName||t('Ride'))+' · '+date(ride.startedAt);
    document.getElementById('deleteRideHint').textContent=t(ride.archiveStored||ride.archiveDeletedPending?'This permanently removes the account archive ride and any matching previous saved copy. It will not be imported again automatically. Your Strava activity will not be removed.':'Only this ride will be removed from vRide. An uploaded Strava activity will not be removed.');
    removeDialog.returnValue='';
    removeDialog.showModal();
  }
  removeDialog.addEventListener('close',()=>{if(removeDialog.returnValue!=='remove') priorFocus?.focus(); candidate=null;});
  document.getElementById('cancelDeleteRide').onclick=()=>removeDialog.close('cancel');
  document.getElementById('confirmDeleteRide').onclick=async()=>{
    if(!candidate)return;
    const ride=candidate,feedback=deleteFeedback,focus=priorFocus; candidate=null;deleteFeedback=null;
    removeDialog.close('remove');
    notice.textContent=t('Removing selected ride…');
    try{const state=await deleteRide(ride.id,ride);if(feedback)feedback(state);else{render();notice.textContent=t(state);}}
    catch{if(feedback)feedback('Could not remove this ride.');else notice.textContent=t('Could not remove this ride.');}
    if(feedback)focus?.focus();else view('historyListMode').focus();
  };
  function render() {
    const rowsAll=getRides(),cleanupOnly=rowsAll.filter(a=>a.archiveDeleteRetryOnly),all=rowsAll.filter(a=>!a.archiveDeleteRetryOnly);
    onCount(all.length);
    options(route,[...new Set(all.map(a=>String(a.routeName||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,language())),'All routes');
    options(period,RIDE_PERIODS,'All periods',id=>t(periodLabels[id]));
    options(kind,['vride','outdoor','indoor'],'All ride types',id=>t(kinds[id]));
    const years=[...new Set([new Date().getFullYear(),new Date().getFullYear()-1,...archiveYears(),...all.map(a=>new Date(a.startedAt).getFullYear()).filter(Number.isFinite)])].sort((a,b)=>b-a).map(String);
    options(yearSelect,years,'All years');
    const optionsNow={route:route.value,query:query.value}, now=new Date();
    const totalsMatching=filterRideHistory(all.filter(a=>!kind.value||rideHistoryKind(a)===kind.value),optionsNow,now);
    const matching=totalsMatching.filter(a=>!yearSelect.value||String(new Date(a.startedAt).getFullYear())===yearSelect.value);
    view('historyTotals').replaceChildren(...RIDE_PERIODS.map(id=>{
      const m=summarizeRideHistory(filterRideHistory(totalsMatching,{period:id},now));
      const b=button('history-period',null,()=>{day='';period.value=period.value===id?'':id;if(period.value)yearSelect.value='';mode='list';render();loadSelection();});
      b.setAttribute('aria-pressed',String(!day&&period.value===id));
      const header=el('span','history-period-head');header.append(el('span','',t(periodLabels[id])),el('span','history-period-badge',t('{count} rides',{count:n(m.count)})));
      const foot=el('span','history-period-foot'), height=el('span','',ascent(m.withAscent||!m.count?m.ascent:null));
      if(m.withAscent<m.count) height.title=t('Elevation gain is missing from some rides.');
      foot.append(height,el('span','',hours(m.time)));
      b.append(header,el('strong','history-period-metric',km(m.distance)),foot);return b;
    }));
    view('historyListMode').setAttribute('aria-pressed',String(mode==='list'));
    view('historyCalendarMode').setAttribute('aria-pressed',String(mode==='calendar'));
    view('historyYearMode').setAttribute('aria-pressed',String(mode==='year'));
    const clear=view('historyClearDay'); clear.hidden=!day; if(day)clear.textContent=t('Clear date: {day}',{day});
    list.hidden=mode!=='list';calendar.hidden=mode==='list';
    const filtered=filterRideHistory(matching,{period:period.value,day},now);
    view('historyCount').textContent=t('{count} rides',{count:n(mode==='list'?filtered.length:matching.length)});
    dialog.classList.toggle('history-spacious',mode!=='list');
    const daysRoot=view('historyCalendarDays');
    const selected=filterRideHistory(matching,{period:period.value},now);
    const byDay=new Map();
    for(const ride of selected){const k=localDayKey(ride.startedAt); if(k)(byDay.get(k)??byDay.set(k,[]).get(k)).push(ride);}
    const today=localDayKey(now);
    const weekdays=(cls,style)=>Array.from({length:7},(_,i)=>el('span',cls,new Date(2026,0,5+i).toLocaleDateString(language(),{weekday:style})));
    const focusGrid=()=>requestAnimationFrame(()=>daysRoot.querySelector('button')?.focus());
    const showDay=d=>{day=d.key;mode='list';render();list.querySelector('.recent-ride')?.focus();};
    if(mode==='year'){
      const year=anchor.getFullYear();
      view('historyCalendarMonth').textContent=String(year);
      daysRoot.classList.add('history-year');
      daysRoot.replaceChildren(...Array.from({length:12},(_,month)=>{
        const start=new Date(year,month,1), title=start.toLocaleDateString(language(),{month:'long'});
        const days=rideCalendarDays(year,month,selected);
        const m=summarizeRideHistory(days.flatMap(d=>d.inMonth?(byDay.get(d.key)||[]):[]));
        const count=t('{count} rides',{count:n(m.count)});
        const b=button('history-mini',null,()=>{anchor=start;mode='calendar';render();focusGrid();});
        b.setAttribute('aria-label',title+' '+year+' · '+count+' · '+km(m.distance));
        const head=el('span','history-mini-head');head.append(el('strong','',title),el('small','',count+' · '+km(m.distance)));
        const grid=el('span','history-mini-grid');grid.setAttribute('aria-hidden','true');
        grid.append(...weekdays('history-mini-label','narrow'),...days.map(d=>{
          const mark=el('span','history-mini-date'+(d.inMonth&&d.count?' has-rides':'')+(d.key===today?' is-today':''),d.inMonth?n(d.date.getDate()):'');
          if(d.inMonth&&d.count){const ks=[...new Set((byDay.get(d.key)||[]).map(rideHistoryKind))];mark.setAttribute('data-kinds',ks.join(' '));mark.title=ks.map(k=>t(kinds[k])).join(', ');if(ks.length===1)mark.setAttribute('data-kind',ks[0]);} return mark;
        }));
        b.append(head,grid);return b;
      }));
      return;
    }
    if(mode==='calendar'){
      daysRoot.classList.remove('history-year');
      view('historyCalendarMonth').textContent=anchor.toLocaleDateString(language(),{month:'long',year:'numeric'});
      const rows=rideCalendarDays(anchor.getFullYear(),anchor.getMonth(),selected).map(d=>{
        const cell=el('div','history-day history-day-cell'+(!d.inMonth?' outside-month':'')+(d.key===today?' is-today':'')+(d.inMonth&&d.count?' has-rides':''));
        const dayLabel=d.date.toLocaleDateString(language(),{dateStyle:'full'});
        const nr=el('span','history-day-number',n(d.date.getDate()));nr.title=dayLabel;
        if(d.key===today)nr.setAttribute('aria-current','date');
        cell.append(nr);
        if(!d.inMonth)return cell;
        const rides=byDay.get(d.key)||[];
        for(const ride of rides.slice(0,2)){
          const title=ride.routeName||t('Ride'), distance=km(Number(ride.distanceMeters)||0);
          const card=button('history-ride-chip',null,()=>openRide(ride));
          card.title=title+' · '+distance;
          card.setAttribute('aria-label',dayLabel+' · '+card.title);
          const rideKind=rideHistoryKind(ride);card.setAttribute('data-kind',rideKind);card.title=title+' · '+distance+' · '+t(kinds[rideKind]);card.setAttribute('aria-label',dayLabel+' · '+card.title);card.append(el('span','history-chip-route',title),el('small','',distance+' · '+t(kinds[rideKind])));cell.append(card);
        }
        if(rides.length>2){const more=button('history-more','+'+n(rides.length-2),()=>showDay(d));more.setAttribute('aria-label',dayLabel+' · '+t('{count} rides',{count:n(rides.length)}));cell.append(more);}
        return cell;
      });
      daysRoot.replaceChildren(...weekdays('history-day-label','short'),...rows);
      return;
    }
    if(!filtered.length&&!cleanupOnly.length){list.replaceChildren(el('p','activity-save-status',t(all.length?'No rides match these filters.':'No saved rides yet. Finish a ride and it will appear here.')));return;}
    list.replaceChildren(...[...filtered,...cleanupOnly].map(ride=>{
      const row=el('div','history-row'), main=button('recent-ride',null,()=>openRide(ride));if(ride.archiveDeleteRetryOnly){main.disabled=true;main.title=t('Archive deleted; previous-copy cleanup remains.');}
      const title=el('span','history-title');title.append(el('strong','',ride.routeName||t('Ride')),el('small','',date(ride.startedAt)),badge(ride));
      const values=el('span','history-readings');
      values.append(el('span','',km(Number(ride.distanceMeters)||0)),el('span','',ascent(ride.ascentMeters)),el('span','',hours(Number(ride.durationSeconds)||0)));
      const remove=button('history-remove',t('Delete'),()=>askDelete(ride,remove));
      if(ride.archiveDeletedPending)remove.textContent=t('Retry deletion');
      remove.setAttribute('aria-label',t('Delete ride')+' · '+String(ride.routeName||t('Ride'))+' · '+date(ride.startedAt));
      main.append(title,values);row.append(main,remove);return row;
    }));
  }
  view('historyListMode').onclick=()=>{mode='list';render();loadSelection();};
  view('historyCalendarMode').onclick=()=>{mode='calendar';render();loadSelection();};
  view('historyYearMode').onclick=()=>{mode='year';render();loadSelection();};
  view('historyClearDay').onclick=()=>{day='';render();};
  query.oninput=render; route.onchange=render;kind.onchange=()=>{day='';render();};yearSelect.onchange=()=>{day='';period.value='';if(yearSelect.value)anchor=new Date(Number(yearSelect.value),anchor.getMonth(),1);render();loadSelection();};
  period.onchange=()=>{day='';if(period.value)yearSelect.value='';mode='list';render();loadSelection();};
  view('historyMonthPrev').onclick=()=>{anchor=new Date(anchor.getFullYear(),anchor.getMonth()-(mode==='year'?12:1),1);if(yearSelect.value!==String(anchor.getFullYear()))yearSelect.value='';render();loadSelection();};
  view('historyMonthNext').onclick=()=>{anchor=new Date(anchor.getFullYear(),anchor.getMonth()+(mode==='year'?12:1),1);if(yearSelect.value!==String(anchor.getFullYear()))yearSelect.value='';render();loadSelection();};
  document.addEventListener('icsa:languagechange',()=>{if(dialog.open)render();});
  return {render,loadSelection,askDelete,open(){notice.textContent='';render();if(!yearSelect.value&&!period.value&&mode==='list')yearSelect.value=String(nowYear());render();dialog.showModal();loadSelection();}};
}
