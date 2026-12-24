/** Run once per signed-in startup. The server owns the resumable checkpoint. */
export function createStravaSync({getOwner,request,notify=()=>{},refresh=async()=>{},sleep=ms=>new Promise(r=>setTimeout(r,ms))}) {
  let running=null,attemptedOwner=null,generation=0;
  function reset(){generation++;running=null;attemptedOwner=null;}
  async function run({manual=false}={}) {
    const owner=getOwner();
    if(!owner||running||(!manual&&attemptedOwner===owner))return;
    attemptedOwner=owner;const gen=generation;
    const active=()=>owner===getOwner()&&gen===generation;
    const task=(async()=>{
      let added=0,review=0,firstYear=null;const years=new Set();
      try{
        // Pace large histories below the Netlify request limit. A 429 stops
        // immediately; a later startup or manual run resumes the checkpoint.
        for(let i=0;i<10000;i++){
          if(i&&i%20===0)await sleep(65000);
          if(!active())return;
          const response=await request('/api/strava/sync-page',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
          const data=await response.json();if(!active())return;
          if(response.status===429){notify({status:'waiting',added,review,retryAt:data.retryAt});return;}
          if(!response.ok||!Number.isSafeInteger(data.added)||data.added<0||typeof data.done!=='boolean')throw Error('Sync failed');
          added+=data.added;review+=data.review||0;
          if(Number.isInteger(data.firstYear))firstYear=firstYear===null?data.firstYear:Math.min(firstYear,data.firstYear);
          for(const year of data.years||[])if(Number.isInteger(year))years.add(year);
          if(data.done){notify({status:'done',added,review,firstYear});return;}
          if(Number.isFinite(data.retryAt)){notify({status:'waiting',added,review,retryAt:data.retryAt,firstYear});return;}
        }
        notify({status:'paused',added,review,firstYear});
      }catch{if(active())notify({status:'error',added,review});}
      finally{if(active()&&years.size)try{await refresh([...years]);}catch{notify({status:'refresh-error',added,review});}}
    })();
    running=task;
    try{await task;}finally{if(running===task)running=null;}
  }
  return {run,reset};
}
