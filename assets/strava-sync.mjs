import {autoSyncTileText,enrichmentTileLine,isFirestoreQuotaError,rememberFirestoreQuota,storedFirestoreQuota} from './strava-auto-sync.mjs?v=9';
/**
 * Strava ride sync client. The server owns tokens, the resumable checkpoint and
 * all database writes; this module only paces page requests and reports results.
 *
 * - Startup (`run()`): once per signed-in owner, mode `incremental`: only rides
 *   newer than the last synced ride are fetched and only new ones are saved.
 * - Manual (`run({manual:true,mode:'full'})` or `{mode:'year',year}`): scans all
 *   history or one calendar year. Existing and deleted rides are never touched.
 * - Each request is one short server batch. `hasMore`/`partial` responses are
 *   followed automatically; transient failures (5xx, timeouts, non-JSON gateway
 *   pages) are retried a few times because the server checkpoint makes a repeat
 *   idempotent. Every result carries a `debug` object (no tokens) for the UI.
 */
export const SYNC_MODES=['full','year','incremental'];
export const MAX_TRANSIENT_RETRIES=3;
const clip=(v,n=300)=>typeof v==='string'?v.slice(0,n):v;
export function createStravaSync({getOwner,request,notify=()=>{},progress=()=>{},refresh=async()=>{},sleep=ms=>new Promise(r=>setTimeout(r,ms)),clock=()=>Date.now()}) {
  let running=null,attemptedOwner=null,generation=0;
  function reset(){generation++;running=null;attemptedOwner=null;}
  async function run({manual=false,background=false,shouldContinue=()=>true,mode=manual?'full':'incremental',year=null}={}) {
    const owner=getOwner();
    if(!owner||running||(!manual&&!background&&attemptedOwner===owner))return;
    if(!SYNC_MODES.includes(mode)||(mode==='year'&&!Number.isInteger(year)))throw TypeError('Invalid Strava sync selection');
    attemptedOwner=owner;const gen=generation;
    const active=()=>owner===getOwner()&&gen===generation&&shouldContinue();
    const body=JSON.stringify(mode==='year'?{mode,year}:{mode});
    const base={mode,year:mode==='year'?year:null,startup:!manual,...(background?{background:true}:{})};
    const startedAt=clock();let final=null;
    const debug={startedAt,finishedAt:null,elapsedMs:0,requests:0,pages:0,partialBatches:0,retries:0,lastHttpStatus:null,
      added:0,existing:0,review:0,skipped:0,deleted:0,failed:0,lastPage:null,lastActivityId:null,rateLimit:null,server:null,error:null};
    const task=(async()=>{
      let added=0,updated=0,review=0,existing=0,firstYear=null;const years=new Set();
      const snapshot=()=>{debug.elapsedMs=clock()-startedAt;Object.assign(debug,{added,existing,review});return {...debug,error:debug.error&&{...debug.error}};};
      const report=(status,extra={})=>{debug.finishedAt=clock();final={...base,status,added,updated,review,existing,firstYear,...extra,debug:snapshot()};notify(final);};
      const absorb=data=>{
        const d=data&&typeof data.debug==='object'&&data.debug?data.debug:null;
        if(d){debug.server={...d,error:d.error?{...d.error,message:clip(d.error.message)}:null};
          if(Number.isSafeInteger(d.page))debug.lastPage=d.page;
          if(d.lastSavedActivityId||d.lastActivityId)debug.lastActivityId=d.lastSavedActivityId||d.lastActivityId;
          if(d.rateLimit)debug.rateLimit=d.rateLimit;
          debug.skipped+=Number.isSafeInteger(d.skipped)?d.skipped:0;debug.deleted+=Number.isSafeInteger(d.deleted)?d.deleted:0;
          if(Number.isSafeInteger(d.failed)&&d.failed>0)debug.failed=d.failed;}
        if(Number.isSafeInteger(data?.added)&&data.added>0){added+=data.added;}
        if(Number.isSafeInteger(data?.updated))updated+=data.updated;
        if(Number.isSafeInteger(data?.review))review+=data.review;
        if(Number.isSafeInteger(data?.existing))existing+=data.existing;
        if(Number.isInteger(data?.firstYear))firstYear=firstYear===null?data.firstYear:Math.min(firstYear,data.firstYear);
        for(const y of data?.years||[])if(Number.isInteger(y))years.add(y);
      };
      try{
        const paused=storedFirestoreQuota(owner,globalThis.localStorage,clock());if(paused){report('waiting',{pauseReason:'database-quota',retryAt:paused});return;}
        // Pace large histories below the Strava request limit. A 429 stops
        // immediately; a later startup or manual run resumes the checkpoint.
        let stravaCalls=0,attempt=0;
        for(let i=0;i<10000;i++){
          if(stravaCalls&&stravaCalls%20===0&&attempt===0)await sleep(65000);
          if(!active())return;
          let response,data,networkError=null;
          debug.requests++;
          try{response=await request('/api/strava/sync-page',{method:'POST',headers:{'Content-Type':'application/json'},body});}
          catch(error){networkError=error;}
          if(!active())return;
          if(networkError){debug.lastHttpStatus=null;debug.error={phase:'client-network',message:clip(String(networkError?.message||networkError))};}
          else{
            debug.lastHttpStatus=response.status;
            const text=await response.text().catch(()=>'');if(!active())return;
            try{data=JSON.parse(text);}catch{data=null;}
            if(data===null)debug.error={phase:'client-response',httpStatus:response.status,message:response.ok?'Response was not JSON.':'HTTP '+response.status+' without JSON body'+(response.status===502||response.status===504||response.status===500?' (possible function timeout)':'')+'.',body:clip(text.replace(/\s+/g,' '),160)};
          }
          const transient=networkError||!data||response.status>=500;
          if(data)absorb(data);
          if(isFirestoreQuotaError(data)||isFirestoreQuotaError(networkError)){
            debug.error={phase:'firestore-quota',httpStatus:response?.status??null,message:'Firebase database daily quota exceeded.'};
            report('waiting',{pauseReason:'database-quota',retryAt:rememberFirestoreQuota(owner,globalThis.localStorage,clock())});return;
          }
          if(transient){
            if(data?.debug?.error)debug.error={...data.debug.error,httpStatus:response.status,message:clip(data.debug.error.message)};
            else if(data&&!debug.error)debug.error={phase:'server',httpStatus:response.status,message:clip(String(data.error||'Server error'))};
            if(attempt<MAX_TRANSIENT_RETRIES){attempt++;debug.retries++;progress({...base,status:'retrying',attempt,added,debug:snapshot()});await sleep(1500*attempt);continue;}
            report('error');return;
          }
          stravaCalls++;
          if(response.status===429){report('waiting',{retryAt:data.retryAt});return;}
          if(response.status===401&&data.revoked){report('revoked');return;}
          if(response.status===403){report('disabled');return;}
          if(!response.ok||typeof data.done!=='boolean'||!Number.isSafeInteger(data.added)||data.added<0){
            debug.error={phase:'client-validate',httpStatus:response.status,message:clip(String(data.error||'Unexpected sync response.'))};report('error');return;}
          attempt=0;debug.error=null;
          if(data.partial)debug.partialBatches++;else debug.pages++;
          if(data.done){report('done');return;}
          if(Number.isFinite(data.retryAt)){report('waiting',{retryAt:data.retryAt});return;}
          progress({...base,status:'running',added,debug:snapshot()});
        }
        report('paused');
      }catch(error){if(active()){debug.error={phase:'client',message:clip(String(error?.message||error))};report('error');}}
      finally{if(active()&&years.size&&final?.pauseReason!=='database-quota')try{await refresh([...years]);}catch(error){debug.error={phase:'client-refresh',message:clip(String(error?.message||error))};notify({...base,status:'refresh-error',added,review,existing,firstYear,debug:snapshot()});}}
    })();
    running=task;
    progress({...base,status:'running',added:0,debug:{...debug}});
    try{await task;}finally{if(running===task)running=null;}
    return final;
  }
  return {run,reset,isRunning:()=>Boolean(running)};
}

