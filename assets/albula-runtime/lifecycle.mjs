// Only native tile buffering may be auto-resumed by this controller. User and
// trainer auto-pause reasons retain their own lifecycle.
export function albulaBufferTransition({waiting,active,paused,reason}){
  if(!active)return null;
  if(waiting&&!paused)return 'pause';
  if(!waiting&&paused&&reason==='native-loading')return 'resume';
  return null;
}
// Precompute only a selected standalone Swiss road itinerary before its clock.
export function albulaInitialPlacementScope({state,itinerary,active,cabin}){
  return !active&&!cabin&&state?.segmentId?.startsWith('albula-road-')&&!!itinerary?.legs?.length&&itinerary.legs.every(l=>l.edgeId?.startsWith('albula-road-'));
}

export function albulaDeferredStart({requested,connected,visible,active,status}){
  if(!requested)return 'none';
  if(!connected||!visible||active||status==='error')return 'cancel';
  return status==='ready'?'start':'wait';
}
