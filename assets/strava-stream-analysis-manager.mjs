import {runStravaAnalysisBatch} from './strava-stream-analysis.mjs?v=3';

function createWorker(){
 const worker=new Worker(new URL('./strava-stream-analysis-worker.mjs?v=3',import.meta.url),{type:'module'});
 let id=0,closed=false;const pending=new Map();
 const unavailable=()=>Object.assign(Error('Analysis worker unavailable'),{fatal:true});
 const close=()=>{closed=true;worker.terminate();for(const p of pending.values())p.reject(unavailable());pending.clear();};
 worker.onerror=close;
 worker.onmessage=({data})=>{const p=pending.get(data?.requestId);if(!p)return;pending.delete(data.requestId);
  if(data.error)p.reject(Error('Stream measurements unavailable'));else p.resolve(data.result);};
 return {close,analyze(row,response){if(closed)return Promise.reject(unavailable());
  return new Promise((resolve,reject)=>{const requestId=++id;pending.set(requestId,{resolve,reject});
   try{worker.postMessage({requestId,row,response});}catch{pending.delete(requestId);reject(unavailable());}});
 }};
}

/** Session-only derived results. Closing the workspace keeps the current
 * batch running. Sign-out, cancellation or page reload ends it. */
export function createStravaAnalysisManager({getOwner,request,makeWorker=createWorker}={}){
 let task=null,controller=null,worker=null,owner=null,cooldownUntil=0,state={phase:'idle'},results=new Map();
 const listeners=new Set();
 const publish=s=>{state=s;for(const fn of listeners)fn({...s});};
 function stop(){controller?.abort();worker?.close();worker=null;}
 function reset(){stop();owner=null;cooldownUntil=0;results=new Map();publish({phase:'idle'});}
 function start({owner:uid,rows,confirmed}){
  if(task)return task;
  if(!uid||getOwner()!==uid||confirmed!==true||typeof request!=='function')return Promise.reject(Error('Strava analysis consent required'));
  if(Date.now()<cooldownUntil){publish({phase:'rate-limit',retryAt:cooldownUntil});return Promise.resolve();}
  if(owner!==uid){owner=uid;results=new Map();}
  const cache=results;controller=new AbortController();const signal=controller.signal;
  publish({phase:'running',done:0,total:0});
  const run=(async()=>{
   try{
    worker=makeWorker();const client=worker;
    const outcome=await runStravaAnalysisBatch({rows,completed:cache,owner:uid,getOwner,request:(id,signal)=>request(id,uid,signal),analyze:(r,data)=>client.analyze(r,data),
     confirmed:true,signal,onProgress:p=>{if(!signal.aborted&&getOwner()===uid)publish({phase:'running',...p});}});
    if(!signal.aborted&&getOwner()===uid){if(outcome.reason==='rate-limit')cooldownUntil=outcome.retryAt;publish({phase:outcome.reason,...outcome});}else publish({phase:'stopped'});
   }catch{publish({phase:signal.aborted||getOwner()!==uid?'stopped':'error'});}
   finally{worker?.close();worker=null;controller=null;}
  })();
  task=run;void run.finally(()=>{if(task===run)task=null;});return run;
 }
 return {start,stop,reset,get state(){return {...state};},getResults:uid=>owner===uid&&getOwner()===uid?[...results.values()]:[],
  clear(uid){if(task||!uid||uid!==getOwner()||owner!==uid)return;results.clear();publish({phase:'idle'});},
  subscribe(fn){listeners.add(fn);fn({...state});return()=>listeners.delete(fn);}};
}