/** Dutch/English toast text for a sync result. */
export function syncResultMessage(result,nl=true){
  const t=(a,b)=>nl?a:b,n=result.added||0,scope=result.mode==='year'?t(' ('+result.year+')',' ('+result.year+')'):'';
  let message;
  if(result.status==='waiting')message=result.pauseReason==='database-quota'?t('Firebase daglimiet bereikt. Sync wacht op de dagelijkse reset; opgeslagen ritten blijven behouden.','Firebase daily quota reached. Sync waits for the daily reset; stored rides are retained.'):t('Strava-sync gepauzeerd door de Strava-limiet. Wordt later hervat.','Strava sync paused at the Strava rate limit. It resumes later.');
  else if(result.status==='paused')message=t('Strava-sync gepauzeerd. Hervat via Instellingen.','Strava sync paused. Resume in Settings.');
  else if(result.status==='revoked')message=t('Strava-toegang is ingetrokken. Verbind Strava opnieuw om te synchroniseren.','Strava access was withdrawn. Reconnect Strava to sync.');
  else if(result.status==='disabled')message=t('Strava-sync staat uit.','Strava sync is turned off.');
  else if(result.status==='refresh-error')message=t('Ritten zijn opgeslagen, maar de weergave kon niet worden vernieuwd. Herlaad de pagina.','Rides were saved, but the view could not refresh. Reload the page.');
  else if(result.status==='error')message=t('Strava-sync kon niet volledig worden afgerond. Probeer opnieuw.','Strava sync could not finish. Try again.');
  else if(result.startup)message=n===0?t('Strava gecontroleerd: geen nieuwe ritten.','Strava checked: no new rides.'):n===1?t('Strava: 1 nieuwe rit opgeslagen.','Strava: 1 new ride saved.'):t('Strava: '+n+' nieuwe ritten opgeslagen.','Strava: '+n+' new rides saved.');
  else message=n===1?t('Strava-sync klaar'+scope+': 1 rit toegevoegd.','Strava sync done'+scope+': 1 ride added.'):t('Strava-sync klaar'+scope+': '+n+' ritten toegevoegd.','Strava sync done'+scope+': '+n+' rides added.');
  if(n>0&&result.status!=='done'&&result.status!=='refresh-error')message+=t(' Al opgeslagen: '+n+'.',' Saved so far: '+n+'.');
  if(result.updated)message+=t(' Bijgewerkt vanuit Strava: ',' Updated from Strava: ')+result.updated+'.';
  if(result.review)message+=t(' Gewijzigde ritten ter controle gemarkeerd: ',' Changed rides marked for review: ')+result.review;
  return message;
}

