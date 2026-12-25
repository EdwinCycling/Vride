// A launcher may always expose account/consent controls. The ride HUD itself
// is not an account settings panel and only shows a verified current roster.
export function liveRidersHudState({launcherVisible=false,rideActive=false,uid=null,sharing=false,connectionKnown=false,connected=false,rosterLoaded=false,error=false,riders=[]}={}) {
  const available=Boolean(uid) && sharing===true && connectionKnown===true && connected===true && rosterLoaded===true && !error;
  const current=available && Array.isArray(riders) ? riders : [];
  return {visible:launcherVisible===true || (rideActive===true && current.length>0),riders:current};
}
