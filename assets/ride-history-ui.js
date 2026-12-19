import {RIDE_PERIODS,filterRideHistory,summarizeRideHistory,rideCalendarDays} from './ride-history-data.js?v=1';
const periodLabels={week:'This week',month:'This month',year:'This year',previousYear:'Previous year'};
export function mountRideHistory({dialog,getRides,openRide,deleteRide,t,language,display,onCount=()=>{}}) {
  const view=id=>dialog.querySelector('#'+id);
  const el=(kind,cls,text)=>{const a=document.createElement(kind);if(cls)a.className=cls;if(text!=null)a.textContent=text;return a;};
  const button=(cls,text,click)=>{const b=el('button',cls,text);b.type='button';b.onclick=click;return b;};
  const route=view('historyRoute'), period=view('historyPeriod'), query=view('historyQuery');
  const list=view('launcherActivityHistory'),calendar=view('historyCalendar'),notice=view('historyNotice'),removeDialog=document.getElementById('deleteRideDialog');
  let day='', mode='list', anchor=new Date(), candidate=null, priorFocus=null;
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
  function askDelete(ride,from){
    candidate=ride; priorFocus=from;
    document.getElementById('deleteRideWhich').textContent=String(ride.routeName||t('Ride'))+' · '+date(ride.startedAt);
    removeDialog.returnValue='';
    removeDialog.showModal();
  }
  removeDialog.addEventListener('close',()=>{if(removeDialog.returnValue!=='remove') priorFocus?.focus(); candidate=null;});
  document.getElementById('cancelDeleteRide').onclick=()=>removeDialog.close('cancel');
  document.getElementById('confirmDeleteRide').onclick=async()=>{
    if(!candidate)return;
    const ride=candidate; candidate=null;
    removeDialog.close('remove');
    notice.textContent=t('Removing selected ride…');
    try{const state=await deleteRide(ride.id);render();notice.textContent=t(state);}
    catch{notice.textContent=t('Could not remove this ride.');}
    view('historyListMode').focus();
  };
  function render() {
    const all=getRides();
    onCount(all.length);
    options(route,[...new Set(all.map(a=>String(a.routeName||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,language())),'All routes');
    options(period,RIDE_PERIODS,'All periods',id=>t(periodLabels[id]));
    const optionsNow={route:route.value,query:query.value}, now=new Date();
    const matching=filterRideHistory(all,optionsNow,now);
    view('historyTotals').replaceChildren(...RIDE_PERIODS.map(id=>{
      const m=summarizeRideHistory(filterRideHistory(matching,{period:id},now));
      const b=button('history-period',null,()=>{day='';period.value=period.value===id?'':id;mode='list';render();});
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
    if(mode==='year'){
      view('historyCalendarMonth').textContent=String(anchor.getFullYear());
      view('historyCalendarDays').classList.add('history-year');
      view('historyCalendarDays').replaceChildren(...Array.from({length:12},(_,month)=>{
        const start=new Date(anchor.getFullYear(),month,1),end=new Date(anchor.getFullYear(),month+1,1);
        const m=summarizeRideHistory(matching.filter(ride=>{const time=+new Date(ride.startedAt);return time>=+start&&time<+end;}));
        const b=button('history-period',null,()=>{anchor=start;mode='calendar';render();});
        b.append(el('strong','history-period-head',start.toLocaleDateString(language(),{month:'long'})),
          el('span','history-period-metric',km(m.distance)),el('span','history-period-badge',t('{count} rides',{count:n(m.count)})));
        return b;
      }));
      return;
    }
    if(mode==='calendar'){
      view('historyCalendarDays').classList.remove('history-year');
      view('historyCalendarMonth').textContent=anchor.toLocaleDateString(language(),{month:'long',year:'numeric'});
      const heads=Array.from({length:7},(_,i)=>el('span','history-day-label',new Date(2026,0,5+i).toLocaleDateString(language(),{weekday:'short'})));
      const days=rideCalendarDays(anchor.getFullYear(),anchor.getMonth(),matching).map(d=>{
        const b=button('history-day'+(d.count&&d.inMonth?' has-rides':''),null,()=>{day=d.key;period.value='';mode='list';render();});
        b.disabled=!d.inMonth||!d.count;b.append(el('span','',n(d.date.getDate())));
        if(d.inMonth&&d.count)b.append(el('small','',n(d.count)));
        b.setAttribute('aria-label',d.date.toLocaleDateString(language(),{dateStyle:'full'})+' · '+t('{count} rides',{count:n(d.count)}));
        return b;
      });
      view('historyCalendarDays').replaceChildren(...heads,...days);
      return;
    }
    if(!filtered.length){list.replaceChildren(el('p','activity-save-status',t(all.length?'No rides match these filters.':'No saved rides yet. Finish a ride and it will appear here.')));return;}
    list.replaceChildren(...filtered.map(ride=>{
      const row=el('div','history-row'), main=button('recent-ride',null,()=>openRide(ride));
      const title=el('span','history-title');title.append(el('strong','',ride.routeName||t('Ride')),el('small','',date(ride.startedAt)));
      const values=el('span','history-readings');
      values.append(el('span','',km(Number(ride.distanceMeters)||0)),el('span','',ascent(ride.ascentMeters)),el('span','',hours(Number(ride.durationSeconds)||0)));
      const remove=button('history-remove',t('Delete'),()=>askDelete(ride,remove));
      remove.setAttribute('aria-label',t('Delete ride')+' · '+String(ride.routeName||t('Ride'))+' · '+date(ride.startedAt));
      main.append(title,values);row.append(main,remove);return row;
    }));
  }
  view('historyListMode').onclick=()=>{mode='list';render();};
  view('historyCalendarMode').onclick=()=>{mode='calendar';render();};
  view('historyYearMode').onclick=()=>{mode='year';render();};
  view('historyClearDay').onclick=()=>{day='';render();};
  query.oninput=render; route.onchange=render;
  period.onchange=()=>{day=''; mode='list';render();};
  view('historyMonthPrev').onclick=()=>{anchor=new Date(anchor.getFullYear(),anchor.getMonth()-(mode==='year'?12:1),1);render();};
  view('historyMonthNext').onclick=()=>{anchor=new Date(anchor.getFullYear(),anchor.getMonth()+(mode==='year'?12:1),1);render();};
  document.addEventListener('icsa:languagechange',()=>{if(dialog.open)render();});
  return {render,open(){notice.textContent='';render();dialog.showModal();}};
}