/** Short human-readable cause for the last failure, for toasts and the home tile. */
export function syncErrorSummary(debug,nl=true){
  const e=debug?.error;if(!e)return '';
  const phase={'client-network':nl?'netwerk':'network','client-response':nl?'serverantwoord':'server response','strava-list':nl?'Strava-ritlijst':'Strava activity list','strava-parse':nl?'Strava-data lezen':'reading Strava data','firestore-write':nl?'opslaan in database':'saving to database','checkpoint-advance':nl?'voortgang opslaan':'saving progress','token':nl?'Strava-toegang':'Strava access','client-refresh':nl?'weergave vernieuwen':'refreshing view'}[e.phase]||e.phase||'?';
  return (nl?'Fase: ':'Phase: ')+phase+(e.httpStatus?' · HTTP '+e.httpStatus:'')+(e.message?' · '+e.message:'');
}

const fmtTime=(ms,nl)=>{try{return new Date(ms).toLocaleString(nl?'nl-NL':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});}catch{return '';}};
const pair=(u,l)=>u===null||u===undefined||l===null||l===undefined?'–':u+'/'+l;

/**
 * Cockpit text and state for the Strava home tile. Hidden unless Strava is connected.
 * `status` is /api/strava/status (it carries exact server-side archive counts),
 * `last` the last final sync result, `live` the running progress and `counts`
 * optional client-side archive counts ({total,strava}). Never shows a "counting" state.
 */
