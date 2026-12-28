// Decide whether a signed-in rider who opens Analyse or Training should be told that
// Strava is not synced yet, so those views only contain locally ridden vRide data.
export const STRAVA_UNSYNCED_DISMISS_PREFIX='vride-strava-unsynced-dismissed:';
export function stravaUnsyncedDismissKey(uid){return uid?STRAVA_UNSYNCED_DISMISS_PREFIX+encodeURIComponent(uid):null;}

/**
 * Returns 'show', 'wait' (status not confirmed yet) or 'skip'.
 * Only a fresh (non-cached) server status may decide. Sync already enabled never shows.
 * When the Strava ride count is known and above zero, the rides were synced before, so no prompt.
 */
export function stravaUnsyncedModalDecision({uid,status,counts,dismissed=false,privateQa=false,testTrainer=false}={}){
  if(!uid||privateQa||testTrainer||dismissed)return 'skip';
  if(!status||typeof status!=='object'||status.cached===true)return 'wait';
  if(status.syncEnabled===true)return 'skip';
  const connected=status.connected===true;
  const count=Number.isSafeInteger(status.stravaRideCount)?status.stravaRideCount:Number.isSafeInteger(counts?.strava)?counts.strava:null;
  if(count!==null&&count>0)return 'skip';
  if(count===0)return 'show';
  // The client requested counts separately; wait for its owner-scoped result.
  if(status.countsDeferred===true)return 'wait';
  // Count unknown: only claim "not synced" when Strava is not connected at all.
  return connected?'skip':'show';
}

export const STRAVA_UNSYNCED_COPY={
  nl:{title:'Strava nog niet gesynchroniseerd',body:'Je Strava-ritten zijn nog niet gesynchroniseerd. Je ziet daarom alleen lokaal gereden vRide-data in je Analyse en Training.',settings:'Strava aanzetten in Instellingen',continue:'Doorgaan zonder Strava',close:'Sluiten'},
  en:{title:'Strava not synced yet',body:'Your Strava rides are not synced yet, so only locally ridden vRide data is shown in Analysis and Training.',settings:'Enable Strava in Settings',continue:'Continue without Strava',close:'Close'},
};
export function stravaUnsyncedCopy(language){return STRAVA_UNSYNCED_COPY[language==='nl'?'nl':'en'];}
