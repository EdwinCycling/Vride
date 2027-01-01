// Shared native renderer startup gate. A loaded camera tile is necessary but
// not sufficient: initial source/context streaming and consecutive successful
// presentations must settle before a ride can start its clock. A later source
// tile change is handled by the existing ride buffering, not this startup gate.
// Every requested tile must be resident at its requested or finer stride.
// The planner's key contains the actual resident window, so finer retained
// tiles are safe, not a reason to block a later start indefinitely.
export function nativePlacementTilesSettled({contextReady,queue,pending,wanted,loaded}){
  return !!contextReady&&wanted.size>0&&queue.length===0&&pending.size===0&&[...wanted].every(([id,stride])=>Number.isFinite(loaded.get(id)?.stride)&&loaded.get(id).stride<=stride);
}

export function createNativeStartReadiness({stableFrames=3,maxRenderMs=120,maxIntervalMs=450,timeoutMs=90000}={}){
  let startedAt=null,lastAt=null,count=0,state='loading';
  function reset(){startedAt=null;lastAt=null;count=0;state='loading';}
  function begin(now){if(Number.isFinite(now)&&startedAt===null)startedAt=now;return state;}
  function observe({now,renderMs,sourceReady,streamSettled,contextReady,presented,placementReady=true}){
    if(state==='error')return state;
    if(!Number.isFinite(now))return state;
    begin(now);
    if(state!=='ready'&&now-startedAt>=timeoutMs){state='error';return state;}
    const good=sourceReady&&streamSettled&&contextReady&&placementReady&&presented&&Number.isFinite(renderMs)&&renderMs>=0&&renderMs<=maxRenderMs;
    const consecutive=lastAt!==null&&now>lastAt&&now-lastAt<=maxIntervalMs;
    count=good?(consecutive?count+1:1):0;lastAt=good?now:null;
    if(count>=stableFrames){state='ready';startedAt=now;count=stableFrames;}
    else state='loading';
    return state;
  }
  function status(now){
    if(!Number.isFinite(now))return state;
    if(state==='ready'&&now-lastAt>maxIntervalMs)reset();
    begin(now);
    if(state==='loading'&&now-startedAt>=timeoutMs)state='error';
    return state;
  }
  return {begin,observe,reset,status,diagnostics:()=>({state,stableFrames:count})};
}