export function stravaTileModel({status=null,running=false,live=null,last=null,counts=null,auto=null,starting=null,nl=true,now=Date.now()}={}){
  const t=(a,b)=>nl?a:b;
  if(status?.connected!==true)return {visible:false};
  const enabled=status.syncEnabled===true;
  const strava=Number.isSafeInteger(counts?.strava)?counts.strava:Number.isSafeInteger(status.stravaRideCount)?status.stravaRideCount:null;
  const total=Number.isSafeInteger(counts?.total)?counts.total:Number.isSafeInteger(status.archiveRideCount)?status.archiveRideCount:null;
  const countText=strava===null?'':t(strava+(strava===1?' Strava-rit':' Strava-ritten'),strava+(strava===1?' Strava ride':' Strava rides'));
  const retryAt=Number.isFinite(status.syncRetryAt)&&status.syncRetryAt>now?status.syncRetryAt:last?.status==='waiting'&&Number.isFinite(last.retryAt)&&last.retryAt>now?last.retryAt:null;
  const lastAt=Math.max(Number(last?.checkedAt)||0,Number(last?.at)||0,Number(status.syncLastCompletedAt)||0)||null;
  let state='idle',badge=t('Verbonden','Connected'),when=lastAt?t('laatste sync ','last sync ')+fmtTime(lastAt,nl):t('nog niet gesynchroniseerd','not synced yet'),action=t('Sync nu','Sync now'),fresh='';
  if(status.cached&&!running){when=t('Status ophalen…','Fetching status…');}
  if(running){state='running';const batch=(live?.debug?.pages||0)+(live?.debug?.partialBatches||0)+1,mode=live?.mode;
    badge=live?.status==='retrying'?t('Opnieuw proberen '+live.attempt+'/3','Retrying '+live.attempt+'/3'):mode==='incremental'?t('Controleren','Checking'):t('Synchroniseren','Syncing');
    when=live?.status==='retrying'?t('tijdelijke fout, wacht even…','temporary error, waiting…'):mode==='incremental'?t('Controleren op nieuwe ritten…','Checking for new rides…'):t('Synchroniseren ('+(mode==='year'?live.year:'alle jaren')+' · batch '+batch+')…','Syncing ('+(mode==='year'?live.year:'all years')+' · batch '+batch+')…');
    action=t('Bezig…','Syncing…');fresh=(live?.added||0)>0?'+'+live.added+t(' nieuw opgeslagen',' new saved'):mode==='incremental'?'':t('Ritten opslaan…','Saving rides…');}
  else if(!enabled){state='disabled';badge=t('Sync uit','Sync off');when=t('Strava verbonden','Strava connected');action=t('Sync inschakelen','Enable sync');}
  else if(retryAt){state='waiting';badge=last?.pauseReason==='database-quota'?t('Databaselimiet','Database quota'):t('Strava-limiet','Strava limit');when=t('pauze tot ','paused until ')+fmtTime(retryAt,nl);}
  else if(last?.status==='revoked'){state='error';badge=t('Toegang ingetrokken','Access withdrawn');}
  else if(last&&(last.status==='error'||last.status==='refresh-error'||last.status==='paused')){state='error';badge=t('Niet afgerond','Not finished');}
  if(!running&&last&&Number.isSafeInteger(last.added))fresh=last.added===0?(state==='idle'?t('Bijgewerkt','Up to date'):''):'+'+last.added+t(' nieuw',' new');
  if(!running&&enabled&&last?.resume)action=t('Sync hervatten','Resume sync')+(last.resume.year?' ('+last.resume.year+')':'');
  // Automatic background processing (indexeren → details ophalen → berekenen) drives the tile when no manual run is active.
  let progress=null,autoBusy=false;
  const a=!running&&enabled?autoSyncTileText(auto,nl,undefined,live):null;
  if(a){state=a.state;badge=a.badge;when=a.when;progress=a.progress;autoBusy=a.state==='running';
    if(a.fresh!==undefined)fresh=a.fresh||(state==='idle'?t('Bijgewerkt','Up to date'):'');else if(autoBusy)fresh='';
    if(autoBusy)action=t('Bezig…','Working…');}
  // Immediate click feedback: shown from the moment "Sync nu" is pressed until the processor reports a phase.
  if(starting&&enabled&&!running&&!autoBusy){state='running';badge=starting.full?t('Volledige sync-check','Full sync check'):t('Starten','Starting');
    when=starting.text||t('Sync wordt gestart…','Starting sync…');action=t('Bezig…','Working…');progress=progress??0;fresh='';}
  return {visible:true,state,badge,when,count:countText,fresh,strava,total,progress,
    line:badge+(when?' · '+when:''),meta:[countText,fresh].filter(Boolean).join(' · '),action,actionDisabled:running||autoBusy||Boolean(starting&&enabled),resume:!running&&enabled&&last?.resume?last.resume:null,
    enrichment:enabled&&auto?.coverage?.known?enrichmentTileLine(auto.coverage,auto.phase,nl):'',enrichmentPending:enabled&&auto?.coverage?.known?auto.coverage.pending:null};
}

