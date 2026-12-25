export const STRAVA_DETAIL_CONSENT='strava-own-selected-details-v1';

/** One clear permission for the extra fields and locations. Nothing is fetched
 * until the owner agrees. Permission can be withdrawn from Data & privacy. */
export function askStravaDetailConsent(enabled,signal,locale='nl'){
 const nl=locale.startsWith('nl'),tr=(a,b)=>nl?a:b;
 return new Promise(resolve=>{
  if(signal?.aborted){resolve(null);return;}
  const dialog=document.createElement('dialog');dialog.className='strava-detail-consent';
  const title=document.createElement('h2');title.textContent=tr('Uitgebreide Strava-ritdetails','Extended Strava ride details');
  title.id='stravaDetailConsentTitle';dialog.setAttribute('aria-labelledby',title.id);
  const p=document.createElement('p');p.textContent=tr(
   'Bij het openen van een eigen Strava-rit haalt vRide beschikbare meetpunten, ritgegevens en locaties bij start, midden en einde op. Als je automatisch ophalen voor training inschakelt, vraagt vRide meetpunten voor de gekozen perioden op. Je kunt dit in het trainingsscherm stoppen. Plaatsen en stationsweer worden lokaal berekend. De extra gegevens worden niet bewaard.',
   'When you open your own Strava ride, vRide requests available measurements, ride details and start, middle and finish locations. If you enable automatic training loading, vRide requests samples for the selected periods. You can stop this in the training view. Places and station weather are calculated locally. The extra data is not saved.');
  const note=document.createElement('p');note.textContent=tr('Je kunt deze toestemming intrekken via Analyse → Data & privacy.','You can withdraw permission via Analysis → Data & privacy.');
  const actions=document.createElement('div'),allow=document.createElement('button'),cancel=document.createElement('button');
  allow.type=cancel.type='button';allow.textContent=enabled?tr('Trek toestemming in','Withdraw permission'):tr('Sta ritdetails toe','Allow ride details');
  cancel.textContent=tr('Annuleren','Cancel');actions.append(allow,cancel);dialog.append(title,p,note,actions);
  let done=false;const finish=value=>{if(done)return;done=true;signal?.removeEventListener('abort',abort);
   if(dialog.open)dialog.close();dialog.remove();resolve(value);};
  const abort=()=>finish(null);allow.onclick=()=>finish(!enabled);cancel.onclick=abort;
  dialog.addEventListener('cancel',e=>{e.preventDefault();abort();});dialog.addEventListener('close',abort);
  signal?.addEventListener('abort',abort,{once:true});document.body.append(dialog);dialog.showModal();cancel.focus();
 });
}

export function createStravaDetailConsent({getOwner,request,ask=askStravaDetailConsent,locale=()=> 'nl'}){
 let pending=null,controller=null,grant=null;
 function reset(){controller?.abort();controller=null;pending=null;grant=null;}
 async function run(owner,signal,manage){
  if(!owner||getOwner()!==owner||signal?.aborted)throw Error('Strava account unavailable');
  if(!manage&&grant===owner)return true;
  if(pending)return pending;
  const job=controller=new AbortController(),abort=()=>job.abort();signal?.addEventListener('abort',abort,{once:true});
  const valid=()=>!job.signal.aborted&&getOwner()===owner;
  const task=(async()=>{
   const response=await request('/api/strava/detail-consent',{signal:job.signal});
   if(response.status===503){const problem=await response.json().catch(()=>null);
    if(problem?.code==='LOCAL_NETLIFY_REQUIRED')throw Error('Strava Netlify functions required');}
   if(!response.ok||!valid())throw Error('Strava permission unavailable');
   const state=await response.json();if(!valid()||!state.canEnable)throw Error('Strava ride sync required');
   if(state.enabled&&!manage){grant=owner;return true;}
   const choice=await ask(state.enabled===true,job.signal,locale());
   if(!valid()||choice===null)throw Error('Strava detail permission declined');
   const update=await request('/api/strava/detail-consent',{method:'POST',signal:job.signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({consentVersion:STRAVA_DETAIL_CONSENT,enabled:choice})});
   const result=await update.json();if(!update.ok||!valid()||result.enabled!==choice)throw Error('Strava permission could not be changed');
   grant=choice?owner:null;return choice;
  })();
  pending=task;
  try{return await task;}finally{signal?.removeEventListener('abort',abort);if(pending===task)pending=null;if(controller===job)controller=null;}
 }
 // Read-only check for background views. Never opens a consent dialog or
 // changes permissions, and never accepts a response for a different owner.
 async function isEnabled(owner,signal){
  if(!owner||getOwner()!==owner||signal?.aborted)return false;
  if(grant===owner)return true;
  try{
   const response=await request('/api/strava/detail-consent',{signal});
   if(!response.ok||getOwner()!==owner||signal?.aborted)return false;
   const state=await response.json();
   if(getOwner()!==owner||signal?.aborted||!state.canEnable||state.enabled!==true)return false;
   grant=owner;return true;
  }catch{return false;}
 }
 return {ensure:(owner,signal)=>run(owner,signal,false),manage:(owner,signal)=>run(owner,signal,true),isEnabled,reset,
  invalidate(){grant=null;}};
}
