/**
 * Strava ride sync client. The server owns tokens, the resumable checkpoint and
 * all database writes; this module only paces page requests and reports results.
 *
 * - Startup (`run()`): once per signed-in owner, mode `incremental`: only rides
 *   newer than the last synced ride are fetched and only new ones are saved.
 * - Manual (`run({manual:true,mode:'full'})` or `{mode:'year',year}`): scans all
 *   history or one calendar year. Existing and deleted rides are never touched.
 */
export const SYNC_MODES=['full','year','incremental'];
export function createStravaSync({getOwner,request,notify=()=>{},refresh=async()=>{},sleep=ms=>new Promise(r=>setTimeout(r,ms))}) {
  let running=null,attemptedOwner=null,generation=0;
  function reset(){generation++;running=null;attemptedOwner=null;}
  async function run({manual=false,mode=manual?'full':'incremental',year=null}={}) {
    const owner=getOwner();
    if(!owner||running||(!manual&&attemptedOwner===owner))return;
    if(!SYNC_MODES.includes(mode)||(mode==='year'&&!Number.isInteger(year)))throw TypeError('Invalid Strava sync selection');
    attemptedOwner=owner;const gen=generation;
    const active=()=>owner===getOwner()&&gen===generation;
    const body=JSON.stringify(mode==='year'?{mode,year}:{mode});
    const base={mode,year:mode==='year'?year:null,startup:!manual};
    const task=(async()=>{
      let added=0,review=0,existing=0,firstYear=null;const years=new Set();
      const report=status=>notify({...base,status,added,review,existing,firstYear});
      try{
        // Pace large histories below the Netlify request limit. A 429 stops
        // immediately; a later startup or manual run resumes the checkpoint.
        for(let i=0;i<10000;i++){
          if(i&&i%20===0)await sleep(65000);
          if(!active())return;
          const response=await request('/api/strava/sync-page',{method:'POST',headers:{'Content-Type':'application/json'},body});
          const data=await response.json().catch(()=>({}));if(!active())return;
          if(response.status===429){notify({...base,status:'waiting',added,review,existing,firstYear,retryAt:data.retryAt});return;}
          if(response.status===401&&data.revoked){report('revoked');return;}
          if(response.status===403){report('disabled');return;}
          if(!response.ok||!Number.isSafeInteger(data.added)||data.added<0||typeof data.done!=='boolean')throw Error('Sync failed');
          added+=data.added;review+=data.review||0;existing+=data.existing||0;
          if(Number.isInteger(data.firstYear))firstYear=firstYear===null?data.firstYear:Math.min(firstYear,data.firstYear);
          for(const y of data.years||[])if(Number.isInteger(y))years.add(y);
          if(data.done){report('done');return;}
          if(Number.isFinite(data.retryAt)){notify({...base,status:'waiting',added,review,existing,firstYear,retryAt:data.retryAt});return;}
        }
        report('paused');
      }catch{if(active())report('error');}
      finally{if(active()&&years.size)try{await refresh([...years]);}catch{notify({...base,status:'refresh-error',added,review,existing,firstYear});}}
    })();
    running=task;
    try{await task;}finally{if(running===task)running=null;}
  }
  return {run,reset,isRunning:()=>Boolean(running)};
}

/** Dutch/English toast text for a sync result. */
export function syncResultMessage(result,nl=true){
  const t=(a,b)=>nl?a:b,n=result.added||0,scope=result.mode==='year'?t(' ('+result.year+')',' ('+result.year+')'):'';
  let message;
  if(result.status==='waiting')message=t('Strava-sync gepauzeerd door de Strava-limiet. Wordt later hervat.','Strava sync paused at the Strava rate limit. It resumes later.');
  else if(result.status==='paused')message=t('Strava-sync gepauzeerd. Hervat via Instellingen.','Strava sync paused. Resume in Settings.');
  else if(result.status==='revoked')message=t('Strava-toegang is ingetrokken. Verbind Strava opnieuw om te synchroniseren.','Strava access was withdrawn. Reconnect Strava to sync.');
  else if(result.status==='disabled')message=t('Strava-sync staat uit.','Strava sync is turned off.');
  else if(result.status==='error'||result.status==='refresh-error')message=t('Strava-sync kon niet volledig worden afgerond. Probeer opnieuw.','Strava sync could not finish. Try again.');
  else if(result.startup)message=n===0?t('Strava gecontroleerd: geen nieuwe ritten.','Strava checked: no new rides.'):n===1?t('Strava: 1 nieuwe rit opgeslagen.','Strava: 1 new ride saved.'):t('Strava: '+n+' nieuwe ritten opgeslagen.','Strava: '+n+' new rides saved.');
  else message=n===1?t('Strava-sync klaar'+scope+': 1 rit toegevoegd.','Strava sync done'+scope+': 1 ride added.'):t('Strava-sync klaar'+scope+': '+n+' ritten toegevoegd.','Strava sync done'+scope+': '+n+' rides added.');
  if(n>0&&result.status!=='done'&&result.status!=='error')message+=t(' Al opgeslagen: '+n+'.',' Saved so far: '+n+'.');
  if(result.review)message+=t(' Gewijzigde ritten ter controle gemarkeerd: ',' Changed rides marked for review: ')+result.review;
  return message;
}