/** Multi-line debug report for the "laatste sync-details" panel. Never contains tokens. */
export function formatSyncDebug(last,nl=true){
  const t=(a,b)=>nl?a:b,d=last?.debug;if(!last)return t('Nog geen sync uitgevoerd op dit apparaat.','No sync has run on this device yet.');
  const s=d?.server||{},rl=d?.rateLimit||s.rateLimit||{},lines=[
    t('Status: ','Status: ')+last.status+(last.mode?' · '+last.mode+(last.year?' '+last.year:''):'')+(last.startup?t(' (opstartcheck)',' (startup check)'):''),
    t('Tijdstip: ','Time: ')+(last.at?new Date(last.at).toLocaleString(nl?'nl-NL':'en-GB'):'–')+' · '+t('duur ','duration ')+(d?.elapsedMs??'–')+' ms',
    t('Opgeslagen: ','Saved: ')+(last.added||0)+' · '+t('bestaand ','existing ')+(last.existing||0)+' · review '+(last.review||0)+' · '+t('overgeslagen ','skipped ')+(d?.skipped||0)+' · '+t('verwijderd ','deleted ')+(d?.deleted||0)+' · '+t('mislukt ','failed ')+(d?.failed||0),
    t('Verzoeken: ','Requests: ')+(d?.requests??'–')+' · '+t("pagina's ",'pages ')+(d?.pages??'–')+' · '+t('deelbatches ','partial batches ')+(d?.partialBatches??0)+' · retries '+(d?.retries??0),
    t('Laatste HTTP-status: ','Last HTTP status: ')+(d?.lastHttpStatus??'–')+' · Strava HTTP '+(s.stravaStatus??'–'),
    t('Laatste pagina: ','Last page: ')+(d?.lastPage??'–')+' · '+t('laatste activiteit-ID: ','last activity ID: ')+(d?.lastActivityId??'–')+(s.resumeOffset?t(' · hervat vanaf ',' · resumed at ')+s.resumeOffset:''),
    t('Server: fase ','Server: phase ')+(s.phase??'–')+' · '+(s.elapsedMs??'–')+' ms / budget '+(s.budgetMs??'–')+' ms · rows '+(s.rows??'–')+' · '+t('fietsritten ','rides ')+(s.cycling??'–'),
    'Rate limit 15 min '+pair(rl.usage15Min,rl.limit15Min)+' · '+t('dag ','day ')+pair(rl.usageDaily,rl.limitDaily)+' · read 15 min '+pair(rl.readUsage15Min,rl.readLimit15Min)+' · read '+t('dag ','day ')+pair(rl.readUsageDaily,rl.readLimitDaily)
  ];
  if(last.retryAt)lines.push(t('Hervatten na: ','Resume after: ')+new Date(last.retryAt).toLocaleString(nl?'nl-NL':'en-GB'));
  if(d?.error)lines.push(t('Fout: ','Error: ')+syncErrorSummary(d,nl)+(d.error.body?' · body: '+d.error.body:''));
  return lines.join('\n');
}
